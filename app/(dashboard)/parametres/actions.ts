"use server";

import { exigerEquipePaie } from "@/lib/auth/session";
import { enregistrerParametres } from "@/lib/donnees/parametres";
import { messageErreurServeur } from "@/lib/erreurs";
import { LIGNES_TAUX, validerParametres, type ErreursParametres } from "@/lib/parametres/validation";

const CHAMPS = ["raisonSociale", "ville", "nui", "cnpsEmployeur", ...LIGNES_TAUX.map(({ cle }) => `taux.${cle}`)];

export interface EtatParametres {
  erreurs?: ErreursParametres;
  erreur?: string;
  /** Horodatage du dernier enregistrement réussi (change à chaque succès). */
  enregistreLe?: number;
  /** Saisie renvoyée (normalisée si l'enregistrement a réussi) pour réafficher le formulaire. */
  valeurs?: Record<string, string>;
}

export async function enregistrerParametresItm(_precedent: EtatParametres, formData: FormData): Promise<EtatParametres> {
  const valeurs: Record<string, string> = {};
  for (const c of CHAMPS) {
    const v = formData.get(c);
    valeurs[c] = typeof v === "string" ? v.slice(0, 200) : "";
  }
  try {
    await exigerEquipePaie();
    const r = validerParametres(valeurs);
    if (!r.ok) return { erreurs: r.erreurs, valeurs };
    await enregistrerParametres(r.valeur);
    const { raisonSociale, ville, nui, cnpsEmployeur, taux } = r.valeur;
    return {
      enregistreLe: Date.now(),
      valeurs: {
        raisonSociale,
        ville,
        nui,
        cnpsEmployeur,
        ...Object.fromEntries(LIGNES_TAUX.map(({ cle }) => [`taux.${cle}`, taux[cle]])),
      },
    };
  } catch (e) {
    return { erreur: messageErreurServeur(e, "paramètres, enregistrement"), valeurs };
  }
}
