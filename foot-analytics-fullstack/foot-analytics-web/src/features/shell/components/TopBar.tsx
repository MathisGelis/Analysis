// src/features/shell/components/TopBar.tsx
"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Check, ChevronDown, Lock, Menu, Moon, Settings, Sun } from "lucide-react";

import { api } from "@/shared/lib/api";
import { useOwnClubId } from "@/features/equipes/lib/own-club-context";
import { useTheme } from "@/features/shell/lib/theme-context";
import { titrePage } from "@/features/shell/lib/navigation";
import { ClubBadge } from "@/features/clubs/components/ClubBadge";
import { RechercheGlobale } from "@/features/recherche/components/RechercheGlobale";
import { useUtilisateur } from "@/features/auth/lib/session-context";
import type { Club } from "@/shared/lib/types";

import { SettingsDrawer } from "./SettingsDrawer";

interface Props {
  onOuvrirMenu: () => void;
}

export function TopBar({ onOuvrirMenu }: Props) {
  const pathname = usePathname();
  const ownClubId = useOwnClubId();
  const { theme, toggle } = useTheme();
  const [clubs, setClubs] = useState<Club[]>([]);
  const [menuOpen, setMenuOpen] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  // Seul un admin peut changer de club entraine ; un utilisateur simple est
  // verrouille sur son club par ses droits.
  const isAdmin = useUtilisateur()?.role === "admin";

  // Les clubs adverses sont crees par les imports de feuilles pendant la session : on relit la liste a chaque ouverture du menu.
  useEffect(() => { api.clubs().then(setClubs).catch(() => {}); }, [menuOpen]);

  const ownClub = clubs.find((c) => c.id === ownClubId);

  async function switchClub(clubId: string) {
    if (clubId === ownClubId) { setMenuOpen(false); return; }
    setSwitching(true);
    try {
      await fetch("/api/own-club", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clubId }),
      });
      setMenuOpen(false);
      // Recharge complete : Server et Client Components repartent du nouveau cookie.
      window.location.reload();
    } catch {
      setSwitching(false);
    }
  }

  // Ferme le menu club au clic exterieur.
  useEffect(() => {
    if (!menuOpen) return;
    const onClick = () => setMenuOpen(false);
    window.addEventListener("click", onClick);
    return () => window.removeEventListener("click", onClick);
  }, [menuOpen]);

  return (
    <>
      <header className="sticky top-0 z-30 glass border-b border-line print:hidden">
        <div className="mx-auto flex max-w-[1500px] items-center gap-3 px-4 py-2.5 sm:px-6 lg:px-8">
          <button type="button" onClick={onOuvrirMenu} className="btn btn-ghost !p-2 lg:hidden" aria-label="Ouvrir le menu">
            <Menu size={20} />
          </button>

          <h2 className="font-display text-[17px] font-bold text-ink truncate min-w-0">{titrePage(pathname)}</h2>

          {/* Recherche de fiches (joueurs, entraineurs, clubs, arbitres) ; la navigation est dans la barre laterale. */}
          <RechercheGlobale />

          {/* Sur mobile, le theme se change dans les reglages : un seul bouton, plus de place pour le titre. */}
          <button type="button" onClick={toggle} className="btn btn-ghost !p-2.5 max-sm:hidden"
            title={theme === "dark" ? "Passer en mode jour" : "Passer en mode nuit"}
            aria-label={theme === "dark" ? "Passer en mode jour" : "Passer en mode nuit"}>
            {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
          </button>
          <button type="button" onClick={() => setSettingsOpen(true)} className="btn btn-ghost !p-2.5"
            title="Réglages" aria-label="Réglages">
            <Settings size={17} />
          </button>

          {/* Club entraine : verrouille pour les non-admin (leur club vient du jeton). */}
          <div className="relative" onClick={(e) => e.stopPropagation()}>
            <button
              onClick={isAdmin ? () => setMenuOpen((o) => !o) : undefined}
              disabled={!isAdmin}
              title={isAdmin ? "Changer de club entraîné" : "Club verrouillé par tes droits d'accès"}
              aria-haspopup={isAdmin ? "menu" : undefined} aria-expanded={isAdmin ? menuOpen : undefined}
              className={`flex items-center gap-2.5 rounded-xl border border-line bg-panel px-2 py-1.5 transition
                ${isAdmin ? "cursor-pointer hover:border-accent/50" : "cursor-default"}`}
            >
              {ownClub ? (
                <ClubBadge clubId={ownClub.id} size={30} />
              ) : (
                <div className="grid h-[30px] w-[30px] place-items-center rounded-full bg-accentstrong text-xs font-bold text-white">FC</div>
              )}
              <div className="hidden text-left leading-tight md:block">
                <div className="max-w-[150px] truncate text-[13px] font-semibold text-ink">{ownClub?.nom ?? "Club non défini"}</div>
                <div className="text-[11px] text-faint">Club entraîné</div>
              </div>
              {isAdmin ? <ChevronDown size={14} className="text-faint max-md:hidden" /> : <Lock size={12} className="text-faint max-md:hidden" />}
            </button>

            {isAdmin && menuOpen && (
              <div role="menu" className="pop-in panel-pop absolute right-0 top-[calc(100%+8px)] z-40 max-h-[420px] min-w-[290px] overflow-auto py-2">
                <div className="h-section px-4 py-2">Changer de club entraîné</div>
                {clubs.length === 0 && (
                  <div className="px-4 py-2 text-xs text-muted">
                    Aucun club chargé. Importez des feuilles FMI ou démarrez le backend.
                  </div>
                )}
                {clubs.map((c) => {
                  const active = c.id === ownClubId;
                  return (
                    <button
                      key={c.id} role="menuitem"
                      onClick={() => switchClub(c.id)}
                      disabled={switching}
                      className={`flex w-full items-center gap-3 px-4 py-2 text-left transition-colors hover:bg-accent/[0.08] ${active ? "bg-accent/[0.1]" : ""}`}
                    >
                      <ClubBadge clubId={c.id} size={24} />
                      <div className="min-w-0 flex-1">
                        <div className={`truncate text-sm ${active ? "font-semibold text-accent" : "text-ink"}`}>{c.nom}</div>
                        {c.ville && <div className="truncate text-[11px] text-faint">{c.ville}</div>}
                      </div>
                      {active && <Check size={14} className="text-accent" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </header>

      <SettingsDrawer open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </>
  );
}
