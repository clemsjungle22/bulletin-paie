"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { LIGNES_TAUX, type ChampParametres } from "@/lib/parametres/validation";
import { enregistrerParametresItm, type EtatParametres } from "./actions";

export function FormulaireParametres({ initial, dejaEnregistre }: { initial: Record<string, string>; dejaEnregistre: boolean }) {
  const [etat, action, enCours] = useActionState<EtatParametres, FormData>(enregistrerParametresItm, {});
  const valeur = (c: ChampParametres) => etat.valeurs?.[c] ?? initial[c] ?? "";
  const erreur = (c: ChampParametres) => etat.erreurs?.[c];

  // Aperçu de l'en-tête mis à jour pendant la saisie.
  const [apercu, setApercu] = useState({
    raisonSociale: valeur("raisonSociale"),
    ville: valeur("ville"),
    nui: valeur("nui"),
    cnpsEmployeur: valeur("cnpsEmployeur"),
  });
  const suivre = (e: React.FormEvent<HTMLFormElement>) => {
    const f = new FormData(e.currentTarget);
    setApercu({
      raisonSociale: String(f.get("raisonSociale") ?? ""),
      ville: String(f.get("ville") ?? ""),
      nui: String(f.get("nui") ?? "").toUpperCase(),
      cnpsEmployeur: String(f.get("cnpsEmployeur") ?? "").toUpperCase(),
    });
  };

  const champ = (c: ChampParametres) => ({
    id: c,
    name: c,
    defaultValue: valeur(c),
    "aria-invalid": erreur(c) ? true : undefined,
    "aria-describedby": `${c}-aide`,
  });

  return (
    <form action={action} onInput={suivre} noValidate className="space-y-6">
      <section className="carte grid gap-6 lg:grid-cols-[1fr_22rem]" aria-labelledby="titre-identite">
        <div className="grid gap-5 sm:grid-cols-2">
          <h2 id="titre-identite" className="font-display text-xl font-semibold tracking-tight sm:col-span-2">
            En-tête des bulletins
          </h2>
          <Champ c="raisonSociale" libelle="Raison sociale" erreur={erreur("raisonSociale")} aide="Telle qu'elle doit apparaître sur le bulletin.">
            <input {...champ("raisonSociale")} className="champ" maxLength={120} autoComplete="organization" />
          </Champ>
          <Champ c="ville" libelle="Ville" erreur={erreur("ville")} aide="Ex. Douala.">
            <input {...champ("ville")} className="champ" maxLength={60} autoComplete="address-level2" />
          </Champ>
          <Champ c="nui" libelle="NUI" erreur={erreur("nui")} aide="Numéro d'identifiant unique (impôts).">
            <input {...champ("nui")} className="champ uppercase tabular-nums" maxLength={30} spellCheck={false} />
          </Champ>
          <Champ c="cnpsEmployeur" libelle="N° CNPS employeur" erreur={erreur("cnpsEmployeur")} aide="Celui d'ITM Cameroon, pas celui des clients.">
            <input {...champ("cnpsEmployeur")} className="champ uppercase tabular-nums" maxLength={30} spellCheck={false} />
          </Champ>
          <div className="sm:col-span-2">
            <p className="petites-capitales mb-2">Logo</p>
            <p className="rounded-xl bg-cream/60 px-3.5 py-2.5 text-sm text-ink-soft">
              Le dépôt du logo arrivera avec le stockage de fichiers Supabase (les fichiers ne sont jamais gardés sur
              le serveur lui-même).
            </p>
          </div>
        </div>

        <div aria-label="Aperçu de l'en-tête" className="self-start rounded-2xl border border-black/10 bg-white p-5">
          <p className="petites-capitales mb-3">Aperçu</p>
          <div className="flex items-start gap-3">
            <div className="grid size-12 shrink-0 place-items-center rounded-lg border border-dashed border-black/20 text-[0.625rem] text-ink-faint">
              Logo
            </div>
            <div className="min-w-0 text-xs leading-relaxed">
              <p className="truncate text-sm font-semibold text-ink">{apercu.raisonSociale || "Raison sociale"}</p>
              <p className="text-ink-soft">{apercu.ville || "Ville"}</p>
              <p className="text-ink-soft">NUI : {apercu.nui || "—"}</p>
              <p className="text-ink-soft">N° CNPS : {apercu.cnpsEmployeur || "—"}</p>
            </div>
          </div>
          <p className="mt-4 border-t border-black/10 pt-3 text-center font-display text-sm font-semibold tracking-wide">
            BULLETIN DE PAIE
          </p>
        </div>
      </section>

      <section className="carte" aria-labelledby="titre-taux">
        <h2 id="titre-taux" className="font-display text-xl font-semibold tracking-tight">
          Taux affichés
        </h2>
        <p className="mt-1 max-w-3xl text-sm text-ink-soft">
          Simples légendes de la colonne TAUX : les montants viennent toujours du P-roll, ces valeurs ne servent à
          aucun calcul. Laisser vide pour une colonne vide, « - » pour un tiret. Le taux accident de travail se règle
          par client, dans <Link href="/clients" className="text-brand hover:underline">Clients</Link>. Les bulletins
          déjà générés gardent les taux de leur génération.
        </p>
        <div className="mt-5 grid gap-x-8 gap-y-2 md:grid-cols-2">
          {(["salarial", "patronal"] as const).map((bloc) => (
            <fieldset key={bloc}>
              <legend className="petites-capitales mb-2">
                {bloc === "salarial" ? "Retenues salariales" : "Retenues patronales"}
              </legend>
              <div className="divide-y divide-black/5">
                {LIGNES_TAUX.filter((l) => l.bloc === bloc).map(({ cle, libelle }) => {
                  const c = `taux.${cle}` as const;
                  return (
                    <div key={cle} className="grid grid-cols-[1fr_7rem] items-center gap-3 py-2">
                      <label htmlFor={c} className="text-sm text-ink">
                        {libelle}
                        {erreur(c) && (
                          <span id={`${c}-aide`} className="block text-xs text-rouille">
                            {erreur(c)}
                          </span>
                        )}
                      </label>
                      <input {...champ(c)} className="champ py-1.5 text-right tabular-nums" maxLength={8} placeholder="vide" />
                    </div>
                  );
                })}
              </div>
            </fieldset>
          ))}
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-4">
        <button type="submit" className="bouton-primaire" disabled={enCours}>
          {enCours ? "Enregistrement…" : dejaEnregistre || etat.enregistreLe ? "Enregistrer les modifications" : "Enregistrer"}
        </button>
        <p aria-live="polite" className="text-sm">
          {etat.erreur && <span className="text-rouille">{etat.erreur}</span>}
          {etat.erreurs && <span className="text-rouille">Corriger les champs signalés.</span>}
          {etat.enregistreLe && !etat.erreurs && !etat.erreur && <span className="text-vert">Paramètres enregistrés.</span>}
        </p>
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
  c: ChampParametres;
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
      <p id={`${c}-aide`} className={erreur ? "mt-1.5 text-sm text-rouille" : "mt-1.5 text-xs text-ink-faint"}>
        {erreur ?? aide}
      </p>
    </div>
  );
}
