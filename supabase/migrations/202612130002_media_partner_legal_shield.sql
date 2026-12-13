-- ==============================================================================
-- MIGRATION 202612130002 : BOUCLIER JURIDIQUE & AUDIT MEDIA PARTNERS
-- ==============================================================================
-- Stocke la preuve horodatée, l'IP, le User-Agent et la version des CGV acceptées
-- lors de la candidature Media Partner, ainsi que les informations KYC (pays, TVA, canal).
-- ==============================================================================

BEGIN;

ALTER TABLE public.media_partner_applications
  ADD COLUMN IF NOT EXISTS country TEXT NOT NULL DEFAULT 'BE',
  ADD COLUMN IF NOT EXISTS vat_number TEXT,
  ADD COLUMN IF NOT EXISTS acquisition_channel TEXT,
  ADD COLUMN IF NOT EXISTS rgpd_optin_certified BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS terms_accepted BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS terms_version TEXT,
  ADD COLUMN IF NOT EXISTS terms_accepted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS accepted_ip TEXT,
  ADD COLUMN IF NOT EXISTS accepted_user_agent TEXT;

ALTER TABLE public.media_partners
  ADD COLUMN IF NOT EXISTS acquisition_channel TEXT,
  ADD COLUMN IF NOT EXISTS terms_version TEXT,
  ADD COLUMN IF NOT EXISTS terms_accepted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS accepted_ip TEXT,
  ADD COLUMN IF NOT EXISTS suspension_reason TEXT;

COMMIT;
