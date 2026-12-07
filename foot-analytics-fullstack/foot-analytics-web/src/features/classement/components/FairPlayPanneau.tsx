"use client";
// src/features/classement/components/FairPlayPanneau.tsx
//
// Fair-play points of the league, filled in by hand: for each team, the number of sanctioned players by suspension length.
// The total (weighted) and the points lost are computed live; nothing is applied to the standings.

import { useEffect, useMemo, useState } from "react";
import { X } from "lucide-react";

import { api, messageApi } from "@/shared/lib/api";
import { Modal } from "@/shared/ui/Modal";
import { Spinner } from "@/shared/ui/Spinner";
import {
  compteValide, MAX_PAR_DUREE, pointsPerdus, SEUIL_PREMIER_POINT, PAS_POINT, totalSanctions, type TableauFairPlay,
} from "@/features/classement/lib/fair-play";

type Comptes = Record<string, number[]>;

export function FairPlayPanneau({ equipeId, onClose }: { equipeId: string; onClose: () => void }) {
  const [tableau, setTableau] = useState<TableauFairPlay | null>(null);
  const [comptes, setComptes] = useState<Comptes>({});
  const [initial, setInitial] = useState<string>("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);

  const charger = (t: TableauFairPlay) => {
    const c: Comptes = Object.fromEntries(t.lignes.map((l) => [l.equipeId, [...l.sanctions]]));
    setTableau(t);
    setComptes(c);
    setInitial(JSON.stringify(c));
  };

  useEffect(() => {
    let annule = false;
    api.fairPlay(equipeId)
      .then((t) => { if (!annule) charger(t); })
      .catch((e) => { if (!annule) setErreur(messageApi(e, "Chargement impossible")); });
    return () => { annule = true; };
  }, [equipeId]);

  const modifie = useMemo(() => JSON.stringify(comptes) !== initial, [comptes, initial]);

  const regler = (id: string, i: number, valeur: unknown) =>
    setComptes((c) => ({ ...c, [id]: (c[id] ?? []).map((v, k) => (k === i ? compteValide(valeur) : v)) }));

  const remettreAZero = () =>
    setComptes((c) => Object.fromEntries(Object.entries(c).map(([id, v]) => [id, v.map(() => 0)])));

  async function enregistrer() {
    setOccupe(true);
    setErreur(null);
    try {
      charger(await api.enregistrerFairPlay(equipeId, Object.entries(comptes).map(([id, sanctions]) => ({ equipeId: id, sanctions }))));
    } catch (e) {
      setErreur(messageApi(e, "Enregistrement impossible"));
    } finally {
      setOccupe(false);
    }
  }

  return (
    <Modal open onClose={onClose} maxWidth="max-w-5xl">
      <div className="space-y-4" data-testid="fair-play">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-ink">Points de fair-play</h2>
            <p className="mt-1 max-w-[60ch] text-[13px] text-muted">
              Nombre de joueurs sanctionnés par durée de suspension, pour chaque équipe de la poule.
              Le total et les points perdus se calculent seuls.
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Fermer" className="btn !p-2"><X size={14} /></button>
        </div>

        {erreur && <p role="alert" className="panel-inset border-l-2 border-loss p-3 text-[13px] text-loss">{erreur}</p>}

        {!tableau && !erreur && <div className="grid place-items-center py-10"><Spinner /></div>}

        {tableau && (
          <>
            <div className="overflow-x-auto">
              <table className="table-fm">
                <thead>
                  <tr>
                    <th>Équipe</th>
                    {tableau.durees.map((d, i) => <th key={i} className="text-center">{libelleDuree(d)}</th>)}
                    <th className="text-right">Total</th>
                    <th className="text-right">Perdus</th>
                  </tr>
                </thead>
                <tbody>
                  {tableau.lignes.map((l) => {
                    const sanctions = comptes[l.equipeId] ?? l.sanctions;
                    const total = totalSanctions(sanctions, tableau.poids);
                    const perdus = pointsPerdus(total);
                    return (
                      <tr key={l.equipeId} className={l.mienne ? "is-mine" : undefined}>
                        <td className="whitespace-nowrap font-medium">{l.nom}</td>
                        {sanctions.map((v, i) => (
                          <td key={i} className="text-center">
                            <Compteur
                              valeur={v}
                              libelle={`${l.nom}, ${libelleDuree(tableau.durees[i])}`}
                              onChange={(n) => regler(l.equipeId, i, n)}
                            />
                          </td>
                        ))}
                        <td className="text-right font-display font-bold tabular-nums">{total}</td>
                        <td className="text-right tabular-nums">
                          {perdus > 0 ? <span className="badge text-loss">−{perdus}</span> : <span className="text-faint">–</span>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <p className="text-[12.5px] text-muted">
              Points retirés au classement : à partir de {SEUIL_PREMIER_POINT} points de sanction, −1, puis −1 de plus par tranche de {PAS_POINT}
              {" "}({SEUIL_PREMIER_POINT} à {SEUIL_PREMIER_POINT + PAS_POINT - 1} : −1, {SEUIL_PREMIER_POINT + PAS_POINT} à {SEUIL_PREMIER_POINT + 2 * PAS_POINT - 1} : −2, et ainsi de suite).
            </p>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-faint">Saisie manuelle, enregistrée pour cette poule et cette saison.</span>
              <div className="flex gap-2">
                <button type="button" className="btn" onClick={remettreAZero} disabled={occupe}>Remettre à zéro</button>
                <button type="button" className="btn btn-primary" onClick={enregistrer} disabled={occupe || !modifie}>
                  {occupe ? "Enregistrement…" : "Enregistrer"}
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}

/** Header of a duration column ("4 a 7 matchs" → "4 à 7 matchs"; the API sends ASCII labels). */
const libelleDuree = (d: string) => d.replace(/ a /g, " à ");

function Compteur({ valeur, libelle, onChange }: { valeur: number; libelle: string; onChange: (n: number) => void }) {
  const bouton = "grid h-6 w-5 place-items-center text-sm text-faint hover:bg-line/60 hover:text-ink";
  return (
    <span className="inline-flex items-center overflow-hidden rounded-lg border border-line bg-panel2">
      <button type="button" className={bouton} aria-label={`Retirer 1 : ${libelle}`} onClick={() => onChange(valeur - 1)}>−</button>
      <input
        inputMode="numeric"
        aria-label={libelle}
        value={valeur}
        maxLength={2}
        onChange={(e) => onChange(Number(e.target.value.replace(/\D/g, "")))}
        className={`h-6 w-7 bg-transparent text-center text-[13px] font-semibold tabular-nums outline-none focus:bg-line/40 ${valeur ? "text-ink" : "text-faint"}`}
      />
      <button type="button" className={bouton} aria-label={`Ajouter 1 : ${libelle}`} onClick={() => onChange(Math.min(MAX_PAR_DUREE, valeur + 1))}>+</button>
    </span>
  );
}
