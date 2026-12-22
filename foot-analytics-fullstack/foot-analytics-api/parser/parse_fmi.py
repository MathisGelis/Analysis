#!/usr/bin/env python3
"""
parse_fmi.py — Parseur de Feuille de Match Informatisee (FMI / FFF).

Lit un PDF de feuille de match du District (gabarit FFF standard) et en
extrait des donnees structurees, prêtes a etre inserees dans Supabase.

Usage
-----
    python parse_fmi.py feuille.pdf                  # -> JSON sur stdout
    python parse_fmi.py feuille.pdf -o sortie.json   # -> fichier JSON
    python parse_fmi.py dossier/ --batch -o out/     # -> tout un dossier

Dependances : pdfplumber  (voir requirements.txt)

Donnees extraites
-----------------
  * metadonnees      : numero, date, heure, competition, poule, terrain, score
  * officiels        : arbitres + delegues (role, nom, licence)
  * encadrement      : staff sur le banc (educateurs / dirigeants)
  * compositions     : titulaires (1-11) + remplacants des 2 equipes
  * remplacements    : entrant / sortant + minute
  * discipline       : cartons jaunes / rouges (equipe, joueur, motif, couleur lue sur l'icone, minute)
  * cartons_verts    : cartons verts (fair-play), tableau a part : jamais comptes comme sanctions
  * blessures        : equipe, joueur, localisation, minute
  * buteurs          : equipe, buteur, type, passeur, minute
  * couleurs         : une ou deux couleurs dominantes de l'ecusson de chaque club (l'image n'est pas gardee)

Le parseur s'appuie sur `pdfplumber.extract_tables()` : le gabarit FMI est
entierement constitue de tableaux bordes, ce qui rend l'extraction fiable.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from dataclasses import dataclass, field, asdict
from pathlib import Path

try:
    import pdfplumber
except ImportError:
    sys.exit("Module 'pdfplumber' manquant. Lancez : pip install -r requirements.txt")


LICENSE_RE = re.compile(r"^\d{8,10}$")
MINUTE_RE = re.compile(r"(\d+)'?\s*\+\s*(\d+)")
# Detection d'une cellule qui ressemble a une minute pure ("22'", "22",
# "22' + 0'", "+ 0'"). Utilisee pour exclure ces cellules du parsing des
# motifs (sinon "22'" peut etre pris pour un motif de carton).
MINUTE_LIKE_RE = re.compile(r"^\s*\+?\s*\d{1,3}\s*'?\s*(?:\+\s*\d+\s*'?)?\s*$")
NUM_NAME_RE = re.compile(r"^\s*(\d{1,2})\s*-?\s*(.+)$")

# Motifs entrainant typiquement un carton ROUGE (heuristique — le texte FMI
# ne porte pas la couleur, seulement une icone). A defaut : jaune.
RED_KEYWORDS = (
    "brutalite", "brutalité", "crachat", "voie de fait", "geste obscene",
    "geste obscène", "propos grossier", "anéantit", "aneantit",
    "deuxieme avertissement", "deuxième avertissement", "injurieux",
)


# --------------------------------------------------------------------------- #
#  Modeles de donnees
# --------------------------------------------------------------------------- #
@dataclass
class Player:
    numero: int | None
    nom: str
    prenom: str
    licence: str | None
    titulaire: bool
    capitaine: bool = False


@dataclass
class Official:
    role: str
    nom_complet: str
    licence: str | None


@dataclass
class StaffMember:
    nom_complet: str
    licence: str | None
    fonction: str            # E = educateur, D = dirigeant, DR = delegue...
    equipe: str = ""         # "recevante" | "visiteuse"


@dataclass
class Substitution:
    equipe: str              # "recevante" | "visiteuse"
    sortant_licence: str | None
    sortant_nom: str
    entrant_licence: str | None
    entrant_nom: str
    minute: int | None
    arret: int = 0


@dataclass
class Card:
    equipe: str
    licence: str | None
    joueur: str
    numero: int | None
    motif: str
    couleur: str             # "jaune" | "rouge" | "vert" (fair-play, jamais compte comme sanction)
    minute: int | None
    arret: int = 0


@dataclass
class Injury:
    equipe: str
    licence: str | None
    joueur: str
    numero: int | None
    localisation: str
    complement: str
    minute: int | None
    arret: int = 0


@dataclass
class Goal:
    equipe: str
    licence: str | None
    buteur: str
    numero: int | None
    type_but: str
    action: str
    passeur: str | None
    minute: int | None
    arret: int = 0


@dataclass
class MatchSheet:
    numero_match: str | None = None
    numero_affaire: str | None = None
    date: str | None = None
    heure: str | None = None
    competition: str | None = None
    journee: str | None = None
    poule: str | None = None
    terrain: str | None = None
    equipe_recevante: str | None = None
    equipe_visiteuse: str | None = None
    club_recevant_id: str | None = None
    club_visiteur_id: str | None = None
    score_recevant: int | None = None
    score_visiteur: int | None = None
    officiels: list[Official] = field(default_factory=list)
    encadrement: list[StaffMember] = field(default_factory=list)
    compo_recevante: list[Player] = field(default_factory=list)
    compo_visiteuse: list[Player] = field(default_factory=list)
    remplacements: list[Substitution] = field(default_factory=list)
    cartons: list[Card] = field(default_factory=list)
    # Section "CARTON VERT" : fair-play. Ce ne sont PAS des sanctions : jamais melanges aux jaunes/rouges.
    cartons_verts: list[Card] = field(default_factory=list)
    blessures: list[Injury] = field(default_factory=list)
    buteurs: list[Goal] = field(default_factory=list)
    # Couleurs dominantes de l'ecusson ("#rrggbb", la principale d'abord) ; liste vide si aucun ecusson lisible.
    couleurs_recevante: list[str] = field(default_factory=list)
    couleurs_visiteuse: list[str] = field(default_factory=list)
    source_fichier: str | None = None


# --------------------------------------------------------------------------- #
#  Utilitaires
# --------------------------------------------------------------------------- #
def _clean(cell) -> str:
    return (cell or "").replace("\n", " ").strip()


def _minute(label: str) -> tuple[int | None, int]:
    """ "90' + 3'" -> (90, 3) ; "59' + 0'" -> (59, 0). """
    if not label:
        return None, 0
    m = MINUTE_RE.search(label)
    if m:
        return int(m.group(1)), int(m.group(2))
    m = re.search(r"(\d+)", label)
    return (int(m.group(1)), 0) if m else (None, 0)


def _split_name(token: str) -> tuple[str, str, int | None]:
    """
    "10 - KIFIRIS Nani" -> ("KIFIRIS", "Nani", 10)
    "LUDENOZ Dofufulik (Capitaine)" -> ("LUDENOZ", "Dofufulik", None)
    """
    numero = None
    m = NUM_NAME_RE.match(token or "")
    if m:
        numero = int(m.group(1))
        token = m.group(2)
    token = (token or "").replace("(Capitaine)", "").strip()
    parts = token.split()
    nom = [p for p in parts if p and p == p.upper() and any(c.isalpha() for c in p)]
    prenom = [p for p in parts if p not in nom]
    if not nom and parts:                       # secours
        return parts[0], " ".join(parts[1:]), numero
    return " ".join(nom), " ".join(prenom), numero


# « Informations complementaires » d'une sanction : « Expl : 2 avt » = exclusion pour DEUX AVERTISSEMENTS (le second carton jaune). La
# feuille ne dessine alors qu'un second jaune : c'est en realite un carton ROUGE, qui ne doit pas etre compte comme deux jaunes.
EXPULSION_DEUX_AVT_RE = re.compile(r"\bexp(?:l|ulsion)\.?\s*:?\s*(?:2|deux)\s*(?:avt|avert)", re.IGNORECASE)


def _expulse_pour_deux_avertissements(cells) -> bool:
    """La ligne de sanction porte-t-elle « Expl : 2 avt » (dans l'une des cellules d'informations) ?"""
    return any(EXPULSION_DEUX_AVT_RE.search(c or "") for c in cells)


def _absorber_premier_avertissement(cartons: list, debut: int, expulses: set[int]) -> None:
    """
    Un joueur exclu pour deux avertissements compte UN carton rouge : son premier jaune (la ligne precedente de la meme equipe et de la
    meme licence) est retire, pour ne pas compter jaune + rouge. `expulses` : positions (dans `cartons`) des lignes « Expl : 2 avt ».
    """
    a_retirer: set[int] = set()
    for i in sorted(expulses):
        exclu = cartons[i]
        premiers = [j for j in range(debut, len(cartons))
                    if j != i and j not in expulses and j not in a_retirer and cartons[j].couleur == "jaune"
                    and cartons[j].equipe == exclu.equipe and cartons[j].licence == exclu.licence]
        if not premiers:
            continue
        # Le dernier jaune joue avant l'expulsion (sinon le plus proche) : c'est le premier avertissement.
        avant = [j for j in premiers if (cartons[j].minute or 0) <= (exclu.minute or 0)]
        a_retirer.add((avant or premiers)[-1] if avant else premiers[0])
    for j in sorted(a_retirer, reverse=True):
        del cartons[j]


def _card_color(motif: str) -> str:
    low = (motif or "").lower()
    return "rouge" if any(k in low for k in RED_KEYWORDS) else "jaune"


def _classer_couleur(rgb: tuple[float, float, float]) -> str | None:
    """Jaune / rouge / vert d'une couleur moyenne d'icone (0-255) ; None si indecis."""
    r, g, b = rgb
    if r > 170 and g > 150 and b < 130 and abs(r - g) < 90:
        return "jaune"
    if r > 150 and g < 110 and b < 110:
        return "rouge"
    if g > 120 and r < 150 and b < 150 and g > r + 30:
        return "vert"
    return None


COTE_MAX_PAGE = 1300             # points : une feuille est en A4 (595 x 842) ; au-dela, le rendu couterait trop de memoire
PIXELS_MAX_IMAGES = 12_000_000   # total des images de la page, toutes decodees par le rendu


def _rendu_raisonnable(page) -> bool:
    """Le rendu d'une zone dessine toute la page : refuse sur une page ou des images demesurees (PDF piege)."""
    if page.width > COTE_MAX_PAGE or page.height > COTE_MAX_PAGE:
        return False
    return sum(i["srcsize"][0] * i["srcsize"][1] for i in page.images) <= PIXELS_MAX_IMAGES


