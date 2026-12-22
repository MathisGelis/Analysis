"use client";
// src/features/arbitres/components/ArbitresFiltrable.tsx
//
// Vue filtrable des arbitres pour MON championnat. La liste affiche
// les stats DECOMPOSEES sur le championnat de l'equipe propre (saison
// + competitionLibelle + poule). Pour comparer entre saisons, voir la
// fiche detaillee d'un arbitre.
//
// Filtres : recherche texte par nom, role (principal/assistant/autre),
// profil (Permissif/Standard/Strict/Sans profil).

import { NbCartons } from "@/shared/ui/FaitsMatch";
import Link from "next/link";
import { Fragment, useEffect, useMemo, useState } from "react";
import { ChevronRight, Filter, Search, X } from "lucide-react";

import { groupeArbitre, lireParticipations, participationDuChampionnat, trierArbitres, type FiltreChampionnat } from "@/features/arbitres/lib/arbitres-liste";

interface ParticipationChamp {
  saisonId: string | null;
  saisonNom: string | null;
  anneeDebut: number;
  competitionLibelle: string | null;
  poule: string | null;
  matchsOfficies: number;
  matchsPrincipal: number;
  matchsAssistant: number;
  matchsAutre: number;
  cartonsJaunesDonnes: number;
  cartonsRougesDonnes: number;
  profil: string | null;
  motifsTop: string | null;
  noteMoyenne: number | null;
}
interface Arbitre {
  id: string;
  nom: string;
  prenom?: string | null;
  matchsOfficies: number;
  matchsPrincipal?: number;
  matchsAssistant?: number;
  matchsAutre?: number;
  roles?: string | null;
  cartonsJaunesDonnes?: number;
  cartonsRougesDonnes?: number;
  profil?: string | null;
  motifsTop?: string | null;
  noteMoyenne?: number | null;
  participations?: string | null;   // JSON serialise
}

type Filtre = FiltreChampionnat;

const TAILLE_PAGE = 40;

const ROLES_LABEL: Record<string, string> = {
  principal: "Principal",
  assistant: "Assistant",
  autre: "Autre",
};
const PROFILS = ["Permissif", "Standard", "Strict", "sans_profil"] as const;
const PROFILS_LABEL: Record<string, string> = {
  Permissif: "Permissif",
  Standard: "Standard",
  Strict: "Strict",
  sans_profil: "Sans profil",
};

