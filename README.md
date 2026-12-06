# We the Instigators

**A hyper-local, cooperative real-world challenge game built to run smoothly on an iPhone 5 and hosted 100% on free-tier infrastructure (GitHub Pages + Supabase Free).**

- **Live Web App:** https://wetheinstigators.github.io/
- **Game Design Document (v2.0):** [`docs/game-design-document.md`](docs/game-design-document.md)
- **Architecture & iPhone 5 Spec:** [`docs/architecture.md`](docs/architecture.md)
- **Supabase & CI Setup Guide:** [`docs/supabase-setup.md`](docs/supabase-setup.md)
- **Roadmap & Issue Tracking:** [GitHub Issues](https://github.com/wetheinstigators/wetheinstigators.github.io/issues) · [Organisation Project Board](https://github.com/orgs/wetheinstigators/projects)

## What Is We the Instigators?

We the Instigators blends the neighbourhood-map discovery of Pokémon Go with the squad-building momentum of Fortnite—turning real-life cooperative challenges into playful local raids.

Every challenge aligns with the **NHS 5 Steps to Mental Wellbeing**:

1. **Connect with other people**
2. **Be physically active**
3. **Learn new skills**
4. **Help other people**
5. **Pay attention to the present moment (mindfulness)**

Players can drop **scheduled raids** or **undated Open Beacons** (ideas waiting on the map until a squad rallies and locks a date), plan roles and gear through a streamlined **3-lane Kanban War-Room** (*Needed / Claimed / Ready*) powered by a live **Readiness Meter**, check in face-to-face using a 4-character **Squad Handshake Code**, and leave behind permanent historical **Raid Legacies** on the map to inspire neighbours.

![Core Gameplay Loop](docs/assets/core-gameplay-loop.png)

## Tech Stack ($0 Free Tier + iPhone 5 Baseline)

- **Frontend:** Preact + TypeScript + Vite (`@vitejs/plugin-legacy` targeting Safari `iOS >= 10.3`)
- **Map Layer:** Leaflet.js (`preferCanvas: true`) with OpenStreetMap standard raster tiles (configurable URL)
- **Game Effects:** Lightweight HTML5 Canvas 2D Charge Rings & celebration confetti (zero WebGL 2 requirement)
- **Static Hosting & CI/CD:** GitHub Pages + GitHub Actions (automated TypeScript check, iPhone 5 `< 150 KB` gzipped bundle budget gate, Pages deploy, Supabase migration push, and 5-day keep-alive ping)
- **Backend:** Supabase Free (PostgreSQL + PostGIS, Auth, Realtime, 1 GB Storage for optional compressed Raid Legacy photos, Row Level Security)

## Local Development

```bash
cp .env.example .env
npm ci
npm run dev
```

To verify the production build and iPhone 5 bundle-size budget:

```bash
npm run build
npm run budget
```

## Contributing & Tracking Work

All design changes, documentation updates, and gameplay features are tracked via **GitHub Issues** and the **We the Instigators — Roadmap** Project board. See [`CONTRIBUTING.md`](CONTRIBUTING.md) before opening a pull request.
