// Server-only settings, read from environment variables when a request comes in.
import {
  CYBS_BANK_URL,
  CYBS_LKR_ACCESS_KEY,
  CYBS_LKR_PROFILE_ID,
  CYBS_LKR_SECRET_KEY,
  // USD gateway switched off for now (see CURRENCIES in ./settings).
  // CYBS_USD_ACCESS_KEY,
  // CYBS_USD_PROFILE_ID,
  // CYBS_USD_SECRET_KEY,
  GIVING_DEMO,
  GIVING_MIN_LKR,
  GIVING_LINK_SECRET,
  GIVING_SITE_URL,
} from "astro:env/server";
import { MINIMUM, type Currency } from "./settings";

/**
 * Practice mode: a local database and the practice bank page at /give/demo-bank, so the whole
 * flow can be tried without the bank or real money. Never turn this on for the live site.
 */
export const DEMO = GIVING_DEMO;

export interface BankProfile {
  accessKey: string;
  profileId: string;
  secretKey: string;
}

/** The Secure Acceptance profile for a currency (LKR is the original pay/, USD is pay_usd/). */
export function bankProfile(currency: Currency): BankProfile {
  const profiles: Record<Currency, BankProfile> = {
    LKR: { accessKey: CYBS_LKR_ACCESS_KEY ?? "", profileId: CYBS_LKR_PROFILE_ID ?? "", secretKey: CYBS_LKR_SECRET_KEY ?? "" },
    // USD gateway switched off for now (see CURRENCIES in ./settings).
    // USD: { accessKey: CYBS_USD_ACCESS_KEY ?? "", profileId: CYBS_USD_PROFILE_ID ?? "", secretKey: CYBS_USD_SECRET_KEY ?? "" },
  };
  const profile = profiles[currency];
  if (profile.accessKey && profile.profileId && profile.secretKey) return profile;
  if (DEMO) {
    return { accessKey: `demo-${currency}-access`, profileId: `demo-${currency}-profile`, secretKey: `demo-${currency}-secret` };
  }
  throw new Error(`The ${currency} bank keys are not set (CYBS_${currency}_ACCESS_KEY, _PROFILE_ID, _SECRET_KEY).`);
}

/** The public address of the site, used for the bank's return and cancel addresses. */
export function siteOrigin(requestUrl: URL): string {
  return GIVING_SITE_URL ? new URL(GIVING_SITE_URL).origin : requestUrl.origin;
}

/** Where the signed payment form is sent. */
export function bankUrl(requestUrl: URL): string {
  return DEMO ? `${siteOrigin(requestUrl)}/give/demo-bank` : CYBS_BANK_URL;
}

/** Key for the links to a giving's summary page, so one giver cannot open another's. */
export function linkSecret(): string {
  if (GIVING_LINK_SECRET) return GIVING_LINK_SECRET;
  if (DEMO) return "demo-link-secret";
  throw new Error("GIVING_LINK_SECRET is not set.");
}

/** Smallest giving accepted. GIVING_MIN_LKR can lower it, e.g. to 10 for the bank's tests. */
export function minimum(currency: Currency): number {
  if (currency === "LKR" && GIVING_MIN_LKR !== undefined && GIVING_MIN_LKR > 0) return GIVING_MIN_LKR;
  return MINIMUM[currency];
}