def _couleur_icone(page, cellule) -> str | None:
    """
    Couleur du carton lue sur l'ICONE dessinee dans la cellule (bbox x0, top, x1, bottom).
    La FMI ne porte pas la couleur en texte, seulement en image : c'est la seule source
    fiable (le motif seul ne permet que de deviner). None si aucune icone lisible.
    """
    if page is None or cellule is None:
        return None
    x0, top, x1, bottom = cellule
    try:
        icones = [i for i in page.images
                  if i["x0"] >= x0 - 1 and i["x1"] <= x1 + 1 and i["top"] >= top - 1 and i["bottom"] <= bottom + 1]
        if not icones or not _rendu_raisonnable(page):
            return None
        i = icones[0]
        rendu = page.crop((i["x0"], i["top"], i["x1"], i["bottom"])).to_image(resolution=144).original.convert("RGB")
        donnees = rendu.get_flattened_data() if hasattr(rendu, "get_flattened_data") else rendu.getdata()
        pixels = [px for px in donnees if min(px) < 235]             # hors fond blanc
        if len(pixels) < 4:
            return None
        n = len(pixels)
        return _classer_couleur((sum(p[0] for p in pixels) / n, sum(p[1] for p in pixels) / n, sum(p[2] for p in pixels) / n))
    except Exception:                                   # noqa: BLE001 - lecture d'image : jamais bloquante
        return None


