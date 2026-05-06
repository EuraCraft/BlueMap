# EuraBoard BlueMap Addon

Ce module transforme BlueMap en **moteur de carte embarquable** pour **EuraBoard**.

> Documentation opérationnelle à jour : [INTEGRATION.md](/Users/tristan_chass/Desktop/Dev/BlueMap/addons/euraboard/INTEGRATION.md)

Le point important est le suivant :

- **BlueMap** reste responsable du rendu 2D/3D, de la navigation et des interactions spatiales de base
- **EuraBoard** reste responsable de l’UX, des fiches, des filtres, de la logique métier et des permissions

Autrement dit :

**BlueMap affiche la ville. EuraBoard pilote l’expérience.**

---

## 1. Objectif du module

Ce module existe pour résoudre trois problèmes :

1. utiliser BlueMap dans une application externe sans subir son UX par défaut
2. projeter des objets métier EuraBoard sur la carte
3. transformer un clic carte BlueMap en action applicative EuraBoard

Le résultat attendu est une intégration où :

- l’utilisateur ouvre la carte depuis EuraBoard
- BlueMap affiche Greenfield / le monde Minecraft
- certaines zones ou bâtiments deviennent interactifs
- un clic ouvre une fiche EuraBoard, pas une logique métier BlueMap

---

## 2. Ce que fournit ce module

Le module contient quatre briques principales.

### Addon backend BlueMap

Fichier :
- [EuraBoardAddon.java](/Users/tristan_chass/Desktop/Dev/BlueMap/addons/euraboard/src/main/java/de/bluecolored/bluemap/addons/euraboard/EuraBoardAddon.java)

Rôle :
- s’attacher à l’API BlueMap au démarrage
- récupérer le `webroot`
- copier les assets du module dans `addons/euraboard/`
- enregistrer automatiquement le bridge JS/CSS dans la webapp BlueMap

### Bridge frontend EuraBoard

Fichier :
- [euraboard-bridge.js](/Users/tristan_chass/Desktop/Dev/BlueMap/addons/euraboard/src/main/resources/web/euraboard-bridge.js)

Rôle :
- écouter les événements BlueMap
- charger les données métier de test
- dessiner des propriétés sur la carte
- émettre des événements vers la webapp hôte
- recevoir des commandes depuis la webapp hôte

### Style visuel des couches métier

Fichier :
- [euraboard-map.css](/Users/tristan_chass/Desktop/Dev/BlueMap/addons/euraboard/src/main/resources/web/euraboard-map.css)

Rôle :
- styliser les labels et repères immobiliers
- rendre la couche lisible dans un contexte “app métier”

### Host de démonstration

Fichiers :
- [demo-host.html](/Users/tristan_chass/Desktop/Dev/BlueMap/addons/euraboard/src/main/resources/web/demo-host.html)
- [demo-host.js](/Users/tristan_chass/Desktop/Dev/BlueMap/addons/euraboard/src/main/resources/web/demo-host.js)
- [demo-host.css](/Users/tristan_chass/Desktop/Dev/BlueMap/addons/euraboard/src/main/resources/web/demo-host.css)

Rôle :
- montrer comment une app externe peut embarquer BlueMap
- écouter les événements métier
- ouvrir une fiche latérale au clic

---

## 3. Architecture recommandée

L’architecture cible est la suivante :

1. **Minecraft + BlueMap**
   - BlueMap lit le monde
   - BlueMap génère et sert la carte web

2. **Addon EuraBoard**
   - enregistre le bridge JS/CSS
   - prépare les assets d’intégration

3. **Bridge frontend**
   - traduit BlueMap -> EuraBoard
   - charge les données métier
   - dessine les couches interactives

4. **EuraBoard**
   - embarque BlueMap
   - reçoit les événements
   - ouvre les fiches et les panneaux métier

Le module supporte deux modes d’utilisation :

- **mode addon BlueMap** : recommandé pour un déploiement propre
- **mode assets webapp seulement** : pratique pour du développement local rapide

