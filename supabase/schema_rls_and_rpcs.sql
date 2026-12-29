-- ============================================================================
-- TAY GROUP (مجموعة صيدليات طاي - 75 فرعاً)
-- Complete Idempotent PostgreSQL Schema, Auth/RBAC, RLS, Storage & Public RPCs
-- Execute once in Supabase SQL Editor and re-run safely whenever updating policies.
-- ============================================================================

CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

-- ============================================================================
-- 1. Core Domain Tables (9 tables) + Users Profile Table (app_users)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.branches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(32) NOT NULL UNIQUE,
  branch_code VARCHAR(32),
  name VARCHAR(256) NOT NULL,
  name_ar VARCHAR(256),
  governorate VARCHAR(64) NOT NULL DEFAULT 'الاسكندرية',
  district VARCHAR(128) NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  location TEXT,
  class_tier VARCHAR(32) DEFAULT 'Class A',
  facade_type VARCHAR(64) DEFAULT 'واجهة زجاجية عريضة',
  total_shelves INT DEFAULT 30,
  digital_screens INT DEFAULT 0,
  manager_name VARCHAR(128),
  phone VARCHAR(32),
  footfall_rating INT DEFAULT 3,
  has_outdoor_space BOOLEAN DEFAULT FALSE,
  license_number VARCHAR(64),
  gln_code VARCHAR(32),
  pharmacist_in_charge VARCHAR(128),
  status VARCHAR(32) DEFAULT 'active',
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  location_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS branch_code VARCHAR(32);
ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS name_ar VARCHAR(256);
ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS location TEXT;
ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS branch_email TEXT;
ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS owner_email TEXT;
ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS eda_manager_email TEXT;
ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS category_counts JSONB DEFAULT '{}'::jsonb;
ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();
ALTER TABLE public.branches DROP CONSTRAINT IF EXISTS branches_class_tier_check;

CREATE TABLE IF NOT EXISTS public.partner_companies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(128) NOT NULL,
  brand_category VARCHAR(64),
  contact_person VARCHAR(128) NOT NULL,
  phone VARCHAR(32),
  email VARCHAR(128),
  portal_access_code VARCHAR(64) UNIQUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.ad_spaces_inventory (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  space_category VARCHAR(64) NOT NULL,
  code_name VARCHAR(32) NOT NULL,
  dimensions VARCHAR(64),
  monthly_base_price DECIMAL(10,2) NOT NULL DEFAULT 0,
  current_status VARCHAR(32) DEFAULT 'vacant',
  slot_name TEXT,
  photo_url TEXT DEFAULT 'facade',
  photos JSONB DEFAULT '[]'::jsonb,
  assigned_booking_id UUID,
  assigned_company_name TEXT,
  assigned_contract_number TEXT,
  assigned_start_date DATE,
  assigned_end_date DATE,
  assigned_artwork_url TEXT,
  last_updated DATE,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.ad_spaces_inventory ADD COLUMN IF NOT EXISTS slot_name TEXT;
ALTER TABLE public.ad_spaces_inventory ADD COLUMN IF NOT EXISTS photo_url TEXT DEFAULT 'facade';
ALTER TABLE public.ad_spaces_inventory ADD COLUMN IF NOT EXISTS photos JSONB DEFAULT '[]'::jsonb;
ALTER TABLE public.ad_spaces_inventory ADD COLUMN IF NOT EXISTS assigned_booking_id UUID;
ALTER TABLE public.ad_spaces_inventory ADD COLUMN IF NOT EXISTS assigned_company_name TEXT;
ALTER TABLE public.ad_spaces_inventory ADD COLUMN IF NOT EXISTS assigned_contract_number TEXT;
ALTER TABLE public.ad_spaces_inventory ADD COLUMN IF NOT EXISTS assigned_start_date DATE;
ALTER TABLE public.ad_spaces_inventory ADD COLUMN IF NOT EXISTS assigned_end_date DATE;
ALTER TABLE public.ad_spaces_inventory ADD COLUMN IF NOT EXISTS assigned_artwork_url TEXT;
ALTER TABLE public.ad_spaces_inventory ADD COLUMN IF NOT EXISTS last_updated DATE;
ALTER TABLE public.ad_spaces_inventory ADD COLUMN IF NOT EXISTS notes TEXT;

CREATE TABLE IF NOT EXISTS public.space_bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contract_number VARCHAR(64) UNIQUE NOT NULL,
  company_id UUID NOT NULL REFERENCES public.partner_companies(id),
  branch_id UUID NOT NULL REFERENCES public.branches(id),
  space_id UUID REFERENCES public.ad_spaces_inventory(id),
  space_type VARCHAR(128) NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  agreed_price DECIMAL(10,2) NOT NULL DEFAULT 0,
  booking_source VARCHAR(32) DEFAULT 'marketing_office',
  status VARCHAR(32) DEFAULT 'active',
  artwork_url TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.space_bookings DROP CONSTRAINT IF EXISTS space_bookings_status_check;
ALTER TABLE public.space_bookings
  ADD CONSTRAINT space_bookings_status_check
  CHECK (status IN ('pending_approval', 'preliminary_approved', 'confirmed', 'active', 'completed', 'cancelled'));

CREATE TABLE IF NOT EXISTS public.marketing_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR(256) NOT NULL,
  scope VARCHAR(32) NOT NULL CHECK (scope IN ('internal_branch', 'outdoor_campaign')),
  branch_id UUID NOT NULL REFERENCES public.branches(id),
  company_id UUID NOT NULL REFERENCES public.partner_companies(id),
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  promoter_count INT DEFAULT 2,
  target_sales_revenue DECIMAL(10,2) DEFAULT 0,
  actual_sales_revenue DECIMAL(10,2) DEFAULT 0,
  status VARCHAR(32) DEFAULT 'scheduled',
  request_number VARCHAR(64),
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.marketing_events ADD COLUMN IF NOT EXISTS request_number VARCHAR(64);

CREATE TABLE IF NOT EXISTS public.event_promoters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES public.marketing_events(id) ON DELETE CASCADE,
  name VARCHAR(128) NOT NULL,
  phone VARCHAR(32),
  check_in_time VARCHAR(32),
  check_out_time VARCHAR(32),
  status VARCHAR(32) DEFAULT 'scheduled',
  sales_achieved DECIMAL(10,2) DEFAULT 0
);

CREATE TABLE IF NOT EXISTS public.pharmacy_inspections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES public.branches(id),
  auditor_name VARCHAR(128) NOT NULL,
  inspection_date DATE NOT NULL,
  inspection_type VARCHAR(64) NOT NULL,
  total_items INT NOT NULL,
  compliant_items INT NOT NULL,
  score_percentage INT NOT NULL CHECK (score_percentage BETWEEN 0 AND 100),
  status VARCHAR(32) NOT NULL,
  summary_notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.inspection_checklists (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  inspection_id UUID NOT NULL REFERENCES public.pharmacy_inspections(id) ON DELETE CASCADE,
  category VARCHAR(64) NOT NULL,
  item_description TEXT NOT NULL,
  is_compliant BOOLEAN NOT NULL DEFAULT TRUE,
  is_mandatory BOOLEAN NOT NULL DEFAULT TRUE,
  notes TEXT,
  photo_url TEXT
);

CREATE TABLE IF NOT EXISTS public.field_tasks_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES public.branches(id),
  title VARCHAR(256) NOT NULL,
  category VARCHAR(64) NOT NULL,
  assigned_staff VARCHAR(128) NOT NULL,
  timestamp VARCHAR(64) NOT NULL,
  photo_url TEXT NOT NULL,
  status VARCHAR(32) DEFAULT 'verified',
  company_name VARCHAR(128),
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 10. جدول ملفات وصلاحيات المستخدمين المرتبط بـ Supabase Auth (بدون أي كلمات مرور هنا)
CREATE TABLE IF NOT EXISTS public.app_users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id UUID UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  employee_code VARCHAR(64) NOT NULL,
  phone VARCHAR(32) NOT NULL DEFAULT '',
  name VARCHAR(128) NOT NULL,
  role VARCHAR(32) NOT NULL CHECK (role IN (
    'system_admin',
    'senior_management',
    'marketing_manager',
    'admin_staff',
    'branch_user',
    'company_promoter'
  )),
  job_title VARCHAR(128) NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  branch_id UUID REFERENCES public.branches(id) ON DELETE SET NULL,
  branch_name VARCHAR(256),
  branch_code VARCHAR(64),
  company_id UUID,
  company_name VARCHAR(128),
  promoter_name VARCHAR(128),
  permissions JSONB NOT NULL DEFAULT '{}'::jsonb,
  auth_email VARCHAR(255) NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_login_at TEXT,
  notes TEXT
);

