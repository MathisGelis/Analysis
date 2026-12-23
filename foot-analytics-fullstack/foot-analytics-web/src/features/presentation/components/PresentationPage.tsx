// src/features/presentation/components/PresentationPage.tsx
//
// La page commerciale. Seulement ce que l'application fait vraiment : ni chiffre d'audience, ni temoignage, ni logo de client.

import Link from "next/link";

import { LiensLegaux } from "@/features/legal/components/LiensLegaux";

import { LectureFeuille } from "./LectureFeuille";
import { SemaineStaff } from "./SemaineStaff";
import { Stade } from "./Stade";

const ROLES = [
  { titre: "Le référent du club", texte: "Il importe les feuilles, crée les comptes des éducateurs et leur attribue leurs équipes. Il suit toutes les équipes du club, saison après saison." },
  { titre: "L'éducateur", texte: "Il ouvre directement son équipe : effectif, entraînements, adversaire, composition. Le référent choisit les équipes qu'il peut ouvrir." },
  { titre: "L'aide d'un jour", texte: "Un parent peut noter les buts et les cartons au bord du terrain, avec un lien à usage unique et sans compte." },
];

const GARANTIES = [
  { titre: "Le suivi médical reste au club", texte: "Une zone, des dates, un statut, jamais de diagnostic. Les autres clubs n'y ont pas accès." },
  { titre: "Les plus jeunes sont protégés", texte: "Avant 15 ans, un joueur d'un autre club apparaît avec son prénom et l'initiale de son nom." },
  { titre: "Les calculs sont expliqués", texte: "Une page publique dit d'où viennent les notes et les estimations. Le staff décide, pas l'outil." },
  { titre: "Chacun peut demander ses données", texte: "Une page destinée aux joueurs et aux parents explique comment les voir, les corriger ou les effacer." },
];

const MARGE = "px-4 sm:px-8 lg:px-12";
const SECTION = `${MARGE} py-16 lg:py-24`;
const TITRE = "font-display text-3xl font-semibold leading-tight text-ink sm:text-[42px]";
const CHAPO = "mt-3 text-pretty max-w-[60ch] text-lg leading-7 text-muted";
const BOUTON = "inline-flex min-h-11 items-center justify-center rounded-lg border px-[18px] font-medium transition-colors";
const CLAIR = `${BOUTON} border-transparent bg-[#F1F4EF] text-[#14201A] hover:bg-white`;
const SOMBRE = `${BOUTON} border-white/30 bg-[#0C1411]/60 text-white hover:bg-[#0C1411]`;

