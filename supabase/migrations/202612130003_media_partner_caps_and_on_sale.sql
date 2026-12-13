-- ==============================================================================
-- MIGRATION 202612130003 : PLAFONDS MENSUELS (CAP) & MODE ON_SALE ANTI-FAILLITE
-- ==============================================================================
-- 1. Ajoute `monthly_qualified_cap` (défaut 10 leads/mois) et `payout_trigger`
--    ('on_sale' par défaut, ou 'on_validation' sur dérogation plafonnée)
--    sur `public.media_partners`.
-- 2. Met à jour `get_admin_dashboard_kpis()` pour appliquer :
--    - l'exigence d'achat installateur réel lorsque `payout_trigger = 'on_sale'`
--    - le plafond mensuel chronologique `monthly_qualified_cap` par mois (Europe/Brussels).
-- ==============================================================================

BEGIN;

ALTER TABLE public.media_partners
  ADD COLUMN IF NOT EXISTS monthly_qualified_cap INTEGER NOT NULL DEFAULT 10 CHECK (monthly_qualified_cap >= 0),
  ADD COLUMN IF NOT EXISTS payout_trigger TEXT NOT NULL DEFAULT 'on_sale' CHECK (payout_trigger IN ('on_sale', 'on_validation'));

COMMENT ON COLUMN public.media_partners.monthly_qualified_cap IS 'Nombre maximum de leads commissionnables par mois calendrier (coupe-circuit anti-survolume).';
COMMENT ON COLUMN public.media_partners.payout_trigger IS 'on_sale = commission due uniquement si au moins 1 installateur réel achète le lead ; on_validation = à la publication (borné par le cap mensuel).';

CREATE OR REPLACE FUNCTION public.get_admin_dashboard_kpis()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now timestamptz := now();
  v_start_of_month timestamptz := date_trunc('month', v_now AT TIME ZONE 'Europe/Brussels');
  v_start_of_day timestamptz := date_trunc('day', v_now AT TIME ZONE 'Europe/Brussels');
  v_result jsonb;
