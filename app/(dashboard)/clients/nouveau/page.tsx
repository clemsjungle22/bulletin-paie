import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { baseConfiguree } from "@/db";
import { exigerEquipePaie } from "@/lib/auth/session";
import { BaseNonConfiguree } from "../../base-non-configuree";
import { EnTete } from "../../en-tete";
import { FormulaireClient } from "../formulaire-client";

export const metadata: Metadata = { title: "Nouveau client" };

export default function PageNouveauClient() {
  return (
    <>
      <EnTete eyebrow="Entreprises clientes" titre="Nouveau client" />
      <Suspense fallback={<div className="carte h-80 animate-pulse" aria-label="Chargement" />}>
        <Contenu />
      </Suspense>
    </>
  );
}

async function Contenu() {
  await connection();
  await exigerEquipePaie();
  if (!baseConfiguree()) return <BaseNonConfiguree consequence="Le formulaire de création s'affichera alors ici." />;
  return (
    <FormulaireClient
      id={null}
      initial={{ nom: "", code: "", statut: "actif", contactRhNom: "", contactRhEmail: "", tauxAtAffiche: "" }}
    />
  );
}
