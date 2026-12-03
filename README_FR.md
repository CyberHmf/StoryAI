<p align="center">
  <img src="public/logo.png" alt="Logo StoryAI" width="110" />
</p>

<h1 align="center">StoryAI</h1>

<p align="center">
  <strong>Un studio de roleplay et de narration interactive auto-hébergé, avec contrôle strict des tokens.</strong><br/>
  Vos propres clés API. Aucun GPU requis. Vos histoires restent sur votre serveur.
</p>

<p align="center">
  <a href="https://github.com/CyberHmf/StoryAI/actions/workflows/ci.yml"><img src="https://github.com/CyberHmf/StoryAI/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <img src="https://img.shields.io/badge/licence-Apache--2.0-blue" alt="Licence Apache-2.0" />
  <img src="https://img.shields.io/badge/auto--h%C3%A9berg%C3%A9-Docker-2496ED" alt="Docker" />
</p>

<p align="center">
  <a href="README.md">🇬🇧 English</a> · 🇫🇷 Français
</p>

<p align="center">
  <img src="docs/demo-fr.gif" alt="Démo StoryAI" width="860" />
</p>

---

## Pourquoi StoryAI ?

Beaucoup d'interfaces de roleplay supposent un modèle local sur un GPU hors de prix, ou font fondre vos crédits API en renvoyant un énorme contexte à chaque message. StoryAI propose un **studio soigné et immersif au-dessus des API cloud (OpenRouter, Groq, NanoGPT, Gemini)** avec un **budget de tokens maîtrisé et visible**.

Inspiré de SillyTavern, JanitorAI et SerenePub, avec un assistant guidé et un générateur de scénario One-Shot pour jouer en quelques minutes.

> **Mono-utilisateur par conception.** StoryAI est un serveur personnel : une instance, une bibliothèque de personnages et d'histoires (protégeable par `AUTH_TOKEN`), accessible depuis tous vos appareils. Il n'y a **pas** de comptes multi-utilisateurs.

## Fonctionnalités

### Fournisseurs & modèles
- **Texte (LLM)** : OpenRouter, Groq, NanoGPT et Gemini.
- **Auto-découverte** dès la saisie d'une clé : outils, vision, thinking/raisonnement, taille de contexte, niveau de tarification (dont modèles inclus dans l'abonnement NanoGPT).
- **Modèle par tâche** : un modèle principal pour le **Roleplay**, un autre (plus rapide ou économique) pour la **Mémoire & Analyse de scène**.
- **Moteurs d'images** : NanoGPT (`qwen-image`, Flux, Kontext…), OpenRouter et Gemini multimodal, avec persistance faciale **jusqu'à 3 acteurs** (personnages du salon + votre Persona).
- **Recadrage facial automatique** (512×512) avant chaque génération img2img : pas de contamination par les anciens décors, envois plus légers.

### Assistant guidé & générateur One-Shot
Un assistant en 4 étapes : **1)** clés & modèles → **2)** création IA One-Shot → **3)** validation & retouche → **4)** votre Persona.
À partir d'un court pitch et de directives optionnelles par personnage (1 à 3), il génère le **monde + lorebooks**, le **casting** (portraits IA optionnels), le **salon**, le **narrateur** et les **jauges RPG**. Vous pouvez aussi passer l'IA et démarrer d'un atelier vierge ou de la démo Néo-Paris. Le générateur reste accessible via **Salons → Scénario IA**.

### Roleplay immersif
- **Salons solo ou groupe** (3 personnages max) : choisissez qui parle en cliquant sur un portrait, en le citant, ou laissez le mode auto décider.
- **6 thèmes visuels** par histoire : Studio Neutre, Dark World, Sensualité, Fantastique, Épique & Historique, Néo & Polar.
- **Apartés privés** avec chaque personnage, variantes (swipes), édition des messages, lightbox d'illustrations, actions rapides (*action*, « dialogue », idées de réponse, continuer avec l'IA, illustrer la scène).
- Affichage *Scène large* ou *Compact*, dialogues colorés par personnage.

### Maîtrise des tokens & de la mémoire
- **Fenêtre glissante** de messages récents (**4 à 24**, par pas de 2) avec **estimation en direct du budget du prochain appel** (fiche personnage, persona, mémoire, lorebooks déclenchés, historique).
- **Base narrative statique** + **mémoire à moyen terme** compactable par IA.
- **Lorebooks déclenchés par mots-clés** : les entrées du monde ne sont injectées que si elles sont pertinentes.
- **Narrateur & jauges dynamiques à 0 token** : des compteurs de mots-clés pilotent jauges et paliers qui déclenchent des directives cachées.
- **Graphe relationnel & fiches d'état en direct** (humeur, lieu, affinité, secrets, inventaire).

