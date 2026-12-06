# We the Instigators — Game Design Document (v2.0)

**Organisation:** https://github.com/wetheinstigators  
**Live App:** https://wetheinstigators.github.io/  
**Status:** v2.0 — Core Direction, Name & Stack Locked  
**Target Platform:** Mobile-First Static Web App (iPhone 5 / iOS 10.3.4 baseline)  
**Locked Stack:** GitHub Pages + Supabase Free ($0 / Free Tier Only)  
**Locked Gameplay:** Concept A (*Squad Raid & Readiness Engine*) + Persistent Map Raid Legacies

## 1. Vision & Core Premise

**We the Instigators** pairs the hyper-local map discovery of Pokémon Go with the squad-building urgency of Fortnite, channelling both into real-life cooperative challenges. Players spot, propose, and take on local missions within walking or cycling distance of home—from canal clean-ups and bike-repair clinics to beginner cooking sessions, neighbourhood walks, and community gardening. Rather than competing against strangers, squads cooperate to overcome real-world inertia, learn and pass on skills, and leave their neighbourhood visibly better than they found it.

Every challenge anchors into the evidence-based **NHS 5 steps to mental wellbeing** [1], turning everyday civic action into a balanced diet of connection, movement, learning, helping others, and being genuinely present outdoors. Just as importantly, the game treats **planning and rallying as compelling gameplay**. Assembling players, locking a date, gathering gear, and clarifying roles happens on a fast, Kanban-inspired War-Room board that sharpens the shared plan instead of getting in its way—and every completed raid leaves a lasting historical **Legacy Pin** on the neighbourhood map to inspire the next squad.

![Core Gameplay Loop](assets/core-gameplay-loop.png)

## 2. Requirements Specification (v2.0)

### 2.1 Functional Requirements (FR)

- **FR-01 — Hyper-Local Map Discovery:** Players open the app to a lightweight interactive map centred on their local area (default radius roughly 500 m to 5 km, adjustable). The map clearly distinguishes **Scheduled Raids** (active countdown beacons), **Open Undated Challenges** (waiting for a squad to rally and pick a date), and **Past Raid Legacies** (completed local missions).
- **FR-02 — Aligned With the NHS 5 Steps to Mental Wellbeing:** Every challenge tags one or more of the five official NHS wellbeing pillars [1], and players can filter the map or track their own personal balance across all five:
  - **Connect with other people:** Building real-life belonging and shared experiences beyond messaging apps (such as community meals, street board-game afternoons, or buddy walks).
  - **Be physically active:** Accessible movement that boosts mood without needing a gym (such as park litter-picks, community gardening, beginner cycling, or wheelchair-friendly trails).
  - **Learn new skills:** Trying something new, DIY projects, or teaching and mentoring others informally (such as bike puncture clinics, mending workshops, cooking, or language swaps).
  - **Help other people:** Acts of kindness, volunteering, and lending time, patience, and experience to neighbours or local community spaces.
  - **Pay attention to the present moment (mindfulness):** Encouraging phone-down, eyes-up awareness of your surroundings and teammates (such as urban nature noticing, sketching, park restoration, or calm reflective check-ins).
- **FR-03 — Zero-Friction Browsing & Lightweight Onboarding:** Visitors can browse nearby challenges, inspect Kanban plans, and read past Raid Legacies without an account. Joining a squad, claiming a card, or dropping a new beacon uses low-friction Supabase authentication (email magic link, guest upgrade when enabled, or social sign-in).
- **FR-04 — Fast Challenge Creation via Templates (Date Optional):** Players can drop a new challenge beacon on any public map spot using a pre-built template (such as *Green Sweep*, *Fix-It Clinic*, *Skill Swap*, or *First-Timers Club*) with just three required inputs—**title**, **public meeting pin**, and **brief goal**—plus an **optional date and duration**.
- **FR-05 — Undated Map Challenges & Kanban "War-Room" Sprint Board:**
  - **Undated / Open Beacons:** Challenges may be created **without a date**. They remain pinned on the map as standing local opportunities so anyone who spots a need or has an idea can plant the flag immediately. Once a small squad forms around an undated challenge, the squad proposes and locks in a date and time directly inside the War-Room (via lightweight date voting or host lock) to transition the beacon into an active scheduled raid.
  - **Streamlined 3-Lane Kanban Board:** Every challenge includes a shared mobile-first board with three columns: **Needed**, **Claimed**, and **Ready**. Cards represent concrete **Roles** (such as *Skill Mentor*, *First-Timer Welcome*, *Safety Lead*), **Gear & Supplies** (such as *2x Loppers*, *Bike Pump*, *Flask of Tea*), and **Prep Micro-Tasks** (including *Lock Date & Time* for undated beacons or *Confirm Rain Backup*).
