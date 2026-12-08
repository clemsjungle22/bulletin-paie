"use client";

import Link from "next/link";
import { useActionState } from "react";
import type { ChampClient } from "@/lib/clients/validation";
import { enregistrerClient, type EtatFormulaireClient } from "./actions";

export interface ValeursClient {
  nom: string;
  code: string;
  statut: "actif" | "inactif";
  contactRhNom: string;
  contactRhEmail: string;
  /** Saisi à la française : « 1,75 ». */
  tauxAtAffiche: string;
}

export function FormulaireClient({ id, initial }: { id: string | null; initial: ValeursClient }) {
  const [etat, action, enCours] = useActionState<EtatFormulaireClient, FormData>(
    enregistrerClient.bind(null, id),
    {},
  );
  // Après un envoi refusé, React réinitialise le formulaire : on le recharge avec la saisie renvoyée.
  const valeur = (c: ChampClient) => etat.valeurs?.[c] ?? initial[c];
  const erreur = (c: ChampClient) => etat.erreurs?.[c];
  const champ = (c: ChampClient) => ({
    id: c,
    name: c,
    defaultValue: valeur(c),
    "aria-invalid": erreur(c) ? true : undefined,
    "aria-describedby": `${c}-aide`,
  });

  return (
    <form action={action} noValidate className="carte grid gap-6 md:grid-cols-2">
      <Champ c="nom" libelle="Raison sociale" erreur={erreur("nom")} aide="Nom interne du client. N'apparaît jamais sur les bulletins.">
        <input {...champ("nom")} className="champ" required maxLength={120} autoComplete="organization" />
      </Champ>

      <Champ
        c="code"
        libelle="Code court"
        erreur={erreur("code")}
        aide={
          id
            ? "Figure dans le nom des fichiers PDF. Le changer ne renomme pas les bulletins déjà générés."
            : "Figure dans le nom des fichiers PDF, ex. 2026-06_SUNBETH_RMT-001.pdf."
        }
      >
        <input
          {...champ("code")}
          className="champ font-medium uppercase"
          required
          maxLength={20}
          autoCapitalize="characters"
          spellCheck={false}
          placeholder="SUNBETH"
        />
      </Champ>

      <Champ c="contactRhNom" libelle="Contact RH (facultatif)" erreur={erreur("contactRhNom")} aide="Personne qui envoie le P-roll côté client.">
        <input {...champ("contactRhNom")} className="champ" maxLength={120} autoComplete="off" />
      </Champ>

      <Champ c="contactRhEmail" libelle="Email du contact RH (facultatif)" erreur={erreur("contactRhEmail")} aide="Pour les échanges de fichiers ; jamais utilisé pour envoyer les bulletins.">
        <input {...champ("contactRhEmail")} type="email" className="champ" maxLength={254} autoComplete="off" />
      </Champ>

      <Champ
        c="tauxAtAffiche"
        libelle="Taux accident de travail affiché (facultatif)"
        erreur={erreur("tauxAtAffiche")}
        aide="Selon la classe de risque du client (1,75 / 2,5 / 5…). Simple légende sur la ligne « Accident de travail » : le montant vient toujours du P-roll."
      >
        <div className="relative max-w-40">
          <input {...champ("tauxAtAffiche")} className="champ pr-8 tabular-nums" inputMode="decimal" placeholder="1,75" maxLength={6} />
          <span className="pointer-events-none absolute inset-y-0 right-3.5 grid place-items-center text-sm text-ink-faint">%</span>
        </div>
      </Champ>

      <fieldset aria-describedby="statut-aide">
        <legend className="petites-capitales mb-2">Statut</legend>
        <div className="inline-flex rounded-full bg-cream/70 p-1">
          {(["actif", "inactif"] as const).map((s) => (
            <label key={s} className="cursor-pointer">
              <input type="radio" name="statut" value={s} defaultChecked={valeur("statut") === s} className="peer sr-only" />
              <span className="block rounded-full px-4 py-1.5 text-sm text-ink-soft transition peer-checked:bg-ink peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-navy/30">
                {s === "actif" ? "Actif" : "Inactif"}
              </span>
            </label>
          ))}
        </div>
        <p id="statut-aide" className="mt-1.5 text-xs text-ink-faint">
          Un client inactif n&apos;est plus proposé à l&apos;import. Son historique reste consultable.
        </p>
        {erreur("statut") && <p className="mt-1 text-sm text-rouille">{erreur("statut")}</p>}
      </fieldset>

      <div className="flex flex-wrap items-center gap-4 md:col-span-2">
        <button type="submit" className="bouton-primaire" disabled={enCours}>
          {enCours ? "Enregistrement…" : id ? "Enregistrer les modifications" : "Créer le client"}
        </button>
        <Link href="/clients" className="text-sm text-ink-soft hover:text-ink">
          Annuler
        </Link>
        {etat.erreur && (
          <p role="alert" className="text-sm text-rouille">
            {etat.erreur}
          </p>
        )}
        {etat.erreurs && !etat.erreur && (
          <p role="alert" className="text-sm text-rouille">
            Corriger les champs signalés.
          </p>
        )}
      </div>
    </form>
  );
}

function Champ({
  c,
  libelle,
  aide,
  erreur,
  children,
}: {
  c: ChampClient;
  libelle: string;
  aide: string;
  erreur?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label htmlFor={c} className="petites-capitales mb-2 block">
        {libelle}
      </label>
      {children}
      {erreur ? (
        <p id={`${c}-aide`} className="mt-1.5 text-sm text-rouille">
          {erreur}
        </p>
      ) : (
        <p id={`${c}-aide`} className="mt-1.5 text-xs text-ink-faint">
          {aide}
        </p>
      )}
    </div>
  );
}
