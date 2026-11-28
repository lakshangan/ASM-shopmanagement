# ASM Interiors — Furniture Shop Management System

Production-ready React + TypeScript + Supabase Furniture Shop Management System with Indian localization (`₹` INR, `DD/MM/YYYY`, `Asia/Kolkata`), atomic PostgreSQL transactions, and Row Level Security (RBAC).

## 1. Tech Stack
- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, React Router v7, TanStack Query v5, React Hook Form + Zod, Lucide React, Recharts.
- **Backend & Database:** Supabase (PostgreSQL, Auth, Storage, RLS, atomic `SECURITY DEFINER` RPCs).
- **Deployment:** Vercel (frontend) + Supabase (backend).

## 2. Supabase Setup
1. Create a new Supabase project.
2. Run the SQL migrations in order in the Supabase SQL Editor (or via `supabase db push`):
   - `supabase/migrations/001_core_schema.sql`
   - `supabase/migrations/002_rls_and_auth.sql`
   - `supabase/migrations/003_atomic_rpcs.sql`
   - `supabase/seed.sql`
3. Copy `.env.example` to `.env.local` and fill in:
   ```env
   VITE_SUPABASE_URL=https://your-project-id.supabase.co
   VITE_SUPABASE_ANON_KEY=your-supabase-anon-key
   ```
4. Sign up your first user on `/login` — the `handle_new_user()` trigger automatically assigns the `owner_admin` role to the very first registered user.

## 3. Local Development & Testing
```bash
npm install
npm run dev      # Start dev server
npm run test     # Run Vitest unit tests
npm run lint     # Run oxlint
npm run build    # TypeScript check + production Vite build
```

## 4. Vercel Deployment
1. Push repository to GitHub/GitLab/Bitbucket.
2. Import project in Vercel (framework preset: Vite).
3. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in Vercel Environment Variables.
4. `vercel.json` is included for React Router SPA rewrites.

## 5. Backup & Recovery
- Enable **Daily Automated Backups** (and Point-in-Time Recovery on Pro plans) in Supabase Dashboard → Database → Backups.
- Export periodic logical backups via `pg_dump` (using your database connection string in a secure CI/local environment, never committed to git).
- Store `supabase/migrations/` in version control as the source of truth for schema & RPCs.
