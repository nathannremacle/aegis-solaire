-- Invitation d'avis client neutre et conforme (Google Business Profile / plateforme configurable).
-- Zéro review gating : envoyée à 100 % des prospects ayant reçu un audit de devis (J+2 min),
-- quel que soit le verdict, avec déduplication stricte par e-mail (1 invitation max par personne).

ALTER TABLE public.quote_audits
  ADD COLUMN IF NOT EXISTS review_invite_sent_at timestamptz,
  ADD COLUMN IF NOT EXISTS review_invite_email_id text;

ALTER TABLE public.leads
  ADD COLUMN IF NOT EXISTS review_invite_sent_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_quote_audits_review_invite_pending
  ON public.quote_audits (report_sent_at ASC)
  WHERE review_invite_sent_at IS NULL
    AND report_sent_at IS NOT NULL
    AND status IN ('report_sent', 'archived_fair_price', 'published_counter_offer');
