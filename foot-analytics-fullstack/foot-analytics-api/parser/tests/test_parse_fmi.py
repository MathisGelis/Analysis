"""Tests de non-regression du parser FMI (pdfplumber).

Lancer depuis foot-analytics-api/parser :
    pip install -r requirements-dev.txt
    pytest tests
"""
from __future__ import annotations

import re
from pathlib import Path

import pytest

import parse_fmi as p

PARSER_DIR = Path(__file__).resolve().parent.parent
FIXTURES = Path(__file__).resolve().parent / "fixtures"
# Feuille reelle ANONYMISEE (outils/anonymiser_fmi.py) : noms, prenoms et licences fictifs, mise en page d'origine.
REFERENCE = FIXTURES / "FMI_reference_anonyme.pdf"

# Toutes les feuilles disponibles dans fixtures/ (dont la reference).
TOUS_LES_PDFS = sorted(FIXTURES.glob("*.pdf"))


@pytest.fixture(scope="module")
def neuville():
    return p.to_dict(p.parse_fmi(REFERENCE))


# --------------------------------------------------------------------------- #
#  Feuille de reference : valeurs exactes
# --------------------------------------------------------------------------- #
def test_fmi_neuville1_valeurs_exactes(neuville):
    d = neuville
    assert d["numero_match"] == "53415223"
    assert d["date"] == "18/01/2026"
    assert d["heure"] == "15:00"
    assert d["competition"] == "Seniors D2 / Phase Unique"
    assert d["poule"] == "C"
    assert d["terrain"] == "STADE JEAN OBOUSSIER 2"
    assert d["equipe_recevante"] == "Neuville S/S 2"
    assert d["equipe_visiteuse"] == "F.C. Meys Grezieu 1"
    assert (d["club_recevant_id"], d["club_visiteur_id"]) == ("504275", "560530")
    assert (d["score_recevant"], d["score_visiteur"]) == (2, 0)
    assert d["source_fichier"] == "FMI_reference_anonyme.pdf"


def test_fmi_neuville1_officiels_et_encadrement(neuville):
    roles = {o["role"]: o["nom_complet"] for o in neuville["officiels"]}
    assert roles["Arbitre centre"] == "DOPAMAD Defari"
    assert roles["Arbitre assistant 1"] == "LONIMIPE Pasek"
    assert len(neuville["officiels"]) == 5
    cotes = sorted(s["equipe"] for s in neuville["encadrement"])
    assert cotes == ["recevante", "recevante", "visiteuse", "visiteuse"]


def test_fmi_neuville1_compositions(neuville):
    dom, ext = neuville["compo_recevante"], neuville["compo_visiteuse"]
    assert (len(dom), len(ext)) == (14, 13)
    assert sum(j["titulaire"] for j in dom) == 11
    assert sum(j["titulaire"] for j in ext) == 11
    assert [j["nom"] for j in dom if j["capitaine"]] == ["LUDENOZ"]
    assert [j["nom"] for j in ext if j["capitaine"]] == ["BOBUVONUVO"]
    assert dom[0]["nom"] == "POKOREK" and dom[0]["numero"] == 1


def test_fmi_neuville1_evenements(neuville):
    assert len(neuville["remplacements"]) == 5
    assert len(neuville["cartons"]) == 6
    assert len(neuville["blessures"]) == 1
    couleurs = sorted(c["couleur"] for c in neuville["cartons"])
    assert couleurs == ["jaune"] * 5 + ["rouge"]
    rouge = next(c for c in neuville["cartons"] if c["couleur"] == "rouge")
    assert rouge["joueur"] == "LUDENOZ Dofufulik" and rouge["minute"] == 59
    assert neuville["blessures"][0]["localisation"] == "Cheville droite"
    # Temps additionnel : 90' + 3'
    additionnel = next(c for c in neuville["cartons"] if c["arret"] == 3)
    assert additionnel["minute"] == 90