# --------------------------------------------------------------------------- #
#  Couleurs des clubs, lues sur les ecussons
# --------------------------------------------------------------------------- #
ECART_MEME_COULEUR = 70          # distance RVB sous laquelle deux nuances (degrade, bruit JPEG) sont la meme couleur
ECART_DEUX_COULEURS = 90         # distance RVB minimale entre la premiere et la seconde couleur
PART_MIN_COULEUR = 0.08          # part des pixels colores en dessous de laquelle une couleur est un detail


def _pixels(image) -> list[tuple[int, int, int]]:
    return list(image.get_flattened_data() if hasattr(image, "get_flattened_data") else image.getdata())


def _dominantes(pixels) -> list[str]:
    """
    Une ou deux couleurs dominantes d'un ecusson, en "#rrggbb". Le blanc (fond de l'image) et les gris ne comptent pas ;
    le noir ne sert que s'il n'y a pas assez de vraies couleurs, car il dessine aussi les contours et les lettres.
    """
    cases: dict[tuple[int, int, int], list[tuple[int, int, int]]] = {}
    noirs, visibles = 0, 0
    for px in pixels:
        haut, bas = max(px), min(px)
        if bas > 225:
            continue
        visibles += 1
        if haut < 60:
            noirs += 1
        elif haut - bas >= 50 and (haut - bas) / haut >= 0.4:       # ecarte les gris et les bords adoucis vers le blanc
            cases.setdefault((px[0] >> 4, px[1] >> 4, px[2] >> 4), []).append(px)
    if visibles < 30:
        return []

    groupes: list[tuple[tuple[int, int, int], int]] = []            # (couleur de reference, nombre de pixels)
    for membres in sorted(cases.values(), key=len, reverse=True):
        n = len(membres)
        moyenne = tuple(round(sum(m[i] for m in membres) / n) for i in range(3))
        for k, (ref, total) in enumerate(groupes):
            if _ecart(ref, moyenne) < ECART_MEME_COULEUR:
                groupes[k] = (ref, total + n)
                break
        else:
            groupes.append((moyenne, n))
    groupes = sorted((g for g in groupes if g[1] >= PART_MIN_COULEUR * visibles), key=lambda g: -g[1])

    retenues = [ref for ref, _ in groupes[:1]]
    for ref, _ in groupes[1:]:
        if _ecart(ref, retenues[0]) >= ECART_DEUX_COULEURS:
            retenues.append(ref)
            break
    if len(retenues) < 2 and noirs >= 0.25 * visibles and all(_ecart(r, (17, 17, 17)) >= ECART_DEUX_COULEURS for r in retenues):
        retenues.append((17, 17, 17))
    return ["#%02x%02x%02x" % r for r in retenues]


