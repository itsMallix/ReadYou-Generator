# READYOU

A **GitHub profile README generator** with dynamic **Material 3 Expressive / Pixel-style SVG widgets**, inspired by Pixel UI and the Hyprland rices **end-4/illogical-impulse** and **caelestia**.

Type a GitHub username. The app fetches your profile, pulls a Material You color scheme from your avatar, previews the custom SVG widgets live, and outputs a ready-to-paste `README.md` backed by a zero-dependency **Vercel Serverless API**.

## Features

- **Custom Material 3 Expressive SVG widgets** (no external card dependencies or rate limits from shared public instances):
  - **Bento dashboard** (`/api/bento`): scalloped cookie avatar, rank dial, stars squircle, commits/forks pill, battery-style top languages with stacked geometric shapes, Android 16–style streak/activity player with wavy progress bar & contribution heatmap, quote card, and checklist *About* card.
  - **Standalone / modular widgets**: `/api/hero`, `/api/stats`, `/api/langs`, `/api/streak`, `/api/quote`, `/api/about`, `/api/stack`, `/api/repo`, `/api/social`, `/api/footer`.
  - **GitHub-safe SVGs**: every icon and chunky display numeral is drawn as pure SVG paths (no external font requests or scripts), with embedded base64 avatars and subtle optional CSS animations.
  - **Dark / Light / Auto (`<picture>`)** theme support so cards automatically match the viewer's GitHub theme.
  - **Optional Classic mode**: switch back to `github-readme-stats` / `streak-stats` / `shields.io` in **Style → Widget engine**.
- **Material You dynamic color**: seed color (or extracted from avatar) → CIE-LCh tonal palettes → M3 color roles (*Tonal spot, Vibrant, Expressive, Fidelity, Monochrome*).
- **Zero dependencies**: plain HTML/CSS/JS + Node 18+ built-in `fetch` on Vercel. No build step.

## Run locally

```bash
npm run dev
# → http://127.0.0.1:5178/
```

`dev-server.js` serves the web app and routes `/api/:widget` to `api/render.js`, matching `vercel.json`.

## Deploy to Vercel

1. Push this repo to GitHub and import it on [vercel.com](https://vercel.com) (Framework Preset: **Other**, no build command needed), or run `npx vercel --prod`.
2. *(Optional, recommended)* Add a `GITHUB_TOKEN` environment variable in Vercel (**Project → Settings → Environment Variables**) — a classic PAT with `read:user` (and `public_repo`) or a fine-grained read-only token.
   - **With `GITHUB_TOKEN`**: 5,000 req/hr and live GraphQL **commits, PRs, issues, streak, 24-week contribution heatmap, and byte-weighted languages**.
   - **Without `GITHUB_TOKEN`**: falls back to GitHub's public REST API (60 req/hr) with live **repos, stars, forks, followers, languages, and top-repo activity bars**.
3. Open your deployed site (or paste your Vercel URL into **Style → Vercel API URL**), generate your username, and copy the `README.md` into your `username/username` profile repository.

## API parameters

| Endpoint | Required params | Notes |
| --- | --- | --- |
| `/api/bento` | `u` | Full Pixel bento. Optional: `frame=1`, `hide=hero,stats,langs,streak,quote,about`, `quote`, `about` (`\|`-separated), `aboutTitle`, `name`, `bio`, `av`, `avSrc`, `avFit`, `avBd`, `avX`, `avY`, `avZ`, `rk`, `rs` (`dial\|arc\|meter\|liquid\|impulse\|matrix\|crest`) |
| `/api/hero` | `u` | Profile squircle card with customizable avatar (`av`, `avSrc` custom HTTPS image, `avFit=cover\|contain`, `avBd=ring\|double\|none`, `avX`/`avY` `-50..50`, `avZ` `100..250`) |
| `/api/side` | `u` | Rank & stars trio (`rk` 18 M3 shapes, `rs=dial\|arc\|meter\|liquid\|impulse\|matrix\|crest`) |
| `/api/stats` | `u` | 2×2 expressive stats grid |
| `/api/langs` | `u` | Battery-style stacked shape top languages |
| `/api/streak` | `u` | Media-player streak/activity + heatmap |
| `/api/quote` | `u` or `quote` | Expressive quote card (`cw` optional width) |
| `/api/about` | `about` | Checklist card (`\|`-separated items, `title`, `cw`) |
| `/api/stack` | `skills` | Comma-separated skill IDs (`title`, `st=pills\|tiles\|icons`, `sh=mix\|<shape>`) |
| `/api/image` | `src` or `u` | Framed photo card — auto GitHub avatar (`u`) or custom HTTPS image (`src`) (`shape`, `bd=ring\|none\|double\|card`, `sz=sm\|md\|wide\|full`, `fit=cover\|contain`, `ix`/`iy` `-50..50`, `iz` `100..250`, `cap`) |
| `/api/graph` | `u` | Full-width contribution dot heatmap / top repos activity |
| `/api/icons` | `i` | JSON monochrome Simple Icons `<path>` map |
| `/api/repo` | `u`, `repo` | Pinned repository card |
| `/api/social` | `type` | Clickable pill or tile (`shape`, `cm`, `compact=1`, `label`) |
| `/api/views` | `u` | Material You capsule profile view counter (live count via komarev, `label`, `shape`, `base`) |
| `/api/footer` | `text` | Wavy divider with centered Material You capsule pill |
| `/api/profile` | `u` | JSON profile, repos & stats (used by the web app via `GITHUB_TOKEN`) |
| `/api/health` | — | JSON status & whether `GITHUB_TOKEN` is configured |

Common theme params: `seed` (6-char hex without `#`), `v` (`ts` / `vb` / `ex` / `fd` / `mo`), `mode` (`dark` / `light`), `anim` (`1` / `0`).

## Structure

```
index.html        web app markup
css/style.css     M3 expressive styling
js/color.js       Material color engine (browser + Node)
js/data.js        skills, language map, socials, presets (browser + Node)
js/widgets.js     M3 Expressive SVG widget renderer (browser + Node)
js/generator.js   state + palette → README.md (Pixel SVG & Classic)
js/app.js         UI wiring, GitHub fetch, live SVG Blob preview
api/render.js     Vercel serverless SVG endpoint
api/_github.js    GitHub GraphQL + REST fetcher & TTL cache
dev-server.js     local zero-dependency static + API server
vercel.json       /api/:widget rewrite & CORS headers
```
