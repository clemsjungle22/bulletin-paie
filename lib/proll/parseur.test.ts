import { existsSync, readFileSync } from "node:fs";
import ExcelJS from "exceljs";
import { beforeAll, describe, expect, it } from "vitest";
import { normaliserLibelle, normaliserMatricule } from "./normaliser";
import { analyserFeuille, chargerClasseur, listerFeuilles, type OptionsImport } from "./parseur";
import { periodeDepuisNomFeuille } from "./periode";

const OPTIONS: OptionsImport = { datePaiement: "2026-06-30", modePaiement: "Virement" };

describe("normalisation", () => {
  it("neutralise accents, retours à la ligne, suffixes de formule et casse", () => {
    expect(normaliserLibelle("IRPP Mensuel\n(A)")).toBe("irpp mensuel");
    expect(normaliserLibelle("Retenues  Salariales (A+B+C+D+E+F+G)")).toBe("retenues salariales");
    expect(normaliserLibelle("Indemnité d'électricité")).toBe("indemnite d electricite");
    expect(normaliserLibelle("Indemnité de représentation ")).toBe("indemnite de representation");
  });
  it("rapproche les matricules sans les réécrire", () => {
    expect(normaliserMatricule(" itm/cm/rmt/001 ")).toBe("ITM/CM/RMT/001");
  });
});

describe("période depuis le nom de feuille", () => {
  it.each([
    ["PAYROLL MAY 2026", "2026-05", "2026-05-31"],
    ["PAYROLL JUNE 2026", "2026-06", "2026-06-30"],
    ["PAYROLL JUILLET 2026", "2026-07", "2026-07-31"],
    ["PAYROLL AOÛT 2026", "2026-08", "2026-08-31"],
    ["PAYROLL SEPT 2026", "2026-09", "2026-09-30"],
    ["PAYROLL FÉVRIER 2028", "2028-02", "2028-02-29"],
  ])("%s → %s", (nom, code, fin) => {
    const p = periodeDepuisNomFeuille(nom);
    expect(p?.code).toBe(code);
    expect(p?.debut).toBe(`${code}-01`);
    expect(p?.fin).toBe(fin);
  });
  it("refuse un nom ambigu ou sans année", () => {
    expect(periodeDepuisNomFeuille("PAYROLL")).toBeNull();
    expect(periodeDepuisNomFeuille("PAYROLL JUIN JUILLET 2026")).toBeNull();
    expect(periodeDepuisNomFeuille("PAYROLL JUIN")).toBeNull();
  });
});

// --- Fichier réel (client SUNBETH). Hors git : test ignoré s'il est absent. ---
const FICHIER_REEL = "Reference/PAYROLL SUNBETH NOVEMBRE 2026.xlsx";

