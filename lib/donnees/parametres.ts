import "server-only";
import { eq } from "drizzle-orm";
import { obtenirDb } from "@/db";
import { parametreItm } from "@/db/schema";
import { TAUX_AFFICHES_DEFAUT } from "@/lib/bulletin/taux";
import type { SaisieParametres } from "@/lib/parametres/validation";

/**
 * Paramètres d'ITM Cameroon : une seule ligne (id = 1), créée au premier
 * enregistrement. Serveur uniquement ; l'appelant a vérifié l'accès.
 */

export interface Parametres extends SaisieParametres {
  logoChemin: string | null;
  majLe: Date;
}

/** null tant que les paramètres n'ont jamais été enregistrés. */
export async function lireParametres(): Promise<Parametres | null> {
  const [p] = await obtenirDb()
    .select({
      raisonSociale: parametreItm.raisonSociale,
      ville: parametreItm.ville,
      nui: parametreItm.nui,
      cnpsEmployeur: parametreItm.cnpsEmployeur,
      taux: parametreItm.tauxAffiches,
      logoChemin: parametreItm.logoChemin,
      majLe: parametreItm.majLe,
    })
    .from(parametreItm)
    .where(eq(parametreItm.id, 1))
    .limit(1);
  // Une clé de taux ajoutée plus tard au code prend sa valeur par défaut.
  return p ? { ...p, taux: { ...TAUX_AFFICHES_DEFAUT, ...p.taux } } : null;
}

export async function enregistrerParametres(s: SaisieParametres): Promise<void> {
  const valeurs = {
    raisonSociale: s.raisonSociale,
    ville: s.ville,
    nui: s.nui,
    cnpsEmployeur: s.cnpsEmployeur,
    tauxAffiches: s.taux,
  };
  await obtenirDb()
    .insert(parametreItm)
    .values({ id: 1, ...valeurs })
    .onConflictDoUpdate({ target: parametreItm.id, set: { ...valeurs, majLe: new Date() } });
}
