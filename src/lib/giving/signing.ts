// CyberSource Secure Acceptance signing: the same HMAC-SHA256 method as security.php in the
// original PHP app (sign / buildDataToSign / commaSeparate), plus the check of the bank's reply.
import { createHmac, timingSafeEqual } from "node:crypto";

export type Fields = Record<string, string>;

/** The fields we sign and send, in the same order as the original paynow.php. */
export const SIGNED_FIELD_NAMES = [
  "access_key",
  "profile_id",
  "transaction_uuid",
  "signed_field_names",
  "unsigned_field_names",
  "signed_date_time",
  "locale",
  "transaction_type",
  "reference_number",
  "amount",
  "currency",
  "auth_trans_ref_no",
  "bill_to_phone",
  "bill_to_forename",
  "bill_to_surname",
  "bill_to_email",
  "override_custom_receipt_page",
  "override_custom_cancel_page",
].join(",");

export function buildDataToSign(params: Fields): string {
  return (params.signed_field_names ?? "")
    .split(",")
    .map((field) => `${field}=${params[field] ?? ""}`)
    .join(",");
}

export function sign(params: Fields, secretKey: string): string {
  return createHmac("sha256", secretKey).update(buildDataToSign(params), "utf8").digest("base64");
}

/** True when a reply really was signed with our secret key (the original return.php never checked). */
export function signatureIsValid(params: Fields, secretKey: string): boolean {
  if (!params.signature || !params.signed_field_names || !secretKey) return false;
  const expected = Buffer.from(sign(params, secretKey));
  const given = Buffer.from(params.signature);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

/** "2026-12-03T09:15:00Z", the date format the bank expects. */
export function signedDateTime(date = new Date()): string {
  return date.toISOString().replace(/\.\d{3}Z$/, "Z");
}

/** Short key that goes in a giving's summary link. */
export function orderToken(orderNumber: string, secret: string): string {
  return createHmac("sha256", secret).update(`order:${orderNumber}`).digest("base64url").slice(0, 24);
}

export function orderTokenIsValid(orderNumber: string, token: string, secret: string): boolean {
  const expected = Buffer.from(orderToken(orderNumber, secret));
  const given = Buffer.from(token);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

/** Every field of a posted form, as text. */
export async function formFields(request: Request): Promise<Fields> {
  const form = await request.formData();
  const fields: Fields = {};
  for (const [name, value] of form) fields[name] = typeof value === "string" ? value : "";
  return fields;
}
