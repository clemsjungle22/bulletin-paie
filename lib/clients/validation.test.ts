import { describe, expect, it } from "vitest";
import { lireTaux, validerSaisieClient } from "./validation";

const base = { nom: "SUNBETH", code: "sunbeth", statut: "actif", contactRhNom: "", contactRhEmail: "", tauxAtAffiche: "" };

describe("fiche entreprise cliente", () => {
  it("normalise une saisie valide", () => {
    const r = validerSaisieClient({ ...base, nom: "  Sunbeth   Global  ", contactRhEmail: " RH@Sunbeth.CM ", tauxAtAffiche: "1,75 %" });
    expect(r).toEqual({
      ok: true,
      valeur: {
        nom: "Sunbeth Global",
        code: "SUNBETH",
        statut: "actif",
        contactRhNom: null,
        contactRhEmail: "rh@sunbeth.cm",
        tauxAtAffiche: 1.75,
      },
    });
  });

  it("taux AT facultatif : vide = colonne TAUX vide", () => {
    const r = validerSaisieClient(base);
    expect(r.ok && r.valeur.tauxAtAffiche).toBeNull();
  });

  it.each([
    ["code", { code: "SUN BETH" }, /sans espace/],
    ["code", { code: "SUNBÉTH" }, /sans accent/],
    ["code", { code: "S" }, /2 à 20/],
    ["code", { code: "" }, /code court/],
    ["nom", { nom: " " }, /nom/],
    ["statut", { statut: "supprime" }, /invalide/],
    ["contactRhEmail", { contactRhEmail: "rh@sunbeth" }, /invalide/],
    ["tauxAtAffiche", { tauxAtAffiche: "abc" }, /Nombre/],
    ["tauxAtAffiche", { tauxAtAffiche: "0" }, /entre 0 et 20/],
    ["tauxAtAffiche", { tauxAtAffiche: "25" }, /entre 0 et 20/],
    ["tauxAtAffiche", { tauxAtAffiche: "1,755" }, /Deux décimales/],
  ])("refuse %s invalide (%j)", (champ, modif, motif) => {
    const r = validerSaisieClient({ ...base, ...modif });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.erreurs[champ as keyof typeof r.erreurs]).toMatch(motif);
  });

  it("signale toutes les erreurs d'un coup", () => {
    const r = validerSaisieClient({ nom: "", code: "", statut: "", tauxAtAffiche: "x" });
    expect(!r.ok && Object.keys(r.erreurs).sort()).toEqual(["code", "nom", "statut", "tauxAtAffiche"]);
  });

  it("accepte deux décimales sans piège d'arrondi (1,15 ; 2,3)", () => {
    for (const t of ["1,15", "2,3", "0,01", "20"]) expect(validerSaisieClient({ ...base, tauxAtAffiche: t }).ok).toBe(true);
  });

  it("lit les taux écrits à la française", () => {
    expect(lireTaux("2,5")).toBe(2.5);
    expect(lireTaux("5 %")).toBe(5);
    expect(lireTaux("")).toBeNull();
    expect(lireTaux("1,2,3")).toBeNaN();
  });
});
// x
