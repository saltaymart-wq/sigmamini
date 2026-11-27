-- Migration 003: Add social media customization and background wallpaper
ALTER TABLE public.creators 
ADD COLUMN IF NOT EXISTS social_platform TEXT DEFAULT 'website',
ADD COLUMN IF NOT EXISTS social_link TEXT DEFAULT '',
ADD COLUMN IF NOT EXISTS social_label TEXT DEFAULT '',
ADD COLUMN IF NOT EXISTS wallpaper_url TEXT DEFAULT '';
