import { Document, Image, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { formaterDate, formaterFcfa } from "../format";
import type { LigneBulletin, Section } from "./composer";
import type { DonneesBulletinPdf } from "./document";

/**
 * Gabarit PDF du bulletin, calqué sur le bulletin exemple ITM Cameroon
 * (juin 2026) : même ordre des blocs, mêmes libellés, mêmes emphases
 * (gains en gras, totaux encadrés en bleu, net à payer en rouge).
 *
 * Rendu côté serveur uniquement. Police Helvetica (intégrée aux lecteurs PDF) :
 * l'exemple est en Calibri, police propriétaire qu'on ne peut pas embarquer.
 *
 * Pas de cachet ni de signature : zone laissée libre sous « SIGNATURE ET
 * CACHET » (cachet numérique / QR code à décider avec ITM, cf. skill).
 */

const BLEU = "#2e74b5";
const ROUGE = "#e00000";
const TRAIT = 0.75;

// Largeurs du tableau ÉLÉMENTS (somme = 100 %). La marge vide à gauche des
// libellés reproduit la colonne blanche du bulletin exemple.
const L = { marge: "15%", libelle: "34%", base: "13%", taux: "10%", gains: "13%", retenues: "15%" } as const;

const s = StyleSheet.create({
  page: { paddingTop: 24, paddingBottom: 24, paddingHorizontal: 26, fontFamily: "Helvetica", fontSize: 9, color: "#000" },
  cadre: { borderWidth: TRAIT, borderColor: "#000" },
  ligne: { flexDirection: "row" },
  gras: { fontFamily: "Helvetica-Bold" },
  // En-tête
  caseLogo: { width: "26%", borderRightWidth: TRAIT, padding: 6, justifyContent: "center", alignItems: "center", minHeight: 74 },
  logo: { maxWidth: "100%", maxHeight: 62, objectFit: "contain" },
  caseIdentite: { width: "24%", borderRightWidth: TRAIT, paddingHorizontal: 4, paddingVertical: 5, justifyContent: "space-between" },
  caseTitre: { flex: 1, paddingHorizontal: 4, paddingVertical: 4 },
  titre: { fontFamily: "Helvetica-Bold", fontSize: 15, textAlign: "center", marginBottom: 6 },
  infoTitre: { fontSize: 9.5, marginBottom: 2 },
  // Bandeaux employé
  bandeau: { borderTopWidth: TRAIT, flexDirection: "row", flexWrap: "wrap", paddingHorizontal: 3, paddingVertical: 5, fontSize: 7.8 },
  paire: { marginRight: 7 },
  // Tableau
  entetes: { flexDirection: "row", borderTopWidth: TRAIT, borderBottomWidth: TRAIT, marginTop: 6 },
  entete: { fontFamily: "Helvetica-Bold", fontSize: 9, textAlign: "center", paddingVertical: 2 },
  cellule: { borderRightWidth: TRAIT, paddingHorizontal: 4, justifyContent: "center", minHeight: 13.5 },
  derniere: { borderRightWidth: 0 },
  nombre: { textAlign: "right" },
  centre: { textAlign: "center" },
  libelle: { flexDirection: "row", alignItems: "flex-end" },
  pointilles: { flexGrow: 1, borderBottomWidth: 0.6, borderBottomStyle: "dotted", marginLeft: 2, marginBottom: 2.5, minWidth: 8 },
  titreSection: { fontFamily: "Helvetica-Bold", textDecoration: "underline", fontSize: 9 },
  boiteTotal: { borderWidth: TRAIT, paddingVertical: 3, paddingHorizontal: 6, alignSelf: "center", width: "86%" },
  texteBoite: { fontFamily: "Helvetica-Bold", fontSize: 8.5, textAlign: "center" },
  totalBleu: { fontFamily: "Helvetica-Bold", color: BLEU, textAlign: "right" },
  // Pied
  pied: { flexDirection: "row", borderWidth: TRAIT, borderTopWidth: 0 },
  mention: { flex: 1, fontSize: 7.6, paddingHorizontal: 3, paddingVertical: 3, borderRightWidth: TRAIT },
  netLibelle: { width: "13%", fontFamily: "Helvetica-Bold", fontSize: 8, paddingHorizontal: 3, paddingVertical: 3, borderRightWidth: TRAIT },
  netValeur: { width: "15%", fontFamily: "Helvetica-Bold", fontSize: 10, color: ROUGE, textAlign: "right", paddingHorizontal: 4, paddingVertical: 2 },
  signature: { marginTop: 22, textAlign: "center", fontFamily: "Helvetica-Bold", fontSize: 9 },
  // Prend la place restante : une hauteur fixe ferait déborder sur une 2ᵉ page
  // blanche dès qu'un gain supplémentaire allonge le tableau.
  zoneCachet: { flexGrow: 1 },
});

type Contenu = React.ReactNode;

/** Une ligne du tableau : 6 cases aux bordures continues d'une ligne à l'autre. */
function Rangee({
  libelle,
  base,
  taux,
  gains,
  retenues,
  hauteur,
}: {
  libelle?: Contenu;
  base?: Contenu;
  taux?: Contenu;
  gains?: Contenu;
  retenues?: Contenu;
  hauteur?: number;
}) {
  const h = hauteur ? { minHeight: hauteur } : {};
  return (
    <View style={s.ligne} wrap={false}>
      <View style={[s.cellule, { width: L.marge }, h]} />
      <View style={[s.cellule, { width: L.libelle }, h]}>{libelle}</View>
      <View style={[s.cellule, { width: L.base }, h]}>{base}</View>
      <View style={[s.cellule, { width: L.taux }, h]}>{taux}</View>
      <View style={[s.cellule, { width: L.gains }, h]}>{gains}</View>
      <View style={[s.cellule, s.derniere, { width: L.retenues }, h]}>{retenues}</View>
    </View>
  );
}

const Vide = ({ hauteur = 8 }: { hauteur?: number }) => <Rangee hauteur={hauteur} />;

function Element({ ligne, colonne }: { ligne: LigneBulletin; colonne: "gains" | "retenues" }) {
  const montant = ligne.montant === null ? null : <Text style={[s.nombre, s.gras]}>{formaterFcfa(ligne.montant)}</Text>;
  return (
    <Rangee
      libelle={
        <View style={s.libelle}>
          <Text>.{ligne.libelle}</Text>
          <View style={s.pointilles} />
        </View>
      }
      base={ligne.base === null ? null : <Text style={s.nombre}>{formaterFcfa(ligne.base)}</Text>}
      taux={<Text style={s.centre}>{ligne.taux}</Text>}
      gains={colonne === "gains" ? montant : null}
      retenues={colonne === "retenues" ? montant : null}
    />
  );
}

function Total({ libelle, gains, retenues }: { libelle: string; gains?: Contenu; retenues?: Contenu }) {
  return (
    <Rangee
      hauteur={22}
      libelle={
        <View style={s.boiteTotal}>
          <Text style={s.texteBoite}>{libelle}</Text>
        </View>
      }
      gains={gains}
      retenues={retenues}
    />
  );
}

const TitreSection = ({ children }: { children: string }) => (
  <Rangee hauteur={16} libelle={<Text style={s.titreSection}>{children}</Text>} />
);

function Paire({ libelle, valeur }: { libelle: string; valeur: string | null | undefined }) {
  return (
    <Text style={s.paire}>
      {libelle}: <Text style={s.gras}>{valeur ?? ""}</Text>
    </Text>
  );
}

export function BulletinPdf({ d }: { d: DonneesBulletinPdf }) {
  const { entete: e, employe: emp, bulletin: b } = d;
  const section = (x: Section) => b.lignes.filter((l) => l.section === x);
  const bleu = (n: number) => <Text style={s.totalBleu}>{formaterFcfa(n)}</Text>;

  return (
    <Document
      title={`Bulletin de paie ${formaterDate(d.periodeDebut).slice(3)} — ${emp.nom}`}
      author={e.raisonSociale}
      creator={e.raisonSociale}
      producer={e.raisonSociale}
      language="fr-FR"
    >
      <Page size="A4" style={s.page}>
        <View style={s.cadre}>
          {/* En-tête : toujours ITM Cameroon */}
          <View style={s.ligne}>
            <View style={s.caseLogo}>
              {e.logo && (
                // eslint-disable-next-line jsx-a11y/alt-text -- Image react-pdf : pas d'attribut alt.
                <Image style={s.logo} src={{ data: Buffer.from(e.logo.donnees), format: e.logo.format }} />
              )}
            </View>
            <View style={s.caseIdentite}>
              <Text style={[s.gras, { fontSize: 9.5 }]}>{e.raisonSociale}</Text>
              <Text style={s.gras}>{e.ville}, CAMEROUN</Text>
              <Text>
                NUI: <Text style={s.gras}>{e.nui}</Text>
              </Text>
              <Text>
                CNPS: <Text style={s.gras}>{e.cnpsEmployeur}</Text>
              </Text>
            </View>
            <View style={s.caseTitre}>
              <Text style={s.titre}>BULLETIN DE PAIE</Text>
              <Text style={s.infoTitre}>
                Periode du: <Text style={s.gras}>
                  {formaterDate(d.periodeDebut)} au {formaterDate(d.periodeFin)}
                </Text>
              </Text>
              <Text style={s.infoTitre}>
                Paiement le: <Text style={s.gras}>{formaterDate(d.datePaiement)}</Text>
              </Text>
              <Text style={s.infoTitre}>
                Mode de paiement: <Text style={s.gras}>{d.modePaiement}</Text>
              </Text>
            </View>
          </View>

          {/* Employé */}
          <View style={s.bandeau}>
            <Paire libelle="Nom" valeur={emp.nom} />
            <Paire libelle="Matricule" valeur={emp.matricule} />
            <Paire libelle="CNPS" valeur={emp.cnps} />
            <Paire libelle="Sit Fam" valeur={emp.sitFam} />
            <Paire libelle="Nb. Enfants" valeur={emp.nbEnfants === null ? null : String(emp.nbEnfants).padStart(2, "0")} />
          </View>
          <View style={s.bandeau}>
            <Paire libelle="Date emb" valeur={formaterDate(emp.dateEmbauche)} />
            <Paire libelle="Poste" valeur={emp.poste} />
            <Paire libelle="Ancienneté" valeur={emp.anciennete} />
            <Paire libelle="Catégorie" valeur={emp.categorie} />
          </View>

          {/* Tableau des éléments */}
          <View style={s.entetes}>
            <View style={[s.cellule, { width: "49%" }]}>
              <Text style={s.entete}>ELEMENTS</Text>
            </View>
            <View style={[s.cellule, { width: L.base }]}>
              <Text style={s.entete}>BASE</Text>
            </View>
            <View style={[s.cellule, { width: L.taux }]}>
              <Text style={s.entete}>TAUX</Text>
            </View>
            <View style={[s.cellule, { width: L.gains }]}>
              <Text style={s.entete}>GAINS</Text>
            </View>
            <View style={[s.cellule, s.derniere, { width: L.retenues }]}>
              <Text style={s.entete}>RETENUES</Text>
            </View>
          </View>

          {section("gain").map((l) => (
            <Element key={l.code} ligne={l} colonne="gains" />
          ))}
          <Total libelle="TOTAL BRUT" gains={bleu(b.totalBrut)} />
          <Vide />

          <TitreSection>RETENUES SALARIALES</TitreSection>
          <Vide hauteur={4} />
          {section("retenue_salariale").map((l) => (
            <Element key={l.code} ligne={l} colonne="retenues" />
          ))}
          <Total libelle="TOTAL RETENUES SALARIALES" retenues={bleu(b.totalRetenuesSalariales)} />

          <TitreSection>RETENUES PATRONALES</TitreSection>
          {section("retenue_patronale").map((l) => (
            <Element key={l.code} ligne={l} colonne="retenues" />
          ))}
          <Total libelle="TOTAL RETENUES PATRONALES" retenues={bleu(b.totalRetenuesPatronales)} />
          <Vide />

          <TitreSection>AUTRES RETENUES</TitreSection>
          {section("autre_retenue").map((l) => (
            <Element key={l.code} ligne={l} colonne="retenues" />
          ))}
          <Total
            libelle="TOTAL DES RETENUES"
            gains={<Text style={[s.totalBleu, s.centre]}>-</Text>}
            retenues={<Text style={[s.nombre, s.gras]}>{formaterFcfa(b.totalDesRetenues)}</Text>}
          />
        </View>

        <View style={s.pied} wrap={false}>
          <Text style={s.mention}>
            Pour vous aider à faire valoir vos droits, conservez ce bulletin de paie sans limitation de durée
          </Text>
          <Text style={s.netLibelle}>NET A PAYER:</Text>
          <Text style={s.netValeur}>{formaterFcfa(b.netAPayer)}</Text>
        </View>

        <Text style={s.signature}>SIGNATURE ET CACHET</Text>
        <View style={s.zoneCachet} />
      </Page>
    </Document>
  );
}

/** PDF d'un bulletin, en mémoire (jamais écrit sur le disque du serveur). */
export async function rendreBulletinPdf(d: DonneesBulletinPdf): Promise<Uint8Array> {
  return new Uint8Array(await renderToBuffer(<BulletinPdf d={d} />));
}
