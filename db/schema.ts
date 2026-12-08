import { sql } from "drizzle-orm";
import {
  bigint,
  check,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { authUsers } from "drizzle-orm/supabase";
import { TAUX_AFFICHES_DEFAUT, type TauxAffiches } from "../lib/bulletin/taux";

/**
 * Schéma Supabase (PostgreSQL).
 *
 * Accès : uniquement côté serveur, par connexion Postgres directe (Drizzle).
 * Toutes les tables ont la RLS activée SANS aucune policy : l'API REST de
 * Supabase (clé anon / authenticated) n'y a donc aucun accès. Ce sont des
 * données salariales : rien ne doit être lisible depuis le navigateur.
 *
 * Montants : entiers FCFA (bigint). Les valeurs brutes non arrondies de
 * l'Excel restent disponibles dans `bulletin.valeurs_brutes` pour l'audit.
 */

const horodatages = {
  creeLe: timestamp("cree_le", { withTimezone: true }).notNull().defaultNow(),
  majLe: timestamp("maj_le", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};
const fcfa = (nom: string) => bigint(nom, { mode: "number" });

export const statutActif = pgEnum("statut_actif", ["actif", "inactif"]);
export const statutEmploye = pgEnum("statut_employe", ["actif", "inactif", "a_valider"]);
export const statutImport = pgEnum("statut_import", ["apercu", "valide", "genere", "annule"]);
export const sectionLigne = pgEnum("section_ligne", ["gain", "retenue_salariale", "retenue_patronale", "autre_retenue"]);
export const canalEnvoi = pgEnum("canal_envoi", ["email", "whatsapp"]);
export const statutEnvoi = pgEnum("statut_envoi", ["en_attente", "envoye", "livre", "lu", "echec", "rejete"]);

/**
 * Identité d'ITM Cameroon : en-tête de TOUS les bulletins, quel que soit le
 * client. Une seule ligne (id = 1), modifiable depuis l'écran Paramètres.
 */
export const parametreItm = pgTable(
  "parametre_itm",
  {
    id: smallint("id").primaryKey().default(1),
    raisonSociale: text("raison_sociale").notNull(),
    ville: text("ville").notNull(),
    nui: text("nui").notNull(),
    cnpsEmployeur: text("cnps_employeur").notNull(),
    /** Chemin du logo dans le bucket Supabase Storage. */
    logoChemin: text("logo_chemin"),
    tauxAffiches: jsonb("taux_affiches").$type<TauxAffiches>().notNull().default(TAUX_AFFICHES_DEFAUT),
    ...horodatages,
  },
  (t) => [check("parametre_itm_ligne_unique", sql`${t.id} = 1`)],
).enableRLS();

/**
 * Client pour lequel ITM traite la paie. Simple étiquette interne
 * (organisation, filtrage) : n'apparaît JAMAIS sur le PDF.
 */
export const entrepriseCliente = pgTable(
  "entreprise_cliente",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    nom: text("nom").notNull(),
    /** Code court, ex. « SUNBETH » ; figure dans le nom des fichiers PDF. */
    code: text("code").notNull(),
    statut: statutActif("statut").notNull().default("actif"),
    contactRhNom: text("contact_rh_nom"),
    contactRhEmail: text("contact_rh_email"),
    /**
     * Taux Accident de travail AFFICHÉ (en %, ex. 1.75) selon la classe de
     * risque du client. Légende uniquement : le montant AT vient du P-roll.
     */
    tauxAtAffiche: numeric("taux_at_affiche", { precision: 5, scale: 2, mode: "number" }),
    ...horodatages,
  },
  (t) => [
    uniqueIndex("entreprise_cliente_code_unique").on(sql`upper(${t.code})`),
    check("entreprise_cliente_code_format", sql`${t.code} ~ '^[A-Za-z0-9_-]{2,20}$'`),
  ],
).enableRLS();

export const employe = pgTable(
  "employe",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    idEntrepriseCliente: uuid("id_entreprise_cliente")
      .notNull()
      .references(() => entrepriseCliente.id, { onDelete: "restrict" }),
    /** Tel que dans le P-roll. */
    matricule: text("matricule").notNull(),
    /** Clé de rapprochement (majuscules, sans espaces) — cf. normaliserMatricule. */
    matriculeNormalise: text("matricule_normalise").notNull(),
    nom: text("nom").notNull(),
    poste: text("poste"),
    categorie: text("categorie"),
    echelon: text("echelon"),
    dateEmbauche: date("date_embauche"),
    cnpsNumero: text("cnps_numero"),
    /** Absents du P-roll : saisis une fois dans la fiche employé. */
    sitFam: text("sit_fam"),
    nbEnfants: smallint("nb_enfants"),
    email: text("email"),
    whatsapp: text("whatsapp"),
    /** a_valider = fiche créée automatiquement à l'import : aucun envoi tant qu'elle n'est pas validée. */
    statut: statutEmploye("statut").notNull().default("a_valider"),
    ...horodatages,
  },
  (t) => [
    uniqueIndex("employe_client_matricule_unique").on(t.idEntrepriseCliente, t.matriculeNormalise),
    check("employe_nb_enfants_positif", sql`${t.nbEnfants} is null or ${t.nbEnfants} >= 0`),
  ],
).enableRLS();

