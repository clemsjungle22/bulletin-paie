"use client";

import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import type { EntrepriseOption } from "@/lib/donnees/import";
import { TAILLE_MAX_OCTETS } from "@/lib/import/fichier";
import { analyserImport, apercuPdf, lireFeuilles, type FeuilleOption, type ResultatAnalyse } from "./actions";
import { ApercuImport } from "./apercu-import";

const MODES_PAIEMENT = ["Virement", "Espèces", "Chèque", "Mobile money"];

export function FormulaireImport({ entreprises }: { entreprises: EntrepriseOption[] }) {
  const [idEntreprise, setIdEntreprise] = useState("");
  const [fichier, setFichier] = useState<File | null>(null);
  const [feuilles, setFeuilles] = useState<FeuilleOption[]>([]);
  const [feuille, setFeuille] = useState("");
  const [datePaiement, setDatePaiement] = useState("");
  const [modePaiement, setModePaiement] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [resultat, setResultat] = useState<Extract<ResultatAnalyse, { ok: true }> | null>(null);
  const [lectureEnCours, demarrerLecture] = useTransition();
  const [analyseEnCours, demarrerAnalyse] = useTransition();
  // Ignore une réponse arrivée après un changement de fichier ou de paramètres.
  const generation = useRef(0);
  // Paramètres de l'analyse affichée : le PDF d'aperçu doit correspondre exactement à l'aperçu.
  const derniereAnalyse = useRef<FormData | null>(null);

  const invaliderApercu = () => {
    generation.current++;
    setResultat(null);
    setErreur(null);
  };

  function choisirFichier(f: File | null) {
    invaliderApercu();
    setFichier(f);
    setFeuilles([]);
    setFeuille("");
    if (!f) return;
    // Contrôle immédiat pour l'ergonomie ; le serveur refait tous les contrôles.
    if (!f.name.toLowerCase().endsWith(".xlsx")) {
      setErreur("Le fichier doit être un classeur Excel .xlsx.");
      return;
    }
    if (f.size > TAILLE_MAX_OCTETS) {
      setErreur(`Fichier trop volumineux (maximum ${TAILLE_MAX_OCTETS / 1024 / 1024} Mo).`);
      return;
    }
    const g = generation.current;
    const donnees = new FormData();
    donnees.set("fichier", f);
    demarrerLecture(async () => {
      const r = await lireFeuilles(donnees);
      if (g !== generation.current) return;
      if (r.ok) setFeuilles(r.feuilles);
      else setErreur(r.erreur);
    });
  }

  function analyser(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!fichier) return;
    invaliderApercu();
    const g = generation.current;
    const donnees = new FormData();
    donnees.set("idEntreprise", idEntreprise);
    donnees.set("feuille", feuille);
    donnees.set("datePaiement", datePaiement);
    donnees.set("modePaiement", modePaiement);
    donnees.set("fichier", fichier);
    demarrerAnalyse(async () => {
      const r = await analyserImport(donnees);
      if (g !== generation.current) return;
      derniereAnalyse.current = r.ok ? donnees : null;
      if (r.ok) setResultat(r);
      else setErreur(r.erreur);
    });
  }

  /** Ouvre le PDF d'aperçu d'une ligne dans un nouvel onglet ; renvoie un message d'erreur éventuel. */
  async function ouvrirPdf(ligneExcel: number): Promise<string | null> {
    const base = derniereAnalyse.current;
    if (!base) return "Relancer l'analyse.";
    // Onglet ouvert pendant le clic (sinon bloqué comme fenêtre surgissante), rempli à l'arrivée du PDF.
    const onglet = window.open("", "_blank");
    const donnees = new FormData();
    for (const [k, v] of base) donnees.set(k, v);
    donnees.set("ligneExcel", String(ligneExcel));
    const r = await apercuPdf(donnees);
    if (!r.ok) {
      onglet?.close();
      return r.erreur;
    }
    const url = URL.createObjectURL(new Blob([r.pdf as BlobPart], { type: "application/pdf" }));
    if (onglet) onglet.location.href = url;
    else {
      // Onglet refusé par le navigateur : téléchargement à la place.
      const a = document.createElement("a");
      a.href = url;
      a.download = r.nomFichier;
      a.click();
    }
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return null;
  }

  const pret = Boolean(idEntreprise && fichier && feuille) && !lectureEnCours;

  return (
    <div className="space-y-8">
      <form onSubmit={analyser} className="carte grid gap-6 md:grid-cols-2">
        <Etape numero={1} titre="Entreprise cliente">
          {entreprises.length === 0 ? (
            <p className="rounded-xl bg-cream/60 px-3.5 py-2.5 text-sm text-ink-soft">
              Aucune entreprise cliente active.{" "}
              <Link href="/clients/nouveau" className="font-medium text-brand underline-offset-2 hover:underline">
                Créer la première
              </Link>{" "}
              avant d&apos;importer.
            </p>
          ) : (
            <select
              className="champ"
              value={idEntreprise}
              required
              onChange={(e) => {
                invaliderApercu();
                setIdEntreprise(e.target.value);
              }}
            >
              <option value="">Choisir…</option>
              {entreprises.map((en) => (
                <option key={en.id} value={en.id}>
                  {en.nom} ({en.code})
                </option>
              ))}
            </select>
          )}
          <p className="mt-1.5 text-xs text-ink-faint">
            Sert seulement à ranger l&apos;import. L&apos;en-tête des bulletins reste celui d&apos;ITM Cameroon.{" "}
            <Link href="/clients/nouveau" className="text-brand underline-offset-2 hover:underline">
              Nouveau client
            </Link>
          </p>
        </Etape>

        <Etape numero={2} titre="Fichier P-roll (.xlsx)">
          <input
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className="champ file:mr-3 file:rounded-full file:border-0 file:bg-ink file:px-3 file:py-1 file:text-xs file:font-medium file:text-white"
            onChange={(e) => choisirFichier(e.target.files?.[0] ?? null)}
          />
          <p className="mt-1.5 text-xs text-ink-faint">
            {lectureEnCours ? "Lecture du classeur…" : "Le fichier original n'est jamais modifié."}
          </p>
        </Etape>

        <Etape numero={3} titre="Mois à importer">
          <select
            className="champ"
            value={feuille}
            required
            disabled={feuilles.length === 0}
            onChange={(e) => {
              invaliderApercu();
              setFeuille(e.target.value);
            }}
          >
            <option value="">{feuilles.length ? "Choisir la feuille…" : "Charger d'abord le fichier"}</option>
            {feuilles.map((f) => (
              <option key={f.nom} value={f.nom}>
                {f.libelle ? `${f.libelle} — ${f.nom}` : `${f.nom} (mois non reconnu)`}
              </option>
            ))}
          </select>
          <p className="mt-1.5 text-xs text-ink-faint">
            La période affichée sur les bulletins est le mois calendaire de la feuille.
          </p>
        </Etape>

        <Etape numero={4} titre="Paiement" groupe>
          <div className="grid grid-cols-2 gap-3">
            <input
              type="date"
              className="champ"
              aria-label="Date de paiement"
              value={datePaiement}
              onChange={(e) => {
                invaliderApercu();
                setDatePaiement(e.target.value);
              }}
            />
            <input
              type="text"
              className="champ"
              aria-label="Mode de paiement"
              placeholder="Mode (ex. Virement)"
              list="modes-paiement"
              maxLength={40}
              value={modePaiement}
              onChange={(e) => {
                invaliderApercu();
                setModePaiement(e.target.value);
              }}
            />
            <datalist id="modes-paiement">
              {MODES_PAIEMENT.map((m) => (
                <option key={m} value={m} />
              ))}
            </datalist>
          </div>
          <p className="mt-1.5 text-xs text-ink-faint">
            Valent pour tout le lot. Si le fichier a une colonne date ou mode de paiement, elle prime ligne par ligne.
          </p>
        </Etape>

        <div className="flex flex-wrap items-center gap-4 md:col-span-2">
          <button type="submit" className="bouton-primaire" disabled={!pret || analyseEnCours}>
            {analyseEnCours ? "Analyse en cours…" : "Analyser le fichier"}
          </button>
          {erreur && (
            <p role="alert" className="text-sm text-rouille">
              {erreur}
            </p>
          )}
        </div>
      </form>

      {resultat && <ApercuImport apercu={resultat.apercu} entreprise={resultat.entreprise} ouvrirPdf={ouvrirPdf} />}
    </div>
  );
}

function Etape({
  numero,
  titre,
  groupe = false,
  children,
}: {
  numero: number;
  titre: string;
  /** Plusieurs champs : un groupe nommé plutôt qu'un label (qui ne vise qu'un seul champ). */
  groupe?: boolean;
  children: React.ReactNode;
}) {
  const Conteneur = groupe ? "div" : "label";
  return (
    <Conteneur className="block" {...(groupe ? { role: "group", "aria-label": titre } : {})}>
      <span className="petites-capitales mb-2 flex items-center gap-2">
        <span className="grid size-5 place-items-center rounded-full bg-ink text-[0.625rem] text-white">{numero}</span>
        {titre}
      </span>
      {children}
    </Conteneur>
  );
}
