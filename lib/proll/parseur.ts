import ExcelJS from "exceljs";
import { COLONNES, COLONNES_IGNOREES, INDEX_LIBELLES, type CodeColonne } from "./colonnes";
import { lireCellule, versDate, versNombre, versTexte, type LectureCellule } from "./cellule";
import { normaliserLibelle, normaliserMatricule } from "./normaliser";
import { periodeDepuisNomFeuille, type Periode } from "./periode";

/**
 * Parseur du P-roll Excel.
 *
 * Principe (cf. skill, section 1) : le P-roll est la source de vérité. Le
 * parseur LIT les montants calculés par Excel ; il ne recalcule aucune
 * cotisation. La seule arithmétique faite ici est un contrôle de cohérence
 * (somme des gains = brut, etc.) : une ligne incohérente est rejetée avec son
 * motif, jamais « corrigée ».
 */

/** Écart toléré entre un total déclaré et la somme de ses composantes (FCFA). */
export const TOLERANCE_FCFA = 2;

type DefParCode = (typeof COLONNES)[number];
type CodesDuGroupe<G extends DefParCode["groupe"]> = Extract<DefParCode, { groupe: G }>["code"];

export type CodeGain = CodesDuGroupe<"gain">;
export type CodeRetenueSalariale = CodesDuGroupe<"retenue_salariale">;
export type CodeRetenuePatronale = CodesDuGroupe<"retenue_patronale">;
export type CodeAutreRetenue = CodesDuGroupe<"autre_retenue">;
export type CodeMontant =
  | CodeGain
  | CodeRetenueSalariale
  | CodeRetenuePatronale
  | CodeAutreRetenue
  | CodesDuGroupe<"base">
  | CodesDuGroupe<"total">;

const codesDe = <G extends DefParCode["groupe"]>(g: G) =>
  COLONNES.filter((c) => c.groupe === g).map((c) => c.code) as CodesDuGroupe<G>[];

export const CODES_GAINS = codesDe("gain");
export const CODES_RETENUES_SALARIALES = codesDe("retenue_salariale");
export const CODES_RETENUES_PATRONALES = codesDe("retenue_patronale");
export const CODES_AUTRES_RETENUES = codesDe("autre_retenue");

/** Les 8 gains toujours présents sur le gabarit, même à zéro. */
export const GAINS_GABARIT: readonly CodeGain[] = [
  "salaire_base",
  "sursalaire",
  "indemnite_transport",
  "indemnite_logement",
  "indemnite_electricite",
  "indemnite_eau",
  "indemnite_domestique",
  "indemnite_representation",
];

/**
 * Valeurs saisies une fois pour tout le lot à l'écran d'import (décision « option B ») :
 * le P-roll SUNBETH n'a pas de colonne date/mode de paiement. Si le fichier en
 * contient une, la valeur de la colonne prime, ligne par ligne.
 */
export interface OptionsImport {
  /** « AAAA-MM-JJ » */
  datePaiement?: string | null;
  modePaiement?: string | null;
}

export interface LigneValide {
  ligneExcel: number;
  matricule: string;
  matriculeNormalise: string;
  nom: string;
  cnps: string | null;
  poste: string | null;
  categorie: string | null;
  echelon: string | null;
  /** « AAAA-MM-JJ » */
  dateEntree: string | null;
  cycleSource: string | null;
  nbJours: number | null;
  datePaiement: string;
  modePaiement: string;
  dateSortie: string | null;
  /** Montants tels que lus dans Excel, NON arrondis (0 si cellule vide ou colonne absente). */
  montants: Record<CodeMontant, number>;
  /**
   * Colonne sans en-tête située entre « AT patronale » et « Retenues salariales ».
   * Dans le P-roll SUNBETH elle vaut 0 mais entre dans le total des retenues
   * salariales (formule `SUM(...)+AW`). Signalée si non nulle.
   */
  autreRetenueNonLibellee: number;
  avertissements: string[];
  /** Ligne complète (toutes colonnes, libellé d'origine) conservée pour l'audit. */
  valeursBrutes: Record<string, string | number | boolean | null>;
}

