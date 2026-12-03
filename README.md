<p align="center">
  <img src="public/logo.png" alt="StoryAI logo" width="110" />
</p>

<h1 align="center">StoryAI</h1>

<p align="center">
  <strong>A self-hosted roleplay &amp; interactive storytelling studio with strict token control.</strong><br/>
  Bring your own API keys. No GPU needed. Your stories stay on your server.
</p>

<p align="center">
  <a href="https://github.com/CyberHmf/StoryAI/actions/workflows/ci.yml"><img src="https://github.com/CyberHmf/StoryAI/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <img src="https://img.shields.io/badge/license-Apache--2.0-blue" alt="License Apache-2.0" />
  <img src="https://img.shields.io/badge/self--hosted-Docker-2496ED" alt="Docker" />
  <img src="https://img.shields.io/badge/UI-fran%C3%A7ais-lightgrey" alt="UI in French" />
</p>

<p align="center">
  🇬🇧 English · <a href="README_FR.md">🇫🇷 Français</a>
</p>

<p align="center">
  <img src="docs/demo-en.gif" alt="StoryAI demo" width="860" />
</p>

> **Heads-up:** the interface is currently **in French** (an English UI is on the roadmap). The app itself works with any language your LLM can write in.

---

## Why StoryAI?

Most roleplay front-ends either assume you run a local model on an expensive GPU, or quietly burn through your API credits by resending a huge context on every message. StoryAI is built for people who want a **polished, immersive studio on top of cloud APIs (OpenRouter, Groq, NanoGPT, Gemini)** while keeping the **token bill under control and visible**.

It takes inspiration from SillyTavern, JanitorAI and SerenePub, with a guided setup and a one-shot scenario generator so you can start playing in minutes.

> **Single-user by design.** StoryAI is a personal server: one instance, one library of characters and stories (optionally protected by an `AUTH_TOKEN`), reachable from all your devices. It does **not** provide multi-user accounts.

## Features

### Providers & models
- **Text (LLM):** OpenRouter, Groq, NanoGPT and Gemini.
- **Auto-discovery** once a key is entered: tools, vision, thinking/reasoning, context size and pricing tier (including NanoGPT subscription-included models).
- **Per-task models:** a main model for **Roleplay**, a separate (faster / cheaper) one for **Memory & scene analysis**.
- **Image engines:** NanoGPT (`qwen-image`, Flux, Kontext…), OpenRouter and Gemini multimodal, with **face persistence for up to 3 actors** (salon characters + your Persona).
- **Automatic face crop** (512×512) before each img2img generation to avoid leaking old backgrounds and to send lighter payloads.

### Guided setup & one-shot scenario generator
A 4-step wizard: **1)** keys & models → **2)** AI one-shot creation → **3)** review & retouch → **4)** your Persona.
From a short pitch and optional per-character directives (1–3 characters), it generates the **world + lorebooks**, the **cast** (with optional AI portraits), the **salon**, the **narrator** and the **RPG gauges**. You can also skip the AI and start from a blank workshop or the Neo-Paris demo. The generator stays available any time from **Salons → Scénario IA**.

### Immersive roleplay
- **Solo or group salons** (up to 3 characters): pick who speaks by clicking a portrait, mentioning them, or let auto mode decide.
- **6 visual themes** applied per story: Studio Neutre, Dark World, Sensualité, Fantastique, Épique & Historique, Néo & Polar.
- **Private side rooms** (apartés) with each character, swipes (alternative replies), message editing, illustration lightbox, quick actions (*action*, « dialogue », reply ideas, continue with AI, scene illustration).
- Wide-scene or compact layout; colored speech per character.

### Token & memory control
- **Sliding window** of recent messages (**4 to 24**, in steps of 2) with a **live estimate of the next call's token budget**, broken down by character sheet, persona, memory, triggered lorebooks and history.
- **Static narrative base** + **medium-term memory** that you can compact with AI.
- **Keyword-triggered lorebooks**: world entries are injected only when relevant.
- **Narrator & dynamic gauges update at 0 tokens**: keyword counters drive gauges and thresholds that fire hidden directives.
- **Relationship graph & live state sheets** (mood, place, affinity, secrets, inventory).

### Self-hosting & data
- All data lives in `data/` on **your** server (`app_state.json`, `images/`, `keys.json`), so it survives restarts and is shared by every device that opens the same URL (PC ↔ phone, PWA-friendly).
- **JSON export / import** with all secrets stripped.
- **Reset Scénario** button to go back to the starter plot (Aria Vex, Kaelen Voss, Neo-Paris 2188) without losing keys, models or Persona.

## Security model (please read)

- API keys are entered in the UI and stored **server-side** in `data/keys.json` with `0600` permissions. They are **not** kept in browser storage nor in exports. **The file is not encrypted**: anyone with access to the server's disk can read it.
- Set **`AUTH_TOKEN`** to protect the UI and every `/api/*` route with a signed, `HttpOnly` session cookie. **Do this before exposing StoryAI beyond your own machine.**
- Rate limiting on auth and API routes, SSRF validation on external image URLs, `nosniff` headers.
- The provided `docker-compose.yml` binds to `127.0.0.1` by default. Put a reverse proxy with HTTPS in front if you publish it.
- Everything you generate is sent to the LLM provider **you** choose, under that provider's terms. You are responsible for the content you generate and for complying with your providers' policies and local laws.

## Quick start

### Docker (recommended)

```bash
git clone https://github.com/CyberHmf/StoryAI.git
cd StoryAI
cp .env.example .env        # optional: change PORT, set AUTH_TOKEN
docker compose up -d --build
```

Open **http://localhost:2568**. The first-run wizard asks for your API key(s). Your data is kept in `./data`.

Already running other containers? Use a dedicated project name to avoid collisions: `docker compose -p storyai up -d --build`. To change the port, edit `PORT` in `.env`. To join an existing Docker network or expose on your LAN, create a local, git-ignored `docker-compose.override.yml`.

### Node.js

Requirements: **Node.js 20+** (22 recommended).

```bash
git clone https://github.com/CyberHmf/StoryAI.git
cd StoryAI
npm install
npm run dev
```

Open **http://localhost:2568** (or `http://localhost:3000` if `PORT` is unset).

For a production build: `npm run build && NODE_ENV=production npm start`.

## Configuration

| Variable | Default | Description |
| :--- | :--- | :--- |
| `PORT` | `2568` | Host port (Docker) / listening port (Node) |
| `APP_URL` | – | Local or public URL of the app |
| `AUTH_TOKEN` | – | Optional token protecting the UI and `/api/*` |

Provider API keys are **not** environment variables: enter them in the app.

## Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Express + Vite dev server |
| `npm run build` | Production frontend build into `dist/` |
| `npm run lint` | TypeScript check (`tsc --noEmit`) |

## Tech stack

React 19 · Vite · Tailwind CSS 4 · TypeScript · Express · PWA.

## Built with AI assistance

StoryAI was built by a developer with 20 years of experience, using AI tools (Google AI Studio) to move faster — and then reviewed, tested and hardened by hand. Issues and pull requests are welcome.

## Roadmap

- English interface
- Encrypted-at-rest key vault
- More providers

Ideas? Open a [Discussion](https://github.com/CyberHmf/StoryAI/discussions).

## License

[Apache License 2.0](LICENSE)
