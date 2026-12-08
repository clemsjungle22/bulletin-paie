"use server";

import { exigerEquipePaie } from "@/lib/auth/session";
import { composerBulletin } from "@/lib/bulletin/composer";
import { assemblerDonneesBulletin, nomFichierBulletin } from "@/lib/bulletin/document";
import { rendreBulletinPdf } from "@/lib/bulletin/pdf";
import {
  complementEmploye,
  compterBulletinsPeriode,
  lireTauxAffiches,
  matriculesConnus,
  trouverEntrepriseActive,
} from "@/lib/donnees/import";
import { lireParametres } from "@/lib/donnees/parametres";
import { estUuid, messageErreurServeur } from "@/lib/erreurs";
import { libelleMois } from "@/lib/format";
import { construireApercu, type Apercu } from "@/lib/import/apercu";
import { verifierFichierXlsx } from "@/lib/import/fichier";
import { analyserFeuille, chargerClasseur, listerFeuilles } from "@/lib/proll/parseur";

/**
 * Écran d'import, étape « aperçu » : rien n'est enregistré ici.
 * Le fichier est relu à chaque appel (il reste dans le navigateur entre les
 * deux étapes) ; son enregistrement, avec la copie de l'original, se fera à
 * la validation de l'import.
 */

export interface FeuilleOption {
  nom: string;
  /** « 2026-06 » ; null si le mois n'a pas pu être lu dans le nom de la feuille. */
  periode: string | null;
  libelle: string | null;
}

export type ResultatFeuilles = { ok: true; feuilles: FeuilleOption[] } | { ok: false; erreur: string };
export type ResultatAnalyse =
  | { ok: true; apercu: Apercu; entreprise: { nom: string; code: string } }
  | { ok: false; erreur: string };

class SaisieInvalide extends Error {}

const MODE_MAX = 40;

async function lireClasseurEnvoye(formData: FormData) {
  const fichier = formData.get("fichier");
  if (!(fichier instanceof File)) throw new SaisieInvalide("Aucun fichier reçu.");
  const octets = new Uint8Array(await fichier.arrayBuffer());
  const refus = verifierFichierXlsx(fichier.name, fichier.size, octets.subarray(0, 4));
  if (refus) throw new SaisieInvalide(refus);
  try {
    return await chargerClasseur(octets);
  } catch {
    throw new SaisieInvalide("Fichier illisible : il est peut-être endommagé ou protégé par un mot de passe.");
  }
}

function texteChamp(formData: FormData, nom: string): string {
  const v = formData.get(nom);
  return typeof v === "string" ? v.trim() : "";
}

function dateValide(iso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const d = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso;
}

function messageErreur(e: unknown, contexte: string): string {
  return e instanceof SaisieInvalide ? e.message : messageErreurServeur(e, `import, ${contexte}`);
}

/** Étape 1 : feuilles (mois) disponibles dans le classeur. */
export async function lireFeuilles(formData: FormData): Promise<ResultatFeuilles> {
  try {
    await exigerEquipePaie();
    const classeur = await lireClasseurEnvoye(formData);
    const feuilles = listerFeuilles(classeur).map((f) => ({
      nom: f.nom,
      periode: f.periode?.code ?? null,
      libelle: f.periode ? libelleMois(f.periode.annee, f.periode.mois) : null,
    }));
    if (feuilles.length === 0) return { ok: false, erreur: "Le classeur ne contient aucune feuille visible." };
    return { ok: true, feuilles };
  } catch (e) {
    return { ok: false, erreur: messageErreur(e, "lecture des feuilles") };
  }
}

/**
 * Contrôles et lecture communs à l'aperçu et au PDF : saisie, client (relu en
 * base), fichier, feuille. Lève SaisieInvalide pour toute entrée refusée.
 */
