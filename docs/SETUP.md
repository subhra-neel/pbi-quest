# Setup

## Supabase

The app shares the existing Supabase project with polyglot. Its only table is
`public.pbi_progress` (see `supabase/migrations/0001_pbi_progress.sql`), with
row-level security so each signed-in user can only read and write their own row.
Nothing of polyglot's is touched; the same login works for both apps.

Auth settings live in the Supabase dashboard (Authentication):

- **Email** sign-in enabled. If "Confirm email" is on, new accounts must click
  the emailed link before signing in; the built-in mailer only sends a few
  emails an hour.
- **URL Configuration**: add the Vercel address (and `http://localhost:3000`)
  to the allowed redirect URLs so magic links return to PBI Quest.

## Vercel

Project `pbi-quest` (team subhra-s-team), linked to this repository: every push to `main` deploys to production, other branches get preview URLs.

Environment variables (Production, Preview, Development):

| Name | Value |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | the project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | the publishable (`sb_publishable_…`) key |

Without them the app still works; progress just stays in the browser.

## Runtime downloads

Python and R engines load on first use from public CDNs
(`cdn.jsdelivr.net/pyodide`, `webr.r-wasm.org`), and fonts from Google Fonts.
DAX, M and SQL are bundled with the app.
