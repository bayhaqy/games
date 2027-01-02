# 🎮 Bayhaqy Games

A browser game portal: original mini-games built with vanilla HTML5 Canvas, plus a curated catalog of community and vibe-coded games, each credited to its developer. No frameworks, no build step, no installs.

**Live portal:** <https://bayhaqy.my.id/games/>

## ✨ Portal Features

- 🗂️ Playlists: NYELIP!, Viral, Top this week, Indonesia, Game portals, Multiplayer, PC & Console
- 🔎 Search by title, developer or genre, plus a genre filter and sorting (newest, popular or name)
- 🏆 Swipeable hero with the 10 most played games and the newest one; public play-click count on every game
- ❤️ Support via PayPal, Buy Me a Coffee or QRIS, with a floating shortcut button
- 👥 Visit counter and visitors online now (no cookies, no personal data), share buttons, install guide
- 🖼️ 16:9 preview cards; video previews (▶) play on hover or focus
- ℹ️ Details popup with developer, source, license and dates (shareable as `?game=<slug>`)
- 🌏 13 languages picked from your country (switchable any time): English, Indonesian, Vietnamese, Thai, Korean, Japanese, Chinese, Hindi, Arabic (right-to-left), Spanish, Portuguese, French and Russian (translations are machine-made)
- 🌗 Light / dark theme
- 📲 Installable as an app (PWA) from the Install button
- 📨 Game submissions through a GitHub issue form, reviewed before publishing

---

## 🕹️ Bayhaqy Originals

