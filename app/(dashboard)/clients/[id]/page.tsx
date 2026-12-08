import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { baseConfiguree } from "@/db";
import { exigerEquipePaie } from "@/lib/auth/session";
import { lireClient } from "@/lib/donnees/clients";
import { estUuid } from "@/lib/erreurs";
import { BaseNonConfiguree } from "../../base-non-configuree";
import { EnTete } from "../../en-tete";
import { FormulaireClient } from "../formulaire-client";

export const metadata: Metadata = { title: "Modifier un client" };

export default function PageClient({ params }: PageProps<"/clients/[id]">) {
  return (
    <>
      <EnTete eyebrow="Entreprises clientes" titre="Modifier le client" />
      <Suspense fallback={<div className="carte h-80 animate-pulse" aria-label="Chargement" />}>
        {params.then(({ id }) => (
          <Contenu id={id} />
        ))}
      </Suspense>
    </>
  );
}

async function Contenu({ id }: { id: string }) {
  await exigerEquipePaie();
  if (!baseConfiguree()) return <BaseNonConfiguree consequence="La fiche du client s'affichera alors ici." />;
  if (!estUuid(id)) notFound();
  const c = await lireClient(id);
  if (!c) notFound();
  return (
    <FormulaireClient
      id={c.id}
      initial={{
        nom: c.nom,
        code: c.code,
        statut: c.statut,
        contactRhNom: c.contactRhNom ?? "",
        contactRhEmail: c.contactRhEmail ?? "",
        tauxAtAffiche: c.tauxAtAffiche === null ? "" : String(c.tauxAtAffiche).replace(".", ","),
      }}
    />
  );
}
