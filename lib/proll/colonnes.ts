import { normaliserLibelle } from "./normaliser";

/**
 * Dictionnaire libellé → champ du P-roll.
 *
 * Établi à partir du P-roll client SUNBETH (ligne d'en-têtes en français).
 * Les colonnes sont retrouvées par libellé normalisé, jamais par position :
 * dans ce même classeur, la feuille de novembre insère une colonne
 * « Indemnité brute de congés acquis non jouis » qui décale toutes les
 * suivantes d'un cran.
 *
 * Pour accepter une variante d'écriture d'un autre client, ajouter un libellé
 * dans `libelles` : rien d'autre à modifier.
 */

export type Groupe =
  | "identite"
  | "gain"
  | "base"
  | "retenue_salariale"
  | "retenue_patronale"
  | "autre_retenue"
  | "total"
  | "paiement"
  | "info";

export type TypeValeur = "texte" | "nombre" | "date";

export interface DefColonne {
  code: string;
  groupe: Groupe;
  type: TypeValeur;
  libelles: readonly string[];
  /** Colonne indispensable : son absence bloque l'import du fichier entier. */
  obligatoire: boolean;
}

const def = <C extends string, G extends Groupe>(
  code: C,
  groupe: G,
  type: TypeValeur,
  obligatoire: boolean,
  ...libelles: string[]
) => ({ code, groupe, type, obligatoire, libelles }) as const;

