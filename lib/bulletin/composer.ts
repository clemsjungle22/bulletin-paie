import type { CodeGain, CodeMontant, LigneValide } from "../proll/parseur";
import { GAINS_GABARIT } from "../proll/parseur";
import type { Periode } from "../proll/periode";
import { formaterTaux, type TauxAffiches } from "./taux";

/**
 * Transforme une ligne validée du P-roll en lignes de bulletin (gabarit du
 * bulletin exemple ITM Cameroon, juin 2026).
 *
 * Rien n'est recalculé : chaque MONTANT est celui de l'Excel, arrondi au FCFA.
 * Les colonnes BASE sont, elles aussi, des colonnes de l'Excel (seule exception :
 * la base IRPP, affichée comme « Base annuelle − abattement » ÷ 12 — décision
 * validée, retombe sur 701 083 sur l'exemple).
 *
 * NB : sur le bulletin exemple, « Allocation familiale » (68 529) et « Pension
 * vieillesse » patronale (41 117) sont calculées SANS le plafond CNPS de
 * 750 000, alors que les formules du P-roll l'appliquent (52 500 et 31 500).
 * Plafond confirmé par l'utilisateur : le P-roll fait foi et le bulletin
 * exemple est probablement erroné. Les bulletins générés différeront donc de
 * l'exemple sur ces deux lignes — c'est voulu, ne pas « corriger ».
 */

export type Section = "gain" | "retenue_salariale" | "retenue_patronale" | "autre_retenue";

export interface LigneBulletin {
  section: Section;
  ordre: number;
  code: string;
  libelle: string;
  /** null = colonne BASE vide */
  base: number | null;
  /** "" = colonne TAUX vide */
  taux: string;
  /** null = ligne présente mais vide (autres retenues à zéro) */
  montant: number | null;
}

export interface BulletinCompose {
  lignes: LigneBulletin[];
  totalBrut: number;
  totalRetenuesSalariales: number;
  totalRetenuesPatronales: number;
  totalAutresRetenues: number;
  totalDesRetenues: number;
  netAPayer: number;
  /** « 11 D » */
  categorieAffichee: string | null;
  /** « 00 an(s) 06 mois » */
  ancienneteAffichee: string | null;
}

export interface ParametresComposition {
  periode: Periode;
  taux: TauxAffiches;
  /** Taux AT du client, en % (ex. 1.75). null = colonne TAUX vide. */
  tauxAtAffiche: number | null;
}

/** Arrondi au FCFA, demi-unité vers le haut (montants positifs). */
export const arrondir = (n: number) => Math.round(n);

const LIBELLES_GAINS: Record<CodeGain, string> = {
  salaire_base: "Salaire de base",
  sursalaire: "Sursalaire",
  indemnite_transport: "Indemnité de transport",
  indemnite_logement: "Indemnité de logement",
  indemnite_electricite: "Indemnité d'électricité",
  indemnite_eau: "Indemnité d'eau",
  indemnite_domestique: "Indemnité domestique",
  indemnite_representation: "Indemnité de représentation",
  indemnite_conges: "Indemnité de congés",
  prime_anciennete: "Prime d'ancienneté",
  treizieme_mois: "13ème mois",
  prime_caisse: "Prime de caisse ou de billetage",
  prime_technicite: "Prime de technicité",
  prime_exceptionnelle: "Prime exceptionnelle",
  indemnite_nourriture: "Indemnité de nourriture",
  indemnite_vehicule: "Indemnité de véhicule",
  prime_outillage: "Prime d'outillage",
  indemnite_conges_non_jouis: "Indemnité de congés acquis non jouis",
};

/**
 * Ancienneté entre la date d'entrée et la fin du mois affiché.
 *
 * Règle retenue pour coller au bulletin exemple (15/01/2026 → 30/06/2026
 * affiché « 00 an(s) 06 mois ») : un mois commencé compte. Hypothèse à faire
 * confirmer par la personne qui gère la paie ; elle ne touche à aucun montant.
 */
export function calculerAnciennete(dateEntree: string, finPeriode: string): { annees: number; mois: number } {
  const [a1, m1, j1] = dateEntree.split("-").map(Number);
  const [a2, m2, j2] = finPeriode.split("-").map(Number);
  let mois = (a2 - a1) * 12 + (m2 - m1);
  if (j2 < j1) mois -= 1; // mois complets révolus
  const resteJours = j2 !== j1; // il reste une fraction de mois
  if (resteJours) mois += 1;
  mois = Math.max(0, mois);
  return { annees: Math.floor(mois / 12), mois: mois % 12 };
}

const deuxChiffres = (n: number) => String(n).padStart(2, "0");

