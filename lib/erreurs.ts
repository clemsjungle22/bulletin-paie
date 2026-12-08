import "server-only";
import { BaseNonConfiguree } from "@/db";
import { AccesRefuse } from "@/lib/auth/session";

/**
 * Message affichable pour une erreur levée dans une Server Action.
 * Les erreurs connues gardent leur message ; les autres sont journalisées côté
 * serveur (nom + message, jamais les données saisies) et remplacées par un
 * message générique : rien d'interne ne part vers le navigateur.
 */
export function messageErreurServeur(e: unknown, contexte: string): string {
  if (e instanceof AccesRefuse) return e.message;
  if (e instanceof BaseNonConfiguree) return "Base de données non configurée : renseigner DATABASE_URL dans .env.local.";
  console.error(`[${contexte}]`, e instanceof Error ? `${e.name}: ${e.message}` : "erreur inconnue");
  return "Erreur inattendue. Réessayer ; si le problème persiste, prévenir l'administrateur.";
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Identifiant reçu du navigateur ou de l'URL : à vérifier avant toute requête. */
export const estUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);
