"use client";

// src/features/droits/components/RegistreDemandes.tsx
//
// Registre des demandes d'exercice de droits et des signalements d'erreur du staff (administrateur) : une reference, un type,
// une echeance a un mois, un statut. Aucun nom, aucun texte libre : on retrouve la personne par la reference communiquee.

import { useCallback, useEffect, useState } from "react";
import { ClipboardList } from "lucide-react";

import { api, messageApi, type DemandeDroitLigne } from "@/shared/lib/api";
import { useFeedback } from "@/shared/lib/feedback-context";
import { Select } from "@/shared/ui/Select";

import {
  estTerminee, joursRestants, libelleCategorie, libelleObjet, libelleType, OBJETS_DEMANDE, STATUTS_DEMANDE, TYPES_DEMANDE,
} from "../lib/demandes";

export function RegistreDemandes() {
  const { notifier } = useFeedback();
  const [lignes, setLignes] = useState<DemandeDroitLigne[] | null>(null);
  const [type, setType] = useState("acces");
  const [objet, setObjet] = useState("joueur");
  const [enCours, setEnCours] = useState(false);

  const charger = useCallback(async () => {
    try { setLignes(await api.demandesDroits()); } catch (e) { notifier.erreur(messageApi(e, "Registre indisponible")); }
  }, [notifier]);
  useEffect(() => { void charger(); }, [charger]);

  async function enregistrer(e: React.FormEvent) {
    e.preventDefault();
    setEnCours(true);
    try {
      const d = await api.enregistrerDemandeDroit(type, objet);
      notifier.succes(`Demande enregistrée : ${d.reference}. Communique cette référence à la personne.`);
      await charger();
    } catch (err) {
      notifier.erreur(messageApi(err, "Enregistrement impossible"));
    } finally {
      setEnCours(false);
    }
  }

  async function changer(id: string, statut: string) {
    try { await api.changerStatutDemande(id, statut); await charger(); } catch (err) { notifier.erreur(messageApi(err, "Changement impossible")); }
  }

  return (
    <section className="panel space-y-4 p-5" data-testid="registre-demandes" aria-label="Registre des demandes">
      <div>
        <h2 className="flex items-center gap-2 font-display text-base font-bold text-ink"><ClipboardList size={15} className="text-accent" aria-hidden />Registre des demandes</h2>
        <p className="mt-1 max-w-2xl text-xs text-muted">
          Chaque demande reçue (par e-mail) ou signalement d&apos;erreur du staff reçoit une référence et une échéance à un mois. La réponse est
          toujours donnée par une personne. Le registre ne contient ni nom ni texte libre.
        </p>
      </div>

      <form onSubmit={enregistrer} className="flex flex-wrap items-end gap-2">
        <label className="block"><span className="mb-1 block text-[11px] uppercase tracking-wider text-faint">Type</span>
          <Select valeur={type} onChange={setType} ariaLabel="Type de demande" options={TYPES_DEMANDE.map((t) => ({ valeur: t.id, libelle: t.libelle }))} />
        </label>
        <label className="block"><span className="mb-1 block text-[11px] uppercase tracking-wider text-faint">Objet</span>
          <Select valeur={objet} onChange={setObjet} ariaLabel="Objet de la demande" options={OBJETS_DEMANDE.map((t) => ({ valeur: t.id, libelle: t.libelle }))} />
        </label>
        <button type="submit" className="btn btn-primary" disabled={enCours}>Enregistrer une demande reçue</button>
      </form>

      {lignes && lignes.length === 0 && <p className="text-sm text-muted" data-testid="registre-vide">Aucune demande pour l&apos;instant.</p>}
      {lignes && lignes.length > 0 && (
        <ul className="space-y-1.5" data-testid="registre-liste">
          {lignes.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3 py-2">
              <div className="min-w-0">
                <div className="text-sm font-semibold text-ink"><span className="tabular-nums">{d.reference}</span> · {libelleType(d.type)}</div>
                <div className="text-[11px] text-faint">
                  {libelleObjet(d.objet)}{d.categorie ? ` · ${libelleCategorie(d.categorie)}` : ""}
                  {" · "}
                  {estTerminee(d.statut)
                    ? `clôturée le ${new Date(d.traiteeLe ?? d.recueLe).toLocaleDateString("fr-FR")}`
                    : d.enRetard
                      ? <b className="text-danger">en retard de {-joursRestants(d.echeance)} j</b>
                      : `échéance dans ${joursRestants(d.echeance)} j`}
                </div>
              </div>
              <Select valeur={d.statut} onChange={(v) => void changer(d.id, v)} ariaLabel={`Statut de ${d.reference}`}
                options={STATUTS_DEMANDE.map((s) => ({ valeur: s.id, libelle: s.libelle, desactive: estTerminee(d.statut) && !estTerminee(s.id) }))}
                disabled={estTerminee(d.statut)} className="select-fm" />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