export const COLONNES = [
  // --- Identité ---
  def("matricule", "identite", "texte", true, "Matricule interne", "Matricule"),
  def("cnps", "identite", "texte", true, "Matricule CNPS", "N° CNPS", "Numéro CNPS"),
  def("nom", "identite", "texte", true, "Nom et Prénom", "Nom et Prénoms", "Nom"),
  def("poste", "identite", "texte", true, "Poste", "Fonction"),
  def("categorie", "identite", "texte", true, "Catégorie socio-professionnelle", "Catégorie"),
  def("echelon", "identite", "texte", false, "Echélon", "Échelon"),
  def("date_entree", "identite", "date", true, "Date d'entrée", "Date d'embauche"),

  // --- Informations de cycle (informatives, jamais affichées comme période) ---
  def("nb_jours", "info", "nombre", false, "Nbre de jours", "Nombre de jours"),
  def("cycle_source", "info", "texte", false, "Période de paie"),
  def("jours_conges_acquis", "info", "nombre", false, "Nombre de jours de congés acquis"),

  // --- Gains (ordre = ordre d'affichage sur le bulletin) ---
  def("salaire_base", "gain", "nombre", true, "Salaire de base"),
  def("sursalaire", "gain", "nombre", false, "Sursalaire"),
  def("indemnite_transport", "gain", "nombre", false, "Indemnité de transport", "Imdemnité de transport"),
  def("indemnite_logement", "gain", "nombre", false, "Indemnité de logement"),
  def("indemnite_electricite", "gain", "nombre", false, "Indemnité d'électricité"),
  def("indemnite_eau", "gain", "nombre", false, "Indemnité d'eau"),
  def("indemnite_domestique", "gain", "nombre", false, "Indemnité domestique"),
  def("indemnite_representation", "gain", "nombre", false, "Indemnité de représentation"),
  def("indemnite_conges", "gain", "nombre", false, "Indemnité de congés"),
  def("prime_anciennete", "gain", "nombre", false, "Prime d'ancienneté"),
  def("treizieme_mois", "gain", "nombre", false, "13ième mois", "13ème mois", "13e mois"),
  def("prime_caisse", "gain", "nombre", false, "Prime de caisse ou de billetage"),
  def("prime_technicite", "gain", "nombre", false, "Prime de technicité"),
  def("prime_exceptionnelle", "gain", "nombre", false, "Prime exceptionnelle"),
  def("indemnite_nourriture", "gain", "nombre", false, "Indemnité de nourriture"),
  def("indemnite_vehicule", "gain", "nombre", false, "Indemnité Véhicule"),
  def("prime_outillage", "gain", "nombre", false, "Prime d'outillage"),
  def("indemnite_conges_non_jouis", "gain", "nombre", false, "Indemnité brute de congés acquis non jouis"),

  // --- Bases intermédiaires (servent uniquement à afficher la colonne BASE) ---
  def("salaire_brut_taxable", "base", "nombre", true, "Salaire Brut Taxable"),
  def("salaire_cotisable", "base", "nombre", true, "Salaire cotisable"),
  def("base_annuelle_abattement", "base", "nombre", true, "Base annuelle - abattement"),

  // --- Retenues salariales ---
  def("irpp", "retenue_salariale", "nombre", true, "IRPP Mensuel", "IRPP"),
  def("cac", "retenue_salariale", "nombre", true, "CAC"),
  def("rav", "retenue_salariale", "nombre", true, "RAV"),
  def("cfc_salariale", "retenue_salariale", "nombre", true, "CFC", "CFC salariale"),
  def("tdl", "retenue_salariale", "nombre", true, "TDL"),
  def("pv_salariale", "retenue_salariale", "nombre", true, "PV salariale"),

  // --- Retenues patronales (informatives, jamais soustraites du net) ---
  def("cfc_patronale", "retenue_patronale", "nombre", true, "CFC patronale"),
  def("fne", "retenue_patronale", "nombre", true, "FNE"),
  def("af_patronale", "retenue_patronale", "nombre", true, "AF patronale"),
  def("pv_patronale", "retenue_patronale", "nombre", true, "PV patronale"),
  def("at_patronale", "retenue_patronale", "nombre", true, "AT patronale"),

  // --- Autres retenues (absentes du fichier SUNBETH, prévues pour d'autres clients) ---
  def("acompte", "autre_retenue", "nombre", false, "Acompte"),
  def("saisies", "autre_retenue", "nombre", false, "Saisies/Salaire", "Saisies sur salaire", "Saisies"),
  def("remboursement_pret", "autre_retenue", "nombre", false, "Remboursement prêt", "Remboursement de prêt"),

  // --- Totaux déclarés par le P-roll (source de vérité, contrôlés mais jamais remplacés) ---
  def("salaire_brut", "total", "nombre", true, "Salaire Brut"),
  def("total_retenues_salariales", "total", "nombre", true, "Retenues Salariales"),
  def("total_retenues_patronales", "total", "nombre", true, "Retenues patronales"),
  def("net_a_payer", "total", "nombre", true, "Net à percevoir", "Net à payer"),

  // --- Paiement / sortie : colonnes facultatives ; à défaut, saisies à l'import ---
  def("date_paiement", "paiement", "date", false, "Date de paiement", "Paiement le"),
  def("mode_paiement", "paiement", "texte", false, "Mode de paiement"),
  def("date_sortie", "paiement", "date", false, "Date de sortie"),
] as const satisfies readonly DefColonne[];

export type CodeColonne = (typeof COLONNES)[number]["code"];

/**
 * Colonnes connues du P-roll mais volontairement ignorées : calculs
 * intermédiaires et éléments de facturation client qui n'ont pas leur place
 * sur un bulletin. Les reconnaître évite de les signaler comme « inconnues ».
 */
export const COLONNES_IGNOREES = [
  "N.",
  "Taux journalier",
  "SBT intermédiaire",
  "30 % du SBT",
  "CNPS", // = PV salariale recopiée, sert au calcul IRPP dans l'Excel
  "Solde à retenir",
  "Base annuelle",
  "Frais admin",
  "Masse Salariale",
  "Coût Total 1",
].map(normaliserLibelle);

/** Index libellé normalisé → définition. Construit une seule fois. */
export const INDEX_LIBELLES: ReadonlyMap<string, DefColonne & { code: CodeColonne }> = (() => {
  const index = new Map<string, DefColonne & { code: CodeColonne }>();
  for (const col of COLONNES) {
    for (const libelle of col.libelles) {
      const cle = normaliserLibelle(libelle);
      const existant = index.get(cle);
      if (existant && existant.code !== col.code) {
        throw new Error(`Dictionnaire P-roll : « ${libelle} » attribué à ${existant.code} et ${col.code}`);
      }
      index.set(cle, col);
    }
  }
  return index;
})();
