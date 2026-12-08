import type { TauxAffiches } from "../bulletin/taux";

/**
 * Validation des paramètres d'ITM Cameroon (en-tête de tous les bulletins et
 * taux AFFICHÉS). Pure et partagée ; le serveur l'applique toujours.
 */

export interface SaisieParametres {
  raisonSociale: string;
  ville: string;
  nui: string;
  cnpsEmployeur: string;
  taux: TauxAffiches;
}

/** Ordre et libellés d'affichage, dans l'ordre du bulletin. */
export const LIGNES_TAUX: readonly { cle: keyof TauxAffiches; libelle: string; bloc: "salarial" | "patronal" }[] = [
  { cle: "irpp", libelle: "IRPP", bloc: "salarial" },
  { cle: "cac", libelle: "CAC", bloc: "salarial" },
  { cle: "tdl", libelle: "Taxes communales", bloc: "salarial" },
  { cle: "cfc_salariale", libelle: "Crédit foncier", bloc: "salarial" },
  { cle: "rav", libelle: "Redevance audiovisuelle", bloc: "salarial" },
  { cle: "pv_salariale", libelle: "Pension vieillesse invalidité décès", bloc: "salarial" },
  { cle: "cfc_patronale", libelle: "CFC patronale", bloc: "patronal" },
  { cle: "fne", libelle: "FNE", bloc: "patronal" },
  { cle: "af_patronale", libelle: "Allocation familiale", bloc: "patronal" },
  { cle: "pv_patronale", libelle: "Pension vieillesse invalidité décès", bloc: "patronal" },
];

export type ChampParametres = Exclude<keyof SaisieParametres, "taux"> | `taux.${keyof TauxAffiches}`;
export type ErreursParametres = Partial<Record<ChampParametres, string>>;
export type ResultatValidation = { ok: true; valeur: SaisieParametres } | { ok: false; erreurs: ErreursParametres };

const texte = (v: unknown) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "");

/**
 * Légende de la colonne TAUX : vide, « - », ou un pourcentage.
 * « 4.2 » → « 4,2% » ; « 1,50 % » → « 1,50% » (décimales gardées telles que saisies,
 * comme « 1,50% » sur le bulletin exemple). null si illisible.
 */
export function normaliserTaux(brut: string): string | null {
  const t = brut.replace(/\s/g, "");
  if (t === "" || t === "-") return t;
  const m = t.match(/^(\d{1,3})(?:[.,](\d{1,2}))?%?$/);
  if (!m) return null;
  return `${m[1]}${m[2] !== undefined ? `,${m[2]}` : ""}%`;
}

export function validerParametres(brut: Record<string, unknown>): ResultatValidation {
  const erreurs: ErreursParametres = {};

  const raisonSociale = texte(brut.raisonSociale);
  if (raisonSociale.length < 2) erreurs.raisonSociale = "Indiquer la raison sociale.";
  else if (raisonSociale.length > 120) erreurs.raisonSociale = "120 caractères maximum.";

  const ville = texte(brut.ville);
  if (ville.length < 2) erreurs.ville = "Indiquer la ville.";
  else if (ville.length > 60) erreurs.ville = "60 caractères maximum.";

  // Formats non imposés au-delà du raisonnable : on recopie ce que l'administration a attribué.
  const nui = texte(brut.nui).toUpperCase();
  if (!nui) erreurs.nui = "Indiquer le NUI.";
  else if (!/^[A-Z0-9 -]{5,30}$/.test(nui)) erreurs.nui = "Lettres majuscules, chiffres, espaces ou tirets (5 à 30).";

  const cnpsEmployeur = texte(brut.cnpsEmployeur).toUpperCase();
  if (!cnpsEmployeur) erreurs.cnpsEmployeur = "Indiquer le numéro CNPS employeur.";
  else if (!/^[A-Z0-9 ./-]{3,30}$/.test(cnpsEmployeur)) {
    erreurs.cnpsEmployeur = "Chiffres, lettres, espaces, points, tirets ou barres (3 à 30).";
  }

  const taux = {} as TauxAffiches;
  for (const { cle } of LIGNES_TAUX) {
    const n = normaliserTaux(texte(brut[`taux.${cle}`]));
    if (n === null) erreurs[`taux.${cle}`] = "Ex. 4,2 — ou « - », ou vide.";
    else taux[cle] = n;
  }

  if (Object.keys(erreurs).length) return { ok: false, erreurs };
  return { ok: true, valeur: { raisonSociale, ville, nui, cnpsEmployeur, taux } };
}
