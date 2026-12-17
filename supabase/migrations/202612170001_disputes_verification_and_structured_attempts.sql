-- =============================================================================
-- MIGRATION 202612170001 :
-- 1. Ajouter le statut 'info_requested' sur public.lead_disputes
-- 2. Ajouter les colonnes de tentatives structurées ('attempts_log'), demande de
--    justificatifs ('info_requested_at', 'info_request_deadline_at') et suivi
--    automatisé de contre-vérification prospect ('prospect_check_*')
-- 3. Mettre à jour refund_lead_dispute() pour autoriser l'approbation depuis
--    'pending' OU 'info_requested'
-- =============================================================================

BEGIN;

-- 1. Mettre à jour la contrainte de statut sur public.lead_disputes
ALTER TABLE public.lead_disputes
  DROP CONSTRAINT IF EXISTS lead_disputes_status_check;

ALTER TABLE public.lead_disputes
  ADD CONSTRAINT lead_disputes_status_check
  CHECK (status = ANY (ARRAY[
    'pending'::text,
    'info_requested'::text,
    'approved'::text,
    'rejected'::text
  ]));

-- 2. Ajouter les nouvelles colonnes (idempotent)
ALTER TABLE public.lead_disputes
  ADD COLUMN IF NOT EXISTS attempts_log jsonb DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS info_requested_at timestamptz DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS info_request_deadline_at timestamptz DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS prospect_check_status text DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS prospect_check_sent_at timestamptz DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS prospect_check_channels text[] DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS prospect_check_responded_at timestamptz DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS prospect_check_response_channel text DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS prospect_check_response_raw text DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS prospect_check_verdict text DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS prospect_check_auto_resolved boolean NOT NULL DEFAULT false;

ALTER TABLE public.lead_disputes
  DROP CONSTRAINT IF EXISTS lead_disputes_prospect_check_status_check;

ALTER TABLE public.lead_disputes
  ADD CONSTRAINT lead_disputes_prospect_check_status_check
  CHECK (
    prospect_check_status IS NULL OR
    prospect_check_status = ANY (ARRAY[
      'sent'::text,
      'responded_contacted'::text,
      'responded_no_contact'::text,
      'responded_withdrawn'::text,
      'responded_other'::text,
      'no_response'::text
    ])
  );

CREATE INDEX IF NOT EXISTS idx_lead_disputes_active_prospect_check
  ON public.lead_disputes (lead_id, status)
  WHERE status IN ('pending', 'info_requested') AND prospect_check_status = 'sent';

-- 3. Mettre à jour refund_lead_dispute pour supporter 'pending' et 'info_requested'
CREATE OR REPLACE FUNCTION public.refund_lead_dispute(
  p_dispute_id uuid,
  p_admin_email text,
  p_admin_notes text DEFAULT NULL,
  p_refund_credits integer DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_dispute record;
  v_purchase record;
  v_credits_to_refund integer;
  v_new_balance integer;
  v_other_approved_count integer;
BEGIN
  -- 1. Verrouiller la réclamation
  SELECT * INTO v_dispute
    FROM public.lead_disputes
   WHERE id = p_dispute_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'DISPUTE_NOT_FOUND: Réclamation introuvable.';
  END IF;

  IF v_dispute.status NOT IN ('pending', 'info_requested') THEN
    RETURN jsonb_build_object(
      'success', false,
      'already_resolved', true,
      'status', v_dispute.status,
      'message', 'Cette réclamation a déjà été traitée.'
    );
  END IF;

  -- 2. Récupérer l'achat pour obtenir le coût réellement débité
  SELECT * INTO v_purchase
    FROM public.lead_purchases
   WHERE id = v_dispute.purchase_id;

  v_credits_to_refund := COALESCE(p_refund_credits, v_purchase.credits_spent, 0);

  -- 3. Si crédits > 0, recréditer le partenaire atomiquement
  IF v_credits_to_refund > 0 THEN
    UPDATE public.partners
       SET credits = credits + v_credits_to_refund,
           updated_at = now()
     WHERE id = v_dispute.partner_id
     RETURNING credits INTO v_new_balance;

    INSERT INTO public.credit_transactions (
      partner_id, amount, type, reference, created_at
    ) VALUES (
      v_dispute.partner_id,
      v_credits_to_refund,
      'refund',
      'Garantie Lead Conforme - Réclamation #' || substr(p_dispute_id::text, 1, 8),
      now()
    );
  ELSE
    SELECT credits INTO v_new_balance FROM public.partners WHERE id = v_dispute.partner_id;
  END IF;

  -- 4. Mettre à jour le statut du lead sur la Marketplace (statuts conformes à leads_marketplace_status_check)
  SELECT count(*)::int INTO v_other_approved_count
    FROM public.lead_disputes
   WHERE lead_id = v_dispute.lead_id
     AND status = 'approved'
     AND id <> p_dispute_id;

  IF v_dispute.reason IN ('wrong_number', 'already_equipped', 'unreachable')
     OR v_other_approved_count >= 1 THEN
    UPDATE public.leads
       SET marketplace_status = 'rejected',
           status = 'lost'
     WHERE id = v_dispute.lead_id;
  ELSIF v_dispute.reason = 'out_of_scope' THEN
    UPDATE public.leads
       SET marketplace_status = 'available'
     WHERE id = v_dispute.lead_id
       AND marketplace_status = 'sold_out';
  END IF;

  -- 5. Clôturer la réclamation
  UPDATE public.lead_disputes
     SET status = 'approved',
         credits_refunded = v_credits_to_refund,
         admin_notes = COALESCE(p_admin_notes, admin_notes),
         resolved_at = now()
   WHERE id = p_dispute_id;

  RETURN jsonb_build_object(
    'success', true,
    'already_resolved', false,
    'credits_refunded', v_credits_to_refund,
    'new_balance', v_new_balance
  );
END;
$$;

REVOKE ALL ON FUNCTION public.refund_lead_dispute(uuid, text, text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.refund_lead_dispute(uuid, text, text, integer) TO service_role;

COMMIT;
