import React, { useState } from 'react';
import { 
  Database, 
  Layers, 
  Copy, 
  Check, 
  Table, 
  ArrowRightLeft, 
  Key, 
  Link,
  Code2,
  FileSpreadsheet
} from 'lucide-react';

export const SchemaView: React.FC = () => {
  const [copied, setCopied] = useState(false);
  const [activeTable, setActiveTable] = useState<string>('branches');

  const tables = [
    {
      id: 'branches',
      nameAr: 'فروع المجموعة (75 فرعاً)',
      nameEn: 'branches',
      description: 'الجدول المركزي لشبكة فروع مجموعة طاي جروب عبر المحافظات',
      columns: [
        { name: 'id', type: 'UUID', key: 'PK', desc: 'المعرف الفريد للفرع' },
        { name: 'branch_code', type: 'VARCHAR(16)', key: 'UNIQUE', desc: 'كود الفرع (TAY-001 إلى TAY-075)' },
        { name: 'name_ar', type: 'VARCHAR(128)', key: 'NOT NULL', desc: 'اسم الفرع باللغة العربية' },
        { name: 'governorate', type: 'VARCHAR(64)', key: 'NOT NULL', desc: 'المحافظة (القاهرة، الجيزة، الإسكندرية...)' },
        { name: 'district', type: 'VARCHAR(64)', key: 'NOT NULL', desc: 'الحي أو المنطقة' },
        { name: 'address', type: 'TEXT', key: 'NOT NULL', desc: 'العنوان التفصيلي للفرع' },
        { name: 'class_tier', type: 'VARCHAR(16)', key: 'NOT NULL', desc: 'تصنيف كثافة الفرع (Class A / B / C)' },
        { name: 'facade_type', type: 'VARCHAR(64)', key: '', desc: 'طراز الواجهة الزجاجية' },
        { name: 'total_shelves', type: 'INT', key: 'DEFAULT 12', desc: 'عدد الأرفف الإجمالية المتاحة للدعاية' },
        { name: 'digital_screens', type: 'INT', key: 'DEFAULT 1', desc: 'عدد الشاشات الرقمية الداخلية' },
        { name: 'license_number', type: 'VARCHAR(32)', key: '', desc: 'رقم ترخيص وزارة الصحة للصيدلية' },
        { name: 'gln_code', type: 'VARCHAR(32)', key: 'UNIQUE', desc: 'الكود المكاني العالمي للصيدلية (GLN)' },
        { name: 'pharmacist_in_charge', type: 'VARCHAR(128)', key: '', desc: 'اسم الصيدلي المرخص المسؤول' },
        { name: 'manager_name', type: 'VARCHAR(128)', key: '', desc: 'اسم المدير الصيدلي المسؤول' },
        { name: 'phone', type: 'VARCHAR(32)', key: '', desc: 'رقم هاتف الفرع المباشر' },
        { name: 'footfall_rating', type: 'INT', key: '1-5', desc: 'معدل كثافة الزوار يومياً' },
        { name: 'status', type: 'VARCHAR(32)', key: 'DEFAULT active', desc: 'حالة التشغيل (active, under_renovation, closed)' },
        { name: 'latitude', type: 'DOUBLE PRECISION', key: '', desc: 'الإحداثي الجغرافي (خط العرض)' },
        { name: 'longitude', type: 'DOUBLE PRECISION', key: '', desc: 'الإحداثي الجغرافي (خط الطول)' },
        { name: 'location_url', type: 'TEXT', key: '', desc: 'رابط الموقع على خرائط جوجل' },
        { name: 'created_at', type: 'TIMESTAMPTZ', key: 'DEFAULT NOW()', desc: 'تاريخ إدراج الفرع' }
      ]
    },
    {
      id: 'ad_spaces_inventory',
      nameAr: 'مخزون المساحات الإعلانية',
      nameEn: 'ad_spaces_inventory',
      description: 'تفاصيل مساحات الواجهات، الشاشات، والأرفف في كل فرع',
      columns: [
        { name: 'id', type: 'UUID', key: 'PK', desc: 'معرف المساحة الفريد' },
        { name: 'branch_id', type: 'UUID', key: 'FK -> branches.id', desc: 'الفرع التابع له' },
        { name: 'space_category', type: 'VARCHAR(64)', key: 'NOT NULL', desc: 'نوع المساحة (واجهة، رف جندولا، كاشير...)' },
        { name: 'code_name', type: 'VARCHAR(32)', key: 'NOT NULL', desc: 'كود المساحة داخل الفرع' },
        { name: 'dimensions', type: 'VARCHAR(64)', key: '', desc: 'الأبعاد بالمتر' },
        { name: 'monthly_base_price', type: 'DECIMAL(10,2)', key: 'NOT NULL', desc: 'القيمة الشهرية المعتمدة' },
        { name: 'photo_url', type: 'TEXT', key: '', desc: 'الصورة الحية الملتقطة للواجهة أو الرف بالفرع' },
        { name: 'assigned_booking_id', type: 'UUID', key: 'FK -> space_bookings.id', desc: 'معرف العقد المسكّن على هذه الصورة' },
        { name: 'current_status', type: 'VARCHAR(32)', key: 'vacant/occupied', desc: 'حالة التسكين' }
      ]
    },
    {
      id: 'partner_companies',
      nameAr: 'الشركات المتعاقدة والمعلنون',
      nameEn: 'partner_companies',
      description: 'سجل شركات الأدوية ومستحضرات التجميل والرعاة',
      columns: [
        { name: 'id', type: 'UUID', key: 'PK', desc: 'معرف الشركة' },
        { name: 'name', type: 'VARCHAR(128)', key: 'NOT NULL', desc: 'اسم الشركة الرسمي' },
        { name: 'brand_category', type: 'VARCHAR(64)', key: '', desc: 'تصنيف المنتجات' },
        { name: 'contact_person', type: 'VARCHAR(128)', key: 'NOT NULL', desc: 'اسم مسؤول العلاقات أو التسويق' },
        { name: 'phone', type: 'VARCHAR(32)', key: '', desc: 'رقم الهاتف' },
        { name: 'email', type: 'VARCHAR(128)', key: '', desc: 'البريد الإلكتروني' },
        { name: 'portal_access_code', type: 'VARCHAR(64)', key: 'UNIQUE', desc: 'كود الدخول المخصص للبوابة' }
      ]
    },
    {
      id: 'space_bookings',
      nameAr: 'العقود وحجوزات المساحات',
      nameEn: 'space_bookings',
      description: 'العقود وحجوزات الواجهات والأرفف المبرمة مع الشركات',
      columns: [
        { name: 'id', type: 'UUID', key: 'PK', desc: 'معرف الحجز' },
        { name: 'contract_number', type: 'VARCHAR(64)', key: 'UNIQUE', desc: 'رقم التعاقد المالي' },
        { name: 'company_id', type: 'UUID', key: 'FK -> partner_companies.id', desc: 'الشركة المستأجرة' },
        { name: 'branch_id', type: 'UUID', key: 'FK -> branches.id', desc: 'الفرع المستهدف' },
        { name: 'space_id', type: 'UUID', key: 'FK -> ad_spaces.id', desc: 'المساحة المؤجرة' },
        { name: 'space_type', type: 'VARCHAR(128)', key: 'NOT NULL', desc: 'وصف المساحة' },
        { name: 'start_date', type: 'DATE', key: 'NOT NULL', desc: 'تاريخ بداية الحملة' },
        { name: 'end_date', type: 'DATE', key: 'NOT NULL', desc: 'تاريخ نهاية الحملة' },
        { name: 'agreed_price', type: 'DECIMAL(10,2)', key: 'NOT NULL', desc: 'القيمة المالية' },
        { name: 'booking_source', type: 'VARCHAR(32)', key: 'portal/office', desc: 'مصدر الحجز' },
        { name: 'status', type: 'VARCHAR(32)', key: 'active/pending/etc', desc: 'حالة العقد' },
        { name: 'artwork_url', type: 'TEXT', key: '', desc: 'رابط ملف التصميم' },
        { name: 'created_at', type: 'TIMESTAMPTZ', key: 'DEFAULT NOW()', desc: 'تاريخ الإبرام' }
      ]
    },
    {
      id: 'marketing_events',
      nameAr: 'الايفينتات الترويجية والطبية',
      nameEn: 'marketing_events',
      description: 'فعاليات الفحص والعناية بالبشرة والقوافل الداخلية والخارجية',
      columns: [
        { name: 'id', type: 'UUID', key: 'PK', desc: 'معرف الفعالية' },
        { name: 'title', type: 'VARCHAR(256)', key: 'NOT NULL', desc: 'عنوان الفعالية' },
        { name: 'scope', type: 'VARCHAR(32)', key: 'internal/outdoor', desc: 'داخل الصيدلية أو في ساحة خارجية' },
        { name: 'branch_id', type: 'UUID', key: 'FK -> branches.id', desc: 'الفرع المستضيف' },
        { name: 'company_id', type: 'UUID', key: 'FK -> partner_companies.id', desc: 'الشركة الراعية' },
        { name: 'start_date', type: 'DATE', key: 'NOT NULL', desc: 'تاريخ البدء' },
        { name: 'end_date', type: 'DATE', key: 'NOT NULL', desc: 'تاريخ الانتهاء' },
        { name: 'promoter_count', type: 'INT', key: 'DEFAULT 2', desc: 'عدد البروموترز المكلفين' },
        { name: 'target_sales_revenue', type: 'DECIMAL(10,2)', key: '', desc: 'المبيعات المستهدفة' },
        { name: 'actual_sales_revenue', type: 'DECIMAL(10,2)', key: 'DEFAULT 0', desc: 'المبيعات المحققة' },
        { name: 'status', type: 'VARCHAR(32)', key: 'scheduled/live/done', desc: 'حالة الفعالية' }
      ]
    },
    {
      id: 'event_promoters',
      nameAr: 'فرق البروموترز والمروجين',
      nameEn: 'event_promoters',
      description: 'سجل حضور ومبيعات كل مروج داخل الفعالية',
      columns: [
        { name: 'id', type: 'UUID', key: 'PK', desc: 'معرف المروج' },
        { name: 'event_id', type: 'UUID', key: 'FK -> marketing_events.id', desc: 'الفعالية المسند إليها' },
        { name: 'name', type: 'VARCHAR(128)', key: 'NOT NULL', desc: 'اسم البروموتر' },
        { name: 'phone', type: 'VARCHAR(32)', key: '', desc: 'رقم الهاتف' },
        { name: 'check_in_time', type: 'VARCHAR(32)', key: '', desc: 'وقت الحضور الميداني' },
        { name: 'check_out_time', type: 'VARCHAR(32)', key: '', desc: 'وقت الانصراف' },
        { name: 'status', type: 'VARCHAR(32)', key: 'present/absent', desc: 'حالة التواجد' },
        { name: 'sales_achieved', type: 'DECIMAL(10,2)', key: 'DEFAULT 0', desc: 'المبيعات المحققة بواسطة المروج' }
      ]
    },
    {
      id: 'pharmacy_inspections',
      nameAr: 'سجلات التفتيش الصيدلي',
      nameEn: 'pharmacy_inspections',
      description: 'سجلات زيارات الجودة والتفتيش والامتثال لاشتراطات هيئة الدواء',
      columns: [
        { name: 'id', type: 'UUID', key: 'PK', desc: 'معرف الزيارة' },
        { name: 'branch_id', type: 'UUID', key: 'FK -> branches.id', desc: 'الفرع محل التفتيش' },
        { name: 'auditor_name', type: 'VARCHAR(128)', key: 'NOT NULL', desc: 'اسم المفتش الصيدلي' },
        { name: 'inspection_date', type: 'DATE', key: 'NOT NULL', desc: 'تاريخ الزيارة' },
        { name: 'inspection_type', type: 'VARCHAR(64)', key: 'NOT NULL', desc: 'دوري / مفاجئ / متابعة' },
        { name: 'total_items', type: 'INT', key: 'NOT NULL', desc: 'إجمالي البنود المفحوصة' },
        { name: 'compliant_items', type: 'INT', key: 'NOT NULL', desc: 'عدد البنود المطابقة' },
        { name: 'score_percentage', type: 'INT', key: 'NOT NULL', desc: 'نسبة المطابقة (%)' },
        { name: 'status', type: 'VARCHAR(32)', key: 'compliant/remarks', desc: 'نتيجة التفتيش' },
        { name: 'summary_notes', type: 'TEXT', key: '', desc: 'تقرير المفتش والتوصيات' }
      ]
    },
    {
      id: 'inspection_checklists',
      nameAr: 'بنود التدقيق والاشتراطات',
      nameEn: 'inspection_checklists',
      description: 'تفاصيل كل بند فحص صيدلي مع التوثيق بالصور والملاحظات',
      columns: [
        { name: 'id', type: 'UUID', key: 'PK', desc: 'معرف البند' },
        { name: 'inspection_id', type: 'UUID', key: 'FK -> pharmacy_inspections.id', desc: 'الزيارة التابع لها' },
        { name: 'category', type: 'VARCHAR(64)', key: 'NOT NULL', desc: 'القسم (أدوات، تبريد، سجلات، نظافة)' },
        { name: 'item_description', type: 'TEXT', key: 'NOT NULL', desc: 'نص الاشتراط الصيدلي' },
        { name: 'is_compliant', type: 'BOOLEAN', key: 'NOT NULL', desc: 'هل مطابق؟' },
        { name: 'is_mandatory', type: 'BOOLEAN', key: 'DEFAULT TRUE', desc: 'اشتراط قانوني إلزامي' },
        { name: 'notes', type: 'TEXT', key: '', desc: 'ملاحظات المفتش' },
        { name: 'photo_url', type: 'TEXT', key: '', desc: 'صورة الإثبات والتوثيق' }
      ]
    },
    {
      id: 'field_tasks_reports',
      nameAr: 'تقارير التوثيق الميداني بالصور',
      nameEn: 'field_tasks_reports',
      description: 'التغطية الحية لتركيبات الواجهات والأرفف وفعاليات الفروع بالصور',
      columns: [
        { name: 'id', type: 'UUID', key: 'PK', desc: 'معرف التقرير' },
        { name: 'branch_id', type: 'UUID', key: 'FK -> branches.id', desc: 'الفرع' },
        { name: 'title', type: 'VARCHAR(256)', key: 'NOT NULL', desc: 'عنوان التقرير' },
        { name: 'category', type: 'VARCHAR(64)', key: 'NOT NULL', desc: 'نوع المهمة' },
        { name: 'assigned_staff', type: 'VARCHAR(128)', key: 'NOT NULL', desc: 'الموظف المسؤول' },
        { name: 'timestamp', type: 'VARCHAR(64)', key: '', desc: 'وقت النشر' },
        { name: 'photo_url', type: 'TEXT', key: 'NOT NULL', desc: 'صورة التوثيق الميداني' },
        { name: 'status', type: 'VARCHAR(32)', key: 'verified/pending', desc: 'حالة الاعتماد' },
        { name: 'company_name', type: 'VARCHAR(128)', key: '', desc: 'اسم الشركة إن وجد' },
        { name: 'notes', type: 'TEXT', key: '', desc: 'تفاصيل الإنجاز' }
      ]
    },
    {
      id: 'app_users',
      nameAr: 'ملفات وصلاحيات المستخدمين (Auth RBAC)',
      nameEn: 'app_users',
      description: 'حسابات الإدارة والفروع والبروموترز المرتبطة مباشرة بـ Supabase Auth بدون أي كلمات مرور',
      columns: [
        { name: 'id', type: 'UUID', key: 'PK', desc: 'المعرف الداخلي للمستخدم' },
        { name: 'auth_user_id', type: 'UUID', key: 'FK -> auth.users.id', desc: 'ربط مباشر بحساب المصادقة في Supabase Auth' },
        { name: 'employee_code', type: 'VARCHAR(64)', key: 'UNIQUE', desc: 'الكود الوظيفي للموظف أو الفرع أو البروموتر' },
        { name: 'phone', type: 'VARCHAR(32)', key: 'NOT NULL', desc: 'رقم الموبايل (يدعم تسجيل الدخول)' },
        { name: 'name', type: 'VARCHAR(128)', key: 'NOT NULL', desc: 'الاسم الكامل' },
        { name: 'role', type: 'VARCHAR(32)', key: 'NOT NULL', desc: 'الدور الوظيفي (system_admin, marketing_manager, branch_user...)' },
        { name: 'is_active', type: 'BOOLEAN', key: 'DEFAULT TRUE', desc: 'حالة تفعيل الحساب' },
        { name: 'branch_id', type: 'UUID', key: 'FK -> branches.id', desc: 'الفرع المرتبط لحسابات الفروع' },
        { name: 'permissions', type: 'JSONB', key: 'NOT NULL', desc: 'صلاحيات العرض والتعديل والاعتماد' },
        { name: 'auth_email', type: 'VARCHAR(255)', key: 'UNIQUE', desc: 'البريد الداخلي المولد لمصادقة Supabase Auth' }
      ]
    }
  ];

  const fullSqlDdl = `-- ========================================================
-- TAY GROUP (مجموعة طاي جروب - 75 فرعاً)
-- MARKETING, EVENTS & PHARMACY INSPECTION RELATIONAL SCHEMA
-- ملاحظة: السكربت الكامل والمنضبط (الجداول + RLS + Auth + الـ 5 دوال RPC)
-- متاح داخل المشروع في الملف: /supabase/schema_rls_and_rpcs.sql
-- ========================================================

-- 1. جدول الفروع الـ 75 (Branches)
CREATE TABLE IF NOT EXISTS public.branches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(32) NOT NULL UNIQUE,
    name VARCHAR(256) NOT NULL,
    governorate VARCHAR(64) NOT NULL,
    district VARCHAR(128) NOT NULL,
    address TEXT NOT NULL,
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

ALTER TABLE public.branches ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow public read on branches" ON public.branches FOR SELECT TO anon, authenticated USING (true);
REVOKE INSERT, UPDATE, DELETE ON TABLE public.branches FROM anon;
GRANT SELECT ON TABLE public.branches TO anon;
GRANT ALL ON TABLE public.branches TO authenticated, service_role;

-- 2. جدول الشركات المعلنة والمتعاقدة
CREATE TABLE partner_companies (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(128) NOT NULL,
    brand_category VARCHAR(64),
    contact_person VARCHAR(128) NOT NULL,
    phone VARCHAR(32),
    email VARCHAR(128),
    portal_access_code VARCHAR(64) UNIQUE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. جدول مخزون المساحات الإعلانية في الفروع
CREATE TABLE ad_spaces_inventory (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    space_category VARCHAR(64) NOT NULL,
    code_name VARCHAR(32) NOT NULL,
    dimensions VARCHAR(64),
    monthly_base_price DECIMAL(10,2) NOT NULL,
    current_status VARCHAR(32) DEFAULT 'available',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. جدول العقود وحجوزات المساحات
CREATE TABLE space_bookings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    contract_number VARCHAR(64) UNIQUE NOT NULL,
    company_id UUID NOT NULL REFERENCES partner_companies(id),
    branch_id UUID NOT NULL REFERENCES branches(id),
    space_id UUID REFERENCES ad_spaces_inventory(id),
    space_type VARCHAR(128) NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    agreed_price DECIMAL(10,2) NOT NULL,
    booking_source VARCHAR(32) DEFAULT 'marketing_office',
    status VARCHAR(32) DEFAULT 'active' CHECK (status IN ('pending_approval', 'confirmed', 'active', 'completed', 'cancelled')),
    artwork_url TEXT,
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5. جدول الايفينتات  والطبية
CREATE TABLE marketing_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title VARCHAR(256) NOT NULL,
    scope VARCHAR(32) NOT NULL CHECK (scope IN ('internal_branch', 'outdoor_campaign')),
    branch_id UUID NOT NULL REFERENCES branches(id),
    company_id UUID NOT NULL REFERENCES partner_companies(id),
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    promoter_count INT DEFAULT 2,
    target_sales_revenue DECIMAL(10,2) DEFAULT 0,
    actual_sales_revenue DECIMAL(10,2) DEFAULT 0,
    status VARCHAR(32) DEFAULT 'scheduled',
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 6. جدول أفراد ومروجي المبيعات (البروموترز)
CREATE TABLE event_promoters (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id UUID NOT NULL REFERENCES marketing_events(id) ON DELETE CASCADE,
    name VARCHAR(128) NOT NULL,
    phone VARCHAR(32),
    check_in_time VARCHAR(32),
    check_out_time VARCHAR(32),
    status VARCHAR(32) DEFAULT 'scheduled',
    sales_achieved DECIMAL(10,2) DEFAULT 0
);

-- 7. جدول سجلات التفتيش الصيدلي الميداني
CREATE TABLE pharmacy_inspections (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    branch_id UUID NOT NULL REFERENCES branches(id),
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

-- 8. جدول بنود التدقيق والاشتراطات الصيدلية
CREATE TABLE inspection_checklists (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    inspection_id UUID NOT NULL REFERENCES pharmacy_inspections(id) ON DELETE CASCADE,
    category VARCHAR(64) NOT NULL,
    item_description TEXT NOT NULL,
    is_compliant BOOLEAN NOT NULL DEFAULT TRUE,
    is_mandatory BOOLEAN NOT NULL DEFAULT TRUE,
    notes TEXT,
    photo_url TEXT
);

-- 9. جدول مهام وتقارير الأداء الميداني بالصور
CREATE TABLE field_tasks_reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    branch_id UUID NOT NULL REFERENCES branches(id),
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

-- 10. جدول ملفات وصلاحيات المستخدمين المرتبط بـ Supabase Auth
CREATE TABLE IF NOT EXISTS public.app_users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    auth_user_id UUID UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
    employee_code VARCHAR(64) NOT NULL,
    phone VARCHAR(32) NOT NULL DEFAULT '',
    name VARCHAR(128) NOT NULL,
    role VARCHAR(32) NOT NULL,
    job_title VARCHAR(128) NOT NULL DEFAULT '',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    branch_id UUID REFERENCES public.branches(id) ON DELETE SET NULL,
    permissions JSONB NOT NULL DEFAULT '{}'::jsonb,
    auth_email VARCHAR(255) NOT NULL UNIQUE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- فهارس تحسين الأداء والاستعلام السريع (Indexes)
CREATE INDEX IF NOT EXISTS idx_branches_governorate ON public.branches(governorate);
CREATE INDEX IF NOT EXISTS idx_bookings_branch_date ON public.space_bookings(branch_id, start_date, end_date);
CREATE INDEX IF NOT EXISTS idx_events_branch ON public.marketing_events(branch_id, start_date);
CREATE INDEX IF NOT EXISTS idx_inspections_branch ON public.pharmacy_inspections(branch_id);
-- لتفعيل سياسات RLS الكاملة ودوال Auth والـ 5 دوال RPC العامة: نفذ /supabase/schema_rls_and_rpcs.sql
`;

  const handleCopySql = () => {
    navigator.clipboard.writeText(fullSqlDdl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const selectedTableObj = tables.find(t => t.id === activeTable) || tables[0];

  return (
    <div className="space-y-6">
      
      {/* رأس الصفحة */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-slate-200">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <span>مخطط وهيكلية قاعدة البيانات الشاملة (Database Architecture)</span>
            <span className="text-xs bg-slate-100 text-slate-700 px-2.5 py-0.5 rounded font-mono font-bold">
              10 جداول + RLS و RPC
            </span>
          </h1>
          <p className="text-xs text-slate-600 mt-0.5">
            النموذج العلائقي الموحد لربط الـ 75 فرعاً، إيجارات الواجهات والأرفف، الايفينتات، التفتيش، وتوثيق الصور
          </p>
        </div>

        <button
          onClick={handleCopySql}
          className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors shadow-xs self-start sm:self-auto"
        >
          {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
          <span>{copied ? 'تم نسخ كود SQL بنجاح' : 'نسخ كود SQL DDL الكامل'}</span>
        </button>
      </div>

      {/* المخطط المرئي للعلاقات (Visual Entity Relationships) */}
      <div className="bg-slate-900 text-white p-5 rounded-lg border border-slate-800 font-mono text-xs overflow-x-auto">
        <div className="text-slate-400 font-bold mb-3 flex items-center gap-2">
          <Database className="w-4 h-4 text-emerald-400" />
          <span>مخطط العلاقات بين الكيانات (Entity Relationship Map - ERD):</span>
        </div>

        <pre className="text-[11px] leading-relaxed text-slate-300 select-all">
{`┌─────────────────────┐          ┌───────────────────────┐          ┌─────────────────────┐
│  branches (الـ 75)   │1        *│  ad_spaces_inventory  │1        *│   space_bookings    │
│  (id, code, gov)    ├──────────┤  (branch_id, category)├──────────┤  (agreed_price, ...)│
└──────────┬──────────┘          └───────────────────────┘          └──────────┬──────────┘
           │1                                                                  │*
           │                                                                   │
           │1        *┌────────────────────────┐              ┌────────────────┴──────────┐
           ├──────────┤    marketing_events    ├──────────────┤     partner_companies     │
           │          │(branch_id, company_id) │*            1│  (name, brand_category)   │
           │          └───────────┬────────────┘              └───────────────────────────┘
           │                      │1
           │                      │*
           │          ┌───────────┴────────────┐
           │          │    event_promoters     │
           │          │ (event_id, attendance) │
           │          └────────────────────────┘
           │1
           │*
┌──────────┴───────────────┐      ┌────────────────────────┐      ┌────────────────────────┐
│   pharmacy_inspections   │1    *│  inspection_checklists │      │  field_tasks_reports   │
│ (branch_id, score_perc)  ├──────┤ (item_text, photo_url) │      │(branch_id, photo_url)  │
└──────────────────────────┘      └────────────────────────┘      └────────────────────────┘`}
        </pre>
      </div>

      {/* مستعرض الجداول والحقول (Table Column Inspector) */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        
        {/* قائمة الجداول للاختيار */}
        <div className="space-y-1.5 lg:col-span-1">
          <span className="text-xs font-bold text-slate-500 block mb-2">جداول المنظومة:</span>
          {tables.map((tbl) => (
            <button
              key={tbl.id}
              onClick={() => setActiveTable(tbl.id)}
              className={`w-full text-right p-2.5 rounded-lg border text-xs transition-all flex items-center justify-between ${
                activeTable === tbl.id
                  ? 'border-emerald-600 bg-emerald-50/70 text-emerald-950 font-bold shadow-xs'
                  : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
              }`}
            >
              <div>
                <span className="block">{tbl.nameAr}</span>
                <span className="font-mono text-[10px] text-slate-400">{tbl.nameEn}</span>
              </div>
              <Table className="w-3.5 h-3.5 text-slate-400" />
            </button>
          ))}
        </div>

        {/* تفاصيل الجدول المختار */}
        <div className="lg:col-span-3 bg-white border border-slate-200 rounded-lg overflow-hidden shadow-xs">
          <div className="p-4 bg-slate-50 border-b border-slate-200">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <span>جدول: {selectedTableObj.nameAr}</span>
                  <span className="font-mono text-xs text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded">
                    {selectedTableObj.nameEn}
                  </span>
                </h3>
                <p className="text-xs text-slate-500 mt-1">{selectedTableObj.description}</p>
              </div>
              <span className="text-xs font-mono font-bold text-slate-500">
                {selectedTableObj.columns.length} حقول
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead>
                <tr className="bg-slate-100/60 border-b border-slate-200 text-slate-600 font-semibold">
                  <th className="py-2.5 px-4">اسم الحقل (Column Name)</th>
                  <th className="py-2.5 px-4">نوع البيانات (Data Type)</th>
                  <th className="py-2.5 px-4">المحددات والمفاتيح</th>
                  <th className="py-2.5 px-4">الوصف والاستخدام</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {selectedTableObj.columns.map((col, idx) => (
                  <tr key={idx} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-2.5 px-4 font-mono font-bold text-slate-900">
                      {col.name}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-blue-700">
                      {col.type}
                    </td>
                    <td className="py-2.5 px-4">
                      {col.key.includes('PK') ? (
                        <span className="text-[10px] font-mono font-bold bg-amber-100 text-amber-900 px-1.5 py-0.5 rounded">
                          PRIMARY KEY
                        </span>
                      ) : col.key.includes('FK') ? (
                        <span className="text-[10px] font-mono font-bold bg-purple-100 text-purple-900 px-1.5 py-0.5 rounded">
                          {col.key}
                        </span>
                      ) : (
                        <span className="text-[10px] font-mono text-slate-500">{col.key || '-'}</span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600">
                      {col.desc}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

      </div>

    </div>
  );
};
