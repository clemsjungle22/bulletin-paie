import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { baseConfiguree } from "@/db";
import { exigerEquipePaie } from "@/lib/auth/session";
import { formaterTaux } from "@/lib/bulletin/taux";
import { listerClients } from "@/lib/donnees/clients";
import { BaseNonConfiguree } from "../base-non-configuree";
import { EnTete } from "../en-tete";

export const metadata: Metadata = { title: "Entreprises clientes" };

export default function PageClients({ searchParams }: PageProps<"/clients">) {
  return (
    <>
      <EnTete
        eyebrow="Référentiel"
        titre="Entreprises clientes"
        action={
          <Link href="/clients/nouveau" className="bouton-primaire">
            Nouveau client
          </Link>
        }
      >
        Les clients pour lesquels ITM Cameroon traite la paie. Simple étiquette interne : l&apos;en-tête des bulletins
        reste toujours celui d&apos;ITM Cameroon.
      </EnTete>
      <Suspense fallback={<div className="carte h-48 animate-pulse" aria-label="Chargement" />}>
        <ListeClients searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function ListeClients({ searchParams }: { searchParams: PageProps<"/clients">["searchParams"] }) {
  await connection();
  await exigerEquipePaie();
  if (!baseConfiguree()) return <BaseNonConfiguree consequence="Les clients s'afficheront alors ici." />;

  const [clients, params] = await Promise.all([listerClients(), searchParams]);
  const enregistre = typeof params.enregistre === "string" ? params.enregistre.slice(0, 20) : null;

  return (
    <div className="space-y-4">
      {enregistre && (
        <p role="status" className="carte border-l-4 border-vert py-4 text-sm text-ink">
          Client <strong>{enregistre}</strong> enregistré.
        </p>
      )}

      {clients.length === 0 ? (
        <div className="carte text-center">
          <p className="font-display text-xl font-semibold tracking-tight">Aucun client pour l&apos;instant</p>
          <p className="mt-1 text-sm text-ink-soft">Créez le premier pour pouvoir importer son P-roll.</p>
          <Link href="/clients/nouveau" className="bouton-primaire mt-5">
            Nouveau client
          </Link>
        </div>
      ) : (
        <div className="carte overflow-x-auto p-0">
          <table className="w-full min-w-[720px] text-sm">
            <thead>
              <tr className="border-b border-black/5 text-left">
                <th scope="col" className="petites-capitales px-5 py-3">Entreprise</th>
                <th scope="col" className="petites-capitales px-5 py-3">Contact RH</th>
                <th scope="col" className="petites-capitales px-5 py-3 text-right">Taux AT</th>
                <th scope="col" className="petites-capitales px-5 py-3 text-right">Employés</th>
                <th scope="col" className="petites-capitales px-5 py-3">Statut</th>
                <th scope="col" className="px-5 py-3">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {clients.map((c) => (
                <tr key={c.id} className={`border-b border-black/5 last:border-0 ${c.statut === "inactif" ? "text-ink-faint" : ""}`}>
                  <td className="px-5 py-3">
                    <Link href={`/clients/${c.id}`} className="font-medium text-ink hover:underline">
                      {c.nom}
                    </Link>
                    <div className="text-xs text-ink-faint">{c.code}</div>
                  </td>
                  <td className="px-5 py-3">
                    <div className="text-ink-soft">{c.contactRhNom ?? "—"}</div>
                    {c.contactRhEmail && <div className="text-xs text-ink-faint">{c.contactRhEmail}</div>}
                  </td>
                  <td className="px-5 py-3 text-right tabular-nums">
                    {c.tauxAtAffiche === null ? <span className="text-ink-faint">—</span> : formaterTaux(c.tauxAtAffiche)}
                  </td>
                  <td className="px-5 py-3 text-right tabular-nums">{c.nbEmployes}</td>
                  <td className="px-5 py-3">
                    {c.statut === "actif" ? (
                      <span className="pastille bg-vert/10 text-vert">Actif</span>
                    ) : (
                      <span className="pastille bg-black/5 text-ink-faint">Inactif</span>
                    )}
                  </td>
                  <td className="px-5 py-3 text-right">
                    <Link
                      href={`/clients/${c.id}`}
                      className="rounded-full px-3 py-1 text-sm text-ink-soft transition hover:bg-black/5 hover:text-ink"
                      aria-label={`Modifier ${c.nom}`}
                    >
                      Modifier
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
