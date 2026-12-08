import "server-only";

/**
 * Contrôle d'accès de l'équipe paie — VERROU PROVISOIRE.
 *
 * Supabase Auth n'est pas encore branché. En attendant :
 *  - en développement local, tout appel passe (utilisateur anonyme) ;
 *  - en production, TOUT est refusé. Impossible de déployer par mégarde un
 *    outil qui exposerait des données salariales sans connexion.
 *
 * Chaque Server Action et chaque page qui lit des données de paie appelle
 * cette fonction en premier. Le jour où l'authentification est branchée, seul
 * ce fichier change : lire la session, vérifier le rôle paie, sinon refuser.
 */

export interface UtilisateurPaie {
  /** Identifiant Supabase Auth ; null tant que le verrou est provisoire. */
  id: string | null;
  provisoire: boolean;
}

export class AccesRefuse extends Error {
  constructor(message = "Accès refusé.") {
    super(message);
    this.name = "AccesRefuse";
  }
}

export async function exigerEquipePaie(): Promise<UtilisateurPaie> {
  if (process.env.NODE_ENV === "production") {
    throw new AccesRefuse("Accès refusé : l'authentification n'est pas encore en place.");
  }
  return { id: null, provisoire: true };
}
