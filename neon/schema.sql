-- =============================================================================
-- RupeeLog — Neon Postgres Schema (Neon Auth + Neon Data API + Strict RLS)
-- =============================================================================
-- Run this in the Neon Console -> SQL Editor after enabling:
--   1. Neon Auth (Managed Better Auth)
--   2. Data API (with "Use Managed Better Auth" and "Grant public schema access")
--
-- Security notes:
--   - Every table uses Row Level Security (RLS) scoped to (select auth.user_id()).
--   - All entries are manual monthly totals; no bank CSV import is used.
--   - The rules, import_history, and pending_imports tables are legacy and unused
--     by the current app; the settings.csv_presets JSONB column stores extra app
--     payload (investments, hidden/excluded category ids, wealth toggle).
--   - Unique constraint on (user_id, id) prevents duplicate transactions.
--   - After creating your single account, run the optional owner-only
--     RESTRICTIVE policy block at the bottom for defense-in-depth lockdown.
-- =============================================================================

-- 1. Transactions
CREATE TABLE IF NOT EXISTS public.transactions (
  id text NOT NULL,
  user_id text NOT NULL DEFAULT auth.user_id(),
  date date NOT NULL,
  transaction_date text,
  month_key text NOT NULL,
  sl_no integer,
  description text NOT NULL,
  merchant text NOT NULL,
  ref_no text NOT NULL DEFAULT '',
  amount numeric(14, 2) NOT NULL CHECK (amount >= 0),
  type text NOT NULL CHECK (type IN ('DR', 'CR')),
  balance numeric(14, 2),
  balance_type text CHECK (balance_type IN ('DR', 'CR')),
  category text NOT NULL,
  source text NOT NULL CHECK (source IN ('kotak_csv', 'manual')),
  payment_mode text,
  notes text,
  tags jsonb NOT NULL DEFAULT '[]'::jsonb,
  manual_category boolean NOT NULL DEFAULT false,
  legacy_id text,
  matched_rule_keyword text,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, id)
);

CREATE INDEX IF NOT EXISTS idx_transactions_user_date
  ON public.transactions (user_id, date DESC);

CREATE INDEX IF NOT EXISTS idx_transactions_user_month
  ON public.transactions (user_id, month_key);

CREATE INDEX IF NOT EXISTS idx_transactions_user_legacy_id
  ON public.transactions (user_id, legacy_id)
  WHERE legacy_id IS NOT NULL;

-- 2. Categories
CREATE TABLE IF NOT EXISTS public.categories (
  id text NOT NULL,
  user_id text NOT NULL DEFAULT auth.user_id(),
  name text NOT NULL,
  color text NOT NULL,
  is_system boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, id),
  UNIQUE (user_id, name)
);

-- 3. Categorization Rules
CREATE TABLE IF NOT EXISTS public.rules (
  id text NOT NULL,
  user_id text NOT NULL DEFAULT auth.user_id(),
  keyword text NOT NULL,
  category text NOT NULL,
  match_type text NOT NULL DEFAULT 'contains',
  priority integer NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, id)
);

CREATE INDEX IF NOT EXISTS idx_rules_user_priority
  ON public.rules (user_id, priority ASC);

-- 4. Import History (metadata only — raw CSV files are never stored)
CREATE TABLE IF NOT EXISTS public.import_history (
  id text NOT NULL,
  user_id text NOT NULL DEFAULT auth.user_id(),
  file_name text NOT NULL,
  imported_at timestamptz NOT NULL,
  total_rows integer NOT NULL DEFAULT 0,
  imported_count integer NOT NULL DEFAULT 0,
  duplicate_count integer NOT NULL DEFAULT 0,
  uncategorized_count integer NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, id)
);