def _ecart(a, b) -> float:
    return sum((x - y) ** 2 for x, y in zip(a, b)) ** 0.5


def _couleurs_ecussons(page) -> tuple[list[str], list[str]]:
    """
    Couleurs des ecussons (recevant, visiteur) : les deux images posees dans les marges, juste sous le titre COMPOSITION.
    Le logo de la ligue, les icones de carton et les signatures sont ailleurs ou d'une autre taille. Ne garde aucune
    image. Jamais bloquant : une liste vide si rien n'est lisible.
    """
    vide: tuple[list[str], list[str]] = ([], [])
    try:
        titres = page.search(r"\bCOMPOSITION\b", regex=True)
        if not titres or not _rendu_raisonnable(page):
            return vide
        haut, bas = titres[0]["top"] - 10, titres[0]["bottom"] + 60
        zones = {}
        for i in page.images:
            largeur, hauteur = i["x1"] - i["x0"], i["bottom"] - i["top"]
            if not (15 <= largeur <= 90 and 15 <= hauteur <= 90 and i["top"] >= haut and i["bottom"] <= bas):
                continue
            centre = (i["x0"] + i["x1"]) / 2 / page.width
            cote = 0 if centre < 0.25 else 1 if centre > 0.75 else None
            if cote is None or cote in zones:
                continue
            zones[cote] = (max(i["x0"], page.bbox[0]), max(i["top"], page.bbox[1]), min(i["x1"], page.bbox[2]), min(i["bottom"], page.bbox[3]))
        rendus = {c: _pixels(page.crop(z).to_image(resolution=144).original.convert("RGB")) for c, z in zones.items()}
        # Le meme dessin des deux cotes : une image par defaut, pas l'ecusson de deux clubs.
        if len(rendus) == 2 and rendus[0] == rendus[1]:
            return vide
        return tuple(_dominantes(rendus[c]) if c in rendus else [] for c in (0, 1))
    except Exception:                                   # noqa: BLE001 - lecture d'image : jamais bloquante
        return vide


def _est_carton_vert(page, bbox) -> bool:
    """
    Le tableau "Motif" juste sous le titre CARTON VERT est celui des cartons verts (fair-play),
    pas des sanctions. Les deux tableaux ont un en-tete quasi identique : seul le titre les distingue.
    """
    if page is None:
        return False
    try:
        titres = page.search(r"carton\s+vert", regex=True, case=False)
    except Exception:                                   # noqa: BLE001
        return False
    return any(-2 <= bbox[1] - t["bottom"] <= 60 for t in titres)


