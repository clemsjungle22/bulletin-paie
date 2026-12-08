"use client";

import { Fragment, useState, useTransition } from "react";
import type { LigneBulletin, Section } from "@/lib/bulletin/composer";
import { formaterDate, formaterFcfa } from "@/lib/format";
import type { Apercu, ApercuLigne } from "@/lib/import/apercu";

type OuvrirPdf = (ligneExcel: number) => Promise<string | null>;

export function ApercuImport({
  apercu,
  entreprise,
  ouvrirPdf,
}: {
  apercu: Apercu;
  entreprise: { nom: string; code: string };
  ouvrirPdf: OuvrirPdf;
}) {
  const [ouverte, setOuverte] = useState<number | null>(
    apercu.lignes.length === 1 ? apercu.lignes[0].ligneExcel : null,
  );
  const nb = apercu.lignes.length;

  return (
    <section aria-labelledby="titre-apercu" className="space-y-6">
      <div>
        <p className="petites-capitales">Aperçu — rien n&apos;est encore enregistré</p>
        <h2 id="titre-apercu" className="mt-2 font-display text-3xl font-semibold tracking-[-0.04em]">
          {entreprise.nom} · {apercu.periode?.libelle ?? "période inconnue"}
        </h2>
        <p className="mt-1 text-sm text-ink-soft">
          Feuille « {apercu.feuille} »
          {apercu.periode && (
            <>
              {" "}
              · bulletins du {formaterDate(apercu.periode.debut)} au {formaterDate(apercu.periode.fin)}
            </>
          )}
        </p>
      </div>

      {apercu.erreursFichier.length > 0 && (
        <Encadre ton="rouille" titre="Import impossible en l'état">
          {apercu.erreursFichier}
        </Encadre>
      )}
      {(apercu.avertissementsFichier.length > 0 || apercu.colonnesInconnues.length > 0) && (
        <Encadre ton="amber" titre="À vérifier">
          {[
            ...apercu.avertissementsFichier,
            ...(apercu.colonnesInconnues.length
              ? [`Colonnes non reconnues, ignorées : ${apercu.colonnesInconnues.map((c) => `« ${c} »`).join(", ")}.`]
              : []),
          ]}
        </Encadre>
      )}

      {apercu.erreursFichier.length === 0 && (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Indicateur
              libelle="Bulletins prêts"
              valeur={String(nb)}
              legende={`${apercu.totaux.nbNouveaux} nouvel(s) employé(s)`}
            />
            <Indicateur
              libelle="Lignes rejetées"
              valeur={String(apercu.rejets.length)}
              ton={apercu.rejets.length ? "rouille" : undefined}
              legende="motif détaillé plus bas"
            />
            <Indicateur
              libelle="Sorties en cours de mois"
              valeur={String(apercu.totaux.nbSorties)}
              ton={apercu.totaux.nbSorties ? "amber" : undefined}
              legende="prorata à vérifier"
            />
            <Indicateur
              libelle="Net total à payer"
              valeur={formaterFcfa(apercu.totaux.net)}
              legende="FCFA, selon le P-roll"
            />
          </div>

          {nb > 0 && (
            <div className="carte overflow-x-auto p-0">
              <table className="w-full min-w-[720px] text-sm">
                <thead>
                  <tr className="border-b border-black/5 text-left">
                    <Th>Employé</Th>
                    <Th>Poste</Th>
                    <Th droite>Brut</Th>
                    <Th droite>Retenues</Th>
                    <Th droite>Net à payer</Th>
                    <Th>Statut</Th>
                    <Th>
                      <span className="sr-only">Détail</span>
                    </Th>
                  </tr>
                </thead>
                <tbody>
                  {apercu.lignes.map((l) => {
                    const ouvert = ouverte === l.ligneExcel;
                    return (
                      <Fragment key={l.ligneExcel}>
                        <tr
                          className={`cursor-pointer border-b border-black/5 transition hover:bg-cream/40 ${
                            l.dateSortie ? "bg-amber/8 shadow-[inset_3px_0_0_var(--color-amber)]" : ""
                          }`}
                          onClick={() => setOuverte(ouvert ? null : l.ligneExcel)}
                        >
                          <td className="px-5 py-3">
                            <div className="font-medium text-ink">{l.nom}</div>
                            <div className="text-xs text-ink-faint">
                              {l.matricule} · ligne {l.ligneExcel}
                            </div>
                          </td>
                          <td className="px-5 py-3">
                            <div className="text-ink-soft">{l.poste ?? "—"}</div>
                            {l.categorie && <div className="text-xs text-ink-faint">Cat. {l.categorie}</div>}
                          </td>
                          <td className="px-5 py-3 text-right tabular-nums">{formaterFcfa(l.totalBrut)}</td>
                          <td className="px-5 py-3 text-right tabular-nums">{formaterFcfa(l.totalDesRetenues)}</td>
                          <td className="px-5 py-3 text-right font-semibold tabular-nums">
                            {formaterFcfa(l.netAPayer)}
                          </td>
                          <td className="px-5 py-3">
                            <Statuts ligne={l} />
                          </td>
                          <td className="px-5 py-3 text-right">
                            <button
                              type="button"
                              aria-expanded={ouvert}
                              aria-label={`${ouvert ? "Masquer" : "Afficher"} le détail de ${l.nom}`}
                              className="rounded-full px-2 text-ink-faint hover:text-ink"
                              onClick={(e) => {
                                e.stopPropagation();
                                setOuverte(ouvert ? null : l.ligneExcel);
                              }}
                            >
                              {ouvert ? "▴" : "▾"}
                            </button>
                          </td>
                        </tr>
                        {ouvert && (
                          <tr className="border-b border-black/5 bg-cream/25">
                            <td colSpan={7} className="px-5 py-5">
                              <DetailBulletin ligne={l} ouvrirPdf={ouvrirPdf} />
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {apercu.rejets.length > 0 && (
            <div className="carte overflow-x-auto p-0">
              <h3 className="px-5 pt-5 font-display text-lg font-semibold tracking-tight text-rouille">
                Lignes rejetées ({apercu.rejets.length})
              </h3>
              <p className="px-5 text-sm text-ink-soft">
                Elles ne bloquent pas les autres. À corriger dans le P-roll puis à réimporter.
              </p>
              <table className="mt-3 w-full min-w-[560px] text-sm">
                <thead>
                  <tr className="border-b border-black/5 text-left">
                    <Th>Ligne Excel</Th>
                    <Th>Employé</Th>
                    <Th>Motif(s)</Th>
                  </tr>
                </thead>
                <tbody>
                  {apercu.rejets.map((r) => (
                    <tr key={r.ligneExcel} className="border-b border-black/5 align-top last:border-0">
                      <td className="px-5 py-3 tabular-nums">{r.ligneExcel}</td>
                      <td className="px-5 py-3">
                        <div className="font-medium">{r.nom ?? "—"}</div>
                        <div className="text-xs text-ink-faint">{r.matricule ?? "matricule manquant"}</div>
                      </td>
                      <td className="px-5 py-3">
                        <ul className="list-disc space-y-0.5 pl-4 text-rouille">
                          {r.motifs.map((m) => (
                            <li key={m}>{m}</li>
                          ))}
                        </ul>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="carte flex flex-wrap items-center justify-between gap-4">
            <p className="max-w-xl text-sm text-ink-soft">
              Prochaine étape (pas encore développée) : enregistrer l&apos;import, créer les fiches des nouveaux
              employés en attente de validation, puis générer les PDF.
            </p>
            <button type="button" className="bouton-primaire" disabled>
              {nb > 1 ? `Générer les ${nb} bulletins` : "Générer le bulletin"}
            </button>
          </div>
        </>
      )}
    </section>
  );
}

function Statuts({ ligne }: { ligne: ApercuLigne }) {
  return (
    <div className="flex flex-wrap gap-1">
      {!ligne.employeConnu && (
        <span
          className="pastille bg-amber/12 text-amber"
          title="Fiche créée à la validation, en attente de vérification"
        >
          Nouvel employé
        </span>
      )}
      {ligne.dateSortie && (
        <span className="pastille bg-amber/12 text-amber">Sortie le {formaterDate(ligne.dateSortie)}</span>
      )}
      {ligne.avertissements.length > 0 && (
        <span className="pastille bg-black/5 text-ink-soft">
          {ligne.avertissements.length} avertissement{ligne.avertissements.length > 1 ? "s" : ""}
        </span>
      )}
      {ligne.employeConnu && !ligne.dateSortie && ligne.avertissements.length === 0 && (
        <span className="pastille bg-vert/10 text-vert">Prêt</span>
      )}
    </div>
  );
}

const TITRES_SECTION: Record<Section, string> = {
  gain: "Gains",
  retenue_salariale: "Retenues salariales",
  retenue_patronale: "Retenues patronales (coût employeur, non déduites du net)",
  autre_retenue: "Autres retenues",
};

function BoutonPdf({ ligneExcel, ouvrirPdf }: { ligneExcel: number; ouvrirPdf: OuvrirPdf }) {
  const [enCours, demarrer] = useTransition();
  const [erreur, setErreur] = useState<string | null>(null);
  return (
    <div>
      <button
        type="button"
        className="bouton-primaire w-full"
        disabled={enCours}
        onClick={() => {
          setErreur(null);
          demarrer(async () => setErreur(await ouvrirPdf(ligneExcel)));
        }}
      >
        {enCours ? "Génération…" : "Voir le PDF"}
      </button>
      <p className="mt-1.5 text-xs text-ink-faint">Aperçu du bulletin final. Rien n&apos;est enregistré.</p>
      {erreur && (
        <p role="alert" className="mt-1 text-sm text-rouille">
          {erreur}
        </p>
      )}
    </div>
  );
}

function DetailBulletin({ ligne: l, ouvrirPdf }: { ligne: ApercuLigne; ouvrirPdf: OuvrirPdf }) {
  const section = (s: Section) => l.elements.filter((e) => e.section === s);
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_15rem]">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left">
            <Th compact>Éléments</Th>
            <Th compact droite>
              Base
            </Th>
            <Th compact droite>
              Taux
            </Th>
            <Th compact droite>
              Gains
            </Th>
            <Th compact droite>
              Retenues
            </Th>
          </tr>
        </thead>
        <tbody>
          <BlocSection titre={TITRES_SECTION.gain} lignes={section("gain")} colonne="gains" />
          <Total libelle="Total brut" gains={l.totalBrut} />
          <BlocSection
            titre={TITRES_SECTION.retenue_salariale}
            lignes={section("retenue_salariale")}
            colonne="retenues"
          />
          <Total libelle="Total retenues salariales" retenues={l.totalRetenuesSalariales} />
          <BlocSection
            titre={TITRES_SECTION.retenue_patronale}
            lignes={section("retenue_patronale")}
            colonne="retenues"
            informatif
          />
          <Total libelle="Total retenues patronales" retenues={l.totalRetenuesPatronales} informatif />
          <BlocSection titre={TITRES_SECTION.autre_retenue} lignes={section("autre_retenue")} colonne="retenues" />
          <Total libelle="Total des retenues" retenues={l.totalDesRetenues} />
          <tr className="border-t-2 border-ink">
            <td className="py-2.5 font-display font-semibold tracking-tight" colSpan={4}>
              Net à payer
            </td>
            <td className="py-2.5 text-right font-display text-base font-semibold tabular-nums">
              {formaterFcfa(l.netAPayer)}
            </td>
          </tr>
        </tbody>
      </table>

      <div className="space-y-4">
        <BoutonPdf ligneExcel={l.ligneExcel} ouvrirPdf={ouvrirPdf} />
        <dl className="space-y-3 text-sm">
          <Info terme="Paiement le" valeur={formaterDate(l.datePaiement)} />
          <Info terme="Mode de paiement" valeur={l.modePaiement} />
          <Info terme="Catégorie" valeur={l.categorie} />
          <Info terme="Ancienneté" valeur={l.anciennete} />
          <Info terme="Cycle du P-roll" valeur={l.cycleSource} />
          {l.avertissements.length > 0 && (
            <div>
              <dt className="petites-capitales">Avertissements</dt>
              <dd>
                <ul className="mt-1 list-disc space-y-0.5 pl-4 text-amber">
                  {l.avertissements.map((a) => (
                    <li key={a}>{a}</li>
                  ))}
                </ul>
              </dd>
            </div>
          )}
        </dl>
      </div>
    </div>
  );
}

function BlocSection({
  titre,
  lignes,
  colonne,
  informatif = false,
}: {
  titre: string;
  lignes: LigneBulletin[];
  colonne: "gains" | "retenues";
  informatif?: boolean;
}) {
  return (
    <>
      <tr>
        <td colSpan={5} className="petites-capitales pt-4 pb-1">
          {titre}
        </td>
      </tr>
      {lignes.map((e) => (
        <tr key={`${e.section}-${e.code}`} className={`border-b border-black/5 ${informatif ? "text-ink-faint" : ""}`}>
          <td className="py-1.5 pr-3">{e.libelle}</td>
          <td className="py-1.5 text-right tabular-nums">{formaterFcfa(e.base)}</td>
          <td className="py-1.5 text-right tabular-nums">{e.taux}</td>
          <td className="py-1.5 text-right tabular-nums">{colonne === "gains" ? formaterFcfa(e.montant) : ""}</td>
          <td className="py-1.5 text-right tabular-nums">{colonne === "retenues" ? formaterFcfa(e.montant) : ""}</td>
        </tr>
      ))}
    </>
  );
}

function Total({
  libelle,
  gains,
  retenues,
  informatif = false,
}: {
  libelle: string;
  gains?: number;
  retenues?: number;
  informatif?: boolean;
}) {
  return (
    <tr className={informatif ? "text-ink-faint" : "text-ink"}>
      <td className="py-2 font-semibold uppercase tracking-wide text-xs" colSpan={3}>
        {libelle}
      </td>
      <td className="py-2 text-right font-semibold tabular-nums">{formaterFcfa(gains)}</td>
      <td className="py-2 text-right font-semibold tabular-nums">{formaterFcfa(retenues)}</td>
    </tr>
  );
}

function Info({ terme, valeur }: { terme: string; valeur: string | null }) {
  return (
    <div>
      <dt className="petites-capitales">{terme}</dt>
      <dd className="mt-0.5 text-ink">{valeur || "—"}</dd>
    </div>
  );
}

function Th({
  children,
  droite = false,
  compact = false,
}: {
  children: React.ReactNode;
  droite?: boolean;
  compact?: boolean;
}) {
  return (
    <th scope="col" className={`petites-capitales ${compact ? "pb-1" : "px-5 py-3"} ${droite ? "text-right" : ""}`}>
      {children}
    </th>
  );
}

function Encadre({ ton, titre, children }: { ton: "rouille" | "amber"; titre: string; children: string[] }) {
  const couleurs = ton === "rouille" ? "border-rouille text-rouille" : "border-amber text-amber";
  return (
    <div role={ton === "rouille" ? "alert" : "status"} className={`carte border-l-4 ${couleurs}`}>
      <p className="font-medium">{titre}</p>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-ink-soft">
        {children.map((m) => (
          <li key={m}>{m}</li>
        ))}
      </ul>
    </div>
  );
}

function Indicateur({
  libelle,
  valeur,
  legende,
  ton,
}: {
  libelle: string;
  valeur: string;
  legende: string;
  ton?: "rouille" | "amber";
}) {
  const couleur = ton === "rouille" ? "text-rouille" : ton === "amber" ? "text-amber" : "text-ink";
  return (
    <div className="carte">
      <p className="petites-capitales">{libelle}</p>
      <p className={`mt-2 font-display text-3xl font-semibold tracking-[-0.04em] tabular-nums ${couleur}`}>{valeur}</p>
      <p className="mt-1 text-xs text-ink-faint">{legende}</p>
    </div>
  );
}
