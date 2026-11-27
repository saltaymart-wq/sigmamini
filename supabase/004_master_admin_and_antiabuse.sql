-- Migration 004: Master Admin Anti-Abuse (1 Account Per Device / IP) & Registration Tracking
-- Run once in Supabase SQL Editor

-- 1. Add IP and Device ID columns to creators
ALTER TABLE public.creators 
ADD COLUMN IF NOT EXISTS registration_ip TEXT DEFAULT '',
ADD COLUMN IF NOT EXISTS device_id TEXT DEFAULT '';

-- 2. Create indices for fast lookup
CREATE INDEX IF NOT EXISTS idx_creators_registration_ip ON public.creators(registration_ip);
CREATE INDEX IF NOT EXISTS idx_creators_device_id ON public.creators(device_id);

-- 3. Add one_account_per_ip toggle to platform_controls (default: true)
ALTER TABLE public.platform_controls
ADD COLUMN IF NOT EXISTS one_account_per_ip BOOLEAN NOT NULL DEFAULT TRUE;
