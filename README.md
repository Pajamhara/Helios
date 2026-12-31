# ☀ Helios

Application de bureau **locale** (Windows, macOS, Linux) pour suivre sa **musculation** et son **alimentation** jour après jour. Tout reste sur ton ordinateur : aucun compte, aucun serveur.

Elle fait partie de la même famille que Constellation, Astra, Atlas, Zenith, Orion et Vega : même interface, même barre latérale, même mise à jour automatique. Seule la couleur change : un **cyan** vif.

## Fonctionnalités (v1)

- **Programmes de musculation** : une liste d'exercices avec, pour chacun, le groupe musculaire, les séries, les répétitions, la charge, le repos et la **durée** (estimée automatiquement si tu ne la renseignes pas : séries × (45 s d'effort + repos)). La durée totale du programme est calculée. Dupliquer, réorganiser, modifier.
- **Fiche d'exercice** (page **Exercices**, ou un clic sur la vignette d'un exercice dans un programme ou dans le journal) : jusqu'à **8 images ou GIF animés** par exercice (sélection de fichiers, glisser-déposer ou copier-coller), une **description** (position de départ, mouvement, erreurs à éviter), le groupe musculaire, les programmes qui l'utilisent et l'**historique de tes dernières charges** avec ton record. La première image sert de couverture. Les images sont redimensionnées automatiquement (les GIF animés sont conservés tels quels) ; elles sont reliées au **nom** de l'exercice (sans tenir compte des accents ni des majuscules), donc une même fiche sert à tous tes programmes et à toutes tes séances. Tu peux aussi créer la fiche d'un exercice avant de l'ajouter à un programme.
- **Repas** : des recettes composées d'**ingrédients** (en grammes) avec leurs **apports** calculés en direct : calories, protéines, glucides, lipides, au total et **par portion**.
- **Aliments** : 25 aliments courants proposés au premier lancement (valeurs indicatives pour 100 g, modifiables), plus les tiens. Les calories sont calculées si tu les laisses vides (4 × protéines + 4 × glucides + 9 × lipides).
- **Journal quotidien** (un jour à la fois, navigation par flèches ou par date) :
  - **entraînement** : démarre une séance depuis un programme (les exercices sont copiés) ou une séance libre ; coche chaque exercice, ajuste séries, répétitions, charge et durée *sans toucher au programme*, termine la séance (durée réelle) ;
  - **repas** par moment de la journée (petit-déjeuner, déjeuner, collation, dîner) : ajoute un repas enregistré (× portions), un aliment en grammes ou une saisie libre ; « reprendre les repas de la veille » en un clic. Les apports sont **figés à l'enregistrement** : modifier un aliment plus tard ne change pas l'historique.
- **Tableau de bord** : calories et macronutriments du jour face à tes objectifs, séance du jour, séances de la semaine (lundi à dimanche), **série de jours suivis**.
- **Statistiques** sur 7, 30 ou 90 jours : calories et protéines par jour (avec ligne d'objectif), séances par semaine, répartition des calories entre protéines, glucides et lipides, séries par groupe musculaire.
- **Réglages** : objectifs quotidiens (calories, protéines, glucides, lipides) et nombre de séances par semaine, avec une vérification de cohérence des macronutriments.
- Thème sombre et clair, sauvegarde et restauration de la base, icône dans la zone de notification, **lancement au démarrage de l'ordinateur** (menu de l'icône), **mise à jour automatique** avec une fenêtre aux couleurs de l'application.

## Comment ça calcule

- Apports d'un ingrédient : quantité ÷ 100 × valeurs pour 100 g. Repas : somme des ingrédients ; par portion : total ÷ nombre de portions de la recette.
- Une séance **terminée** sans exercice coché compte tous ses exercices comme faits (la durée prévue est utilisée). Avec des exercices cochés, la durée proposée est celle de ces exercices ; tu peux la corriger.
- La **série** compte les jours consécutifs où tu as enregistré au moins un repas ou terminé une séance. La journée en cours sans rien d'enregistré ne casse pas la série.
- Les moyennes de calories et de macronutriments ne portent que sur les jours où tu as suivi tes repas.

## Installation (développement)

Prérequis : [Node.js 22+](https://nodejs.org).

```bash
npm install
npm start
```

## Données

| Fichier | Contenu |
|---|---|
| `%APPDATA%/Helios/helios.db` (Windows), `~/Library/Application Support/Helios/` (macOS), `~/.config/Helios/` (Linux) | la base SQLite : aliments, repas, programmes, séances, journal, objectifs |
| `photos/` (même dossier) | les images des exercices (JPEG, GIF et miniatures) |
| `config.json` (même dossier) | thème, taille de la fenêtre, fermeture dans la zone de notification |

Le bouton **Sauvegarder** crée un fichier `.zip` qui contient la base **et les images** ; **Restaurer** remplace les données (Helios redémarre) et accepte aussi les anciennes sauvegardes `.db` (sans images).

## Publier une version

Rien à modifier dans `package.json` : **la version est déduite du tag**.

```bash
git tag v1.0.0
git push origin v1.0.0
```

(ou crée une release depuis l'interface GitHub). Le workflow `.github/workflows/release.yml` construit Windows, macOS et Linux en parallèle.

| Système | Fichiers |
|---|---|
| Windows | `.exe` (installeur, x64) et `.msi` (x64) |
| macOS | `.dmg` (Intel x64 et Apple Silicon arm64) |
| Linux | `.AppImage`, `.deb` et `.rpm` (x64) |

Les `*.blockmap` permettent des mises à jour différentielles et les `latest*.yml` indiquent la dernière version : ne pas les supprimer. Les nouveautés de la fenêtre de mise à jour viennent de la description de la release.

- **macOS** : application non signée. Premier lancement : clic droit, Ouvrir ; si macOS affiche « endommagée » : `xattr -cr /Applications/Helios.app`. Pas de mise à jour automatique : Helios ouvre la page de la release.
- **Windows** : les `.msi` ne gèrent pas les mises à jour automatiques ; l'exécutable n'est pas signé (avertissement SmartScreen possible).
- **Linux** : la fermeture en arrière-plan est désactivée par défaut.
- Si un job macOS échoue avec « The job was not acquired by Runner », c'est une saturation de GitHub : relance-le (*Re-run failed jobs*).

## Personnaliser les couleurs

Toute la palette est dans `src/renderer/styles/theme.css` (sombre et clair), y compris les couleurs des macronutriments. La liste des groupes musculaires et les aliments proposés au départ sont dans `src/main/db.js`.

## Idées pour la suite

Suivi du poids et des mensurations, courbe de progression des charges par exercice, minuteur de repos, scan de codes-barres, import depuis un tableur, rappels de séance, hydratation.

## Licence

MIT
