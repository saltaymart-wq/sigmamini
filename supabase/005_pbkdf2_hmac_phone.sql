-- ==============================================================================
-- Migration: Add PBKDF2 & HMAC Phone Security & Blind Indexing
-- Protects creator and user phone numbers from direct database leaks
-- ==============================================================================

-- 1. Add phone_hmac blind index column to creators table
ALTER TABLE public.creators
ADD COLUMN IF NOT EXISTS phone_hmac TEXT;

-- Fast indexed lookups via blind index without exposing raw digits
CREATE INDEX IF NOT EXISTS idx_creators_phone_hmac ON public.creators (phone_hmac);

-- 2. Add phone_hmac to bot_instances for session lookups
ALTER TABLE public.bot_instances
ADD COLUMN IF NOT EXISTS phone_hmac TEXT;

CREATE INDEX IF NOT EXISTS idx_bot_instances_phone_hmac ON public.bot_instances (phone_hmac);

-- 3. Add phone_hmac to referrals for anti-fraud deduplication
ALTER TABLE public.referrals
ADD COLUMN IF NOT EXISTS phone_hmac TEXT;

CREATE INDEX IF NOT EXISTS idx_referrals_phone_hmac ON public.referrals (phone_hmac);

COMMENT ON COLUMN public.creators.phone_hmac IS 'HMAC-SHA256 blind index computed with PBKDF2 derived key for privacy-preserving lookups';
COMMENT ON COLUMN public.creators.owner_number IS 'Encrypted using AES-256-GCM keyed via PBKDF2 (enc:v1:<iv>:<tag>:<ciphertext>) or legacy plaintext';