BEGIN
  WITH
  leads_agg AS (
    SELECT
      count(*)::int AS total_leads,
      count(*) FILTER (WHERE created_at >= v_start_of_month)::int AS leads_month,
      count(*) FILTER (WHERE created_at >= v_start_of_day)::int AS leads_today,
      count(*) FILTER (WHERE segment = 'B2B')::int AS leads_b2b,
      count(*) FILTER (WHERE segment = 'B2C')::int AS leads_b2c,
      count(*) FILTER (WHERE marketplace_status = 'available')::int AS available_count,
      coalesce(sum(credit_cost) FILTER (WHERE marketplace_status = 'available'), 0)::int AS available_credits_pool,
      count(*) FILTER (WHERE marketplace_status = 'sold_out')::int AS sold_out_count,
      count(*) FILTER (
        WHERE (marketplace_status = 'pending_review' OR status = 'NEEDS_HUMAN_REVIEW')
          AND coalesce((qualification_metadata->>'withdrawn_from_marketplace')::boolean, false) IS NOT TRUE
      )::int AS pending_review_count,
      count(*) FILTER (
        WHERE marketplace_status = 'pending_review'
          AND coalesce((qualification_metadata->>'withdrawn_from_marketplace')::boolean, false) = true
      )::int AS paused_count,
      count(*) FILTER (WHERE status = 'new')::int AS status_new_count,
      count(*) FILTER (WHERE status = 'qualified')::int AS status_qualified_count,
      count(*) FILTER (WHERE marketplace_status IN ('available', 'sold_out'))::int AS publishable_pool_count
    FROM public.leads
  ),
  real_partners AS (
    SELECT id, company_name, email, phone, credits, segment, target_provinces, created_at, is_test
    FROM public.partners
    WHERE coalesce(is_test, false) = false
      AND lower(coalesce(company_name, '')) NOT LIKE '%test%'
  ),
  partners_agg AS (
    SELECT
      count(*)::int AS active_partners_count,
      coalesce(sum(credits), 0)::int AS total_partner_credits_balance,
      count(*) FILTER (WHERE upper(coalesce(segment, '')) IN ('B2B', 'BOTH'))::int AS b2b_partners_count,
      count(*) FILTER (WHERE upper(coalesce(segment, '')) IN ('B2C', 'BOTH'))::int AS b2c_partners_count
    FROM real_partners
  ),
  purchases_agg AS (
    SELECT
      count(lp.id)::int AS total_purchases,
      coalesce(sum(lp.credits_spent), 0)::int AS total_credits_spent,
      count(DISTINCT lp.lead_id)::int AS distinct_purchased_leads
    FROM public.lead_purchases lp
    INNER JOIN real_partners rp ON rp.id = lp.partner_id
  ),
  credit_orders_agg AS (
    SELECT
      count(*) FILTER (WHERE co.status = 'pending')::int AS pending_orders_count,
      coalesce(sum(co.price_htva) FILTER (WHERE co.status = 'pending'), 0)::numeric(12,2) AS pending_htva,
      coalesce(sum(co.price_ttc) FILTER (WHERE co.status = 'pending'), 0)::numeric(12,2) AS pending_ttc,
      coalesce(sum(co.price_htva) FILTER (WHERE co.status = 'paid'), 0)::numeric(12,2) AS paid_htva_total,
      coalesce(sum(co.price_ttc) FILTER (WHERE co.status = 'paid'), 0)::numeric(12,2) AS paid_ttc_total,
      coalesce(sum(co.price_htva) FILTER (WHERE co.status = 'paid' AND co.validated_at >= v_start_of_month), 0)::numeric(12,2) AS paid_htva_month
    FROM public.credit_orders co
    INNER JOIN real_partners rp ON rp.id = co.partner_id
  ),
  approved_disputed_leads AS (
    SELECT DISTINCT lead_id
    FROM public.lead_disputes
    WHERE status = 'approved'
  ),
  purchased_real_leads AS (
    SELECT DISTINCT lp.lead_id
    FROM public.lead_purchases lp
    INNER JOIN real_partners rp ON rp.id = lp.partner_id
  ),
  mp_leads_ranked AS (
    SELECT
      mp.id AS mp_id,
      l.id AS lead_id,
      l.segment,
      l.media_payout_id,
      mp.commission_b2b,
      mp.commission_b2c,
      mp.monthly_qualified_cap,
      mp.payout_trigger,
      (
        l.marketplace_status IN ('available', 'sold_out')
        AND coalesce(l.status, '') <> 'lost'
        AND coalesce((l.qualification_metadata->>'withdrawn_from_marketplace')::boolean, false) IS NOT TRUE
        AND adl.lead_id IS NULL
        AND (coalesce(mp.payout_trigger, 'on_sale') = 'on_validation' OR prl.lead_id IS NOT NULL)
      ) AS is_eligible,
      CASE
        WHEN l.marketplace_status IN ('available', 'sold_out')
          AND coalesce(l.status, '') <> 'lost'
          AND coalesce((l.qualification_metadata->>'withdrawn_from_marketplace')::boolean, false) IS NOT TRUE
          AND adl.lead_id IS NULL
          AND (coalesce(mp.payout_trigger, 'on_sale') = 'on_validation' OR prl.lead_id IS NOT NULL)
        THEN row_number() OVER (
          PARTITION BY mp.id, date_trunc('month', l.created_at AT TIME ZONE 'Europe/Brussels')
          ORDER BY
            CASE
              WHEN l.marketplace_status IN ('available', 'sold_out')
                AND coalesce(l.status, '') <> 'lost'
                AND coalesce((l.qualification_metadata->>'withdrawn_from_marketplace')::boolean, false) IS NOT TRUE
                AND adl.lead_id IS NULL
                AND (coalesce(mp.payout_trigger, 'on_sale') = 'on_validation' OR prl.lead_id IS NOT NULL)
              THEN 0 ELSE 1
            END,
            l.created_at ASC,
            l.id ASC
        )
        ELSE NULL
      END AS eligible_month_rank
    FROM public.media_partners mp
    LEFT JOIN public.leads l
      ON lower(l.media_partner_code) = lower(mp.tracking_code)
      AND coalesce(l.status, '') <> 'draft_email_only'
    LEFT JOIN approved_disputed_leads adl ON adl.lead_id = l.id
    LEFT JOIN purchased_real_leads prl ON prl.lead_id = l.id
    WHERE mp.status = 'active'
  ),
  media_commissions_agg AS (
    SELECT
      mp.id,
      coalesce(nullif(mp.company_name, ''), mp.name) AS company_name,
      mp.tracking_code,
      coalesce(mp.payout_trigger, 'on_sale') AS payout_trigger,
      coalesce(mp.monthly_qualified_cap, 10) AS monthly_qualified_cap,
      count(r.lead_id)::int AS attributed_leads_count,
      count(r.lead_id) FILTER (
        WHERE r.is_eligible AND r.eligible_month_rank <= coalesce(mp.monthly_qualified_cap, 10)
      )::int AS validated_leads_count,
      coalesce(
        sum(
          CASE
            WHEN r.is_eligible
              AND r.eligible_month_rank <= coalesce(mp.monthly_qualified_cap, 10)
              AND r.media_payout_id IS NULL
              AND r.segment = 'B2B'
              THEN coalesce(mp.commission_b2b, 30)
            WHEN r.is_eligible
              AND r.eligible_month_rank <= coalesce(mp.monthly_qualified_cap, 10)
              AND r.media_payout_id IS NULL
              AND r.segment = 'B2C'
              THEN coalesce(mp.commission_b2c, 10)
            ELSE 0
          END
        ), 0
      )::numeric(12,2) AS total_commission_due
    FROM public.media_partners mp
    LEFT JOIN mp_leads_ranked r ON r.mp_id = mp.id
    WHERE mp.status = 'active'
    GROUP BY mp.id, coalesce(nullif(mp.company_name, ''), mp.name), mp.tracking_code, mp.payout_trigger, mp.monthly_qualified_cap
  ),
  pending_counts AS (
    SELECT
      (SELECT count(*)::int FROM public.installer_applications WHERE status = 'pending') AS pending_installer_apps,
      (SELECT count(*)::int FROM public.media_partner_applications WHERE status = 'pending') AS pending_media_apps,
      (SELECT count(*)::int FROM public.lead_disputes WHERE status = 'pending') AS pending_disputes_count
  ),
  needs_review_list AS (
    SELECT coalesce(jsonb_agg(row_to_json(t)), '[]'::jsonb) AS items
    FROM (
      SELECT id, created_at, first_name, last_name, company, segment, province, surface_area,
             annual_electricity_bill, lead_score, status, marketplace_status, credit_cost
      FROM public.leads
      WHERE (marketplace_status = 'pending_review' OR status = 'NEEDS_HUMAN_REVIEW')
        AND coalesce((qualification_metadata->>'withdrawn_from_marketplace')::boolean, false) IS NOT TRUE
      ORDER BY created_at DESC
      LIMIT 10
    ) t
  ),
  recent_leads_list AS (
    SELECT coalesce(jsonb_agg(row_to_json(t)), '[]'::jsonb) AS items
    FROM (
      SELECT id, created_at, first_name, last_name, email, phone, company, segment, province,
             status, marketplace_status, credit_cost, lead_score, media_partner_code,
             surface_type, surface_area, estimated_roi_years
      FROM public.leads
      ORDER BY created_at DESC
      LIMIT 15
    ) t
  ),
  pending_orders_list AS (
    SELECT coalesce(jsonb_agg(row_to_json(t)), '[]'::jsonb) AS items
    FROM (
      SELECT co.id, co.partner_id, rp.company_name AS partner_name, co.pack_name,
             co.credits, co.price_htva, co.price_ttc, co.transfer_reference, co.status, co.created_at
      FROM public.credit_orders co
      INNER JOIN real_partners rp ON rp.id = co.partner_id
      WHERE co.status = 'pending'
      ORDER BY co.created_at ASC
      LIMIT 15
    ) t
  ),
  pending_disputes_list AS (
    SELECT coalesce(jsonb_agg(row_to_json(t)), '[]'::jsonb) AS items
    FROM (
      SELECT ld.id, ld.purchase_id, ld.lead_id, ld.partner_id, rp.company_name AS partner_name,
             l.first_name || ' ' || l.last_name AS lead_name, l.company AS lead_company, l.segment,
             ld.reason, ld.details, ld.created_at, lp.credits_spent
      FROM public.lead_disputes ld
      INNER JOIN real_partners rp ON rp.id = ld.partner_id
      INNER JOIN public.leads l ON l.id = ld.lead_id
      LEFT JOIN public.lead_purchases lp ON lp.id = ld.purchase_id
      WHERE ld.status = 'pending'
      ORDER BY ld.created_at ASC
      LIMIT 10
    ) t
  ),
  recent_audit_logs AS (
    SELECT coalesce(jsonb_agg(row_to_json(t)), '[]'::jsonb) AS items
    FROM (
      SELECT id, admin_email, action, entity_type, entity_id, details AS payload, created_at
      FROM public.audit_log
      ORDER BY created_at DESC
      LIMIT 10
    ) t
  ),
  paid_orders_list AS (
    SELECT coalesce(jsonb_agg(row_to_json(t)), '[]'::jsonb) AS items
    FROM (
      SELECT co.id, co.partner_id, co.pack_name, co.credits, co.price_htva, co.price_ttc,
             co.transfer_reference, co.status, co.created_at, co.validated_at,
             coalesce(p.company_name, 'Partenaire') AS partner_name
      FROM public.credit_orders co
      LEFT JOIN public.partners p ON p.id = co.partner_id
      WHERE co.status = 'paid'
      ORDER BY co.validated_at DESC NULLS LAST
      LIMIT 20
    ) t
  ),
  active_partners_list AS (
    SELECT coalesce(jsonb_agg(row_to_json(t)), '[]'::jsonb) AS items
    FROM (
      SELECT id, company_name, email, phone, credits, segment, target_provinces, created_at, is_test
      FROM real_partners
      ORDER BY credits DESC
      LIMIT 20
    ) t
  ),
  available_leads_list AS (
    SELECT coalesce(jsonb_agg(row_to_json(t)), '[]'::jsonb) AS items
    FROM (
      SELECT id, first_name, last_name, company, postal_code, city, province, credit_cost,
             segment, surface_area, annual_electricity_bill, created_at
      FROM public.leads
      WHERE marketplace_status = 'available'
      ORDER BY created_at DESC
      LIMIT 20
    ) t
  )
  SELECT jsonb_build_object(
    'generated_at', v_now,
    'leads', (SELECT row_to_json(leads_agg) FROM leads_agg),
    'partners', (SELECT row_to_json(partners_agg) FROM partners_agg),
    'purchases', jsonb_build_object(
      'total_purchases', (SELECT total_purchases FROM purchases_agg),
      'total_credits_spent', (SELECT total_credits_spent FROM purchases_agg),
      'distinct_purchased_leads', (SELECT distinct_purchased_leads FROM purchases_agg),
      'sell_through_rate', CASE
        WHEN (SELECT publishable_pool_count FROM leads_agg) > 0
        THEN round(((SELECT distinct_purchased_leads FROM purchases_agg)::numeric / (SELECT publishable_pool_count FROM leads_agg)::numeric) * 100, 1)
        ELSE 0
      END
    ),
    'revenue', (SELECT row_to_json(credit_orders_agg) FROM credit_orders_agg),
    'media_partners', jsonb_build_object(
      'total_commissions_due', (SELECT coalesce(sum(total_commission_due), 0) FROM media_commissions_agg),
      'breakdown', (SELECT coalesce(jsonb_agg(row_to_json(media_commissions_agg)), '[]'::jsonb) FROM media_commissions_agg)
    ),
    'badges', jsonb_build_object(
      'pending_review_leads', (SELECT pending_review_count FROM leads_agg),
      'pending_credit_orders', (SELECT pending_orders_count FROM credit_orders_agg),
      'pending_installer_apps', (SELECT pending_installer_apps FROM pending_counts),
      'pending_media_apps', (SELECT pending_media_apps FROM pending_counts),
      'pending_disputes', (SELECT pending_disputes_count FROM pending_counts)
    ),
    'lists', jsonb_build_object(
      'needs_review', (SELECT items FROM needs_review_list),
      'recent_leads', (SELECT items FROM recent_leads_list),
      'pending_orders', (SELECT items FROM pending_orders_list),
      'pending_disputes', (SELECT items FROM pending_disputes_list),
      'audit_logs', (SELECT items FROM recent_audit_logs),
      'paid_orders', (SELECT items FROM paid_orders_list),
      'active_partners', (SELECT items FROM active_partners_list),
      'available_leads', (SELECT items FROM available_leads_list)
    )
  ) INTO v_result;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.get_admin_dashboard_kpis() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_admin_dashboard_kpis() TO service_role;

COMMIT;