-- 5. User Settings (one row per user)
CREATE TABLE IF NOT EXISTS public.settings (
  user_id text PRIMARY KEY DEFAULT auth.user_id(),
  theme_preference text NOT NULL DEFAULT 'system'
    CHECK (theme_preference IN ('system', 'light', 'dark')),
  true_personal_spending boolean NOT NULL DEFAULT true,
  excluded_categories jsonb NOT NULL DEFAULT '["Transfers","Investments"]'::jsonb,
  last_backup_at timestamptz,
  dismissed_match_pairs jsonb NOT NULL DEFAULT '[]'::jsonb,
  csv_presets jsonb NOT NULL DEFAULT '[]'::jsonb,
  local_migrated_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 6. Unfinished Import Review (one active review per user, synced across devices)
CREATE TABLE IF NOT EXISTS public.pending_imports (
  user_id text PRIMARY KEY DEFAULT auth.user_id(),
  state jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- =============================================================================
-- Privileges for the Neon Data API 'authenticated' role
-- (Public/anonymous access is intentionally NOT granted.)
-- =============================================================================
GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.transactions,
  public.categories,
  public.rules,
  public.import_history,
  public.settings,
  public.pending_imports
TO authenticated;

REVOKE ALL ON
  public.transactions,
  public.categories,
  public.rules,
  public.import_history,
  public.settings,
  public.pending_imports
FROM anon, public;

-- =============================================================================
-- Row Level Security (RLS) on every table
-- =============================================================================
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.import_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pending_imports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "users_own_transactions" ON public.transactions;
CREATE POLICY "users_own_transactions"
  ON public.transactions FOR ALL TO authenticated
  USING ((select auth.user_id()) = user_id)
  WITH CHECK ((select auth.user_id()) = user_id);

DROP POLICY IF EXISTS "users_own_categories" ON public.categories;
CREATE POLICY "users_own_categories"
  ON public.categories FOR ALL TO authenticated
  USING ((select auth.user_id()) = user_id)
  WITH CHECK ((select auth.user_id()) = user_id);

DROP POLICY IF EXISTS "users_own_rules" ON public.rules;
CREATE POLICY "users_own_rules"
  ON public.rules FOR ALL TO authenticated
  USING ((select auth.user_id()) = user_id)
  WITH CHECK ((select auth.user_id()) = user_id);

DROP POLICY IF EXISTS "users_own_import_history" ON public.import_history;
CREATE POLICY "users_own_import_history"
  ON public.import_history FOR ALL TO authenticated
  USING ((select auth.user_id()) = user_id)
  WITH CHECK ((select auth.user_id()) = user_id);

DROP POLICY IF EXISTS "users_own_settings" ON public.settings;
CREATE POLICY "users_own_settings"
  ON public.settings FOR ALL TO authenticated
  USING ((select auth.user_id()) = user_id)
  WITH CHECK ((select auth.user_id()) = user_id);

DROP POLICY IF EXISTS "users_own_pending_imports" ON public.pending_imports;
CREATE POLICY "users_own_pending_imports"
  ON public.pending_imports FOR ALL TO authenticated
  USING ((select auth.user_id()) = user_id)
  WITH CHECK ((select auth.user_id()) = user_id);

-- =============================================================================
-- OPTIONAL SINGLE-OWNER LOCKDOWN (Strongly recommended!)
-- After signing up ONCE as yourself:
--   1. Run:  SELECT id, email FROM neon_auth.user;
--   2. Copy your user `id` value below, uncomment, and run this block.
--   Even if another account were ever created, Postgres will block it on every table.
-- =============================================================================
/*
DO $$
DECLARE
  owner_id text := 'REPLACE_WITH_YOUR_USER_ID';
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'transactions', 'categories', 'rules', 'import_history', 'settings', 'pending_imports'
  ]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS "owner_lockdown" ON public.%I', tbl);
    EXECUTE format(
      'CREATE POLICY "owner_lockdown" ON public.%I AS RESTRICTIVE FOR ALL TO authenticated USING ((select auth.user_id()) = %L) WITH CHECK ((select auth.user_id()) = %L)',
      tbl, owner_id, owner_id
    );
  END LOOP;
END $$;
*/
