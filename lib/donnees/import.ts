import "server-only";
import { and, asc, count, eq, inArray } from "drizzle-orm";
import { obtenirDb } from "@/db";
import { bulletin, employe, entrepriseCliente, parametreItm } from "@/db/schema";
import { TAUX_AFFICHES_DEFAUT, type TauxAffiches } from "@/lib/bulletin/taux";

/**
 * Lectures nécessaires à l'écran d'import. Serveur uniquement ; chaque
 * fonction renvoie le strict nécessaire à l'affichage, jamais une ligne
 * complète de la base. L'appelant a déjà vérifié l'accès (exigerEquipePaie).
 */

export interface EntrepriseOption {
  id: string;
  nom: string;
  code: string;
}

export async function listerEntreprisesActives(): Promise<EntrepriseOption[]> {
  return obtenirDb()
    .select({ id: entrepriseCliente.id, nom: entrepriseCliente.nom, code: entrepriseCliente.code })
    .from(entrepriseCliente)
    .where(eq(entrepriseCliente.statut, "actif"))
    .orderBy(asc(entrepriseCliente.nom));
}

export async function trouverEntrepriseActive(
  id: string,
): Promise<(EntrepriseOption & { tauxAtAffiche: number | null }) | null> {
  const [e] = await obtenirDb()
    .select({
      id: entrepriseCliente.id,
      nom: entrepriseCliente.nom,
      code: entrepriseCliente.code,
      tauxAtAffiche: entrepriseCliente.tauxAtAffiche,
    })
    .from(entrepriseCliente)
    .where(and(eq(entrepriseCliente.id, id), eq(entrepriseCliente.statut, "actif")))
    .limit(1);
  return e ?? null;
}

/** Taux affichés d'ITM Cameroon ; valeurs du bulletin exemple tant que les paramètres ne sont pas saisis. */
export async function lireTauxAffiches(): Promise<TauxAffiches> {
  const [p] = await obtenirDb()
    .select({ taux: parametreItm.tauxAffiches })
    .from(parametreItm)
    .where(eq(parametreItm.id, 1))
    .limit(1);
  return { ...TAUX_AFFICHES_DEFAUT, ...p?.taux };
}

/** Parmi ces matricules normalisés, ceux qui existent déjà chez CE client (jamais tous clients confondus). */
export async function matriculesConnus(idEntreprise: string, normalises: string[]): Promise<Set<string>> {
  if (normalises.length === 0) return new Set();
  const lignes = await obtenirDb()
    .select({ m: employe.matriculeNormalise })
    .from(employe)
    .where(and(eq(employe.idEntrepriseCliente, idEntreprise), inArray(employe.matriculeNormalise, normalises)));
  return new Set(lignes.map((l) => l.m));
}

/** Situation familiale et enfants (absents du P-roll) depuis la fiche employé de CE client ; null si inconnue. */
export async function complementEmploye(
  idEntreprise: string,
  matriculeNormalise: string,
): Promise<{ sitFam: string | null; nbEnfants: number | null } | null> {
  const [e] = await obtenirDb()
    .select({ sitFam: employe.sitFam, nbEnfants: employe.nbEnfants })
    .from(employe)
    .where(and(eq(employe.idEntrepriseCliente, idEntreprise), eq(employe.matriculeNormalise, matriculeNormalise)))
    .limit(1);
  return e ?? null;
}

export async function compterBulletinsPeriode(idEntreprise: string, periode: string): Promise<number> {
  const [r] = await obtenirDb()
    .select({ n: count() })
    .from(bulletin)
    .where(and(eq(bulletin.idEntrepriseCliente, idEntreprise), eq(bulletin.periode, periode)));
  return r?.n ?? 0;
}
