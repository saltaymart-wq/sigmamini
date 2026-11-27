-- ============================================================================
-- SIGMA MINI SAAS PLATFORM :: MULTI-TENANT CREATORS, 15-REF PRO UNLOCK & 40x40 WORKERS
-- Run once in Supabase SQL Editor (Project: yitbcymbhnyviyvdhkmo)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. CREATORS (Tenants)
CREATE TABLE IF NOT EXISTS public.creators (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL,
  bot_name TEXT NOT NULL DEFAULT 'SIGMA MD',
  owner_name TEXT NOT NULL DEFAULT 'Bot Owner',
  owner_number TEXT NOT NULL,
  menu_pic_url TEXT DEFAULT '',
  channel_link TEXT DEFAULT '',
  channel_jid TEXT DEFAULT '',
  channel_name TEXT DEFAULT '',
  plan TEXT NOT NULL DEFAULT 'free' CHECK (plan IN ('free', 'pro')),
  max_pairs INTEGER NOT NULL DEFAULT 1 CHECK (max_pairs >= 0 AND max_pairs <= 8),
  verified_referrals_count INTEGER NOT NULL DEFAULT 0 CHECK (verified_referrals_count >= 0),
  referred_by TEXT DEFAULT NULL,
  is_suspended BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT creators_username_valid CHECK (
    username ~ '^[a-z0-9_-]{3,24}$' AND
    username NOT IN (
      'admin', 'api', 'create', 'login', 'signup', 'register', 'dashboard',
      'pair', 'pool', 'health', 'ping', 'static', 'assets', '_next', 'public', 'robots', 'sitemap'
    )
  )
);

CREATE INDEX IF NOT EXISTS idx_creators_username ON public.creators (username);
CREATE INDEX IF NOT EXISTS idx_creators_owner_number ON public.creators (owner_number);

