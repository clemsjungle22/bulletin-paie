import { normaliserLibelle } from "./normaliser";

/**
 * Période d'un bulletin, déduite du nom de la feuille Excel
 * (« PAYROLL JUNE 2026 », « PAYROLL AOÛT 2026 », « PAYROLL SEPT 2026 »…).
 *
 * Décision : le bulletin affiche le mois calendaire (01/06 → 30/06), pas le
 * cycle interne du P-roll (« 26th may - 25th june »), qui est conservé à part
 * dans `cycle_source` à titre d'information.
 */
export interface Periode {
  /** « 2026-06 » */
  code: string;
  annee: number;
  mois: number;
  /** « 2026-06-01 » */
  debut: string;
  /** « 2026-06-30 » */
  fin: string;
}

const MOIS: Record<string, number> = {};
const noms: [number, string[]][] = [
  [1, ["janvier", "janv", "january", "jan"]],
  [2, ["fevrier", "fevr", "fev", "february", "feb"]],
  [3, ["mars", "march", "mar"]],
  [4, ["avril", "avr", "april", "apr"]],
  [5, ["mai", "may"]],
  [6, ["juin", "june", "jun"]],
  [7, ["juillet", "juil", "july", "jul"]],
  [8, ["aout", "august", "aug"]],
  [9, ["septembre", "september", "sept", "sep"]],
  [10, ["octobre", "october", "oct"]],
  [11, ["novembre", "november", "nov"]],
  [12, ["decembre", "december", "dec"]],
];
for (const [numero, variantes] of noms) for (const v of variantes) MOIS[v] = numero;

const pad = (n: number) => String(n).padStart(2, "0");

export function construirePeriode(annee: number, mois: number): Periode {
  const dernierJour = new Date(Date.UTC(annee, mois, 0)).getUTCDate();
  const code = `${annee}-${pad(mois)}`;
  return { code, annee, mois, debut: `${code}-01`, fin: `${code}-${pad(dernierJour)}` };
}

/** Renvoie la période, ou `null` si le nom ne contient pas exactement un mois et une année. */
export function periodeDepuisNomFeuille(nomFeuille: string): Periode | null {
  const jetons = normaliserLibelle(nomFeuille).split(" ");
  const mois = [...new Set(jetons.filter((j) => j in MOIS).map((j) => MOIS[j]))];
  const annees = [...new Set(jetons.filter((j) => /^20\d{2}$/.test(j)).map(Number))];
  if (mois.length !== 1 || annees.length !== 1) return null;
  return construirePeriode(annees[0], mois[0]);
}
