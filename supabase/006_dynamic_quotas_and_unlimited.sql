-- ============================================================================
-- Migration 006: Dynamic Free/PRO Quotas, Configurable Referral Threshold &
--                Per-User Unlimited Bots Support
-- Run once in Supabase SQL Editor (Project: yitbcymbhnyviyvdhkmo)
-- Safe & idempotent: can be re-run without losing existing data.
-- ============================================================================

-- 1. Global platform quota settings on platform_controls
ALTER TABLE public.platform_controls
ADD COLUMN IF NOT EXISTS free_max_bots INTEGER NOT NULL DEFAULT 1,
ADD COLUMN IF NOT EXISTS pro_max_bots INTEGER NOT NULL DEFAULT 8,
ADD COLUMN IF NOT EXISTS pro_referrals_required INTEGER NOT NULL DEFAULT 15;

UPDATE public.platform_controls
SET
  free_max_bots = GREATEST(0, COALESCE(free_max_bots, 1)),
  pro_max_bots = GREATEST(1, COALESCE(pro_max_bots, 8)),
  pro_referrals_required = GREATEST(1, COALESCE(pro_referrals_required, 15))
WHERE id = 'global';

-- 2. Add per-user unlimited flag & lift old max_pairs <= 8 limit on creators
ALTER TABLE public.creators
ADD COLUMN IF NOT EXISTS is_unlimited BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE public.creators DROP CONSTRAINT IF EXISTS creators_max_pairs_check;
ALTER TABLE public.creators
  ADD CONSTRAINT creators_max_pairs_check CHECK (max_pairs >= 0);

-- 3. Protect is_unlimited inside creator self-update trigger (RLS anti-escalation)
CREATE OR REPLACE FUNCTION public.fn_protect_creator_privileged_cols()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role TEXT;
BEGIN
  v_role := COALESCE(
    NULLIF(current_setting('request.jwt.claim.role', true), ''),
    NULLIF((NULLIF(current_setting('request.jwt.claims', true), '')::jsonb)->>'role', ''),
    auth.role()
  );
  IF pg_trigger_depth() <= 1 AND v_role IS DISTINCT FROM 'service_role' THEN
    NEW.username := OLD.username;
    NEW.plan := OLD.plan;
    NEW.max_pairs := OLD.max_pairs;
    NEW.verified_referrals_count := OLD.verified_referrals_count;
    NEW.is_suspended := OLD.is_suspended;
    NEW.is_unlimited := OLD.is_unlimited;
  END IF;
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

-- 4. Dynamic referral-unlock trigger (reads pro_referrals_required & pro_max_bots live)
CREATE OR REPLACE FUNCTION public.fn_on_referral_verified()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count INTEGER;
  v_req_refs INTEGER := 15;
  v_pro_max INTEGER := 8;
BEGIN
  SELECT COUNT(*) INTO v_count
  FROM public.referrals
  WHERE referrer_id = NEW.referrer_id;

  SELECT
    GREATEST(1, COALESCE(pro_referrals_required, 15)),
    GREATEST(1, COALESCE(pro_max_bots, 8))
  INTO v_req_refs, v_pro_max
  FROM public.platform_controls
  WHERE id = 'global'
  LIMIT 1;

  UPDATE public.creators
  SET
    verified_referrals_count = v_count,
    plan = CASE WHEN v_count >= v_req_refs OR is_unlimited THEN 'pro' ELSE plan END,
    max_pairs = CASE
      WHEN is_unlimited THEN GREATEST(max_pairs, 9999)
      WHEN v_count >= v_req_refs THEN GREATEST(max_pairs, v_pro_max)
      ELSE max_pairs
    END,
    updated_at = NOW()
  WHERE id = NEW.referrer_id;

  RETURN NEW;
END;
$$;
