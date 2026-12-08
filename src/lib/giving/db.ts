// Giving records: the same role as class.pay.php in the original app.
// Live and on Vercel: the Supabase PostgreSQL database at DATABASE_URL (any PostgreSQL works).
// Practice mode without DATABASE_URL: PGlite, a Postgres that runs inside Node and keeps its
// data in .data/giving-demo, so the same SQL runs everywhere.
import { mkdirSync } from "node:fs";
import { randomInt } from "node:crypto";
import { DATABASE_URL } from "astro:env/server";
import { DEMO } from "./env";
import schema from "./schema.sql?raw";

type Row = Record<string, unknown>;

interface Database {
  query<T extends Row = Row>(sql: string, params?: unknown[]): Promise<{ rows: T[]; rowCount: number }>;
  exec(sql: string): Promise<void>;
}

export interface Giving {
  id: string;
  order_number: string;
  title: string | null;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  country: string;
  address: string | null;
  purpose: string;
  currency: string;
  amount: string;
  payment_status: string;
  transaction_uuid: string | null;
  reason_code: string | null;
  payment_message: string | null;
  bank_transaction_id: string | null;
  card_no: string | null;
  card_type: string | null;
  paid_amount: string | null;
  created_at: Date | string;
  answered_at: Date | string | null;
}

export type NewGiving = Pick<
  Giving,
  "title" | "first_name" | "last_name" | "email" | "phone" | "country" | "address" | "purpose" | "currency"
> & { amount: number };

let connection: Promise<Database> | undefined;

/**
 * Supabase accepts encrypted connections but its connection strings do not ask for them, so the
 * connection is encrypted here. Its certificate is signed by Supabase's own authority, which Node
 * does not know, so it is not checked against a known list. An sslmode in DATABASE_URL wins.
 */
function sslFor(url: string): { rejectUnauthorized: boolean } | undefined {
  const { hostname, searchParams } = new URL(url);
  if (searchParams.has("sslmode")) return undefined;
  if (/\.supabase\.(co|com)$/.test(hostname)) return { rejectUnauthorized: false };
  return undefined;
}

async function connect(): Promise<Database> {
  let db: Database;

  if (DATABASE_URL) {
    const { default: pg } = await import("pg");
    const pool = new pg.Pool({ connectionString: DATABASE_URL, max: 5, ssl: sslFor(DATABASE_URL) });
    db = {
      async query(sql, params) {
        const result = await pool.query(sql, params);
        return { rows: result.rows, rowCount: result.rowCount ?? 0 };
      },
      async exec(sql) {
        await pool.query(sql);
      },
    };
  } else if (DEMO) {
    const { PGlite } = await import("@electric-sql/pglite");
    // Vercel's file system is read-only, so a practice run there keeps its data in memory.
    let dataDir: string | undefined;
    if (!process.env.VERCEL) {
      dataDir = ".data/giving-demo";
      mkdirSync(dataDir, { recursive: true });
    }
    const pglite = new PGlite(dataDir);
    db = {
      async query(sql, params) {
        const result = await pglite.query(sql, params);
        return { rows: result.rows as never[], rowCount: result.affectedRows ?? result.rows.length };
      },
      async exec(sql) {
        await pglite.exec(sql);
      },
    };
  } else {
    throw new Error("DATABASE_URL is not set.");
  }

  await db.exec(schema);
  return db;
}

function database(): Promise<Database> {
  connection ??= connect().catch((error) => {
    connection = undefined; // try again on the next request
    throw error;
  });
  return connection;
}

/** Save a new giving as PENDING and return it with its order number, e.g. MDC-1501K. */
export async function createGiving(giving: NewGiving): Promise<Giving> {
  const db = await database();
  const letter = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"[randomInt(26)];
  // The id is taken first so the order number can be built from it in the same statement
  // (the original inserted, then updated the row with its order number).
  const { rows } = await db.query<Giving & Row>(
    `WITH next AS (SELECT nextval(pg_get_serial_sequence('giving_md_city', 'id')) AS id)
     INSERT INTO giving_md_city (id, order_number, title, first_name, last_name, email, phone, country, address, purpose, currency, amount)
     SELECT next.id, 'MDC-' || (1500 + next.id) || $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11 FROM next
     RETURNING *`,
    [
      letter,
      giving.title,
      giving.first_name,
      giving.last_name,
      giving.email,
      giving.phone,
      giving.country,
      giving.address,
      giving.purpose,
      giving.currency,
      giving.amount.toFixed(2),
    ],
  );
  const created = rows[0];
  await logEvent(created.order_number, "created", { detail: { amount: created.amount, currency: created.currency, purpose: created.purpose } });
  return created;
}

export async function findGiving(orderNumber: string): Promise<Giving | null> {
  const db = await database();
  const { rows } = await db.query<Giving & Row>("SELECT * FROM giving_md_city WHERE order_number = $1", [orderNumber]);
  return rows[0] ?? null;
}

/** Note the transaction id about to be sent to the bank. */
export async function markSentToBank(orderNumber: string, transactionUuid: string): Promise<void> {
  const db = await database();
  await db.query("UPDATE giving_md_city SET transaction_uuid = $2 WHERE order_number = $1", [orderNumber, transactionUuid]);
  await logEvent(orderNumber, "sent_to_bank", { detail: { transaction_uuid: transactionUuid } });
}

/**
 * Record the bank's answer. Only a PENDING giving is changed, so a refreshed or repeated reply
 * cannot overwrite a finished giving. Returns true when the giving was changed.
 */
export async function recordBankAnswer(
  orderNumber: string,
  answer: {
    status: string;
    reasonCode: string;
    message: string;
    bankTransactionId: string;
    cardNo: string;
    cardType: string;
    paidAmount: string | null;
  },
): Promise<boolean> {
  const db = await database();
  const { rowCount } = await db.query(
    `UPDATE giving_md_city
        SET payment_status = $2, reason_code = $3, payment_message = $4, bank_transaction_id = $5,
            card_no = $6, card_type = $7, paid_amount = $8, answered_at = now()
      WHERE order_number = $1 AND payment_status = 'PENDING'`,
    [
      orderNumber,
      answer.status,
      answer.reasonCode,
      answer.message,
      answer.bankTransactionId,
      answer.cardNo,
      answer.cardType,
      answer.paidAmount,
    ],
  );
  return rowCount > 0;
}

export async function logEvent(
  orderNumber: string | null,
  kind: "created" | "sent_to_bank" | "bank_reply" | "bank_cancel" | "email_sent" | "email_failed",
  event: { decision?: string; reasonCode?: string; signatureValid?: boolean; detail?: unknown } = {},
): Promise<void> {
  const db = await database();
  await db.query(
    "INSERT INTO giving_md_city_log (order_number, kind, decision, reason_code, signature_valid, detail) VALUES ($1, $2, $3, $4, $5, $6)",
    [
      orderNumber || null,
      kind,
      event.decision ?? null,
      event.reasonCode ?? null,
      event.signatureValid ?? null,
      event.detail === undefined ? null : JSON.stringify(event.detail),
    ],
  );
}