def test_fmi_neuville1_score_sans_buteurs(neuville):
    """La FMI de reference affiche 2-0 mais son tableau BUTEURS est vide :
    le parser ne doit ni inventer de buteurs ni echouer. Le score vient de
    l'en-tete, jamais du nombre de buteurs."""
    assert neuville["score_recevant"] + neuville["score_visiteur"] == 2
    assert neuville["buteurs"] == []


# --------------------------------------------------------------------------- #
#  Invariants valables pour TOUTE feuille (reference + fixtures/*.pdf)
# --------------------------------------------------------------------------- #
@pytest.mark.parametrize("pdf", TOUS_LES_PDFS, ids=lambda x: x.name)
def test_invariants_generiques(pdf):
    d = p.to_dict(p.parse_fmi(pdf))

    assert re.fullmatch(r"\d{6,10}", d["numero_match"] or ""), "numero de match illisible"
    assert re.fullmatch(r"\d{2}/\d{2}/\d{4}", d["date"] or ""), "date au format JJ/MM/AAAA"
    assert d["equipe_recevante"] and d["equipe_visiteuse"]
    assert d["equipe_recevante"] != d["equipe_visiteuse"]
    assert isinstance(d["score_recevant"], int) and isinstance(d["score_visiteur"], int)

    for cle in ("compo_recevante", "compo_visiteuse"):
        compo = d[cle]
        assert sum(j["titulaire"] for j in compo) == 11, f"{cle} : 11 titulaires attendus"
        licences = [j["licence"] for j in compo if j["licence"]]
        assert len(licences) == len(set(licences)), f"{cle} : licence en double"
        assert sum(j["capitaine"] for j in compo) <= 1, f"{cle} : plusieurs capitaines"

    for c in d["cartons"]:
        assert c["couleur"] in {"jaune", "rouge"}
        assert c["joueur"]
    # Le fair-play n'est jamais melange aux sanctions.
    for c in d["cartons_verts"]:
        assert c["couleur"] == "vert"
    for r in d["remplacements"]:
        assert r["equipe"] in {"recevante", "visiteuse"}
        assert r["minute"] is None or 0 <= r["minute"] <= 130


# --------------------------------------------------------------------------- #
#  Utilitaires
# --------------------------------------------------------------------------- #
@pytest.mark.parametrize("libelle,attendu", [
    ("90' + 3'", (90, 3)),
    ("59' + 0'", (59, 0)),
    ("22'", (22, 0)),
    ("", (None, 0)),
    (None, (None, 0)),
])
def test_minute(libelle, attendu):
    assert p._minute(libelle) == attendu


@pytest.mark.parametrize("token,attendu", [
    ("10 - KIFIRIS Nani", ("KIFIRIS", "Nani", 10)),
    ("LUDENOZ Dofufulik (Capitaine)", ("LUDENOZ", "Dofufulik", None)),
    ("MOL BUDAV Fegu", ("MOL BUDAV", "Fegu", None)),
])
def test_split_name(token, attendu):
    assert p._split_name(token) == attendu


@pytest.mark.parametrize("motif,couleur", [
    ("Brutalité", "rouge"),
    ("Deuxième avertissement", "rouge"),
    ("Enfreindre avec persistance les Lois du Jeu", "jaune"),
    ("", "jaune"),
])
def test_couleur_carton(motif, couleur):
    assert p._card_color(motif) == couleur


# --------------------------------------------------------------------------- #
#  Cartons : couleur lue sur l'icone, cartons verts a part
# --------------------------------------------------------------------------- #
def _tableaux_motif(pdf_path):
    """(page, tableau, en-tete) de chaque tableau a colonne Motif de la feuille."""
    import pdfplumber
    with pdfplumber.open(pdf_path) as pdf:
        pages = list(pdf.pages)
        out = []
        for page in pages:
            for tbl in page.find_tables():
                table = tbl.extract()
                if table and "motif" in p._header_text(table).lower():
                    out.append((page, tbl, table))
        return [(pg, t, tb, p._est_carton_vert(pg, t.bbox)) for pg, t, tb in out]


