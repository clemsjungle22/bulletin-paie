/** Formats d'affichage partagés serveur / navigateur. */

const nombre = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });

/** 978981 → « 978 981 » (espace simple, comme sur le bulletin exemple). */
export function formaterFcfa(n: number | null | undefined): string {
  if (n === null || n === undefined) return "";
  return nombre.format(n).replace(/[  ]/g, " ");
}

/** « 2026-06-30 » → « 30/06/2026 ». Chaîne inchangée si le format n'est pas reconnu. */
export function formaterDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
}

const MOIS = [
  "janvier", "février", "mars", "avril", "mai", "juin",
  "juillet", "août", "septembre", "octobre", "novembre", "décembre",
];

/** (2026, 6) → « Juin 2026 ». */
export function libelleMois(annee: number, mois: number): string {
  const nom = MOIS[mois - 1] ?? "?";
  return `${nom.charAt(0).toUpperCase()}${nom.slice(1)} ${annee}`;
}
