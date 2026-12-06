# Contributing to We the Instigators

We track all gameplay changes, bug fixes, infrastructure updates, and documentation revisions through **GitHub Issues** and the **We the Instigators — Roadmap** Project board.

## Workflow

1. **Start with an Issue:** Open or claim an Issue using the templates in `.github/ISSUE_TEMPLATE/` and ensure it is added to the organisation Project board.
2. **Keep Documentation Current:** If your change modifies a requirement (FR/NFR/SR), gameplay mechanic, or database table, update `docs/game-design-document.md` or `docs/architecture.md` in the same pull request.
3. **Respect the iPhone 5 Baseline (NFR-01 to NFR-04):**
   - Test UI layouts at **320x568 CSS px** with touch targets at least **44x44 px**.
   - Avoid browser APIs unsupported on iOS 10.3 Safari (`ResizeObserver`, `WebGL 2`, un-polyfilled `async/await` outside Vite legacy output).
   - Run `npm run build && npm run budget` and verify both modern and legacy gzipped bundles stay below **150 KB**.
4. **Database Migrations:** Place all PostgreSQL schema or RLS edits in timestamped SQL files under `supabase/migrations/`. Never edit previously deployed migration files in place.