---

## 4. Prérequis

### Compatibilité Java

Le module `:addons:euraboard` compile en **Java 17**.

Cela signifie :

- compatible avec un environnement **Minecraft 1.20.x**
- pas besoin de Java 25 pour builder cet addon

Important :

- cela concerne **l’addon EuraBoard**
- cela **ne rétrograde pas automatiquement tout BlueMap**
- si tu veux reconstruire tout BlueMap, la branche et les dépendances BlueMap doivent elles-mêmes être compatibles avec ta cible

### Compatibilité BlueMap

Ce README suppose que tu es sur une branche BlueMap adaptée à ton usage, par exemple `mc1.20` si tu cibles Minecraft 1.20.x.

### Prérequis système

- Java 17
- un environnement capable d’exécuter Gradle
- un `webroot` BlueMap fonctionnel
- idéalement un accès réseau si le wrapper Gradle doit télécharger sa distribution

---

## 5. Installation

### Option 0 — Build unifié BlueMap + EuraBoard

Si tu veux une sortie propre avec **tout au même endroit**, utilise la release unifiée.

Commande :

```sh
./gradlew unifiedRelease
```

Si `~/.gradle` pose problème :

```sh
GRADLE_USER_HOME=/private/tmp/bluemap-gradle ./gradlew unifiedRelease
```

La sortie finale est dans :

- `build/release/bluemap-<version>/`

Cette arborescence contient :

- `artifacts/`
  - les jars BlueMap de plateforme avec des noms stables :
    - `bluemap-cli.jar`
    - `bluemap-fabric.jar`
    - `bluemap-forge.jar`
- `webapp/`
  - `bluemap-webapp.zip`
- `addons/`
  - `bluemap-euraboard-addon.jar`
- `integration/`
  - `euraboard-demo-host.zip`
- `examples/euraboard/`
  - les fichiers d’exemple `euraboard.config.json` et `properties.json`
- `RELEASE.txt`
  - le manifeste de livraison et les notes d’installation

Les fichiers versionnés restent aussi disponibles dans :

- `build/release/`

Le bundle final sert à l’installation.  
La racine `build/release/` sert à l’archivage/versioning.

Si tu veux seulement générer tous les artifacts sans assembler le dossier final :

```sh
./gradlew releaseAll
```

### Option A — Installation propre via l’addon BlueMap

C’est l’option recommandée.

#### Étape 1 — Builder l’addon

Commande :

```sh
./gradlew :addons:euraboard:build
```

Si `~/.gradle` pose problème :

```sh
GRADLE_USER_HOME=/private/tmp/bluemap-gradle ./gradlew :addons:euraboard:build
```

#### Étape 2 — Préparer le jar à déployer

Commande :

```sh
./gradlew :addons:euraboard:stageAddonJar
```

Le jar est copié dans :

- `addons/euraboard/build/euraboard-addon/`

Si tu passes par la release unifiée, utilise plutôt :

- `build/release/bluemap-<version>/addons/bluemap-euraboard-addon.jar`

#### Étape 3 — Installer le jar côté BlueMap

Copier le jar généré dans le dossier `config/packs/` utilisé par BlueMap.

Le principe côté BlueMap est :

- BlueMap charge les addons depuis `config/packs/*.jar`
- sur cette branche, **le même dossier** `config/packs/` est aussi scanné comme source de pack roots / resources packs
- au démarrage, `EuraBoardAddon` copie ses assets dans le `webroot`
- il enregistre automatiquement le bridge JS et le CSS dans les settings de la webapp

Conséquence pratique :

- le jar addon va bien dans `config/packs/`
- mais ce dossier n’est pas “addons only”
- garde un nom explicite comme `bluemap-<version>-euraboard-addon.jar`
- évite d’y déposer des fichiers arbitraires non liés au runtime BlueMap

#### Étape 4 — Redémarrer ou recharger BlueMap

Après chargement :

