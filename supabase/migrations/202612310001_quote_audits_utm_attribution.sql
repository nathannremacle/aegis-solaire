-- ==============================================================================
-- MIGRATION 202612310001 : ATTRIBUTION UTM SUR quote_audits (/verifier-mon-devis)
-- ==============================================================================
-- Ajoute les colonnes d'attribution marketing (utm_* et fbclid) en mode
-- rétrocompatible (NULL par défaut). L'API /api/quote-audits écrit également
-- ces champs dans audit_log.details et ignore le code 42703 avant exécution.
-- ==============================================================================

ALTER TABLE public.quote_audits
  ADD COLUMN IF NOT EXISTS utm_source text,
  ADD COLUMN IF NOT EXISTS utm_medium text,
  ADD COLUMN IF NOT EXISTS utm_campaign text,
  ADD COLUMN IF NOT EXISTS utm_content text,
  ADD COLUMN IF NOT EXISTS utm_term text,
  ADD COLUMN IF NOT EXISTS fbclid text;

CREATE INDEX IF NOT EXISTS idx_quote_audits_utm_source_created
  ON public.quote_audits (utm_source, created_at DESC)
  WHERE utm_source IS NOT NULL;