def _header_text(table) -> str:
    return " | ".join(_clean(c) for c in (table[0] if table else []))


# --------------------------------------------------------------------------- #
#  Parsing des sections
# --------------------------------------------------------------------------- #
def _parse_meta(table, ms: MatchSheet):
    for row in table:
        c0 = _clean(row[0])
        if c0.startswith("Date"):
            m = re.search(r"([0-9/]{8,10})\s*([0-9hH:]+)?", c0)
            if m:
                ms.date = m.group(1)
                ms.heure = (m.group(2) or "").replace("h", ":").strip(":") or None
        elif c0.startswith("Comp"):
            m = re.search(r":\s*(.+)", c0)
            if m:
                val = m.group(1)
                mp = re.search(r"Poule\s*([A-Z0-9]+)", val)
                if mp:
                    ms.poule = mp.group(1)
                val = re.sub(r"[\s/]*Poule.*$", "", val)
                ms.competition = val.strip(" /")
                # Journee : "J3" ou "Journee 3" dans le libelle competition.
                mj = re.search(r"J(?:ourn[ée]e)?\s*0?(\d{1,2})", val, re.I)
                if mj:
                    ms.journee = mj.group(1)
            if len(row) > 3:
                ms.equipe_recevante = _clean(row[1]) or ms.equipe_recevante
                ms.equipe_visiteuse = _clean(row[3]) or ms.equipe_visiteuse
        elif c0.startswith("Terrain"):
            m = re.search(r":\s*(.+)", c0)
            if m:
                ms.terrain = m.group(1).strip()
        # Score : on cherche "Resultat" et on prend les cellules
        # numeriques de la ligne (logique d'origine, qui marchait sur les
        # vraies FMI). On evite la concatenation qui attrape des nombres
        # parasites (numero de match, journee, heure...).
        if any("sultat" in _clean(c) for c in row):     # ligne du score
            nums = [_clean(c) for c in row if _clean(c).isdigit()]
            if len(nums) >= 2:
                ms.score_recevant = int(nums[0])
                ms.score_visiteur = int(nums[1])


def _parse_officials(table, ms: MatchSheet):
    for row in table:
        cells = [_clean(c) for c in row]
        for base in (0, 3):
            if len(cells) >= base + 3:
                role, nom, lic = cells[base], cells[base + 1], cells[base + 2]
                if role and lic and LICENSE_RE.match(lic):
                    ms.officiels.append(Official(role, nom, lic))


# Fonction d'un membre du banc : une ou plusieurs lettres separees par "/" (E, D, A, M, E/DR, D/DR, A/DR...).
FONCTION_RE = re.compile(r"^[A-Za-z]{1,2}(?:\s*/\s*[A-Za-z]{1,2})*$")


def _est_table_encadrement(table) -> bool:
    """Le tableau du BANC (staff) : des lignes (nom, licence, fonction), cote recevant en colonnes 0-2 et
    visiteur en colonnes 3-5. On le reconnait a sa STRUCTURE.

    Avant, il fallait y trouver un "E/DR" (educateur et delegue de rencontre) : sur les feuilles ou le delegue
    est un officiel neutre ou un dirigeant (D/DR, A/DR) ou n'existe pas, le banc n'etait pas lu et les
    entraineurs manquaient (8 matchs sur 142 sans aucun staff)."""
    for row in table or []:
        cells = [_clean(c) for c in row]
        for base in (0, 3):
            if (len(cells) >= base + 3 and cells[base] and LICENSE_RE.match(cells[base + 1])
                    and FONCTION_RE.match(cells[base + 2])):
                return True
    return False


def _parse_staff(table, ms: MatchSheet, forced_side: str | None = None):
    for row in table:
        cells = [_clean(c) for c in row]
        for base in (0, 3):
            if len(cells) >= base + 3:
                nom, lic, fonc = cells[base], cells[base + 1], cells[base + 2]
                if nom and lic and LICENSE_RE.match(lic):
                    # Si force par bbox, on respecte ; sinon base 0 = recevante.
                    cote = forced_side or ("recevante" if base == 0 else "visiteuse")
                    ms.encadrement.append(StaffMember(nom, lic, fonc, cote))


