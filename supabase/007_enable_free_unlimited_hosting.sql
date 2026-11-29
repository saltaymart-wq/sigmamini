-- ============================================================================
-- Migration 007: Enable 100% Free Unlimited Bot Hosting for All Creators & Public
-- Run once in Supabase SQL Editor (Project: yitbcymbhnyviyvdhkmo)
-- Safe & idempotent: can be run anytime without losing data.
-- ============================================================================

-- 1. Ensure columns and constraints exist
ALTER TABLE public.creators
ADD COLUMN IF NOT EXISTS is_unlimited BOOLEAN NOT NULL DEFAULT TRUE;

ALTER TABLE public.creators DROP CONSTRAINT IF EXISTS creators_max_pairs_check;
ALTER TABLE public.creators
  ADD CONSTRAINT creators_max_pairs_check CHECK (max_pairs >= 0);

-- 2. Set default values for all FUTURE signups to be Unlimited PRO
ALTER TABLE public.creators ALTER COLUMN is_unlimited SET DEFAULT TRUE;
ALTER TABLE public.creators ALTER COLUMN max_pairs SET DEFAULT 9999;
ALTER TABLE public.creators ALTER COLUMN plan SET DEFAULT 'pro';

-- 3. Upgrade ALL EXISTING creators to Unlimited PRO immediately
UPDATE public.creators
SET
  is_unlimited = TRUE,
  max_pairs = 9999,
  plan = 'pro',
  updated_at = NOW();

-- 4. Set Global Platform Controls to high limits so free quota never blocks anyone
UPDATE public.platform_controls
SET
  free_max_bots = 500,
  pro_max_bots = 500,
  pro_referrals_required = 1
WHERE id = 'global';

-- 5. Verification Query: Run this to confirm all accounts are now Unlimited
SELECT id, username, bot_name, plan, max_pairs, is_unlimited
FROM public.creators
ORDER BY updated_at DESC
LIMIT 10;
