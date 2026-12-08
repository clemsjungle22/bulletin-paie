import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { baseConfiguree } from "@/db";
import { exigerEquipePaie } from "@/lib/auth/session";
import { listerEntreprisesActives } from "@/lib/donnees/import";
import { BaseNonConfiguree } from "../base-non-configuree";
import { EnTete } from "../en-tete";
import { FormulaireImport } from "./formulaire-import";

export const metadata: Metadata = { title: "Import du P-roll" };

export default function PageImport() {
  return (
    <>
      <EnTete eyebrow="Import mensuel" titre="Importer un P-roll">
        Choisissez le client, le fichier Excel et le mois. Les montants sont repris tels quels du P-roll : rien
        n&apos;est recalculé. Rien n&apos;est enregistré avant votre validation.
      </EnTete>
      <Suspense fallback={<div className="carte h-64 animate-pulse" aria-label="Chargement" />}>
        <ContenuImport />
      </Suspense>
    </>
  );
}

async function ContenuImport() {
  await connection();
  await exigerEquipePaie();

  if (!baseConfiguree()) {
    return <BaseNonConfiguree consequence="La liste des entreprises clientes s'affichera alors ici." />;
  }

  const entreprises = await listerEntreprisesActives();
  return <FormulaireImport entreprises={entreprises} />;
}
