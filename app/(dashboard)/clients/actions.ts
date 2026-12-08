"use server";

import { redirect } from "next/navigation";
import { exigerEquipePaie } from "@/lib/auth/session";
import { validerSaisieClient, type ErreursClient } from "@/lib/clients/validation";
import { CodeDejaUtilise, creerClient, modifierClient } from "@/lib/donnees/clients";
import { estUuid, messageErreurServeur } from "@/lib/erreurs";

const CHAMPS = ["nom", "code", "statut", "contactRhNom", "contactRhEmail", "tauxAtAffiche"] as const;

export interface EtatFormulaireClient {
  erreurs?: ErreursClient;
  erreur?: string;
  /** Valeurs envoyées, renvoyées pour réafficher le formulaire tel que saisi. */
  valeurs?: Partial<Record<(typeof CHAMPS)[number], string>>;
}

/**
 * Création (id = null) ou modification d'une entreprise cliente.
 * L'identifiant vient du navigateur (`bind`) : il est vérifié comme le reste.
 */
export async function enregistrerClient(
  id: string | null,
  _precedent: EtatFormulaireClient,
  formData: FormData,
): Promise<EtatFormulaireClient> {
  const valeurs: EtatFormulaireClient["valeurs"] = {};
  for (const c of CHAMPS) {
    const v = formData.get(c);
    valeurs[c] = typeof v === "string" ? v.slice(0, 500) : "";
  }

  let code: string;
  try {
    await exigerEquipePaie();
    if (id !== null && !estUuid(id)) return { erreur: "Client introuvable.", valeurs };

    const v = validerSaisieClient(valeurs);
    if (!v.ok) return { erreurs: v.erreurs, valeurs };

    if (id === null) await creerClient(v.valeur);
    else if (!(await modifierClient(id, v.valeur))) return { erreur: "Client introuvable.", valeurs };
    code = v.valeur.code;
  } catch (e) {
    if (e instanceof CodeDejaUtilise) {
      return { erreurs: { code: "Ce code est déjà utilisé par un autre client." }, valeurs };
    }
    return { erreur: messageErreurServeur(e, "clients, enregistrement"), valeurs };
  }
  // Hors du try : redirect() fonctionne en levant une exception.
  redirect(`/clients?enregistre=${encodeURIComponent(code)}`);
}