export function PresentationPage({ contact }: { contact: string | null }) {
  return (
    <div className="text-base leading-6 text-ink" data-testid="presentation">
      <div className={`relative isolate h-[clamp(720px,100svh,900px)] overflow-hidden bg-[#16241F] text-[#F2F5F1] ${MARGE}`}>
        <Stade format="mobile" className="absolute inset-0 -z-10 h-full w-full lg:hidden" />
        <Stade format="bureau" className="absolute inset-0 -z-10 hidden h-full w-full lg:block" />
        <div className="mx-auto max-w-[1200px]">
          <nav aria-label="Présentation" className="flex h-[72px] items-center gap-7">
            <span className="mr-auto flex items-center gap-2.5 font-display text-xl font-bold">
              <svg width="26" height="26" viewBox="0 0 40 40" fill="none" stroke="#7FD6A8" strokeWidth="3" aria-hidden="true"><rect x="4" y="8" width="32" height="24" rx="3" /><path d="M20 8v24" /><circle cx="20" cy="20" r="5" /></svg>
              Foot Analytics
            </span>
            <a href="#feuille" className="hidden py-3 text-[#DBE3DC] hover:text-white lg:block">Comment ça marche</a>
            <a href="#semaine" className="hidden py-3 text-[#DBE3DC] hover:text-white lg:block">Une semaine</a>
            <a href="#donnees" className="hidden py-3 text-[#DBE3DC] hover:text-white lg:block">Vos données</a>
            <Link href="/login" className="py-3 text-[#DBE3DC] hover:text-white">Se connecter</Link>
          </nav>
          <h1 className="mt-4 max-w-[10.5em] text-balance font-display text-[38px] font-semibold leading-[1.03] sm:mt-6 sm:text-5xl lg:text-[64px]">
            La feuille de match du dimanche fait le travail du lundi
          </h1>
          <p className="mb-5 mt-4 max-w-[46ch] text-[17px] leading-[25px] text-[#DFE7E0] sm:mb-6 sm:text-lg sm:leading-7">
            Déposez le PDF de la FMI. Compositions, temps de jeu, remplacements et cartons sont lus pour vous, et tout le staff les retrouve
          </p>
          <div className="flex flex-wrap gap-2.5">
            <a href="#contact" className={CLAIR}>Demander une démonstration</a>
            <a href="#feuille" className={SOMBRE}>Voir comment ça marche</a>
          </div>
        </div>
      </div>

      <section id="feuille" className={SECTION}>
        <div className="mx-auto max-w-[1200px]">
          <h2 className={TITRE}>Une feuille entre, tout le club suit</h2>
          <p className={CHAPO}>Touchez une partie de la feuille pour voir ce que l'application en fait</p>
          <LectureFeuille />
        </div>
      </section>

      <section id="semaine" className={`${SECTION} border-y border-line bg-panel2/60`}>
        <div className="mx-auto max-w-[1200px]">
          <h2 className={TITRE}>D'un dimanche à l'autre</h2>
          <p className={CHAPO}>Le staff retrouve au même endroit ce qu'il gardait dans un cahier, un tableur et trois conversations</p>
          <SemaineStaff />
        </div>
      </section>

      <section className={SECTION}>
        <div className="mx-auto max-w-[1200px]">
          <h2 className={TITRE}>Chacun voit ce qui le concerne</h2>
          <div className="mt-9 grid border-t border-line lg:grid-cols-[1.35fr_1fr_1fr]">
            {ROLES.map((r) => (
              <div key={r.titre} className="border-b border-line py-6 lg:border-b-0 lg:border-l lg:px-6 lg:first:border-l-0 lg:first:pl-0">
                <h3 className="font-display text-xl font-semibold text-ink">{r.titre}</h3>
                <p className="mt-2 text-muted">{r.texte}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="donnees" className={`${SECTION} bg-[#1C3C2B]`}>
        <div className="mx-auto max-w-[1200px]">
          <h2 className={TITRE.replace("text-ink", "text-white")}>Les données des joueurs sont protégées</h2>
          <p className={CHAPO.replace("text-muted", "text-[#CFDDD3]")}>Beaucoup de joueurs sont mineurs. L'application a été pensée en partant de là</p>
          <ul className="mt-8 grid gap-x-12 lg:grid-cols-2">
            {GARANTIES.map((g) => (
              <li key={g.titre} className="border-t border-white/20 pb-5 pt-4 text-[#CFDDD3]">
                <h3 className="font-display text-xl font-semibold text-white">{g.titre}</h3>
                {g.texte}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section id="contact" className={SECTION}>
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center gap-x-16 gap-y-7">
          <div className="min-w-0 flex-[1_1_420px]">
            <h2 className={TITRE}>Voyez ce que donne une de vos feuilles</h2>
            <p className={CHAPO}>On vous montre l'application, puis on importe ensemble une feuille de votre équipe</p>
          </div>
          <div className="panel min-w-0 flex-[0_1_380px] p-6">
            <h3 className="font-display text-xl font-semibold text-ink">Demander une démonstration</h3>
            {contact ? (
              <>
                <p className="mb-3 mt-2 text-muted">Écrivez-nous le nom du club et vos disponibilités.</p>
                <a href={`mailto:${contact}`} className="break-words font-display text-xl font-semibold text-accent underline underline-offset-4">{contact}</a>
                <p className="mt-3 text-sm text-muted">N'envoyez pas de feuille de match par e-mail : elle contient les données des joueurs.</p>
              </>
            ) : (
              <p className="mt-2 text-muted">L'adresse de contact sera bientôt affichée ici.</p>
            )}
          </div>
        </div>
      </section>

      <footer className={`${MARGE} border-t border-line py-6`}>
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-3">
          <span className="text-sm text-muted">Clubs, joueurs et résultats de cette page sont inventés.</span>
          <LiensLegaux etiquette="Pages légales" />
        </div>
      </footer>
    </div>
  );
}