export function ArbitresFiltrable({
  arbitres, championnat,
}: {
  arbitres: Arbitre[];
  championnat: Filtre | null;
}) {
  const [q, setQ] = useState("");
  const [roles, setRoles] = useState<Set<string>>(new Set());
  const [profils, setProfils] = useState<Set<string>>(new Set());
  // Affichage progressif : le championnat compte des centaines d'arbitres, les
  // rendre tous d'un coup donnait une page de 15 000 px.
  const [limite, setLimite] = useState(TAILLE_PAGE);
  useEffect(() => { setLimite(TAILLE_PAGE); }, [q, roles, profils]);

  // 1) Decompose chaque arbitre en ses stats EFFECTIVES :
  //    - si on a un championnat propre : stats du JSON `participations`
  //      filtre sur ce championnat (et arbitres absents -> exclus)
  //    - sinon : on retombe sur les stats GLOBALES de l'arbitre (cumul
  //      toutes saisons/categories) — comportement de repli quand aucune
  //      equipe propre n'a pu etre resolue (nouveau compte sans cookie
  //      et sans equipe dans le club).
  type Stats = {
    matchsOfficies: number;
    matchsPrincipal: number;
    matchsAssistant: number;
    matchsAutre: number;
    cartonsJaunesDonnes: number;
    cartonsRougesDonnes: number;
    profil: string | null;
    motifsTop: string | null;
    noteMoyenne: number | null;
  };
  const arbitresChamp = useMemo(() => {
    if (!championnat) {
      // Pas de championnat propre -> stats globales pour chaque arbitre.
      return arbitres.map((a) => ({
        ...a,
        _stats: {
          matchsOfficies: a.matchsOfficies ?? 0,
          matchsPrincipal: a.matchsPrincipal ?? 0,
          matchsAssistant: a.matchsAssistant ?? 0,
          matchsAutre: a.matchsAutre ?? 0,
          cartonsJaunesDonnes: a.cartonsJaunesDonnes ?? 0,
          cartonsRougesDonnes: a.cartonsRougesDonnes ?? 0,
          profil: a.profil ?? null,
          motifsTop: a.motifsTop ?? null,
          noteMoyenne: a.noteMoyenne ?? null,
        } as Stats,
      }));
    }
    // Sinon : filtre sur championnat + stats SPECIFIQUES extraites du JSON.
    return arbitres
      .map((a) => {
        const match = participationDuChampionnat(lireParticipations<ParticipationChamp>(a.participations), championnat);
        if (!match) return null;
        return {
          ...a,
          _stats: {
            matchsOfficies: match.matchsOfficies,
            matchsPrincipal: match.matchsPrincipal,
            matchsAssistant: match.matchsAssistant,
            matchsAutre: match.matchsAutre,
            cartonsJaunesDonnes: match.cartonsJaunesDonnes,
            cartonsRougesDonnes: match.cartonsRougesDonnes,
            profil: match.profil,
            motifsTop: match.motifsTop,
            noteMoyenne: match.noteMoyenne,
          } as Stats,
        };
      })
      .filter((a): a is NonNullable<typeof a> => a !== null);
  }, [arbitres, championnat]);

  const toggle = (set: Set<string>, val: string, setter: (s: Set<string>) => void) => {
    const next = new Set(set);
    if (next.has(val)) next.delete(val); else next.add(val);
    setter(next);
  };

  const filtered = useMemo(() => {
    const qq = q.trim().toLowerCase();
    const gardes = arbitresChamp.filter((a) => {
      if (qq && !`${a.prenom ?? ""} ${a.nom}`.toLowerCase().includes(qq)) return false;
      // Filtre roles : evalue sur les stats EFFECTIVES (par champ ou globales).
      if (roles.size > 0) {
        const s = a._stats;
        const has = (r: string) =>
          (r === "principal" && s.matchsPrincipal > 0)
          || (r === "assistant" && s.matchsAssistant > 0)
          || (r === "autre" && s.matchsAutre > 0);
        let ok = false;
        for (const r of roles) if (has(r)) { ok = true; break; }
        if (!ok) return false;
      }
      // Filtre profil : evalue sur les stats effectives.
      if (profils.size > 0) {
        const p = a._stats.profil ?? "sans_profil";
        if (!profils.has(p)) return false;
      }
      return true;
    });
    // Les arbitres principaux d'abord (du plus au moins de matchs au centre), puis les autres, du plus au moins sollicite.
    return trierArbitres(gardes);
  }, [arbitresChamp, q, roles, profils]);

  // Deux groupes visibles : on les annonce par un intertitre. Un seul : inutile.
  const deuxGroupes = useMemo(() => new Set(filtered.map((a) => groupeArbitre(a._stats))).size > 1, [filtered]);
  const hasFilter = q.trim() !== "" || roles.size > 0 || profils.size > 0;
  const reset = () => { setQ(""); setRoles(new Set()); setProfils(new Set()); };

  return (
    <div className="space-y-4">
      {/* Barre de filtres */}
      <div className="panel p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="h-section flex items-center gap-2">
            <Filter size={11} className="text-accent"/>Filtres
          </div>
          {hasFilter && (
            <button onClick={reset}
              className="btn text-xs flex items-center gap-1">
              <X size={11}/> Réinitialiser
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 px-3 py-1.5 rounded-md border border-line bg-panel-inset max-w-xs">
          <Search size={13} className="text-faint"/>
          <input value={q} onChange={(e) => setQ(e.target.value)}
            placeholder="Rechercher un nom"
            className="bg-transparent outline-none text-sm flex-1 text-ink placeholder:text-faint"/>
        </div>

        <div className="flex gap-6 flex-wrap">
          <div>
            <div className="text-[10px] uppercase tracking-wider text-faint mb-1.5">Rôle</div>
            <div className="flex gap-1.5 flex-wrap">
              {Object.entries(ROLES_LABEL).map(([k, label]) => {
                const on = roles.has(k);
                return (
                  <button key={k} type="button" aria-pressed={on}
                    onClick={() => toggle(roles, k, setRoles)}
                    className={`badge text-[10px] ${on ? "badge-accent" : "text-muted"}`}>
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="text-[10px] uppercase tracking-wider text-faint mb-1.5">Profil</div>
            <div className="flex gap-1.5 flex-wrap">
              {PROFILS.map((p) => {
                const on = profils.has(p);
                return (
                  <button key={p} type="button" aria-pressed={on}
                    onClick={() => toggle(profils, p, setProfils)}
                    className={`badge text-[10px] ${on
                      ? (p === "Strict" ? "badge-danger"
                        : p === "Permissif" ? "badge-accent"
                        : p === "Standard" ? "badge-amber" : "badge-accent")
                      : "text-muted"}`}>
                    {PROFILS_LABEL[p]}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="text-[11px] text-faint">
          {filtered.length} arbitre{filtered.length > 1 ? "s" : ""}
          {hasFilter ? ` sur ${arbitresChamp.length}` : ""}
          {championnat ? (
            <span> · stats sur {championnat.competitionLibelle ?? "ce championnat"}
              {championnat.poule ? ` (Poule ${championnat.poule})` : ""}
            </span>
          ) : (
            <span> · stats globales (sélectionne une équipe pour filtrer)</span>
          )}
        </div>
      </div>

      {filtered.length === 0 ? (
        <section className="panel p-8 text-sm text-muted text-center">
          {arbitresChamp.length === 0
            ? "Aucun arbitre n'a encore officie dans ce championnat."
            : "Aucun arbitre ne correspond à ces filtres."}
        </section>
      ) : (
        <section className="panel p-5">
          <table className="table-fm">
            <thead>
              <tr>
                <th>Arbitre</th>
                <th className="text-center max-sm:hidden">Rôles</th>
                <th className="text-center" title="Matchs arbitres au centre">Princ.</th>
                <th className="text-center" title="Matchs officies"><span className="max-sm:hidden">Officies</span><span className="sm:hidden">Match</span></th>
                <th className="text-center" title="Cartons jaunes donnes"><span className="max-sm:hidden">CJ donnes</span><span className="sm:hidden">CJ</span></th>
                <th className="text-center" title="Cartons rouges donnes"><span className="max-sm:hidden">CR donnes</span><span className="sm:hidden">CR</span></th>
                <th className="max-sm:hidden">Profil</th>
                <th className="max-sm:hidden">Note moy.</th>
                <th className="max-sm:hidden">Motifs fréquents</th>
                <th className="text-right"><span className="sr-only">Fiche</span></th>
              </tr>
            </thead>
            <tbody>
              {filtered.slice(0, limite).map((a, i, vus) => {
                const s = a._stats;
                const groupe = groupeArbitre(s);
                const nouveauGroupe = deuxGroupes && (i === 0 || groupeArbitre(vus[i - 1]._stats) !== groupe);
                const rolesArr: string[] = [];
                if (s.matchsPrincipal > 0) rolesArr.push("principal");
                if (s.matchsAssistant > 0) rolesArr.push("assistant");
                if (s.matchsAutre > 0) rolesArr.push("autre");
                return (
                  <Fragment key={a.id}>
                  {nouveauGroupe && (
                    <tr>
                      <th colSpan={10} scope="colgroup" className="bg-transparent! !py-2 text-left h-section">
                        {groupe === "principal" ? "Arbitres principaux" : "Assistants et autres rôles uniquement"}
                      </th>
                    </tr>
                  )}
                  <tr>
                    <td>
                      <Link href={`/arbitres/${a.id}`} className="font-semibold hover:text-accent">
                        <span className="text-faint mr-1">{a.prenom}</span>{a.nom}
                      </Link>
                    </td>
                    <td className="text-center max-sm:hidden">
                      <div className="flex gap-1 justify-center flex-wrap">
                        {rolesArr.map((r) => (
                          <span key={r} className="badge text-[9px]">
                            {ROLES_LABEL[r]}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="text-center tabular-nums font-semibold">{s.matchsPrincipal || <span className="text-faint">—</span>}</td>
                    <td className="text-center tabular-nums">{s.matchsOfficies}</td>
                    <td className="text-center"><NbCartons couleur="jaune" n={s.cartonsJaunesDonnes} /></td>
                    <td className="text-center"><NbCartons couleur="rouge" n={s.cartonsRougesDonnes} /></td>
                    <td className="max-sm:hidden">
                      {s.profil ? (
                        <span className={`badge ${
                          s.profil === "Strict" ? "badge-danger"
                          : s.profil === "Permissif" ? "badge-accent" : "badge-amber"
                        }`}>{s.profil}</span>
                      ) : <span className="text-faint">—</span>}
                    </td>
                    <td className="font-semibold text-accent tabular-nums max-sm:hidden">
                      {s.noteMoyenne != null ? s.noteMoyenne.toFixed(1) : <span className="text-faint">—</span>}
                    </td>
                    <td className="text-[11px] text-faint max-sm:hidden">{s.motifsTop ?? ""}</td>
                    <td className="text-right">
                      <Link href={`/arbitres/${a.id}`} className="btn text-xs"
                        aria-label={`Fiche de ${[a.prenom, a.nom].filter(Boolean).join(" ")}`}>
                        <ChevronRight size={11} aria-hidden/>
                      </Link>
                    </td>
                  </tr>
                  </Fragment>
                );
              })}
            </tbody>
          </table>
          {filtered.length > limite && (
            <div className="flex justify-center pt-4">
              <button className="btn text-xs" onClick={() => setLimite((l) => l + TAILLE_PAGE)}>
                Afficher {Math.min(TAILLE_PAGE, filtered.length - limite)} de plus
                ({filtered.length - limite} restants)
              </button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