def test_couleur_lue_sur_l_icone_pas_deviner_d_apres_le_motif():
    import pdfplumber
    with pdfplumber.open(REFERENCE) as pdf:
        page = pdf.pages[1]
        tbl = next(t for t in page.find_tables() if "motif" in p._header_text(t.extract()).lower())
        couleurs = [p._couleur_icone(page, tbl.rows[i].cells[3]) for i in range(1, len(tbl.rows))]
    assert couleurs == ["jaune", "rouge", "jaune", "jaune", "jaune", "jaune"]


def test_couleur_icone_absente_ou_illisible_donne_none():
    assert p._couleur_icone(None, (0, 0, 10, 10)) is None
    assert p._couleur_icone(object(), None) is None
    assert p._couleur_icone(object(), (0, 0, 10, 10)) is None          # page sans .images : jamais bloquant


@pytest.mark.parametrize("rgb,attendu", [
    ((255, 215, 0), "jaune"), ((250, 240, 20), "jaune"),
    ((230, 20, 20), "rouge"), ((255, 0, 0), "rouge"),
    ((30, 170, 60), "vert"), ((0, 200, 0), "vert"),
    ((128, 128, 128), None),
])
def test_classer_couleur(rgb, attendu):
    assert p._classer_couleur(rgb) == attendu


def test_tableau_carton_vert_distingue_du_tableau_discipline_par_son_titre():
    tableaux = _tableaux_motif(REFERENCE)
    # La feuille de reference a un tableau DISCIPLINE (6 lignes) et un tableau CARTON VERT vide.
    assert [est_vert for *_, est_vert in tableaux] == [False, True]


def test_carton_vert_range_a_part_et_jamais_compte_comme_sanction():
    ms = p.MatchSheet()
    table = [
        ["Equipe", "N° licence", "NOM Prénom", "Motif"],
        ["Neuville S/S", "9976714585", "4 - LUDENOZ Dofufulik", ""],
        ["F.C. Meys Grezieu", "9925091589", "13 - REPELEN Gekavogiv", "34' + 0'"],
    ]
    p._parse_discipline(table, ms, verts=True)
    assert ms.cartons == []
    assert [(c.joueur, c.couleur, c.motif, c.minute) for c in ms.cartons_verts] == [
        ("LUDENOZ Dofufulik", "vert", "", None),
        ("REPELEN Gekavogiv", "vert", "", 34),
    ]


def test_sanction_sans_icone_retombe_sur_le_motif():
    ms = p.MatchSheet()
    table = [
        ["Equipe", "N° licence", "NOM Prénom", "Motif", None, "Informations complémentaires", "Min (+)"],
        ["A", "9976714585", "4 - LUDENOZ Dofufulik", "", "Commet un acte de brutalité", "", "59' + 0'"],
        ["A", "9953964748", "6 - MOL BUDAV Fegu", "", "Comportement antisportif", "", "19' + 0'"],
    ]
    p._parse_discipline(table, ms)
    assert [c.couleur for c in ms.cartons] == ["rouge", "jaune"]
    assert ms.cartons_verts == []


def test_minute_pure_exclue_des_motifs():
    """Une cellule "22'" est une minute, pas un motif de carton."""
    assert p.MINUTE_LIKE_RE.match("22'")
    assert p.MINUTE_LIKE_RE.match("90' + 3'")
    assert not p.MINUTE_LIKE_RE.match("Contestation")


# --------------------------------------------------------------------------- #
#  Table du banc : reconnue par sa structure, pas par la presence d'un "E/DR"
# --------------------------------------------------------------------------- #
VIDE6 = ["", "", "", "", "", ""]