def _scan_lineup_row(cells: list[str]) -> list[tuple[int, str, str, int]]:
    """Trouve les triplettes (numero, nom, licence) d'une ligne de composition.
    Renvoie egalement l'index de la cellule licence pour pouvoir distinguer
    la colonne d'origine (recevante a gauche, visiteuse a droite)."""
    found = []
    for i, c in enumerate(cells):
        if LICENSE_RE.match(c):
            num_cell = cells[i - 2] if i >= 2 else ""
            name_cell = cells[i - 1] if i >= 1 else ""
            if num_cell.isdigit() and name_cell:
                found.append((int(num_cell), name_cell, c, i))
    return found


def _parse_lineup(table, ms: MatchSheet, titulaire: bool,
                  forced_side: str | None = None):
    # Si forced_side est fourni (= le sous-tableau ne couvre que la moitie
    # gauche ou droite de la page), tous les joueurs de ce tableau sont
    # forcement de ce cote — typiquement les sections REMPLACANTS qui
    # n'ont des joueurs que dans une colonne. Sinon, on utilise la
    # position de la cellule dans la ligne (compo principale a 2 colonnes).
    for row in table:
        cells = [_clean(c) for c in row]
        n = len(cells)
        if n == 0:
            continue
        milieu = n / 2
        for (num, name, lic, idx_cell) in _scan_lineup_row(cells):
            nom, prenom, _ = _split_name(name)
            if forced_side == "recevante":
                target = ms.compo_recevante
            elif forced_side == "visiteuse":
                target = ms.compo_visiteuse
            else:
                target = ms.compo_recevante if idx_cell < milieu else ms.compo_visiteuse
            target.append(Player(numero=num, nom=nom, prenom=prenom,
                                  licence=lic, titulaire=titulaire,
                                  capitaine="Capitaine" in name))


def _parse_subs(table, ms: MatchSheet):
    for row in table:
        cells = [_clean(c) for c in row]
        for base, equipe in ((0, "recevante"), (6, "visiteuse")):
            seg = cells[base:base + 6]
            if len(seg) < 6:
                continue
            sort_lic, sort_nom, _sep, ent_lic, ent_nom, mlabel = seg
            if not (LICENSE_RE.match(sort_lic) and LICENSE_RE.match(ent_lic)):
                continue
            mn, ar = _minute(mlabel)
            ms.remplacements.append(Substitution(
                equipe=equipe,
                sortant_licence=sort_lic, sortant_nom=sort_nom,
                entrant_licence=ent_lic, entrant_nom=ent_nom,
                minute=mn, arret=ar))


def _find_minute(cells):
    for c in cells:
        if MINUTE_RE.search(c) or (c and "+" in c):
            return _minute(c)
    return None, 0


def _parse_discipline(table, ms: MatchSheet, page=None, tbl=None, verts: bool = False):
    """
    Tableau DISCIPLINE (sanctions) ou CARTON VERT (`verts=True`, fair-play). La couleur d'un
    carton de sanction est lue sur l'icone ; a defaut on la devine d'apres le motif.
    """
    cible = ms.cartons_verts if verts else ms.cartons
    debut = len(cible)
    expulses: set[int] = set()
    idx_motif = next((i for i, c in enumerate(table[0] if table else []) if "motif" in _clean(c).lower()), 3)
    for i, row in enumerate(table[1:], start=1):
        cells = [_clean(c) for c in row]
        if len(cells) < 4 or not cells[1] or not LICENSE_RE.match(cells[1]):
            continue
        equipe, lic, joueur = cells[0], cells[1], cells[2]
        # Pour trouver le motif on prend la 1ere cellule qui :
        # - est non vide
        # - n'est pas une minute pure ("22'" ou "22' + 0'")
        # - n'est pas une couleur de carton (cellule vide entre)
        motif = next((c for c in cells[3:]
                      if c and not MINUTE_LIKE_RE.match(c)), "")
        mn, ar = _find_minute(cells)
        nom, prenom, num = _split_name(joueur)
        if verts:
            couleur = "vert"
        else:
            cellule = tbl.rows[i].cells[idx_motif] if tbl is not None and i < len(tbl.rows) and idx_motif < len(tbl.rows[i].cells) else None
            couleur = _couleur_icone(page, cellule)
            if couleur not in ("jaune", "rouge"):        # icone illisible ou verte : on retombe sur le motif
                couleur = _card_color(motif)
            # « Expl : 2 avt » : exclu pour deux avertissements : cette ligne est l'expulsion, un seul carton rouge.
            if _expulse_pour_deux_avertissements(cells[3:]):
                couleur = "rouge"
                expulses.add(len(cible))
        cible.append(Card(
            equipe=equipe, licence=lic, joueur=f"{nom} {prenom}".strip(),
            numero=num, motif=motif, couleur=couleur,
            minute=mn, arret=ar))
    _absorber_premier_avertissement(cible, debut, expulses)


