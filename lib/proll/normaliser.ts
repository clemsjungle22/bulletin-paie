/**
 * Normalisation des libellés de colonnes du P-roll.
 *
 * Les en-têtes réels contiennent des retours à la ligne, des espaces doubles,
 * des accents, des suffixes de formule entre parenthèses (« IRPP Mensuel\n(A) »,
 * « Retenues  Salariales (A+B+C+D+E+F+G) ») et même des coquilles
 * (« Imdemnité de transport »). On compare donc toujours des formes normalisées,
 * jamais le texte brut — et jamais la position de la colonne.
 */
export function normaliserLibelle(texte: string): string {
  return texte
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "") // accents
    .toLowerCase()
    .replace(/\([^)]*\)/g, " ") // suffixes « (A) », « (H+I+J+K+L) »
    .replace(/[^a-z0-9%]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

/**
 * Clé de rapprochement d'un matricule à l'intérieur d'une entreprise cliente.
 * Le matricule est conservé tel quel en base ; cette clé ne sert qu'à comparer
 * (« itm/cm/rmt/001 » et « ITM/CM/RMT/001 » désignent la même personne).
 */
export function normaliserMatricule(matricule: string): string {
  return matricule.trim().toUpperCase().replace(/\s+/g, "");
}