def test_table_du_banc_sans_delegue_de_rencontre_est_reconnue():
    """Feuille ou aucun membre du banc n'est delegue (DR) : avant, le banc entier etait ignore."""
    table = [
        ["DUPONT Jean", "9940418087", "E", "MARTIN Luc", "9928669728", "E"],
        ["BERNARD Paul", "9929068471", "D", "", "", ""],
        ["LEROY Marc", "9965216019", "M", "PETIT Yann", "2512345678", "A"],
        VIDE6,
    ]
    assert p._est_table_encadrement(table)
    ms = p.MatchSheet()
    p._parse_staff(table, ms)
    assert [(s.nom_complet, s.fonction, s.equipe) for s in ms.encadrement] == [
        ("DUPONT Jean", "E", "recevante"), ("MARTIN Luc", "E", "visiteuse"),
        ("BERNARD Paul", "D", "recevante"),
        ("LEROY Marc", "M", "recevante"), ("PETIT Yann", "A", "visiteuse"),
    ]


@pytest.mark.parametrize("fonction", ["E/DR", "D/DR", "A/DR", "E / DR", "e/dr", "M", "DR"])
def test_table_du_banc_reconnue_quelle_que_soit_la_fonction(fonction):
    assert p._est_table_encadrement([["DUPONT Jean", "9940418087", fonction, "", "", ""]])


def test_table_du_banc_avec_un_seul_cote_renseigne():
    assert p._est_table_encadrement([["", "", "", "MARTIN Luc", "9928669728", "E"]])


@pytest.mark.parametrize("table", [
    [],
    [VIDE6, VIDE6],
    # Composition : numero, nom, licence.
    [["1", "POKOREK Mekur", "9962255817", "2", "VIGUSAGUZ Zamud", "9910691378"]],
    # Arbitres et delegues : role, nom, licence.
    [["Arbitre centre", "DOPAMAD Defari", "9948075103", "Arbitre assistant 1", "LONIMIPE Pasek", "9912115739"]],
    # Licence valide mais pas de fonction de banc.
    [["DUPONT Jean", "9940418087", "Signature du capitaine", "", "", ""]],
])
def test_ce_qui_n_est_pas_un_banc_n_est_pas_reconnu(table):
    assert not p._est_table_encadrement(table)


def test_reference_encadrement_complet(neuville):
    """La feuille de reference : les quatre membres du banc, avec leur cote et leur fonction."""
    staff = {(s["nom_complet"], s["fonction"], s["equipe"]) for s in neuville["encadrement"]}
    assert ("BUVORAS Nadi", "E/DR", "recevante") in staff
    assert ("FEVUMAZ GIS LAGUREZ Vafu Fotodolo", "E", "visiteuse") in staff
    assert len(staff) == 4


# --------------------------------------------------------------------------- #
#  « Expl : 2 avt » : exclusion pour deux avertissements = un carton ROUGE
# --------------------------------------------------------------------------- #
ENTETE_DISCIPLINE = ["Equipe", "N° licence", "NOM Prénom", "Motif", "Informations complémentaires", "Min (+)"]


def _discipline(*lignes):
    ms = p.MatchSheet(source_fichier="synthetique.pdf")
    p._parse_discipline([ENTETE_DISCIPLINE, *lignes], ms)
    return ms.cartons


def test_expulsion_deux_avertissements_compte_comme_un_seul_rouge():
    cartons = _discipline(
        ["Club Test A", "9600000001", "10 - DUPONT Jean", "Comportement antisportif", "", "60' + 0'"],
        ["Club Test A", "9600000001", "10 - DUPONT Jean", "Comportement antisportif", "Expl : 2 avt", "61' + 0'"],
        ["Club Test A", "9600000002", "9 - MARTIN Paul", "Comportement antisportif", "", "22' + 0'"],
    )
    # Un seul rouge pour le joueur exclu (son premier avertissement est absorbe), les autres cartons inchanges.
    assert [(c.joueur, c.couleur, c.minute) for c in cartons] == [
        ("DUPONT Jean", "rouge", 61),
        ("MARTIN Paul", "jaune", 22),
    ]