export function composerBulletin(ligne: LigneValide, p: ParametresComposition): BulletinCompose {
  const m = (code: CodeMontant) => arrondir(ligne.montants[code]);
  const lignes: LigneBulletin[] = [];
  const ajouter = (l: Omit<LigneBulletin, "ordre">) =>
    lignes.push({ ...l, ordre: lignes.filter((x) => x.section === l.section).length + 1 });

  // --- Gains : les 8 du gabarit toujours, les autres seulement si non nuls ---
  const autresGains = (Object.keys(LIBELLES_GAINS) as CodeGain[]).filter((c) => !GAINS_GABARIT.includes(c));
  for (const code of [...GAINS_GABARIT, ...autresGains]) {
    const montant = m(code);
    if (!GAINS_GABARIT.includes(code) && montant === 0) continue;
    ajouter({ section: "gain", code, libelle: LIBELLES_GAINS[code], base: montant, taux: "", montant });
  }

  // --- Retenues salariales (ordre et libellés du bulletin exemple) ---
  const t = p.taux;
  const sal: [string, string, number | null, string, number][] = [
    ["irpp", "IRPP", arrondir(ligne.montants.base_annuelle_abattement / 12), t.irpp, m("irpp")],
    ["cac", "CAC", m("irpp"), t.cac, m("cac")],
    ["tdl", "Taxes communales", m("salaire_base"), t.tdl, m("tdl")],
    ["cfc_salariale", "Crédit foncier", m("salaire_brut_taxable"), t.cfc_salariale, m("cfc_salariale")],
    ["rav", "Redevance audiovisuelle", m("salaire_brut"), t.rav, m("rav")],
    ["pv_salariale", "Pension vieillesse invalidité décès", m("salaire_cotisable"), t.pv_salariale, m("pv_salariale")],
  ];
  for (const [code, libelle, base, taux, montant] of sal) {
    ajouter({ section: "retenue_salariale", code, libelle, base, taux, montant });
  }
  const nonLibellee = arrondir(ligne.autreRetenueNonLibellee);
  if (nonLibellee !== 0) {
    // Comprise dans le total des retenues salariales du P-roll : affichée dans ce bloc.
    ajouter({ section: "retenue_salariale", code: "non_libellee", libelle: "Autre retenue", base: null, taux: "", montant: nonLibellee });
  }

  // --- Retenues patronales (informatives) ---
  const pat: [string, string, number, string, number][] = [
    ["cfc_patronale", "CFC patronale", m("salaire_brut"), t.cfc_patronale, m("cfc_patronale")],
    ["fne", "FNE", m("salaire_brut"), t.fne, m("fne")],
    ["af_patronale", "Allocation familiale", m("salaire_cotisable"), t.af_patronale, m("af_patronale")],
    ["pv_patronale", "Pension vieillesse invalidité décès", m("salaire_cotisable"), t.pv_patronale, m("pv_patronale")],
    ["at_patronale", "Accident de travail", m("salaire_cotisable"), formaterTaux(p.tauxAtAffiche), m("at_patronale")],
  ];
  for (const [code, libelle, base, taux, montant] of pat) {
    ajouter({ section: "retenue_patronale", code, libelle, base, taux, montant });
  }

  // --- Autres retenues : lignes toujours présentes, vides si nulles ---
  const autres: [string, string, CodeMontant][] = [
    ["acompte", "Acompte", "acompte"],
    ["saisies", "Saisies/Salaire", "saisies"],
    ["remboursement_pret", "Remboursement prêt", "remboursement_pret"],
  ];
  for (const [code, libelle, champ] of autres) {
    const montant = m(champ);
    ajouter({ section: "autre_retenue", code, libelle, base: null, taux: "", montant: montant === 0 ? null : montant });
  }

  // --- Totaux : ceux du P-roll (déjà contrôlés à ±2 FCFA), jamais des sommes recalculées ---
  const totalRetenuesSalariales = m("total_retenues_salariales");
  const totalAutresRetenues = autres.reduce((s, [, , champ]) => s + m(champ), 0);

  const categorie = [ligne.categorie, ligne.echelon].filter(Boolean).join(" ") || null;
  let anciennete: string | null = null;
  if (ligne.dateEntree) {
    const { annees, mois } = calculerAnciennete(ligne.dateEntree, p.periode.fin);
    anciennete = `${deuxChiffres(annees)} an(s) ${deuxChiffres(mois)} mois`;
  }

  return {
    lignes,
    totalBrut: m("salaire_brut"),
    totalRetenuesSalariales,
    totalRetenuesPatronales: m("total_retenues_patronales"),
    totalAutresRetenues,
    totalDesRetenues: totalRetenuesSalariales + totalAutresRetenues,
    netAPayer: m("net_a_payer"),
    categorieAffichee: categorie,
    ancienneteAffichee: anciennete,
  };
}
