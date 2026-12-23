"use client";
// src/features/auth/components/ActivationPage.tsx
//
// Premiere connexion par lien : on salue la personne, on lui rappelle son identifiant, elle choisit son mot de passe. Personne d'autre ne
// le connait. La politique est celle de l'API ; on n'en rappelle que l'essentiel.

import { useEffect, useState } from "react";
import Link from "next/link";
import { Key } from "lucide-react";

import { AuthShell } from "./AuthShell";

const LONGUEUR_MIN = 12;

async function envoyer(corps: object): Promise<any> {
  const r = await fetch("/api/session/activation", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corps),
  });
  const json = await r.json().catch(() => null);
  if (!r.ok) throw new Error(json?.message ?? "Le lien n'a pas pu être lu. Réessaie dans un instant.");
  return json;
}

export function ActivationPage() {
  const [jeton, setJeton] = useState("");
  const [compte, setCompte] = useState<{ prenom: string; login: string } | null>(null);
  const [invalide, setInvalide] = useState<string | null>(null);
  const [mdp, setMdp] = useState("");
  const [encore, setEncore] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);

  useEffect(() => {
    const lire = () => {
      const lu = window.location.hash.slice(1);
      setJeton(lu); setCompte(null); setInvalide(null);
      envoyer({ jeton: lu }).then(setCompte).catch((e: Error) => setInvalide(e.message));
    };
    lire();
    window.addEventListener("hashchange", lire);
    return () => window.removeEventListener("hashchange", lire);
  }, []);

  async function activer(e: React.FormEvent) {
    e.preventDefault();
    if (mdp.length < LONGUEUR_MIN) { setErreur(`Au moins ${LONGUEUR_MIN} caractères.`); return; }
    if (mdp !== encore) { setErreur("Les deux mots de passe sont différents."); return; }
    setEnvoi(true); setErreur(null);
    try {
      await envoyer({ jeton, password: mdp });
      window.location.href = "/"; // rechargement complet : les pages serveur lisent la nouvelle session
    } catch (err) {
      setErreur((err as Error).message);
      setEnvoi(false);
    }
  }

  if (invalide) {
    return (
      <AuthShell>
        <h1 className="font-display text-3xl font-bold text-ink">Lien non valable</h1>
        <p role="alert" className="mt-3 text-base leading-relaxed text-muted">{invalide}</p>
        <Link href="/login" className="btn mt-8 min-h-11">J'ai déjà un mot de passe</Link>
      </AuthShell>
    );
  }
  if (!compte) {
    return <AuthShell><p role="status" className="text-base text-muted">Lecture du lien…</p></AuthShell>;
  }

  const champ = (label: string, valeur: string, changer: (v: string) => void, extra: object = {}) => (
    <label className="block">
      <span className="text-sm font-semibold text-ink">{label}</span>
      <input type="password" value={valeur} onChange={(e) => changer(e.target.value)} autoComplete="new-password" className="inp mt-1.5 !py-3" {...extra} />
    </label>
  );

  return (
    <AuthShell>
      <h1 className="font-display text-3xl font-bold text-ink">Bienvenue {compte.prenom}</h1>
      <p className="mt-2 text-base leading-relaxed text-muted">
        Choisis ton mot de passe. Pour te reconnecter plus tard, ton identifiant est <b className="text-ink">{compte.login}</b>.
      </p>
      <form onSubmit={activer} className="mt-7 space-y-5">
        {/* Pour les gestionnaires de mots de passe : l'identifiant a retenir avec. */}
        <input type="text" name="username" autoComplete="username" value={compte.login} readOnly hidden />
        {champ(`Mot de passe (${LONGUEUR_MIN} caractères au moins)`, mdp, setMdp, { autoFocus: true, "aria-describedby": "aide-mdp" })}
        <p id="aide-mdp" className="-mt-3 text-sm leading-relaxed text-muted">Une phrase de quatre mots fait l'affaire. Évite ton nom.</p>
        {champ("Le même, encore une fois", encore, setEncore)}
        {erreur && <p role="alert" className="rounded-lg bg-danger/10 px-3.5 py-2.5 text-sm text-danger">{erreur}</p>}
        <button type="submit" disabled={envoi || !mdp || !encore} className="btn btn-accent min-h-12 w-full justify-center">
          <Key size={16} aria-hidden /> {envoi ? "Ouverture…" : "Entrer dans l'application"}
        </button>
      </form>
    </AuthShell>
  );
}
