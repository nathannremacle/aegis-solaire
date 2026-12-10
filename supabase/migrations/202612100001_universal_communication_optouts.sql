-- ==============================================================================
-- MIGRATION : 202612100001_universal_communication_optouts.sql
-- Titre     : Architecture Universelle Anti-Harcèlement & Désengagement 1-Clic
--             - Table public.communication_optouts (prospect + installer, sms/email/all)
--             - Colonne first_written_intro_sent_at sur lead_purchases
--             - Colonnes watchdog_j5_sent_at / watchdog_j21_sent_at sur leads
-- ==============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.communication_optouts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  audience text NOT NULL CHECK (audience IN ('prospect', 'installer')),
  channel text NOT NULL CHECK (channel IN ('sms', 'email', 'all')),
  email_normalized text,
  phone_e164 text,
  lead_id uuid REFERENCES public.leads(id) ON DELETE SET NULL,
  partner_id uuid REFERENCES public.partners(id) ON DELETE SET NULL,
  pause_until timestamptz,
  reason text,
  source text NOT NULL DEFAULT 'one_click_link',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_comm_optouts_email_channel
  ON public.communication_optouts (email_normalized, channel)
  WHERE email_normalized IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_comm_optouts_phone_channel
  ON public.communication_optouts (phone_e164, channel)
  WHERE phone_e164 IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_comm_optouts_lead_id
  ON public.communication_optouts (lead_id)
  WHERE lead_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_comm_optouts_partner_id
  ON public.communication_optouts (partner_id)
  WHERE partner_id IS NOT NULL;

ALTER TABLE public.communication_optouts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Service role full access on communication_optouts" ON public.communication_optouts;
CREATE POLICY "Service role full access on communication_optouts"
  ON public.communication_optouts
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

ALTER TABLE public.lead_purchases
  ADD COLUMN IF NOT EXISTS first_written_intro_sent_at timestamptz;

ALTER TABLE public.leads
  ADD COLUMN IF NOT EXISTS watchdog_j5_sent_at timestamptz,
  ADD COLUMN IF NOT EXISTS watchdog_j21_sent_at timestamptz;

COMMIT;
