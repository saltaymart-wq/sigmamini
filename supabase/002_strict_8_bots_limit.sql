-- Strict 8-bot hard ceiling migration for existing databases
UPDATE public.creators
SET max_pairs = LEAST(8, GREATEST(0, max_pairs))
WHERE max_pairs > 8;

ALTER TABLE public.creators DROP CONSTRAINT IF EXISTS creators_max_pairs_check;
ALTER TABLE public.creators
  ADD CONSTRAINT creators_max_pairs_check CHECK (max_pairs >= 0 AND max_pairs <= 8);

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
