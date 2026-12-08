import "server-only";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

/**
 * Client base de données — serveur uniquement (`server-only` fait échouer le
 * build si ce module est importé dans un composant client).
 *
 * DATABASE_URL : chaîne de connexion Supabase. Avec le pooler en mode
 * « transaction » (port 6543), les requêtes préparées ne sont pas supportées,
 * d'où `prepare: false`.
 *
 * La connexion est créée au premier appel de `obtenirDb()`, pas à l'import :
 * une page peut ainsi afficher « base non configurée » au lieu de planter.
 */

const creer = (url: string) =>
  drizzle(postgres(url, { prepare: false, max: 10 }), { schema, casing: "snake_case" });

export type Db = ReturnType<typeof creer>;

export function baseConfiguree(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

// En développement, le rechargement à chaud réévalue ce module : on réutilise
// la connexion pour ne pas épuiser le pool Supabase.
const globalPourDb = globalThis as unknown as { dbPaie?: Db };

export function obtenirDb(): Db {
  if (globalPourDb.dbPaie) return globalPourDb.dbPaie;
  const url = process.env.DATABASE_URL;
  if (!url) throw new BaseNonConfiguree();
  const db = creer(url);
  if (process.env.NODE_ENV !== "production") globalPourDb.dbPaie = db;
  return db;
}

export class BaseNonConfiguree extends Error {
  constructor() {
    super("DATABASE_URL manquant (voir .env.example).");
    this.name = "BaseNonConfiguree";
  }
}
