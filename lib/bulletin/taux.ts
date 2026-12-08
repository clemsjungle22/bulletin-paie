/**
 * Taux AFFICHÉS dans la colonne TAUX du bulletin.
 *
 * Ce sont de simples légendes : le P-roll ne contient que les montants déjà
 * calculés (les taux n'existent que dans ses formules). Ces valeurs ne servent
 * JAMAIS à calculer quoi que ce soit — si la réglementation change, c'est le
 * P-roll qui change ; ici on ne met à jour que la légende.
 *
 * Valeurs par défaut reprises du bulletin exemple (juin 2026). Modifiables via
 * `parametre_itm.taux_affiches`. Le taux AT dépend de la classe de risque de
 * chaque client : il vient de `entreprise_cliente.taux_at_affiche`.
 * Chaîne vide = colonne TAUX laissée vide (comme sur l'exemple).
 */
export interface TauxAffiches {
  irpp: string;
  cac: string;
  tdl: string;
  cfc_salariale: string;
  rav: string;
  pv_salariale: string;
  cfc_patronale: string;
  fne: string;
  af_patronale: string;
  pv_patronale: string;
}

export const TAUX_AFFICHES_DEFAUT: TauxAffiches = {
  irpp: "-",
  cac: "10%",
  tdl: "",
  cfc_salariale: "1%",
  rav: "",
  pv_salariale: "4,2%",
  cfc_patronale: "1,50%",
  fne: "1%",
  af_patronale: "7%",
  pv_patronale: "4,2%",
};

/** 1.75 → « 1,75% » (format du bulletin exemple). */
export function formaterTaux(pourcentage: number | null): string {
  if (pourcentage === null) return "";
  return `${pourcentage.toLocaleString("fr-FR", { maximumFractionDigits: 2 })}%`;
}