def test_expulsion_deux_avertissements_ne_retire_que_le_jaune_du_joueur_exclu():
    cartons = _discipline(
        ["Club Test A", "9600000001", "10 - DUPONT Jean", "Comportement antisportif", "", "20' + 0'"],       # jaune ancien du meme joueur... 
        ["Club Test A", "9600000002", "9 - MARTIN Paul", "Comportement antisportif", "", "22' + 0'"],
        ["Club Test A", "9600000001", "10 - DUPONT Jean", "Comportement antisportif", "Expl : 2 avt", "61' + 0'"],
        ["Club Test B", "9600000001", "10 - DURAND Luc", "Comportement antisportif", "", "30' + 0'"],   # autre equipe : intact
    )
    assert [(c.equipe, c.joueur, c.couleur) for c in cartons] == [
        ("Club Test A", "MARTIN Paul", "jaune"),
        ("Club Test A", "DUPONT Jean", "rouge"),
        ("Club Test B", "DURAND Luc", "jaune"),
    ]


def test_expulsion_sans_jaune_precedent_reste_un_rouge():
    cartons = _discipline(["Club Test A", "9600000001", "10 - DUPONT Jean", "Comportement antisportif", "Expl : 2 avt", "61' + 0'"])
    assert [(c.joueur, c.couleur) for c in cartons] == [("DUPONT Jean", "rouge")]


@pytest.mark.parametrize("information", ["Expl : 2 avt", "Expl: 2 avt", "EXPL : 2 AVT", "Expl. : 2 avt", "Expulsion : 2 avertissements", "Expl : deux avt"])
def test_expulsion_deux_avertissements_ecritures_courantes(information):
    cartons = _discipline(["Club Test A", "9600000001", "10 - DUPONT Jean", "Comportement antisportif", information, "61' + 0'"])
    assert cartons[0].couleur == "rouge"


@pytest.mark.parametrize("information", ["", "Blessé", "2 avt", "Expl : 1 avt"])
def test_une_information_ordinaire_ne_change_pas_la_couleur(information):
    cartons = _discipline(["Club Test A", "9600000001", "10 - DUPONT Jean", "Comportement antisportif", information, "61' + 0'"])
    assert cartons[0].couleur == "jaune"


# --------------------------------------------------------------------------- #
#  Couleurs des clubs, lues sur les ecussons
# --------------------------------------------------------------------------- #
BLANC, NOIR, GRIS = (255, 255, 255), (0, 0, 0), (140, 140, 140)
BLEU, ROUGE, VERT = (20, 70, 140), (200, 40, 50), (20, 130, 60)


def test_couleurs_de_la_feuille_de_reference(neuville):
    # Un ecusson bleu marine et rouge, un ecusson rouge et bleu.
    assert neuville["couleurs_recevante"] == ["#174987", "#c62a37"]
    assert neuville["couleurs_visiteuse"] == ["#f61907", "#3557f8"]


@pytest.mark.parametrize("pixels, attendu", [
    ([BLANC] * 500 + [BLEU] * 300 + [ROUGE] * 200, ["#14468c", "#c82832"]),         # deux couleurs, la principale d'abord
    ([BLANC] * 500 + [BLEU] * 300, ["#14468c"]),                                   # une seule couleur, sur fond blanc
    ([BLANC] * 500 + [BLEU] * 300 + [ROUGE] * 5, ["#14468c"]),                      # un detail n'est pas une couleur du club
    ([BLANC] * 500 + [VERT] * 300 + [NOIR] * 200, ["#14823c", "#111111"]),          # vert et noir
    ([BLEU] * 300 + [ROUGE] * 200 + [NOIR] * 400, ["#14468c", "#c82832"]),          # le noir ne passe pas devant deux vraies couleurs
    ([BLANC] * 500 + [NOIR] * 300, ["#111111"]),                                   # noir et blanc
    ([BLANC] * 500 + [GRIS] * 300, []),                                            # image grise par defaut : rien
    ([BLANC] * 900, []),
    ([], []),
])
def test_couleurs_dominantes(pixels, attendu):
    assert p._dominantes(pixels) == attendu


