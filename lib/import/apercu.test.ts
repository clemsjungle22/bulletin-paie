import { existsSync, readFileSync } from "node:fs";
import type ExcelJS from "exceljs";
import { beforeAll, describe, expect, it } from "vitest";
import { TAUX_AFFICHES_DEFAUT } from "../bulletin/taux";
import { formaterDate, formaterFcfa, libelleMois } from "../format";
import { analyserFeuille, chargerClasseur } from "../proll/parseur";
import { construireApercu, type ContexteApercu } from "./apercu";
import { TAILLE_MAX_OCTETS, verifierFichierXlsx } from "./fichier";

const ZIP = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x14]);

describe("contrôle du fichier envoyé", () => {
  it("accepte un .xlsx (extension et signature ZIP)", () => {
    expect(verifierFichierXlsx("PAYROLL.XLSX", 70_000, ZIP)).toBeNull();
  });
  it("refuse l'ancien .xls avec une consigne de conversion", () => {
    expect(verifierFichierXlsx("paie.xls", 70_000, ZIP)).toMatch(/\.xls\).*\.xlsx/);
  });
  it("refuse une autre extension, un fichier vide ou trop gros", () => {
    expect(verifierFichierXlsx("paie.csv", 10, ZIP)).toMatch(/\.xlsx/);
    expect(verifierFichierXlsx("paie.xlsx", 0, ZIP)).toMatch(/vide/);
    expect(verifierFichierXlsx("paie.xlsx", TAILLE_MAX_OCTETS + 1, ZIP)).toMatch(/volumineux/);
  });
  it("refuse un fichier renommé en .xlsx", () => {
    expect(verifierFichierXlsx("paie.xlsx", 100, new TextEncoder().encode("Nom;Matricule"))).toMatch(/valide/);
  });
});

describe("formats d'affichage", () => {
  it("montants, dates, mois", () => {
    expect(formaterFcfa(1157635)).toBe("1 157 635");
    expect(formaterFcfa(null)).toBe("");
    expect(formaterDate("2026-06-30")).toBe("30/06/2026");
    expect(libelleMois(2026, 8)).toBe("Août 2026");
  });
});

const FICHIER_REEL = "Reference/PAYROLL SUNBETH NOVEMBRE 2026.xlsx";
const OPTIONS = { datePaiement: "2026-06-30", modePaiement: "Virement" };
const CTX: ContexteApercu = {
  taux: TAUX_AFFICHES_DEFAUT,
  tauxAtAffiche: 1.75,
  matriculesConnus: new Set(),
  nbBulletinsExistants: 0,
};

describe.skipIf(!existsSync(FICHIER_REEL))("aperçu depuis le P-roll réel", () => {
  let classeur: ExcelJS.Workbook;
  beforeAll(async () => {
    classeur = await chargerClasseur(readFileSync(FICHIER_REEL));
  });

  it("juin : une ligne, montants du P-roll, employé nouveau pour ce client", () => {
    const r = analyserFeuille(classeur, "PAYROLL JUNE 2026", OPTIONS);
    const cnps = r.lignes[0].cnps!; // lu dans le fichier : pas de vrai numéro dans le dépôt
    const a = construireApercu(r, CTX);
    expect(a.periode).toEqual({ code: "2026-06", libelle: "Juin 2026", debut: "2026-06-01", fin: "2026-06-30" });
    expect(a.lignes).toHaveLength(1);
    const l = a.lignes[0];
    expect(l.matricule).toBe("ITMCM/SGC/001");
    expect(l.totalBrut).toBe(1157635);
    expect(l.netAPayer).toBe(950007);
    expect(l.employeConnu).toBe(false);
    expect(l.elements.find((e) => e.code === "at_patronale")?.taux).toBe("1,75%");
    expect(a.totaux).toEqual({ brut: 1157635, net: 950007, nbSorties: 0, nbNouveaux: 1 });
    // Données d'audit et identifiants sensibles jamais envoyés au navigateur.
    expect(cnps).toBeTruthy();
    const json = JSON.stringify(a);
    expect(json).not.toContain("valeursBrutes");
    expect(json).not.toContain(cnps);
  });

  it("reconnaît un matricule déjà présent dans le répertoire du client", () => {
    const a = construireApercu(analyserFeuille(classeur, "PAYROLL JUNE 2026", OPTIONS), {
      ...CTX,
      matriculesConnus: new Set(["ITMCM/SGC/001"]),
    });
    expect(a.lignes[0].employeConnu).toBe(true);
    expect(a.totaux.nbNouveaux).toBe(0);
  });

  it("signale des bulletins déjà existants pour la période", () => {
    const a = construireApercu(analyserFeuille(classeur, "PAYROLL JUNE 2026", OPTIONS), { ...CTX, nbBulletinsExistants: 3 });
    expect(a.avertissementsFichier[0]).toMatch(/^3 bulletin\(s\) existent déjà .* juin 2026/);
  });

  it("erreur bloquante : aucune ligne ni rejet dans l'aperçu", () => {
    const a = construireApercu(analyserFeuille(classeur, "PAYROLL JUNE 2026"), CTX);
    expect(a.erreursFichier.length).toBeGreaterThan(0);
    expect(a.lignes).toEqual([]);
    expect(a.rejets).toEqual([]);
  });
});
