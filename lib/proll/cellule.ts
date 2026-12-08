import type { Cell } from "exceljs";

/**
 * Lecture d'une cellule exceljs en valeur exploitable.
 *
 * Le P-roll est presque entièrement fait de formules : on lit le dernier
 * résultat enregistré par Excel, jamais la formule elle-même (l'app ne
 * recalcule rien). Un fichier produit par un outil qui n'enregistre pas ces
 * résultats donne `absente`, et la ligne concernée est rejetée avec ce motif.
 */
export type LectureCellule =
  | { etat: "vide" }
  | { etat: "ok"; valeur: string | number | boolean | Date }
  | { etat: "erreur"; motif: string };

const VIDE: LectureCellule = { etat: "vide" };

function depuisValeur(v: unknown): LectureCellule {
  if (v === null || v === undefined) return VIDE;
  if (typeof v === "string") {
    const t = v.trim();
    return t === "" ? VIDE : { etat: "ok", valeur: t };
  }
  if (typeof v === "number") {
    return Number.isFinite(v) ? { etat: "ok", valeur: v } : { etat: "erreur", motif: "nombre invalide" };
  }
  if (typeof v === "boolean" || v instanceof Date) return { etat: "ok", valeur: v };
  if (typeof v === "object") {
    const o = v as Record<string, unknown>;
    if ("error" in o) return { etat: "erreur", motif: `erreur Excel ${String(o.error)}` };
    if ("formula" in o || "sharedFormula" in o) {
      if (o.result === undefined) {
        return { etat: "erreur", motif: "valeur calculée absente (fichier à ouvrir et réenregistrer dans Excel)" };
      }
      return depuisValeur(o.result);
    }
    if (Array.isArray(o.richText)) {
      return depuisValeur((o.richText as { text: string }[]).map((r) => r.text).join(""));
    }
    if ("text" in o) return depuisValeur(o.text);
  }
  return { etat: "erreur", motif: "contenu de cellule non reconnu" };
}

export function lireCellule(cell: Cell): LectureCellule {
  // Une cellule fusionnée secondaire renvoie la valeur de la cellule maîtresse :
  // sans ce garde-fou, « Gross Total » (bloc facture, C22:D22) remonterait
  // dans la colonne « Nom et Prénom ».
  if (cell.isMerged && cell.master.address !== cell.address) return VIDE;
  return depuisValeur(cell.value);
}

/** Montant FCFA : accepte nombre ou texte « 1 233 981 » / « 1233981,50 ». */
export function versNombre(l: LectureCellule): { ok: true; valeur: number | null } | { ok: false; motif: string } {
  if (l.etat === "vide") return { ok: true, valeur: null };
  if (l.etat === "erreur") return { ok: false, motif: l.motif };
  const v = l.valeur;
  if (typeof v === "number") return { ok: true, valeur: v };
  if (typeof v === "string") {
    const t = v.replace(/[\s  ]/g, "").replace(",", ".");
    if (t === "-") return { ok: true, valeur: null };
    const n = Number(t);
    if (t !== "" && Number.isFinite(n)) return { ok: true, valeur: n };
  }
  return { ok: false, motif: `« ${String(v)} » n'est pas un montant` };
}

/** Date calendaire au format « AAAA-MM-JJ » (sans heure, sans fuseau). */
export function versDate(l: LectureCellule): { ok: true; valeur: string | null } | { ok: false; motif: string } {
  if (l.etat === "vide") return { ok: true, valeur: null };
  if (l.etat === "erreur") return { ok: false, motif: l.motif };
  const v = l.valeur;
  // exceljs livre les dates Excel en minuit UTC : on lit donc les composantes UTC.
  if (v instanceof Date && !Number.isNaN(v.getTime())) return { ok: true, valeur: v.toISOString().slice(0, 10) };
  if (typeof v === "number" && v > 0 && v < 100000) {
    // Numéro de série Excel (cellule non formatée en date) ; 25569 = 1970-01-01.
    return { ok: true, valeur: new Date(Math.round((v - 25569) * 86400000)).toISOString().slice(0, 10) };
  }
  if (typeof v === "string") {
    const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(v);
    if (m) {
      const [j, mo, a] = [Number(m[1]), Number(m[2]), Number(m[3])];
      const d = new Date(Date.UTC(a, mo - 1, j));
      if (d.getUTCDate() === j && d.getUTCMonth() === mo - 1) return { ok: true, valeur: d.toISOString().slice(0, 10) };
    }
  }
  return { ok: false, motif: `« ${String(v)} » n'est pas une date (JJ/MM/AAAA attendu)` };
}

export function versTexte(l: LectureCellule): { ok: true; valeur: string | null } | { ok: false; motif: string } {
  if (l.etat === "vide") return { ok: true, valeur: null };
  if (l.etat === "erreur") return { ok: false, motif: l.motif };
  const v = l.valeur;
  if (v instanceof Date) return { ok: true, valeur: v.toISOString().slice(0, 10) };
  return { ok: true, valeur: String(v).trim() };
}