describe.skipIf(!existsSync(FICHIER_REEL))("P-roll réel SUNBETH", () => {
  let classeur: ExcelJS.Workbook;
  beforeAll(async () => {
    classeur = await chargerClasseur(readFileSync(FICHIER_REEL));
  });

  it("liste les 7 feuilles mensuelles avec leur période", () => {
    expect(listerFeuilles(classeur).map((f) => f.periode?.code)).toEqual([
      "2026-05",
      "2026-06",
      "2026-07",
      "2026-08",
      "2026-09",
      "2026-10",
      "2026-11",
    ]);
  });

  it("juin : une ligne employé, valeurs Excel lues sans recalcul", () => {
    const r = analyserFeuille(classeur, "PAYROLL JUNE 2026", OPTIONS);
    expect(r.erreursFichier).toEqual([]);
    expect(r.colonnesInconnues).toEqual([]);
    expect(r.ligneEntetes).toBe(12);
    expect(r.rejets).toEqual([]);
    expect(r.lignes).toHaveLength(1); // ni la ligne de totaux, ni le bloc « MONTHLY INVOICE »
    const l = r.lignes[0];
    expect(l.ligneExcel).toBe(13);
    expect(l.matricule).toBe("ITMCM/SGC/001");
    expect(l.cnps).toMatch(/^\d{3}-\d{7}-\d$/); // format seulement : pas de vrai numéro dans le dépôt
    expect(l.categorie).toBe("11");
    expect(l.echelon).toBe("D");
    expect(l.dateEntree).toBe("2026-05-11");
    expect(l.cycleSource).toBe("26th may - 25th june");
    expect(l.datePaiement).toBe("2026-06-30");
    expect(l.modePaiement).toBe("Virement");
    expect(Math.round(l.montants.salaire_brut)).toBe(1157635);
    expect(Math.round(l.montants.irpp)).toBe(137421);
    // PV salariale plafonnée par l'Excel (cotisable 857 135 > 750 000) : lue telle quelle.
    expect(l.montants.pv_salariale).toBe(31500);
    expect(l.montants.af_patronale).toBe(52500);
    expect(Math.round(l.montants.net_a_payer)).toBe(950007);
    expect(l.autreRetenueNonLibellee).toBe(0);
    expect(l.avertissements).toEqual([]);
  });

  it("novembre : colonnes décalées par l'insertion des congés non jouis, toujours bien lues", () => {
    const r = analyserFeuille(classeur, "PAYROLL NOVEMBRE 2026", OPTIONS);
    expect(r.erreursFichier).toEqual([]);
    expect(r.rejets).toEqual([]);
    const l = r.lignes[0];
    expect(l.montants.indemnite_conges_non_jouis).toBeCloseTo(428567.5, 1);
    expect(Math.round(l.montants.salaire_brut)).toBe(1007385);
    expect(Math.round(l.montants.net_a_payer)).toBe(816511);
    expect(l.valeursBrutes["J Période de paie"]).toBe("26th oct - 10th nov.");
  });

  it("bloque l'import si ni colonne ni saisie pour la date et le mode de paiement", () => {
    const r = analyserFeuille(classeur, "PAYROLL JUNE 2026");
    expect(r.lignes).toEqual([]);
    expect(r.erreursFichier).toHaveLength(2);
    expect(r.erreursFichier.join(" ")).toMatch(/Date de paiement.*Mode de paiement/);
  });
});

// --- Classeurs synthétiques : cas d'erreur introuvables dans le fichier réel ---

type Cellule = ExcelJS.CellValue;
const ENTETES = [
  "Matricule interne", "Matricule CNPS", "Nom et Prénom", "Poste", "Catégorie socio-professionnelle", "Echélon",
  "Date d'entrée", "Salaire de base", "Sursalaire", "Imdemnité de transport", "Indemnité de logement",
  "Indemnité d'électricité", "Indemnité d'eau", "Indemnité domestique", "Indemnité de représentation ",
  "Salaire Brut", "Salaire Brut Taxable ", "Salaire cotisable", "Base annuelle - abattement",
  "IRPP Mensuel\n(A)", "CAC \n(B)", "RAV \n(C)", "CFC\n(D)", "TDL\n(F)", "PV salariale\n(G)",
  "CFC patronale \n(H)", "FNE\n(L) ", "AF patronale \n(I)", "PV patronale\n(J)", "AT patronale\n(K)",
  "", // colonne sans en-tête, comme dans le P-roll SUNBETH
  "Retenues  Salariales (A+B+C+D+E+F+G)", "Retenues patronales \n(H+I+J+K+L)", "Net à percevoir",
];

/** Ligne cohérente : brut 1 000 000, retenues salariales 100 000, patronales 50 000, net 900 000. */
function ligneCoherente(matricule: string): Cellule[] {
  return [
    matricule, "111-1", "EMPLOYE TEST", "Comptable", 8, "B", new Date(Date.UTC(2020, 0, 15)),
    500000, 100000, 100000, 100000, 50000, 50000, 50000, 50000,
    1000000, 900000, 850000, 6000000,
    50000, 5000, 10000, 9000, 2000, 24000,
    15000, 10000, 10000, 10000, 5000,
    0,
    100000, 50000, 900000,
  ];
}

async function classeurSynthetique(lignes: Cellule[][], entetes = ENTETES): Promise<ExcelJS.Workbook> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("PAYROLL JUIN 2026");
  ws.addRow(["TITRE QUELCONQUE"]);
  ws.addRow(entetes);
  for (const l of lignes) ws.addRow(l);
  // Aller-retour en mémoire pour lire exactement ce qu'un vrai fichier donnerait.
  return chargerClasseur(new Uint8Array(await wb.xlsx.writeBuffer()));
}

