# EFootball Premier League (EPL)

A React + Supabase starter application for a public eFootball league with one authenticated admin.

## Features in this starter
- Public league dashboard, standings, fixtures, results and players pages
- Admin sign-in through Supabase Auth
- Add/remove players
- Randomized double round-robin fixture generation (each pair plays home and away)
- Manual score entry and automatic standings calculation
- Season creation and season switching
- Responsive black / electric-blue esports interface

## Run locally
1. Install Node.js 20 or later.
2. Extract this project.
3. Run `npm install`.
4. Copy `.env.example` to `.env`.
5. Create a Supabase project at https://supabase.com.
6. In Supabase SQL Editor, run the complete contents of `supabase/schema.sql`.
7. In Supabase Project Settings > API, copy the Project URL and anon/publishable key into `.env`.
8. In Supabase Authentication, create your admin user. Do not share the password.
9. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to `.env`.
10. Run `npm run dev` and open the local URL shown in the terminal.

## Important security setup before public launch
The SQL uses an `admin_users` allowlist: only user IDs inserted into that table can write. In Supabase Authentication, create your own admin user, copy its UUID, then run `insert into public.admin_users (user_id) values ('YOUR-AUTH-USER-UUID');` in SQL Editor. Do not enable public sign-up or add anyone else to the allowlist. Never place a Supabase service-role key in frontend environment variables.

## Fixture notes
For N players, double round-robin total fixtures = N * (N - 1). Odd player counts create bye rounds. Fixture generation should only be used before results have been recorded; the app asks for confirmation because it replaces the active season's fixture list.

## Deployment
Deploy the Vite project to Vercel or Netlify. Add the same `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` environment variables in the hosting dashboard, then redeploy.
