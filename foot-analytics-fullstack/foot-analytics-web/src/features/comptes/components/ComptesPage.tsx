"use client";
// src/features/comptes/components/ComptesPage.tsx
//
// Gestion des comptes, pour deux profils (le backend verifie les droits) :
//  - l'administrateur : tous les comptes, de tous les clubs, avec le choix du role
//    (administrateur, referent de club, educateur) ;
//  - le referent d'un club : seulement les comptes de ses educateurs, dans son club et
//    sur les equipes de son club.
// Le login est calcule auto a partir du prenom + nom. Chaque compte affiche son createur.
//
// Un educateur recoit : des equipes de la SAISON ACTUELLE (par niveau, "Seniors D2" : la poule change d'une saison a
// l'autre, l'equipe non) et les saisons de l'historique qu'il peut consulter (voir features/comptes/lib/acces-saisons.ts).

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api } from "@/shared/lib/api";
import type { User } from "@/features/auth/lib/auth";
import { useUtilisateur } from "@/features/auth/lib/session-context";
import { BoutonLien } from "@/features/comptes/components/LienActivation";
import { AdminOnglets } from "@/shared/ui/AdminOnglets";
import { Modal } from "@/shared/ui/Modal";
import { Select } from "@/shared/ui/Select";
import {
  idsDesNiveaux, libelleNiveau, modeSaisons, niveauxAttribuables, niveauxCoches, resumeSaisons, saisonActuelle,
  saisonsPassees, type ModeSaisons,
} from "@/features/comptes/lib/acces-saisons";
import {
  KeyRound, Pencil, Plus, Save, ShieldCheck, Trash2, UserCog, X,
} from "lucide-react";

const LIBELLE_ROLE: Record<string, string> = { admin: "Admin", referent: "Référent", user: "Éducateur" };
import { useFeedback } from "@/shared/lib/feedback-context";

/** Choix de la liste des clubs : le referent designera le sien. */
const NOUVEAU_CLUB = "nouveau-club";

const dateFr = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString("fr-FR") : "");

function buildLogin(prenom: string, nom: string) {
  const p = (prenom ?? "").trim();
  const n = (nom ?? "").trim();
  if (!p || !n) return "";
  return (p[0] + n).replace(/\s+/g, "").toUpperCase();
}

