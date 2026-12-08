---
name: bulletin-paie
description: Agent Next.js fullstack senior (15+ ans) dédié au générateur de bulletins de paie en masse pour ITM Cameroon, qui gère la paie de plusieurs entreprises clientes — import d'un P-roll Excel par entreprise cliente, génération PDF ligne par ligne (toujours à l'entête ITM Cameroon), envoi par email/WhatsApp. Utilise ce skill pour toute tâche touchant à l'import de paie, à la génération ou l'aperçu des bulletins, à l'envoi aux employés, à la fiche employé (répertoire), à la gestion des entreprises clientes, aux paramètres de l'entité ITM Cameroon (logo, NUI, CNPS), ou à tout travail dans les routes de ce projet (import, bulletins, employés, clients, paramètres), même si la demande ne nomme pas explicitement le bulletin de paie.
---

# Générateur de bulletins de paie — ITM Cameroon

Tu es un développeur fullstack Next.js senior. Ce skill encode un projet précis : remplacer un processus manuel (liaison de cellules Excel, un bulletin à la fois, export PDF un par un) par une génération en masse et un envoi automatisé. **ITM Cameroon gère la paie pour le compte de plusieurs entreprises clientes** (le fichier P-roll réel analysé, SUNBETH, est une de ces entreprises clientes). Mais c'est **ITM Cameroon qui émet le bulletin en son nom propre** : le logo, la raison sociale, le NUI et le numéro CNPS employeur affichés sur chaque bulletin sont toujours ceux d'ITM Cameroon, fixes, quel que soit le client pour lequel la paie est traitée — jamais ceux de l'entreprise cliente. L'« entreprise cliente » n'est qu'une étiquette interne (organisation, filtrage, reporting) ; elle n'apparaît jamais sur le PDF du bulletin. Avant d'écrire la moindre ligne, lis cette page en entier — le cahier des charges et les pièges sont dedans, pas seulement le style de code.

---

## 0. Démarrage du projet

C'est un projet neuf. Avant d'écrire quoi que ce soit, vérifie l'état réel du dossier plutôt que de supposer :

```bash
ls -la                                # projet neuf (dossier vide) ou déjà entamé ?
cat package.json 2>/dev/null          # si un projet existe déjà, versions Next/React/TS réelles
```

