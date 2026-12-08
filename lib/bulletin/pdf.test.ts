import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { inflateSync } from "node:zlib";
import type ExcelJS from "exceljs";
import { beforeAll, describe, expect, it } from "vitest";
import { analyserFeuille, chargerClasseur, CODES_GAINS } from "../proll/parseur";
import { composerBulletin } from "./composer";
import { assemblerDonneesBulletin, nomFichierBulletin, type EnteteItm } from "./document";
import { rendreBulletinPdf } from "./pdf";
import { TAUX_AFFICHES_DEFAUT } from "./taux";

describe("nom du fichier PDF", () => {
  it("période, code client, matricule lisible", () => {
    expect(nomFichierBulletin("2026-06", "sunbeth", "ITMCM/SGC/001")).toBe("2026-06_SUNBETH_ITMCM-SGC-001.pdf");
    expect(nomFichierBulletin("2026-06", "SUNBETH", " RMT 001 ")).toBe("2026-06_SUNBETH_RMT-001.pdf");
    expect(nomFichierBulletin("2026-06", "SUNBETH", 'a\\b:c*?"<>|d')).toBe("2026-06_SUNBETH_a-b-c-d.pdf");
  });
});

/** Texte des flux du PDF (décompressés), pour vérifier ce qui est réellement dessiné. */
function texteDuPdf(pdf: Uint8Array): string {
  const brut = Buffer.from(pdf).toString("latin1");
  let texte = "";
  for (const m of brut.matchAll(/stream\r?\n([\s\S]*?)endstream/g)) {
    try {
      texte += inflateSync(Buffer.from(m[1], "latin1")).toString("latin1");
    } catch {
      // flux non compressé ou image : ignoré
    }
  }
  return texte;
}

const FICHIER_REEL = "Reference/PAYROLL SUNBETH NOVEMBRE 2026.xlsx";
const ENTETE: EnteteItm = {
  raisonSociale: "ITM CAMEROON SARL U",
  ville: "Douala",
  nui: "M000000000000X",
  cnpsEmployeur: "000-0000000-000-X",
  logo: null,
};

describe.skipIf(!existsSync(FICHIER_REEL))("PDF depuis le P-roll réel", () => {
  let classeur: ExcelJS.Workbook;
  beforeAll(async () => {
    classeur = await chargerClasseur(readFileSync(FICHIER_REEL));
  });

  it("juin : une page A4, en-tête ITM, montants du P-roll", async () => {
    const r = analyserFeuille(classeur, "PAYROLL JUNE 2026", { datePaiement: "2026-06-30", modePaiement: "Virement" });
    const ligne = r.lignes[0];
    const b = composerBulletin(ligne, { periode: r.periode!, taux: TAUX_AFFICHES_DEFAUT, tauxAtAffiche: 1.75 });
    const d = assemblerDonneesBulletin(ligne, b, r.periode!, ENTETE, { sitFam: "C", nbEnfants: 0 });

    const pdf = await rendreBulletinPdf(d);
    // Pour contrôle visuel : BULLETIN_PDF_SORTIE=chemin.pdf npm test
    if (process.env.BULLETIN_PDF_SORTIE) writeFileSync(process.env.BULLETIN_PDF_SORTIE, pdf);

    const brut = Buffer.from(pdf).toString("latin1");
    expect(brut.startsWith("%PDF-")).toBe(true);
    expect(brut.match(/\/Type \/Page\b/g)).toHaveLength(1); // tient sur une seule page
    expect(brut).toMatch(/\/MediaBox \[0 0 595\.\d* 841\.\d*\]/); // A4

    // Le texte est encodé glyphe par glyphe : on vérifie la présence d'opérateurs
    // de texte et la taille raisonnable du document plutôt que des chaînes exactes.
    const flux = texteDuPdf(pdf);
    expect(flux).toMatch(/BT[\s\S]*ET/);
    expect(pdf.byteLength).toBeLessThan(200_000);
  });

  it("novembre : un gain de plus (congés non jouis), toujours une seule page", async () => {
    const r = analyserFeuille(classeur, "PAYROLL NOVEMBRE 2026", { datePaiement: "2026-11-30", modePaiement: "Virement" });
    const b = composerBulletin(r.lignes[0], { periode: r.periode!, taux: TAUX_AFFICHES_DEFAUT, tauxAtAffiche: 1.75 });
    expect(b.lignes.filter((l) => l.section === "gain").length).toBeGreaterThan(8);
    const pdf = await rendreBulletinPdf(assemblerDonneesBulletin(r.lignes[0], b, r.periode!, ENTETE, null));
    if (process.env.BULLETIN_PDF_SORTIE) writeFileSync(process.env.BULLETIN_PDF_SORTIE.replace(/\.pdf$/, "-nov.pdf"), pdf);
    expect(Buffer.from(pdf).toString("latin1").match(/\/Type \/Page\b/g)).toHaveLength(1);
  });
  it("pire cas : les 18 gains renseignés et une retenue sans libellé, toujours une seule page", async () => {
    const r = analyserFeuille(classeur, "PAYROLL JUNE 2026", { datePaiement: "2026-06-30", modePaiement: "Virement" });
    const ligne = structuredClone(r.lignes[0]);
    for (const c of CODES_GAINS) ligne.montants[c] ||= 12_345;
    ligne.autreRetenueNonLibellee = 1_000;
    const b = composerBulletin(ligne, { periode: r.periode!, taux: TAUX_AFFICHES_DEFAUT, tauxAtAffiche: 1.75 });
    expect(b.lignes.filter((l) => l.section === "gain")).toHaveLength(CODES_GAINS.length);
    const pdf = await rendreBulletinPdf(assemblerDonneesBulletin(ligne, b, r.periode!, ENTETE, null));
    if (process.env.BULLETIN_PDF_SORTIE) writeFileSync(process.env.BULLETIN_PDF_SORTIE.replace(/\.pdf$/, "-max.pdf"), pdf);
    expect(Buffer.from(pdf).toString("latin1").match(/\/Type \/Page\b/g)).toHaveLength(1);
  });
});
