// src/app/accueil/page.tsx
//
// Route /accueil : l'accueil d'un nouveau club, pour son referent.

import { redirect } from "next/navigation";

import { AccueilClub } from "@/features/accueil/components/AccueilClub";
import { getCurrentUserServer } from "@/features/auth/lib/auth";

export const metadata = { title: "Accueil du club · Foot Analytics" };

export default async function Route() {
  if ((await getCurrentUserServer())?.role !== "referent") redirect("/");
  return <AccueilClub />;
}