- le bridge est disponible dans `addons/euraboard/`
- les styles sont enregistrés
- la webapp BlueMap peut être embarquée par EuraBoard

---

### Option B — Installation rapide par assets webapp

Cette option est pratique pour prototyper sans passer par le jar addon.

#### Étape 1 — Synchroniser les assets publics

Commande :

```sh
./gradlew :addons:euraboard:syncWebappPublicAssets
```

Cela copie les fichiers de :

- `addons/euraboard/src/main/resources/web/`

vers :

- `common/webapp/public/addons/euraboard/`

#### Étape 2 — Déclarer les assets dans `webapp.conf`

Exemple :

```hocon
embedded-mode: true
disable-hash-update: true
disable-popup-marker: true
load-player-markers: false
hide-map-menu: true
hide-players-menu: true
hide-settings-menu: true
hide-info-menu: true
scripts: [
  "addons/euraboard/euraboard-bridge.js"
]
styles: [
  "addons/euraboard/euraboard-map.css"
]
```

Cette option est bien pour :

- développement frontend
- test rapide
- validation du contrat d’intégration avec EuraBoard

Elle est moins propre qu’un vrai déploiement par addon.

---

## 6. Mise en route

### Démarrage minimal

Une mise en route simple se fait ainsi :

1. BlueMap fonctionne déjà et sert une carte
2. le bridge EuraBoard est chargé par `scripts`
3. le style EuraBoard est chargé par `styles`
4. l’app hôte EuraBoard embarque BlueMap

Quand BlueMap est prêt, le bridge émet :

- `euraboard:bluemap.ready`

Puis, lorsqu’une map change :

- `euraboard:bluemap.map.changed`

Puis, quand l’utilisateur interagit :

- `euraboard:map-interaction`

### Démo locale

Le host de démonstration est prévu pour montrer le flux complet.

Fichier :
- `addons/euraboard/demo-host.html`

Utilisation :

1. servir la webapp BlueMap avec le bridge et le CSS actifs
2. ouvrir `addons/euraboard/demo-host.html`
3. cliquer sur une propriété
4. vérifier qu’une fiche latérale s’ouvre dans le host

---

## 7. Intégration dans EuraBoard

### Principe

L’intégration recommandée dans EuraBoard est un **mode composant embarqué**.

En pratique :

- EuraBoard possède la page
- BlueMap vit dans un container ou une `iframe`
- EuraBoard contrôle tout le shell autour
- EuraBoard écoute les événements métier émis par le bridge

### Intégration la plus simple : `iframe`

Exemple :

```html
<iframe
  id="bluemap-frame"
  src="https://map.example.com/"
  title="BlueMap"
></iframe>
```

Cette approche est recommandée au démarrage car :

- simple à mettre en place
- isolation claire
- peu de couplage

### Flux d’événements conseillé

Le bridge émet des événements locaux et des `postMessage`.

Événements importants :

- `euraboard:bluemap.ready`
- `euraboard:bluemap.map.changed`
- `euraboard:bluemap.view.changed`
- `euraboard:map-interaction`

Exemple côté EuraBoard :

```js
window.addEventListener("message", event => {
  const message = event.data;
  if (!message || message.type !== "euraboard:map-interaction") return;

  const { entityId, entityType, payload } = message.detail;
  openPropertyDrawer({ entityId, entityType, payload });
});
```

### Commandes EuraBoard -> BlueMap

L’app hôte peut commander BlueMap via `postMessage`.

Exemple :

```js
frame.contentWindow.postMessage({
  type: "euraboard:bluemap.command",
  command: "setView",
  view: "flat"
}, "*");
```

Commandes actuellement supportées :

- `setView`
- `focusMarker`
- `setLayerVisibility`
- `flyTo`

### Exemple de commandes

Basculer en vue 2D :

```js
frame.contentWindow.postMessage({
  type: "euraboard:bluemap.command",
  command: "setView",
  view: "flat"
}, "*");
```

