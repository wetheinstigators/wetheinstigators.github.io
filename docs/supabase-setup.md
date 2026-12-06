# Supabase Free Setup & CI Wiring Guide

## Live Project Summary

- **Project Name:** `we-the-instigators`
- **Project Ref (`SUPABASE_PROJECT_ID`):** `bsccxbqbafguuwkpcjdl`
- **Region:** `eu-west-2` (London)
- **API URL (`VITE_SUPABASE_URL`):** `https://bsccxbqbafguuwkpcjdl.supabase.co`
- **Publishable Key (`VITE_SUPABASE_ANON_KEY`):** Safe for public static client builds; all write operations are protected by PostgreSQL Row Level Security (RLS).

## 1. Enable Automated SQL Migration Deploys in GitHub Actions

The initial schema (`supabase/migrations/20261206141445_initial_schema.sql`) is already applied to the live database. To enable **zero-touch automatic migration pushes** whenever future SQL files are merged into `main`:

1. Create a Supabase Personal Access Token at `https://supabase.com/dashboard/account/tokens`.
2. Open your repository's **Settings -> Secrets and variables -> Actions -> Secrets** and add:
   - `SUPABASE_ACCESS_TOKEN` — Your Supabase Personal Access Token.
   - `SUPABASE_DB_PASSWORD` — Your project database password (can be reset under Supabase Dashboard -> Project Settings -> Database).
3. Push any new migration under `supabase/migrations/` and `.github/workflows/supabase-migrations.yml` will automatically run `supabase db push`.

## 2. Recommended Supabase Auth Configuration

Under **Supabase Dashboard -> Authentication -> URL Configuration**:

- Set **Site URL** to `https://wetheinstigators.github.io/`
- Add `https://wetheinstigators.github.io/**` and `http://localhost:5173/**` to **Redirect URLs**

Under **Authentication -> Sign In / Providers**:

- **Email (Magic Link / OTP)** is enabled by default.
- *(Recommended for lowest friction)* Toggle **Allow anonymous sign-ins** ON so first-time neighbours can tap "Join Squad as Guest" in one tap and upgrade to an email account later.

## 3. Free-Tier Guardrails

- **7-Day Pause Protection:** `.github/workflows/supabase-keepalive.yml` performs a single lightweight read every 5 days so the database stays awake while your initial local community forms.
- **Storage Cap:** The `raid-legacies` Storage bucket enforces a **100 KB per-file limit** and the frontend compresses photos to ~40 KB JPEG so the 1 GB free allowance lasts for thousands of local raids.