def _parse_injuries(table, ms: MatchSheet):
    for row in table[1:]:
        cells = [_clean(c) for c in row]
        if len(cells) < 4 or not cells[1] or not LICENSE_RE.match(cells[1]):
            continue
        equipe, lic, joueur, localisation = cells[0], cells[1], cells[2], cells[3]
        complement = cells[4] if len(cells) > 4 else ""
        mn, ar = _find_minute(cells)
        nom, prenom, num = _split_name(joueur)
        ms.blessures.append(Injury(
            equipe=equipe, licence=lic, joueur=f"{nom} {prenom}".strip(),
            numero=num, localisation=localisation, complement=complement,
            minute=mn, arret=ar))


def _parse_scorers(table, ms: MatchSheet):
    for row in table[1:]:
        cells = [_clean(c) for c in row]
        if len(cells) < 3 or not cells[1] or not LICENSE_RE.match(cells[1]):
            continue
        equipe, lic, joueur = cells[0], cells[1], cells[2]
        type_but = cells[3] if len(cells) > 3 else ""
        action = cells[4] if len(cells) > 4 else ""
        passeur = cells[5] if len(cells) > 5 else ""
        mn, ar = _find_minute(cells)
        nom, prenom, num = _split_name(joueur)
        ms.buteurs.append(Goal(
            equipe=equipe, licence=lic, buteur=f"{nom} {prenom}".strip(),
            numero=num, type_but=type_but, action=action,
            passeur=passeur or None, minute=mn, arret=ar))


# --------------------------------------------------------------------------- #
#  Pipeline principal
# --------------------------------------------------------------------------- #
def parse_fmi(pdf_path: str | Path) -> MatchSheet:
    pdf_path = Path(pdf_path)
    ms = MatchSheet(source_fichier=pdf_path.name)

    with pdfplumber.open(pdf_path) as pdf:
        # On extrait le texte de la page 0 UNE seule fois et on le
        # reutilise pour le numero de match ET pour les ids de club
        # (perf : extract_text est l'operation la plus couteuse de
        # pdfplumber, donc on evite de l'appeler deux fois).
        page0_text = pdf.pages[0].extract_text() or ""
        m = re.search(r"Match\s*N[°ºo]\s*(\d+)\s*\((\d+)\)", page0_text)
        if m:
            ms.numero_match, ms.numero_affaire = m.group(1), m.group(2)

        ms.couleurs_recevante, ms.couleurs_visiteuse = _couleurs_ecussons(pdf.pages[0])

        seen_titulaires = False
        for page in pdf.pages:
            page_width = page.width
            for tbl in page.find_tables():
                table = tbl.extract()
                if not table:
                    continue
                # Determine si le tableau est entierement a gauche, a droite,
                # ou s'etend sur toute la largeur. Si c'est un sous-tableau
                # cote gauche ou droite uniquement, on force le cote pour la
                # composition (utile pour la section REMPLACANTS qui peut
                # n'avoir des joueurs que d'un cote).
                bx0, _bt, bx1, _bb = tbl.bbox
                bcenter = (bx0 + bx1) / 2
                bwidth = bx1 - bx0
                forced_side: str | None = None
                if bwidth < page_width * 0.6:
                    forced_side = "recevante" if bcenter < page_width / 2 else "visiteuse"

                head_txt = _header_text(table).lower()
                flat = " ".join(_clean(c) for r in table for c in r).lower()

                if "date :" in flat and "résultat" in flat:
                    _parse_meta(table, ms)
                elif "arbitre centre" in flat:
                    _parse_officials(table, ms)
                elif "motif" in head_txt:
                    _parse_discipline(table, ms, page, tbl, verts=_est_carton_vert(page, tbl.bbox))
                elif "localisation" in head_txt:
                    _parse_injuries(table, ms)
                elif "type but" in head_txt:
                    _parse_scorers(table, ms)
                elif ("n° licence" in flat and "min (+)" in flat
                      and "motif" not in flat and "localisation" not in flat
                      and "type but" not in flat):
                    _parse_subs(table, ms)
                else:
                    triplets = [t for r in table
                                for t in _scan_lineup_row([_clean(c) for c in r])]
                    if len(triplets) >= 2:
                        first_num = triplets[0][0]
                        titulaire = first_num <= 11
                        _parse_lineup(table, ms, titulaire, forced_side)
                        seen_titulaires = seen_titulaires or titulaire
                    elif "signature" not in flat and _est_table_encadrement(table):
                        _parse_staff(table, ms, forced_side)

        # Ids de club : on reutilise le texte deja extrait (cache).
        clubs = re.findall(r"-\s*(\d{6})\b", page0_text)
        if clubs:
            ms.club_recevant_id = clubs[0]
        if len(clubs) > 1:
            ms.club_visiteur_id = clubs[1]

    by_lic = {p.licence: f"{p.nom} {p.prenom}".strip()
              for p in ms.compo_recevante + ms.compo_visiteuse if p.licence}
    for s in ms.remplacements:
        s.sortant_nom = by_lic.get(s.sortant_licence) or _split_name(s.sortant_nom)[0]
        s.entrant_nom = by_lic.get(s.entrant_licence) or _split_name(s.entrant_nom)[0]

    return ms


