"use client";

// src/features/droits/components/DroitsPage.tsx
//
// Exercice des droits des personnes (administrateur) : on retrouve un joueur ou un compte, on exporte ce que l'app sait de lui (droit
// d'acces et portabilite), ou on l'efface apres un apercu de ce qui sera touche (droit a l'effacement ; une opposition a le meme
// effet). Chaque action laisse une trace au journal d'audit.

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Download, Scale, Search, Trash2 } from "lucide-react";

import { api, messageApi } from "@/shared/lib/api";
import { useFeedback } from "@/shared/lib/feedback-context";
import { AdminOnglets } from "@/shared/ui/AdminOnglets";
import { useUtilisateur } from "@/features/auth/lib/session-context";
import { useClubsParId } from "@/features/clubs/lib/clubs-context";

import { RegistreDemandes } from "./RegistreDemandes";
import { lignesBilan, nomFichierExport, nomPersonne, type TypePersonne } from "../lib/droits";

type Personne = Awaited<ReturnType<typeof api.droitsChercher>>[number];

export default function DroitsPage() {
  const router = useRouter();
  const moi = useUtilisateur();
  const clubs = useClubsParId();
  const { notifier, confirmer } = useFeedback();
  const [type, setType] = useState<TypePersonne>("joueurs");
  const [q, setQ] = useState("");
  const [resultats, setResultats] = useState<Personne[] | null>(null);
  const [choisie, setChoisie] = useState<Personne | null>(null);
  const [apercu, setApercu] = useState<Record<string, number> | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  useEffect(() => {
    if (moi && moi.role !== "admin") router.replace("/");
  }, [moi, router]);

  const changerType = (t: TypePersonne) => { setType(t); setResultats(null); setChoisie(null); setApercu(null); setErreur(null); };

  async function chercher(e: React.FormEvent) {
    e.preventDefault();
    setErreur(null); setChoisie(null); setApercu(null);
    try {
      setResultats(await api.droitsChercher(type, q));
    } catch (err) {
      setResultats(null);
      setErreur(messageApi(err, "Recherche impossible"));
    }
  }

  async function choisir(p: Personne) {
    setChoisie(p); setApercu(null); setErreur(null);
    try {
      setApercu((await api.droitsEffacer(type, p.id, true)).bilan);
    } catch (err) {
      setErreur(messageApi(err, "Aperçu impossible"));
    }
  }

  async function exporter() {
    if (!choisie) return;
    setEnCours(true);
    try {
      const donnees = await api.droitsExporter(type, choisie.id);
      const blob = new Blob([JSON.stringify(donnees, null, 2)], { type: "application/json" });
      const lien = document.createElement("a");
      lien.href = URL.createObjectURL(blob);
      lien.download = nomFichierExport(type, choisie.id, new Date());
      lien.click();
      URL.revokeObjectURL(lien.href);
      notifier.succes("Export téléchargé : il contient des données personnelles, supprime-le dès qu'il a été transmis.");
    } catch (err) {
      notifier.erreur(messageApi(err, "Export impossible"));
    } finally {
      setEnCours(false);
    }
  }

  async function effacer() {
    if (!choisie) return;
    const nom = nomPersonne(choisie);
    const ok = await confirmer({
      titre: `Effacer définitivement ${nom} ?`,
      message: type === "joueurs"
        ? "La fiche est anonymisée, ses blessures, notes et saisies supprimées, son nom retiré des feuilles de match et des plans de jeu. Cette action est irréversible."
        : "Le compte et ses sessions sont supprimés, son nom retiré des exercices qu'il a écrits. Cette action est irréversible.",
      danger: true,
    });
    if (!ok) return;
    setEnCours(true);
    try {
      await api.droitsEffacer(type, choisie.id, false);
      notifier.succes("Effacement effectué et tracé au journal.");
      setChoisie(null); setApercu(null);
      setResultats(await api.droitsChercher(type, q));
    } catch (err) {
      notifier.erreur(messageApi(err, "Effacement impossible"));
    } finally {
      setEnCours(false);
    }
  }

  const lignes = apercu ? lignesBilan(apercu) : [];

  return (
    <div className="space-y-6 fade-up" data-testid="droits">
      <header>
        <div className="h-section flex items-center gap-2"><Scale size={11} className="text-accent" />Administration</div>
        <h1 className="font-display text-2xl font-bold text-ink">Droits des personnes</h1>
        <p className="mt-1 max-w-2xl text-xs text-muted">
          Répondre à une demande d&apos;accès, de portabilité, d&apos;effacement ou d&apos;opposition. Chaque export et chaque effacement est tracé au
          journal d&apos;audit, sans nom. Une opposition se traite comme un effacement : la personne n&apos;est plus traitée.
        </p>
      </header>

      <AdminOnglets />

      <RegistreDemandes />

      <section className="panel space-y-4 p-5">
        <div role="group" aria-label="Type de personne" className="flex gap-2">
          {([["joueurs", "Joueur"], ["comptes", "Compte"]] as const).map(([id, libelle]) => (
            <button key={id} type="button" aria-pressed={type === id} onClick={() => changerType(id)}
              className={`min-h-9 rounded-full border px-4 py-1 text-sm font-semibold ${type === id ? "border-accent bg-accent/15 text-ink" : "border-line bg-surface text-muted hover:text-ink"}`}>
              {libelle}
            </button>
          ))}
        </div>

        <form onSubmit={chercher} className="flex flex-wrap items-end gap-2">
          <label className="relative min-w-[220px] flex-1">
            <span className="mb-1 block text-[11px] uppercase tracking-wider text-faint">{type === "joueurs" ? "Nom, prénom ou licence" : "Nom ou identifiant"}</span>
            <Search size={14} className="pointer-events-none absolute bottom-3 left-3 text-faint" aria-hidden />
            <input value={q} onChange={(e) => setQ(e.target.value)} className="inp w-full !pl-8" minLength={2} required />
          </label>
          <button type="submit" className="btn btn-primary">Rechercher</button>
        </form>

        {erreur && <p role="alert" className="text-sm text-danger">{erreur}</p>}
        {resultats && resultats.length === 0 && <p className="text-sm text-muted" data-testid="droits-aucun">Aucune personne trouvée.</p>}
        {resultats && resultats.length > 0 && (
          <ul className="grid gap-1.5 sm:grid-cols-2" data-testid="droits-resultats">
            {resultats.map((p) => (
              <li key={p.id}>
                <button type="button" onClick={() => void choisir(p)} aria-pressed={choisie?.id === p.id}
                  className={`w-full rounded-xl border px-3 py-2 text-left ${choisie?.id === p.id ? "border-accent bg-accent/10" : "border-line bg-surface hover:border-accent"}`}>
                  <div className="font-semibold text-ink">{nomPersonne(p)}{p.anonymise ? " (déjà anonymisé)" : ""}</div>
                  <div className="text-[11px] text-faint">{p.clubId ? clubs.get(p.clubId)?.nom ?? "Club" : "Sans club"}{p.reference ? ` · ${p.reference}` : ""}</div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {choisie && (
        <section className="panel space-y-4 p-5" aria-label="Actions" data-testid="droits-actions">
          <h2 className="font-display text-base font-bold text-ink">{nomPersonne(choisie)}</h2>
          <div>
            <div className="text-[11px] uppercase tracking-wider text-faint">Ce qu&apos;un effacement toucherait</div>
            {!apercu ? <p className="mt-1 text-sm text-muted">Chargement…</p> : lignes.length === 0 ? (
              <p className="mt-1 text-sm text-muted" data-testid="droits-rien">Rien à effacer : cette personne n&apos;a plus de donnée.</p>
            ) : (
              <ul className="mt-1 space-y-0.5 text-sm" data-testid="droits-apercu">
                {lignes.map((l) => <li key={l.cle}><b className="tabular-nums text-ink">{l.nombre}</b> <span className="text-muted">{l.libelle}</span></li>)}
              </ul>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn" onClick={() => void exporter()} disabled={enCours}><Download size={14} /> Exporter (JSON)</button>
            <button type="button" className="btn text-danger" onClick={() => void effacer()} disabled={enCours || lignes.length === 0}><Trash2 size={14} /> Effacer définitivement</button>
          </div>
        </section>
      )}
    </div>
  );
}
