import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { baseConfiguree } from "@/db";
import { exigerEquipePaie } from "@/lib/auth/session";
import { TAUX_AFFICHES_DEFAUT } from "@/lib/bulletin/taux";
import { lireParametres } from "@/lib/donnees/parametres";
import { LIGNES_TAUX } from "@/lib/parametres/validation";
import { BaseNonConfiguree } from "../base-non-configuree";
import { EnTete } from "../en-tete";
import { FormulaireParametres } from "./formulaire-parametres";

export const metadata: Metadata = { title: "Paramètres" };

export default function PageParametres() {
  return (
    <>
      <EnTete eyebrow="ITM Cameroon" titre="Paramètres">
        L&apos;identité imprimée en tête de chaque bulletin, quel que soit le client, et les taux affichés.
      </EnTete>
      <Suspense fallback={<div className="carte h-96 animate-pulse" aria-label="Chargement" />}>
        <Contenu />
      </Suspense>
    </>
  );
}

async function Contenu() {
  await connection();
  await exigerEquipePaie();
  if (!baseConfiguree()) return <BaseNonConfiguree consequence="Les paramètres s'afficheront alors ici." />;

  const p = await lireParametres();
  // Jamais enregistrés : identité vide, taux du bulletin exemple proposés.
  const taux = p?.taux ?? TAUX_AFFICHES_DEFAUT;
  const initial: Record<string, string> = {
    raisonSociale: p?.raisonSociale ?? "",
    ville: p?.ville ?? "",
    nui: p?.nui ?? "",
    cnpsEmployeur: p?.cnpsEmployeur ?? "",
    ...Object.fromEntries(LIGNES_TAUX.map(({ cle }) => [`taux.${cle}`, taux[cle]])),
  };

  return (
    <div className="space-y-4">
      {!p && (
        <p className="carte border-l-4 border-amber py-4 text-sm text-ink">
          Paramètres jamais enregistrés : aucun bulletin ne pourra être généré tant que l&apos;en-tête n&apos;est pas
          rempli. Les taux proposés sont ceux du bulletin exemple.
        </p>
      )}
      <FormulaireParametres initial={initial} dejaEnregistre={Boolean(p)} />
    </div>
  );
}