def to_dict(ms: MatchSheet) -> dict:
    return asdict(ms)


def _process_one_pdf(args: tuple[Path, Path]) -> tuple[str, str | None]:
    """Parse un PDF et ecrit son JSON. Top-level pour etre picklable
    par multiprocessing.ProcessPoolExecutor."""
    pdf_path, out_dir = args
    try:
        ms = parse_fmi(pdf_path)
        (out_dir / f"{pdf_path.stem}.json").write_text(
            json.dumps(to_dict(ms), ensure_ascii=False, indent=2))
        return (pdf_path.name, None)
    except Exception as exc:                       # noqa: BLE001
        return (pdf_path.name, str(exc))


def main():
    ap = argparse.ArgumentParser(description="Parseur de Feuille de Match FFF")
    ap.add_argument("input", help="fichier PDF ou dossier (avec --batch)")
    ap.add_argument("-o", "--output", help="fichier / dossier de sortie")
    ap.add_argument("--batch", action="store_true",
                    help="traiter tous les .pdf d'un dossier")
    args = ap.parse_args()

    src = Path(args.input)
    if args.batch:
        out_dir = Path(args.output or "out")
        out_dir.mkdir(exist_ok=True, parents=True)
        pdfs = sorted(src.glob("*.pdf"))

        # Parallelisation : 1 process par CPU disponible (cap a 8 pour
        # eviter trop de pression memoire). pdfplumber/pdfminer est
        # CPU-bound (parsing pur Python).
        import os
        from concurrent.futures import ProcessPoolExecutor
        n_workers = min(8, max(1, os.cpu_count() or 1))
        tasks = [(p, out_dir) for p in pdfs]
        # Sequentiel si un seul PDF ou un seul CPU.
        if len(pdfs) <= 1 or n_workers <= 1:
            for task in tasks:
                name, err = _process_one_pdf(task)
                if err:
                    print(f"ERR  {name} : {err}", file=sys.stderr)
                else:
                    print(f"OK   {name}")
        else:
            with ProcessPoolExecutor(max_workers=n_workers) as ex:
                for name, err in ex.map(_process_one_pdf, tasks):
                    if err:
                        print(f"ERR  {name} : {err}", file=sys.stderr)
                    else:
                        print(f"OK   {name}")
        print(f"\n{len(pdfs)} feuille(s) traitee(s) -> {out_dir}/")
    else:
        ms = parse_fmi(src)
        payload = json.dumps(to_dict(ms), ensure_ascii=False, indent=2)
        if args.output:
            Path(args.output).write_text(payload)
            print(f"Ecrit -> {args.output}")
        else:
            print(payload)


if __name__ == "__main__":
    main()