| # | Game | Genre | Levels | Aspect | Highlights |
|---|------|-------|:------:|:------:|------------|
| 1 | 🐦 [Angry Birds](./angry-birds/) | Action | 5 | 16 : 9 | Slingshot physics, wood/stone obstacles, destructible structures |
| 2 | 🧱 [Tetris](./tetris/) | Puzzle | 10 | 1 : 2 | SRS rotation, hold piece, ghost piece, next-3 preview, varied objectives |
| 3 | 🐤 [Flappy Bird](./flappy-bird/) | Reflex | 10 | 9 : 16 | Moving & oscillating pipes, rainbow bird palettes per level |
| 4 | 🔢 [2048](./2048/) | Puzzle | 10 | 1 : 1 | Smooth tile animations, goal-based progression (128 → 65536) |
| 5 | 🏗️ [Stack Tower](./stack-tower/) | Hypercasual | 10 | 9 : 16 | Perfect-drop width preservation, rainbow blocks, speed ramp |
| 6 | 🌈 [Color Switch](./color-switch/) | Reflex | 10 | 9 : 16 | Rotating & moving obstacles, color-switch mechanics |
| 7 | 🔄 [Gravity Flip](./gravity-flip/) | Hypercasual | 10 | 16 : 9 | **Novel mechanic** — tap to flip gravity, coins, per-level palettes |
| 8 | 🎯 [Shooters](https://bayhaqy.my.id/games/shooters/) | 3D and AR shooter | 12 + endless | Any | Robots, drones, soldiers, aliens and zombies on a walkable 3D battlefield (six places) or through the camera; 2 to 10 phones in one place. Camera pictures stay on the device; rooms use PeerJS, the person finder loads from jsDelivr |
| 9 | 🛴 [Sekuterz](https://bayhaqy.my.id/games/sekuterz/) | 3D racing | 9 stages | Any | Electric scooter on Parung Panjang and Bundaran HI, 1:1 from OpenStreetMap; 5 riders, tilt steering, gamepad, installable. Asset credits in `sekuterz/CREDITS.txt`; game code and design all rights reserved |

Each game has:
- 📈 Progressive difficulty across 5–10 hand-tuned levels
- ⭐ Star ratings (1–3 stars per level) based on score / objective
- 💾 Persistent progress saved to `localStorage` (resume where you left off)
- 🔊 Web Audio API sound effects (with mute toggle)
- 📱 Touch + keyboard + mouse support, responsive from 320px to ultrawide
- 🖥️ **Proportional canvas** — each game renders in its natural aspect ratio (portrait, landscape, or square) with letterbox bars on wide screens, so the playfield is always comfortable and never stretched

---

## 🎯 Design Principles

1. **One folder per game** — each original game lives in its own `index.html` (HTML + CSS + JS) with a small shared shell from `assets/`.
2. **Proportional, aspect-ratio-aware layout** — every game declares an aspect ratio (9:16 portrait, 16:9 landscape, or 1:1 square) and is centered in a `.playfield-wrap` container with `max-width: 100%` and `max-height: 100vh`. On desktop you get a clean arcade-cabinet look with letterbox borders; on mobile (≤720px) the playfield expands to fill the screen.
3. **Mobile-first, desktop-comfortable** — touch gestures, on-screen control pads where appropriate, and HUD elements that reposition themselves to the visible canvas (not the viewport).
4. **No build step** — what you read in source is what runs in the browser. Easy to inspect, learn from, or fork.
5. **Progressive level systems** — every game has clear level objectives, star ratings, and unlock progression. A level picker lets you replay any unlocked level.
6. **Accessible audio** — Web Audio API generates all SFX procedurally (no audio files). Mute is one tap away and persists across sessions.
7. **Theme-aware portal** — CSS custom properties drive both light and dark themes; the header toggle remembers your choice.

---

## 🚀 Play

Open the portal in any modern browser:

> <https://bayhaqy.my.id/games/>

Pick a game from the grid. Your progress saves automatically. To reset progress for a specific game, open the game and use the in-game reset button (usually in the level picker overlay), or clear `localStorage` for the site.

---

## 🛠️ Tech Stack

- **HTML5 Canvas 2D** — all rendering
- **Vanilla JavaScript (ES2020)** — no frameworks, no transpilation
- **CSS custom properties** — theming via `[data-theme="light|dark"]`
- **CSS `aspect-ratio`** — proportional canvas sizing without JavaScript hacks
- **Web Audio API** — procedural SFX (oscillators + envelopes)
- **localStorage** — per-game progress persistence + portal theme preference
- **`devicePixelRatio` scaling** — crisp rendering on Retina / HiDPI screens
- **`.nojekyll`** — bypasses Jekyll on GitHub Pages so raw files are served as-is

---

## 📈 Traffic and Rankings

Page views go to Google Analytics 4. A small Cloudflare Worker with D1 (`clicks.bayhaqy.my.id`) counts Play clicks per game and day; no IP address or cookie is stored by it. Once at least five games have clicks, **Top this week** ranks the last 7 days and **Viral** ranks all time. Until then both show the curated lists.

---

## 📚 Game Catalog

The portal reads `games.json`. To add a game, add one entry, then run:

```
python3 scripts/validate_games.py
python3 scripts/build_seo.py      # crawlable list, JSON-LD, llms.txt, sitemap date
```

`shooters/` holds built files only: do not edit them by hand.

| Field | Notes |
|-------|-------|
| `slug`, `title`, `genres`, `emoji`, `accent`, `addedAt` | Required |
| `type` | `external` (opens the developer's own site) or `hosted` (files in `/<slug>/`) |
| `url`, `source` | `https` only, except the local `url` of hosted games |
| `description` | English required; `id`, `ja`, `ru`, `hi` optional |
| `developer` | `name` required, `url` optional |
| `playlists` | IDs defined at the top of `games.json` |
| `image`, `video`, `license`, `releasedAt`, `history` | Optional |

The same validation runs in GitHub Actions on every pull request and push to `main`. Hosted game code must be reviewed before merging.

---

## 📁 Repository Structure

```
games/
├── index.html              # Catalog page
├── games.json              # Game data and playlists
├── assets/
│   ├── catalog.js          # Cards, search, filters, details popup
│   ├── i18n.js             # Interface strings and genre labels
│   ├── app-shell.js        # Shared header/footer, language and theme
│   ├── theme.css           # Shared styles
│   └── shots/              # Screenshots of the original games
├── scripts/validate_games.py
├── .github/                # Validation workflow and submission form
└── <game>/index.html       # angry-birds, tetris, flappy-bird, 2048,
                            # stack-tower, color-switch, gravity-flip
```

---

## 🌐 Deployment

This repo is published via **GitHub Pages** from the `main` branch root. Any push to `main` goes live within ~30 seconds at <https://bayhaqy.my.id/games/>.

To run locally, serve the **parent** folder of this repo (for example `python -m http.server` there) and open `/games/`; the portal loads its files from `/games/…`, so opening `index.html` directly will not work.

---

## 📝 License & Attribution

Code is written by **Achmad Bayhaqy** as a personal arcade project. Game concepts (Tetris, Flappy Bird, 2048, Angry Birds, Color Switch, Stack Tower) are inspired by classic titles; **Gravity Flip** is an original mechanic. All implementations of the original games are written from scratch and do not use any copyrighted assets. **Shooters** combines its own models and code (all rights reserved) with CC0, CC BY, BSD, MIT and Apache-licensed material; see its [licence list](https://bayhaqy.my.id/games/shooters/licenses.txt). **Sekuterz** does the same (code and design all rights reserved; CC0, CC BY, ODbL, MIT and credited free assets); see its [credits](https://bayhaqy.my.id/games/sekuterz/CREDITS.txt).

External games belong to their developers. This portal only links to them; their preview images and videos are loaded from the developer's or listing page's servers and are not copied into this repository. Developers who want an entry changed or removed can open an issue.

---

## 🔗 More

- **Portfolio:** <https://bayhaqy.github.io/>
- **GitHub:** <https://github.com/bayhaqy>
- **Blog:** <https://blog.bayhaqy.my.id>

© 2026 Achmad Bayhaqy. Built with HTML5 Canvas.