export const importProll = pgTable(
  "import",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Choisi explicitement par la personne qui importe, jamais déduit du fichier. */
    idEntrepriseCliente: uuid("id_entreprise_cliente")
      .notNull()
      .references(() => entrepriseCliente.id, { onDelete: "restrict" }),
    fichierNom: text("fichier_nom").notNull(),
    fichierSha256: text("fichier_sha256").notNull(),
    /** Copie de l'original dans Supabase Storage (jamais modifiée). */
    fichierChemin: text("fichier_chemin").notNull(),
    feuille: text("feuille").notNull(),
    /** « AAAA-MM », déduit du nom de la feuille. */
    periode: text("periode").notNull(),
    /** Valeurs saisies pour tout le lot, utilisées quand le P-roll n'a pas la colonne. */
    datePaiementSaisie: date("date_paiement_saisie"),
    modePaiementSaisi: text("mode_paiement_saisi"),
    importePar: uuid("importe_par")
      .notNull()
      .references(() => authUsers.id, { onDelete: "restrict" }),
    nbLignes: integer("nb_lignes").notNull(),
    nbValides: integer("nb_valides").notNull(),
    nbRejetees: integer("nb_rejetees").notNull(),
    avertissements: jsonb("avertissements").$type<string[]>().notNull().default([]),
    statut: statutImport("statut").notNull().default("apercu"),
    ...horodatages,
  },
  (t) => [
    index("import_client_periode_idx").on(t.idEntrepriseCliente, t.periode),
    check("import_periode_format", sql`${t.periode} ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'`),
  ],
).enableRLS();

export const importRejet = pgTable(
  "import_rejet",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    idImport: uuid("id_import")
      .notNull()
      .references(() => importProll.id, { onDelete: "cascade" }),
    ligneExcel: integer("ligne_excel").notNull(),
    matricule: text("matricule"),
    nom: text("nom"),
    motifs: jsonb("motifs").$type<string[]>().notNull(),
  },
  (t) => [index("import_rejet_import_idx").on(t.idImport)],
).enableRLS();

