import { describe, expect, it } from "vitest";
import { TAUX_AFFICHES_DEFAUT } from "../bulletin/taux";
import { LIGNES_TAUX, normaliserTaux, validerParametres } from "./validation";

const tauxSaisis = Object.fromEntries(LIGNES_TAUX.map(({ cle }) => [`taux.${cle}`, TAUX_AFFICHES_DEFAUT[cle]]));
const base = {
  raisonSociale: "ITM Cameroon",
  ville: "Douala",
  nui: "m012345678901a",
  cnpsEmployeur: "123-4567890-1",
  ...tauxSaisis,
};

describe("paramètres ITM Cameroon", () => {
  it("accepte les valeurs du bulletin exemple, taux inchangés", () => {
    const r = validerParametres(base);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.valeur.nui).toBe("M012345678901A");
      expect(r.valeur.taux).toEqual(TAUX_AFFICHES_DEFAUT);
    }
  });

  it("couvre les 10 taux de la table par défaut, ni plus ni moins", () => {
    expect(LIGNES_TAUX.map((l) => l.cle).sort()).toEqual(Object.keys(TAUX_AFFICHES_DEFAUT).sort());
  });

  it("normalise les taux saisis", () => {
    expect(normaliserTaux("4.2")).toBe("4,2%");
    expect(normaliserTaux("1,50 %")).toBe("1,50%");
    expect(normaliserTaux("10")).toBe("10%");
    expect(normaliserTaux("-")).toBe("-");
    expect(normaliserTaux(" ")).toBe("");
    expect(normaliserTaux("abc")).toBeNull();
    expect(normaliserTaux("1,755")).toBeNull();
  });

  it("signale chaque champ invalide", () => {
    const r = validerParametres({ ...base, raisonSociale: "", ville: "", nui: "N°?", cnpsEmployeur: "", "taux.cac": "dix" });
    expect(!r.ok && Object.keys(r.erreurs).sort()).toEqual(["cnpsEmployeur", "nui", "raisonSociale", "taux.cac", "ville"]);
  });

  it("taux absent du formulaire = colonne vide", () => {
    const r = validerParametres({ raisonSociale: "ITM Cameroon", ville: "Douala", nui: "M012345678901A", cnpsEmployeur: "1234" });
    expect(r.ok && Object.values(r.valeur.taux).every((t) => t === "")).toBe(true);
  });
});
