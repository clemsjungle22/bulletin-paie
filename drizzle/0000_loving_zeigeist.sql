CREATE TYPE "public"."canal_envoi" AS ENUM('email', 'whatsapp');--> statement-breakpoint
CREATE TYPE "public"."section_ligne" AS ENUM('gain', 'retenue_salariale', 'retenue_patronale', 'autre_retenue');--> statement-breakpoint
CREATE TYPE "public"."statut_actif" AS ENUM('actif', 'inactif');--> statement-breakpoint
CREATE TYPE "public"."statut_employe" AS ENUM('actif', 'inactif', 'a_valider');--> statement-breakpoint
CREATE TYPE "public"."statut_envoi" AS ENUM('en_attente', 'envoye', 'livre', 'lu', 'echec', 'rejete');--> statement-breakpoint
CREATE TYPE "public"."statut_import" AS ENUM('apercu', 'valide', 'genere', 'annule');--> statement-breakpoint
CREATE TABLE "bulletin" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"id_import" uuid NOT NULL,
	"id_employe" uuid NOT NULL,
	"id_entreprise_cliente" uuid NOT NULL,
	"periode" text NOT NULL,
	"periode_debut" date NOT NULL,
	"periode_fin" date NOT NULL,
	"cycle_source" text,
	"date_paiement" date NOT NULL,
	"mode_paiement" text NOT NULL,
	"date_sortie" date,
	"employe_fige" jsonb NOT NULL,
	"total_brut" bigint NOT NULL,
	"total_retenues_salariales" bigint NOT NULL,
	"total_retenues_patronales" bigint NOT NULL,
	"total_autres_retenues" bigint NOT NULL,
	"net_a_payer" bigint NOT NULL,
	"valeurs_brutes" jsonb NOT NULL,
	"ligne_excel" integer NOT NULL,
	"pdf_chemin" text,
	"pdf_genere_le" timestamp with time zone,
	"cree_le" timestamp with time zone DEFAULT now() NOT NULL,
	"maj_le" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "bulletin_net_positif" CHECK ("bulletin"."net_a_payer" >= 0)
);
--> statement-breakpoint
ALTER TABLE "bulletin" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "bulletin_ligne" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"id_bulletin" uuid NOT NULL,
	"section" "section_ligne" NOT NULL,
	"ordre" smallint NOT NULL,
	"code" text NOT NULL,
	"libelle" text NOT NULL,
	"base" bigint,
	"taux" text DEFAULT '' NOT NULL,
	"montant" bigint
);
--> statement-breakpoint
ALTER TABLE "bulletin_ligne" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "employe" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"id_entreprise_cliente" uuid NOT NULL,
	"matricule" text NOT NULL,
	"matricule_normalise" text NOT NULL,
	"nom" text NOT NULL,
	"poste" text,
	"categorie" text,
	"echelon" text,
	"date_embauche" date,
	"cnps_numero" text,
	"sit_fam" text,
	"nb_enfants" smallint,
	"email" text,
	"whatsapp" text,
	"statut" "statut_employe" DEFAULT 'a_valider' NOT NULL,
	"cree_le" timestamp with time zone DEFAULT now() NOT NULL,
	"maj_le" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "employe_nb_enfants_positif" CHECK ("employe"."nb_enfants" is null or "employe"."nb_enfants" >= 0)
);
--> statement-breakpoint
ALTER TABLE "employe" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "entreprise_cliente" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nom" text NOT NULL,
	"code" text NOT NULL,
	"statut" "statut_actif" DEFAULT 'actif' NOT NULL,
	"contact_rh_nom" text,
	"contact_rh_email" text,
	"taux_at_affiche" numeric(5, 2),
	"cree_le" timestamp with time zone DEFAULT now() NOT NULL,
	"maj_le" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "entreprise_cliente_code_format" CHECK ("entreprise_cliente"."code" ~ '^[A-Za-z0-9_-]{2,20}$')
);
--> statement-breakpoint
ALTER TABLE "entreprise_cliente" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "envoi" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"id_bulletin" uuid NOT NULL,
	"canal" "canal_envoi" NOT NULL,
	"statut" "statut_envoi" DEFAULT 'en_attente' NOT NULL,
	"tentative" smallint DEFAULT 1 NOT NULL,
	"fournisseur_message_id" text,
	"erreur" text,
	"declenche_par" uuid,
	"cree_le" timestamp with time zone DEFAULT now() NOT NULL,
	"maj_le" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "envoi_statut_par_canal" CHECK (("envoi"."canal" = 'email' and "envoi"."statut" in ('en_attente','envoye','echec','rejete'))
       or ("envoi"."canal" = 'whatsapp' and "envoi"."statut" in ('en_attente','envoye','livre','lu','echec')))
);
--> statement-breakpoint
ALTER TABLE "envoi" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "import" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"id_entreprise_cliente" uuid NOT NULL,
	"fichier_nom" text NOT NULL,
	"fichier_sha256" text NOT NULL,
	"fichier_chemin" text NOT NULL,
	"feuille" text NOT NULL,
	"periode" text NOT NULL,
	"date_paiement_saisie" date,
	"mode_paiement_saisi" text,
	"importe_par" uuid NOT NULL,
	"nb_lignes" integer NOT NULL,
	"nb_valides" integer NOT NULL,
	"nb_rejetees" integer NOT NULL,
	"avertissements" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"statut" "statut_import" DEFAULT 'apercu' NOT NULL,
	"cree_le" timestamp with time zone DEFAULT now() NOT NULL,
	"maj_le" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "import_periode_format" CHECK ("import"."periode" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$')
);
--> statement-breakpoint
ALTER TABLE "import" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "import_rejet" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"id_import" uuid NOT NULL,
	"ligne_excel" integer NOT NULL,
	"matricule" text,
	"nom" text,
	"motifs" jsonb NOT NULL
);
--> statement-breakpoint
ALTER TABLE "import_rejet" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "parametre_itm" (
	"id" smallint PRIMARY KEY DEFAULT 1 NOT NULL,
	"raison_sociale" text NOT NULL,
	"ville" text NOT NULL,
	"nui" text NOT NULL,
	"cnps_employeur" text NOT NULL,
	"logo_chemin" text,
	"taux_affiches" jsonb DEFAULT '{"irpp":"-","cac":"10%","tdl":"","cfc_salariale":"1%","rav":"","pv_salariale":"4,2%","cfc_patronale":"1,50%","fne":"1%","af_patronale":"7%","pv_patronale":"4,2%"}'::jsonb NOT NULL,
	"cree_le" timestamp with time zone DEFAULT now() NOT NULL,
	"maj_le" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "parametre_itm_ligne_unique" CHECK ("parametre_itm"."id" = 1)
);
--> statement-breakpoint
ALTER TABLE "parametre_itm" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "bulletin" ADD CONSTRAINT "bulletin_id_import_import_id_fk" FOREIGN KEY ("id_import") REFERENCES "public"."import"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bulletin" ADD CONSTRAINT "bulletin_id_employe_employe_id_fk" FOREIGN KEY ("id_employe") REFERENCES "public"."employe"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bulletin" ADD CONSTRAINT "bulletin_id_entreprise_cliente_entreprise_cliente_id_fk" FOREIGN KEY ("id_entreprise_cliente") REFERENCES "public"."entreprise_cliente"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bulletin_ligne" ADD CONSTRAINT "bulletin_ligne_id_bulletin_bulletin_id_fk" FOREIGN KEY ("id_bulletin") REFERENCES "public"."bulletin"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employe" ADD CONSTRAINT "employe_id_entreprise_cliente_entreprise_cliente_id_fk" FOREIGN KEY ("id_entreprise_cliente") REFERENCES "public"."entreprise_cliente"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "envoi" ADD CONSTRAINT "envoi_id_bulletin_bulletin_id_fk" FOREIGN KEY ("id_bulletin") REFERENCES "public"."bulletin"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "envoi" ADD CONSTRAINT "envoi_declenche_par_users_id_fk" FOREIGN KEY ("declenche_par") REFERENCES "auth"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import" ADD CONSTRAINT "import_id_entreprise_cliente_entreprise_cliente_id_fk" FOREIGN KEY ("id_entreprise_cliente") REFERENCES "public"."entreprise_cliente"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import" ADD CONSTRAINT "import_importe_par_users_id_fk" FOREIGN KEY ("importe_par") REFERENCES "auth"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_rejet" ADD CONSTRAINT "import_rejet_id_import_import_id_fk" FOREIGN KEY ("id_import") REFERENCES "public"."import"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "bulletin_client_employe_periode_unique" ON "bulletin" USING btree ("id_entreprise_cliente","id_employe","periode");--> statement-breakpoint
CREATE INDEX "bulletin_client_periode_idx" ON "bulletin" USING btree ("id_entreprise_cliente","periode");--> statement-breakpoint
CREATE UNIQUE INDEX "bulletin_ligne_ordre_unique" ON "bulletin_ligne" USING btree ("id_bulletin","section","ordre");--> statement-breakpoint
CREATE UNIQUE INDEX "employe_client_matricule_unique" ON "employe" USING btree ("id_entreprise_cliente","matricule_normalise");--> statement-breakpoint
CREATE UNIQUE INDEX "entreprise_cliente_code_unique" ON "entreprise_cliente" USING btree (upper("code"));--> statement-breakpoint
CREATE INDEX "envoi_bulletin_idx" ON "envoi" USING btree ("id_bulletin","canal");--> statement-breakpoint
CREATE INDEX "import_client_periode_idx" ON "import" USING btree ("id_entreprise_cliente","periode");--> statement-breakpoint
CREATE INDEX "import_rejet_import_idx" ON "import_rejet" USING btree ("id_import");