### Auto-hébergement & données
- Toutes les données sont dans `data/` sur **votre** serveur (`app_state.json`, `images/`, `keys.json`) : elles survivent aux redémarrages et sont partagées par tous les appareils qui ouvrent la même URL (PC ↔ smartphone, PWA).
- **Export / Import JSON** sans aucun secret.
- Bouton **Reset Scénario** pour repartir de l'intrigue de départ (Aria Vex, Kaelen Voss, Néo-Paris 2188) sans perdre clés, modèles ni Persona.

## Modèle de sécurité (à lire)

- Les clés API se saisissent dans l'interface et sont stockées **côté serveur** dans `data/keys.json` (permissions `0600`). Elles ne sont **ni** dans le navigateur **ni** dans les exports. **Le fichier n'est pas chiffré** : quiconque accède au disque du serveur peut le lire.
- Définissez **`AUTH_TOKEN`** pour protéger l'interface et toutes les routes `/api/*` (cookie de session signé, `HttpOnly`). **Faites-le avant d'exposer StoryAI hors de votre machine.**
- Limitation de débit sur l'authentification et les routes d'API, validation SSRF des URLs d'images externes, en-têtes `nosniff`.
- Le `docker-compose.yml` fourni n'écoute que sur `127.0.0.1`. Placez un reverse proxy HTTPS devant si vous le publiez.
- Ce que vous générez est envoyé au fournisseur LLM **que vous choisissez**, selon ses conditions. Vous êtes responsable des contenus générés et du respect des règles de vos fournisseurs et des lois locales.

## Démarrage rapide

### Docker (recommandé)

```bash
git clone https://github.com/CyberHmf/StoryAI.git
cd StoryAI
cp .env.example .env        # optionnel : changer PORT, définir AUTH_TOKEN
docker compose up -d --build
```

Ouvrez **http://localhost:2568**. L'assistant de premier lancement demande vos clés API. Vos données sont conservées dans `./data`.

D'autres conteneurs tournent déjà ? Utilisez un nom de projet dédié pour éviter les collisions : `docker compose -p storyai up -d --build`. Pour changer le port, modifiez `PORT` dans `.env`. Pour rejoindre un réseau Docker existant ou exposer sur votre LAN, créez un `docker-compose.override.yml` local (ignoré par git).

### Node.js

Prérequis : **Node.js 20+** (22 recommandé).

```bash
git clone https://github.com/CyberHmf/StoryAI.git
cd StoryAI
npm install
npm run dev
```

Ouvrez **http://localhost:2568** (ou `http://localhost:3000` si `PORT` n'est pas défini).

Build de production : `npm run build && NODE_ENV=production npm start`.

## Configuration

| Variable | Défaut | Description |
| :--- | :--- | :--- |
| `PORT` | `2568` | Port hôte (Docker) / port d'écoute (Node) |
| `APP_URL` | – | URL locale ou publique de l'application |
| `AUTH_TOKEN` | – | Jeton optionnel protégeant l'interface et `/api/*` |

Les clés API des fournisseurs **ne sont pas** des variables d'environnement : saisissez-les dans l'application.

## Scripts

| Commande | Description |
| :--- | :--- |
| `npm run dev` | Serveur Express + Vite en développement |
| `npm run build` | Build frontend de production dans `dist/` |
| `npm run lint` | Vérification TypeScript (`tsc --noEmit`) |

## Stack technique

React 19 · Vite · Tailwind CSS 4 · TypeScript · Express · PWA.

## Développé avec l'aide de l'IA

StoryAI a été conçu par un développeur de 20 ans d'expérience, qui s'est appuyé sur des outils d'IA (Google AI Studio) pour aller plus vite, puis a relu, testé et durci le résultat à la main. Issues et pull requests bienvenues.

## Feuille de route

- Interface en anglais
- Coffre de clés chiffré au repos
- Davantage de fournisseurs

Des idées ? Ouvrez une [Discussion](https://github.com/CyberHmf/StoryAI/discussions).

## Licence

[Apache License 2.0](LICENSE)
