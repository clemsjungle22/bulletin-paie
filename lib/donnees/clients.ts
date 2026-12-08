import "server-only";
import { asc, count, eq } from "drizzle-orm";
import { obtenirDb } from "@/db";
import { employe, entrepriseCliente } from "@/db/schema";
import type { SaisieClient } from "@/lib/clients/validation";

/**
 * Lectures et écritures des entreprises clientes. Serveur uniquement ;
 * l'appelant a déjà vérifié l'accès (exigerEquipePaie).
 */

export interface ClientListe {
  id: string;
  nom: string;
  code: string;
  statut: "actif" | "inactif";
  contactRhNom: string | null;
  contactRhEmail: string | null;
  tauxAtAffiche: number | null;
  nbEmployes: number;
}

export type ClientFiche = Omit<ClientListe, "nbEmployes">;

const colonnes = {
  id: entrepriseCliente.id,
  nom: entrepriseCliente.nom,
  code: entrepriseCliente.code,
  statut: entrepriseCliente.statut,
  contactRhNom: entrepriseCliente.contactRhNom,
  contactRhEmail: entrepriseCliente.contactRhEmail,
  tauxAtAffiche: entrepriseCliente.tauxAtAffiche,
};

/** Actifs d'abord, puis par nom. */
export async function listerClients(): Promise<ClientListe[]> {
  return obtenirDb()
    .select({ ...colonnes, nbEmployes: count(employe.id) })
    .from(entrepriseCliente)
    .leftJoin(employe, eq(employe.idEntrepriseCliente, entrepriseCliente.id))
    .groupBy(entrepriseCliente.id)
    .orderBy(asc(entrepriseCliente.statut), asc(entrepriseCliente.nom));
}

export async function lireClient(id: string): Promise<ClientFiche | null> {
  const [c] = await obtenirDb().select(colonnes).from(entrepriseCliente).where(eq(entrepriseCliente.id, id)).limit(1);
  return c ?? null;
}

/** Le code court est unique (sans tenir compte de la casse) : contrainte de la base. */
export class CodeDejaUtilise extends Error {
  constructor() {
    super("Code déjà utilisé.");
    this.name = "CodeDejaUtilise";
  }
}

function violationCodeUnique(e: unknown): boolean {
  // drizzle enveloppe l'erreur Postgres dans `cause`.
  for (let x: unknown = e; x && typeof x === "object"; x = (x as { cause?: unknown }).cause) {
    const pg = x as { code?: string; constraint_name?: string };
    if (pg.code === "23505" && pg.constraint_name === "entreprise_cliente_code_unique") return true;
  }
  return false;
}

export async function creerClient(s: SaisieClient): Promise<string> {
  try {
    const [c] = await obtenirDb().insert(entrepriseCliente).values(s).returning({ id: entrepriseCliente.id });
    return c.id;
  } catch (e) {
    if (violationCodeUnique(e)) throw new CodeDejaUtilise();
    throw e;
  }
}

/** false si le client n'existe pas. */
export async function modifierClient(id: string, s: SaisieClient): Promise<boolean> {
  try {
    const r = await obtenirDb()
      .update(entrepriseCliente)
      .set(s)
      .where(eq(entrepriseCliente.id, id))
      .returning({ id: entrepriseCliente.id });
    return r.length > 0;
  } catch (e) {
    if (violationCodeUnique(e)) throw new CodeDejaUtilise();
    throw e;
  }
}