- **FR-06 — Anti-Bloat Planning Constraints:** Boards enforce tight guardrails so planning stays fast: short card titles (under 60 characters), a soft cap of 8 to 12 cards per raid, one-tap claim and advance buttons instead of fiddly mobile drag-and-drop, and no nested subtasks.
- **FR-07 — Readiness Meter ("Squad Charge"):** Each raid calculates a visible Readiness Score from 0% to 100% based on whether a date/time is locked, mandatory Roles are filled, essential Gear cards are claimed, and meeting essentials (pin and backup plan) are set. Crossing 80% with a locked date flips the raid to **"Green Light — Squad Ready"** and generates a clean, offline-readable one-screen **Field Plan**.
- **FR-08 — Pre-Raid Ready-Up Check:** Borrowing from Fortnite lobby flow, squad members confirm **"Ready Up"** 12 to 24 hours before a scheduled raid so everyone knows who is turning up and any suddenly unclaimed gear is flagged early.
- **FR-09 — Cooperative IRL Check-In:** On site, players check in without being blocked by patchy GPS, using either approximate geolocation proximity or a 4-character **Squad Handshake Code** shared face-to-face.
- **FR-10 — Phone-Down Live IRL Session Mode:** Once checked in, the app switches to a calm, high-contrast, battery-saving Field Plan showing shared sprint milestones and timer so players stay eyes-up and present together.
- **FR-11 — Mutual Completion & Peer Kudos:** Completing a raid requires confirmation from at least two checked-in participants, followed by lightweight peer-to-peer **Kudos** (*Patient Teacher*, *Brave First-Timer*, *Ace Organiser*, *Kind Neighbour*, *Graft & Grit*) and an optional short story note.
- **FR-12 — Persistent Raid Legacies & Optional Compressed Snapshots:** Every completed raid leaves a permanent **Legacy Pin** on the neighbourhood map recording what the squad achieved, when it happened, which NHS steps it touched, contributor emblems, and an optional client-compressed (~40 KB JPEG) before/after snapshot stored on Supabase Storage—plus a one-tap **"Run It Again"** button to clone the loadout for a future squad.

### 2.2 Non-Functional & iPhone 5 Baseline Requirements (NFR)

Targeting an **iPhone 5** (dual-core 32-bit Apple A6, 1 GB RAM, 320x568 CSS px viewport, **iOS 10.3.4 / Safari 10.3**):

- **NFR-01 — Safari 10.3 Compatibility:** Transpiled via Vite + `@vitejs/plugin-legacy` (`iOS >= 10.3`), relying on native `fetch()` [2] without un-polyfilled `async`/`await` [3], WebGL 2.0, `ResizeObserver`, or Service Workers.
- **NFR-02 — Tight Payload & Memory Budget:** Initial HTML, CSS, and JS payload enforced under **150 KB gzipped** in CI (`npm run budget`), keeping active tab RAM under **80 MB**.
- **NFR-03 — 320 px Portrait Ergonomics:** Zero horizontal page scroll at 320 px width and minimum **44x44 CSS px** outdoor touch targets.
- **NFR-04 — Battery & Flaky-Network Resilience:** On-demand geolocation only, `localStorage` caching of the active Field Plan, and resilient REST/polling fallback outdoors.
- **NFR-05 — 100% Free-Tier Hosting:** Deployed automatically via GitHub Actions to **GitHub Pages** and backed by **Supabase Free**.