-- 11. الجداول المستقلة الجديدة بديلاً عن JSON blobs (__APP_STATE_META__ / __SLOT_META__)
CREATE TABLE IF NOT EXISTS public.space_categories (
  id TEXT PRIMARY KEY,
  name VARCHAR(128) NOT NULL,
  full_title VARCHAR(256),
  default_dimensions VARCHAR(64) DEFAULT '4.0م × 2.5م',
  default_monthly_price DECIMAL(10,2) NOT NULL DEFAULT 15000,
  class_prices JSONB NOT NULL DEFAULT '{}'::jsonb,
  description TEXT,
  default_photo_url TEXT NOT NULL DEFAULT 'facade',
  photos JSONB NOT NULL DEFAULT '[]'::jsonb,
  sort_order INT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.inspection_templates (
  id TEXT PRIMARY KEY,
  category VARCHAR(64) NOT NULL,
  category_title VARCHAR(128) NOT NULL,
  item_description TEXT NOT NULL,
  is_mandatory BOOLEAN NOT NULL DEFAULT TRUE,
  guidance_notes TEXT,
  reference_standard TEXT,
  display_order INT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.app_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.permanent_promoters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  promoter_name VARCHAR(128) NOT NULL,
  promoter_phone VARCHAR(32) NOT NULL DEFAULT '',
  company_id UUID,
  company_name VARCHAR(128) NOT NULL,
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  branch_name VARCHAR(256),
  product_line TEXT NOT NULL DEFAULT '',
  assigned_days JSONB NOT NULL DEFAULT '[]'::jsonb,
  shift_hours VARCHAR(64) NOT NULL DEFAULT '',
  monthly_target_sales DECIMAL(12,2) NOT NULL DEFAULT 0,
  annual_contract_year INT NOT NULL DEFAULT 2026,
  status VARCHAR(32) NOT NULL DEFAULT 'active',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  monthly_evaluations JSONB NOT NULL DEFAULT '{}'::jsonb,
  notes TEXT,
  last_annual_update DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.permanent_promoters ADD COLUMN IF NOT EXISTS product_line TEXT NOT NULL DEFAULT '';
ALTER TABLE public.permanent_promoters ADD COLUMN IF NOT EXISTS status VARCHAR(32) NOT NULL DEFAULT 'active';

CREATE TABLE IF NOT EXISTS public.promoter_attendance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.app_users(id) ON DELETE SET NULL,
  auth_user_id UUID,
  promoter_name VARCHAR(128) NOT NULL,
  promoter_phone VARCHAR(32) NOT NULL DEFAULT '',
  company_name VARCHAR(128) NOT NULL,
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  branch_name VARCHAR(256),
  event_id UUID REFERENCES public.marketing_events(id) ON DELETE SET NULL,
  event_title VARCHAR(256),
  attendance_date DATE NOT NULL,
  check_in_time VARCHAR(32) NOT NULL,
  check_out_time VARCHAR(32),
  status VARCHAR(32) NOT NULL DEFAULT 'present' CHECK (status IN ('present', 'checked_out')),
  sales_achieved DECIMAL(12,2) NOT NULL DEFAULT 0,
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- التسلسلات الرقمية الرسمية لأرقام الطلبات والعقود (PostgreSQL Sequences)
CREATE SEQUENCE IF NOT EXISTS public.seq_event_request_no START 1001 INCREMENT 1;
CREATE SEQUENCE IF NOT EXISTS public.seq_portal_request_no START 1001 INCREMENT 1;
CREATE SEQUENCE IF NOT EXISTS public.seq_contract_no START 1001 INCREMENT 1;

CREATE UNIQUE INDEX IF NOT EXISTS idx_app_users_employee_code_lower
  ON public.app_users (lower(trim(employee_code)));

CREATE INDEX IF NOT EXISTS idx_branches_governorate ON public.branches(governorate);
CREATE INDEX IF NOT EXISTS idx_slots_branch ON public.ad_spaces_inventory(branch_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_bookings_branch_date ON public.space_bookings(branch_id, start_date, end_date);
CREATE INDEX IF NOT EXISTS idx_events_branch ON public.marketing_events(branch_id, start_date);
CREATE INDEX IF NOT EXISTS idx_events_request_number ON public.marketing_events(request_number);
CREATE INDEX IF NOT EXISTS idx_inspections_branch ON public.pharmacy_inspections(branch_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reports_branch ON public.field_tasks_reports(branch_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_perm_promoters_branch ON public.permanent_promoters(branch_id);
CREATE INDEX IF NOT EXISTS idx_attendance_branch_date ON public.promoter_attendance(branch_id, attendance_date DESC);
CREATE INDEX IF NOT EXISTS idx_attendance_user_date ON public.promoter_attendance(user_id, attendance_date DESC);

-- ============================================================================
-- 2. Clean Pre-Existing Functions Safely (Prevents PostgreSQL 42P13 Return-Type Errors)
-- ============================================================================

DO $$
DECLARE
  v_fn RECORD;
BEGIN
  FOR v_fn IN
    SELECT p.oid::regprocedure AS fn_sig
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname = ANY (ARRAY[
        'safe_parse_jsonb',
        'build_internal_auth_email',
        'perm_on',
        'is_active_staff',
        'my_branch_id',
        'my_app_user_id',
        'my_app_role',
        'is_promoter',
        'my_company_ids',
        'my_phone_digits',
        'has_full_read',
        'can_edit_app_settings',
        'can_manage_users',
        'is_hq_staff',
        'can_manage_branches',
        'can_write_bookings',
        'can_write_events',
        'can_write_inspections',
        'can_see_event_row',
        'can_see_event_by_id',
        'can_see_company',
        'can_see_inspection',
        'next_sequence_code',
        'check_initial_admin_exists',
        'bootstrap_first_admin',
        'resolve_login_email',
        'get_my_app_user_profile',
        'admin_upsert_app_user',
        'admin_toggle_app_user_active',
        'admin_delete_app_user',
        'admin_generate_branch_accounts',
        'get_public_availability',
        'track_event_request_by_number',
        'submit_external_event_booking',
        'submit_external_portal_booking',
        'resubmit_rejected_external_event',
        'guard_promoter_event_write',
        'guard_promoter_row_write',
        'guard_attendance_write'
      ])
  LOOP
    EXECUTE format('DROP FUNCTION IF EXISTS %s CASCADE;', v_fn.fn_sig);
  END LOOP;
END $$;

-- ============================================================================
-- 3. Internal Helper Functions for Auth, Email & Safe JSON Parsing
-- ============================================================================

CREATE OR REPLACE FUNCTION public.safe_parse_jsonb(p_text TEXT)
RETURNS JSONB
LANGUAGE plpgsql
IMMUTABLE
AS $$
BEGIN
  IF p_text IS NULL OR btrim(p_text) = '' OR left(btrim(p_text), 1) <> '{' THEN
    RETURN '{}'::jsonb;
  END IF;
  RETURN p_text::jsonb;
EXCEPTION WHEN OTHERS THEN
  RETURN '{}'::jsonb;
END;
$$;

CREATE OR REPLACE FUNCTION public.build_internal_auth_email(p_employee_code TEXT)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public, extensions
AS $$
DECLARE
  v_clean TEXT;
  v_slug TEXT;
  v_hash TEXT;
BEGIN
  v_clean := lower(btrim(COALESCE(p_employee_code, 'user')));
  v_slug := regexp_replace(v_clean, '[^a-z0-9_-]', '', 'g');
  v_hash := substr(encode(digest(convert_to(v_clean, 'UTF8'), 'sha256'), 'hex'), 1, 8);
  IF v_slug = '' THEN
    v_slug := 'u';
  END IF;
  RETURN left(v_slug, 32) || '-' || v_hash || '@users.taygroup.local';
END;
$$;

CREATE OR REPLACE FUNCTION public.is_active_staff()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.app_users
    WHERE auth_user_id = auth.uid()
      AND is_active = TRUE
  );
$$;

CREATE OR REPLACE FUNCTION public.my_branch_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT branch_id
  FROM public.app_users
  WHERE auth_user_id = auth.uid()
    AND is_active = TRUE
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.my_app_user_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id
  FROM public.app_users
  WHERE auth_user_id = auth.uid()
    AND is_active = TRUE
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.my_app_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role
  FROM public.app_users
  WHERE auth_user_id = auth.uid()
    AND is_active = TRUE
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.next_sequence_code(p_kind TEXT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_kind TEXT := lower(btrim(COALESCE(p_kind, 'contract')));
  v_year TEXT := to_char(NOW() AT TIME ZONE 'Africa/Cairo', 'YYYY');
  v_yymmdd TEXT := to_char(NOW() AT TIME ZONE 'Africa/Cairo', 'YYMMDD');
  v_seq BIGINT;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_active_staff() THEN
    RAISE EXCEPTION 'FORBIDDEN';
  END IF;

  IF v_kind = 'contract' THEN
    v_seq := nextval('public.seq_contract_no');
    RETURN 'TAY-CNT-' || v_year || '-' || lpad(v_seq::text, 5, '0');
  ELSIF v_kind = 'event_indoor' THEN
    v_seq := nextval('public.seq_event_request_no');
    RETURN 'TAY-IN-' || v_yymmdd || '-' || lpad(v_seq::text, 5, '0');
  ELSIF v_kind = 'event_outdoor' THEN
    v_seq := nextval('public.seq_event_request_no');
    RETURN 'TAY-OUT-' || v_yymmdd || '-' || lpad(v_seq::text, 5, '0');
  ELSIF v_kind = 'portal' THEN
    v_seq := nextval('public.seq_portal_request_no');
    RETURN 'REQ-' || v_yymmdd || '-' || lpad(v_seq::text, 5, '0');
  ELSE
    v_seq := nextval('public.seq_event_request_no');
    RETURN 'TAY-EVT-' || v_yymmdd || '-' || lpad(v_seq::text, 5, '0');
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.can_manage_users()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.app_users
    WHERE auth_user_id = auth.uid()
      AND is_active = TRUE
      AND (
        role = 'system_admin'
        OR COALESCE((permissions->>'canManageUsers')::boolean, FALSE)
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.is_hq_staff()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.app_users
    WHERE auth_user_id = auth.uid()
      AND is_active = TRUE
      AND role IN ('system_admin', 'senior_management', 'marketing_manager', 'admin_staff')
  );
$$;

CREATE OR REPLACE FUNCTION public.can_manage_branches()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.app_users
    WHERE auth_user_id = auth.uid()
      AND is_active = TRUE
      AND (
        role IN ('system_admin', 'marketing_manager')
        OR COALESCE((permissions->>'canManageBranches')::boolean, FALSE)
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.can_write_bookings()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.app_users
    WHERE auth_user_id = auth.uid()
      AND is_active = TRUE
      AND (
        role IN ('system_admin', 'senior_management', 'marketing_manager', 'admin_staff')
        OR COALESCE((permissions->>'canCreateEditBookings')::boolean, FALSE)
        OR COALESCE((permissions->>'canPreliminaryApprove')::boolean, FALSE)
        OR COALESCE((permissions->>'canFinalApprove')::boolean, FALSE)
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.perm_on(p_perms JSONB, p_key TEXT)
RETURNS BOOLEAN
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT lower(COALESCE(p_perms->>p_key, 'false')) = 'true';
$$;

CREATE OR REPLACE FUNCTION public.is_promoter()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(public.my_app_role() = 'company_promoter', FALSE);
$$;

CREATE OR REPLACE FUNCTION public.my_company_ids()
RETURNS SETOF UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT c.id
  FROM public.partner_companies c
  JOIN public.app_users u
    ON u.auth_user_id = auth.uid() AND u.is_active = TRUE
  WHERE c.id = u.company_id
     OR (
       NULLIF(btrim(COALESCE(u.company_name, '')), '') IS NOT NULL
       AND lower(btrim(c.name)) = lower(btrim(u.company_name))
     );
$$;

CREATE OR REPLACE FUNCTION public.my_phone_digits()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT NULLIF(regexp_replace(COALESCE(phone, ''), '[^0-9]', '', 'g'), '')
  FROM public.app_users
  WHERE auth_user_id = auth.uid() AND is_active = TRUE
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.has_full_read()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.app_users
    WHERE auth_user_id = auth.uid()
      AND is_active = TRUE
      AND (
        role IN ('system_admin', 'senior_management', 'marketing_manager', 'admin_staff')
        OR public.perm_on(permissions, 'canViewAllBranches')
        OR public.perm_on(permissions, 'canManageBranches')
        OR public.perm_on(permissions, 'canCreateEditBookings')
        OR public.perm_on(permissions, 'canManageEvents')
        OR public.perm_on(permissions, 'canManageInspections')
        OR public.perm_on(permissions, 'canPreliminaryApprove')
        OR public.perm_on(permissions, 'canFinalApprove')
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.can_edit_app_settings()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_hq_staff() OR public.can_manage_branches();
$$;

-- R2: canCheckInPromoter grants attendance check-in only, NOT general event writes
CREATE OR REPLACE FUNCTION public.can_write_events()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.app_users
    WHERE auth_user_id = auth.uid()
      AND is_active = TRUE
      AND (
        role IN ('system_admin', 'senior_management', 'marketing_manager', 'admin_staff')
        OR public.perm_on(permissions, 'canManageEvents')
        OR public.perm_on(permissions, 'canPreliminaryApprove')
        OR public.perm_on(permissions, 'canFinalApprove')
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.can_write_inspections()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.app_users
    WHERE auth_user_id = auth.uid()
      AND is_active = TRUE
      AND (
        role IN ('system_admin', 'senior_management', 'marketing_manager', 'admin_staff')
        OR public.perm_on(permissions, 'canManageInspections')
      )
  );
$$;

-- Scoped visibility helpers for RLS (R1)
CREATE OR REPLACE FUNCTION public.can_see_event_row(
  p_event_id UUID,
  p_branch_id UUID,
  p_company_id UUID,
  p_notes TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role TEXT := public.my_app_role();
  v_branch UUID;
  v_notes JSONB;
  v_phone TEXT;
BEGIN
  IF v_role IS NULL THEN
    RETURN FALSE;
  END IF;
  IF public.has_full_read() THEN
    RETURN TRUE;
  END IF;

  IF v_role = 'company_promoter' THEN
    IF p_company_id IN (SELECT public.my_company_ids()) THEN
      RETURN TRUE;
    END IF;
    v_phone := public.my_phone_digits();
    IF v_phone IS NOT NULL AND length(v_phone) >= 8 AND EXISTS (
      SELECT 1 FROM public.event_promoters ep
      WHERE ep.event_id = p_event_id
        AND regexp_replace(COALESCE(ep.phone, ''), '[^0-9]', '', 'g') = v_phone
    ) THEN
      RETURN TRUE;
    END IF;
    RETURN FALSE;
  END IF;

  v_branch := public.my_branch_id();
  IF v_branch IS NULL THEN
    RETURN FALSE;
  END IF;
  IF p_branch_id = v_branch THEN
    RETURN TRUE;
  END IF;
  v_notes := public.safe_parse_jsonb(p_notes);
  IF v_notes->>'sellingBranchId' = v_branch::text THEN
    RETURN TRUE;
  END IF;
  IF jsonb_typeof(v_notes->'branchIds') = 'array' AND (v_notes->'branchIds') ? v_branch::text THEN
    RETURN TRUE;
  END IF;
  RETURN FALSE;
END;
$$;

CREATE OR REPLACE FUNCTION public.can_see_event_by_id(p_event_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE((
    SELECT public.can_see_event_row(e.id, e.branch_id, e.company_id, e.notes)
    FROM public.marketing_events e
    WHERE e.id = p_event_id
  ), FALSE);
$$;

CREATE OR REPLACE FUNCTION public.can_see_company(p_company_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    public.has_full_read()
    OR p_company_id IN (SELECT public.my_company_ids())
    OR (
      NOT public.is_promoter()
      AND public.my_branch_id() IS NOT NULL
      AND (
        EXISTS (
          SELECT 1 FROM public.space_bookings s
          WHERE s.company_id = p_company_id AND s.branch_id = public.my_branch_id()
        )
        OR EXISTS (
          SELECT 1 FROM public.marketing_events e
          WHERE e.company_id = p_company_id
            AND public.can_see_event_row(e.id, e.branch_id, e.company_id, e.notes)
        )
      )
    );
$$;

CREATE OR REPLACE FUNCTION public.can_see_inspection(p_inspection_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE((
    SELECT public.has_full_read()
           OR (NOT public.is_promoter() AND i.branch_id = public.my_branch_id())
    FROM public.pharmacy_inspections i
    WHERE i.id = p_inspection_id
  ), FALSE);
$$;

-- ============================================================================
-- 3. One-Time Idempotent Data Migration & Base64 Cleanup
--    Migrates __SLOT_META__ & __APP_STATE_META__ out of field_tasks_reports,
--    cleans existing data:image Base64 strings, and adds DB constraints.
-- ============================================================================

DO $$
DECLARE
  v_meta_row RECORD;
  v_slot_row RECORD;
  v_meta_json JSONB;
  v_slot_json JSONB;
  v_elem JSONB;
  v_key TEXT;
  v_val JSONB;
  v_branch_uuid UUID;
  v_fallback_branch UUID;
  v_idx INT;
  v_clean_photos JSONB;
  v_clean_photo TEXT;
  v_att_uuid UUID;
BEGIN
  SELECT id INTO v_fallback_branch FROM public.branches ORDER BY code ASC LIMIT 1;

  -- 3A. Migrate __SLOT_META__ rows from field_tasks_reports -> ad_spaces_inventory columns
  FOR v_slot_row IN
    SELECT *
    FROM public.field_tasks_reports
    WHERE title = '__SLOT_META__'
  LOOP
    v_slot_json := public.safe_parse_jsonb(v_slot_row.notes);
    v_clean_photo := COALESCE(NULLIF(v_slot_row.photo_url, ''), NULLIF(v_slot_json->>'photoUrl', ''), 'facade');
    IF v_clean_photo LIKE 'data:image%' THEN
      v_clean_photo := 'facade';
    END IF;

    SELECT COALESCE(jsonb_agg(elem), '[]'::jsonb)
    INTO v_clean_photos
    FROM jsonb_array_elements_text(COALESCE(v_slot_json->'photos', '[]'::jsonb)) AS elem
    WHERE elem NOT LIKE 'data:image%';

    UPDATE public.ad_spaces_inventory
    SET slot_name = COALESCE(NULLIF(v_slot_json->>'slotNumberOrName', ''), slot_name, code_name),
        photo_url = v_clean_photo,
        photos = v_clean_photos,
        assigned_booking_id = CASE
          WHEN COALESCE(v_slot_json->>'assignedBookingId', '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
            THEN (v_slot_json->>'assignedBookingId')::uuid
          ELSE assigned_booking_id
        END,
        assigned_company_name = COALESCE(NULLIF(v_slot_json->>'assignedCompanyName', ''), assigned_company_name),
        assigned_contract_number = COALESCE(NULLIF(v_slot_json->>'assignedContractNumber', ''), assigned_contract_number),
        assigned_start_date = CASE
          WHEN COALESCE(v_slot_json->>'assignedStartDate', '') ~ '^\d{4}-\d{2}-\d{2}$' THEN (v_slot_json->>'assignedStartDate')::date
          ELSE assigned_start_date
        END,
        assigned_end_date = CASE
          WHEN COALESCE(v_slot_json->>'assignedEndDate', '') ~ '^\d{4}-\d{2}-\d{2}$' THEN (v_slot_json->>'assignedEndDate')::date
          ELSE assigned_end_date
        END,
        assigned_artwork_url = CASE
          WHEN COALESCE(v_slot_json->>'assignedArtworkUrl', '') LIKE 'data:image%' THEN NULL
          ELSE COALESCE(NULLIF(v_slot_json->>'assignedArtworkUrl', ''), assigned_artwork_url)
        END,
        last_updated = CASE
          WHEN COALESCE(v_slot_json->>'lastUpdated', '') ~ '^\d{4}-\d{2}-\d{2}$' THEN (v_slot_json->>'lastUpdated')::date
          WHEN v_slot_row.timestamp ~ '^\d{4}-\d{2}-\d{2}$' THEN v_slot_row.timestamp::date
          ELSE last_updated
        END,
        notes = COALESCE(NULLIF(v_slot_json->>'notes', ''), notes)
    WHERE id::text = COALESCE(NULLIF(v_slot_row.assigned_staff, ''), NULLIF(v_slot_json->>'id', ''));
  END LOOP;

  -- 3B. Migrate __APP_STATE_META__ row into normalized tables
  FOR v_meta_row IN
    SELECT *
    FROM public.field_tasks_reports
    WHERE id = 'aaaaaaaa-aaaa-4aaa-8aaa-000000000001'::uuid
       OR title = '__APP_STATE_META__'
  LOOP
    v_meta_json := public.safe_parse_jsonb(v_meta_row.notes);

    -- availableClasses -> app_settings
    IF jsonb_typeof(v_meta_json->'availableClasses') = 'array' AND jsonb_array_length(v_meta_json->'availableClasses') > 0 THEN
      INSERT INTO public.app_settings (key, value, updated_at)
      VALUES ('available_classes', v_meta_json->'availableClasses', NOW())
      ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW();
    END IF;

    -- spaceCategories -> space_categories
    IF jsonb_typeof(v_meta_json->'spaceCategories') = 'array' THEN
      v_idx := 0;
      FOR v_elem IN SELECT * FROM jsonb_array_elements(v_meta_json->'spaceCategories')
      LOOP
        v_idx := v_idx + 1;
        v_clean_photo := COALESCE(NULLIF(v_elem->>'defaultPhotoUrl', ''), 'facade');
        IF v_clean_photo LIKE 'data:image%' THEN
          v_clean_photo := 'facade';
        END IF;
        SELECT COALESCE(jsonb_agg(p), '[]'::jsonb)
        INTO v_clean_photos
        FROM jsonb_array_elements_text(COALESCE(v_elem->'photos', '[]'::jsonb)) AS p
        WHERE p NOT LIKE 'data:image%';

        INSERT INTO public.space_categories (
          id, name, full_title, default_dimensions, default_monthly_price,
          class_prices, description, default_photo_url, photos, sort_order, updated_at
        ) VALUES (
          COALESCE(NULLIF(v_elem->>'id', ''), 'cat-' || v_idx::text),
          left(COALESCE(NULLIF(v_elem->>'name', ''), 'مساحة إعلانية'), 128),
          left(COALESCE(NULLIF(v_elem->>'fullTitle', ''), NULLIF(v_elem->>'name', ''), 'مساحة إعلانية'), 256),
          left(COALESCE(NULLIF(v_elem->>'defaultDimensions', ''), '4.0م × 2.5م'), 64),
          COALESCE((v_elem->>'defaultMonthlyPrice')::numeric, 15000),
          COALESCE(v_elem->'classPrices', '{}'::jsonb),
          NULLIF(v_elem->>'description', ''),
          v_clean_photo,
          v_clean_photos,
          v_idx,
          NOW()
        )
        ON CONFLICT (id) DO NOTHING;
      END LOOP;
    END IF;

    -- inspectionTemplates -> inspection_templates
    IF jsonb_typeof(v_meta_json->'inspectionTemplates') = 'array' THEN
      v_idx := 0;
      FOR v_elem IN SELECT * FROM jsonb_array_elements(v_meta_json->'inspectionTemplates')
      LOOP
        v_idx := v_idx + 1;
        INSERT INTO public.inspection_templates (
          id, category, category_title, item_description, is_mandatory,
          guidance_notes, reference_standard, display_order, updated_at
        ) VALUES (
          COALESCE(NULLIF(v_elem->>'id', ''), 'tmpl-' || v_idx::text),
          left(COALESCE(NULLIF(v_elem->>'category', ''), 'tools'), 64),
          left(COALESCE(NULLIF(v_elem->>'categoryTitle', ''), 'الأدوات والتجهيزات الصيدلية'), 128),
          COALESCE(NULLIF(v_elem->>'itemDescription', ''), 'بند تدقيق صيدلي'),
          COALESCE((v_elem->>'isMandatory')::boolean, TRUE),
          NULLIF(v_elem->>'guidanceNotes', ''),
          NULLIF(v_elem->>'referenceStandard', ''),
          COALESCE((v_elem->>'displayOrder')::int, v_idx),
          NOW()
        )
        ON CONFLICT (id) DO NOTHING;
      END LOOP;
    END IF;

    -- branchClassOverrides & branchEmailOverrides -> branches columns
    IF jsonb_typeof(v_meta_json->'branchClassOverrides') = 'object' THEN
      FOR v_key, v_val IN SELECT * FROM jsonb_each(v_meta_json->'branchClassOverrides')
      LOOP
        UPDATE public.branches
        SET class_tier = left(btrim(v_val #>> '{}'), 32)
        WHERE upper(code) = upper(v_key) AND NULLIF(btrim(v_val #>> '{}'), '') IS NOT NULL;
      END LOOP;
    END IF;

    IF jsonb_typeof(v_meta_json->'branchEmailOverrides') = 'object' THEN
      FOR v_key, v_val IN SELECT * FROM jsonb_each(v_meta_json->'branchEmailOverrides')
      LOOP
        UPDATE public.branches
        SET branch_email = COALESCE(NULLIF(v_val->>'branchEmail', ''), branch_email),
            owner_email = COALESCE(NULLIF(v_val->>'ownerEmail', ''), owner_email),
            eda_manager_email = COALESCE(NULLIF(v_val->>'edaManagerEmail', ''), eda_manager_email)
        WHERE upper(code) = upper(v_key);
      END LOOP;
    END IF;

    -- permanentPromoters -> permanent_promoters
    IF jsonb_typeof(v_meta_json->'permanentPromoters') = 'array' THEN
      FOR v_elem IN SELECT * FROM jsonb_array_elements(v_meta_json->'permanentPromoters')
      LOOP
        SELECT id INTO v_branch_uuid
        FROM public.branches
        WHERE id::text = COALESCE(v_elem->>'branchId', '')
           OR upper(code) = upper(COALESCE(v_elem->>'branchId', ''))
           OR name = COALESCE(v_elem->>'branchName', '')
        LIMIT 1;
        IF v_branch_uuid IS NULL THEN
          v_branch_uuid := v_fallback_branch;
        END IF;
        IF v_branch_uuid IS NOT NULL THEN
          v_att_uuid := CASE
            WHEN COALESCE(v_elem->>'id', '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
              THEN (v_elem->>'id')::uuid
            ELSE gen_random_uuid()
          END;
          INSERT INTO public.permanent_promoters (
            id, promoter_name, promoter_phone, company_id, company_name,
            branch_id, branch_name, assigned_days, shift_hours, monthly_target_sales,
            annual_contract_year, is_active, monthly_evaluations, notes, last_annual_update
          ) VALUES (
            v_att_uuid,
            left(COALESCE(NULLIF(v_elem->>'promoterName', ''), 'بروموتر دائم'), 128),
            left(COALESCE(v_elem->>'promoterPhone', ''), 32),
            CASE
              WHEN COALESCE(v_elem->>'companyId', '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
                THEN (v_elem->>'companyId')::uuid
              ELSE NULL
            END,
            left(COALESCE(NULLIF(v_elem->>'companyName', ''), 'شركة شريكة'), 128),
            v_branch_uuid,
            NULLIF(v_elem->>'branchName', ''),
            COALESCE(v_elem->'assignedDays', '[]'::jsonb),
            left(COALESCE(v_elem->>'shiftHours', ''), 64),
            COALESCE((v_elem->>'monthlyTargetSales')::numeric, 0),
            COALESCE((v_elem->>'annualContractYear')::int, 2026),
            COALESCE(v_elem->>'status', 'active') <> 'paused',
            COALESCE(v_elem->'monthlyEvaluations', '{}'::jsonb),
            NULLIF(v_elem->>'notes', ''),
            CASE
              WHEN COALESCE(v_elem->>'lastAnnualUpdate', '') ~ '^\d{4}-\d{2}-\d{2}$' THEN (v_elem->>'lastAnnualUpdate')::date
              ELSE NULL
            END
          )
          ON CONFLICT (id) DO NOTHING;
        END IF;
      END LOOP;
    END IF;

    -- promoterAttendanceLogs -> promoter_attendance
    IF jsonb_typeof(v_meta_json->'promoterAttendanceLogs') = 'array' THEN
      FOR v_elem IN SELECT * FROM jsonb_array_elements(v_meta_json->'promoterAttendanceLogs')
      LOOP
        SELECT id INTO v_branch_uuid
        FROM public.branches
        WHERE id::text = COALESCE(v_elem->>'branchId', '')
           OR upper(code) = upper(COALESCE(v_elem->>'branchId', ''))
           OR name = COALESCE(v_elem->>'branchName', '')
        LIMIT 1;
        IF v_branch_uuid IS NULL THEN
          v_branch_uuid := v_fallback_branch;
        END IF;
        IF v_branch_uuid IS NOT NULL THEN
          v_att_uuid := CASE
            WHEN COALESCE(v_elem->>'id', '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
              THEN (v_elem->>'id')::uuid
            ELSE gen_random_uuid()
          END;
          INSERT INTO public.promoter_attendance (
            id, user_id, promoter_name, promoter_phone, company_name,
            branch_id, branch_name, event_title, attendance_date,
            check_in_time, check_out_time, status, sales_achieved, notes
          ) VALUES (
            v_att_uuid,
            CASE
              WHEN COALESCE(v_elem->>'userId', '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
                AND EXISTS (SELECT 1 FROM public.app_users WHERE id = (v_elem->>'userId')::uuid)
                THEN (v_elem->>'userId')::uuid
              ELSE NULL
            END,
            left(COALESCE(NULLIF(v_elem->>'promoterName', ''), 'بروموتر'), 128),
            left(COALESCE(v_elem->>'promoterPhone', ''), 32),
            left(COALESCE(NULLIF(v_elem->>'companyName', ''), 'شركة شريكة'), 128),
            v_branch_uuid,
            NULLIF(v_elem->>'branchName', ''),
            NULLIF(v_elem->>'eventTitle', ''),
            CASE
              WHEN COALESCE(v_elem->>'date', '') ~ '^\d{4}-\d{2}-\d{2}$' THEN (v_elem->>'date')::date
              ELSE (NOW() AT TIME ZONE 'Africa/Cairo')::date
            END,
            left(COALESCE(NULLIF(v_elem->>'checkInTime', ''), '09:00'), 32),
            NULLIF(left(COALESCE(v_elem->>'checkOutTime', ''), 32), ''),
            CASE WHEN COALESCE(v_elem->>'status', 'present') = 'checked_out' THEN 'checked_out' ELSE 'present' END,
            COALESCE((v_elem->>'salesAchieved')::numeric, 0),
            COALESCE(v_elem->>'notes', '')
          )
          ON CONFLICT (id) DO NOTHING;
        END IF;
      END LOOP;
    END IF;
  END LOOP;

  -- 3C. Delete synthetic blob marker rows from field_tasks_reports
  DELETE FROM public.field_tasks_reports
  WHERE title IN ('__APP_STATE_META__', '__SLOT_META__')
     OR id = 'aaaaaaaa-aaaa-4aaa-8aaa-000000000001'::uuid;

  -- 3D. Scrub any existing Base64 data:image strings across all media columns
  UPDATE public.ad_spaces_inventory
  SET photo_url = CASE WHEN photo_url LIKE 'data:image%' THEN 'facade' ELSE photo_url END,
      assigned_artwork_url = CASE WHEN assigned_artwork_url LIKE 'data:image%' THEN NULL ELSE assigned_artwork_url END,
      photos = COALESCE(
        (SELECT jsonb_agg(p) FROM jsonb_array_elements_text(COALESCE(photos, '[]'::jsonb)) AS p WHERE p NOT LIKE 'data:image%'),
        '[]'::jsonb
      )
  WHERE photo_url LIKE 'data:image%'
     OR assigned_artwork_url LIKE 'data:image%'
     OR photos::text LIKE '%data:image%';

  UPDATE public.field_tasks_reports
  SET photo_url = 'facade'
  WHERE photo_url LIKE 'data:image%';

  UPDATE public.inspection_checklists
  SET photo_url = NULL
  WHERE photo_url LIKE 'data:image%';

  UPDATE public.space_bookings
  SET artwork_url = NULL
  WHERE artwork_url LIKE 'data:image%';

  UPDATE public.space_categories
  SET default_photo_url = CASE WHEN default_photo_url LIKE 'data:image%' THEN 'facade' ELSE default_photo_url END,
      photos = COALESCE(
        (SELECT jsonb_agg(p) FROM jsonb_array_elements_text(COALESCE(photos, '[]'::jsonb)) AS p WHERE p NOT LIKE 'data:image%'),
        '[]'::jsonb
      )
  WHERE default_photo_url LIKE 'data:image%'
     OR photos::text LIKE '%data:image%';

  -- 3E. Backfill marketing_events.request_number from notes JSON safely and deduplicate before UNIQUE index
  UPDATE public.marketing_events
  SET request_number = left(btrim(public.safe_parse_jsonb(notes)->>'requestNumber'), 64)
  WHERE request_number IS NULL
    AND NULLIF(btrim(public.safe_parse_jsonb(notes)->>'requestNumber'), '') IS NOT NULL;

  WITH ranked AS (
    SELECT id,
           request_number,
           ROW_NUMBER() OVER (PARTITION BY request_number, branch_id ORDER BY created_at ASC, id ASC) AS rn
    FROM public.marketing_events
    WHERE request_number IS NOT NULL
  )
  UPDATE public.marketing_events e
  SET request_number = left(e.request_number || '-' || r.rn::text, 64)
  FROM ranked r
  WHERE e.id = r.id
    AND r.rn > 1;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_marketing_events_req_branch
  ON public.marketing_events (request_number, branch_id)
  WHERE request_number IS NOT NULL;

-- Prevent Base64 data:image persistence at the database constraint layer
ALTER TABLE public.ad_spaces_inventory DROP CONSTRAINT IF EXISTS chk_ad_spaces_no_base64;
ALTER TABLE public.ad_spaces_inventory
  ADD CONSTRAINT chk_ad_spaces_no_base64
  CHECK (
    (photo_url IS NULL OR left(photo_url, 10) <> 'data:image')
    AND (assigned_artwork_url IS NULL OR left(assigned_artwork_url, 10) <> 'data:image')
  );

ALTER TABLE public.field_tasks_reports DROP CONSTRAINT IF EXISTS chk_reports_no_base64;
ALTER TABLE public.field_tasks_reports
  ADD CONSTRAINT chk_reports_no_base64
  CHECK (left(photo_url, 10) <> 'data:image');

ALTER TABLE public.inspection_checklists DROP CONSTRAINT IF EXISTS chk_checklists_no_base64;
ALTER TABLE public.inspection_checklists
  ADD CONSTRAINT chk_checklists_no_base64
  CHECK (photo_url IS NULL OR left(photo_url, 10) <> 'data:image');

ALTER TABLE public.space_bookings DROP CONSTRAINT IF EXISTS chk_bookings_no_base64;
ALTER TABLE public.space_bookings
  ADD CONSTRAINT chk_bookings_no_base64
  CHECK (artwork_url IS NULL OR left(artwork_url, 10) <> 'data:image');

ALTER TABLE public.space_categories DROP CONSTRAINT IF EXISTS chk_categories_no_base64;
ALTER TABLE public.space_categories
  ADD CONSTRAINT chk_categories_no_base64
  CHECK (left(default_photo_url, 10) <> 'data:image');

-- ============================================================================
-- 4. Strict Row Level Security (RLS) on All Tables (Including New Tables)
-- ============================================================================

DO $$
DECLARE
  v_tbl TEXT;
  v_pol RECORD;
BEGIN
  FOREACH v_tbl IN ARRAY ARRAY[
    'branches',
    'partner_companies',
    'ad_spaces_inventory',
    'space_bookings',
    'marketing_events',
    'event_promoters',
    'pharmacy_inspections',
    'inspection_checklists',
    'field_tasks_reports',
    'app_users',
    'space_categories',
    'inspection_templates',
    'app_settings',
    'permanent_promoters',
    'promoter_attendance'
  ]
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', v_tbl);
    FOR v_pol IN
      SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = v_tbl
    LOOP
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', v_pol.policyname, v_tbl);
    END LOOP;
  END LOOP;
END $$;

REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE SELECT ON
  public.partner_companies,
  public.ad_spaces_inventory,
  public.space_bookings,
  public.marketing_events,
  public.event_promoters,
  public.pharmacy_inspections,
  public.inspection_checklists,
  public.field_tasks_reports,
  public.app_users,
  public.space_categories,
  public.inspection_templates,
  public.app_settings,
  public.permanent_promoters,
  public.promoter_attendance
FROM anon;

GRANT SELECT ON public.branches TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.branches,
  public.partner_companies,
  public.ad_spaces_inventory,
  public.space_bookings,
  public.marketing_events,
  public.event_promoters,
  public.pharmacy_inspections,
  public.inspection_checklists,
  public.field_tasks_reports,
  public.space_categories,
  public.inspection_templates,
  public.app_settings,
  public.permanent_promoters,
  public.promoter_attendance
TO authenticated;
GRANT SELECT ON public.app_users TO authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;

-- 4.1 branches
CREATE POLICY branches_public_read ON public.branches
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY branches_staff_insert ON public.branches
  FOR INSERT TO authenticated WITH CHECK (public.can_manage_branches() OR public.is_hq_staff());
CREATE POLICY branches_staff_update ON public.branches
  FOR UPDATE TO authenticated USING (public.can_manage_branches() OR public.is_hq_staff())
  WITH CHECK (public.can_manage_branches() OR public.is_hq_staff());
CREATE POLICY branches_staff_delete ON public.branches
  FOR DELETE TO authenticated USING (public.can_manage_branches());

-- 4.2 partner_companies (R1: scoped by branch / promoter company)
CREATE POLICY companies_staff_read ON public.partner_companies
  FOR SELECT TO authenticated
  USING (public.is_active_staff() AND public.can_see_company(id));
CREATE POLICY companies_staff_write ON public.partner_companies
  FOR INSERT TO authenticated WITH CHECK (public.is_hq_staff() OR public.can_write_bookings() OR public.can_write_events());
CREATE POLICY companies_staff_update ON public.partner_companies
  FOR UPDATE TO authenticated USING (public.is_hq_staff() OR public.can_write_bookings() OR public.can_write_events())
  WITH CHECK (public.is_hq_staff() OR public.can_write_bookings() OR public.can_write_events());
CREATE POLICY companies_staff_delete ON public.partner_companies
  FOR DELETE TO authenticated USING (public.is_hq_staff());

-- 4.3 ad_spaces_inventory (R1: scoped for branch_user; blocked for promoter)
CREATE POLICY slots_staff_read ON public.ad_spaces_inventory
  FOR SELECT TO authenticated
  USING (public.has_full_read() OR (NOT public.is_promoter() AND branch_id = public.my_branch_id()));
CREATE POLICY slots_staff_write ON public.ad_spaces_inventory
  FOR INSERT TO authenticated WITH CHECK (public.can_write_bookings() OR public.can_manage_branches());
CREATE POLICY slots_staff_update ON public.ad_spaces_inventory
  FOR UPDATE TO authenticated USING (public.can_write_bookings() OR public.can_manage_branches())
  WITH CHECK (public.can_write_bookings() OR public.can_manage_branches());
CREATE POLICY slots_staff_delete ON public.ad_spaces_inventory
  FOR DELETE TO authenticated USING (public.is_hq_staff());

-- 4.4 space_bookings (R1: scoped by branch_user / promoter company)
CREATE POLICY bookings_staff_read ON public.space_bookings
  FOR SELECT TO authenticated
  USING (
    public.has_full_read()
    OR (NOT public.is_promoter() AND branch_id = public.my_branch_id())
    OR (public.is_promoter() AND company_id IN (SELECT public.my_company_ids()))
  );
CREATE POLICY bookings_staff_write ON public.space_bookings
  FOR INSERT TO authenticated WITH CHECK (public.can_write_bookings());
CREATE POLICY bookings_staff_update ON public.space_bookings
  FOR UPDATE TO authenticated USING (public.can_write_bookings())
  WITH CHECK (public.can_write_bookings());
CREATE POLICY bookings_staff_delete ON public.space_bookings
  FOR DELETE TO authenticated USING (public.is_hq_staff());

-- 4.5 marketing_events (R1: scoped by branch, multi-branch notes, promoter company/phone; R2: promoters can only update sales/extras on visible events via trigger guard)
CREATE POLICY events_staff_read ON public.marketing_events
  FOR SELECT TO authenticated
  USING (public.can_see_event_row(id, branch_id, company_id, notes));
CREATE POLICY events_staff_insert ON public.marketing_events
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_hq_staff()
    OR public.can_write_events()
    OR (public.is_promoter() AND public.can_see_event_row(id, branch_id, company_id, notes))
  );
CREATE POLICY events_staff_update ON public.marketing_events
  FOR UPDATE TO authenticated
  USING (
    public.can_write_events()
    OR (public.is_promoter() AND public.can_see_event_row(id, branch_id, company_id, notes))
  )
  WITH CHECK (
    public.can_write_events()
    OR (public.is_promoter() AND public.can_see_event_row(id, branch_id, company_id, notes))
  );
CREATE POLICY events_staff_delete ON public.marketing_events
  FOR DELETE TO authenticated USING (public.is_hq_staff());

-- 4.6 event_promoters (R1: scoped via parent event visibility; R2: promoters can only write their own promoter row via trigger guard)
CREATE POLICY promoters_staff_read ON public.event_promoters
  FOR SELECT TO authenticated
  USING (public.can_see_event_by_id(event_id));
CREATE POLICY promoters_staff_insert ON public.event_promoters
  FOR INSERT TO authenticated
  WITH CHECK (
    public.can_write_events()
    OR (public.is_promoter() AND public.can_see_event_by_id(event_id))
  );
CREATE POLICY promoters_staff_update ON public.event_promoters
  FOR UPDATE TO authenticated
  USING (
    public.can_write_events()
    OR (public.is_promoter() AND public.can_see_event_by_id(event_id))
  )
  WITH CHECK (
    public.can_write_events()
    OR (public.is_promoter() AND public.can_see_event_by_id(event_id))
  );
CREATE POLICY promoters_staff_delete ON public.event_promoters
  FOR DELETE TO authenticated USING (public.is_hq_staff());

-- 4.7 pharmacy_inspections (R1: scoped for branch_user; blocked for promoter)
CREATE POLICY inspections_staff_read ON public.pharmacy_inspections
  FOR SELECT TO authenticated
  USING (public.has_full_read() OR (NOT public.is_promoter() AND branch_id = public.my_branch_id()));
CREATE POLICY inspections_staff_insert ON public.pharmacy_inspections
  FOR INSERT TO authenticated WITH CHECK (public.can_write_inspections());
CREATE POLICY inspections_staff_update ON public.pharmacy_inspections
  FOR UPDATE TO authenticated USING (public.can_write_inspections())
  WITH CHECK (public.can_write_inspections());
CREATE POLICY inspections_staff_delete ON public.pharmacy_inspections
  FOR DELETE TO authenticated USING (public.is_hq_staff());

-- 4.8 inspection_checklists (R1: scoped via parent inspection visibility)
CREATE POLICY checklists_staff_read ON public.inspection_checklists
  FOR SELECT TO authenticated
  USING (public.can_see_inspection(inspection_id));
CREATE POLICY checklists_staff_insert ON public.inspection_checklists
  FOR INSERT TO authenticated WITH CHECK (public.can_write_inspections());
CREATE POLICY checklists_staff_update ON public.inspection_checklists
  FOR UPDATE TO authenticated USING (public.can_write_inspections())
  WITH CHECK (public.can_write_inspections());
CREATE POLICY checklists_staff_delete ON public.inspection_checklists
  FOR DELETE TO authenticated USING (public.is_hq_staff() OR public.can_write_inspections());

-- 4.9 field_tasks_reports (R1: scoped read & branch-scoped insert; HQ-only update/delete)
CREATE POLICY reports_staff_read ON public.field_tasks_reports
  FOR SELECT TO authenticated
  USING (
    public.is_active_staff()
    AND (
      public.has_full_read()
      OR (NOT public.is_promoter() AND branch_id = public.my_branch_id())
      OR (
        public.is_promoter()
        AND lower(btrim(COALESCE(company_name, ''))) IN (
          SELECT lower(btrim(c.name)) FROM public.partner_companies c
          WHERE c.id IN (SELECT public.my_company_ids())
        )
      )
    )
  );
CREATE POLICY reports_staff_insert ON public.field_tasks_reports
  FOR INSERT TO authenticated
  WITH CHECK (
    public.has_full_read()
    OR (NOT public.is_promoter() AND branch_id = public.my_branch_id())
  );
CREATE POLICY reports_staff_update ON public.field_tasks_reports
  FOR UPDATE TO authenticated USING (public.is_hq_staff())
  WITH CHECK (public.is_hq_staff());
CREATE POLICY reports_staff_delete ON public.field_tasks_reports
  FOR DELETE TO authenticated USING (public.is_hq_staff());

-- 4.10 app_users
CREATE POLICY app_users_read_self_or_admin ON public.app_users
  FOR SELECT TO authenticated
  USING (auth_user_id = auth.uid() OR public.can_manage_users());
CREATE POLICY app_users_block_direct_insert ON public.app_users
  FOR INSERT TO authenticated WITH CHECK (FALSE);
CREATE POLICY app_users_block_direct_update ON public.app_users
  FOR UPDATE TO authenticated USING (FALSE) WITH CHECK (FALSE);
CREATE POLICY app_users_block_direct_delete ON public.app_users
  FOR DELETE TO authenticated USING (FALSE);

-- 4.11 space_categories (readable by active staff; editable by HQ/branch/booking managers only)
CREATE POLICY space_categories_staff_read ON public.space_categories
  FOR SELECT TO authenticated USING (public.is_active_staff());
CREATE POLICY space_categories_staff_write ON public.space_categories
  FOR INSERT TO authenticated WITH CHECK (public.can_edit_app_settings() OR public.can_write_bookings());
CREATE POLICY space_categories_staff_update ON public.space_categories
  FOR UPDATE TO authenticated USING (public.can_edit_app_settings() OR public.can_write_bookings())
  WITH CHECK (public.can_edit_app_settings() OR public.can_write_bookings());
CREATE POLICY space_categories_staff_delete ON public.space_categories
  FOR DELETE TO authenticated USING (public.is_hq_staff());

-- 4.12 inspection_templates (readable by active staff; editable by inspection managers only)
CREATE POLICY inspection_templates_staff_read ON public.inspection_templates
  FOR SELECT TO authenticated USING (public.is_active_staff());
CREATE POLICY inspection_templates_staff_write ON public.inspection_templates
  FOR INSERT TO authenticated WITH CHECK (public.can_write_inspections());
CREATE POLICY inspection_templates_staff_update ON public.inspection_templates
  FOR UPDATE TO authenticated USING (public.can_write_inspections())
  WITH CHECK (public.can_write_inspections());
CREATE POLICY inspection_templates_staff_delete ON public.inspection_templates
  FOR DELETE TO authenticated USING (public.can_write_inspections());

-- 4.13 app_settings (R3: readable by active staff; editable only by HQ or branch managers)
CREATE POLICY app_settings_staff_read ON public.app_settings
  FOR SELECT TO authenticated USING (public.is_active_staff());
CREATE POLICY app_settings_staff_write ON public.app_settings
  FOR INSERT TO authenticated WITH CHECK (public.can_edit_app_settings());
CREATE POLICY app_settings_staff_update ON public.app_settings
  FOR UPDATE TO authenticated USING (public.can_edit_app_settings())
  WITH CHECK (public.can_edit_app_settings());
CREATE POLICY app_settings_staff_delete ON public.app_settings
  FOR DELETE TO authenticated USING (public.is_hq_staff());

-- 4.14 permanent_promoters (R1: scoped by branch / promoter company or listed phone)
CREATE POLICY perm_promoters_staff_read ON public.permanent_promoters
  FOR SELECT TO authenticated
  USING (
    public.has_full_read()
    OR (NOT public.is_promoter() AND branch_id = public.my_branch_id())
    OR (
      public.is_promoter()
      AND (
        company_id IN (SELECT public.my_company_ids())
        OR lower(btrim(COALESCE(company_name, ''))) IN (
          SELECT lower(btrim(c.name)) FROM public.partner_companies c
          WHERE c.id IN (SELECT public.my_company_ids())
        )
        OR (
          public.my_phone_digits() IS NOT NULL
          AND length(public.my_phone_digits()) >= 8
          AND regexp_replace(COALESCE(promoter_phone, ''), '[^0-9]', '', 'g') = public.my_phone_digits()
        )
      )
      AND (public.my_branch_id() IS NULL OR branch_id = public.my_branch_id())
    )
  );
CREATE POLICY perm_promoters_staff_insert ON public.permanent_promoters
  FOR INSERT TO authenticated WITH CHECK (public.can_write_events());
CREATE POLICY perm_promoters_staff_update ON public.permanent_promoters
  FOR UPDATE TO authenticated USING (public.can_write_events())
  WITH CHECK (public.can_write_events());
CREATE POLICY perm_promoters_staff_delete ON public.permanent_promoters
  FOR DELETE TO authenticated USING (public.is_hq_staff());

-- 4.15 promoter_attendance (R1+R2: promoters write only their own attendance rows stamped by trigger; HQ/event managers manage all)
CREATE POLICY attendance_staff_read ON public.promoter_attendance
  FOR SELECT TO authenticated
  USING (
    public.has_full_read()
    OR (NOT public.is_promoter() AND branch_id = public.my_branch_id())
    OR auth_user_id = auth.uid()
    OR user_id = public.my_app_user_id()
  );
CREATE POLICY attendance_staff_insert ON public.promoter_attendance
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_hq_staff()
    OR public.can_write_events()
    OR (
      public.is_active_staff()
      AND (auth_user_id = auth.uid() OR user_id = public.my_app_user_id())
      AND (auth_user_id IS NULL OR auth_user_id = auth.uid())
      AND (user_id IS NULL OR user_id = public.my_app_user_id())
    )
  );
CREATE POLICY attendance_staff_update ON public.promoter_attendance
  FOR UPDATE TO authenticated
  USING (
    public.is_hq_staff()
    OR public.can_write_events()
    OR (
      public.is_active_staff()
      AND (auth_user_id = auth.uid() OR user_id = public.my_app_user_id())
    )
  )
  WITH CHECK (
    public.is_hq_staff()
    OR public.can_write_events()
    OR (
      public.is_active_staff()
      AND (auth_user_id = auth.uid() OR user_id = public.my_app_user_id())
      AND (auth_user_id IS NULL OR auth_user_id = auth.uid())
      AND (user_id IS NULL OR user_id = public.my_app_user_id())
    )
  );
CREATE POLICY attendance_staff_delete ON public.promoter_attendance
  FOR DELETE TO authenticated USING (public.is_hq_staff());

-- 4.16 Write-guard triggers (SECURITY INVOKER: enforce column-level / identity stamping on direct browser writes)
CREATE OR REPLACE FUNCTION public.guard_promoter_event_write()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_old JSONB;
  v_new JSONB;
BEGIN
  IF current_user <> 'authenticated' OR NOT public.is_promoter() OR public.can_write_events() THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NOT EXISTS (SELECT 1 FROM public.marketing_events WHERE id = NEW.id) THEN
      RAISE EXCEPTION 'PROMOTER_CANNOT_CREATE_EVENTS' USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  -- UPDATE: everything stays as it was, except actual_sales_revenue and promotersExtra in notes
  v_old := public.safe_parse_jsonb(OLD.notes);
  v_new := public.safe_parse_jsonb(NEW.notes);

  NEW.actual_sales_revenue := GREATEST(0, COALESCE(NEW.actual_sales_revenue, OLD.actual_sales_revenue));

  IF v_new ? 'promotersExtra' THEN
    IF OLD.notes IS NULL OR btrim(OLD.notes) = '' OR btrim(OLD.notes) LIKE '{%' THEN
      NEW.notes := (v_old || jsonb_build_object('promotersExtra', v_new->'promotersExtra'))::text;
    ELSE
      NEW.notes := OLD.notes;
    END IF;
  ELSE
    NEW.notes := OLD.notes;
  END IF;

  NEW := jsonb_populate_record(
    NEW,
    (to_jsonb(OLD) - ARRAY['actual_sales_revenue', 'notes'])
      || jsonb_build_object('actual_sales_revenue', NEW.actual_sales_revenue, 'notes', NEW.notes)
  );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_promoter_event_write ON public.marketing_events;
CREATE TRIGGER trg_guard_promoter_event_write
  BEFORE INSERT OR UPDATE ON public.marketing_events
  FOR EACH ROW EXECUTE FUNCTION public.guard_promoter_event_write();

CREATE OR REPLACE FUNCTION public.guard_promoter_row_write()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_phone TEXT;
  v_names TEXT[];
  v_target_phone TEXT;
  v_target_name TEXT;
  v_is_mine BOOLEAN;
BEGIN
  IF current_user <> 'authenticated' OR NOT public.is_promoter() OR public.can_write_events() THEN
    RETURN NEW;
  END IF;

  v_phone := public.my_phone_digits();
  SELECT ARRAY[lower(btrim(COALESCE(promoter_name, ''))), lower(btrim(COALESCE(name, '')))]
  INTO v_names
  FROM public.app_users
  WHERE auth_user_id = auth.uid() AND is_active = TRUE
  LIMIT 1;

  IF TG_OP = 'INSERT' THEN
    v_target_phone := COALESCE(NEW.phone, '');
    v_target_name := COALESCE(NEW.name, '');
  ELSE
    v_target_phone := COALESCE(OLD.phone, '');
    v_target_name := COALESCE(OLD.name, '');
  END IF;

  v_is_mine :=
    (v_phone IS NOT NULL AND length(v_phone) >= 8
       AND regexp_replace(v_target_phone, '[^0-9]', '', 'g') = v_phone)
    OR (btrim(v_target_name) <> '' AND lower(btrim(v_target_name)) = ANY (v_names));

  IF TG_OP = 'INSERT' THEN
    -- App upsert re-sends the whole promoter list: skip other promoters' rows quietly
    IF NOT v_is_mine THEN
      RETURN NULL;
    END IF;
    RETURN NEW;
  END IF;

  -- Direct UPDATE on another promoter's row must also be rejected
  IF NOT v_is_mine THEN
    RAISE EXCEPTION 'PROMOTER_CAN_ONLY_EDIT_OWN_ROW' USING ERRCODE = '42501';
  END IF;

  NEW.event_id := OLD.event_id;
  NEW.name := OLD.name;
  NEW.phone := OLD.phone;
  NEW.sales_achieved := GREATEST(0, COALESCE(NEW.sales_achieved, OLD.sales_achieved));
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_promoter_row_write ON public.event_promoters;
CREATE TRIGGER trg_guard_promoter_row_write
  BEFORE INSERT OR UPDATE ON public.event_promoters
  FOR EACH ROW EXECUTE FUNCTION public.guard_promoter_row_write();

CREATE OR REPLACE FUNCTION public.guard_attendance_write()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_me public.app_users%ROWTYPE;
  v_company TEXT;
BEGIN
  IF current_user <> 'authenticated' OR public.is_hq_staff() OR public.can_write_events() THEN
    RETURN NEW;
  END IF;

  SELECT * INTO v_me
  FROM public.app_users
  WHERE auth_user_id = auth.uid() AND is_active = TRUE
  LIMIT 1;

  IF v_me.id IS NULL THEN
    RAISE EXCEPTION 'NOT_ACTIVE_STAFF' USING ERRCODE = '42501';
  END IF;

  IF TG_OP = 'UPDATE' AND OLD.user_id IS DISTINCT FROM v_me.id AND OLD.auth_user_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'NOT_YOUR_ATTENDANCE' USING ERRCODE = '42501';
  END IF;

  -- Stamp caller identity regardless of payload sent from browser
  NEW.user_id := v_me.id;
  NEW.auth_user_id := auth.uid();
  NEW.promoter_name := COALESCE(NULLIF(btrim(COALESCE(v_me.promoter_name, '')), ''), v_me.name);
  NEW.promoter_phone := COALESCE(v_me.phone, '');
  v_company := NULLIF(btrim(COALESCE(v_me.company_name, '')), '');
  IF v_company IS NOT NULL THEN
    NEW.company_name := v_company;
  END IF;
  NEW.sales_achieved := GREATEST(0, COALESCE(NEW.sales_achieved, 0));

  IF NEW.event_id IS NOT NULL AND NOT public.can_see_event_by_id(NEW.event_id) THEN
    NEW.event_id := NULL;
    NEW.event_title := NULL;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    NEW.id := OLD.id;
    NEW.created_at := OLD.created_at;
    NEW.attendance_date := OLD.attendance_date;
    NEW.check_in_time := OLD.check_in_time;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_attendance_write ON public.promoter_attendance;
CREATE TRIGGER trg_guard_attendance_write
  BEFORE INSERT OR UPDATE ON public.promoter_attendance
  FOR EACH ROW EXECUTE FUNCTION public.guard_attendance_write();

-- ============================================================================
-- 4. Storage Bucket Policies (tay-media)
-- ============================================================================

INSERT INTO storage.buckets (id, name, public)
VALUES ('tay-media', 'tay-media', TRUE)
ON CONFLICT (id) DO UPDATE SET public = TRUE;

DROP POLICY IF EXISTS tay_media_public_read ON storage.objects;
DROP POLICY IF EXISTS tay_media_staff_insert ON storage.objects;
DROP POLICY IF EXISTS tay_media_staff_update ON storage.objects;
DROP POLICY IF EXISTS tay_media_staff_delete ON storage.objects;
DROP POLICY IF EXISTS tay_media_anon_artworks_insert ON storage.objects;

CREATE POLICY tay_media_public_read ON storage.objects
  FOR SELECT TO anon, authenticated
  USING (bucket_id = 'tay-media');

CREATE POLICY tay_media_staff_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'tay-media' AND public.is_active_staff());

CREATE POLICY tay_media_staff_update ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'tay-media' AND public.is_active_staff())
  WITH CHECK (bucket_id = 'tay-media' AND public.is_active_staff());

CREATE POLICY tay_media_staff_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'tay-media' AND public.is_hq_staff());

-- Allow external company portal visitors (?portal=) to upload artwork images only under artworks/
CREATE POLICY tay_media_anon_artworks_insert ON storage.objects
  FOR INSERT TO anon
  WITH CHECK (
    bucket_id = 'tay-media'
    AND (storage.foldername(name))[1] = 'artworks'
  );

-- ============================================================================
-- 5. Authentication, Bootstrap & Multi-Device User Management RPCs
-- ============================================================================

CREATE OR REPLACE FUNCTION public.check_initial_admin_exists()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.app_users WHERE role = 'system_admin'
  );
$$;

CREATE OR REPLACE FUNCTION public.bootstrap_first_admin(
  p_name TEXT,
  p_employee_code TEXT,
  p_phone TEXT,
  p_password TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, auth
AS $$
DECLARE
  v_name TEXT := btrim(COALESCE(p_name, ''));
  v_code TEXT := btrim(COALESCE(p_employee_code, ''));
  v_phone TEXT := btrim(COALESCE(p_phone, ''));
  v_pass TEXT := btrim(COALESCE(p_password, ''));
  v_email TEXT;
  v_auth_id UUID;
  v_user_id UUID;
  v_permissions JSONB := jsonb_build_object(
    'canManageUsers', TRUE,
    'canViewOverview', TRUE,
    'canViewAllBranches', TRUE,
    'canManageBranches', TRUE,
    'canViewRentals', TRUE,
    'canCreateEditBookings', TRUE,
    'canPreliminaryApprove', TRUE,
    'canFinalApprove', TRUE,
    'canViewEvents', TRUE,
    'canManageEvents', TRUE,
    'canViewInspections', TRUE,
    'canManageInspections', TRUE,
    'canCheckInPromoter', TRUE
  );
BEGIN
  IF v_name = '' OR v_code = '' OR v_phone = '' THEN
    RAISE EXCEPTION 'INVALID_INPUT';
  END IF;
  IF length(v_pass) < 8 THEN
    RAISE EXCEPTION 'WEAK_PASSWORD';
  END IF;

  -- Atomic lock prevents concurrent first-admin creation race conditions
  PERFORM pg_advisory_xact_lock(918273645);

  IF EXISTS (SELECT 1 FROM public.app_users WHERE role = 'system_admin') THEN
    RAISE EXCEPTION 'ADMIN_ALREADY_EXISTS';
  END IF;

  v_email := public.build_internal_auth_email(v_code);
  v_auth_id := gen_random_uuid();
  v_user_id := gen_random_uuid();

  INSERT INTO auth.users (
    instance_id,
    id,
    aud,
    role,
    email,
    encrypted_password,
    email_confirmed_at,
    confirmation_token,
    recovery_token,
    email_change_token_new,
    email_change,
    raw_app_meta_data,
    raw_user_meta_data,
    created_at,
    updated_at
  ) VALUES (
    '00000000-0000-0000-0000-000000000000',
    v_auth_id,
    'authenticated',
    'authenticated',
    v_email,
    crypt(v_pass, gen_salt('bf')),
    NOW(),
    '',
    '',
    '',
    '',
    jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email'), 'app_role', 'system_admin'),
    jsonb_build_object('name', v_name, 'employee_code', v_code, 'phone', v_phone),
    NOW(),
    NOW()
  );

  INSERT INTO auth.identities (
    id,
    user_id,
    provider_id,
    identity_data,
    provider,
    last_sign_in_at,
    created_at,
    updated_at
  ) VALUES (
    gen_random_uuid(),
    v_auth_id,
    v_auth_id::text,
    jsonb_build_object('sub', v_auth_id::text, 'email', v_email, 'email_verified', TRUE, 'phone_verified', FALSE),
    'email',
    NOW(),
    NOW(),
    NOW()
  );

  INSERT INTO public.app_users (
    id,
    auth_user_id,
    employee_code,
    phone,
    name,
    role,
    job_title,
    is_active,
    permissions,
    auth_email,
    created_at
  ) VALUES (
    v_user_id,
    v_auth_id,
    v_code,
    v_phone,
    v_name,
    'system_admin',
    'مدير النظام وتقنية المعلومات',
    TRUE,
    v_permissions,
    v_email,
    NOW()
  );

  RETURN jsonb_build_object(
    'user_id', v_user_id,
    'auth_email', v_email
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.resolve_login_email(p_identifier TEXT)
RETURNS TEXT
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean TEXT := lower(btrim(COALESCE(p_identifier, '')));
  v_digits TEXT := regexp_replace(btrim(COALESCE(p_identifier, '')), '\s+', '', 'g');
  v_email TEXT;
BEGIN
  IF v_clean = '' THEN
    RETURN NULL;
  END IF;

  SELECT u.auth_email
  INTO v_email
  FROM public.app_users u
  WHERE lower(btrim(u.employee_code)) = v_clean
     OR (v_digits <> '' AND regexp_replace(u.phone, '\s+', '', 'g') = v_digits)
     OR lower(btrim(COALESCE(u.branch_code, ''))) = v_clean
     OR lower(btrim(u.auth_email)) = v_clean
  LIMIT 1;

  RETURN v_email;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_my_app_user_profile()
RETURNS SETOF public.app_users
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RETURN;
  END IF;

  UPDATE public.app_users
  SET last_login_at = to_char(NOW() AT TIME ZONE 'Africa/Cairo', 'YYYY-MM-DD HH24:MI')
  WHERE auth_user_id = v_uid
    AND is_active = TRUE;

  RETURN QUERY
  SELECT *
  FROM public.app_users
  WHERE auth_user_id = v_uid
  LIMIT 1;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_upsert_app_user(
  p_user_id UUID DEFAULT NULL,
  p_employee_code TEXT DEFAULT '',
  p_phone TEXT DEFAULT '',
  p_password TEXT DEFAULT NULL,
  p_name TEXT DEFAULT '',
  p_role TEXT DEFAULT 'admin_staff',
  p_job_title TEXT DEFAULT '',
  p_is_active BOOLEAN DEFAULT TRUE,
  p_branch_id UUID DEFAULT NULL,
  p_branch_name TEXT DEFAULT NULL,
  p_branch_code TEXT DEFAULT NULL,
  p_company_name TEXT DEFAULT NULL,
  p_promoter_name TEXT DEFAULT NULL,
  p_permissions JSONB DEFAULT '{}'::jsonb,
  p_notes TEXT DEFAULT NULL
)
RETURNS public.app_users
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, auth
AS $$
DECLARE
  v_code TEXT := btrim(COALESCE(p_employee_code, ''));
  v_name TEXT := btrim(COALESCE(p_name, ''));
  v_phone TEXT := btrim(COALESCE(p_phone, ''));
  v_pass TEXT := btrim(COALESCE(p_password, ''));
  v_email TEXT;
  v_auth_id UUID;
  v_existing public.app_users%ROWTYPE;
  v_result public.app_users%ROWTYPE;
  v_resolved_branch_id UUID := p_branch_id;
BEGIN
  IF NOT public.can_manage_users() THEN
    RAISE EXCEPTION 'FORBIDDEN';
  END IF;

  IF v_code = '' OR v_name = '' THEN
    RAISE EXCEPTION 'INVALID_USER_DATA';
  END IF;

  IF p_role NOT IN ('system_admin', 'senior_management', 'marketing_manager', 'admin_staff', 'branch_user', 'company_promoter') THEN
    RAISE EXCEPTION 'INVALID_ROLE';
  END IF;

  IF v_resolved_branch_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.branches WHERE id = v_resolved_branch_id) THEN
    v_resolved_branch_id := NULL;
  END IF;

  IF p_user_id IS NOT NULL THEN
    SELECT * INTO v_existing FROM public.app_users WHERE id = p_user_id;
  END IF;

  IF v_existing.id IS NOT NULL THEN
    -- Block deactivating or demoting self accidentally
    IF v_existing.auth_user_id = auth.uid() AND (NOT p_is_active OR NOT COALESCE((p_permissions->>'canManageUsers')::boolean, TRUE)) THEN
      RAISE EXCEPTION 'CANNOT_LOCK_SELF';
    END IF;

    IF v_pass <> '' THEN
      IF length(v_pass) < 6 THEN
        RAISE EXCEPTION 'WEAK_PASSWORD';
      END IF;
      UPDATE auth.users
      SET encrypted_password = crypt(v_pass, gen_salt('bf')),
          updated_at = NOW()
      WHERE id = v_existing.auth_user_id;
    END IF;

    UPDATE auth.users
    SET banned_until = CASE WHEN p_is_active THEN NULL ELSE '9999-12-31 23:59:59+00'::timestamptz END,
        raw_user_meta_data = jsonb_build_object('name', v_name, 'employee_code', v_code, 'phone', v_phone),
        updated_at = NOW()
    WHERE id = v_existing.auth_user_id;

    UPDATE public.app_users
    SET employee_code = v_code,
        phone = v_phone,
        name = v_name,
        role = p_role,
        job_title = btrim(COALESCE(p_job_title, '')),
        is_active = COALESCE(p_is_active, TRUE),
        branch_id = v_resolved_branch_id,
        branch_name = NULLIF(btrim(COALESCE(p_branch_name, '')), ''),
        branch_code = NULLIF(btrim(COALESCE(p_branch_code, '')), ''),
        company_name = NULLIF(btrim(COALESCE(p_company_name, '')), ''),
        promoter_name = NULLIF(btrim(COALESCE(p_promoter_name, '')), ''),
        permissions = COALESCE(p_permissions, '{}'::jsonb),
        notes = NULLIF(btrim(COALESCE(p_notes, '')), '')
    WHERE id = v_existing.id
    RETURNING * INTO v_result;

    RETURN v_result;
  ELSE
    IF length(v_pass) < 6 THEN
      RAISE EXCEPTION 'WEAK_PASSWORD';
    END IF;

    v_email := public.build_internal_auth_email(v_code);
    v_auth_id := gen_random_uuid();

    INSERT INTO auth.users (
      instance_id,
      id,
      aud,
      role,
      email,
      encrypted_password,
      email_confirmed_at,
      confirmation_token,
      recovery_token,
      email_change_token_new,
      email_change,
      banned_until,
      raw_app_meta_data,
      raw_user_meta_data,
      created_at,
      updated_at
    ) VALUES (
      '00000000-0000-0000-0000-000000000000',
      v_auth_id,
      'authenticated',
      'authenticated',
      v_email,
      crypt(v_pass, gen_salt('bf')),
      NOW(),
      '',
      '',
      '',
      '',
      CASE WHEN COALESCE(p_is_active, TRUE) THEN NULL ELSE '9999-12-31 23:59:59+00'::timestamptz END,
      jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email'), 'app_role', p_role),
      jsonb_build_object('name', v_name, 'employee_code', v_code, 'phone', v_phone),
      NOW(),
      NOW()
    );

    INSERT INTO auth.identities (
      id,
      user_id,
      provider_id,
      identity_data,
      provider,
      last_sign_in_at,
      created_at,
      updated_at
    ) VALUES (
      gen_random_uuid(),
      v_auth_id,
      v_auth_id::text,
      jsonb_build_object('sub', v_auth_id::text, 'email', v_email, 'email_verified', TRUE, 'phone_verified', FALSE),
      'email',
      NOW(),
      NOW(),
      NOW()
    );

    INSERT INTO public.app_users (
      id,
      auth_user_id,
      employee_code,
      phone,
      name,
      role,
      job_title,
      is_active,
      branch_id,
      branch_name,
      branch_code,
      company_name,
      promoter_name,
      permissions,
      auth_email,
      notes
    ) VALUES (
      COALESCE(p_user_id, gen_random_uuid()),
      v_auth_id,
      v_code,
      v_phone,
      v_name,
      p_role,
      btrim(COALESCE(p_job_title, '')),
      COALESCE(p_is_active, TRUE),
      v_resolved_branch_id,
      NULLIF(btrim(COALESCE(p_branch_name, '')), ''),
      NULLIF(btrim(COALESCE(p_branch_code, '')), ''),
      NULLIF(btrim(COALESCE(p_company_name, '')), ''),
      NULLIF(btrim(COALESCE(p_promoter_name, '')), ''),
      COALESCE(p_permissions, '{}'::jsonb),
      v_email,
      NULLIF(btrim(COALESCE(p_notes, '')), '')
    )
    RETURNING * INTO v_result;

    RETURN v_result;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_toggle_app_user_active(p_user_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_user public.app_users%ROWTYPE;
  v_next BOOLEAN;
BEGIN
  IF NOT public.can_manage_users() THEN
    RAISE EXCEPTION 'FORBIDDEN';
  END IF;

  SELECT * INTO v_user FROM public.app_users WHERE id = p_user_id;
  IF v_user.id IS NULL THEN
    RAISE EXCEPTION 'USER_NOT_FOUND';
  END IF;
  IF v_user.auth_user_id = auth.uid() THEN
    RAISE EXCEPTION 'CANNOT_LOCK_SELF';
  END IF;

  v_next := NOT v_user.is_active;

  UPDATE public.app_users SET is_active = v_next WHERE id = p_user_id;
  UPDATE auth.users
  SET banned_until = CASE WHEN v_next THEN NULL ELSE '9999-12-31 23:59:59+00'::timestamptz END,
      updated_at = NOW()
  WHERE id = v_user.auth_user_id;

  RETURN v_next;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_delete_app_user(p_user_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_user public.app_users%ROWTYPE;
BEGIN
  IF NOT public.can_manage_users() THEN
    RAISE EXCEPTION 'FORBIDDEN';
  END IF;

  SELECT * INTO v_user FROM public.app_users WHERE id = p_user_id;
  IF v_user.id IS NULL THEN
    RETURN TRUE;
  END IF;
  IF v_user.auth_user_id = auth.uid() THEN
    RAISE EXCEPTION 'CANNOT_DELETE_SELF';
  END IF;

  DELETE FROM public.app_users WHERE id = p_user_id;
  IF v_user.auth_user_id IS NOT NULL THEN
    DELETE FROM auth.users WHERE id = v_user.auth_user_id;
  END IF;

  RETURN TRUE;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_generate_branch_accounts(p_initial_password TEXT)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, auth
AS $$
DECLARE
  v_pass TEXT := btrim(COALESCE(p_initial_password, ''));
  v_branch RECORD;
  v_created INT := 0;
  v_auth_id UUID;
  v_email TEXT;
  v_encrypted TEXT;
  v_branch_perms JSONB := jsonb_build_object(
    'canManageUsers', FALSE,
    'canViewOverview', FALSE,
    'canViewAllBranches', FALSE,
    'canManageBranches', FALSE,
    'canViewRentals', TRUE,
    'canCreateEditBookings', FALSE,
    'canPreliminaryApprove', FALSE,
    'canFinalApprove', FALSE,
    'canViewEvents', TRUE,
    'canManageEvents', FALSE,
    'canViewInspections', TRUE,
    'canManageInspections', FALSE,
    'canCheckInPromoter', FALSE
  );
BEGIN
  IF NOT public.can_manage_users() THEN
    RAISE EXCEPTION 'FORBIDDEN';
  END IF;
  IF length(v_pass) < 8 THEN
    RAISE EXCEPTION 'WEAK_PASSWORD';
  END IF;

  v_encrypted := crypt(v_pass, gen_salt('bf'));

  FOR v_branch IN
    SELECT id, code, name, phone
    FROM public.branches
    ORDER BY code ASC
  LOOP
    IF EXISTS (
      SELECT 1 FROM public.app_users
      WHERE lower(trim(employee_code)) = lower(trim(v_branch.code))
    ) THEN
      CONTINUE;
    END IF;

    v_email := public.build_internal_auth_email(v_branch.code);
    v_auth_id := gen_random_uuid();

    INSERT INTO auth.users (
      instance_id,
      id,
      aud,
      role,
      email,
      encrypted_password,
      email_confirmed_at,
      confirmation_token,
      recovery_token,
      email_change_token_new,
      email_change,
      raw_app_meta_data,
      raw_user_meta_data,
      created_at,
      updated_at
    ) VALUES (
      '00000000-0000-0000-0000-000000000000',
      v_auth_id,
      'authenticated',
      'authenticated',
      v_email,
      v_encrypted,
      NOW(),
      '',
      '',
      '',
      '',
      jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email'), 'app_role', 'branch_user'),
      jsonb_build_object('name', 'مدير ' || v_branch.name, 'employee_code', v_branch.code),
      NOW(),
      NOW()
    );

    INSERT INTO auth.identities (
      id,
      user_id,
      provider_id,
      identity_data,
      provider,
      last_sign_in_at,
      created_at,
      updated_at
    ) VALUES (
      gen_random_uuid(),
      v_auth_id,
      v_auth_id::text,
      jsonb_build_object('sub', v_auth_id::text, 'email', v_email, 'email_verified', TRUE, 'phone_verified', FALSE),
      'email',
      NOW(),
      NOW(),
      NOW()
    );

    INSERT INTO public.app_users (
      id,
      auth_user_id,
      employee_code,
      phone,
      name,
      role,
      job_title,
      is_active,
      branch_id,
      branch_name,
      branch_code,
      permissions,
      auth_email,
      notes
    ) VALUES (
      gen_random_uuid(),
      v_auth_id,
      v_branch.code,
      COALESCE(NULLIF(btrim(v_branch.phone), ''), ''),
      'مدير ' || v_branch.name,
      'branch_user',
      'حساب فرع (' || v_branch.code || ')',
      TRUE,
      v_branch.id,
      v_branch.name,
      v_branch.code,
      v_branch_perms,
      v_email,
      'حساب فرع لمعرفة إيفينتات الفرع ومراجعة أدوات وقرارات التفتيش الصيدلي وصور وأماكن الإيجارات فقط'
    );

    v_created := v_created + 1;
  END LOOP;

  RETURN v_created;
END;
$$;

-- ============================================================================
-- 6. Public External Booking & Portal RPCs (All 5 Functions for anon & staff)
-- ============================================================================

-- 6.1 Fetch only busy branch/date availability ranges without exposing partner PII or contracts
CREATE OR REPLACE FUNCTION public.get_public_availability()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_event_ranges JSONB;
  v_space_ranges JSONB;
BEGIN
  SELECT COALESCE(jsonb_agg(item), '[]'::jsonb)
  INTO v_event_ranges
  FROM (
    SELECT jsonb_build_object(
      'branch_id', COALESCE(NULLIF(public.safe_parse_jsonb(e.notes)->>'sellingBranchId', ''), e.branch_id::text),
      'branch_name', COALESCE(public.safe_parse_jsonb(e.notes)->>'branchName', b.name, ''),
      'start_date', e.start_date::text,
      'end_date', e.end_date::text,
      'approval_status', COALESCE(public.safe_parse_jsonb(e.notes)->>'approvalStatus', 'approved')
    ) AS item
    FROM public.marketing_events e
    LEFT JOIN public.branches b ON b.id = e.branch_id
    WHERE e.scope = 'internal_branch'
      AND COALESCE(public.safe_parse_jsonb(e.notes)->>'approvalStatus', 'approved') IN ('approved', 'preliminary_approved')
  ) sub;

  SELECT COALESCE(jsonb_agg(item), '[]'::jsonb)
  INTO v_space_ranges
  FROM (
    SELECT jsonb_build_object(
      'branch_id', s.branch_id::text,
      'space_id', COALESCE(s.space_id::text, ''),
      'space_type', s.space_type,
      'start_date', s.start_date::text,
      'end_date', s.end_date::text,
      'status', s.status
    ) AS item
    FROM public.space_bookings s
    WHERE s.status IN ('active', 'confirmed')
  ) sub;

  RETURN jsonb_build_object(
    'event_ranges', v_event_ranges,
    'space_ranges', v_space_ranges
  );
END;
$$;

-- 6.2 Track external booking request by reference number or requester phone
CREATE OR REPLACE FUNCTION public.track_event_request_by_number(p_request_number TEXT)
RETURNS TABLE (
  id UUID,
  title VARCHAR,
  scope VARCHAR,
  branch_id UUID,
  company_id UUID,
  start_date DATE,
  end_date DATE,
  promoter_count INT,
  target_sales_revenue DECIMAL,
  actual_sales_revenue DECIMAL,
  status VARCHAR,
  notes TEXT,
  created_at TIMESTAMPTZ
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_q TEXT := lower(btrim(COALESCE(p_request_number, '')));
  v_digits TEXT := regexp_replace(btrim(COALESCE(p_request_number, '')), '[^0-9]', '', 'g');
BEGIN
  IF length(v_q) < 3 THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    e.id,
    e.title,
    e.scope,
    e.branch_id,
    e.company_id,
    e.start_date,
    e.end_date,
    e.promoter_count,
    e.target_sales_revenue,
    e.actual_sales_revenue,
    e.status,
    e.notes,
    e.created_at
  FROM public.marketing_events e
  WHERE lower(btrim(COALESCE(e.request_number, public.safe_parse_jsonb(e.notes)->>'requestNumber', ''))) = v_q
     OR (
       length(v_digits) >= 8
       AND regexp_replace(COALESCE(public.safe_parse_jsonb(e.notes)->>'requesterPhone', ''), '[^0-9]', '', 'g') = v_digits
     )
  ORDER BY e.created_at DESC
  LIMIT 30;
END;
$$;

-- 6.3 Submit external event booking (?booking=) without granting anon direct INSERT privileges
CREATE OR REPLACE FUNCTION public.submit_external_event_booking(p_payload JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_req_number TEXT;
  v_scope TEXT := btrim(COALESCE(p_payload->>'scope', 'internal_branch'));
  v_company_name TEXT := left(btrim(COALESCE(p_payload->>'companyName', '')), 128);
  v_contact_person TEXT := left(btrim(COALESCE(p_payload->>'contactPerson', 'منسق الفعاليات')), 128);
  v_contact_phone TEXT := left(btrim(COALESCE(p_payload->>'contactPhone', '')), 32);
  v_contact_email TEXT := left(btrim(COALESCE(p_payload->>'contactEmail', '')), 128);
  v_title TEXT := left(btrim(COALESCE(p_payload->>'title', 'فعالية ترويجية')), 256);
  v_company_id UUID;
  v_item JSONB;
  v_branch_id UUID;
  v_branch_name TEXT;
  v_branch_gov TEXT;
  v_raw_branch_id TEXT;
  v_start DATE;
  v_end DATE;
  v_notes JSONB;
  v_created INT := 0;
  v_alex_count INT := 0;
  v_duration_days INT := 1;
  v_gov_norm TEXT;
  v_start_month TEXT;
  v_end_month TEXT;
  v_fallback_branch_id UUID;
  v_submitted_date TEXT := COALESCE(NULLIF(p_payload->>'bookingSubmittedDate', ''), to_char(NOW() AT TIME ZONE 'Africa/Cairo', 'YYYY-MM-DD'));
BEGIN
  IF v_company_name = '' OR v_contact_phone = '' OR v_title = '' THEN
    RAISE EXCEPTION 'MISSING_REQUIRED_FIELDS';
  END IF;
  IF v_scope NOT IN ('internal_branch', 'outdoor_campaign') THEN
    RAISE EXCEPTION 'INVALID_SCOPE';
  END IF;
  IF jsonb_typeof(p_payload->'branches') <> 'array' OR jsonb_array_length(p_payload->'branches') = 0 THEN
    RAISE EXCEPTION 'MISSING_BRANCHES';
  END IF;

  -- توليد رقم الطلب المرجعي من Sequence في PostgreSQL لضمان التفرد التام
  v_req_number := (CASE WHEN v_scope = 'internal_branch' THEN 'TAY-IN-' ELSE 'TAY-OUT-' END)
    || to_char(NOW() AT TIME ZONE 'Africa/Cairo', 'YYMMDD')
    || '-' || lpad(nextval('public.seq_event_request_no')::text, 5, '0');

  -- Resolve or create partner company without overwriting existing records
  SELECT id INTO v_company_id
  FROM public.partner_companies
  WHERE lower(btrim(name)) = lower(v_company_name)
  LIMIT 1;

  IF v_company_id IS NULL THEN
    v_company_id := gen_random_uuid();
    INSERT INTO public.partner_companies (
      id, name, brand_category, contact_person, phone, email, portal_access_code
    ) VALUES (
      v_company_id,
      v_company_name,
      'مستحضرات تجميل وعناية',
      v_contact_person,
      NULLIF(v_contact_phone, ''),
      NULLIF(v_contact_email, ''),
      'PORTAL-' || upper(substr(v_company_id::text, 1, 8))
    );
  END IF;

  SELECT id INTO v_fallback_branch_id FROM public.branches ORDER BY code ASC LIMIT 1;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_payload->'branches')
  LOOP
    v_raw_branch_id := btrim(COALESCE(v_item->>'branchId', ''));
    v_branch_name := COALESCE(NULLIF(btrim(v_item->>'branchName'), ''), 'فرع طاي جروب');
    v_branch_gov := '';
    v_start := COALESCE(NULLIF(v_item->>'startDate', '')::date, CURRENT_DATE);
    v_end := GREATEST(v_start, COALESCE(NULLIF(v_item->>'endDate', '')::date, v_start));

    v_branch_id := NULL;
    IF v_raw_branch_id IN ('EVENT', 'MAIN') THEN
      v_branch_id := v_fallback_branch_id;
    ELSE
      SELECT id, name, governorate INTO v_branch_id, v_branch_name, v_branch_gov
      FROM public.branches
      WHERE id::text = v_raw_branch_id OR upper(code) = upper(v_raw_branch_id)
      LIMIT 1;
    END IF;

    IF v_branch_id IS NULL THEN
      RAISE EXCEPTION 'INVALID_BRANCH';
    END IF;

    IF v_scope = 'internal_branch' AND v_raw_branch_id NOT IN ('EVENT', 'MAIN') THEN
      -- 1. أقصى عدد فروع داخل محافظة الإسكندرية هو 6 فروع، أما باقي المحافظات فالعدد مفتوح
      v_gov_norm := replace(replace(replace(COALESCE(v_branch_gov, ''), 'أ', 'ا'), 'إ', 'ا'), 'آ', 'ا');
      IF v_gov_norm ILIKE '%اسكندرية%' THEN
        v_alex_count := v_alex_count + 1;
        IF v_alex_count > 6 THEN
          RAISE EXCEPTION 'ALEXANDRIA_BRANCH_LIMIT_EXCEEDED';
        END IF;
      END IF;

      -- 2. أقصى مدة حجز للفرع الواحد هي 5 أيام فقط
      v_duration_days := (v_end - v_start) + 1;
      IF v_duration_days > 5 THEN
        RAISE EXCEPTION 'BRANCH_DURATION_EXCEEDED|%|%', v_branch_name, v_duration_days;
      END IF;

      -- 3. لا يجوز حجز نفس الفرع لنفس الشركة في الشهر مرتين
      v_start_month := to_char(v_start, 'YYYY-MM');
      v_end_month := to_char(v_end, 'YYYY-MM');
      IF EXISTS (
        SELECT 1
        FROM public.marketing_events e
        WHERE e.scope = 'internal_branch'
          AND e.branch_id = v_branch_id
          AND COALESCE(public.safe_parse_jsonb(e.notes)->>'approvalStatus', 'approved') NOT IN ('rejected', 'cancelled')
          AND (
            e.company_id = v_company_id
            OR lower(btrim(COALESCE(public.safe_parse_jsonb(e.notes)->>'companyName', ''))) = lower(v_company_name)
          )
          AND (
            to_char(e.start_date, 'YYYY-MM') IN (v_start_month, v_end_month)
            OR to_char(COALESCE(e.end_date, e.start_date), 'YYYY-MM') IN (v_start_month, v_end_month)
          )
      ) THEN
        RAISE EXCEPTION 'DUPLICATE_BRANCH_MONTH_BOOKING|%|%', v_branch_name, v_start_month;
      END IF;
    END IF;

    v_notes := jsonb_strip_nulls(jsonb_build_object(
      'userNotes', COALESCE(p_payload->>'notes', ''),
      'eventType', CASE WHEN v_scope = 'outdoor_campaign' THEN 'outdoor_convoy' ELSE 'indoor_campaign' END,
      'bookingSubmittedDate', v_submitted_date,
      'targetMonth', EXTRACT(MONTH FROM v_start)::int,
      'promotionalOfferTitle', NULLIF(p_payload->>'promotionalOfferTitle', ''),
      'discountPercentage', p_payload->'discountPercentage',
      'campaignType', NULLIF(p_payload->>'campaignType', ''),
      'companyName', v_company_name,
      'branchName', CASE WHEN v_raw_branch_id = 'EVENT' THEN 'Event' ELSE v_branch_name END,
      'sellingBranchType', CASE WHEN v_raw_branch_id = 'EVENT' THEN 'event' WHEN v_raw_branch_id = 'MAIN' THEN 'main' ELSE 'branch' END,
      'sellingBranchId', CASE WHEN v_raw_branch_id IN ('EVENT', 'MAIN') THEN v_raw_branch_id ELSE v_branch_id::text END,
      'sellingBranchName', CASE WHEN v_raw_branch_id = 'EVENT' THEN 'Event' WHEN v_raw_branch_id = 'MAIN' THEN 'الرئيسي' ELSE v_branch_name END,
      'availableItemsSummary', NULLIF(p_payload->>'availableItemsSummary', ''),
      'availableItems', p_payload->'availableItems',
      'grossProfitPercentage', p_payload->'grossProfitPercentage',
      'approvalStatus', 'pending_approval',
      'requestNumber', v_req_number,
      'requesterName', v_contact_person,
      'requesterPhone', v_contact_phone,
      'requesterEmail', NULLIF(v_contact_email, ''),
      'auditLog', jsonb_build_array(jsonb_build_object(
        'id', 'aud-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10),
        'action', 'created',
        'actorName', v_contact_person,
        'actorRole', 'طلب حجز خارجي',
        'toStatus', 'pending_approval',
        'note', 'تم إرسال طلب حجز جديد عبر بوابة الحجز الخارجية برقم ' || v_req_number,
        'timestamp', to_char(NOW() AT TIME ZONE 'Africa/Cairo', 'YYYY-MM-DD HH24:MI')
      ))
    ));

    INSERT INTO public.marketing_events (
      id,
      title,
      scope,
      branch_id,
      company_id,
      start_date,
      end_date,
      promoter_count,
      target_sales_revenue,
      actual_sales_revenue,
      status,
      request_number,
      notes
    ) VALUES (
      gen_random_uuid(),
      v_title,
      v_scope,
      v_branch_id,
      v_company_id,
      v_start,
      v_end,
      GREATEST(1, COALESCE((p_payload->>'promoterCount')::int, 1)),
      GREATEST(0, COALESCE((p_payload->>'targetSalesRevenue')::numeric, 0)),
      0,
      'scheduled',
      v_req_number,
      v_notes::text
    );

    v_created := v_created + 1;
  END LOOP;

  RETURN jsonb_build_object(
    'request_number', v_req_number,
    'created_count', v_created
  );
END;
$$;

-- 6.4 Submit external space/portal booking (?portal=) without direct anon table INSERT
CREATE OR REPLACE FUNCTION public.submit_external_portal_booking(p_payload JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_req_number TEXT;
  v_company_name TEXT := left(btrim(COALESCE(p_payload->>'companyName', '')), 128);
  v_brand_cat TEXT := left(btrim(COALESCE(p_payload->>'brandCategory', 'مستحضرات تجميل وعناية')), 64);
  v_contact_person TEXT := left(btrim(COALESCE(p_payload->>'contactPerson', 'مسؤول التعاقدات')), 128);
  v_phone TEXT := left(btrim(COALESCE(p_payload->>'phone', '')), 32);
  v_emails TEXT;
  v_start DATE := COALESCE(NULLIF(p_payload->>'startDate', '')::date, (NOW() AT TIME ZONE 'Africa/Cairo')::date);
  v_end DATE := GREATEST(v_start, COALESCE(NULLIF(p_payload->>'endDate', '')::date, v_start));
  v_artwork TEXT := NULLIF(btrim(COALESCE(p_payload->>'artworkUrl', '')), '');
  v_notes TEXT := btrim(COALESCE(p_payload->>'notes', ''));
  v_company_id UUID;
  v_item JSONB;
  v_branch_id UUID;
  v_branch_name TEXT;
  v_raw_branch TEXT;
  v_space_uuid UUID;
  v_raw_space TEXT;
  v_contract_num TEXT;
  v_idx INT := 0;
  v_event_notes JSONB;
BEGIN
  IF v_company_name = '' OR v_phone = '' THEN
    RAISE EXCEPTION 'MISSING_REQUIRED_FIELDS';
  END IF;
  IF jsonb_typeof(p_payload->'items') <> 'array' OR jsonb_array_length(p_payload->'items') = 0 THEN
    RAISE EXCEPTION 'MISSING_ITEMS';
  END IF;

  -- عدم حفظ أي صور Base64 في قاعدة البيانات إطلاقاً
  IF v_artwork LIKE 'data:image%' THEN
    v_artwork := NULL;
  END IF;

  -- توليد رقم طلب البوابة من Sequence في PostgreSQL
  v_req_number := 'REQ-' || to_char(NOW() AT TIME ZONE 'Africa/Cairo', 'YYMMDD') || '-' || lpad(nextval('public.seq_portal_request_no')::text, 5, '0');

  SELECT string_agg(val, ', ')
  INTO v_emails
  FROM jsonb_array_elements_text(COALESCE(p_payload->'approvedEmails', '[]'::jsonb)) AS val;

  SELECT id INTO v_company_id
  FROM public.partner_companies
  WHERE lower(btrim(name)) = lower(v_company_name)
  LIMIT 1;

  IF v_company_id IS NULL THEN
    v_company_id := gen_random_uuid();
    INSERT INTO public.partner_companies (
      id, name, brand_category, contact_person, phone, email, portal_access_code
    ) VALUES (
      v_company_id,
      v_company_name,
      v_brand_cat,
      v_contact_person,
      NULLIF(v_phone, ''),
      NULLIF(left(COALESCE(v_emails, ''), 128), ''),
      'PORTAL-' || upper(substr(v_company_id::text, 1, 8))
    );
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_payload->'items')
  LOOP
    v_idx := v_idx + 1;
    v_raw_branch := btrim(COALESCE(v_item->>'branchId', ''));
    SELECT id, name INTO v_branch_id, v_branch_name
    FROM public.branches
    WHERE id::text = v_raw_branch OR upper(code) = upper(v_raw_branch)
    LIMIT 1;

    IF v_branch_id IS NULL THEN
      RAISE EXCEPTION 'INVALID_BRANCH';
    END IF;

    v_raw_space := btrim(COALESCE(v_item->>'spaceId', ''));
    v_space_uuid := NULL;
    IF v_raw_space ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' THEN
      SELECT id INTO v_space_uuid FROM public.ad_spaces_inventory WHERE id = v_raw_space::uuid LIMIT 1;
    END IF;

    v_contract_num := 'TAY-CNT-' || to_char(NOW() AT TIME ZONE 'Africa/Cairo', 'YYYY') || '-' || lpad(nextval('public.seq_contract_no')::text, 5, '0');

    INSERT INTO public.space_bookings (
      id,
      contract_number,
      company_id,
      branch_id,
      space_id,
      space_type,
      start_date,
      end_date,
      agreed_price,
      booking_source,
      status,
      artwork_url,
      notes
    ) VALUES (
      gen_random_uuid(),
      v_contract_num,
      v_company_id,
      v_branch_id,
      v_space_uuid,
      left(btrim(COALESCE(v_item->>'spaceType', 'واجهة زجاجية')), 128),
      v_start,
      v_end,
      GREATEST(0, COALESCE((v_item->>'agreedPrice')::numeric, 0)),
      'company_portal',
      'pending_approval',
      v_artwork,
      NULLIF(btrim(v_notes || CASE WHEN v_notes <> '' THEN ' | ' ELSE '' END || 'طلب رقم: ' || v_req_number), '')
    );

    IF COALESCE((v_item->>'includeIndoorEvent')::boolean, FALSE) OR COALESCE((v_item->>'includeOutdoorEvent')::boolean, FALSE) THEN
      v_event_notes := jsonb_strip_nulls(jsonb_build_object(
        'userNotes', v_notes,
        'eventType', CASE WHEN COALESCE((v_item->>'includeOutdoorEvent')::boolean, FALSE) THEN 'outdoor_convoy' ELSE 'indoor_campaign' END,
        'promotionalOfferTitle', NULLIF(p_payload->>'indoorOfferTitle', ''),
        'discountPercentage', p_payload->'indoorDiscountPct',
        'companyName', v_company_name,
        'branchName', v_branch_name,
        'approvalStatus', 'pending_approval',
        'requestNumber', v_req_number,
        'requesterName', v_contact_person,
        'requesterPhone', v_phone
      ));

      INSERT INTO public.marketing_events (
        id,
        title,
        scope,
        branch_id,
        company_id,
        start_date,
        end_date,
        promoter_count,
        target_sales_revenue,
        actual_sales_revenue,
        status,
        request_number,
        notes
      ) VALUES (
        gen_random_uuid(),
        left(CASE WHEN COALESCE((v_item->>'includeOutdoorEvent')::boolean, FALSE)
          THEN 'إيفينت خارجي (بوابة الشركات): ' || v_company_name
          ELSE 'إيفينت داخلي (بوابة الشركات): ' || v_company_name END, 256),
        CASE WHEN COALESCE((v_item->>'includeOutdoorEvent')::boolean, FALSE) THEN 'outdoor_campaign' ELSE 'internal_branch' END,
        v_branch_id,
        v_company_id,
        v_start,
        v_end,
        2,
        0,
        0,
        'scheduled',
        v_req_number,
        v_event_notes::text
      );
    END IF;
  END LOOP;

  RETURN jsonb_build_object(
    'request_number', v_req_number,
    'created_count', v_idx
  );
END;
$$;

-- 6.5 Resubmit rejected external event after choosing alternative branch/dates
CREATE OR REPLACE FUNCTION public.resubmit_rejected_external_event(
  p_event_id UUID,
  p_branch_id TEXT,
  p_branch_name TEXT,
  p_start_date DATE,
  p_end_date DATE,
  p_customer_note TEXT DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_event public.marketing_events%ROWTYPE;
  v_old_notes JSONB;
  v_new_branch_id UUID;
  v_new_branch_name TEXT := btrim(COALESCE(p_branch_name, ''));
  v_new_branch_gov TEXT := '';
  v_safe_end DATE := GREATEST(p_start_date, COALESCE(p_end_date, p_start_date));
  v_duration_days INT := (GREATEST(p_start_date, COALESCE(p_end_date, p_start_date)) - p_start_date) + 1;
  v_start_month TEXT := to_char(p_start_date, 'YYYY-MM');
  v_end_month TEXT := to_char(GREATEST(p_start_date, COALESCE(p_end_date, p_start_date)), 'YYYY-MM');
  v_company_name TEXT;
  v_existing_alex INT := 0;
  v_audit_arr JSONB;
  v_new_notes JSONB;
BEGIN
  SELECT * INTO v_event FROM public.marketing_events WHERE id = p_event_id;
  IF v_event.id IS NULL THEN
    RAISE EXCEPTION 'EVENT_NOT_FOUND';
  END IF;

  v_old_notes := public.safe_parse_jsonb(v_event.notes);
  IF COALESCE(v_old_notes->>'approvalStatus', '') <> 'rejected' THEN
    RAISE EXCEPTION 'ONLY_REJECTED_EVENTS_CAN_RESUBMIT';
  END IF;

  SELECT id, name, governorate INTO v_new_branch_id, v_new_branch_name, v_new_branch_gov
  FROM public.branches
  WHERE id::text = btrim(COALESCE(p_branch_id, ''))
     OR upper(code) = upper(btrim(COALESCE(p_branch_id, '')))
  LIMIT 1;

  IF v_new_branch_id IS NULL THEN
    RAISE EXCEPTION 'INVALID_BRANCH';
  END IF;

  IF v_event.scope = 'internal_branch' THEN
    IF v_duration_days > 5 THEN
      RAISE EXCEPTION 'BRANCH_DURATION_EXCEEDED|%|%', v_new_branch_name, v_duration_days;
    END IF;

    IF replace(replace(replace(COALESCE(v_new_branch_gov, ''), 'أ', 'ا'), 'إ', 'ا'), 'آ', 'ا') ILIKE '%اسكندرية%'
       AND NULLIF(btrim(COALESCE(v_event.request_number, '')), '') IS NOT NULL THEN
      SELECT count(*) INTO v_existing_alex
      FROM public.marketing_events e
      JOIN public.branches b ON b.id = e.branch_id
      WHERE e.id <> p_event_id
        AND e.scope = 'internal_branch'
        AND e.request_number = v_event.request_number
        AND COALESCE(public.safe_parse_jsonb(e.notes)->>'approvalStatus', 'approved') NOT IN ('rejected', 'cancelled')
        AND replace(replace(replace(COALESCE(b.governorate, ''), 'أ', 'ا'), 'إ', 'ا'), 'آ', 'ا') ILIKE '%اسكندرية%';
      IF v_existing_alex >= 6 THEN
        RAISE EXCEPTION 'ALEXANDRIA_BRANCH_LIMIT_EXCEEDED';
      END IF;
    END IF;

    v_company_name := btrim(COALESCE(v_old_notes->>'companyName', ''));
    IF EXISTS (
      SELECT 1
      FROM public.marketing_events e
      WHERE e.id <> p_event_id
        AND e.scope = 'internal_branch'
        AND e.branch_id = v_new_branch_id
        AND COALESCE(public.safe_parse_jsonb(e.notes)->>'approvalStatus', 'approved') NOT IN ('rejected', 'cancelled')
        AND (
          (v_event.company_id IS NOT NULL AND e.company_id = v_event.company_id)
          OR (v_company_name <> '' AND lower(btrim(COALESCE(public.safe_parse_jsonb(e.notes)->>'companyName', ''))) = lower(v_company_name))
        )
        AND (
          to_char(e.start_date, 'YYYY-MM') IN (v_start_month, v_end_month)
          OR to_char(COALESCE(e.end_date, e.start_date), 'YYYY-MM') IN (v_start_month, v_end_month)
        )
    ) THEN
      RAISE EXCEPTION 'DUPLICATE_BRANCH_MONTH_BOOKING|%|%', v_new_branch_name, v_start_month;
    END IF;
  END IF;

  v_audit_arr := COALESCE(v_old_notes->'auditLog', '[]'::jsonb);
  IF jsonb_typeof(v_audit_arr) <> 'array' THEN
    v_audit_arr := '[]'::jsonb;
  END IF;

  v_audit_arr := v_audit_arr || jsonb_build_array(jsonb_build_object(
    'id', 'aud-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10),
    'action', 'updated',
    'actorName', COALESCE(NULLIF(v_old_notes->>'requesterName', ''), 'الشركة الطالبة'),
    'actorRole', 'تعديل فرع/موعد بعد الاعتذار',
    'fromStatus', 'rejected',
    'toStatus', 'pending_approval',
    'note', 'تم تعديل الحجز إلى ' || v_new_branch_name || ' (' || p_start_date::text || ' ← ' || v_safe_end::text || ')'
      || CASE WHEN NULLIF(btrim(COALESCE(p_customer_note, '')), '') IS NOT NULL THEN ' - ' || btrim(p_customer_note) ELSE '' END,
    'timestamp', to_char(NOW() AT TIME ZONE 'Africa/Cairo', 'YYYY-MM-DD HH24:MI')
  ));

  v_new_notes := v_old_notes || jsonb_build_object(
    'branchName', v_new_branch_name,
    'sellingBranchId', v_new_branch_id::text,
    'sellingBranchName', v_new_branch_name,
    'sellingBranchType', 'branch',
    'approvalStatus', 'pending_approval',
    'adminResponseNote', NULL,
    'adminRespondedBy', NULL,
    'adminRespondedAt', NULL,
    'userNotes', CASE
      WHEN NULLIF(btrim(COALESCE(p_customer_note, '')), '') IS NOT NULL
        THEN trim(COALESCE(v_old_notes->>'userNotes', '') || E'\nتعديل العميل: ' || btrim(p_customer_note))
      ELSE COALESCE(v_old_notes->>'userNotes', '')
    END,
    'auditLog', v_audit_arr
  );

  UPDATE public.marketing_events
  SET branch_id = v_new_branch_id,
      start_date = p_start_date,
      end_date = v_safe_end,
      status = 'scheduled',
      notes = v_new_notes::text
  WHERE id = p_event_id;

  RETURN TRUE;
END;
$$;

-- ============================================================================
-- 7. Explicit RPC Execution Permissions
-- ============================================================================

REVOKE ALL ON FUNCTION
  public.check_initial_admin_exists(),
  public.bootstrap_first_admin(TEXT, TEXT, TEXT, TEXT),
  public.resolve_login_email(TEXT),
  public.get_my_app_user_profile(),
  public.next_sequence_code(TEXT),
  public.admin_upsert_app_user(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN, UUID, TEXT, TEXT, TEXT, TEXT, JSONB, TEXT),
  public.admin_toggle_app_user_active(UUID),
  public.admin_delete_app_user(UUID),
  public.admin_generate_branch_accounts(TEXT),
  public.get_public_availability(),
  public.track_event_request_by_number(TEXT),
  public.submit_external_event_booking(JSONB),
  public.submit_external_portal_booking(JSONB),
  public.resubmit_rejected_external_event(UUID, TEXT, TEXT, DATE, DATE, TEXT)
FROM PUBLIC;

-- Public & Login Pre-Auth RPCs
GRANT EXECUTE ON FUNCTION
  public.check_initial_admin_exists(),
  public.bootstrap_first_admin(TEXT, TEXT, TEXT, TEXT),
  public.resolve_login_email(TEXT),
  public.get_public_availability(),
  public.track_event_request_by_number(TEXT),
  public.submit_external_event_booking(JSONB),
  public.submit_external_portal_booking(JSONB),
  public.resubmit_rejected_external_event(UUID, TEXT, TEXT, DATE, DATE, TEXT)
TO anon, authenticated;

-- Authenticated Staff & Admin RPCs
GRANT EXECUTE ON FUNCTION
  public.get_my_app_user_profile(),
  public.next_sequence_code(TEXT),
  public.admin_upsert_app_user(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN, UUID, TEXT, TEXT, TEXT, TEXT, JSONB, TEXT),
  public.admin_toggle_app_user_active(UUID),
  public.admin_delete_app_user(UUID),
  public.admin_generate_branch_accounts(TEXT)
TO authenticated;

-- RLS Helper Function Permissions (restricted from PUBLIC/anon)
REVOKE ALL ON FUNCTION
  public.perm_on(JSONB, TEXT),
  public.is_active_staff(),
  public.my_branch_id(),
  public.my_app_user_id(),
  public.my_app_role(),
  public.is_promoter(),
  public.my_company_ids(),
  public.my_phone_digits(),
  public.has_full_read(),
  public.can_edit_app_settings(),
  public.can_manage_users(),
  public.is_hq_staff(),
  public.can_manage_branches(),
  public.can_write_bookings(),
  public.can_write_events(),
  public.can_write_inspections(),
  public.can_see_event_row(UUID, UUID, UUID, TEXT),
  public.can_see_event_by_id(UUID),
  public.can_see_company(UUID),
  public.can_see_inspection(UUID),
  public.guard_promoter_event_write(),
  public.guard_promoter_row_write(),
  public.guard_attendance_write()
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION
  public.perm_on(JSONB, TEXT),
  public.is_active_staff(),
  public.my_branch_id(),
  public.my_app_user_id(),
  public.my_app_role(),
  public.is_promoter(),
  public.my_company_ids(),
  public.my_phone_digits(),
  public.has_full_read(),
  public.can_edit_app_settings(),
  public.can_manage_users(),
  public.is_hq_staff(),
  public.can_manage_branches(),
  public.can_write_bookings(),
  public.can_write_events(),
  public.can_write_inspections(),
  public.can_see_event_row(UUID, UUID, UUID, TEXT),
  public.can_see_event_by_id(UUID),
  public.can_see_company(UUID),
  public.can_see_inspection(UUID)
TO authenticated;