export interface LigneRejetee {
  ligneExcel: number;
  matricule: string | null;
  nom: string | null;
  motifs: string[];
}

export interface ResultatFeuille {
  feuille: string;
  periode: Periode | null;
  ligneEntetes: number | null;
  /** Erreurs bloquantes : aucune ligne n'est retenue si ce tableau n'est pas vide. */
  erreursFichier: string[];
  avertissementsFichier: string[];
  /** Libellés présents dans le fichier mais inconnus du dictionnaire. */
  colonnesInconnues: string[];
  lignes: LigneValide[];
  rejets: LigneRejetee[];
}

export interface FeuilleDisponible {
  nom: string;
  periode: Periode | null;
}

export async function chargerClasseur(contenu: ArrayBuffer | Uint8Array): Promise<ExcelJS.Workbook> {
  const classeur = new ExcelJS.Workbook();
  const octets = contenu instanceof Uint8Array ? contenu : new Uint8Array(contenu);
  // exceljs attend un Buffer Node ; on évite toute copie si c'en est déjà un.
  // Cast : les types d'exceljs datent d'avant Buffer<ArrayBufferLike> (@types/node ≥ 22).
  await classeur.xlsx.load(Buffer.from(octets.buffer, octets.byteOffset, octets.byteLength) as unknown as ExcelJS.Buffer);
  return classeur;
}

/** Feuilles visibles, pour que la personne qui importe choisisse le mois. */
export function listerFeuilles(classeur: ExcelJS.Workbook): FeuilleDisponible[] {
  return classeur.worksheets
    .filter((f) => f.state === "visible")
    .map((f) => ({ nom: f.name, periode: periodeDepuisNomFeuille(f.name) }));
}

