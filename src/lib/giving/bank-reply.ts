// The bank's reply, posted by the giver's browser to /give/return or /give/cancel
// (return.php and cancel.php in the original app).
import { bankProfile } from "./env";
import { EMAILED_STATUSES, sendGivingEmail } from "./email";
import { findGiving, logEvent, recordBankAnswer, type Giving } from "./db";
import { bankAmount, isCurrency } from "./settings";
import { formFields, signatureIsValid } from "./signing";

const DECISIONS = ["ACCEPT", "DECLINE", "REVIEW", "ERROR", "CANCEL"];

export interface BankReply {
  /** The reply was signed with our secret key, so it really came from the bank. */
  verified: boolean;
  /** The giving as it is now saved, or null when the reply could not be trusted or matched. */
  giving: Giving | null;
}

export async function handleBankReply(request: Request, kind: "bank_reply" | "bank_cancel"): Promise<BankReply> {
  const fields = await formFields(request);
  const currency = fields.req_currency;
  const orderNumber = fields.req_reference_number ?? "";
  const decision = (fields.decision ?? "").toUpperCase();

  let verified = false;
  if (isCurrency(currency)) {
    try {
      verified = signatureIsValid(fields, bankProfile(currency).secretKey);
    } catch {
      verified = false;
    }
  }

  // Log every reply exactly as it arrived, trusted or not.
  await logEvent(orderNumber, kind, {
    decision,
    reasonCode: fields.reason_code,
    signatureValid: verified,
    detail: fields,
  });

  if (!verified) return { verified, giving: null };

  const giving = await findGiving(orderNumber);
  if (!giving) return { verified, giving: null };

  let status = kind === "bank_cancel" ? "CANCEL" : DECISIONS.includes(decision) ? decision : "ERROR";
  const paidAmount = status === "ACCEPT" ? fields.auth_amount || fields.req_amount || null : null;

  // A payment for a different amount or currency than the giving is held back for a person to check.
  if (status === "ACCEPT" && (currency !== giving.currency || bankAmount(fields.req_amount ?? 0) !== bankAmount(giving.amount))) {
    status = "MISMATCH";
  }

  const changed = await recordBankAnswer(orderNumber, {
    status,
    reasonCode: fields.reason_code ?? "",
    message: fields.message ?? "",
    bankTransactionId: fields.transaction_id ?? "",
    cardNo: fields.req_card_number ?? "",
    cardType: fields.card_type_name ?? "",
    paidAmount,
  });

  const saved = await findGiving(orderNumber);

  // The email (receipt, rejected or unsuccessful) goes out once: only when this reply is the one
  // that recorded the bank's answer.
  if (changed && saved && EMAILED_STATUSES.includes(saved.payment_status)) {
    // Whatever goes wrong with the email, the giver must still see their receipt.
    const email = await sendGivingEmail(saved).catch((error: unknown) => ({ sent: false as const, reason: String(error) }));
    if (!email.sent) console.error(`[giving] ${saved.payment_status} email for ${orderNumber} not sent: ${email.reason}`);
    const base = { to: saved.email, status: saved.payment_status };
    await logEvent(orderNumber, email.sent ? "email_sent" : "email_failed", {
      detail: email.sent ? { ...base, messageId: email.messageId } : { ...base, reason: email.reason },
    }).catch(() => {});
  }

  return { verified, giving: saved };
}
