"use client";
// src/features/club-demo/components/CadreDemo.tsx
//
// Ce qui entoure l'application sur le site de demonstration : un bandeau qui dit que tout est invente, et le fil du rendez-vous (six
// etapes, la bascule referent / educateur, la remise a zero). Le fil se masque quand on projette ; ce choix reste dans le navigateur.

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { useUtilisateur } from "@/features/auth/lib/session-context";
import { etapeOuverte, etapesDemo, type ReperesDemo } from "@/features/club-demo/lib/etapes";
import { useImports } from "@/features/fmi/lib/import-context";
import { useFeedback } from "@/shared/lib/feedback-context";
import { Segments } from "@/shared/ui/Segments";

const CLE_FIL = "fa:demo-fil";
const CLE_IMPORTS = "fa:fmi-imports:v1"; // la liste des imports de l'ecran, a oublier avec la remise a zero
type Role = "referent" | "educateur";
const ROLES: { id: Role; libelle: string }[] = [{ id: "referent", libelle: "Référent" }, { id: "educateur", libelle: "Éducateur" }];

async function envoyer(url: string, corps: unknown = {}): Promise<void> {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corps) });
  if (!r.ok) throw new Error((await r.json().catch(() => null))?.message ?? `Erreur ${r.status}`);
}

