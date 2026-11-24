<p align="center">
  <img src="public/logo.png" alt="Logo StoryAI" width="110" />
</p>

<h1 align="center">StoryAI — Studio de Roleplay & Narration Interactive</h1>

<p align="center">
  Un studio de roleplay et d'histoires interactives en français (inspiré de SillyTavern, JanitorAI et SerenePub), pensé pour être <strong>rapide à configurer</strong>, <strong>visuellement immersif</strong>, <strong>sécurisé pour l'auto-hébergement</strong> et <strong>strictement optimisé en tokens</strong>.
</p>

---

## Fonctionnalités principales

### 1. Multi-fournisseurs LLM & Images avec auto-découverte
- **Fournisseurs texte (LLM)** : **OpenRouter**, **Groq**, **NanoGPT** (catalogue complet avec distinction des modèles inclus dans l'abonnement Pro) et **Gemini** (configuré par clé API dans l'interface comme tous les autres fournisseurs).
- **Pré-conditions détectées automatiquement** dès la saisie d'une clé API : support des outils (*Tools*), *Vision*, *Thinking / Reasoning*, taille de contexte et niveau de tarification.
- **Séparation par tâche** : un modèle principal pour le **Roleplay**, un modèle dédié (plus rapide ou économique) pour la **Mémoire & Analyse de scène**.
- **Moteurs de génération d'images séparés** : NanoGPT (`qwen-image`, Flux, Kontext...), OpenRouter et Gemini Multimodal, avec persistance faciale **jusqu'à 3 acteurs** (personnages du salon + votre **Persona** joueur).
- **Recadrage facial automatique (pipeline Vision / img2img)** : avant chaque génération de scène ou de portrait avec persistance, chaque avatar sélectionné est recadré automatiquement sur le visage et le haut du buste (512×512 JPEG), évitant la contamination par les anciens arrière-plans et réduisant le poids envoyé aux modèles.

### 2. Sécurité & Stockage serveur (prêt pour dépôt public & auto-hébergement)
- **Coffre-fort serveur (`data/keys.json`)** : aucune clé API (OpenRouter, Groq, NanoGPT, Gemini) n'est conservée dans le `localStorage` du navigateur ni dans les exports JSON. Le frontend ne reçoit que des indicateurs booléens (`/api/keys`).
- **Portail d'accès optionnel (`AUTH_TOKEN`)** : protège toute l'application et l'ensemble des routes `/api/*` par un cookie de session signé HMAC-SHA256 (`HttpOnly`, `SameSite=Lax`).
- **Stockage disque physique (`data/`)** : vos personnages, personas, salons, mondes, réglages (`data/app_state.json`) et images générées (`data/images/`) sont stockés sur disque côté serveur pour survivre aux redémarrages.
- **Protection réseau & abus** : limitation de débit en mémoire sur les routes d'authentification et d'IA, validation SSRF stricte sur les URLs d'images externes et en-têtes `nosniff`.
- **Ouverture automatique de l'assistant** : au premier lancement ou dès que toutes les clés API sont absentes, la modale de configuration des modèles et clés s'ouvre automatiquement.

