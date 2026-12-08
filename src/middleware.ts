import { defineMiddleware } from "astro:middleware";
import { GIVING_SITE_URL } from "astro:env/server";

// Astro's own origin check (security.checkOrigin) is off because the bank posts its reply from
// its own domain. This does the same check for every form post except those two addresses,
// which are trusted only when the bank's signature is valid (see src/lib/giving/bank-reply.ts).
const BANK_REPLY_PATHS = new Set(["/give/return", "/give/cancel"]);
const FORM_TYPES = ["application/x-www-form-urlencoded", "multipart/form-data", "text/plain"];

export const onRequest = defineMiddleware((context, next) => {
  if (context.isPrerendered) return next();

  const { request, url } = context;
  const path = url.pathname.replace(/\/$/, "") || "/";
  const type = (request.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();

  if (["POST", "PUT", "PATCH", "DELETE"].includes(request.method) && FORM_TYPES.includes(type) && !BANK_REPLY_PATHS.has(path)) {
    const origin = request.headers.get("origin");
    // Behind Azure's front end the server may see an internal address, so the public one counts too.
    const allowed = [url.origin, GIVING_SITE_URL ? new URL(GIVING_SITE_URL).origin : null];
    if (!origin || !allowed.includes(origin)) {
      return new Response("Cross-site form submissions are not allowed.", { status: 403 });
    }
  }

  return next();
});
