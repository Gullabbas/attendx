-- ============================================================
-- Migration 010: Crystal Glossy Dashboard UI Option
-- ============================================================

ALTER TABLE public.platform_settings
  ADD COLUMN IF NOT EXISTS dashboard_style TEXT NOT NULL DEFAULT 'crystal_gloss'
    CHECK (dashboard_style IN ('crystal_gloss', 'classic_glass'));

UPDATE public.platform_settings
SET dashboard_style = 'crystal_gloss'
WHERE dashboard_style IS NULL;
