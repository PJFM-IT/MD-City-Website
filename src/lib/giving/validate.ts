// Checks a submitted giving form (the checks at the top of the original paynow.php).
import type { NewGiving } from "./db";
import type { Fields } from "./signing";
import { minimum } from "./env";
import { COUNTRIES, MAXIMUM, PRESETS, PURPOSES, TITLES, isCurrency, money } from "./settings";

export type FormErrors = Partial<Record<string, string>>;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^\+?[0-9 ()-]{7,20}$/;

export function validateGiving(form: Fields): { giving: NewGiving | null; errors: FormErrors } {
  const errors: FormErrors = {};
  const text = (name: string, max: number) => (form[name] ?? "").trim().slice(0, max);

  const currency = form.currency;
  if (!isCurrency(currency)) errors.currency = "Choose a currency.";

  let amount = NaN;
  if (isCurrency(currency)) {
    const choice = form.amount_choice ?? "";
    if (choice === "custom") {
      const typed = (form.custom_amount ?? "").replace(/,/g, "").trim();
      amount = /^\d+(\.\d{1,2})?$/.test(typed) ? Number(typed) : NaN;
    } else if (/^\d+$/.test(choice)) {
      amount = PRESETS[currency][Number(choice)] ?? NaN;
    }

    if (Number.isNaN(amount)) {
      errors.amount = "Choose an amount or type your own.";
    } else if (amount < minimum(currency)) {
      errors.amount = `The smallest amount is ${money(currency, minimum(currency))}.`;
    } else if (amount > MAXIMUM[currency]) {
      errors.amount = `For amounts over ${money(currency, MAXIMUM[currency])}, please contact us.`;
    }
  }

  const purpose = form.purpose ?? "";
  if (!PURPOSES.includes(purpose)) errors.purpose = "Choose what your giving is for.";

  const title = form.title ?? "";
  if (title && !TITLES.includes(title)) errors.title = "Choose a title.";

  const firstName = text("first_name", 60);
  if (!firstName) errors.first_name = "Enter your first name.";

  const lastName = text("last_name", 60);
  if (!lastName) errors.last_name = "Enter your last name.";

  const email = text("email", 120);
  if (!EMAIL.test(email)) errors.email = "Enter a valid email address.";

  const phone = text("phone", 20);
  if (!PHONE.test(phone)) errors.phone = "Enter a valid phone number.";

  const country = form.country ?? "";
  if (!COUNTRIES.includes(country)) errors.country = "Choose your country.";

  const address = text("address", 300);

  if (Object.keys(errors).length > 0 || !isCurrency(currency)) return { giving: null, errors };

  return {
    giving: {
      title: title || null,
      first_name: firstName,
      last_name: lastName,
      email,
      phone,
      country,
      address: address || null,
      purpose,
      currency,
      amount,
    },
    errors,
  };
}
