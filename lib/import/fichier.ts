/**
 * Contrôle du fichier envoyé à l'import, avant toute lecture par exceljs.
 *
 * Le contenu vient du navigateur : on ne se fie ni à l'extension seule ni au
 * type MIME annoncé. Un .xlsx est une archive ZIP, qui commence toujours par
 * la signature « PK\x03\x04 ».
 */

/** Un P-roll fait quelques centaines de Ko ; 8 Mo laisse une large marge. */
export const TAILLE_MAX_OCTETS = 8 * 1024 * 1024;

const SIGNATURE_ZIP = [0x50, 0x4b, 0x03, 0x04];

export function verifierFichierXlsx(nom: string, taille: number, debut: Uint8Array): string | null {
  const extension = nom.toLowerCase().match(/\.[a-z0-9]+$/)?.[0] ?? "";
  if (extension === ".xls") {
    return "Ancien format Excel (.xls) non pris en charge : ouvrir le fichier dans Excel et l'enregistrer en .xlsx.";
  }
  if (extension !== ".xlsx") return "Le fichier doit être un classeur Excel .xlsx.";
  if (taille === 0) return "Le fichier est vide.";
  if (taille > TAILLE_MAX_OCTETS) {
    return `Fichier trop volumineux (${(taille / 1024 / 1024).toFixed(1)} Mo, maximum ${TAILLE_MAX_OCTETS / 1024 / 1024} Mo).`;
  }
  if (debut.length < SIGNATURE_ZIP.length || SIGNATURE_ZIP.some((o, i) => debut[i] !== o)) {
    return "Ce fichier n'est pas un classeur .xlsx valide (contenu illisible ou fichier renommé).";
  }
  return null;
}
