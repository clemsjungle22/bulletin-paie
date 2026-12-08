import { existsSync, readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import type ExcelJS from "exceljs";
import { analyserFeuille, chargerClasseur } from "../proll/parseur";
import { calculerAnciennete, composerBulletin } from "./composer";
import { TAUX_AFFICHES_DEFAUT, formaterTaux } from "./taux";

describe("ancienneté (un mois commencé compte)", () => {
  it.each([
    ["2026-01-15", "2026-06-30", 0, 6], // bulletin exemple : « 00 an(s) 06 mois »
    ["2026-05-11", "2026-06-30", 0, 2],
    ["2026-06-30", "2026-06-30", 0, 0],
    ["2020-06-30", "2026-06-30", 6, 0],
    ["2025-01-31", "2026-02-28", 1, 1],
    ["2027-01-01", "2026-06-30", 0, 0], // entrée postérieure : jamais négatif
  ])("%s → %s = %i an(s) %i mois", (entree, fin, annees, mois) => {
    expect(calculerAnciennete(entree, fin)).toEqual({ annees, mois });
  });
});

describe("format des taux", () => {
  it("reprend le format du bulletin exemple", () => {
    expect(formaterTaux(1.75)).toBe("1,75%");
    expect(formaterTaux(5)).toBe("5%");
    expect(formaterTaux(null)).toBe("");
  });
});

const FICHIER_REEL = "Reference/PAYROLL SUNBETH NOVEMBRE 2026.xlsx";

describe.skipIf(!existsSync(FICHIER_REEL))("composition depuis le P-roll réel", () => {
  let classeur: ExcelJS.Workbook;
  beforeAll(async () => {
    classeur = await chargerClasseur(readFileSync(FICHIER_REEL));
  });
  const options = { datePaiement: "2026-06-30", modePaiement: "Virement" };
  const composer = (feuille: string) => {
    const r = analyserFeuille(classeur, feuille, options);
    return composerBulletin(r.lignes[0], { periode: r.periode!, taux: TAUX_AFFICHES_DEFAUT, tauxAtAffiche: 1.75 });
  };

  it("juin : gabarit complet, montants Excel arrondis au FCFA", () => {
    const b = composer("PAYROLL JUNE 2026");
    const section = (s: string) => b.lignes.filter((l) => l.section === s);

    expect(section("gain").map((l) => l.libelle)).toEqual([
      "Salaire de base",
      "Sursalaire",
      "Indemnité de transport",
      "Indemnité de logement",
      "Indemnité d'électricité",
      "Indemnité d'eau",
      "Indemnité domestique",
      "Indemnité de représentation",
    ]);
    expect(section("gain")[0]).toMatchObject({ base: 412010, montant: 412010, taux: "" });

    const sal = Object.fromEntries(section("retenue_salariale").map((l) => [l.code, l]));
    expect(sal.irpp).toMatchObject({ base: 606917, taux: "-", montant: 137421 }); // 7 283 000 / 12
    expect(sal.cac).toMatchObject({ base: 137421, taux: "10%", montant: 13742 });
    expect(sal.tdl).toMatchObject({ base: 412010, taux: "", montant: 2250 });
    expect(sal.cfc_salariale).toMatchObject({ base: 971533, taux: "1%", montant: 9715 });
    expect(sal.rav).toMatchObject({ base: 1157635, taux: "", montant: 13000 });
    expect(sal.pv_salariale).toMatchObject({ base: 857135, taux: "4,2%", montant: 31500 });

    const pat = Object.fromEntries(section("retenue_patronale").map((l) => [l.code, l]));
    // Plafond CNPS appliqué par le P-roll (≠ bulletin exemple, cf. composer.ts).
    expect(pat.af_patronale).toMatchObject({ base: 857135, taux: "7%", montant: 52500 });
    expect(pat.pv_patronale.montant).toBe(31500);
    expect(pat.at_patronale).toMatchObject({ taux: "1,75%", montant: 15000 });

    expect(section("autre_retenue").map((l) => [l.libelle, l.montant])).toEqual([
      ["Acompte", null],
      ["Saisies/Salaire", null],
      ["Remboursement prêt", null],
    ]);

    expect(b).toMatchObject({
      totalBrut: 1157635,
      totalRetenuesSalariales: 207628,
      totalRetenuesPatronales: 127941,
      totalAutresRetenues: 0,
      totalDesRetenues: 207628,
      netAPayer: 950007,
      categorieAffichee: "11 D",
      ancienneteAffichee: "00 an(s) 02 mois",
    });
  });

  it("novembre : le gain supplémentaire non nul apparaît sous les 8 lignes fixes", () => {
    const gains = composer("PAYROLL NOVEMBRE 2026").lignes.filter((l) => l.section === "gain");
    expect(gains).toHaveLength(9);
    expect(gains[8]).toMatchObject({ libelle: "Indemnité de congés acquis non jouis", montant: 428568, ordre: 9 });
  });
});