-- 2. WORKER NODES (Up to 40+ Mini Bot Heroku/VPS Dynos x 40 Bots/Dyno)
CREATE TABLE IF NOT EXISTS public.worker_nodes (
  id TEXT PRIMARY KEY,
  base_url TEXT NOT NULL UNIQUE,
  max_sessions INTEGER NOT NULL DEFAULT 40,
  active_sessions INTEGER NOT NULL DEFAULT 0,
  ram_mb INTEGER NOT NULL DEFAULT 0,
  accepting_pairs BOOLEAN NOT NULL DEFAULT TRUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  last_heartbeat_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Seed primary live Mini Bot node
INSERT INTO public.worker_nodes (id, base_url, max_sessions, active_sessions, is_active)
VALUES ('mini-1', 'https://sigmaminibot-8fdafb0f00ef.herokuapp.com', 40, 0, TRUE)
ON CONFLICT (id) DO NOTHING;

-- 3. BOT INSTANCES (Active / Pairing / Disconnected WhatsApp Sessions)
CREATE TABLE IF NOT EXISTS public.bot_instances (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id UUID REFERENCES public.creators(id) ON DELETE SET NULL,
  phone_number TEXT NOT NULL UNIQUE,
  worker_node_id TEXT REFERENCES public.worker_nodes(id) ON DELETE SET NULL,
  pending_referral TEXT DEFAULT NULL,
  status TEXT NOT NULL DEFAULT 'pairing' CHECK (status IN ('pairing', 'connected', 'disconnected', 'logged_out')),
  last_connected_at TIMESTAMPTZ DEFAULT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_bot_instances_creator ON public.bot_instances (creator_id, status);
CREATE INDEX IF NOT EXISTS idx_bot_instances_worker ON public.bot_instances (worker_node_id, status);

-- 4. VERIFIED REFERRALS (Strictly increments ONLY on WhatsApp connection === 'open')
CREATE TABLE IF NOT EXISTS public.referrals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  referrer_id UUID NOT NULL REFERENCES public.creators(id) ON DELETE CASCADE,
  referrer_username TEXT NOT NULL,
  referred_phone TEXT NOT NULL UNIQUE, -- 1 unique WhatsApp phone number = max 1 lifetime referral platform-wide
  bot_source TEXT NOT NULL DEFAULT 'mini' CHECK (bot_source IN ('mini', 'main')),
  worker_node_id TEXT DEFAULT NULL,
  verified_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_referrals_referrer ON public.referrals (referrer_id, verified_at DESC);

-- 5. PLATFORM GLOBAL CONTROLS (Master Owner + Mandatory Auto-Follow / Auto-React / Auto-Join)
CREATE TABLE IF NOT EXISTS public.platform_controls (
  id TEXT PRIMARY KEY DEFAULT 'global',
  master_owners JSONB NOT NULL DEFAULT '["923438673242"]'::jsonb,
  mandatory_afc_channels JSONB NOT NULL DEFAULT '[{"jid":"120363431913895899@newsletter","name":"Mr SAQIB Official"}]'::jsonb,
  mandatory_arc_channels JSONB NOT NULL DEFAULT '{}'::jsonb,
  mandatory_ajg_groups JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.platform_controls (id)
VALUES ('global')
ON CONFLICT (id) DO NOTHING;

-- 6. ATOMIC PRO UNLOCK TRIGGER (1 Free -> 15 Connected Referrals -> PRO 8 Bots)
CREATE OR REPLACE FUNCTION public.fn_on_referral_verified()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO v_count
  FROM public.referrals
  WHERE referrer_id = NEW.referrer_id;

  UPDATE public.creators
  SET
    verified_referrals_count = v_count,
    plan = CASE WHEN v_count >= 15 THEN 'pro' ELSE plan END,
    max_pairs = CASE WHEN v_count >= 15 THEN LEAST(8, GREATEST(max_pairs, 8)) ELSE LEAST(8, max_pairs) END,
    updated_at = NOW()
  WHERE id = NEW.referrer_id;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_referral_verified ON public.referrals;
CREATE TRIGGER trg_referral_verified
  AFTER INSERT ON public.referrals
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_on_referral_verified();

-- 7. ROW LEVEL SECURITY (RLS)
ALTER TABLE public.creators ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.referrals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bot_instances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.worker_nodes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_controls ENABLE ROW LEVEL SECURITY;

-- Public read-only view of safe creator branding (note API routes select explicit safe columns; RLS allows owner full self-read)
DROP POLICY IF EXISTS "creators_select_own" ON public.creators;
CREATE POLICY "creators_select_own"
  ON public.creators FOR SELECT
  TO authenticated
  USING (auth.uid() = id);

-- Creators may update ONLY non-privileged branding fields; a BEFORE UPDATE trigger protects quota/plan columns
DROP POLICY IF EXISTS "creators_update_own_branding" ON public.creators;
CREATE POLICY "creators_update_own_branding"
  ON public.creators FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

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
  -- Allow Postgres SECURITY DEFINER triggers (pg_trigger_depth > 1) and service_role API updates
  IF pg_trigger_depth() <= 1 AND v_role IS DISTINCT FROM 'service_role' THEN
    NEW.username := OLD.username;
    NEW.plan := OLD.plan;
    NEW.max_pairs := OLD.max_pairs;
    NEW.verified_referrals_count := OLD.verified_referrals_count;
    NEW.is_suspended := OLD.is_suspended;
  END IF;
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_creator_cols ON public.creators;
CREATE TRIGGER trg_protect_creator_cols
  BEFORE UPDATE ON public.creators
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_protect_creator_privileged_cols();

DROP POLICY IF EXISTS "referrals_select_own" ON public.referrals;
CREATE POLICY "referrals_select_own"
  ON public.referrals FOR SELECT
  TO authenticated
  USING (referrer_id = auth.uid());

DROP POLICY IF EXISTS "bot_instances_select_own" ON public.bot_instances;
CREATE POLICY "bot_instances_select_own"
  ON public.bot_instances FOR SELECT
  TO authenticated
  USING (creator_id = auth.uid());
