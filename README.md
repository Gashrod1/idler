# Idler IA

Jeu idler/incrémental sur le thème de l'intelligence artificielle : puissance de calcul, niveaux d'intelligence, et un nouveau modèle d'IA par couche de rebirth. Inspiré de la progression des jeux à très grands nombres.

Jouable sur https://idler.gashrod.lol. Cible à terme : application de bureau (Tauri) pour Steam.

## Lancer en local

Pas de build : HTML + JS.

```bash
python3 -m http.server -d src 8000
```

Puis ouvrir http://localhost:8000.

Tests de la logique (Node 20+) :

```bash
node --test 'tests/**/*.test.mjs'
```

## Structure

- `src/core.js` : logique pure du jeu, sans DOM (testable sous Node). Les grandeurs qui peuvent dépasser 1e308 sont des `Decimal`.
- `src/lib/break_infinity.min.js` : bibliothèque de grands nombres (break_infinity.js 2.2.0, MIT), chargée avant `core.js`.
- `tools/sim.mjs` : joueur automatique qui mesure le rythme (`node tools/sim.mjs 4 --log`). `tests/rythme.test.mjs` vérifie que les jalons restent dans leur fourchette.
- `src/index.html` : interface, rendu et sauvegarde.
- `tests/` : tests `node --test`.
- `deploy/` : conteneur web du VPS (`docker-compose.yml`, `site.conf`) et bloc du reverse proxy (`proxy-idler.conf`).

## Git flow

- `main` : ce qui est en ligne. Chaque merge déclenche un déploiement.
- `develop` : intégration du travail en cours.
- `feature/<nom>` : une branche par fonctionnalité, partie de `develop`, fusionnée dans `develop` par PR.
- Release : PR `develop` → `main`. `hotfix/<nom>` part de `main` et revient dans `main` et `develop`.

Commits courts et réguliers, au présent (« Ajoute la couche Distillation »).

## CI/CD (GitHub Actions)

- `ci.yml` : tests sur chaque PR vers `main`/`develop` et chaque push sur `develop` ou `feature/**`.
- `deploy.yml` : au push sur `main`, tests puis rsync de `src/` vers `ubuntu@51.210.150.192:~/sites/idler/www`.

## Hébergement sur le VPS

- `~/sites/idler` contient `docker-compose.yml` et `site.conf` (copies de `deploy/`) : un conteneur `idler-web` (nginx:alpine) sert `www/` sur `172.17.0.1:8801`.
- Le reverse proxy partagé `wc-predictor-nginx-1` (`~/sites/wc-predictor/nginx/nginx.conf`) termine le HTTPS pour idler.gashrod.lol et renvoie vers ce port. Le bloc ajouté est dans `deploy/proxy-idler.conf`.
- Certificat Let's Encrypt obtenu par le conteneur certbot de wc-predictor, qui le renouvelle tout seul.

Secrets à définir dans le dépôt (environnement `production`) :

- `DEPLOY_SSH_KEY` : clé privée dédiée au déploiement (sa clé publique va dans `~/.ssh/authorized_keys` du VPS).
- `DEPLOY_KNOWN_HOSTS` : sortie de `ssh-keyscan 51.210.150.192`.
