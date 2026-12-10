# AttendX — Smart Geofenced Workforce Attendance System

AttendX is a production-quality, multi-company, server-verified geofenced attendance PWA built 100% on free-tier and open-source technologies:

- **Frontend:** Next.js 16 (App Router), TypeScript, Tailwind CSS v4, Framer Motion, Lucide Icons, Recharts
- **Maps:** Leaflet + OpenStreetMap tiles (zero API keys, zero paid map quotas)
- **Backend / Database / Auth:** Supabase Free Tier (Postgres, Auth, Row Level Security, RPC, Realtime, `pg_cron`)
- **Exports:** Client-side CSV, Excel (`xlsx`), and PDF (`jsPDF` + `jspdf-autotable`)
- **Hosting:** Vercel Free Tier (provides HTTPS required by browser Geolocation API)

---

## 1. Prerequisites

- Node.js 20+
- A free [Supabase](https://supabase.com) account
- A free [Vercel](https://vercel.com) account (for deployment)

---

## 2. Step-by-Step Supabase Setup (Free Tier)

1. **Create a Supabase Project**
   - Sign in to [https://supabase.com/dashboard](https://supabase.com/dashboard) and click **New Project**.
   - Choose a name (e.g., `attendx-prod`), a strong database password, and the region closest to your offices (e.g., Singapore / Mumbai for Pakistan/MENA).
2. **Copy API Credentials**
   - Go to **Project Settings → API** and copy:
     - `Project URL` → `NEXT_PUBLIC_SUPABASE_URL`
     - `anon` public key → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
     - `service_role` secret key → `SUPABASE_SERVICE_ROLE_KEY` (**never expose in client code**)
3. **Run SQL Migrations in Order**
   - Open **SQL Editor → New Query** in Supabase Dashboard and run each file sequentially:
     1. [`supabase/migrations/001_schema.sql`](supabase/migrations/001_schema.sql) — tables, enums, constraints, indexes, Realtime publication
     2. [`supabase/migrations/002_rls_policies.sql`](supabase/migrations/002_rls_policies.sql) — Row Level Security policies enforcing strict `company_id` and role isolation
     3. [`supabase/migrations/003_functions_and_cron.sql`](supabase/migrations/003_functions_and_cron.sql) — `haversine_distance_m`, server-side `mark_attendance` RPC, `process_daily_attendance_eod()`, and `pg_cron` schedule
     4. [`supabase/migrations/004_seed.sql`](supabase/migrations/004_seed.sql) — sample companies (`AAA Company` at Kalma Chowk, Lahore & `BBB Company` in Islamabad), offices, shifts, rules, leave types, and holidays
   - *Optional:* If `pg_cron` wasn't enabled automatically, enable **pg_cron** in **Database → Extensions**, then re-run section 4 of `003_functions_and_cron.sql`. You can also trigger EOD processing anytime from `/admin` via **Run EOD Sync**.
4. **Disable Public Sign-ups in Supabase Auth**
   - Go to **Authentication → Providers → Email** and ensure **Enable Sign Ups** is turned **OFF** (or leave disabled in UI—AttendX also blocks public registration with no sign-up route and RLS).

---

## 3. Local Development & Creating Your First Admin + Sample Employees

1. Install dependencies:
   ```bash
   npm install
   ```
2. Create `.env.local` from `.env.example`:
   ```bash
   cp .env.example .env.local
   ```
   Fill in `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`.
3. Seed your first **Super Admin** and **10 sample employees** (5 in AAA Company, 5 in BBB Company):
   ```bash
   npm run seed
   ```
   - Default Super Admin: `admin@attendx.app` / `Admin@123456!` (or whatever you set in `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`)
   - Sample Employee (AAA Company — Kalma Chowk, Lahore): `ali.raza@aaacompany.pk` / `TempPass@123` (forced password change on first login)
   - Sample Employee (BBB Company — Blue Area, Islamabad): `zainab.khan@bbbcompany.pk` / `TempPass@123`
4. Start the local dev server:
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

> **Note on HTTPS for Geolocation:** Browsers permit Geolocation on `http://localhost`, but on real phones over LAN/production, the site **must** be served over **HTTPS** (Vercel provides HTTPS automatically).

---

## 4. How to Set an Office Geofence on the Map

1. Sign in as **Super Admin** (`admin@attendx.app`) → open **Companies** (`/admin/companies`).
2. Select a company (or create a new company) and click **Add Office** or **Edit Map Pin**.
3. Click anywhere on the interactive OpenStreetMap canvas to move the office pin (or click **Use my current location**), set the **Radius (m)** (default `50 m`), and save.

---

## 5. Deploying to Vercel (Free Tier)

1. Push this repository to GitHub/GitLab/Bitbucket.
2. Import the repository in [https://vercel.com/new](https://vercel.com/new).
3. Add the following **Environment Variables** in Vercel Project Settings:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `NEXT_PUBLIC_APP_NAME=AttendX`
   - `NEXT_PUBLIC_APP_URL=https://your-app.vercel.app`
4. Click **Deploy**. Vercel automatically serves the app over HTTPS so mobile GPS & PWA installability work out of the box.

---

## 6. Testing & Manual QA Checklist

Run automated unit and migration/validation tests:
```bash
npm test
```

### Manual QA Checklist
- [ ] **Inside radius (<= 50 m):** Employee at `31.5043, 74.3306` with accuracy `12 m` checks in successfully and receives `Present` / `Late` status based on server time.
- [ ] **Outside radius (51 m+ / 60 m):** Punch at `31.50484, 74.3306` (~60 m away) is rejected by `mark_attendance` RPC with `"You are 60 m away from Kalma Chowk HQ (allowed radius: 50 m)."` and logged in `attendance_attempts`.
- [ ] **Low GPS accuracy (> 30 m):** Punch with `accuracy = 45` is rejected with `"GPS accuracy too low (45 m). Maximum allowed accuracy is 30 m."`.
- [ ] **Permission denied:** Denying browser location displays the Android Chrome & iPhone Safari instructions.
- [ ] **Multi-company RLS isolation:** Employee from AAA Company cannot query BBB Company employees, offices, or attendance records; attempting to visit `/admin` redirects to `/employee` and `/api/admin/*` returns `403 Forbidden`.
- [ ] **First-login password change:** New employee logging in with `TempPass@123` is forced to `/change-password` before reaching `/employee`.
- [ ] **Suspicious activity detection:** Mock GPS indicator, identical zero-accuracy coordinates, or impossible speed jumps appear under `/admin` → **Suspicious Activity** and `/admin/attendance` → **All Punch Attempts**.

---

## 7. Known Limitations (Free-Tier / Web Browser Constraints)

- **Browser Geolocation & Anti-Spoofing Honesty:** Standard web apps cannot access OS-level root/developer-mode mock-location flags on iOS/Android the way native apps can. AttendX mitigates spoofing on the server using server-side Haversine distance, strict GPS accuracy thresholds (`<= 30 m`), impossible travel-speed jump detection, identical zero-accuracy coordinate flagging, shared-device detection, optional 1-device-per-employee binding, and immutable attempt logging.
- **No Offline Punch Queuing:** By design, offline punches are never queued so client clocks cannot be manipulated; employees must have an active connection to punch in/out.
- **Supabase Free Tier Pausing:** Free Supabase projects pause after 7 days of zero database activity; any login or cron trigger wakes or keeps it active.