def test_couleurs_dominantes_regroupe_les_nuances():
    nuances = [(20 + k % 12, 70 + k % 12, 140 + k % 12) for k in range(400)]
    assert len(p._dominantes(nuances)) == 1


class FaussePage:
    """Une page reduite a ce que lit _couleurs_ecussons : le titre, des images de couleur unie et leur position."""

    width, height, bbox = 595, 842, (0, 0, 595, 842)

    def __init__(self, images, titre=True):
        self.couleurs = {(x0, top): c for x0, top, _, _, c in images}
        self.images = [{"x0": x0, "top": top, "x1": x0 + l, "bottom": top + h, "srcsize": (100, 100)} for x0, top, l, h, _ in images]
        self.titre = titre

    def search(self, *_args, **_kwargs):
        return [{"text": "COMPOSITION", "top": 222, "bottom": 232}] if self.titre else []

    def crop(self, zone):
        from types import SimpleNamespace

        from PIL import Image
        couleur = self.couleurs[(zone[0], zone[1])]
        if couleur is None:
            raise ValueError("image illisible")
        image = Image.new("RGB", (60, 80), couleur)
        return SimpleNamespace(to_image=lambda resolution: SimpleNamespace(original=image))


LIGUE = (28, 22, 33, 35, VERT)
SIGNATURE = (40, 690, 60, 30, NOIR)


def test_ecussons_les_deux_images_sous_composition():
    page = FaussePage([LIGUE, (32, 233, 37, 40, BLEU), (531, 233, 30, 40, ROUGE), SIGNATURE])
    assert p._couleurs_ecussons(page) == (["#14468c"], ["#c82832"])


def test_ecussons_un_seul_club_en_a_un():
    page = FaussePage([LIGUE, (531, 233, 30, 40, ROUGE), SIGNATURE])
    assert p._couleurs_ecussons(page) == ([], ["#c82832"])


@pytest.mark.parametrize("page", [
    FaussePage([LIGUE, SIGNATURE]),                                                 # aucun ecusson
    FaussePage([(32, 233, 37, 40, BLEU)], titre=False),                             # gabarit inconnu
    FaussePage([(32, 233, 37, 40, None), (531, 233, 30, 40, ROUGE)]),               # image illisible
    FaussePage([(32, 233, 37, 40, BLEU), (531, 233, 37, 40, BLEU)]),                # meme image par defaut des deux cotes
    FaussePage([(32, 233, 8, 8, BLEU), (280, 233, 30, 40, ROUGE)]),                 # icone, image au centre
])
def test_ecussons_absents_ou_illisibles(page):
    assert p._couleurs_ecussons(page) == ([], [])


@pytest.mark.parametrize("page_geante, image_geante", [(True, False), (False, True)])
def test_pdf_demesure_jamais_dessine(page_geante, image_geante):
    # Dessiner une page ou une image enorme saturerait la memoire du serveur : on renonce aux couleurs, pas a l'import.
    page = FaussePage([(32, 233, 37, 40, BLEU), (531, 233, 30, 40, ROUGE)])
    page.crop = lambda _zone: pytest.fail("la page ne doit pas etre dessinee")
    if page_geante:
        page.height = 14400
    if image_geante:
        page.images[0]["srcsize"] = (20000, 20000)
    assert p._couleurs_ecussons(page) == ([], [])
    assert p._couleur_icone(page, (30, 230, 75, 280)) is None