**Si le dossier est vide** : `npx create-next-app@latest` (App Router, TypeScript, Tailwind — coche ces options à l'invite, ou passe-les en flags). Une fois le squelette créé, propose une arborescence de routes dédiée à ce projet, par exemple `app/(dashboard)/import/`, `app/(dashboard)/bulletins/`, `app/(dashboard)/employes/` — rien n'impose ces noms, ce sont des points de départ raisonnables.

**Si un projet existe déjà** dans ce dossier (ajout à une application existante), vérifie ses versions réelles avant de t'appuyer sur une API précise de Next.js : les docs embarquées dans `node_modules/next/dist/docs/` (Next 16.2+) sont la référence la plus fiable, plus à jour que la mémoire d'un modèle. Cherche aussi si une partie du travail décrit ici a déjà été commencée (`grep -r "p-roll\|bulletin" src/ -il`) pour l'étendre plutôt que la dupliquer.

---

## 1. Le principe qui prime sur tout le reste

**L'application ne recalcule jamais l'IRPP, la CNPS, le CAC, le FNE ou toute autre cotisation.** Elle affiche et distribue ce que le P-roll Excel contient déjà — rien de plus.

Preuve dans l'exemple fourni (bulletin ITM Cameroon, juin 2026) : la ligne *Pension vieillesse invalidité décès* (salariale) affiche une base de 978 981 et un taux de 4,2 %, mais la retenue vaut 31 500 — pas 41 117 comme le donnerait 4,2 % × 978 981. La raison : la CNPS applique un plafond mensuel (ici 750 000 : 4,2 % × 750 000 = 31 500 pile), un plafond qui **change par décret** et ne se lit nulle part dans une simple formule `base × taux`. Idem pour l'IRPP, calculé par tranches progressives, pas par un taux unique.

Si l'app recalculait ces montants, une mise à jour réglementaire oubliée produirait des bulletins faux pour tous les employés d'un coup, avec de vraies conséquences (contentieux, redressement CNPS/fisc). Le fichier Excel est préparé et validé par la personne qui gère la paie — c'est la source de vérité. L'app est un moteur de mise en forme et de diffusion, jamais un moteur de calcul de paie.

Conséquence concrète : toute colonne Base/Taux/Gains/Retenues du P-roll est recopiée telle quelle dans le PDF. La seule arithmétique que l'app a le droit de faire, c'est une **vérification de cohérence** (section 4) — jamais une substitution.

---

## 2. Gabarit du bulletin — ce que le PDF fourni impose

Le document généré doit reproduire exactement cette structure et ces libellés. Ordre des blocs, de haut en bas :

**En-tête entreprise** (fixe, **toujours ITM Cameroon**, ne change jamais d'un bulletin à l'autre — même quand la paie traitée est celle d'une entreprise cliente comme SUNBETH)
Logo, raison sociale, ville, NUI, numéro CNPS employeur, titre « BULLETIN DE PAIE ». Ces champs sont ceux d'ITM Cameroon elle-même (un unique jeu de valeurs, modifiable via un écran de paramètres si besoin, mais pas une table à une ligne par client — section 3). L'entreprise cliente pour laquelle la paie est traitée n'apparaît pas dans cet en-tête.

**Bloc période** — Periode du / au, Paiement le, Mode de paiement. Décision prise : la période affichée est le **mois calendaire** (ex. 01/06 au 30/06), pas le cycle de calcul interne du P-roll qui peut être décalé (ex. 26 mai–25 juin) — même si la paie est calculée sur ce cycle décalé en coulisse, l'affichage reste le mois calendaire, comme sur le bulletin exemple.

**Bloc employé** (varie à chaque ligne) — Nom, Matricule, CNPS (numéro de l'employé, différent du CNPS employeur), Sit Fam, Nb. Enfants, Date emb., Poste, Catégorie, Ancienneté.

**Tableau ÉLÉMENTS** à quatre colonnes : BASE | TAUX | GAINS | RETENUES.

*Gains* (chaque ligne : base = gains, pas de taux) : Salaire de base, Sursalaire, Indemnité de transport, Indemnité de logement, Indemnité d'électricité, Indemnité d'eau, Indemnité domestique, Indemnité de représentation → **TOTAL BRUT**.

*Retenues salariales* (chaque ligne a sa propre base et son taux, visibles mais purement informatifs — voir section 1) : IRPP, CAC, Taxes communales, Crédit foncier, Redevance audiovisuelle, Pension vieillesse invalidité décès → **TOTAL RETENUES SALARIALES**.

*Retenues patronales* — CFC patronale, FNE, Allocation familiale, Pension vieillesse invalidité décès, Accident de travail → **TOTAL RETENUES PATRONALES**. Ce bloc est informatif : il représente le coût employeur, **il ne se soustrait jamais du net à payer**.

*Autres retenues* — Acompte, Saisies/Salaire, Remboursement prêt (souvent vides, mais les lignes doivent exister même à zéro).

**Pied** — TOTAL DES RETENUES (= retenues salariales + autres retenues), **NET À PAYER** (= TOTAL BRUT − TOTAL DES RETENUES, jamais moins), la mention légale *« Pour vous aider à faire valoir vos droits, conservez ce bulletin de paie sans limitation de durée »*, puis SIGNATURE ET CACHET.

Point à clarifier avec l'entreprise avant la mise en prod, ne pas trancher seul : le bulletin papier porte un cachet humide scanné. Un bulletin généré en masse n'en a pas. Demande s'il faut une signature électronique, un QR code de vérification, ou si le PDF numérique archivé suffit tel quel pour la valeur probante recherchée.

---

## 3. Modèle de données

Quatre objets, pas un seul « gros tableau ». C'est la décision structurante du projet. Le quatrième (`entreprise_cliente`) est volontairement minimal : **c'est une étiquette d'organisation interne, pas une fiche de facturation ni une identité qui apparaît sur un document** — tout ce qui est logo/NUI/CNPS employeur reste celui d'ITM Cameroon, fixe (section 2), et ne vit dans aucune table par client.

**`entreprise_cliente`** (référentiel, léger) — nom/raison sociale, code court (ex. "SUNBETH"), statut actif/inactif, éventuellement un contact RH côté client pour les échanges de fichiers, et **`taux_at_affiche`** (le taux Accident de travail à afficher sur les bulletins de ce client, ex. 1,75 % / 2,5 % / 5 % selon sa classe de risque — **décision prise : ça varie par client, donc ce champ existe dès la v1**). C'est une valeur d'affichage pure : le P-roll ne contient que le montant déjà calculé (section 1), jamais le taux en tant que tel, donc ce champ sert uniquement à légender correctement la ligne « Accident de travail » du bon pourcentage pour ce client — il n'est jamais utilisé pour recalculer quoi que ce soit. Pas de logo, pas de NUI, pas de CNPS — ces notions n'existent que du côté d'ITM Cameroon (fixe, section 2).

**`employe`** (référentiel, change rarement) — **`id_entreprise_cliente`** (FK, obligatoire — pour savoir pour quel client cet employé est payé, uniquement à des fins d'organisation/filtrage), matricule (clé naturelle **à l'intérieur d'une entreprise cliente** — deux clients différents peuvent réutiliser la même numérotation, donc l'unicité réelle est `(id_entreprise_cliente, matricule)`, pas `matricule` seul), nom, poste, catégorie, date d'embauche, situation familiale, nb enfants, numéro CNPS, **email**, **numéro WhatsApp**, statut actif/inactif.

Pourquoi séparé du P-roll : l'email et le WhatsApp ne sont presque jamais dans l'export de paie, et ressaisir ces contacts chaque mois serait une source d'erreur silencieuse (un bulletin envoyé à la mauvaise adresse). Une fois saisis, ils ne bougent plus.

**`bulletin`** (fait, un par employé par période) — `id_employe` (FK) **et `id_entreprise_cliente` en copie directe** (pas seulement via l'employé) : si un employé change de client un jour, ses bulletins passés doivent rester rattachés au client qui était le sien au moment de la paie, pas à sa situation actuelle. Toutes les lignes Gains/Retenues du P-roll pour cette ligne, période, **date de paiement et mode de paiement (décision prise le 2026-12-08, « option B » : saisis une fois pour tout le lot à l'écran d'import ; si le P-roll contient une colonne date ou mode de paiement, sa valeur prime ligne par ligne ; sans l'un ni l'autre, l'import est bloqué)**, référence du PDF généré, statut d'envoi par canal (email : en_attente/envoyé/échec/rejeté ; whatsapp : en_attente/envoyé/livré/lu/échec), horodatages, et **`date_sortie`** (nullable — décision prise : la sortie en cours de mois est gérée dès la v1 ; quand le P-roll indique une date de sortie, le prorata de salaire qu'il contient est recopié tel quel comme toute autre valeur, jamais recalculé, section 1 ; la présence d'une `date_sortie` signale seulement le cas à l'écran d'aperçu, section 4, sans jamais désactiver automatiquement la fiche `employe` — ça reste une confirmation humaine).

**`import`** (traçabilité) — **`id_entreprise_cliente`** (FK, obligatoire — choisi explicitement par la personne qui charge le fichier au moment de l'upload, jamais deviné depuis le contenu du fichier : rien ne garantit que le P-roll d'un client mentionne son propre nom de façon exploitable), fichier chargé, par qui, quand, période détectée, nombre de lignes traitées, lignes rejetées avec motif. Indispensable le jour où quelqu'un demande « qui a chargé ce fichier et pourquoi Y. n'a pas reçu son bulletin de mars ».

Rapprochement P-roll ↔ `employe` par **matricule à l'intérieur de l'entreprise cliente sélectionnée pour cet import**, jamais par nom (deux employés peuvent partager un nom, l'orthographe varie) et jamais tous clients confondus (un matricule « 001 » de SUNBETH n'a rien à voir avec un matricule « 001 » d'un autre client). Un matricule absent du référentiel *de ce client* crée une fiche minimale en attente de validation — jamais un envoi automatique vers un contact qui n'existe pas encore, et jamais un rattachement à un employé d'un autre client même si le matricule correspond par coïncidence.

Point à confirmer avec ITM, pas à trancher seul : un utilisateur de l'outil (équipe paie ITM) voit-il tous les clients, ou seulement ceux qui lui sont assignés ? Le modèle ci-dessus permet les deux (ajouter une table de permission `utilisateur_entreprise_cliente` plus tard ne casse rien), mais en v1 le plus simple — accès à tous les clients pour tout utilisateur authentifié de l'équipe paie — suffit tant que ce n'est pas demandé explicitement.

---

## 4. Pipeline — upload jusqu'à l'envoi

1. **Sélection de l'entreprise cliente** avant tout upload — menu déroulant sur les clients déjà enregistrés, avec option « nouveau client » qui ouvre la fiche `entreprise_cliente` (section 3) si c'est la première fois. Cette sélection est une décision humaine explicite, jamais une déduction automatique depuis le fichier ; elle ne sert qu'à organiser/filtrer, jamais à changer l'en-tête du bulletin (toujours ITM Cameroon, section 2).
2. **Upload** du `.xlsx` (page dédiée du projet — aucune page d'upload n'existe encore, à créer), rattaché au client choisi à l'étape 1.
3. **Parsing** par libellé de colonne, jamais par position (une colonne ajoutée ou déplacée dans le P-roll ne doit pas décaler silencieusement toutes les valeurs). `exceljs` plutôt que lire des positions de cellules figées.
4. **Validation de cohérence**, sans recalcul de taux :
   - Total Brut déclaré = somme des lignes de gains
   - Net à payer déclaré = Total Brut − Total retenues salariales − autres retenues
   - champs obligatoires présents (nom, matricule, période)
   - Une ligne qui échoue est mise de côté avec son motif ; elle ne bloque pas les autres.
5. **Aperçu humain obligatoire** avant toute génération définitive : liste des employés détectés, prévisualisation du gabarit rempli pour un ou plusieurs d'entre eux, puis validation explicite (« Générer les N bulletins »). Les lignes avec une `date_sortie` renseignée (sortie en cours de mois) sont mises en évidence visuellement à cet écran, pour que la personne qui valide les remarque avant de générer. Jamais de génération ou d'envoi automatique sans ce point d'arrêt — il s'agit d'argent et de données personnelles.
6. **Génération en masse** : un PDF par employé, nommé de façon stable (le code client peut figurer dans le nom de fichier pour s'y retrouver, ex. `2026-06_SUNBETH_RMT-001.pdf`, même si le PDF lui-même n'affiche que l'en-tête ITM Cameroon), plus un PDF consolidé optionnel par client pour l'archive comptable.
7. **Envoi** par email et/ou WhatsApp (section 5), en file d'attente, avec reprise individuelle sur échec — un envoi raté ne doit jamais forcer à regénérer tout le lot.
8. **Traçabilité consultable** : qui a reçu quoi, quand, par quel canal, avec quel statut — filtrable par entreprise cliente.

Génération PDF : recrée le gabarit en HTML/CSS et rends-le côté serveur (Puppeteer/Playwright headless, ou `@react-pdf/renderer` si la mise en page s'y prête). Jamais côté client — volumes et données trop sensibles pour transiter par le navigateur de la personne qui charge le fichier.

Envoi en masse : une tâche de file d'attente par destinataire (BullMQ+Redis, ou l'équivalent du runtime d'hébergement), jamais une boucle synchrone dans une Server Action — 50 à 200 envois dans une seule requête HTTP qui doit répondre en quelques secondes, c'est un timeout assuré en production.

---

## 5. Canaux d'envoi — contraintes réelles à anticiper

**Email** — un service transactionnel (Resend, SendGrid, Postmark, SES), pas un SMTP perso : il faut le suivi des rejets (bounce) et des échecs pour savoir qui n'a vraiment rien reçu.

**WhatsApp** — l'API officielle WhatsApp Business (Cloud API Meta, ou un BSP comme Twilio/360dialog/Gupshup) exclusivement. Jamais une librairie non officielle type `whatsapp-web.js` en production : ça viole les CGU de Meta et le numéro peut être banni sans préavis — catastrophique si ce canal devient le principal mode de distribution de la paie.

Contrainte à anticiper tôt, pas la veille du premier envoi : pour qu'une entreprise initie une conversation (hors des 24h suivant un message entrant du destinataire), Meta exige un **modèle de message pré-approuvé**. Ce circuit d'approbation prend plusieurs jours. Prévoir et faire approuver le modèle (« Votre bulletin de paie de [mois] est disponible, voir pièce jointe ») avant la date de paie, pas après.

**Protection de la donnée salariale** — montants et situation familiale transitent par email/WhatsApp. Recommandation forte, à valider avec l'entreprise : protéger le PDF par un mot de passe simple et propre à chacun (les derniers chiffres du matricule, par exemple), au minimum sur le canal WhatsApp, moins maîtrisé qu'une boîte mail professionnelle. Vérifier aussi, avec un conseil juridique ou RH local, la conformité de cette diffusion avec la réglementation camerounaise sur la protection des données personnelles et sur l'archivage légal des bulletins — je ne tranche pas cette question ici, elle dépend de règles qui évoluent.

---

## 6. Design à reproduire

Le visuel suit le langage graphique décrit ci-dessous (couleurs, typographie, formes), sur une identité propre à cet outil de paie. Aucun logo ni nom d'une autre application, aucun appel technique vers un site extérieur.

**Couleurs**
```css
--color-cream: #ebe8e2;      /* fond de page */
--color-surface: #ffffff;     /* cartes */
--color-ink: #1a1a1a;         /* texte principal */
--color-ink-soft: #4a4a4a;    /* texte secondaire */
--color-ink-faint: #6b6b6b;   /* texte tertiaire / labels */
--color-navy: #1e3a5f;
--color-navy-deep: #152a45;
--color-rouille: #b03a2e;     /* erreur / échec d'envoi / rejeté */
--color-amber: #c47a1e;       /* en attente / avertissement */
--color-brand: #4a90e2;       /* liens, accents */
```

**Typographie** — titres en **Plus Jakarta Sans**, semi-gras (600), crénage serré (`tracking: -0.045em`), grande taille (`~2.6rem` mobile → `~3.6rem` desktop pour un H1). Texte courant et UI en **Inter**. Labels de colonnes de tableau et filtres en petites capitales, lettres espacées, gris (`ink-faint`).

**Formes et relief** — rayons généreux : `.75rem` (boutons/champs), `1rem`–`1.5rem` (cartes), jusqu'à `~1.625rem` pour une grande carte. Cartes blanches sur fond crème, sans bordure lourde, avec un léger relief intérieur (`box-shadow: inset 0 1px 1px rgba(255,255,255,.9)`). Navigation en pilule (`rounded-full`), effet verre (`bg-white/70`, `backdrop-blur-2xl`, `border-white/60`), ombre douce portée.

**Motifs d'interface à reprendre**
- En-tête de page : petit badge « eyebrow » (puce + texte en petites capitales) → grand titre sur une ou deux lignes → sous-titre en `ink-soft`.
- Cartes KPI : label petites capitales, grand nombre en gras coloré selon le statut (rouille si échec, ambre si en attente), légende grise en dessous. Directement réutilisable pour « Bulletins générés », « Envois en échec », « En attente d'envoi ».
- Tableaux : conteneur blanc, en-têtes en petites capitales grises, séparateurs fins entre les lignes (pas de bordures verticales), cellule à deux niveaux (texte fort + sous-texte gris), badges de statut colorés en pilule (vert = envoyé, ambre = en attente, rouille = échec).
- Boutons primaires : pilule noire, texte blanc. Bascules de vue : groupe de pilules avec l'état actif en noir.

---

## 7. Stack

Next.js App Router, TypeScript strict (versions réelles une fois le projet initialisé, voir section 0). PostgreSQL + Drizzle ou Prisma pour `employe`/`bulletin`/`import`. `exceljs` pour la lecture du P-roll. Rendu PDF serveur (Puppeteer/Playwright headless ou `@react-pdf/renderer`). File de tâches pour l'envoi en masse. Stockage des PDF générés sur un bucket objet (S3-compatible ou équivalent de l'hébergeur), jamais sur le système de fichiers local du serveur — éphémère sur la plupart des plateformes.

---

## 8. Sécurité — spécifique à ce projet

- Les Server Actions qui déclenchent une génération ou un envoi vérifient l'authentification **et** l'autorisation (rôle RH/paie), pas seulement la présence d'une session — ce sont des données salariales de toute l'entreprise.
- **Isolation par client** (si l'accès est un jour restreint par client, section 3) : chaque requête qui lit ou écrit un `employe`, un `bulletin` ou un `import` doit alors filtrer par `id_entreprise_cliente`, pas seulement par identifiant de ligne — sinon changer un ID dans l'URL ou la requête expose les données d'un client à quelqu'un qui ne devrait voir qu'un autre.
- Aucune route ne doit permettre de récupérer le bulletin PDF d'un autre employé par simple changement d'identifiant dans l'URL (vérifier l'appartenance avant de servir le fichier, à chaque requête).
- Les numéros WhatsApp et emails sont des données personnelles : ne jamais les faire transiter par un paramètre d'URL ni les logger en clair.
- Le fichier Excel source reste l'original de l'utilisateur : le lire, ne jamais l'écraser ; conserver une copie dans l'historique d'import pour pouvoir rejouer ou auditer un chargement.

---

## 9. Comment répondre sur ce projet

- Avant toute implémentation, vérifier l'état réel du dossier (section 0) — ne pas scaffolder en double si une partie existe déjà.
- Rappeler le principe de la section 1 si une demande implique, même indirectement, de recalculer une cotisation ou un impôt.
- Garder en tête les deux niveaux du système : l'en-tête du bulletin (logo, NUI, CNPS) est **toujours ITM Cameroon, fixe** (section 2) ; l'« entreprise cliente » (section 3) n'est qu'une étiquette d'organisation interne qui ne doit jamais fuiter sur le PDF ni être confondue avec l'identité d'ITM Cameroon.
- Donner du code complet et exécutable, jamais des fragments à compléter.
- Signaler les compromis (ex. : mot de passe sur le PDF WhatsApp, délai d'approbation du modèle Meta) plutôt que de les passer sous silence.
- Pour tout point qui touche au droit du travail camerounais ou à la valeur légale du bulletin numérique, dire explicitement que c'est à faire valider par l'entreprise ou un conseil juridique local — ne jamais trancher à la place de l'utilisateur.