Masquer une couche :

```js
frame.contentWindow.postMessage({
  type: "euraboard:bluemap.command",
  command: "setLayerVisibility",
  layerId: "euraboard-property-labels",
  visible: false
}, "*");
```

Zoomer sur un marker :

```js
frame.contentWindow.postMessage({
  type: "euraboard:bluemap.command",
  command: "focusMarker",
  markerId: "property-city-hall"
}, "*");
```

---

## 8. Données métier : format attendu

Le bridge lit une config :

- [euraboard.config.json](/Users/tristan_chass/Desktop/Dev/BlueMap/addons/euraboard/src/main/resources/web/euraboard.config.json)

et un dataset :

- [properties.json](/Users/tristan_chass/Desktop/Dev/BlueMap/addons/euraboard/src/main/resources/web/properties.json)

Par défaut, la config ressemble à :

```json
{
  "propertiesUrl": "addons/euraboard/properties.json"
}
```

Tu peux :

- générer ce fichier côté backend EuraBoard
- ou pointer `propertiesUrl` vers un endpoint HTTP

### Structure d’une propriété

Exemple minimal :

```json
{
  "id": "property-city-hall",
  "entityId": "property-city-hall",
  "entityType": "property",
  "mapId": "world",
  "label": "City Hall",
  "position": { "x": 0, "y": 74, "z": 0 }
}
```

### Géométries supportées

#### `html`

Repère ponctuel simple.

#### `shape`

Zone 2D cliquable.

Exemple :

```json
{
  "geometry": {
    "kind": "shape",
    "position": { "x": 0, "y": 0, "z": 0 },
    "shapeY": 74,
    "shape": [
      { "x": -8, "z": -6 },
      { "x": 8, "z": -6 },
      { "x": 8, "z": 6 },
      { "x": -8, "z": 6 }
    ]
  }
}
```

#### `extrude`

Volume extrudé, utile pour faire ressortir un bâtiment ou une parcelle.

Exemple :

```json
{
  "geometry": {
    "kind": "extrude",
    "position": { "x": 0, "y": 0, "z": 0 },
    "shapeMinY": 66,
    "shapeMaxY": 74,
    "shape": [
      { "x": -8, "z": -6 },
      { "x": 8, "z": -6 },
      { "x": 8, "z": 6 },
      { "x": -8, "z": 6 }
    ]
  }
}
```

### Champs métier utiles

Exemples de champs pertinents pour EuraBoard :

- `id`
- `entityId`
- `entityType`
- `mapId`
- `label`
- `description`
- `price`
- `color`
- `position`
- `labelAnchor`
- `geometry`

---

## 9. Workflow recommandé avec EuraBoard

Le workflow conseillé est :

1. EuraBoard génère ou expose les propriétés
2. le bridge charge ces données
3. BlueMap dessine les zones / volumes / labels
4. l’utilisateur clique
5. le bridge envoie `euraboard:map-interaction`
6. EuraBoard ouvre sa fiche immobilière

Ce que BlueMap doit faire :

- afficher
- naviguer
- détecter

Ce que BlueMap ne doit pas faire :

- contenir la logique métier
- rendre les fiches
- décider des permissions

---

## 10. Commandes Gradle

Le module expose ces tâches :

- `:releaseAll`
- `:assembleReleaseBundle`
- `:writeReleaseBundleManifest`
- `:unifiedRelease`
- `:addons:euraboard:build`
- `:addons:euraboard:jar`
- `:addons:euraboard:release`
- `:addons:euraboard:releaseDemoHost`
- `:addons:euraboard:stageAddonJar`
- `:addons:euraboard:syncWebappPublicAssets`
- `:addons:euraboard:packageDemoHost`

### Build unifié complet

```sh
./gradlew unifiedRelease
```

Sortie :

- `build/release/bluemap-<version>/`

### Générer tous les artifacts sans le bundle final

```sh
./gradlew releaseAll
```

Sortie intermédiaire :

