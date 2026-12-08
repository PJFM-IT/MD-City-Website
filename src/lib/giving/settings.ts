// Giving settings that are safe to keep in the code. Bank keys and the database address
// are secrets and live in environment variables instead (see .env.example).

// USD gateway switched off for now. To turn it back on, uncomment "USD" here and the USD lines
// below, in src/lib/giving/env.ts, astro.config.mjs and .env.example, and set the CYBS_USD_* keys.
export const CURRENCIES = ["LKR" /* , "USD" */] as const;
export type Currency = (typeof CURRENCIES)[number];

export function isCurrency(value: unknown): value is Currency {
  return typeof value === "string" && (CURRENCIES as readonly string[]).includes(value);
}

/** Amount buttons on the giving form. */
export const PRESETS: Record<Currency, number[]> = {
  LKR: [5000, 10000, 25000, 50000],
  // USD: [25, 50, 100, 250],
};

/** Smallest and largest giving accepted (GIVING_MIN_LKR can lower the minimum; see minimum() in ./env). */
export const MINIMUM: Record<Currency, number> = { LKR: 1000 /* , USD: 10 */ };
export const MAXIMUM: Record<Currency, number> = { LKR: 10_000_000 /* , USD: 50_000 */ };

/** How each currency is named on the form. */
export const CURRENCY_LABELS: Record<string, string> = { LKR: "LKR (Rs.)", USD: "USD ($)" };

/** What a giving can be for. The first is selected by default. */
export const PURPOSES = ["General giving", "Miracle Dome City building fund"];

export const TITLES = ["Mr", "Mrs", "Ms", "Dr", "Rev", "Pastor"];

export const COUNTRIES = [
  "Sri Lanka", "Australia", "Bahrain", "Canada", "France", "Germany", "India", "Ireland",
  "Italy", "Japan", "Kuwait", "Malaysia", "Maldives", "Netherlands", "New Zealand", "Norway",
  "Oman", "Qatar", "Saudi Arabia", "Singapore", "South Korea", "Sweden", "Switzerland",
  "United Arab Emirates", "United Kingdom", "United States", "Other",
];

/** Shown in the terms on the summary page, for duplicated or mistaken payments. */
export const SUPPORT_EMAIL = "info@prophetjerome.com";

/** Contact details shown on the result pages and in the emails. */
export const FAITHLINE_PHONE = "+94 11 777 4877";
export const MAIN_SITE_URL = "https://prophetjerome.com/";

/** "LKR 10,000.00" */
export function money(currency: string, amount: number | string): string {
  return `${currency} ${Number(amount).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** The amount the way the bank wants it: "10000.00" */
export function bankAmount(amount: number | string): string {
  return Number(amount).toFixed(2);
}

/** A date and time in Sri Lanka time with am/pm, e.g. "8 December 2026 at 9:35 am". */
export const givingDate = (date: Date | string | number) =>
  new Date(date).toLocaleString("en-GB", {
    timeZone: "Asia/Colombo",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
