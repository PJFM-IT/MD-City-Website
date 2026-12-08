-- Giving database (PostgreSQL). Created automatically on first use; safe to run again by hand.

-- One row per giving: the same role as the billionroom_2026_nov table in the original app.
CREATE TABLE IF NOT EXISTS giving (
  id                  BIGSERIAL PRIMARY KEY,
  order_number        TEXT UNIQUE NOT NULL,          -- MDC-1501K, sent to the bank as reference_number
  title               TEXT,
  first_name          TEXT NOT NULL,
  last_name           TEXT NOT NULL,
  email               TEXT NOT NULL,
  phone               TEXT NOT NULL,
  country             TEXT NOT NULL,
  address             TEXT,
  purpose             TEXT NOT NULL,
  currency            CHAR(3) NOT NULL,
  amount              NUMERIC(12, 2) NOT NULL,
  -- PENDING until the bank answers, then the bank's decision:
  -- ACCEPT, DECLINE, REVIEW, ERROR or CANCEL (MISMATCH: paid amount did not match the giving).
  payment_status      TEXT NOT NULL DEFAULT 'PENDING',
  transaction_uuid    TEXT,                          -- the last one sent to the bank
  reason_code         TEXT,
  payment_message     TEXT,
  bank_transaction_id TEXT,
  card_no             TEXT,                          -- masked by the bank, e.g. xxxxxxxxxxxx1111
  card_type           TEXT,
  paid_amount         NUMERIC(12, 2),
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  answered_at         TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS giving_status_idx ON giving (payment_status);

-- Log of everything that happens to a giving, including every reply from the bank exactly as it
-- arrived (and replies whose signature did not check out).
CREATE TABLE IF NOT EXISTS giving_log (
  id              BIGSERIAL PRIMARY KEY,
  order_number    TEXT,
  kind            TEXT NOT NULL,                     -- created, sent_to_bank, bank_reply, bank_cancel, email_sent, email_failed
  decision        TEXT,
  reason_code     TEXT,
  signature_valid BOOLEAN,
  detail          JSONB,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS giving_log_order_idx ON giving_log (order_number);

-- Supabase also serves the public schema through its web API to anyone holding the project's
-- public (anon) key. Row Level Security with no policies closes that: only the website, which
-- connects as the database owner, can read or write these tables.
ALTER TABLE giving ENABLE ROW LEVEL SECURITY;
ALTER TABLE giving_log ENABLE ROW LEVEL SECURITY;
