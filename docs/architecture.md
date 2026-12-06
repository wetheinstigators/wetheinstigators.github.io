# Architecture & iPhone 5 Engineering Spec

## 1. Guiding Constraints

**We the Instigators** is engineered to run smoothly on an **iPhone 5 (Apple A6 32-bit, 1 GB RAM, 320x568 CSS px, iOS 10.3.4 / Safari 10.3)** while costing **$0/month** on GitHub Pages + Supabase Free.

### Key Architectural Choices

1. **DOM-First Game UI (Preact ~4 KB) + Micro-Canvas 2D FX:** All Kanban cards, War-Room forms, and Raid Legacy sheets render as crisp native HTML/CSS for 60 fps scrolling, sharp Retina typography, and full accessibility. HTML5 Canvas 2D is reserved strictly for animated Charge Rings and celebration confetti—requiring zero WebGL 2 support.
2. **Ultra-Light `fetch()` Supabase Client (`src/lib/supabase.ts`):** Instead of bundling the full `@supabase/supabase-js` (~40 KB gz) and risking modern JS runtime incompatibilities on Safari 10.3, the client speaks directly to Supabase PostgREST, GoTrue Auth, and Storage over standard `fetch()` (supported natively since iOS 10.3).
3. **Leaflet Raster Map With Canvas Markers (`preferCanvas: true`):** Leaflet renders pins onto a single lightweight 2D canvas layer, keeping panning smooth even with dozens of active raids and historical Raid Legacies on a 1 GB device.
4. **Dual Modern + Legacy Build (`@vitejs/plugin-legacy`):** Vite outputs modern ES modules for current phones and ES5/Safari 10.3 chunks for iPhone 5. CI (`scripts/check-bundle-budget.mjs`) fails any PR that pushes either bundle past **150 KB gzipped**.
5. **Client-Side Photo Compression:** Optional Raid Legacy photos are resized and JPEG-compressed on an offscreen HTML5 Canvas to `<= 800 px` wide (~35–60 KB) before upload, backed by a hard `102,400 byte` (100 KB) bucket limit in Supabase Storage so 1 GB of Free Storage holds roughly 20,000+ community memories.

## 2. Automated CI/CD Pipelines

- **`.github/workflows/ci.yml`** — Runs TypeScript check (`tsc --noEmit`), Vite build, and `npm run budget` on every push and pull request.
- **`.github/workflows/deploy-pages.yml`** — Builds and deploys `./dist` to `https://wetheinstigators.github.io/` on every push to `main`.
- **`.github/workflows/supabase-migrations.yml`** — Automatically pushes SQL migrations in `supabase/migrations/` whenever database DDL changes merge to `main` (requires `SUPABASE_ACCESS_TOKEN` and `SUPABASE_DB_PASSWORD` repository secrets).
- **`.github/workflows/supabase-keepalive.yml`** — Sends a lightweight read ping every 5 days so the Supabase Free database stays awake during early neighbourhood seeding.

## 3. Database & Geospatial Layer

All tables live in PostgreSQL (`public` schema) with **PostGIS** (`extensions` schema) and strict **Row Level Security**:

- `profiles` — Display names, badges, and NHS 5-Step wellbeing counters.
- `challenges` — Active scheduled raids, undated Open Beacons (`starts_at IS NULL`), and completed Raid Legacies (`status = 'completed_legacy'`), indexed with a PostGIS `GIST` index on `location` and queried via `nearby_challenges(p_lat, p_lng, p_radius_m)`.
- `kanban_cards` — 3-lane War-Room cards (`needed`, `claimed`, `ready`) across `role`, `gear`, and `prep` with a database-enforced 60-character title limit (FR-06).
- `squad_members` — Roster, 24-hour Ready-Up state, IRL check-in timestamp, and mutual completion sign-off.
- `date_proposals` — Lightweight date/time voting for undated Open Beacons until the squad locks `challenges.starts_at`.
- `kudos` — Peer-to-peer recognition across five cooperative virtues (`patient_teacher`, `brave_first_timer`, `ace_organiser`, `kind_neighbour`, `graft_and_grit`).
