/**
 * Validation de la fiche « entreprise cliente » (création et modification).
 *
 * Pure et partagée : le serveur l'applique toujours, quel que soit ce que le
 * navigateur a vérifié avant.
 */

export interface SaisieClient {
  nom: string;
  /** Majuscules, 2 à 20 caractères parmi A-Z 0-9 _ - (contrainte de la base). */
  code: string;
  statut: "actif" | "inactif";
  contactRhNom: string | null;
  contactRhEmail: string | null;
  /** En %, ex. 1.75 ; null = colonne TAUX vide sur la ligne Accident de travail. */
  tauxAtAffiche: number | null;
}

export type ChampClient = keyof SaisieClient;
export type ErreursClient = Partial<Record<ChampClient, string>>;
export type ResultatValidation = { ok: true; valeur: SaisieClient } | { ok: false; erreurs: ErreursClient };

export const TAUX_AT_MAX = 20;

const texte = (v: unknown) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "");

/** « 1,75 », « 1.75 », « 1,75 % » → 1.75 ; « » → null ; illisible → NaN. */
export function lireTaux(brut: string): number | null {
  const t = brut.replace(/\s|%/g, "").replace(",", ".");
  if (t === "") return null;
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : Number.NaN;
}

export function validerSaisieClient(brut: Record<string, unknown>): ResultatValidation {
  const erreurs: ErreursClient = {};

  const nom = texte(brut.nom);
  if (nom.length < 2) erreurs.nom = "Indiquer le nom de l'entreprise.";
  else if (nom.length > 120) erreurs.nom = "120 caractères maximum.";

  const code = texte(brut.code).toUpperCase();
  if (!code) erreurs.code = "Indiquer un code court (ex. SUNBETH).";
  else if (!/^[A-Z0-9_-]{2,20}$/.test(code)) {
    erreurs.code = "2 à 20 caractères : lettres sans accent, chiffres, tiret ou souligné, sans espace.";
  }

  const statutBrut = texte(brut.statut);
  if (statutBrut !== "actif" && statutBrut !== "inactif") erreurs.statut = "Statut invalide.";

  const contactRhNom = texte(brut.contactRhNom) || null;
  if (contactRhNom && contactRhNom.length > 120) erreurs.contactRhNom = "120 caractères maximum.";

  const contactRhEmail = texte(brut.contactRhEmail).toLowerCase() || null;
  if (contactRhEmail && (contactRhEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactRhEmail))) {
    erreurs.contactRhEmail = "Adresse email invalide.";
  }

  const tauxAtAffiche = lireTaux(texte(brut.tauxAtAffiche));
  if (tauxAtAffiche !== null) {
    if (Number.isNaN(tauxAtAffiche)) erreurs.tauxAtAffiche = "Nombre attendu, ex. 1,75.";
    else if (tauxAtAffiche <= 0 || tauxAtAffiche > TAUX_AT_MAX) {
      erreurs.tauxAtAffiche = `Taux attendu entre 0 et ${TAUX_AT_MAX} %.`;
    } else if (!/^\d+([.,]\d{1,2})?$/.test(texte(brut.tauxAtAffiche).replace(/\s|%/g, ""))) {
      // Compté sur le texte : 1.15 * 100 vaut 114.99999999999999 en virgule flottante.
      erreurs.tauxAtAffiche = "Deux décimales maximum.";
    }
  }

  if (Object.keys(erreurs).length) return { ok: false, erreurs };
  return {
    ok: true,
    valeur: { nom, code, statut: statutBrut as SaisieClient["statut"], contactRhNom, contactRhEmail, tauxAtAffiche },
  };
}