export default function AdminUtilisateurs() {
  const { notifier, confirmer } = useFeedback();
  const router = useRouter();
  const [users, setUsers] = useState<any[]>([]);
  const [clubs, setClubs] = useState<any[]>([]);
  const [equipes, setEquipes] = useState<any[]>([]);
  const [saisons, setSaisons] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<any | null>(null);
  const moi = useUtilisateur();
  const estReferent = moi?.role === "referent";

  // Verifier le role cote client (UX); le guard reel est cote backend.
  useEffect(() => {
    if (moi && moi.role !== "admin" && moi.role !== "referent") router.replace("/");
  }, [moi, router]);

  async function reload() {
    setLoading(true);
    try {
      const [u, c, e, sa] = await Promise.all([api.utilisateurs(), api.clubs(), api.equipes(), api.saisons()]);
      setUsers(u); setClubs(c); setEquipes(e); setSaisons(sa);
    } finally { setLoading(false); }
  }
  useEffect(() => { reload(); }, []);

  async function onDelete(id: string) {
    if (!(await confirmer({ titre: "Supprimer ce compte ?", message: "Cette action est irréversible.", danger: true }))) return;
    try {
      await api.deleteUtilisateur(id);
      await reload();
      notifier.succes("Compte supprimé.");
    } catch (e: any) {
      notifier.erreur(e?.message ?? "Erreur");
    }
  }

  return (
    <div className="space-y-6 fade-up">
      <header className="flex items-end justify-between gap-3 flex-wrap">
        <div>
          <div className="h-section flex items-center gap-2">
            <ShieldCheck size={11} className="text-accent"/>{estReferent ? "Mon club" : "Administration"}
          </div>
          <h1 className="font-display text-2xl font-bold text-ink">{estReferent ? "Mes éducateurs" : "Comptes utilisateurs"}</h1>
          {estReferent && (
            <p className="mt-1 max-w-xl text-xs text-muted">
              Crée un compte pour chacun de tes éducateurs : il ne voit que ton club, et seulement les équipes que tu coches
              (aucune coche = toutes les équipes du club). Son mot de passe initial est à lui transmettre ; il devra le changer à sa première connexion.
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {estReferent && <Link href="/accueil" className="btn">Accueil du club</Link>}
          <button className="btn btn-accent" onClick={() => setAdding(true)}>
            <Plus size={14}/> {estReferent ? "Nouvel éducateur" : "Nouveau compte"}
          </button>
        </div>
      </header>

      {!estReferent && <AdminOnglets />}

      <section className="panel p-5">
        {loading ? (
          <p className="text-muted text-sm">Chargement…</p>
        ) : users.length === 0 ? (
          <p className="text-muted text-sm py-6 text-center">{estReferent ? "Aucun éducateur pour l'instant : crée son premier compte." : "Aucun compte."}</p>
        ) : (
          <table className="table-fm">
            <thead>
              <tr>
                <th>Login</th>
                <th>Nom</th>
                {!estReferent && <th className="max-sm:hidden">Rôle</th>}
                {!estReferent && <th className="max-sm:hidden">Club</th>}
                <th className="max-sm:hidden">Équipes</th>
                <th className="max-sm:hidden">Saisons</th>
                <th className="max-sm:hidden">Créé par</th>
                <th>Statut</th>
                <th><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => {
                const club = clubs.find((c) => c.id === u.clubId);
                // Une equipe s'affiche par son niveau ("Seniors D2"), jamais par sa poule.
                const userEqs = [...new Set((u.equipeIds ?? []).map((id: string) => {
                  const eq = equipes.find((e) => e.id === id);
                  return eq ? libelleNiveau(eq) : id.slice(0, 6);
                }))] as string[];
                return (
                  <tr key={u.id}>
                    <td className="font-mono font-bold">{u.login}</td>
                    <td>{u.prenom} {u.nom}</td>
                    {!estReferent && (
                      <td className="max-sm:hidden">
                        <span className={`badge ${u.role === "admin" || u.role === "referent" ? "badge-accent" : ""}`}>
                          {LIBELLE_ROLE[u.role] ?? u.role}
                        </span>
                      </td>
                    )}
                    {!estReferent && (
                      <td className="text-xs text-muted max-sm:hidden">
                        {u.role === "admin" ? "—" : (club?.nom ?? (u.role === "referent" && !u.clubId ? "À choisir par le référent" : "—"))}
                      </td>
                    )}
                    <td className="text-xs text-muted max-sm:hidden">
                      {userEqs.length === 0 ? (u.role === "admin" ? "—" : "Toutes") : userEqs.join(" · ")}
                    </td>
                    <td className="text-xs text-muted max-sm:hidden">
                      {u.role === "user" ? resumeSaisons(u, saisons) : "—"}
                    </td>
                    <td className="text-xs max-sm:hidden" data-testid={`createur-${u.login}`}>
                      {u.createur ? (
                        <>
                          <div className="text-ink">{u.createur.prenom} {u.createur.nom}</div>
                          <div className="whitespace-nowrap font-mono text-[10px] text-faint">{u.createur.login}{u.createdAt ? ` · ${dateFr(u.createdAt)}` : ""}</div>
                        </>
                      ) : u.createurSupprime ? (
                        <>
                          <div className="text-muted">Compte supprimé</div>
                          {u.createdAt && <div className="text-[10px] text-faint">{dateFr(u.createdAt)}</div>}
                        </>
                      ) : (
                        <span className="text-faint" title="Compte antérieur au suivi du créateur, ou création initiale">—</span>
                      )}
                    </td>
                    <td data-testid={`statut-${u.login}`}>
                      {u.actif === false
                        ? <span className="badge badge-danger text-[10px]" title={u.desactiveLe ? `Désactivé le ${dateFr(u.desactiveLe)}` : undefined}>Désactivé</span>
                        : u.verrouille
                          ? <span className="badge badge-danger text-[10px]" title="Trop d'échecs de connexion : verrouillé quelques minutes">Verrouillé</span>
                          : u.mustChangePassword
                            ? <span className="badge badge-amber text-[10px]">Mdp à changer</span>
                            : <span className="badge text-[10px]">Actif</span>}
                    </td>
                    <td className="text-right">
                      <div className="flex gap-1 justify-end">
                        <button className="btn text-[10px]" onClick={() => setEditing(u)} aria-label={`Modifier ${u.login}`} title="Modifier">
                          <Pencil size={10}/>
                        </button>
                        <button className="btn text-[10px] text-danger" onClick={() => onDelete(u.id)} aria-label={`Supprimer ${u.login}`} title="Supprimer">
                          <Trash2 size={10}/>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>

      {adding && (
        <UserForm clubs={clubs} equipes={equipes} saisons={saisons} acteur={moi}
          onClose={() => setAdding(false)}
          onSaved={async () => { setAdding(false); await reload(); }} />
      )}
      {editing && (
        <UserForm clubs={clubs} equipes={equipes} saisons={saisons} acteur={moi} user={editing}
          onClose={() => setEditing(null)}
          onSaved={async () => { setEditing(null); await reload(); }} />
      )}
    </div>
  );
}

function UserForm({
  user, clubs, equipes, saisons, acteur, onClose, onSaved,
}: {
  user?: any;
  clubs: any[];
  equipes: any[];
  saisons: any[];
  /** Le gestionnaire connecte : un referent est enferme dans son club et ne cree que des educateurs. */
  acteur: User | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const isEdit = !!user?.id;
  const [prenom, setPrenom] = useState(user?.prenom ?? "");
  const [nom, setNom] = useState(user?.nom ?? "");
  const estReferent = acteur?.role === "referent";
  const [role, setRole] = useState<"admin" | "referent" | "user">(estReferent ? "user" : (user?.role ?? "user"));
  const [clubId, setClubId] = useState<string>(estReferent ? (acteur?.clubId ?? "") : (user?.clubId ?? ""));
  // Equipes : celles de la SAISON ACTUELLE du club, par niveau ("Seniors D2", sans la poule). Pour un compte existant,
  // les niveaux coches sont ceux qu'il voit deja (son equipe peut dater d'une saison precedente, avec une autre poule).
  const saisonCourante = useMemo(() => saisonActuelle(saisons), [saisons]);
  const [cochees, setCochees] = useState<Set<string>>(() => {
    const club = estReferent ? (acteur?.clubId ?? "") : (user?.clubId ?? "");
    return niveauxCoches(niveauxAttribuables(equipes, club, saisonCourante?.id ?? null), equipes, user?.equipeIds ?? []);
  });
  // Saisons : saison actuelle seule (defaut d'un nouveau compte), saisons passees choisies, ou toutes.
  const [mode, setMode] = useState<ModeSaisons>(() => (user?.id ? modeSaisons(user) : "courante"));
  const [saisonsChoisies, setSaisonsChoisies] = useState<Set<string>>(() => new Set(user?.saisonIds ?? []));
  const [reinitialiser, setReinitialiser] = useState(false);
  const [actif, setActif] = useState<boolean>(user?.actif !== false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdPassword, setCreatedPassword] = useState<string | null>(null);
  const [creeId, setCreeId] = useState<string | null>(null);
  // Referent d'un club pas encore dans l'application : il le choisira dans ses propres feuilles (page /accueil).
  const [nouveauClub, setNouveauClub] = useState(user?.role === "referent" && !user?.clubId);

  const login = buildLogin(prenom, nom);
  const avecClub = role !== "admin";
  const niveaux = useMemo(
    () => niveauxAttribuables(equipes, clubId, saisonCourante?.id ?? null),
    [equipes, clubId, saisonCourante],
  );
  const passees = useMemo(() => saisonsPassees(saisons), [saisons]);

  function basculer<T>(ensemble: Set<T>, appliquer: (s: Set<T>) => void, valeur: T) {
    const n = new Set(ensemble);
    if (n.has(valeur)) n.delete(valeur); else n.add(valeur);
    appliquer(n);
  }

  /** Ce que le compte voit comme saisons : "toutes", ou la saison actuelle + les saisons passees cochees. */
  const accesSaisons = {
    toutesSaisons: mode === "toutes",
    saisonIds: mode === "choix" ? [...saisonsChoisies] : [],
  };

  async function submit() {
    setError(null);
    if (!prenom.trim() || !nom.trim()) { setError("Prénom et nom requis."); return; }
    const sansClub = role === "referent" && nouveauClub;
    if (avecClub && !clubId && !sansClub) { setError("Sélectionne un club pour ce compte."); return; }
    setSaving(true);
    try {
      if (isEdit) {
        const payload: any = { prenom, nom, role };
        payload.clubId = role === "admin" ? null : clubId || undefined;
        payload.equipeIds = role === "admin" || role === "referent" ? [] : idsDesNiveaux(niveaux, cochees);
        if (role === "user") Object.assign(payload, accesSaisons);
        if (estReferent) delete payload.role;     // un referent ne change pas le role d'un compte
        if (reinitialiser) payload.reinitialiserMotDePasse = true;
        if (actif !== (user.actif !== false)) payload.actif = actif;
        const res = await api.updateUtilisateur(user.id, payload);
        // Mot de passe reinitialise : on l'affiche une seule fois, comme a la creation.
        if (res?.initialPassword) setCreatedPassword(res.initialPassword);
        else onSaved();
      } else {
        const res = await api.createUtilisateur({
          prenom, nom, role,
          clubId: role === "admin" ? undefined : clubId || undefined,
          ...(sansClub ? { nouveauClub: true } : {}),
          // Un referent a deja acces a toutes les equipes de son club : aucune liste a enregistrer.
          equipeIds: role === "admin" || role === "referent" ? [] : idsDesNiveaux(niveaux, cochees),
          ...(role === "user" ? accesSaisons : {}),
        });
        // Afficher le mdp initial dans la modale puis recharger.
        setCreeId(res.id);
        setCreatedPassword(res.initialPassword);
      }
    } catch (e: any) {
      setError(e?.message ?? "Erreur");
    } finally { setSaving(false); }
  }

  if (createdPassword) {
    return (
      <Modal open={true} onClose={() => { onSaved(); }} maxWidth="max-w-md">
        <div className="space-y-4">
          <h2 className="font-display text-xl font-bold text-ink flex items-center gap-2">
            <KeyRound size={18} className="text-accent"/> {isEdit ? "Mot de passe réinitialisé" : "Compte créé"}
          </h2>
          <p className="text-sm text-muted">
            Communique ces identifiants {estReferent ? "à ton éducateur" : isEdit ? "à l'utilisateur" : "au nouvel utilisateur"} de
            vive voix ou par un canal privé (jamais dans un groupe). Le mot de passe est à usage unique : il devra le
            changer à sa première connexion. Il ne sera plus affiché ensuite.
          </p>
          <div className="panel-inset p-4 space-y-2">
            <div>
              <span className="text-[10px] uppercase tracking-wider text-faint">Identifiant</span>
              <div className="font-mono font-bold text-lg tracking-wider">{login}</div>
            </div>
            <div>
              <span className="text-[10px] uppercase tracking-wider text-faint">Mot de passe temporaire</span>
              <div className="font-mono font-bold text-lg text-amber" data-testid="mot-de-passe-temporaire">{createdPassword}</div>
            </div>
          </div>
          {(creeId ?? user?.id) && (
            <div className="border-t border-line pt-4">
              <p className="mb-2 text-sm text-muted">Plus simple : envoie un lien, la personne y choisit elle-même son mot de passe.</p>
              <BoutonLien compteId={creeId ?? user.id} pour={`${prenom} ${nom}`} />
            </div>
          )}
          <button className="btn btn-accent w-full" onClick={onSaved}>OK</button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal open={true} onClose={onClose} maxWidth="max-w-xl">
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-bold text-ink flex items-center gap-2">
            <UserCog size={18} className="text-accent"/>
            {isEdit ? "Modifier le compte" : (estReferent ? "Nouvel éducateur" : "Nouveau compte")}
          </h2>
          <button onClick={onClose} className="btn text-xs"><X size={14}/></button>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Prénom">
            <input className="select-fm" value={prenom}
              onChange={(e) => setPrenom(e.target.value)} placeholder="Mathis"/>
          </Field>
          <Field label="Nom">
            <input className="select-fm" value={nom}
              onChange={(e) => setNom(e.target.value)} placeholder="Lemaire"/>
          </Field>
        </div>

        <Field label="Identifiant (calculé)">
          <div className="select-fm bg-panel text-ink font-mono font-bold tracking-wider">
            {login || "—"}
          </div>
        </Field>

        {!estReferent && (
          <Groupe label="Rôle">
            <div className="flex flex-wrap gap-2">
              {([["user", "Éducateur (staff)"], ["referent", "Référent de club"], ["admin", "Administrateur"]] as const).map(([r, libelle]) => (
                <button key={r} type="button" aria-pressed={role === r}
                  onClick={() => setRole(r)}
                  className={`btn text-xs ${role === r ? "btn-accent" : ""}`}>
                  {libelle}
                </button>
              ))}
            </div>
            {role === "referent" && (
              <p className="mt-1 text-[10px] text-faint">
                Accès à son club et à toutes ses équipes ; peut créer et gérer les comptes de ses éducateurs.
              </p>
            )}
          </Groupe>
        )}

        {avecClub && (
          <>
            {!estReferent && (
              <Field label="Club autorisé">
                <Select className="select-fm" valeur={role === "referent" && nouveauClub ? NOUVEAU_CLUB : clubId} ariaLabel="Club autorisé"
                  onChange={(v) => { setNouveauClub(v === NOUVEAU_CLUB); setClubId(v === NOUVEAU_CLUB ? "" : v); setCochees(new Set()); }}
                  options={[{ valeur: "", libelle: "— Sélectionne un club —" },
                    ...(role === "referent" && !user?.clubId ? [{ valeur: NOUVEAU_CLUB, libelle: "Nouveau club : il le choisira dans ses feuilles" }] : []), ...clubs.map((c) => ({ valeur: c.id, libelle: c.nom }))]}/>
              </Field>
            )}
            {estReferent && (
              <Field label="Club">
                <div className="select-fm bg-panel text-ink">{clubs.find((c) => c.id === clubId)?.nom ?? "Mon club"}</div>
              </Field>
            )}

            {clubId && role !== "referent" && (
              <Groupe label={`Équipes attribuées${saisonCourante ? ` · saison ${saisonCourante.nom}` : ""} (${cochees.size} / ${niveaux.length})`}>
                <div className="grid grid-cols-1 gap-1 max-h-48 overflow-auto panel-inset p-2 sm:grid-cols-2">
                  {niveaux.length === 0 ? (
                    <p className="text-xs text-muted col-span-2 text-center py-3">
                      Aucune équipe de ce club sur la saison actuelle.
                    </p>
                  ) : niveaux.map((n) => {
                    const on = cochees.has(n.cle);
                    return (
                      <label key={n.cle}
                        className={`flex items-center gap-2 px-2 py-1.5 rounded text-sm cursor-pointer ${
                          on ? "bg-accent/10 text-ink" : "text-muted hover:bg-line/40"
                        }`}>
                        <input type="checkbox" checked={on} onChange={() => basculer(cochees, setCochees, n.cle)}/>
                        <span className="flex-1 truncate">{n.libelle}</span>
                      </label>
                    );
                  })}
                </div>
                <p className="text-[10px] text-faint mt-1">
                  Aucune coche = accès à toutes les équipes du club. L'équipe attribuée reste la sienne d'une saison à l'autre,
                  même si sa poule change.
                </p>
              </Groupe>
            )}

            {role === "user" && (
              <Groupe label="Saisons consultables">
                <div className="flex flex-wrap gap-2">
                  {([["courante", "Cette saison uniquement"], ["choix", "Choisir des saisons"], ["toutes", "Toutes les saisons"]] as const).map(([m, libelle]) => (
                    <button key={m} type="button" aria-pressed={mode === m}
                      onClick={() => setMode(m)}
                      className={`btn text-xs ${mode === m ? "btn-accent" : ""}`}>
                      {libelle}
                    </button>
                  ))}
                </div>
                {mode === "choix" && (
                  <div className="mt-2 grid grid-cols-2 gap-1 max-h-40 overflow-auto panel-inset p-2 sm:grid-cols-3">
                    {passees.length === 0 ? (
                      <p className="col-span-full py-2 text-center text-xs text-muted">Aucune saison passée en base.</p>
                    ) : passees.map((sa) => {
                      const on = saisonsChoisies.has(sa.id);
                      return (
                        <label key={sa.id}
                          className={`flex items-center gap-2 px-2 py-1.5 rounded text-sm cursor-pointer ${
                            on ? "bg-accent/10 text-ink" : "text-muted hover:bg-line/40"
                          }`}>
                          <input type="checkbox" checked={on} onChange={() => basculer(saisonsChoisies, setSaisonsChoisies, sa.id)}/>
                          <span className="tabular-nums">{sa.nom}</span>
                        </label>
                      );
                    })}
                  </div>
                )}
                <p className="text-[10px] text-faint mt-1" data-testid="resume-saisons">
                  {mode === "toutes"
                    ? "Voit toutes les saisons, y compris celles qui seront créées."
                    : `Voit la saison actuelle${saisonCourante ? ` (${saisonCourante.nom})` : ""}${
                        mode === "choix" && saisonsChoisies.size > 0
                          ? ` + ${passees.filter((x) => saisonsChoisies.has(x.id)).map((x) => x.nom).join(" · ")}`
                          : ""
                      } et les suivantes${mode === "courante" ? ", pas l'historique" : ""}.`}
                </p>
              </Groupe>
            )}
          </>
        )}

        {isEdit && (
          <Groupe label="Sécurité du compte">
            <label className="flex items-start gap-2 text-sm text-ink">
              <input type="checkbox" className="mt-1" checked={reinitialiser} onChange={(e) => setReinitialiser(e.target.checked)}/>
              <span>
                Réinitialiser le mot de passe
                <span className="block text-[10px] text-faint">
                  Un mot de passe temporaire est tiré au hasard et affiché une fois ; ses sessions en cours sont fermées.
                </span>
              </span>
            </label>
            {user?.id !== acteur?.id && user?.actif !== false && (
              <div className="mt-3"><BoutonLien compteId={user.id} pour={`${user.prenom} ${user.nom}`} /></div>
            )}
            {user?.id !== acteur?.id && (
              <label className="mt-2 flex items-start gap-2 text-sm text-ink">
                <input type="checkbox" className="mt-1" checked={actif} onChange={(e) => setActif(e.target.checked)}/>
                <span>
                  Compte actif
                  <span className="block text-[10px] text-faint">
                    Désactivé, il ne peut plus se connecter (désactivation automatique après 12 mois sans connexion).
                  </span>
                </span>
              </label>
            )}
          </Groupe>
        )}

        {error && (
          <div className="text-xs text-danger bg-danger/10 border border-danger/30 rounded px-3 py-2">
            {error}
          </div>
        )}

        <div className="flex justify-end gap-2">
          <button className="btn" onClick={onClose}>Annuler</button>
          <button className="btn btn-accent" onClick={submit} disabled={saving}>
            <Save size={14}/>
            {saving ? "Sauvegarde…" : (isEdit ? "Enregistrer" : "Créer le compte")}
          </button>
        </div>
      </div>
    </Modal>
  );
}

/** Un groupe de plusieurs commandes (boutons, cases) : pas un <label>, qui activerait la premiere commande au moindre clic. */
function Groupe({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div role="group" aria-label={label}>
      <span className="text-[10px] uppercase tracking-wider text-faint">{label}</span>
      <div className="mt-1">{children}</div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="text-[10px] uppercase tracking-wider text-faint">{label}</span>
      <div className="mt-1">{children}</div>
    </label>
  );
}