export const bulletin = pgTable(
  "bulletin",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    idImport: uuid("id_import")
      .notNull()
      .references(() => importProll.id, { onDelete: "restrict" }),
    idEmploye: uuid("id_employe")
      .notNull()
      .references(() => employe.id, { onDelete: "restrict" }),
    /** Copie directe : le bulletin reste au client de l'époque si l'employé change de client. */
    idEntrepriseCliente: uuid("id_entreprise_cliente")
      .notNull()
      .references(() => entrepriseCliente.id, { onDelete: "restrict" }),
    periode: text("periode").notNull(),
    periodeDebut: date("periode_debut").notNull(),
    periodeFin: date("periode_fin").notNull(),
    /** Cycle interne du P-roll (« 26th may - 25th june »), informatif. */
    cycleSource: text("cycle_source"),
    datePaiement: date("date_paiement").notNull(),
    modePaiement: text("mode_paiement").notNull(),
    /** Sortie en cours de mois : signalée à l'aperçu, ne désactive jamais la fiche employé. */
    dateSortie: date("date_sortie"),
    /**
     * Bloc employé figé au moment de la paie (nom, poste, catégorie, sit. fam…),
     * pour qu'un bulletin régénéré plus tard reste identique à l'original.
     */
    employeFige: jsonb("employe_fige").$type<Record<string, string | number | null>>().notNull(),
    totalBrut: fcfa("total_brut").notNull(),
    totalRetenuesSalariales: fcfa("total_retenues_salariales").notNull(),
    totalRetenuesPatronales: fcfa("total_retenues_patronales").notNull(),
    totalAutresRetenues: fcfa("total_autres_retenues").notNull(),
    netAPayer: fcfa("net_a_payer").notNull(),
    /** Ligne Excel complète, non arrondie, pour l'audit. */
    valeursBrutes: jsonb("valeurs_brutes").$type<Record<string, string | number | boolean | null>>().notNull(),
    ligneExcel: integer("ligne_excel").notNull(),
    pdfChemin: text("pdf_chemin"),
    pdfGenereLe: timestamp("pdf_genere_le", { withTimezone: true }),
    ...horodatages,
  },
  (t) => [
    uniqueIndex("bulletin_client_employe_periode_unique").on(t.idEntrepriseCliente, t.idEmploye, t.periode),
    index("bulletin_client_periode_idx").on(t.idEntrepriseCliente, t.periode),
    check("bulletin_net_positif", sql`${t.netAPayer} >= 0`),
  ],
).enableRLS();

export const bulletinLigne = pgTable(
  "bulletin_ligne",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    idBulletin: uuid("id_bulletin")
      .notNull()
      .references(() => bulletin.id, { onDelete: "cascade" }),
    section: sectionLigne("section").notNull(),
    ordre: smallint("ordre").notNull(),
    code: text("code").notNull(),
    libelle: text("libelle").notNull(),
    base: fcfa("base"),
    /** Légende affichée (« 4,2% », « - », ou vide) ; jamais utilisée en calcul. */
    taux: text("taux").notNull().default(""),
    montant: fcfa("montant"),
  },
  (t) => [uniqueIndex("bulletin_ligne_ordre_unique").on(t.idBulletin, t.section, t.ordre)],
).enableRLS();

/** Une ligne par tentative d'envoi : l'historique complet reste consultable. */
export const envoi = pgTable(
  "envoi",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    idBulletin: uuid("id_bulletin")
      .notNull()
      .references(() => bulletin.id, { onDelete: "restrict" }),
    canal: canalEnvoi("canal").notNull(),
    statut: statutEnvoi("statut").notNull().default("en_attente"),
    tentative: smallint("tentative").notNull().default(1),
    fournisseurMessageId: text("fournisseur_message_id"),
    erreur: text("erreur"),
    declenchePar: uuid("declenche_par").references(() => authUsers.id, { onDelete: "set null" }),
    ...horodatages,
  },
  (t) => [
    index("envoi_bulletin_idx").on(t.idBulletin, t.canal),
    // Statuts propres à chaque canal (cf. skill, section 3).
    check(
      "envoi_statut_par_canal",
      sql`(${t.canal} = 'email' and ${t.statut} in ('en_attente','envoye','echec','rejete'))
       or (${t.canal} = 'whatsapp' and ${t.statut} in ('en_attente','envoye','livre','lu','echec'))`,
    ),
  ],
).enableRLS();