- `build/release/`

Contenu attendu :

- `bluemap-<version>-fabric.jar`
- `bluemap-<version>-forge.jar`
- `bluemap-<version>-cli.jar`
- `bluemap-<version>-webapp.zip`
- `bluemap-<version>-euraboard-addon.jar`
- `bluemap-<version>-euraboard-demo-host.zip`

### Build de l’addon

```sh
./gradlew :addons:euraboard:build
```

Si `~/.gradle` n’est pas utilisable :

```sh
GRADLE_USER_HOME=/private/tmp/bluemap-gradle ./gradlew :addons:euraboard:build
```

### Préparer le jar à installer

```sh
./gradlew :addons:euraboard:stageAddonJar
```

Sortie :

- `addons/euraboard/build/euraboard-addon/`

### Copier seulement le jar addon dans la release racine

```sh
./gradlew :addons:euraboard:release
```

Sortie :

- `build/release/bluemap-<version>-euraboard-addon.jar`

### Copier le host de démonstration dans la release racine

```sh
./gradlew :addons:euraboard:releaseDemoHost
```

Sortie :

- `build/release/bluemap-<version>-euraboard-demo-host.zip`

### Synchroniser les assets publics webapp

```sh
./gradlew :addons:euraboard:syncWebappPublicAssets
```

### Packager le host de démonstration

```sh
./gradlew :addons:euraboard:packageDemoHost
```

### Mode addon autonome

Si le build inclus `./api` est absent, le repo est configuré pour ne builder que l’addon EuraBoard par défaut.

Si tu veux forcer le build complet BlueMap après avoir restauré `api` :

```sh
./gradlew -Pbluemap.fullBuild=true <task>
```

---

## 11. Mise en production

Pour une intégration propre dans EuraBoard :

1. utiliser le **jar addon**
2. laisser l’addon copier et enregistrer les assets web
3. pointer `propertiesUrl` vers un endpoint EuraBoard réel
4. garder BlueMap en `embedded-mode`
5. désactiver les menus/features BlueMap non pertinentes

Bon réglage de base :

```hocon
embedded-mode: true
disable-hash-update: true
disable-popup-marker: true
load-player-markers: false
hide-map-menu: true
hide-players-menu: true
hide-settings-menu: true
hide-info-menu: true
```

---

## 12. Débogage

### Le host affiche la carte mais aucune fiche ne s’ouvre

Vérifier :

- que le bridge JS est bien chargé
- que `euraboard:map-interaction` est bien émis
- que l’app hôte écoute `window.message`
- que `entityId` existe dans le payload

### Les propriétés n’apparaissent pas

Vérifier :

- `propertiesUrl`
- le format JSON
- le `mapId`
- la géométrie choisie
- les coordonnées

### Le build Gradle échoue

Vérifier :

- Java 17 pour l’addon
- accès réseau au wrapper Gradle
- mode addon autonome si `api` n’est pas disponible

### Les menus BlueMap restent visibles

Vérifier :

- `embedded-mode: true`
- les flags `hide-*`
- que la bonne `settings.json` est bien régénérée

---

## 13. Limites actuelles

Le module est déjà exploitable pour un POC et une première intégration, mais il a encore des limites :

- la projection métier est encore pilotée majoritairement par le bridge JS
- la source de données par défaut est un JSON statique
- il n’y a pas encore de synchronisation robuste backend EuraBoard -> BlueMap
- les couches métier sont pour l’instant surtout orientées immobilier

---

## 14. Prochaine étape recommandée

La suite propre pour une intégration sérieuse dans EuraBoard est :

1. remplacer `properties.json` par un vrai endpoint EuraBoard
2. stabiliser le schéma de données métier
3. ajouter territoires / gangs / événements
4. déplacer progressivement la projection métier vers le backend addon si nécessaire

En résumé :

**ce module te donne déjà la passerelle entre BlueMap et EuraBoard ; la prochaine étape consiste à brancher les vraies données produit.**