export function CadreDemo({ children }: { children: React.ReactNode }) {
  const chemin = usePathname();
  const role: Role = useUtilisateur()?.role === "user" ? "educateur" : "referent";
  const { notifier, confirmer } = useFeedback();
  const { busy, enqueue } = useImports();
  const [fil, setFil] = useState(true);
  const [reperes, setReperes] = useState<ReperesDemo | null>(null);
  const [attente, setAttente] = useState<string | null>(null);

  useEffect(() => {
    try { setFil(localStorage.getItem(CLE_FIL) !== "masque"); } catch { /* stockage indisponible : le fil reste affiche */ }
  }, []);
  // Relu a la fin d'un import : la premiere etape change une fois la feuille deposee.
  useEffect(() => {
    if (busy) return;
    fetch("/api/backend/demo").then((r) => (r.ok ? r.json() : null)).then(setReperes).catch(() => undefined);
  }, [busy]);

  const basculerFil = useCallback(() => setFil((f) => {
    try { localStorage.setItem(CLE_FIL, f ? "masque" : "affiche"); } catch { /* idem */ }
    return !f;
  }), []);

  /** Une action qui change toute la page : elle se recharge a la fin, ou dit pourquoi elle a echoue. */
  async function faire(message: string, action: () => Promise<void>) {
    setAttente(message);
    try {
      await action();
      window.location.assign("/");
    } catch (e) {
      setAttente(null);
      notifier.erreur((e as Error).message);
    }
  }

  async function remettreAZero() {
    const ok = await confirmer({
      titre: "Remettre la démonstration à zéro ?",
      message: "Tout ce qui a été saisi ou importé pendant le rendez-vous est effacé, et la feuille de dimanche redevient à importer.",
      libelleConfirmer: "Remettre à zéro",
    });
    if (!ok) return;
    await faire("Remise à zéro…", async () => {
      await envoyer("/api/backend/demo/reinitialisation");
      try { sessionStorage.removeItem(CLE_IMPORTS); } catch { /* stockage indisponible */ }
      await envoyer("/api/session/demo", { role });
    });
  }

  async function deposer() {
    try {
      const r = await fetch("/api/backend/demo/feuille");
      if (!r.ok) throw new Error("La feuille d'exemple n'est pas disponible.");
      await enqueue([new File([await r.blob()], "feuille-exemple.pdf", { type: "application/pdf" })]);
    } catch (e) {
      notifier.erreur((e as Error).message);
    }
  }

  const etapes = reperes ? etapesDemo(reperes) : [];
  const ouverte = etapeOuverte(etapes, chemin);
  const occupe = attente !== null;

  const active = ouverte && (
    <div className="min-[1700px]:pb-3 min-[1700px]:pl-[3.9rem] min-[1700px]:pr-2.5">
      <p className="text-sm text-ink">{ouverte.aDire}</p>
      {ouverte.id === "import" && reperes && (reperes.feuilleImportee ? (
        <p className="mt-1 text-sm text-muted">La feuille est importée. Remettez à zéro pour la rejouer.</p>
      ) : (
        <div className="mt-2 flex flex-wrap items-center gap-x-4">
          <button type="button" onClick={() => void deposer()} disabled={busy} className="btn btn-primary min-h-11">
            {busy ? "Lecture en cours" : "Déposer la feuille"}
          </button>
          <a href="/api/backend/demo/feuille" download="feuille-exemple.pdf" className="py-2 text-sm text-accent underline underline-offset-4">
            Télécharger le PDF
          </a>
        </div>
      ))}
    </div>
  );

  // Une bande au-dessus de la page ; une colonne a droite seulement quand l'ecran est assez large pour ne pas serrer l'application.
  return (
    <div className="flex min-w-0 flex-1 flex-col min-[1700px]:flex-row-reverse">
      {fil && (
        <aside aria-label="Fil du rendez-vous" data-testid="fil-demo"
          className="order-1 border-line bg-panel px-4 py-3 print:hidden max-[1699px]:border-b sm:px-6 lg:px-8 min-[1700px]:sticky min-[1700px]:top-0 min-[1700px]:order-none min-[1700px]:h-screen min-[1700px]:w-[290px] min-[1700px]:shrink-0 min-[1700px]:overflow-y-auto min-[1700px]:border-l min-[1700px]:px-4 min-[1700px]:py-5">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <div className="mr-auto">
              <h2 className="font-display text-lg font-semibold leading-6 text-ink">Fil du rendez-vous</h2>
              <p className="text-sm text-muted">10 minutes, à masquer quand vous projetez</p>
            </div>
            <Segments label="Voir l'application comme" options={ROLES} valeur={role}
              onChange={(r) => { if (r !== role && !occupe) void faire("Changement de rôle…", () => envoyer("/api/session/demo", { role: r })); }} />
          </div>
          <ol className="mt-3 flex gap-1 overflow-x-auto min-[1700px]:flex-col">
            {etapes.map((e) => {
              const courante = e === ouverte;
              return (
                <li key={e.id} className={`shrink-0 rounded-[10px] ${courante ? "bg-accent/10" : ""}`}>
                  <Link href={e.href} aria-current={courante ? "step" : undefined}
                    className="grid min-h-11 content-center rounded-[10px] px-2.5 py-1.5 hover:bg-panel2 min-[1700px]:grid-cols-[3.25rem_1fr] min-[1700px]:py-2.5">
                    <span className="text-sm leading-5 tabular-nums text-muted min-[1700px]:leading-6">{e.minute} min</span>
                    <span className="font-display text-base font-semibold leading-5 text-ink min-[1700px]:text-[17px] min-[1700px]:leading-6">{e.titre}</span>
                  </Link>
                  {courante && <div className="max-[1699px]:hidden">{active}</div>}
                </li>
              );
            })}
          </ol>
          {active && <div className="mt-2 px-2.5 min-[1700px]:hidden">{active}</div>}
        </aside>
      )}
      <div className="contents min-[1700px]:block min-[1700px]:min-w-0 min-[1700px]:flex-1">
        <section aria-label="Démonstration" data-testid="bandeau-club-demo"
          className="flex flex-wrap items-center gap-x-4 gap-y-2 bg-[#F0CF6B] px-4 py-2 text-sm text-[#241C02] print:hidden sm:px-6 lg:px-8">
          <span className="mr-auto"><b>Club de démonstration.</b> Clubs, joueurs et résultats sont inventés</span>
          <button type="button" onClick={basculerFil} aria-pressed={!fil} className="min-h-9 underline underline-offset-4">
            {fil ? "Masquer le fil" : "Afficher le fil"}
          </button>
          <button type="button" onClick={() => void remettreAZero()} disabled={occupe || busy}
            className="min-h-9 rounded-lg border border-[#241C02]/40 px-3 font-medium hover:bg-[#241C02]/10 disabled:opacity-70">
            {attente ?? "Remettre à zéro"}
          </button>
        </section>
        <div className="order-2 min-w-0 flex-1">{children}</div>
      </div>
    </div>
  );
}