async function preparerAnalyse(formData: FormData) {
  const idEntreprise = texteChamp(formData, "idEntreprise");
  if (!estUuid(idEntreprise)) throw new SaisieInvalide("Choisir l'entreprise cliente.");
  const nomFeuille = texteChamp(formData, "feuille");
  if (!nomFeuille || nomFeuille.length > 100) throw new SaisieInvalide("Choisir la feuille du mois à importer.");
  const datePaiement = texteChamp(formData, "datePaiement");
  if (datePaiement && !dateValide(datePaiement)) throw new SaisieInvalide("Date de paiement invalide.");
  const modePaiement = texteChamp(formData, "modePaiement");
  if (modePaiement.length > MODE_MAX) throw new SaisieInvalide(`Mode de paiement trop long (${MODE_MAX} caractères max).`);

  // Le client vient de la base, jamais du navigateur : seul son identifiant est reçu.
  const entreprise = await trouverEntrepriseActive(idEntreprise);
  if (!entreprise) throw new SaisieInvalide("Entreprise cliente introuvable ou inactive.");

  const classeur = await lireClasseurEnvoye(formData);
  if (!listerFeuilles(classeur).some((f) => f.nom === nomFeuille)) {
    throw new SaisieInvalide(`Feuille « ${nomFeuille} » absente de ce fichier.`);
  }

  const resultat = analyserFeuille(classeur, nomFeuille, {
    datePaiement: datePaiement || null,
    modePaiement: modePaiement || null,
  });
  return { entreprise, resultat };
}

/** Étape 2 : analyse d'une feuille pour un client, sans rien enregistrer. */
export async function analyserImport(formData: FormData): Promise<ResultatAnalyse> {
  try {
    await exigerEquipePaie();
    const { entreprise, resultat } = await preparerAnalyse(formData);
    const [taux, connus, nbBulletinsExistants] = await Promise.all([
      lireTauxAffiches(),
      matriculesConnus(entreprise.id, resultat.lignes.map((l) => l.matriculeNormalise)),
      resultat.periode ? compterBulletinsPeriode(entreprise.id, resultat.periode.code) : Promise.resolve(0),
    ]);

    const apercu = construireApercu(resultat, {
      taux,
      tauxAtAffiche: entreprise.tauxAtAffiche,
      matriculesConnus: connus,
      nbBulletinsExistants,
    });
    return { ok: true, apercu, entreprise: { nom: entreprise.nom, code: entreprise.code } };
  } catch (e) {
    return { ok: false, erreur: messageErreur(e, "analyse") };
  }
}

export type ResultatPdf = { ok: true; pdf: Uint8Array; nomFichier: string } | { ok: false; erreur: string };

/**
 * PDF d'aperçu d'UNE ligne, tel qu'il sera généré : en-tête ITM Cameroon
 * (Paramètres), montants du P-roll. Rien n'est enregistré ni stocké.
 */
export async function apercuPdf(formData: FormData): Promise<ResultatPdf> {
  try {
    await exigerEquipePaie();
    const ligneExcel = Number(texteChamp(formData, "ligneExcel"));
    if (!Number.isInteger(ligneExcel) || ligneExcel < 1) throw new SaisieInvalide("Ligne inconnue.");

    const { entreprise, resultat } = await preparerAnalyse(formData);
    if (resultat.erreursFichier.length || !resultat.periode) {
      throw new SaisieInvalide("Le fichier n'est pas importable en l'état : voir l'aperçu.");
    }
    const ligne = resultat.lignes.find((l) => l.ligneExcel === ligneExcel);
    if (!ligne) throw new SaisieInvalide(`Ligne ${ligneExcel} absente ou rejetée.`);

    const [parametres, complement] = await Promise.all([
      lireParametres(),
      complementEmploye(entreprise.id, ligne.matriculeNormalise),
    ]);
    if (!parametres) {
      throw new SaisieInvalide("Renseigner d'abord l'en-tête d'ITM Cameroon dans Paramètres.");
    }

    const bulletin = composerBulletin(ligne, {
      periode: resultat.periode,
      taux: parametres.taux,
      tauxAtAffiche: entreprise.tauxAtAffiche,
    });
    const entete = {
      raisonSociale: parametres.raisonSociale,
      ville: parametres.ville,
      nui: parametres.nui,
      cnpsEmployeur: parametres.cnpsEmployeur,
      logo: null, // dépôt du logo : avec le stockage Supabase
    };
    const pdf = await rendreBulletinPdf(assemblerDonneesBulletin(ligne, bulletin, resultat.periode, entete, complement));
    return { ok: true, pdf, nomFichier: nomFichierBulletin(resultat.periode.code, entreprise.code, ligne.matricule) };
  } catch (e) {
    return { ok: false, erreur: messageErreur(e, "aperçu PDF") };
  }
}
