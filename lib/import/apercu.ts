import { composerBulletin, type LigneBulletin } from "../bulletin/composer";
import type { TauxAffiches } from "../bulletin/taux";
import { libelleMois } from "../format";
import type { LigneRejetee, ResultatFeuille } from "../proll/parseur";

/**
 * Aperçu d'un import, tel qu'envoyé au navigateur avant toute validation.
 *
 * Volontairement réduit à ce que l'écran affiche : pas de `valeursBrutes`
 * (ligne Excel complète), pas de numéro CNPS ni d'identifiant interne.
 * Rien n'est enregistré à ce stade.
 */

export interface ApercuLigne {
  ligneExcel: number;
  matricule: string;
  nom: string;
  poste: string | null;
  categorie: string | null;
  anciennete: string | null;
  cycleSource: string | null;
  datePaiement: string;
  modePaiement: string;
  /** Sortie en cours de mois : à mettre en évidence, jamais traitée automatiquement. */
  dateSortie: string | null;
  /** Le matricule existe déjà dans le répertoire de CE client. */
  employeConnu: boolean;
  avertissements: string[];
  elements: LigneBulletin[];
  totalBrut: number;
  totalRetenuesSalariales: number;
  totalRetenuesPatronales: number;
  totalAutresRetenues: number;
  totalDesRetenues: number;
  netAPayer: number;
}

export interface Apercu {
  feuille: string;
  periode: { code: string; libelle: string; debut: string; fin: string } | null;
  erreursFichier: string[];
  avertissementsFichier: string[];
  colonnesInconnues: string[];
  lignes: ApercuLigne[];
  rejets: LigneRejetee[];
  totaux: { brut: number; net: number; nbSorties: number; nbNouveaux: number };
}

export interface ContexteApercu {
  taux: TauxAffiches;
  tauxAtAffiche: number | null;
  /** Matricules normalisés déjà présents dans le répertoire du client. */
  matriculesConnus: ReadonlySet<string>;
  /** Bulletins déjà enregistrés pour ce client et cette période. */
  nbBulletinsExistants: number;
}

export function construireApercu(r: ResultatFeuille, ctx: ContexteApercu): Apercu {
  const avertissementsFichier = [...r.avertissementsFichier];
  if (ctx.nbBulletinsExistants > 0 && r.periode) {
    avertissementsFichier.unshift(
      `${ctx.nbBulletinsExistants} bulletin(s) existent déjà pour ce client en ${libelleMois(r.periode.annee, r.periode.mois).toLowerCase()} : vérifier qu'il ne s'agit pas d'un doublon d'import.`,
    );
  }

  // Erreur bloquante (ou période inconnue) : aucune ligne n'est retenue.
  const bloque = r.erreursFichier.length > 0 || !r.periode;
  const lignes: ApercuLigne[] = bloque
    ? []
    : r.lignes.map((l) => {
        const b = composerBulletin(l, { periode: r.periode!, taux: ctx.taux, tauxAtAffiche: ctx.tauxAtAffiche });
        return {
          ligneExcel: l.ligneExcel,
          matricule: l.matricule,
          nom: l.nom,
          poste: l.poste,
          categorie: b.categorieAffichee,
          anciennete: b.ancienneteAffichee,
          cycleSource: l.cycleSource,
          datePaiement: l.datePaiement,
          modePaiement: l.modePaiement,
          dateSortie: l.dateSortie,
          employeConnu: ctx.matriculesConnus.has(l.matriculeNormalise),
          avertissements: l.avertissements,
          elements: b.lignes,
          totalBrut: b.totalBrut,
          totalRetenuesSalariales: b.totalRetenuesSalariales,
          totalRetenuesPatronales: b.totalRetenuesPatronales,
          totalAutresRetenues: b.totalAutresRetenues,
          totalDesRetenues: b.totalDesRetenues,
          netAPayer: b.netAPayer,
        };
      });

  return {
    feuille: r.feuille,
    periode: r.periode
      ? { code: r.periode.code, libelle: libelleMois(r.periode.annee, r.periode.mois), debut: r.periode.debut, fin: r.periode.fin }
      : null,
    erreursFichier: r.erreursFichier,
    avertissementsFichier,
    colonnesInconnues: r.colonnesInconnues,
    lignes,
    rejets: bloque ? [] : r.rejets,
    totaux: {
      brut: lignes.reduce((s, l) => s + l.totalBrut, 0),
      net: lignes.reduce((s, l) => s + l.netAPayer, 0),
      nbSorties: lignes.filter((l) => l.dateSortie).length,
      nbNouveaux: lignes.filter((l) => !l.employeConnu).length,
    },
  };
}
