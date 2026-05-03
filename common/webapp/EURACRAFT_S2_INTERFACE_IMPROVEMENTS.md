# Euracraft — Plan d'amélioration interface BlueMap (Saison 2)

Ce document liste les améliorations à prioriser pour rendre l'interface BlueMap « prête Saison 2 » pour Euracraft.

## 1) Expérience joueur (priorité P0)

1. **Onboarding 15 secondes**
   - Ajouter une mini aide contextuelle au premier lancement (déplacement, zoom, recherche, filtres de marqueurs).
   - Ajouter un bouton "Revoir le tutoriel" dans les paramètres.

2. **Recherche unifiée et rapide**
   - Barre unique pour joueurs / lieux / marqueurs / coordonnées.
   - Suggestions instantanées + historique local.
   - Raccourci clavier (`/` ou `Ctrl+K`) pour focus immédiat.

3. **Navigation par objectifs de saison**
   - Presets de vues: `Spawn`, `Villes`, `Routes`, `Projets S2`, `Events live`.
   - Boutons d'accès rapide depuis la barre principale.

4. **Partage intelligent**
   - Générer des liens "propres" avec état complet (map, zoom, caméra, couches actives).
   - Bouton copie en un clic + QR code (pour intégration Discord / écran stream).

## 2) Lisibilité & design (priorité P0)

1. **Thème Euracraft S2**
   - Palette de saison (jour/nuit) harmonisée avec branding serveur.
   - Icônes de catégories cohérentes (économie, factions, transport, event).

2. **Hiérarchie visuelle des couches**
   - Réorganiser le menu des marqueurs avec sections: `Essentiel`, `Gameplay`, `Admin`, `Lore`.
   - Masquer par défaut les couches "bruit" et garder seulement l'essentiel au premier chargement.

3. **Contraste & accessibilité**
   - Vérification WCAG AA (textes, boutons, overlays).
   - Mode "fort contraste" activable.

## 3) Mobile d'abord (priorité P0)

1. **Menu mobile simplifié**
   - Réduire le nombre d'actions visibles simultanément.
   - Ajouter un mode "compact" auto sous 768 px.

2. **Gestes fiables**
   - Ajuster sensibilité pan/zoom/rotation pour réduire les conflits de gestes.
   - Feedback visuel discret pendant les interactions tactiles.

3. **Performance sur appareils moyens**
   - Détection automatique d'appareil et profil qualité (`Auto`, `Performance`, `Qualité`).
   - Désactivation auto de certains effets en fps faible.

## 4) Performance & robustesse (priorité P1)

1. **Temps de rendu perçu**
   - Afficher squelette/placeholder pendant chargement des tuiles.
   - Précharger tuiles proches de la caméra au démarrage.

2. **Observabilité front**
   - Mesurer fps, temps de chargement initial, erreurs JS, abandon session.
   - Dashboard hebdo pour suivre l'impact des optimisations S2.

3. **Dégradation élégante**
   - Si WebGL limité: fallback explicite avec message clair + mode dégradé.

## 5) Contenu gameplay S2 (priorité P1)

1. **Couches "live" saison**
   - Couches dédiées: zones de guerre, routes commerciales, claims majeurs, chantiers.
   - Codes couleur temporels (event actif / terminé / à venir).

2. **Timeline d'événements**
   - Panneau latéral "S2 Live" avec événements et recentrage caméra en un clic.

3. **POI enrichis**
   - Fiches POI: image, description courte, statut, propriétaire, liens utiles.

## 6) Internationalisation & communauté (priorité P2)

1. **Qualité FR/EN**
   - Vérifier cohérence terminologique en français (et fallback anglais propre).

2. **Aide intégrée**
   - Section "Comment lire la carte" + FAQ courte pour nouveaux joueurs.

## 7) Sécurité & modération (priorité P2)

1. **Protection vie privée**
   - Clarifier ce qui est affiché en live (positions joueurs selon règles serveur).

2. **Contrôle des couches sensibles**
   - Prévoir des couches réservées staff selon permissions.

## 8) Plan d'exécution recommandé

### Sprint 1 (7 jours)
- Onboarding rapide
- Recherche unifiée
- Presets de vues S2
- Réorganisation couches essentielles
- Optimisations mobile critiques

### Sprint 2 (7 jours)
- Theme Euracraft S2 complet
- Partage intelligent + QR
- Profil qualité auto
- Instrumentation performance

### Sprint 3 (7 jours)
- Timeline S2 Live
- POI enrichis
- Ajustements accessibilité avancés

## 9) KPIs de validation « parfaite pour S2 »

- Temps au premier affichage utile < **2,5 s** sur connexion standard.
- FPS moyen mobile > **35** en navigation classique.
- Taux d'utilisation de la recherche > **40 %** des sessions.
- Taux de rebond < **20 %**.
- Satisfaction joueurs (sondage Discord) > **8/10**.

## 10) Checklist de recette finale

- [ ] UI cohérente desktop/mobile
- [ ] Aucun texte tronqué FR/EN
- [ ] Liens partagés restaurent exactement la vue
- [ ] Couches S2 pertinentes visibles par défaut
- [ ] Pas de drop FPS sévère sur téléphone milieu de gamme
- [ ] Aide débutant accessible en 1 clic