describe("contrôles de cohérence (aucune correction, seulement des rejets motivés)", () => {
  it("une ligne incohérente est rejetée sans bloquer les autres", async () => {
    const fausse = ligneCoherente("B-002");
    fausse[15] = 1000500; // brut déclaré ≠ somme des gains
    const r = analyserFeuille(await classeurSynthetique([ligneCoherente("A-001"), fausse]), "PAYROLL JUIN 2026", OPTIONS);
    expect(r.erreursFichier).toEqual([]);
    expect(r.lignes.map((l) => l.matricule)).toEqual(["A-001"]);
    expect(r.rejets).toHaveLength(1);
    expect(r.rejets[0].matricule).toBe("B-002");
    expect(r.rejets[0].motifs.join(" ")).toMatch(/Salaire brut déclaré 1 000 500 ≠ somme des gains 1 000 000/);
  });

  it("tolère un écart d'arrondi de 2 FCFA, pas de 3", async () => {
    const a = ligneCoherente("A-001");
    a[15] = 1000002;
    a[33] = 900002;
    const b = ligneCoherente("B-002");
    b[15] = 1000003;
    b[33] = 900003;
    const r = analyserFeuille(await classeurSynthetique([a, b]), "PAYROLL JUIN 2026", OPTIONS);
    expect(r.lignes.map((l) => l.matricule)).toEqual(["A-001"]);
    expect(r.rejets.map((x) => x.matricule)).toEqual(["B-002"]);
  });

  it("rejette une formule dont Excel n'a pas enregistré le résultat", async () => {
    const l = ligneCoherente("A-001");
    l[19] = { formula: "A1*2" } as Cellule;
    const r = analyserFeuille(await classeurSynthetique([l]), "PAYROLL JUIN 2026", OPTIONS);
    expect(r.lignes).toEqual([]);
    expect(r.rejets[0].motifs.join(" ")).toMatch(/IRPP.*valeur calculée absente/);
  });

  it("vérifie que le net = brut − total retenues salariales", async () => {
    const l = ligneCoherente("A-001");
    l[33] = 950000;
    const r = analyserFeuille(await classeurSynthetique([l]), "PAYROLL JUIN 2026", OPTIONS);
    expect(r.rejets[0].motifs.join(" ")).toMatch(/Net déclaré 950 000/);
  });

  it("intègre la colonne sans en-tête au total salarial et la signale si non nulle", async () => {
    const l = ligneCoherente("A-001");
    l[30] = 3000;
    l[31] = 103000;
    l[33] = 897000;
    const r = analyserFeuille(await classeurSynthetique([l]), "PAYROLL JUIN 2026", OPTIONS);
    expect(r.rejets).toEqual([]);
    expect(r.lignes[0].autreRetenueNonLibellee).toBe(3000);
    expect(r.lignes[0].avertissements.join(" ")).toMatch(/colonne sans en-tête/);
  });

  it("rejette un matricule présent deux fois", async () => {
    const r = analyserFeuille(
      await classeurSynthetique([ligneCoherente("A-001"), ligneCoherente("a-001 ")]),
      "PAYROLL JUIN 2026",
      OPTIONS,
    );
    expect(r.lignes).toEqual([]);
    expect(r.rejets.map((x) => x.motifs[0])).toEqual([
      "Matricule présent plusieurs fois dans la feuille.",
      "Matricule présent plusieurs fois dans la feuille.",
    ]);
  });

  it("bloque le fichier entier si une colonne obligatoire manque", async () => {
    const entetes = ENTETES.map((e) => (e.startsWith("FNE") ? "Autre chose" : e));
    const r = analyserFeuille(await classeurSynthetique([ligneCoherente("A-001")], entetes), "PAYROLL JUIN 2026", OPTIONS);
    expect(r.lignes).toEqual([]);
    expect(r.erreursFichier).toContain("Colonne obligatoire absente : « FNE ».");
  });

  it("une colonne date/mode de paiement du fichier prime sur la saisie à l'import", async () => {
    const entetes = [...ENTETES, "Date de paiement", "Mode de paiement", "Date de sortie"];
    const l = [...ligneCoherente("A-001"), "28/06/2026", "Chèque", "10/06/2026"];
    const r = analyserFeuille(await classeurSynthetique([l], entetes), "PAYROLL JUIN 2026", OPTIONS);
    expect(r.lignes[0].datePaiement).toBe("2026-06-28");
    expect(r.lignes[0].modePaiement).toBe("Chèque");
    expect(r.lignes[0].dateSortie).toBe("2026-06-10");
    expect(r.lignes[0].avertissements.join(" ")).toMatch(/Sortie en cours de mois/);
  });
});
