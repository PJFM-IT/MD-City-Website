# Miracle Dome City — Website

Cinematic one-page site for **Miracle Dome City** (`miracle-domecity.com`).

## Stack

- **Astro** (static, SEO-friendly); only the giving pages (`/give`) run on the server
- Contact section links straight to email and phone (no form)
- Giving: Commercial Bank CyberSource Secure Acceptance + Supabase (PostgreSQL) + Brevo emails (see below)

## Getting started

```bash
npm install
npm run dev
```

## Contact

The Contact section shows the email (opens the visitor's email app) and the phone
number (tap to call on phones). The email can be changed with `PUBLIC_INQUIRY_EMAIL`
(see `.env.example`).

## Giving (`/give`)

Same mechanism as the bank's PHP sample (`pay/`, `paynow.php`, `return.php`, `cancel.php`),
rebuilt in Astro: the giving is saved as PENDING, the server signs the payment (HMAC-SHA256) and
the browser is sent to the bank's page; the bank sends the giver back with a signed reply that
is checked before the giving is updated. Every step and every bank reply is logged.

| Page | Original | What it does |
| --- | --- | --- |
| `src/pages/give/index.astro` | `index.php` | Giving form; saves the giving as PENDING |
| `src/pages/give/summary.astro` | `paynow.php` | Summary, terms, PAY NOW |
| `src/pages/give/pay.astro` | `pay/`, `pay_usd/` | Signs the payment from the database and sends the browser to the bank |
| `src/pages/give/return.astro` | `return.php` | Checks the bank's signature, records the result, shows the receipt |
| `src/pages/give/cancel.astro` | `cancel.php` | Checks the signature, records CANCEL |
| `src/pages/give/demo-bank.astro` | – | Practice bank page, only when `GIVING_DEMO=true` |

Database tables (`src/lib/giving/schema.sql`, created on first use): `giving_md_city` (one row per giving)
and `giving_md_city_log` (log of every step and every bank reply). Amounts, currencies and purposes are
in `src/lib/giving/settings.ts`.

**Try it locally:** put `GIVING_DEMO=true` in `.env`, run `npm run dev` and open `/give`. With no
`DATABASE_URL` the givings are kept in `.data/giving-demo` (delete that folder to start fresh).

**Live (Azure App Service, Node 22+):** `npm run build`, then start with `node dist/server/entry.mjs`
and set `HOST=0.0.0.0`. Set the variables from `.env.example` in the app's configuration:
`DATABASE_URL` (the Supabase "Session pooler" connection string), `GIVING_SITE_URL`,
`GIVING_LINK_SECRET`, `BREVO_API_KEY` and the bank keys `CYBS_LKR_*` (the USD gateway is switched off for now; see `CURRENCIES` in `src/lib/giving/settings.ts`). Leave `GIVING_DEMO` off.

**Testing on Vercel:** builds there use the Vercel adapter automatically. Use the Supabase "Transaction
pooler" connection string (port 6543) for `DATABASE_URL`, and the bank's test page `https://testsecureacceptance.cybersource.com/pay`
as `CYBS_BANK_URL` with the bank's test keys.

## Scripts

| Command           | Action              |
| ----------------- | ------------------- |
| `npm run dev`     | Local development   |
| `npm run build`   | Production build    |
| `npm run preview` | Preview production  |

## Page sections (SRS)

1. Hero  
2. The Vision  
3. Vision Film  
4. Explore the City  
5. Zion Grounds  
6. Carmel Hill  
7. 1,500-Bed Facility  
8. The City in Numbers  
9. A Historic Day of Giving  
10. The Hour of Prosperity  
11. The Visionary  
12. Final Hero + Contact + Footer  

## Assets

Official architectural renders and photography go in `public/images/`.

Until those arrive, sections use cinematic **placeholders** (labeled frames) matching the approved mockup layout. Keep `logo.png` for brand marks.

Replace placeholders by dropping files such as:

- `hero-aerial.jpg`
- `vision-film.jpg`
- `explore-masterplan.jpg`
- `zion-grounds.jpg` / `carmel-hill.jpg` / `facility.jpg`
- `historic-*.jpg`
- `prosperity.jpg`
- `visionary.jpg`
- `final-aerial.jpg`

…and wiring them into the matching section components.
