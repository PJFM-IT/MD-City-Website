// @ts-check
import { defineConfig, envField } from 'astro/config';
import node from '@astrojs/node';
import vercel from '@astrojs/vercel';

// The site stays static. Only the giving pages (src/pages/give/) run on the server: they sign
// the payment with the bank's secret key, receive the bank's reply and write to the database.
// Live hosting is Azure (Node); Vercel is used for testing and sets VERCEL=1 during its builds.
const adapter = process.env.VERCEL ? vercel() : node({ mode: 'standalone' });

// https://astro.build/config
export default defineConfig({
  site: 'https://miracle-domecity.com',
  adapter,
  security: {
    // The bank posts its reply to /give/return and /give/cancel from its own domain, which
    // Astro's built-in check would refuse. src/middleware.ts does the same check for every
    // other address, and those two are trusted only when the bank's signature is valid.
    checkOrigin: false,
  },
  env: {
    // Read on the server when a request comes in (not baked into the build), so Azure and
    // Vercel can each set their own. See .env.example.
    schema: {
      DATABASE_URL: envField.string({ context: 'server', access: 'secret', optional: true }),
      GIVING_DEMO: envField.boolean({ context: 'server', access: 'secret', default: false }),
      GIVING_SITE_URL: envField.string({ context: 'server', access: 'secret', optional: true }),
      GIVING_LINK_SECRET: envField.string({ context: 'server', access: 'secret', optional: true }),
      CYBS_BANK_URL: envField.string({
        context: 'server',
        access: 'secret',
        default: 'https://secureacceptance.cybersource.com/pay',
      }),
      CYBS_LKR_ACCESS_KEY: envField.string({ context: 'server', access: 'secret', optional: true }),
      CYBS_LKR_PROFILE_ID: envField.string({ context: 'server', access: 'secret', optional: true }),
      CYBS_LKR_SECRET_KEY: envField.string({ context: 'server', access: 'secret', optional: true }),
      // USD gateway switched off for now (see CURRENCIES in src/lib/giving/settings.ts).
      // CYBS_USD_ACCESS_KEY: envField.string({ context: 'server', access: 'secret', optional: true }),
      // CYBS_USD_PROFILE_ID: envField.string({ context: 'server', access: 'secret', optional: true }),
      // CYBS_USD_SECRET_KEY: envField.string({ context: 'server', access: 'secret', optional: true }),
      // Smallest LKR giving. Leave unset for the normal LKR 1,000; set 10 for the bank's connectivity tests.
      GIVING_MIN_LKR: envField.number({ context: 'server', access: 'secret', optional: true }),
      // Brevo: the thank-you email after a payment is accepted.
      BREVO_API_KEY: envField.string({ context: 'server', access: 'secret', optional: true }),
      GIVING_EMAIL_FROM: envField.string({
        context: 'server',
        access: 'secret',
        default: 'noreply@giving.prophetjerome.com',
      }),
      GIVING_EMAIL_FROM_NAME: envField.string({ context: 'server', access: 'secret', default: 'Miracle Dome City' }),
      GIVING_EMAIL_OFFICE: envField.string({ context: 'server', access: 'secret', optional: true }),
    },
  },
  vite: {
    // The 3D map (three.js) is one lazily loaded chunk; it is expected to be large.
    build: { chunkSizeWarningLimit: 700 },
    // Database drivers load native/WASM files at runtime, so they are not bundled.
    ssr: { external: ['pg', '@electric-sql/pglite'] },
  },
});