### 2.3 Safety, Privacy & Hyper-Local Trust Requirements (SR)

- **SR-01 — No Live Player Tracking:** Live player GPS is never broadcast to other players; only public challenge pins appear.
- **SR-02 — Public-Venue Defaults:** Creation flows nudge players toward parks, libraries, cafes, and community halls rather than private residential addresses.
- **SR-03 — Group Visibility & Minimum Squad Size:** Completed raids require at least two verified participants, with clear squad rosters and *"Bring a Buddy"* friendliness.
- **SR-04 — Graduated Trust & One-Tap Reporting:** Public browsing is open; creating/editing requires lightweight authentication, with one-tap reporting on every challenge.
- **SR-05 — Inclusion & Accessibility Tags:** Templates include optional quick tags (*Beginner-Friendly*, *Step-Free Access*, *Kid-Friendly*, *Quiet/Introvert-Friendly*).

## 3. Gameplay Architecture — Squad Raid, Kanban War-Room & Raid Legacies

The live experience runs through four connected stages:

1. **Scout & Drop Beacon (Map):** Browse scheduled raids (pulsing emerald Charge Rings), undated Open Beacons (warm amber ideas waiting for a squad to set a date), and completed Raid Legacies (soft gold historical markers). Filter by any of the 5 NHS wellbeing steps.
2. **Muster & Sprint (Kanban War-Room):** Tap any beacon to open a 320 px–friendly War-Room with three one-tap lanes (*Needed / Claimed / Ready*). Claim Role, Gear, and Prep cards, propose or vote on a date if the beacon is undated, trigger Co-op Synergy Bonuses (*Skill Bridge*, *Weatherproof Squad*, *Warm Welcome*), and hit **Ready Up** 24 hours before launch.
3. **IRL Co-op Raid (On-Site):** Enter the 4-character Squad Handshake Code on arrival, switch to the calm eyes-up Field Plan, and tick off sprint milestones together.
4. **Raid Legacy (History & Progression):** Verify completion together, enjoy a lightweight Canvas 2D celebration, swap Peer Kudos, optionally attach a ~40 KB compressed snapshot, and plant the permanent Legacy Pin on your neighbourhood map.

## 4. Tech Stack (Locked)

- **Frontend:** Preact + TypeScript + Vite (`@vitejs/plugin-legacy` targeting `iOS >= 10.3`) + Leaflet (`preferCanvas: true`) + HTML5 Canvas 2D FX + custom ~2.5 KB `fetch()` Supabase client.
- **Map Tiles:** OpenStreetMap standard raster tiles (`https://tile.openstreetmap.org/{z}/{x}/{y}.png`) complying with OSM Tile Usage Policy [4], configurable via `VITE_MAP_TILE_URL`.
- **Static Host & CI/CD:** GitHub Pages (`https://wetheinstigators.github.io/`) [5] deployed automatically on push to `main` via GitHub Actions.
- **Backend:** Supabase Free (`eu-west-2` London) [6] providing PostgreSQL + PostGIS, Auth, Realtime, Row Level Security, and 1 GB Storage (`raid-legacies` bucket with 100 KB hard upload cap).

## References

[1]: https://www.nhs.uk/mental-health/self-help/guides-tools-and-activities/five-steps-to-mental-wellbeing/ "NHS 5 Steps to Mental Wellbeing"
[2]: https://www.testmuai.com/learning-hub/fetch-api-browser-support/ "Fetch API Browser Support Features Limitations"
[3]: https://www.testmuai.com/learning-hub/async-functions-browser-support/ "Async Functions Browser Support Features Limitations"
[4]: https://operations.osmfoundation.org/policies/tiles/ "OpenStreetMap Foundation Tile Usage Policy"
[5]: https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits "GitHub Pages Usage Limits Documentation"
[6]: https://supabase.com/pricing "Supabase Pricing and Free Plan Limits"
