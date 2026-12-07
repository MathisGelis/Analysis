// src/features/matchs/components/DeleteMatchButton.tsx
"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Trash2 } from "lucide-react";

import { api } from "@/shared/lib/api";
import { useFeedback } from "@/shared/lib/feedback-context";
import { useReconstruction } from "@/features/fmi/lib/reconstruire-si-admin";

export function DeleteMatchButton({
  matchId, label,
}: { matchId: string; label?: string }) {
  const { notifier, confirmer } = useFeedback();
  const router = useRouter();
  const { reconstruire } = useReconstruction();
  const [busy, setBusy] = useState(false);

  async function onClick(e: React.MouseEvent) {
    // Stop la propagation : ne pas declencher le <Link> parent eventuel.
    e.preventDefault();
    e.stopPropagation();
    if (!(await confirmer({
      titre: `Supprimer ce match${label ? ` (${label})` : ""} ?`,
      message: "Les compositions, événements et liens arbitres seront aussi supprimés.",
      danger: true,
    }))) return;
    setBusy(true);
    try {
      await api.deleteMatch(matchId);
      await reconstruire().catch(() => undefined);
      router.refresh();
    } catch (err) {
      notifier.erreur("Suppression impossible : " + (err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      className="btn text-xs"
      onClick={onClick}
      disabled={busy}
      title="Supprimer le match"
    >
      <Trash2 size={11}/>
    </button>
  );
}