### 3. Assistant guidé & Générateur de Scénario One-Shot IA
- **Configuration & Création d'Univers en 4 étapes** :
  1. **Modèles LLM & Images** : Clés API, choix des modèles texte par tâche (Roleplay vs Analyse/Mémoire) et moteur de génération d'images (avec restauration JSON en 1 clic).
  2. **Création IA One-Shot du Scénario** : Décrivez le pitch de l'histoire ainsi que des **fiches physiques et psychologiques séparées pour chaque personnage (1 à 3 max)** ; des prompts dédiés génèrent successivement le **Monde + Lorebooks**, le **Casting structuré (+ portraits IA optionnels)**, le **Salon**, le **Narrateur** et les **Jauges RPG**.
  3. **Validation & Retouche** : Relisez, éditez librement ou régénérez chaque bloc indépendamment (Monde, Personnages, Portraits, Salon, Jauges).
  4. **Mon Persona** : Créez votre **Persona** joueur (avec injection en 1 clic de l'ancrage de départ suggéré pour le scénario) et ouvrez directement le salon prêt à jouer.
- Le **Générateur de Scénario One-Shot IA** est également accessible à tout moment depuis l'onglet **Salons** via le bouton **Scénario IA**.

### 4. Roleplay visuel, Groupes (max 3) & 6 Thèmes immersifs
- **6 thèmes visuels complets** appliqués par histoire : *Studio Neutre*, *Dark World*, *Sensualité*, *Fantastique*, *Épique & Historique* et *Enquête & Polar*.
- **Mise en scène soignée** : affichage *Scène large* ou *Compact*, coloration automatique (*actions en italique*, « dialogues colorés par personnage », _pensées_, narration).
- **Salons Solo ou Groupe (3 personnages maximum)** : alternez les intervenants en cliquant sur leur portrait, en les citant dans votre message ou avec le mode automatique.
- **Variations (Swipes)**, édition de messages et lightbox plein écran sur les illustrations.

### 5. Gestion stricte de la mémoire, Lorebooks & Scénariste RPG
- **Fenêtre glissante configurable** (4 à 24 messages récents) et compteur en direct du budget estimé en tokens.
- **Base narrative stricte** + **Mémoire statique à moyen terme** compactée via l'IA.
- **World & Lorebooks dynamiques** déclenchés par mots-clés et ancienneté.
- **Narrateur / Scénariste, Jauges & Paliers** : mise à jour temps réel à 0 token via compteurs de mots-clés, paliers déclenchant des directives cachées et raccourcis *Idées de réponse*, *Continuer (IA)*, *Scène en cours* et *Image rapide*.

### 6. Sync Serveur Multi-appareils, Graphe Relationnel & Reset Scénario
- **Graphe relationnel & Fiches d’état en direct** : carte visuelle des liens entre personnages et suivi automatique de l’humeur, du lieu, de l’affinité, des secrets et de l’inventaire.
- **Synchronisation PC ↔ Smartphone sur votre serveur personnel** : en ouvrant la même URL StoryAI sur vos différents appareils (protégée par `AUTH_TOKEN`), vous partagez directement `data/app_state.json`, `data/keys.json` et `data/images/`, avec rafraîchissement automatique au retour sur l’onglet et bouton de rechargement manuel.
- **Export / Import JSON** nettoyé de tout secret pour archiver ou migrer une session vers un autre serveur.
- **Bouton Reset Scénario** pour repartir sur l'intrigue de départ (*Aria Vex*, *Kaelen Voss*, *Néo-Paris 2188*) sans perdre vos clés, modèles ni votre Persona.

---

## Installation & Lancement en local

### Prérequis
- **Node.js 20+** (recommandé : Node.js 22)
- **npm**

### 1. Cloner le dépôt et installer les dépendances
```bash
git clone <URL_DE_VOTRE_DEPOT>
cd <nom-du-dossier>
npm install
```

### 2. Configuration optionnelle (`.env`)
Créez un fichier `.env` à la racine du projet à partir de `.env.example` :

```env
# Port d'écoute local (par défaut : 3000)
PORT=2568
APP_URL="http://localhost:2568"

# Optionnel : protège l'accès à l'interface et à l'API par mot de passe/jeton
# AUTH_TOKEN="votre_jeton_secret_long"
```

> Toutes les clés API (**OpenRouter**, **Groq**, **NanoGPT**, **Gemini**) se saisissent directement dans l'interface (*Assistant initial* ou *Clés & Réglages*) et sont stockées côté serveur dans `data/keys.json`. Aucune variable `GEMINI_API_KEY` par défaut n'est requise dans `.env`.

### 3. Démarrer l'application
```bash
npm run dev
```
Puis ouvrez votre navigateur sur **http://localhost:2568** (ou `http://localhost:3000` si `PORT` n'est pas défini).

## Lancement avec Docker

StoryAI partage le réseau Docker externe `ai_roleplay_net` avec AuraAI. Créez-le une seule fois s'il n'existe pas encore :

```bash
docker network create ai_roleplay_net
```

Le fichier `.env` à la racine configure `PORT` (`2568` par défaut), `APP_URL` et éventuellement `AUTH_TOKEN`. Le dossier local `./data` est monté sur `/app/data` pour conserver vos clés, images et sauvegardes entre deux mises à jour du conteneur.

```bash
docker compose up -d --build
```

L'application est accessible sur **http://localhost:2568** (ou sur le port défini par `PORT`). Pour arrêter le conteneur :

```bash
docker compose down
```

---

## Scripts disponibles

| Commande | Description |
| :--- | :--- |
| `npm run dev` | Lance le serveur Express + Vite en mode développement |
| `npm run build` | Compile le frontend de production dans `dist/` |
| `npm run lint` | Vérifie les types TypeScript (`tsc --noEmit`) |
| `npm run clean` | Supprime les fichiers compilés (`dist/`) |

Pour exécuter le build de production en local :
```bash
npm run build
NODE_ENV=production npm start
```