function lettreColonne(index: number): string {
  let s = "";
  for (let n = index; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}

function texteEntete(l: LectureCellule): string | null {
  if (l.etat !== "ok") return null;
  const t = String(l.valeur).trim();
  return t === "" ? null : t;
}

const LIGNES_ENTETE_MAX = 40;
const CORRESPONDANCES_MIN = 10;

/** La ligne d'en-têtes est celle qui reconnaît le plus de libellés du dictionnaire. */
function trouverLigneEntetes(feuille: ExcelJS.Worksheet): number | null {
  let meilleure: { ligne: number; score: number } | null = null;
  const fin = Math.min(feuille.rowCount, LIGNES_ENTETE_MAX);
  for (let r = 1; r <= fin; r++) {
    const ligne = feuille.getRow(r);
    let score = 0;
    for (let c = 1; c <= feuille.columnCount; c++) {
      const t = texteEntete(lireCellule(ligne.getCell(c)));
      if (t && INDEX_LIBELLES.has(normaliserLibelle(t))) score++;
    }
    if (score >= CORRESPONDANCES_MIN && (!meilleure || score > meilleure.score)) meilleure = { ligne: r, score };
  }
  return meilleure?.ligne ?? null;
}

const ecart = (a: number, b: number) => Math.abs(a - b);
const fcfa = (n: number) => Math.round(n).toLocaleString("fr-FR").replace(/ | /g, " ");

export function analyserFeuille(classeur: ExcelJS.Workbook, nomFeuille: string, options: OptionsImport = {}): ResultatFeuille {
  const resultat: ResultatFeuille = {
    feuille: nomFeuille,
    periode: periodeDepuisNomFeuille(nomFeuille),
    ligneEntetes: null,
    erreursFichier: [],
    avertissementsFichier: [],
    colonnesInconnues: [],
    lignes: [],
    rejets: [],
  };
  const feuille = classeur.getWorksheet(nomFeuille);
  if (!feuille) {
    resultat.erreursFichier.push(`Feuille « ${nomFeuille} » introuvable dans le classeur.`);
    return resultat;
  }
  if (!resultat.periode) {
    resultat.erreursFichier.push(
      `Impossible de déduire le mois et l'année du nom de feuille « ${nomFeuille} » (attendu par ex. « PAYROLL JUIN 2026 »).`,
    );
  }

  const ligneEntetes = trouverLigneEntetes(feuille);
  if (ligneEntetes === null) {
    resultat.erreursFichier.push("Ligne d'en-têtes introuvable : ce fichier ne ressemble pas à un P-roll.");
    return resultat;
  }
  resultat.ligneEntetes = ligneEntetes;

  // --- Correspondance colonnes ---
  const colonneDe = new Map<CodeColonne, number>();
  const libelleDe = new Map<number, string>();
  const sansEntete: number[] = [];
  const entetes = feuille.getRow(ligneEntetes);
  for (let c = 1; c <= feuille.columnCount; c++) {
    const t = texteEntete(lireCellule(entetes.getCell(c)));
    if (!t) {
      sansEntete.push(c);
      continue;
    }
    libelleDe.set(c, t);
    const norm = normaliserLibelle(t);
    const def = INDEX_LIBELLES.get(norm);
    if (def) {
      const deja = colonneDe.get(def.code);
      if (deja !== undefined) {
        resultat.erreursFichier.push(
          `Deux colonnes correspondent à « ${def.libelles[0]} » (${lettreColonne(deja)} et ${lettreColonne(c)}).`,
        );
      } else colonneDe.set(def.code, c);
    } else if (!COLONNES_IGNOREES.includes(norm)) {
      resultat.colonnesInconnues.push(`${lettreColonne(c)} « ${t.replace(/\s+/g, " ")} »`);
    }
  }

  for (const col of COLONNES) {
    if (colonneDe.has(col.code)) continue;
    if (col.obligatoire) resultat.erreursFichier.push(`Colonne obligatoire absente : « ${col.libelles[0]} ».`);
    else if ((GAINS_GABARIT as readonly string[]).includes(col.code)) {
      resultat.avertissementsFichier.push(`Colonne « ${col.libelles[0]} » absente : affichée à 0 sur les bulletins.`);
    }
  }
  if (!colonneDe.has("date_paiement") && !options.datePaiement) {
    resultat.erreursFichier.push("Date de paiement inconnue : pas de colonne dans le fichier et aucune date saisie à l'import.");
  }
  if (!colonneDe.has("mode_paiement") && !options.modePaiement?.trim()) {
    resultat.erreursFichier.push("Mode de paiement inconnu : pas de colonne dans le fichier et aucun mode saisi à l'import.");
  }
  if (resultat.colonnesInconnues.length) {
    resultat.avertissementsFichier.push(
      "Colonnes non reconnues, ignorées (si l'une d'elles est un gain ou une retenue, le contrôle de cohérence rejettera les lignes concernées) : " +
        resultat.colonnesInconnues.join(", "),
    );
  }

  // Colonne sans en-tête entre « AT patronale » et « Retenues salariales ».
  const colAt = colonneDe.get("at_patronale");
  const colTotalSal = colonneDe.get("total_retenues_salariales");
  const colonnesNonLibellees =
    colAt !== undefined && colTotalSal !== undefined
      ? sansEntete.filter((c) => c > Math.min(colAt, colTotalSal) && c < Math.max(colAt, colTotalSal))
      : [];

  if (resultat.erreursFichier.length) return resultat;

  // --- Lignes ---
  for (let r = ligneEntetes + 1; r <= feuille.rowCount; r++) {
    const ligne = feuille.getRow(r);
    const lire = (code: CodeColonne): LectureCellule => {
      const c = colonneDe.get(code);
      return c === undefined ? { etat: "vide" } : lireCellule(ligne.getCell(c));
    };

    const matriculeLu = versTexte(lire("matricule"));
    const nomLu = versTexte(lire("nom"));
    const brutLu = versNombre(lire("salaire_brut"));
    const matricule = matriculeLu.ok ? matriculeLu.valeur : null;
    const nom = nomLu.ok ? nomLu.valeur : null;
    // Ligne employé = un matricule, ou un nom accompagné d'un brut. Exclut la
    // ligne de totaux (sans matricule ni nom) et le bloc « MONTHLY INVOICE ».
    const estEmploye = !!matricule || (!!nom && brutLu.ok && brutLu.valeur !== null);
    if (!estEmploye) continue;

    const motifs: string[] = [];
    const avertissements: string[] = [];
    const libelleCol = (code: CodeColonne) => {
      const c = colonneDe.get(code);
      return c === undefined ? code : `${lettreColonne(c)} « ${(libelleDe.get(c) ?? code).replace(/\s+/g, " ")} »`;
    };

    if (!matricule) motifs.push("Matricule manquant.");
    if (!nom) motifs.push("Nom manquant.");

    const montants = {} as Record<CodeMontant, number>;
    for (const col of COLONNES) {
      if (col.type !== "nombre" || col.groupe === "info") continue;
      const lu = versNombre(lire(col.code));
      if (!lu.ok) motifs.push(`${libelleCol(col.code)} : ${lu.motif}.`);
      montants[col.code as CodeMontant] = lu.ok ? (lu.valeur ?? 0) : 0;
    }

    let autreRetenueNonLibellee = 0;
    for (const c of colonnesNonLibellees) {
      const lu = versNombre(lireCellule(ligne.getCell(c)));
      if (!lu.ok) motifs.push(`Colonne ${lettreColonne(c)} (sans en-tête) : ${lu.motif}.`);
      else autreRetenueNonLibellee += lu.valeur ?? 0;
    }
    if (Math.round(autreRetenueNonLibellee) !== 0) {
      avertissements.push(
        `Retenue de ${fcfa(autreRetenueNonLibellee)} FCFA dans une colonne sans en-tête (incluse dans le total des retenues salariales) : à vérifier.`,
      );
    }

    const texte = (code: CodeColonne) => {
      const lu = versTexte(lire(code));
      return lu.ok ? lu.valeur : null;
    };
    const date = (code: CodeColonne, bloquant: boolean) => {
      const lu = versDate(lire(code));
      if (lu.ok) return lu.valeur;
      (bloquant ? motifs : avertissements).push(`${libelleCol(code)} : ${lu.motif}.`);
      return null;
    };

    const dateEntree = date("date_entree", false);
    const dateSortie = date("date_sortie", true);
    const datePaiement = date("date_paiement", true) ?? options.datePaiement ?? null;
    const modePaiement = texte("mode_paiement") ?? options.modePaiement?.trim() ?? null;
    if (!datePaiement) motifs.push("Date de paiement manquante.");
    if (!modePaiement) motifs.push("Mode de paiement manquant.");
    if (dateSortie) avertissements.push(`Sortie en cours de mois le ${dateSortie} : vérifier le prorata avant de générer.`);

    const cnps = texte("cnps");
    const poste = texte("poste");
    const categorie = texte("categorie");
    if (!cnps) avertissements.push("Numéro CNPS de l'employé manquant.");
    if (!poste) avertissements.push("Poste manquant.");
    if (!categorie) avertissements.push("Catégorie manquante.");
    if (!dateEntree) avertissements.push("Date d'entrée manquante : ancienneté non affichable.");

    // --- Contrôles de cohérence (aucune substitution) ---
    if (motifs.length === 0) {
      const somme = (codes: readonly CodeMontant[]) => codes.reduce((s, c) => s + montants[c], 0);
      const brut = montants.salaire_brut;
      const sommeGains = somme(CODES_GAINS);
      const sommeSal = somme(CODES_RETENUES_SALARIALES) + autreRetenueNonLibellee;
      const sommePat = somme(CODES_RETENUES_PATRONALES);
      const autres = somme(CODES_AUTRES_RETENUES);
      const net = montants.net_a_payer;

      if (ecart(brut, sommeGains) > TOLERANCE_FCFA) {
        motifs.push(`Salaire brut déclaré ${fcfa(brut)} ≠ somme des gains ${fcfa(sommeGains)}.`);
      }
      if (ecart(montants.total_retenues_salariales, sommeSal) > TOLERANCE_FCFA) {
        motifs.push(
          `Total retenues salariales déclaré ${fcfa(montants.total_retenues_salariales)} ≠ somme des retenues ${fcfa(sommeSal)}.`,
        );
      }
      if (ecart(montants.total_retenues_patronales, sommePat) > TOLERANCE_FCFA) {
        motifs.push(
          `Total retenues patronales déclaré ${fcfa(montants.total_retenues_patronales)} ≠ somme des retenues ${fcfa(sommePat)}.`,
        );
      }
      // Hypothèse à confirmer dès qu'un P-roll contiendra ces colonnes : Acompte,
      // Saisies et Remboursement prêt sont HORS du total des retenues salariales.
      const netAttendu = brut - montants.total_retenues_salariales - autres;
      if (ecart(net, netAttendu) > TOLERANCE_FCFA) {
        motifs.push(`Net déclaré ${fcfa(net)} ≠ brut − retenues salariales − autres retenues = ${fcfa(netAttendu)}.`);
      }
      if (net < 0) motifs.push(`Net à payer négatif (${fcfa(net)}).`);
    }

    if (motifs.length) {
      resultat.rejets.push({ ligneExcel: r, matricule, nom, motifs });
      continue;
    }

    const valeursBrutes: LigneValide["valeursBrutes"] = {};
    for (let c = 1; c <= feuille.columnCount; c++) {
      const l = lireCellule(ligne.getCell(c));
      if (l.etat === "vide") continue;
      const cle = `${lettreColonne(c)} ${(libelleDe.get(c) ?? "").replace(/\s+/g, " ")}`.trim();
      valeursBrutes[cle] =
        l.etat === "erreur" ? `#ERREUR: ${l.motif}` : l.valeur instanceof Date ? l.valeur.toISOString().slice(0, 10) : l.valeur;
    }

    const nbJoursLu = versNombre(lire("nb_jours"));
    resultat.lignes.push({
      ligneExcel: r,
      matricule: matricule!,
      matriculeNormalise: normaliserMatricule(matricule!),
      nom: nom!,
      cnps,
      poste,
      categorie,
      echelon: texte("echelon"),
      dateEntree,
      cycleSource: texte("cycle_source"),
      nbJours: nbJoursLu.ok ? nbJoursLu.valeur : null,
      datePaiement: datePaiement!,
      modePaiement: modePaiement!,
      dateSortie,
      montants,
      autreRetenueNonLibellee,
      avertissements,
      valeursBrutes,
    });
  }

  // Un même matricule deux fois dans la feuille : impossible de savoir lequel fait foi.
  const vus = new Map<string, number>();
  for (const l of resultat.lignes) vus.set(l.matriculeNormalise, (vus.get(l.matriculeNormalise) ?? 0) + 1);
  const doublons = new Set([...vus].filter(([, n]) => n > 1).map(([m]) => m));
  if (doublons.size) {
    resultat.lignes = resultat.lignes.filter((l) => {
      if (!doublons.has(l.matriculeNormalise)) return true;
      resultat.rejets.push({
        ligneExcel: l.ligneExcel,
        matricule: l.matricule,
        nom: l.nom,
        motifs: ["Matricule présent plusieurs fois dans la feuille."],
      });
      return false;
    });
    resultat.rejets.sort((a, b) => a.ligneExcel - b.ligneExcel);
  }

  if (resultat.lignes.length === 0 && resultat.rejets.length === 0) {
    resultat.avertissementsFichier.push("Aucune ligne employé trouvée sous la ligne d'en-têtes.");
  }
  return resultat;
}
