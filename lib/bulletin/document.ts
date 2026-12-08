import type { LigneValide } from "../proll/parseur";
import type { Periode } from "../proll/periode";
import type { BulletinCompose } from "./composer";

/**
 * Tout ce qu'il faut pour dessiner UN bulletin, et rien d'autre.
 *
 * L'en-tête est toujours celui d'ITM Cameroon (paramètres), jamais celui de
 * l'entreprise cliente : le client n'apparaît que dans le NOM du fichier.
 */

export interface EnteteItm {
  raisonSociale: string;
  ville: string;
  nui: string;
  cnpsEmployeur: string;
  /** PNG ou JPEG ; null tant qu'aucun logo n'est déposé (case laissée vide). */
  logo: { donnees: Uint8Array; format: "png" | "jpg" } | null;
}

export interface DonneesBulletinPdf {
  entete: EnteteItm;
  /** « AAAA-MM-JJ » */
  periodeDebut: string;
  periodeFin: string;
  datePaiement: string;
  modePaiement: string;
  employe: {
    nom: string;
    matricule: string;
    cnps: string | null;
    /** Absents du P-roll : viennent de la fiche employé (null = laissé vide). */
    sitFam: string | null;
    nbEnfants: number | null;
    dateEmbauche: string | null;
    poste: string | null;
    anciennete: string | null;
    categorie: string | null;
  };
  bulletin: BulletinCompose;
}

/** Données de la fiche employé, absentes du P-roll. */
export interface ComplementEmploye {
  sitFam: string | null;
  nbEnfants: number | null;
}

export function assemblerDonneesBulletin(
  ligne: LigneValide,
  bulletin: BulletinCompose,
  periode: Periode,
  entete: EnteteItm,
  complement: ComplementEmploye | null,
): DonneesBulletinPdf {
  return {
    entete,
    periodeDebut: periode.debut,
    periodeFin: periode.fin,
    datePaiement: ligne.datePaiement,
    modePaiement: ligne.modePaiement,
    employe: {
      nom: ligne.nom,
      matricule: ligne.matricule,
      cnps: ligne.cnps,
      sitFam: complement?.sitFam ?? null,
      nbEnfants: complement?.nbEnfants ?? null,
      // Le P-roll fait foi, y compris pour la date d'embauche.
      dateEmbauche: ligne.dateEntree,
      poste: ligne.poste,
      anciennete: bulletin.ancienneteAffichee,
      categorie: bulletin.categorieAffichee,
    },
    bulletin,
  };
}

/**
 * Nom de fichier stable : « 2026-06_SUNBETH_ITMCM-SGC-001.pdf ».
 * Le matricule est gardé lisible ; seuls les caractères interdits dans un nom
 * de fichier (/ \ : * ? " < > | et espaces) deviennent des tirets.
 */
export function nomFichierBulletin(periode: string, codeClient: string, matricule: string): string {
  const propre = (s: string) =>
    s
      .trim()
      .replace(/[\\/:*?"<>|\s]+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "");
  return `${periode}_${propre(codeClient).toUpperCase()}_${propre(matricule)}.pdf`;
}
