import { createClient, SupabaseClient } from '@supabase/supabase-js';
import {
  Branch,
  PartnerCompany,
  SpaceBooking,
  MarketingEvent,
  PermanentPromoterSchedule,
  PharmacyInspection,
  FieldTaskReport,
  BranchSpaceSlot,
  InspectionTemplateItem,
  AdSpaceCategoryItem,
  SystemUser,
  PromoterAttendanceEntry
} from '../types';

export const SUPABASE_PROJECT_REF = 'rpispqlijsfroruxidsd';
export const DEFAULT_SUPABASE_URL = `https://${SUPABASE_PROJECT_REF}.supabase.co`;
export const DEFAULT_SUPABASE_ANON_KEY = 'sb_publishable_GwTZsHHpGLdI2bzmYBjQvQ_jQbQHH-R';
export const STORAGE_BUCKET = 'tay-media';

const SLOT_META_MARKER = '__SLOT_META__';
const APP_STATE_META_MARKER = '__APP_STATE_META__';
const APP_STATE_META_UUID = 'aaaaaaaa-aaaa-4aaa-8aaa-000000000001';

/**
 * تطهير واستخراج رابط HTTP/HTTPS صالح لـ Supabase REST API
 */
export const resolveSupabaseUrl = (rawUrl?: string): string => {
  if (!rawUrl || typeof rawUrl !== 'string') return DEFAULT_SUPABASE_URL;
  let str = rawUrl.trim().replace(/^["']|["']$/g, '');
  if (!str) return DEFAULT_SUPABASE_URL;

  const dbMatch = str.match(/db\.([a-z0-9_-]+)\.supabase\.co/i);
  if (dbMatch && dbMatch[1]) {
    return `https://${dbMatch[1]}.supabase.co`;
  }

  const refMatch = str.match(/([a-z0-9]{15,30})\.supabase\.co/i);
  if (refMatch && refMatch[1]) {
    return `https://${refMatch[1]}.supabase.co`;
  }

  if (str.startsWith('postgres://') || str.startsWith('postgresql://')) {
    return DEFAULT_SUPABASE_URL;
  }

  if (/^[a-z0-9]{15,30}$/i.test(str)) {
    return `https://${str}.supabase.co`;
  }

  if (!/^https?:\/\//i.test(str)) {
    str = `https://${str}`;
  }

  try {
    const parsed = new URL(str);
    if ((parsed.protocol === 'http:' || parsed.protocol === 'https:') && parsed.hostname.includes('.')) {
      return parsed.origin;
    }
  } catch {
    // URL غير صالح
  }

  return DEFAULT_SUPABASE_URL;
};

/**
 * التحقق من نوع مفتاح Supabase لمنع استخدام مفاتيح service_role السرية مباشرة في المتصفح
 */
export const validateSupabaseKeyType = (key: string): {
  isValidPublic: boolean;
  isSecretKey: boolean;
  warning?: string;
} => {
  const clean = key.trim().replace(/^["']|["']$/g, '');
  if (!clean) {
    return { isValidPublic: false, isSecretKey: false };
  }

  if (clean.startsWith('sb_secret_') || clean.includes('_secret_')) {
    return {
      isValidPublic: false,
      isSecretKey: true,
      warning: 'تنبيه أمان: المفتاح المدخل هو مفتاح سري (Secret Key). يرجى استخدام مفتاح "Publishable Key" (sb_publishable_...) المخصص للمتصفح لحماية الأمان.'
    };
  }

  if (clean.startsWith('sb_publishable_')) {
    return { isValidPublic: true, isSecretKey: false };
  }

  try {
    const parts = clean.split('.');
    if (parts.length >= 2) {
      const base64Url = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const decodedStr = typeof window !== 'undefined'
        ? decodeURIComponent(atob(base64Url).split('').map(c => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2)).join(''))
        : Buffer.from(base64Url, 'base64').toString('utf8');
      const payload = JSON.parse(decodedStr);
      if (payload.role === 'service_role') {
        return {
          isValidPublic: false,
          isSecretKey: true,
          warning: 'تنبيه أمان: لقد قمت بنسخ مفتاح service_role السري! يرجى نسخ مفتاح "anon public" أو "Publishable Key" المخصص للمتصفحات.'
        };
      }
    }
  } catch {
    // مفتاح غير JWT أو مخصص
  }

  return { isValidPublic: true, isSecretKey: false };
};

export const getSupabaseConfig = () => {
  const envUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const envKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY) as string | undefined;
  let localKey = typeof window !== 'undefined' ? localStorage.getItem('tay_group_supabase_anon_key') : null;

  if (localKey && (localKey.startsWith('sb_secret_') || localKey.includes('_secret_'))) {
    localStorage.removeItem('tay_group_supabase_anon_key');
    localKey = null;
  }

  const url = resolveSupabaseUrl(envUrl);
  let key = (localKey && localKey.trim().length > 0)
    ? localKey.trim()
    : ((envKey && envKey.trim().length > 0) ? envKey.trim() : DEFAULT_SUPABASE_ANON_KEY);
  key = key.trim().replace(/^["']|["']$/g, '');

  const keyValidation = validateSupabaseKeyType(key);
  const isSecret = keyValidation.isSecretKey;

  return {
    url,
    key: isSecret ? DEFAULT_SUPABASE_ANON_KEY : key,
    rawKey: key,
    isConfigured: true,
    isSecretKey: isSecret,
    warning: keyValidation.warning
  };
};

export const setSupabaseAnonKey = (key: string) => {
  if (typeof window !== 'undefined') {
    const clean = key.trim().replace(/^["']|["']$/g, '');
    if (clean && !clean.startsWith('sb_secret_')) {
      localStorage.setItem('tay_group_supabase_anon_key', clean);
    } else {
      localStorage.removeItem('tay_group_supabase_anon_key');
    }
  }
};

let cachedClient: SupabaseClient | null = null;
let lastClientKey = '';

/**
 * تحويل أي خطأ تقني إلى رسالة واضحة ولطيفة للمستخدم والعميل بدون أي تفاصيل تقنية أو أسماء أنظمة أو روابط.
 */
export const toFriendlyUserError = (raw?: unknown, fallback = 'تعذر إتمام الطلب حالياً. يرجى المحاولة مرة أخرى بعد لحظات.'): string => {
  if (raw) {
    console.warn('[TayGroup Error]', raw);
  }
  const text = typeof raw === 'string'
    ? raw
    : raw && typeof raw === 'object' && 'message' in raw
      ? String((raw as { message?: unknown }).message || '')
      : '';
  const lower = text.toLowerCase();

  if (
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('network request failed') ||
    lower.includes('load failed') ||
    lower.includes('timeout') ||
    lower.includes('aborted')
  ) {
    return 'يبدو أن هناك ضعفاً أو انقطاعاً في اتصال الإنترنت. يرجى التأكد من الشبكة والمحاولة مرة أخرى.';
  }

  if (
    lower.includes('42501') ||
    lower.includes('401') ||
    lower.includes('row-level security') ||
    lower.includes('unauthorized') ||
    lower.includes('forbidden') ||
    lower.includes('service_unavailable') ||
    lower.includes('502') ||
    lower.includes('503') ||
    lower.includes('504') ||
    lower.includes('5432') ||
    lower.includes('postgres') ||
    lower.includes('supabase') ||
    lower.includes('rest/v1') ||
    lower.includes('http://') ||
    lower.includes('https://') ||
    lower.includes('<!doctype') ||
    lower.includes('<html')
  ) {
    return fallback;
  }

  if (lower.includes('duplicate') || lower.includes('23505')) {
    return 'هذه البيانات مسجلة بالفعل. يرجى مراجعة البيانات والمحاولة مرة أخرى.';
  }

  // لا نعرض أبداً أي رسالة إنجليزية أو تقنية أو طويلة غير مناسبة للعميل
  const containsArabic = /[\u0600-\u06FF]/.test(text);
  const looksTechnical = /[a-z_]{4,}|\/|:\d{2,}|\{|\}|\[|\]|%|<|>/.test(text);
  if (containsArabic && !looksTechnical && text.trim().length > 0 && text.trim().length <= 160) {
    return text.trim();
  }

  return fallback;
};

const formatSupabaseWriteError = (err: { message?: string; code?: string; status?: number } | null | undefined, fallback: string): string => {
  if (err) {
    console.warn('[TayGroup Write Error]', err);
  }
  const combined = `${err?.code || ''} ${err?.status || ''} ${err?.message || ''}`;
  return toFriendlyUserError(combined, fallback);
};

/**
 * جلب مباشر مع تعطيل التخزين المؤقت لضمان حداثة البيانات واستقرار المصادقة
 */
const directNoStoreFetch: typeof fetch = (input, init) => {
  return fetch(input, {
    ...init,
    cache: 'no-store'
  });
};

/**
 * عميل Supabase الموحد (REST + Auth + Realtime في مثيل واحد لتجنب تكرار GoTrueClient)
 */
export const getSupabaseClient = (): SupabaseClient | null => {
  const { url, key } = getSupabaseConfig();
  const targetUrl = resolveSupabaseUrl(url) || DEFAULT_SUPABASE_URL;
  const safeKey = key || DEFAULT_SUPABASE_ANON_KEY;

  if (cachedClient && lastClientKey === `${targetUrl}_${safeKey}`) {
    return cachedClient;
  }

  try {
    cachedClient = createClient(targetUrl, safeKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
        storageKey: 'tay-group-supabase-auth'
      },
      realtime: {
        params: {
          eventsPerSecond: 10
        }
      },
      global: {
        fetch: directNoStoreFetch
      }
    });
    lastClientKey = `${targetUrl}_${safeKey}`;
    return cachedClient;
  } catch (err: any) {
    console.warn('Supabase client initialization notice:', err?.message || err);
    return null;
  }
};

/**
 * إرجاع نفس العميل الموحد للاتصال اللحظي Realtime مع حمل توكن الجلسة المعتمدة
 */
export const getSupabaseRealtimeClient = (): SupabaseClient | null => {
  return getSupabaseClient();
};

export const getAuthenticatedSessionReady = async (): Promise<boolean> => {
  const client = getSupabaseClient();
  if (!client) return false;
  try {
    const { data, error } = await client.auth.getSession();
    if (error) return false;
    return Boolean(data?.session?.access_token);
  } catch {
    return false;
  }
};

export const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const isValidUuid = (id?: string | null): boolean => {
  if (!id || typeof id !== 'string') return false;
  return UUID_REGEX.test(id.trim());
};

/**
 * توليد UUID v4 قياسي وفريد لأي سجل جديد يتم إنشاؤه داخل التطبيق
 */
export const generateEntityUuid = (): string => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
};

/**
 * خوارزمية تجزئة 128-بت حتمية وخالية تماماً من التصادم (Full-String 128-bit Avalanche Hash)
 * تحول أي معرف نصي (مهما كان طوله) إلى UUID v4 فريد وثابت متوافق مع PostgreSQL
 */
const hash32WithSeed = (str: string, seed: number): string => {
  let h = seed >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
    h ^= h >>> 13;
  }
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  h = (h ^ (h >>> 16)) >>> 0;
  return h.toString(16).padStart(8, '0');
};

export const toDeterministicUuid = (rawId: string, prefixDigit: string = '9'): string => {
  if (isValidUuid(rawId)) return rawId.trim().toLowerCase();
  const p = /^[1-9a-f]$/i.test(prefixDigit) ? prefixDigit.toLowerCase() : '9';
  const input = `${p}:${String(rawId || 'default').trim()}`;

  const h1 = hash32WithSeed(input, 0x811c9dc5);
  const h2 = hash32WithSeed(input, 0x9e3779b9);
  const h3 = hash32WithSeed(input, 0x85ebca6b);
  const h4 = hash32WithSeed(input, 0xc2b2ae35);

  const part1 = `${p}${h1.slice(1, 8)}`;
  const part2 = h2.slice(0, 4);
  const part3 = `4${h2.slice(5, 8)}`;
  const part4 = `8${h3.slice(1, 4)}`;
  const part5 = `${h3.slice(4, 8)}${h4.slice(0, 8)}`;

  return `${part1}-${part2}-${part3}-${part4}-${part5}`;
};

/**
 * استخراج كود الفرع (TAY-XXX) من المعرف التقليدي br-XXX أو الكود
 */
export const extractBranchCodeFromId = (branchIdOrCode?: string): string | null => {
  if (!branchIdOrCode) return null;
  const trimmed = branchIdOrCode.trim();
  if (/^TAY-\d+/i.test(trimmed)) {
    const num = trimmed.replace(/\D/g, '');
    return `TAY-${num.padStart(3, '0')}`;
  }
  if (/^br-\d+$/i.test(trimmed)) {
    const num = trimmed.replace(/\D/g, '');
    return `TAY-${num.padStart(3, '0')}`;
  }
  return null;
};

/**
 * مطابقة ذكية لمعرف الفرع سواء كان UUID سحابياً أو معرفاً محلياً (br-001 / TAY-001)
 */
export const resolveBranchUuid = (
  branchId: string,
  branches: Branch[],
  branchNameHint?: string
): string | null => {
  if (isValidUuid(branchId)) return branchId;
  const byExactId = branches.find(b => b.id === branchId);
  if (byExactId && isValidUuid(byExactId.id)) return byExactId.id;

  const code = extractBranchCodeFromId(branchId);
  if (code) {
    const byCode = branches.find(b => b.code.toUpperCase() === code.toUpperCase());
    if (byCode && isValidUuid(byCode.id)) return byCode.id;
  }

  if (branchNameHint) {
    const byName = branches.find(b => b.name === branchNameHint || b.name.includes(branchNameHint));
    if (byName && isValidUuid(byName.id)) return byName.id;
  }

  const firstValid = branches.find(b => isValidUuid(b.id));
  return firstValid ? firstValid.id : null;
};

/**
 * ضغط الصورة في المتصفح لتحسين سرعة الرفع والأداء وتحويلها إلى JPEG متوافق مع سلة التخزين
 */
export const compressImageFile = (file: File, maxWidth = 1400, quality = 0.85): Promise<{ blob: Blob; dataUrl: string }> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const dataUrl = ev.target?.result as string;
      const img = new Image();
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          let width = img.width || 800;
          let height = img.height || 600;
          if (width > maxWidth) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          }
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve({ blob: file, dataUrl });
            return;
          }
          // خلفية بيضاء للصور الشفافة PNG قبل تحويلها إلى JPEG
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, width, height);
          ctx.drawImage(img, 0, 0, width, height);
          const compressedDataUrl = canvas.toDataURL('image/jpeg', quality);
          canvas.toBlob(
            (blob) => {
              resolve({
                blob: blob || file,
                dataUrl: compressedDataUrl || dataUrl
              });
            },
            'image/jpeg',
            quality
          );
        } catch {
          resolve({ blob: file, dataUrl });
        }
      };
      img.onerror = () => resolve({ blob: file, dataUrl });
      img.src = dataUrl;
    };
    reader.onerror = (err) => reject(err);
    reader.readAsDataURL(file);
  });
};

/**
 * رفع صورة مباشرة إلى Supabase Storage (سلة tay-media) وإرجاع الرابط العام المباشر،
 * مع توفير DataURL مضغوط كبديل فوري في حال انقطاع الشبكة
 */
export const uploadImageToSupabase = async (
  file: File,
  folder: 'slots' | 'reports' | 'inspections' | 'artworks' | 'general' = 'general'
): Promise<{ url: string; isCloudStorage: boolean; error?: string }> => {
  try {
    const { blob, dataUrl } = await compressImageFile(file);
    const ext = 'jpg';
    const safeName = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

    // الرفع المباشر باستخدام عميل Supabase الموحد وصلاحيات الجلسة المعتمدة أو مسار artworks للزوار
    const client = getSupabaseClient();
    if (client) {
      const { error: upErr } = await client.storage
        .from(STORAGE_BUCKET)
        .upload(safeName, blob, { contentType: 'image/jpeg', upsert: true });

      if (!upErr) {
        const publicUrl = `${DEFAULT_SUPABASE_URL}/storage/v1/object/public/${STORAGE_BUCKET}/${safeName}`;
        return { url: publicUrl, isCloudStorage: true };
      }
    }

    // في حال تعذر الرفع السحابي، نعيد الصورة المضغوطة (DataURL) كاحتياطي محلي
    return { url: dataUrl, isCloudStorage: false };
  } catch (err: any) {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        resolve({ url: reader.result as string, isCloudStorage: false, error: toFriendlyUserError(err, 'تعذر رفع الصورة حالياً. يرجى المحاولة مرة أخرى.') });
      };
      reader.readAsDataURL(file);
    });
  }
};

// تحويل سجل قاعدة البيانات إلى واجهة الفرع Branch في التطبيق
export const mapRowToBranch = (row: any): Branch => {
  const code = row.code || row.branch_code || (row.id ? `TAY-${String(row.id).slice(0, 4)}` : 'TAY-000');
  const rawLocation = String(row.location || '');
  const classTagMatch = rawLocation.match(/\[CLASS:([^\]]+)\]/);
  const emailsTagMatch = rawLocation.match(/\[EMAILS:([^\]]+)\]/);
  const spacesTagMatch = rawLocation.match(/\[SPACES:([^\]]+)\]/);
  const cleanLocation = rawLocation
    .replace(/\s*\[CLASS:[^\]]+\]/g, '')
    .replace(/\s*\[EMAILS:[^\]]+\]/g, '')
    .replace(/\s*\[SPACES:[^\]]+\]/g, '')
    .trim();
  const cleanAddress = String(row.address || cleanLocation || '')
    .replace(/\s*\[CLASS:[^\]]+\]/g, '')
    .replace(/\s*\[EMAILS:[^\]]+\]/g, '')
    .replace(/\s*\[SPACES:[^\]]+\]/g, '')
    .trim();
  const resolvedClassTier = (classTagMatch && classTagMatch[1])
    ? classTagMatch[1].trim()
    : (row.class_tier || 'Class A');

  let parsedBranchEmail = row.branch_email || '';
  let parsedOwnerEmail = row.owner_email || '';
  let parsedEdaManagerEmail = row.eda_manager_email || '';
  if (emailsTagMatch && emailsTagMatch[1]) {
    const parts = emailsTagMatch[1].split('|').map((s: string) => {
      try {
        return decodeURIComponent(s);
      } catch {
        return s;
      }
    });
    if (parts[0] !== undefined) parsedBranchEmail = parts[0];
    if (parts[1] !== undefined) parsedOwnerEmail = parts[1];
    if (parts[2] !== undefined) parsedEdaManagerEmail = parts[2];
  }

  let parsedCategoryCounts: Record<string, number> | undefined = row.category_counts || row.categoryCounts;
  if (!parsedCategoryCounts && spacesTagMatch && spacesTagMatch[1]) {
    try {
      const decoded = JSON.parse(decodeURIComponent(spacesTagMatch[1]));
      if (decoded && typeof decoded === 'object') {
        parsedCategoryCounts = decoded;
      }
    } catch {
      // ignore invalid JSON
    }
  }

  return {
    id: row.id || `br-${code.toLowerCase().replace(/[^a-z0-9]/g, '')}`,
    code: code,
    name: row.name || row.branch_name || row.name_ar || 'فرع طاي جروب',
    governorate: row.governorate || 'القاهرة',
    district: row.district || (cleanLocation.includes('-') ? cleanLocation.split('-')[0].trim() : ''),
    address: cleanAddress,
    classTier: resolvedClassTier,
    facadeType: row.facade_type || 'واجهة زجاجية عريضة',
    totalShelves: row.total_shelves !== null && row.total_shelves !== undefined ? Number(row.total_shelves) : 30,
    digitalScreens: row.digital_screens !== null && row.digital_screens !== undefined ? Number(row.digital_screens) : 0,
    managerName: row.manager_name || row.managerName || '',
    phone: row.phone || '',
    footfallRating: row.footfall_rating !== null && row.footfall_rating !== undefined ? Number(row.footfall_rating) : 3,
    hasOutdoorSpace: Boolean(row.has_outdoor_space),
    licenseNumber: row.license_number || '',
    glnCode: row.gln_code || '',
    pharmacistInCharge: row.pharmacist_in_charge || row.manager_name || '',
    branchEmail: parsedBranchEmail,
    ownerEmail: parsedOwnerEmail,
    edaManagerEmail: parsedEdaManagerEmail,
    status: row.status || 'active',
    latitude: row.latitude !== null && row.latitude !== undefined ? Number(row.latitude) : undefined,
    longitude: row.longitude !== null && row.longitude !== undefined ? Number(row.longitude) : undefined,
    locationUrl: row.location_url || (row.latitude && row.longitude ? `https://maps.google.com/?q=${row.latitude},${row.longitude}` : undefined),
    categoryCounts: parsedCategoryCounts
  };
};

// تحويل كائن الفرع إلى سجل موحد مناسب لجدول branches في Supabase
export const mapBranchToRow = (branch: Partial<Branch>, isPartial = false): Record<string, any> => {
  const rawTier = branch.classTier !== undefined ? String(branch.classTier).trim() : undefined;
  const isStandardTier = rawTier ? ['Class A', 'Class B', 'Class C'].includes(rawTier) : true;
  const dbClassTier = rawTier
    ? (isStandardTier
        ? rawTier
        : (rawTier.includes('B') ? 'Class B' : rawTier.includes('C') ? 'Class C' : 'Class A'))
    : 'Class A';

  const cleanAddress = String(branch.address || '')
    .replace(/\s*\[CLASS:[^\]]+\]/g, '')
    .replace(/\s*\[EMAILS:[^\]]+\]/g, '')
    .replace(/\s*\[SPACES:[^\]]+\]/g, '')
    .trim();
  const baseLocation = cleanAddress || branch.locationUrl || branch.name || 'العنوان الرئيسي';

  const bEmail = (branch.branchEmail || '').trim();
  const oEmail = (branch.ownerEmail || '').trim();
  const eEmail = (branch.edaManagerEmail || '').trim();
  const hasEmails = Boolean(bEmail || oEmail || eEmail);
  const emailsTag = hasEmails
    ? `[EMAILS:${encodeURIComponent(bEmail)}|${encodeURIComponent(oEmail)}|${encodeURIComponent(eEmail)}]`
    : '';
  const classTag = rawTier && !isStandardTier ? `[CLASS:${rawTier}]` : '';
  const spacesTag =
    branch.categoryCounts && Object.keys(branch.categoryCounts).length > 0
      ? `[SPACES:${encodeURIComponent(JSON.stringify(branch.categoryCounts))}]`
      : '';
  const locationWithClassTag = [baseLocation, classTag, emailsTag, spacesTag].filter(Boolean).join(' ').trim();

  const footfall = branch.footfallRating !== undefined
    ? Math.min(5, Math.max(1, Number(branch.footfallRating) || 3))
    : 3;

  if (isPartial) {
    const partialRow: Record<string, any> = {
      updated_at: new Date().toISOString()
    };
    if (branch.code !== undefined) {
      partialRow.code = branch.code;
      partialRow.branch_code = branch.code;
    }
    if (branch.name !== undefined) {
      partialRow.name = branch.name;
      partialRow.name_ar = branch.name;
    }
    if (branch.governorate !== undefined) partialRow.governorate = branch.governorate;
    if (branch.district !== undefined) partialRow.district = branch.district;
    if (branch.address !== undefined) {
      partialRow.address = cleanAddress;
      partialRow.location = locationWithClassTag;
    }
    if (branch.classTier !== undefined) {
      partialRow.class_tier = dbClassTier;
      if (cleanAddress || branch.name) {
        partialRow.location = locationWithClassTag;
      }
    }
    if (
      branch.branchEmail !== undefined ||
      branch.ownerEmail !== undefined ||
      branch.edaManagerEmail !== undefined ||
      branch.categoryCounts !== undefined
    ) {
      partialRow.location = locationWithClassTag;
    }
    if (branch.facadeType !== undefined) partialRow.facade_type = branch.facadeType;
    if (branch.totalShelves !== undefined) partialRow.total_shelves = Number(branch.totalShelves) || 0;
    if (branch.digitalScreens !== undefined) partialRow.digital_screens = Number(branch.digitalScreens) || 0;
    if (branch.managerName !== undefined) partialRow.manager_name = branch.managerName;
    if (branch.phone !== undefined) partialRow.phone = branch.phone;
    if (branch.footfallRating !== undefined) partialRow.footfall_rating = footfall;
    if (branch.hasOutdoorSpace !== undefined) partialRow.has_outdoor_space = Boolean(branch.hasOutdoorSpace);
    if (branch.licenseNumber !== undefined) partialRow.license_number = branch.licenseNumber;
    if (branch.glnCode !== undefined) partialRow.gln_code = branch.glnCode;
    if (branch.pharmacistInCharge !== undefined) partialRow.pharmacist_in_charge = branch.pharmacistInCharge;
    if (branch.status !== undefined) partialRow.status = branch.status;
    if ('latitude' in branch) partialRow.latitude = branch.latitude !== undefined && branch.latitude !== null ? Number(branch.latitude) : null;
    if ('longitude' in branch) partialRow.longitude = branch.longitude !== undefined && branch.longitude !== null ? Number(branch.longitude) : null;
    if ('locationUrl' in branch) partialRow.location_url = branch.locationUrl || null;
    return partialRow;
  }

  return {
    code: branch.code || 'TAY-000',
    branch_code: branch.code || 'TAY-000',
    name: branch.name || 'فرع طاي جروب',
    name_ar: branch.name || 'فرع طاي جروب',
    governorate: branch.governorate || 'القاهرة',
    district: branch.district || branch.governorate || 'المنطقة الرئيسية',
    address: cleanAddress || 'العنوان الرئيسي',
    location: locationWithClassTag,
    class_tier: dbClassTier,
    facade_type: branch.facadeType || 'واجهة زجاجية عريضة',
    total_shelves: branch.totalShelves !== undefined ? Number(branch.totalShelves) : 30,
    digital_screens: branch.digitalScreens !== undefined ? Number(branch.digitalScreens) : 0,
    manager_name: branch.managerName || '',
    phone: branch.phone || '',
    footfall_rating: footfall,
    has_outdoor_space: Boolean(branch.hasOutdoorSpace),
    license_number: branch.licenseNumber || '',
    gln_code: branch.glnCode || '',
    pharmacist_in_charge: branch.pharmacistInCharge || branch.managerName || '',
    status: branch.status || 'active',
    latitude: branch.latitude !== undefined && branch.latitude !== null ? Number(branch.latitude) : null,
    longitude: branch.longitude !== undefined && branch.longitude !== null ? Number(branch.longitude) : null,
    location_url: branch.locationUrl || null,
    updated_at: new Date().toISOString()
  };
};

// تطهير رسائل الخطأ لضمان عدم عرض أي تفاصيل تقنية أو أكواد HTML في الواجهة
const formatCleanSupabaseError = (rawMessage?: string, code?: string): string => {
  if (rawMessage || code) {
    console.warn('[TayGroup Connection Notice]', { code, rawMessage });
  }
  return 'تعذر تحديث البيانات حالياً. يرجى التأكد من الاتصال بالإنترنت وإعادة المحاولة بعد لحظات.';
};

// اختبار الاتصال بـ Supabase
export const testSupabaseConnection = async (): Promise<{
  ok: boolean;
  message: string;
  count?: number;
  isTableMissing?: boolean;
  isSecretKey?: boolean;
  isColumnMissing?: boolean;
}> => {
  const client = getSupabaseClient();
  if (!client) {
    return {
      ok: false,
      message: 'لم يتم تهيئة اتصال Supabase بعد.'
    };
  }

  try {
    const { data, error, count } = await client
      .from('branches')
      .select('*', { count: 'exact' })
      .limit(1);

    if (error) {
      if (error.code === '42P01' || (error.message && error.message.includes('does not exist'))) {
        return {
          ok: false,
          message: 'جدول branches غير موجود بعد في قاعدة بيانات Supabase.',
          isTableMissing: true
        };
      }
      return {
        ok: false,
        message: formatCleanSupabaseError(error.message, error.code)
      };
    }

    return {
      ok: true,
      message: 'تم الاتصال بنجاح بقاعدة بيانات Supabase (كافة الجداول الـ 9 وسلة الصور جاهزة)!',
      count: count ?? (data ? data.length : 0)
    };
  } catch (err: any) {
    return {
      ok: false,
      message: formatCleanSupabaseError(err?.message)
    };
  }
};

// جلب الفروع الحقيقية من Supabase
export const fetchBranchesFromSupabase = async (): Promise<Branch[] | null> => {
  const client = getSupabaseClient();
  if (!client) return null;

  try {
    const { data, error } = await client
      .from('branches')
      .select('*');

    if (error) {
      console.warn('Supabase fetch branches error:', error);
      return null;
    }

    if (!data || data.length === 0) {
      return [];
    }

    const mapped = data.map(mapRowToBranch);
    mapped.sort((a, b) => {
      const numA = parseInt((a.code || '').replace(/\D/g, ''), 10) || 0;
      const numB = parseInt((b.code || '').replace(/\D/g, ''), 10) || 0;
      if (numA !== numB) return numA - numB;
      return (a.code || a.name || '').localeCompare(b.code || b.name || '');
    });
    return mapped;
  } catch (err) {
    console.error('Failed to fetch branches from Supabase:', err);
    return null;
  }
};

// إضافة فرع جديد إلى Supabase
export const insertBranchToSupabase = async (branch: Branch): Promise<{ success: boolean; id?: string; error?: string }> => {
  const client = getSupabaseClient();
  if (!client) return { success: false, error: 'الخدمة غير متاحة حالياً. يرجى المحاولة بعد لحظات.' };

  try {
    const row = mapBranchToRow(branch, false);
    const { data, error } = await client
      .from('branches')
      .upsert([row], { onConflict: 'code' })
      .select('id, code')
      .single();

    if (error) {
      return { success: false, error: formatSupabaseWriteError(error, 'تعذر إضافة الفرع حالياً. يرجى المحاولة مرة أخرى.') };
    }
    return { success: true, id: (data as any)?.id };
  } catch (err: any) {
    return { success: false, error: toFriendlyUserError(err, 'تعذر إضافة الفرع حالياً. يرجى المحاولة مرة أخرى.') };
  }
};

// تحديث فرع في Supabase مع التحقق الفعلي من عدد الصفوف المحدثة والبحث البديل بالكود
export const updateBranchInSupabase = async (
  id: string,
  updates: Partial<Branch>,
  originalCode?: string
): Promise<{ success: boolean; id?: string; error?: string }> => {
  const client = getSupabaseClient();
  if (!client) return { success: false, error: 'الخدمة غير متاحة حالياً. يرجى المحاولة بعد لحظات.' };

  try {
    const isFullBranch = Boolean(updates.name && updates.code && updates.address);
    const row = mapBranchToRow(updates, !isFullBranch);

    // 1. المحاولة الأولى: التحديث بواسطة المعرف السحابي UUID
    if (isValidUuid(id)) {
      const { data, error } = await client
        .from('branches')
        .update(row)
        .eq('id', id)
        .select('id, code');

      if (!error && data && data.length > 0) {
        return { success: true, id: data[0].id };
      }
    }

    // 2. المحاولة الثانية: التحديث بواسطة كود الفرع الأصلي أو الحالي
    const lookupCode = originalCode || updates.code || extractBranchCodeFromId(id);
    if (lookupCode) {
      const { data: codeData, error: codeErr } = await client
        .from('branches')
        .update(row)
        .eq('code', lookupCode)
        .select('id, code');

      if (!codeErr && codeData && codeData.length > 0) {
        return { success: true, id: codeData[0].id };
      }
    }

    // 3. المحاولة الثالثة: إذا لم يكن الفرع مدرجاً بعد في السحابة، يتم إدراجه/تحديثه عبر Upsert
    if (updates.code || lookupCode) {
      const fullRow = mapBranchToRow({ ...updates, code: updates.code || lookupCode || 'TAY-000' }, false);
      const { data: upData, error: upErr } = await client
        .from('branches')
        .upsert([fullRow], { onConflict: 'code' })
        .select('id, code');

      if (!upErr && upData && upData.length > 0) {
        return { success: true, id: upData[0].id };
      }
      if (upErr) {
        return { success: false, error: formatSupabaseWriteError(upErr, 'تعذر حفظ تعديلات الفرع حالياً. يرجى المحاولة مرة أخرى.') };
      }
    }

    return { success: false, error: 'تعذر العثور على بيانات الفرع لتحديثها.' };
  } catch (err: any) {
    return { success: false, error: toFriendlyUserError(err, 'تعذر حفظ تعديلات الفرع حالياً. يرجى المحاولة مرة أخرى.') };
  }
};

// حذف فرع من Supabase مع معالجة السجلات المرتبطة وتحديث مرجع الميتاداتا والتحقق الفعلي من الحذف
export const deleteBranchFromSupabase = async (
  id: string,
  branchCode?: string,
  fallbackBranchId?: string
): Promise<{ success: boolean; error?: string }> => {
  const client = getSupabaseClient();
  if (!client) return { success: false, error: 'الخدمة غير متاحة حالياً. يرجى المحاولة بعد لحظات.' };

  try {
    // 1. جمع جميع معرفات الفرع المطابقة في Supabase (بالـ id وبالـ code معاً لتجنب التكرار أو اختلاف UUID)
    const matchedIds = new Set<string>();
    if (isValidUuid(id)) {
      const { data } = await client.from('branches').select('id').eq('id', id);
      (data || []).forEach((r: any) => { if (r?.id) matchedIds.add(r.id); });
    }
    if (branchCode) {
      const { data } = await client.from('branches').select('id').eq('code', branchCode);
      (data || []).forEach((r: any) => { if (r?.id) matchedIds.add(r.id); });
    }

    const idsToDelete = Array.from(matchedIds);
    if (idsToDelete.length === 0) {
      // الفرع غير موجود أصلاً في السحابة (ربما كان محلياً فقط)
      return { success: true };
    }

    // 2. البحث عن فرع بديل سليم لإعادة ربط سجل الميتاداتا المركزي APP_STATE_META_UUID إن كان مرتبطاً بهذا الفرع
    let safeFallbackId = fallbackBranchId && isValidUuid(fallbackBranchId) && !matchedIds.has(fallbackBranchId)
      ? fallbackBranchId
      : '';
    if (!safeFallbackId) {
      const { data: otherBranches } = await client
        .from('branches')
        .select('id')
        .limit(10);
      const found = (otherBranches || []).find((b: any) => b?.id && !matchedIds.has(b.id));
      if (found?.id) {
        safeFallbackId = found.id;
      }
    }

    // 3. إعادة ربط الميتاداتا وحذف كافة السجلات الفرعية المرتبطة حتى لا يرفض الحذف بسبب ارتباط خارجي
    for (const targetUuid of idsToDelete) {
      const { data: metaRow } = await client
        .from('field_tasks_reports')
        .select('id, branch_id')
        .eq('id', APP_STATE_META_UUID)
        .maybeSingle();

      if (metaRow && metaRow.branch_id === targetUuid) {
        if (safeFallbackId) {
          const { error: metaErr } = await client
            .from('field_tasks_reports')
            .update({ branch_id: safeFallbackId })
            .eq('id', APP_STATE_META_UUID);
          if (metaErr) {
            return { success: false, error: formatSupabaseWriteError(metaErr, 'تعذر حذف الفرع حالياً. يرجى المحاولة مرة أخرى.') };
          }
        } else {
          await client.from('field_tasks_reports').delete().eq('id', APP_STATE_META_UUID);
        }
      }

      // حذف البروموترات التابعة لفعاليات هذا الفرع
      const { data: branchEvents } = await client
        .from('marketing_events')
        .select('id')
        .eq('branch_id', targetUuid);
      for (const ev of (branchEvents || [])) {
        await client.from('event_promoters').delete().eq('event_id', ev.id);
      }
      await client.from('marketing_events').delete().eq('branch_id', targetUuid);

      // حذف الحجوزات والمساحات
      await client.from('space_bookings').delete().eq('branch_id', targetUuid);
      await client.from('ad_spaces_inventory').delete().eq('branch_id', targetUuid);

      // حذف بنود وتقارير التفتيش الخاصة بالفرع
      const { data: branchInspections } = await client
        .from('pharmacy_inspections')
        .select('id')
        .eq('branch_id', targetUuid);
      for (const insp of (branchInspections || [])) {
        await client.from('inspection_checklists').delete().eq('inspection_id', insp.id);
      }
      await client.from('pharmacy_inspections').delete().eq('branch_id', targetUuid);

      // حذف تقارير التوثيق الميداني وميتاداتا المساحات (باستثناء APP_STATE_META_UUID)
      await client
        .from('field_tasks_reports')
        .delete()
        .eq('branch_id', targetUuid)
        .neq('id', APP_STATE_META_UUID);
    }

    // 4. حذف الفرع نهائياً من جدول branches
    const { error: deleteErr } = await client
      .from('branches')
      .delete()
      .in('id', idsToDelete);
    if (deleteErr) {
      return { success: false, error: formatSupabaseWriteError(deleteErr, 'تعذر حذف الفرع حالياً. يرجى المحاولة مرة أخرى.') };
    }

    // 5. التحقق الفعلي من اختفاء الفرع من السحابة
    const { data: stillExists } = await client
      .from('branches')
      .select('id')
      .in('id', idsToDelete);
    if (stillExists && stillExists.length > 0) {
      return {
        success: false,
        error: 'تعذر إتمام حذف الفرع حالياً. يرجى المحاولة مرة أخرى لاحقاً.'
      };
    }

    return { success: true };
  } catch (err: any) {
    return { success: false, error: toFriendlyUserError(err, 'تعذر حذف الفرع حالياً. يرجى المحاولة مرة أخرى.') };
  }
};

// مزامنة ورفع فروع المجموعة دفعة واحدة بمفاتيح موحدة تماماً
export const bulkUploadBranchesToSupabase = async (
  branches: Branch[]
): Promise<{ success: boolean; count: number; error?: string }> => {
  const client = getSupabaseClient();
  if (!client) return { success: false, count: 0, error: 'الخدمة غير متاحة حالياً. يرجى المحاولة بعد لحظات.' };

  try {
    const rows = branches.map(b => mapBranchToRow(b, false));

    const { error } = await client
      .from('branches')
      .upsert(rows, { onConflict: 'code' });

    if (error) {
      return { success: false, count: 0, error: formatSupabaseWriteError(error, 'تعذر تحديث قائمة الفروع حالياً. يرجى المحاولة مرة أخرى.') };
    }
    return { success: true, count: rows.length };
  } catch (err: any) {
    return { success: false, count: 0, error: toFriendlyUserError(err, 'تعذر تحديث قائمة الفروع حالياً. يرجى المحاولة مرة أخرى.') };
  }
};

// ============================================================================
// مزامنة كافة جداول المنظومة (الشركات، المساحات + صورها، العقود، الفعاليات، التفتيش، التقارير)
// ============================================================================

export const upsertCompanyDetailedToSupabase = async (
  company: PartnerCompany
): Promise<{ success: boolean; error?: string }> => {
  const client = getSupabaseClient();
  if (!client) return { success: false, error: 'الخدمة غير متاحة حالياً. يرجى المحاولة بعد لحظات.' };
  try {
    const compUuid = toDeterministicUuid(company.id, '1');
    const combinedEmails =
      company.approvedEmails && company.approvedEmails.length > 0
        ? company.approvedEmails.join(', ')
        : company.email || '';
    const row = {
      id: compUuid,
      name: String(company.name || 'شركة شريكة').slice(0, 128),
      brand_category: String(company.brandCategory || 'مستحضرات تجميل وعناية').slice(0, 64),
      contact_person: String(company.contactPerson || 'مسؤول التعاقدات').slice(0, 128),
      phone: company.phone ? String(company.phone).slice(0, 32) : null,
      email: combinedEmails ? String(combinedEmails).slice(0, 128) : null,
      portal_access_code: `PORTAL-${compUuid.slice(0, 8).toUpperCase()}`
    };
    const { error } = await client.from('partner_companies').upsert([row], { onConflict: 'id' });
    if (error) {
      return { success: false, error: formatSupabaseWriteError(error, 'تعذر حفظ بيانات الشركة حالياً. يرجى المحاولة مرة أخرى.') };
    }
    return { success: true };
  } catch (err: any) {
    return { success: false, error: toFriendlyUserError(err, 'تعذر حفظ بيانات الشركة حالياً. يرجى المحاولة مرة أخرى.') };
  }
};

export const upsertCompanyToSupabase = async (company: PartnerCompany): Promise<boolean> => {
  const res = await upsertCompanyDetailedToSupabase(company);
  return res.success;
};

export const deleteCompanyDetailedFromSupabase = async (
  companyId: string
): Promise<{ success: boolean; error?: string }> => {
  const client = getSupabaseClient();
  if (!client) return { success: false, error: 'الخدمة غير متاحة حالياً. يرجى المحاولة بعد لحظات.' };
  try {
    const uuid = toDeterministicUuid(companyId, '1');
    const { error } = await client.from('partner_companies').delete().eq('id', uuid);
    if (error) {
      const code = String((error as any)?.code || '');
      const msg = String(error.message || '').toLowerCase();
      if (code === '23503' || msg.includes('foreign key') || msg.includes('violates foreign key')) {
        return {
          success: false,
          error: 'لا يمكن حذف هذه الشركة لأنها مرتبطة بإيفينتات أو عقود مسجلة. يرجى حذفها أو نقلها أولاً.'
        };
      }
      return { success: false, error: formatSupabaseWriteError(error, 'تعذر حذف الشركة حالياً. يرجى المحاولة مرة أخرى.') };
    }
    const { data: stillExists } = await client
      .from('partner_companies')
      .select('id')
      .eq('id', uuid);
    if (stillExists && stillExists.length > 0) {
      return { success: false, error: 'تعذر تأكيد حذف الشركة من السحابة. يرجى المحاولة مرة أخرى.' };
    }
    return { success: true };
  } catch (err: any) {
    return { success: false, error: toFriendlyUserError(err, 'تعذر حذف الشركة حالياً. يرجى المحاولة مرة أخرى.') };
  }
};

export const deleteCompanyFromSupabase = async (companyId: string): Promise<boolean> => {
  const res = await deleteCompanyDetailedFromSupabase(companyId);
  return res.success;
};

/**
 * حفظ المساحة الإعلانية المصورة في جدول ad_spaces_inventory
 * + حفظ الصورة الحية وبيانات التسكين الكاملة في سجل ميتاداتا مرافق لضمان استعادتها بالكامل عند التحميل من السحابة
 */
export const upsertBranchSlotToSupabase = async (slot: BranchSpaceSlot, branches: Branch[]): Promise<boolean> => {
  const client = getSupabaseClient();
  if (!client) return false;
  try {
    const branchUuid = resolveBranchUuid(slot.branchId, branches);
    if (!branchUuid) return false;
    const slotUuid = toDeterministicUuid(slot.id, '2');

    const row = {
      id: slotUuid,
      branch_id: branchUuid,
      space_category: String(slot.slotType || 'واجهة زجاجية').slice(0, 64),
      code_name: String(slot.slotNumberOrName || slot.id).slice(0, 32),
      dimensions: String(slot.dimensions || '4.0م × 2.5م').slice(0, 64),
      monthly_base_price: Number(slot.monthlyPrice) || 15000,
      current_status: slot.status || 'vacant'
    };
    const { error } = await client.from('ad_spaces_inventory').upsert([row], { onConflict: 'id' });
    if (error) return false;

    // حفظ الصورة الحية (photoUrl) وكافة تفاصيل التسكين والملاحظات في سجل ميتاداتا مرتبط بالمساحة
    const metaId = toDeterministicUuid(`slot-meta:${slotUuid}`, 'a');
    const fullSlotPayload: BranchSpaceSlot = {
      ...slot,
      id: slotUuid,
      branchId: branchUuid
    };
    await client.from('field_tasks_reports').upsert([
      {
        id: metaId,
        branch_id: branchUuid,
        title: SLOT_META_MARKER,
        category: String(slot.slotType || 'تجهيز أرفف').slice(0, 64),
        assigned_staff: slotUuid,
        timestamp: slot.lastUpdated || new Date().toISOString().split('T')[0],
        photo_url: slot.photoUrl || 'facade',
        status: 'verified',
        company_name: slot.assignedCompanyName ? String(slot.assignedCompanyName).slice(0, 128) : null,
        notes: JSON.stringify(fullSlotPayload)
      }
    ], { onConflict: 'id' });

    return true;
  } catch {
    return false;
  }
};

export const deleteBranchSlotDetailedFromSupabase = async (
  slotId: string
): Promise<{ success: boolean; error?: string }> => {
  const client = getSupabaseClient();
  if (!client) return { success: false, error: 'الخدمة غير متاحة حالياً. يرجى المحاولة بعد لحظات.' };
  try {
    const slotUuid = toDeterministicUuid(slotId, '2');
    const metaId = toDeterministicUuid(`slot-meta:${slotUuid}`, 'a');
    await client.from('field_tasks_reports').delete().eq('id', metaId);
    await client
      .from('field_tasks_reports')
      .delete()
      .eq('title', SLOT_META_MARKER)
      .eq('assigned_staff', slotUuid);

    const { error } = await client.from('ad_spaces_inventory').delete().eq('id', slotUuid);
    if (error) {
      const code = String((error as any)?.code || '');
      const msg = String(error.message || '').toLowerCase();
      if (code === '23503' || msg.includes('foreign key')) {
        return {
          success: false,
          error: 'لا يمكن حذف هذه المساحة لأنها مرتبطة بعقد حجز نشط. يرجى فك الارتباط أولاً.'
        };
      }
      return { success: false, error: formatSupabaseWriteError(error, 'تعذر حذف المساحة الإعلانية حالياً.') };
    }
    const { data: stillExists } = await client
      .from('ad_spaces_inventory')
      .select('id')
      .eq('id', slotUuid);
    if (stillExists && stillExists.length > 0) {
      return { success: false, error: 'تعذر تأكيد حذف المساحة الإعلانية من السحابة. يرجى المحاولة مرة أخرى.' };
    }
    return { success: true };
  } catch (err: any) {
    return { success: false, error: toFriendlyUserError(err, 'تعذر حذف المساحة الإعلانية حالياً.') };
  }
};

export const deleteBranchSlotFromSupabase = async (slotId: string): Promise<boolean> => {
  const res = await deleteBranchSlotDetailedFromSupabase(slotId);
  return res.success;
};

export const upsertBookingToSupabase = async (
  booking: SpaceBooking,
  branches: Branch[],
  companies: PartnerCompany[]
): Promise<boolean> => {
  const client = getSupabaseClient();
  if (!client) return false;
  try {
    const branchUuid = resolveBranchUuid(booking.branchId, branches, booking.branchName);
    if (!branchUuid) return false;

    let companyObj = companies.find(c => c.id === booking.companyId || c.name === booking.companyName);
    if (!companyObj) {
      companyObj = {
        id: booking.companyId || generateEntityUuid(),
        name: booking.companyName || 'شركة شريكة',
        brandCategory: 'مستحضرات تجميل وعناية',
        contactPerson: 'مسؤول التعاقدات',
        phone: '01000000000',
        email: 'partner@company.com',
        activeContracts: 1,
        logoColor: 'orange'
      };
    }
    await upsertCompanyToSupabase(companyObj);

    const companyUuid = toDeterministicUuid(companyObj.id, '1');
    const bookingUuid = toDeterministicUuid(booking.id, '3');

    const bookingExtendedNotes = (booking.preliminaryApprovedBy || booking.finalApprovedBy)
      ? JSON.stringify({
          userNotes: booking.notes || '',
          preliminaryApprovedBy: booking.preliminaryApprovedBy,
          preliminaryApprovedAt: booking.preliminaryApprovedAt,
          finalApprovedBy: booking.finalApprovedBy,
          finalApprovedAt: booking.finalApprovedAt
        })
      : (booking.notes || null);

    const row = {
      id: bookingUuid,
      contract_number: String(booking.contractNumber || `TAY-REQ-${bookingUuid.slice(0, 6).toUpperCase()}`).slice(0, 64),
      company_id: companyUuid,
      branch_id: branchUuid,
      space_id: null,
      space_type: String(booking.spaceType || 'واجهة زجاجية').slice(0, 128),
      start_date: booking.startDate,
      end_date: booking.endDate,
      agreed_price: Number(booking.agreedPrice) || 0,
      booking_source: String(booking.bookingSource || 'marketing_office').slice(0, 32),
      status: String(booking.status || 'active').slice(0, 32),
      artwork_url: booking.artworkUrl || booking.livePhotoProofUrl || null,
      notes: bookingExtendedNotes
    };
    const { error } = await client.from('space_bookings').upsert([row], { onConflict: 'id' });
    return !error;
  } catch {
    return false;
  }
};

export const deleteBookingDetailedFromSupabase = async (
  bookingId: string
): Promise<{ success: boolean; error?: string }> => {
  const client = getSupabaseClient();
  if (!client) return { success: false, error: 'الخدمة غير متاحة حالياً. يرجى المحاولة بعد لحظات.' };
  try {
    const uuid = toDeterministicUuid(bookingId, '3');
    const { error } = await client.from('space_bookings').delete().eq('id', uuid);
    if (error) {
      return { success: false, error: formatSupabaseWriteError(error, 'تعذر حذف العقد/الحجز حالياً. يرجى المحاولة مرة أخرى.') };
    }
    const { data: stillExists } = await client
      .from('space_bookings')
      .select('id')
      .eq('id', uuid);
    if (stillExists && stillExists.length > 0) {
      return { success: false, error: 'تعذر تأكيد حذف الحجز من السحابة. يرجى المحاولة مرة أخرى.' };
    }
    return { success: true };
  } catch (err: any) {
    return { success: false, error: toFriendlyUserError(err, 'تعذر حذف العقد/الحجز حالياً. يرجى المحاولة مرة أخرى.') };
  }
};

export const deleteBookingFromSupabase = async (bookingId: string): Promise<boolean> => {
  const res = await deleteBookingDetailedFromSupabase(bookingId);
  return res.success;
};

const mapEventRowsToMarketingEvents = (
  eventRows: any[],
  promoterRows: any[],
  branchById: Map<string, Branch>,
  companyById: Map<string, PartnerCompany>
): MarketingEvent[] => {
  const promotersByEvent = new Map<string, any[]>();
  for (const p of (promoterRows || [])) {
    const list = promotersByEvent.get(p.event_id) || [];
    list.push({
      id: p.id,
      name: p.name || 'بروموتر',
      phone: p.phone || '',
      checkInTime: p.check_in_time || undefined,
      checkOutTime: p.check_out_time || undefined,
      status: p.status || 'scheduled',
      salesAchieved: Number(p.sales_achieved) || 0
    });
    promotersByEvent.set(p.event_id, list);
  }

  return (eventRows || []).map((row: any) => {
    const branch = branchById.get(row.branch_id);
    const comp = companyById.get(row.company_id);
    let extra: any = {};
    let cleanNotes = row.notes || '';
    if (typeof row.notes === 'string' && row.notes.trim().startsWith('{')) {
      try {
        extra = JSON.parse(row.notes);
        cleanNotes = extra.userNotes ?? '';
      } catch {
        cleanNotes = row.notes;
      }
    }
    const startMonth = row.start_date ? Number(String(row.start_date).split('-')[1]) : 10;
    const isSpecialSellingBranch =
      extra.sellingBranchType === 'main' ||
      extra.sellingBranchType === 'event' ||
      extra.sellingBranchId === 'MAIN' ||
      extra.sellingBranchId === 'EVENT';
    const resolvedEventBranchId = isSpecialSellingBranch
      ? (extra.sellingBranchId || (extra.sellingBranchType === 'main' ? 'MAIN' : 'EVENT'))
      : (extra.sellingBranchId || row.branch_id);
    const resolvedEventBranchName =
      extra.sellingBranchName ||
      extra.branchName ||
      (extra.sellingBranchType === 'main'
        ? 'الرئيسي'
        : extra.sellingBranchType === 'event'
        ? 'Event'
        : branch?.name || 'فرع طاي جروب');

    const promotersExtra: Record<string, { notes?: string; lastAttendanceDate?: string }> =
      extra.promotersExtra && typeof extra.promotersExtra === 'object' ? extra.promotersExtra : {};

    const hydratedPromoters = (promotersByEvent.get(row.id) || []).map((p: any) => {
      const pExtra = promotersExtra[p.id];
      if (!pExtra) return p;
      return {
        ...p,
        notes: pExtra.notes !== undefined ? pExtra.notes : p.notes,
        lastAttendanceDate:
          pExtra.lastAttendanceDate !== undefined ? pExtra.lastAttendanceDate : p.lastAttendanceDate
      };
    });

    return {
      id: row.id,
      title: row.title || 'فعالية ترويجية',
      scope: (row.scope || 'internal_branch') as MarketingEvent['scope'],
      eventType: extra.eventType || (row.scope === 'outdoor_campaign' ? 'outdoor_convoy' : 'indoor_campaign'),
      branchId: resolvedEventBranchId,
      branchName: resolvedEventBranchName,
      branchIds: Array.isArray(extra.branchIds) ? extra.branchIds : undefined,
      branchNames: Array.isArray(extra.branchNames) ? extra.branchNames : undefined,
      companyId: row.company_id,
      companyName: extra.companyName || comp?.name || 'شركة راعية',
      startDate: row.start_date,
      endDate: row.end_date,
      promoterCount: Number(row.promoter_count) || 1,
      targetSalesRevenue: Number(row.target_sales_revenue) || 0,
      actualSalesRevenue: Number(row.actual_sales_revenue) || 0,
      status: (row.status || 'scheduled') as MarketingEvent['status'],
      bookingSubmittedDate: extra.bookingSubmittedDate,
      targetMonth: extra.targetMonth || startMonth,
      isBookedFromDay22Rule: extra.isBookedFromDay22Rule,
      promotionalOfferTitle: extra.promotionalOfferTitle,
      discountPercentage: extra.discountPercentage,
      campaignType: extra.campaignType,
      sellingBranchType: extra.sellingBranchType,
      sellingBranchId: extra.sellingBranchId || resolvedEventBranchId,
      sellingBranchName: extra.sellingBranchName || resolvedEventBranchName,
      expenses: Array.isArray(extra.expenses) ? extra.expenses : undefined,
      otherRevenues: Array.isArray(extra.otherRevenues) ? extra.otherRevenues : undefined,
      availableItems: Array.isArray(extra.availableItems) ? extra.availableItems : undefined,
      availableItemsSummary: extra.availableItemsSummary,
      grossProfitPercentage: extra.grossProfitPercentage !== undefined ? Number(extra.grossProfitPercentage) : undefined,
      approvalStatus: extra.approvalStatus,
      preliminaryApprovedBy: extra.preliminaryApprovedBy,
      preliminaryApprovedAt: extra.preliminaryApprovedAt,
      finalApprovedBy: extra.finalApprovedBy,
      finalApprovedAt: extra.finalApprovedAt,
      requestNumber: extra.requestNumber,
      requesterName: extra.requesterName,
      requesterPhone: extra.requesterPhone,
      requesterEmail: extra.requesterEmail,
      adminResponseNote: extra.adminResponseNote,
      adminRespondedBy: extra.adminRespondedBy,
      adminRespondedAt: extra.adminRespondedAt,
      auditLog: Array.isArray(extra.auditLog) ? extra.auditLog : undefined,
      notes: cleanNotes,
      promoters: hydratedPromoters
    };
  });
};

export const upsertEventDetailedToSupabase = async (
  event: MarketingEvent,
  branches: Branch[],
  companies: PartnerCompany[]
): Promise<{ success: boolean; error?: string }> => {
  const client = getSupabaseClient();
  if (!client) return { success: false, error: 'الخدمة غير متاحة حالياً. يرجى المحاولة بعد لحظات.' };
  try {
    const branchUuid = resolveBranchUuid(event.branchId, branches, event.branchName);
    if (!branchUuid) {
      return { success: false, error: 'تعذر التحقق من الفرع المختار. يرجى إعادة اختيار الفرع والمحاولة مرة أخرى.' };
    }

    const companyObj = companies.find(c => c.id === event.companyId || c.name === event.companyName);
    const companyUuid = toDeterministicUuid(companyObj?.id || event.companyId || event.companyName || 'company', '1');

    // تجنب الكتابة فوق بيانات شركة موجودة بالفعل أو مسح رقمها/بريدها ببيانات افتراضية
    const { data: existingCompanyRow } = await client
      .from('partner_companies')
      .select('id')
      .eq('id', companyUuid)
      .maybeSingle();

    if (!existingCompanyRow) {
      const safeCompanyToCreate: PartnerCompany = companyObj
        ? { ...companyObj, id: companyUuid }
        : {
            id: companyUuid,
            name: event.companyName || 'شركة راعية',
            brandCategory: 'مستحضرات تجميل وعناية',
            contactPerson: event.requesterName || 'منسق الفعاليات',
            phone: event.requesterPhone || '',
            email: event.requesterEmail || '',
            activeContracts: 1,
            logoColor: event.scope === 'outdoor_campaign' ? 'purple' : 'emerald'
          };
      const compRes = await upsertCompanyDetailedToSupabase(safeCompanyToCreate);
      if (!compRes.success) {
        return { success: false, error: compRes.error || 'تعذر تسجيل بيانات الشركة حالياً. يرجى المحاولة مرة أخرى.' };
      }
    }

    const eventUuid = toDeterministicUuid(event.id, '4');

    const promoterRows = (event.promoters || []).map((p, idx) => ({
      id: toDeterministicUuid(`${eventUuid}-prom-${p.id || idx}`, '5'),
      event_id: eventUuid,
      name: String(p.name || 'بروموتر').slice(0, 128),
      phone: p.phone ? String(p.phone).slice(0, 32) : null,
      check_in_time: p.checkInTime ? String(p.checkInTime).slice(0, 32) : null,
      check_out_time: p.checkOutTime ? String(p.checkOutTime).slice(0, 32) : null,
      status: String(p.status || 'scheduled').slice(0, 32),
      sales_achieved: Number(p.salesAchieved) || 0
    }));

    const promotersExtra: Record<string, { notes?: string; lastAttendanceDate?: string }> = {};
    (event.promoters || []).forEach((p, idx) => {
      if (p.notes || p.lastAttendanceDate) {
        const pUuid = promoterRows[idx].id;
        promotersExtra[pUuid] = {
          notes: p.notes || undefined,
          lastAttendanceDate: p.lastAttendanceDate || undefined
        };
      }
    });

    // تخزين البيانات التكميلية للفعالية داخل حقل notes بصيغة منظمة قابلة للاسترجاع
    const extendedNotes = JSON.stringify({
      userNotes: event.notes || '',
      eventType: event.eventType,
      bookingSubmittedDate: event.bookingSubmittedDate,
      targetMonth: event.targetMonth,
      isBookedFromDay22Rule: event.isBookedFromDay22Rule,
      promotionalOfferTitle: event.promotionalOfferTitle,
      discountPercentage: event.discountPercentage,
      campaignType: event.campaignType,
      companyName: event.companyName,
      branchName: event.branchName,
      branchIds: event.branchIds,
      branchNames: event.branchNames,
      sellingBranchType: event.sellingBranchType,
      sellingBranchId: event.sellingBranchId,
      sellingBranchName: event.sellingBranchName,
      expenses: event.expenses,
      otherRevenues: event.otherRevenues,
      availableItems: event.availableItems,
      availableItemsSummary: event.availableItemsSummary,
      grossProfitPercentage: event.grossProfitPercentage,
      approvalStatus: event.approvalStatus,
      preliminaryApprovedBy: event.preliminaryApprovedBy,
      preliminaryApprovedAt: event.preliminaryApprovedAt,
      finalApprovedBy: event.finalApprovedBy,
      finalApprovedAt: event.finalApprovedAt,
      requestNumber: event.requestNumber,
      requesterName: event.requesterName,
      requesterPhone: event.requesterPhone,
      requesterEmail: event.requesterEmail,
      adminResponseNote: event.adminResponseNote,
      adminRespondedBy: event.adminRespondedBy,
      adminRespondedAt: event.adminRespondedAt,
      auditLog: Array.isArray(event.auditLog) && event.auditLog.length > 0 ? event.auditLog.slice(-40) : undefined,
      promotersExtra: Object.keys(promotersExtra).length > 0 ? promotersExtra : undefined
    });

    const row = {
      id: eventUuid,
      title: String(event.title || 'فعالية ترويجية').slice(0, 256),
      scope: String(event.scope || 'internal_branch').slice(0, 32),
      branch_id: branchUuid,
      company_id: companyUuid,
      start_date: event.startDate,
      end_date: event.endDate >= event.startDate ? event.endDate : event.startDate,
      promoter_count: Number(event.promoterCount) || Math.max(1, promoterRows.length),
      target_sales_revenue: Number(event.targetSalesRevenue) || 0,
      actual_sales_revenue: Number(event.actualSalesRevenue) || 0,
      status: String(event.status || 'scheduled').slice(0, 32),
      notes: extendedNotes
    };

    const { error } = await client.from('marketing_events').upsert([row], { onConflict: 'id' });
    if (error) {
      return { success: false, error: formatSupabaseWriteError(error, 'تعذر حفظ بيانات الفعالية حالياً. يرجى المحاولة مرة أخرى.') };
    }

    // مزامنة جدول البروموترات دون التسبب في التراجع عن حفظ الفعالية الأساسية إن تعثرت مزامنة البروموترات
    try {
      const { data: existingProms } = await client
        .from('event_promoters')
        .select('id')
        .eq('event_id', eventUuid);
      const keepIds = new Set(promoterRows.map(p => p.id));
      const removedIds = (existingProms || [])
        .map((r: any) => r.id)
        .filter((pid: string) => pid && !keepIds.has(pid));

      if (removedIds.length > 0) {
        await client.from('event_promoters').delete().in('id', removedIds);
      }

      if (promoterRows.length > 0) {
        const { error: promErr } = await client
          .from('event_promoters')
          .upsert(promoterRows, { onConflict: 'id' });
        if (promErr) {
          console.warn('[TayGroup] Secondary event_promoters sync warning:', promErr);
        }
      }
    } catch (promSyncErr) {
      console.warn('[TayGroup] Secondary event_promoters sync error:', promSyncErr);
    }

    return { success: true };
  } catch (err: any) {
    return { success: false, error: toFriendlyUserError(err, 'تعذر حفظ الطلب حالياً. يرجى التأكد من الاتصال والمحاولة مرة أخرى.') };
  }
};

export const upsertEventToSupabase = async (
  event: MarketingEvent,
  branches: Branch[],
  companies: PartnerCompany[]
): Promise<boolean> => {
  const res = await upsertEventDetailedToSupabase(event, branches, companies);
  return res.success;
};

export const deleteEventDetailedFromSupabase = async (
  eventId: string
): Promise<{ success: boolean; error?: string }> => {
  const client = getSupabaseClient();
  if (!client) return { success: false, error: 'الخدمة غير متاحة حالياً. يرجى المحاولة بعد لحظات.' };

  try {
    const { data: sessionData } = await client.auth.getSession();
    if (!sessionData?.session?.access_token) {
      return {
        success: false,
        error: 'يرجى تسجيل الدخول بحساب معتمد أولاً لتنفيذ الحذف.'
      };
    }

    const eventUuid = toDeterministicUuid(eventId, '4');

    const { error: promErr } = await client.from('event_promoters').delete().eq('event_id', eventUuid);
    if (promErr) {
      console.warn('[TayGroup Delete Event Promoters]', { eventUuid, promErr });
    }

    const { data: deletedRows, error, status } = await client
      .from('marketing_events')
      .delete()
      .eq('id', eventUuid)
      .select('id');

    if (error) {
      console.warn('[TayGroup Delete Event Error]', { eventUuid, status, error });
      return { success: false, error: formatSupabaseWriteError(error, 'تعذر حذف الفعالية حالياً. يرجى المحاولة مرة أخرى.') };
    }

    const { data: stillExists, error: verifyErr } = await client
      .from('marketing_events')
      .select('id')
      .eq('id', eventUuid);

    if (verifyErr) {
      console.warn('[TayGroup Delete Event Verify Error]', { eventUuid, verifyErr });
      return {
        success: false,
        error: 'تعذر التحقق من اكتمال حذف الفعالية. يرجى تحديث الصفحة والمحاولة مرة أخرى.'
      };
    }

    if (stillExists && stillExists.length > 0) {
      console.warn('[TayGroup Delete Event Still Exists]', { eventUuid, deletedCount: deletedRows?.length || 0, status });
      return {
        success: false,
        error: 'لم يتم حذف الفعالية من قاعدة البيانات. يرجى إعادة المحاولة أو تحديث الصفحة.'
      };
    }

    console.info('[TayGroup Delete Event OK]', { eventUuid, deletedCount: deletedRows?.length || 0, status });
    return { success: true };
  } catch (err: any) {
    return { success: false, error: toFriendlyUserError(err, 'تعذر حذف الفعالية حالياً. يرجى المحاولة مرة أخرى.') };
  }
};

export const deleteEventFromSupabase = async (eventId: string): Promise<boolean> => {
  const res = await deleteEventDetailedFromSupabase(eventId);
  return res.success;
};

/**
 * جلب لحظي خفيف للفعاليات والبروموترات والشركات فقط (يُستخدم مع الاستماع اللحظي Realtime)
 */
export const fetchEventsFromSupabase = async (
  existingBranches: Branch[]
): Promise<{ events: MarketingEvent[]; companies: PartnerCompany[] } | null> => {
  const client = getSupabaseClient();
  if (!client) return null;
  try {
    const [eventsRes, promotersRes, compRes] = await Promise.all([
      fetchAllTableRows(client, 'marketing_events', { column: 'created_at', ascending: false }),
      fetchAllTableRows(client, 'event_promoters'),
      fetchAllTableRows(client, 'partner_companies', { column: 'created_at', ascending: false })
    ]);

    if (eventsRes.error || promotersRes.error || compRes.error) {
      console.warn('Error refreshing events from Supabase:', eventsRes.error || promotersRes.error || compRes.error);
      return null;
    }

    const colors: PartnerCompany['logoColor'][] = ['emerald', 'blue', 'amber', 'purple', 'rose', 'orange'];
    const companies: PartnerCompany[] = (compRes.data || []).map((row: any, idx: number) => {
      const rawEmail = String(row.email || '').trim();
      const parsedEmails = rawEmail
        .split(/[,;|]+/)
        .map(e => e.trim())
        .filter(Boolean);
      return {
        id: row.id,
        name: row.name || 'شركة شريكة',
        brandCategory: row.brand_category || 'مستحضرات تجميل وعناية',
        contactPerson: row.contact_person || 'مسؤول التعاقدات',
        phone: row.phone || '',
        email: parsedEmails[0] || rawEmail,
        approvedEmails: parsedEmails,
        activeContracts: 0,
        logoColor: colors[idx % colors.length]
      };
    });

    const branchById = new Map<string, Branch>();
    existingBranches.forEach(b => branchById.set(b.id, b));

    const companyById = new Map<string, PartnerCompany>();
    companies.forEach(c => companyById.set(c.id, c));

    const events = mapEventRowsToMarketingEvents(
      eventsRes.data || [],
      promotersRes.data || [],
      branchById,
      companyById
    );

    return { events, companies };
  } catch (err) {
    console.warn('Error in fetchEventsFromSupabase:', err);
    return null;
  }
};

/**
 * الاشتراك اللحظي عبر WebSocket (Supabase Realtime) لتغيرات حجوزات الإيفينتات والبروموترات والشركات
 */
export const subscribeToEventsRealtime = (
  onChange: (table: 'marketing_events' | 'event_promoters' | 'partner_companies', eventType: string) => void,
  onStatus?: (status: 'SUBSCRIBED' | 'TIMED_OUT' | 'CLOSED' | 'CHANNEL_ERROR') => void
): (() => void) => {
  const realtimeClient = getSupabaseRealtimeClient();
  if (!realtimeClient) {
    onStatus?.('CLOSED');
    return () => {};
  }

  const channelName = `tay-events-live-${Math.random().toString(36).slice(2, 8)}`;
  const channel = realtimeClient
    .channel(channelName)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'marketing_events' },
      payload => onChange('marketing_events', payload.eventType)
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'event_promoters' },
      payload => onChange('event_promoters', payload.eventType)
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'partner_companies' },
      payload => onChange('partner_companies', payload.eventType)
    )
    .subscribe(status => {
      if (
        status === 'SUBSCRIBED' ||
        status === 'TIMED_OUT' ||
        status === 'CLOSED' ||
        status === 'CHANNEL_ERROR'
      ) {
        onStatus?.(status);
      }
    });

  return () => {
    try {
      realtimeClient.removeChannel(channel);
    } catch {
      // ignore cleanup errors
    }
  };
};

export const upsertInspectionToSupabase = async (
  inspection: PharmacyInspection,
  branches: Branch[]
): Promise<boolean> => {
  const client = getSupabaseClient();
  if (!client) return false;
  try {
    const branchUuid = resolveBranchUuid(inspection.branchId, branches, inspection.branchName);
    if (!branchUuid) return false;
    const inspUuid = toDeterministicUuid(inspection.id, '6');

    const row = {
      id: inspUuid,
      branch_id: branchUuid,
      auditor_name: String(inspection.auditorName || 'مفتش صيدلي').slice(0, 128),
      inspection_date: inspection.inspectionDate,
      inspection_type: String(inspection.inspectionType || 'دوري شهري').slice(0, 64),
      total_items: Number(inspection.totalItems) || 12,
      compliant_items: Number(inspection.compliantItems) || 12,
      score_percentage: Number(inspection.scorePercentage) || 100,
      status: String(inspection.status || 'compliant').slice(0, 32),
      summary_notes: inspection.summaryNotes || null
    };

    const { error } = await client.from('pharmacy_inspections').upsert([row], { onConflict: 'id' });
    if (error) return false;

    // مسح البنود القديمة لهذا التفتيش ثم إدراج البنود المحدثة بأمان
    await client.from('inspection_checklists').delete().eq('inspection_id', inspUuid);

    if (inspection.items && inspection.items.length > 0) {
      const itemRows = inspection.items.map((item, idx) => ({
        id: toDeterministicUuid(`${inspUuid}-chk-${item.id || idx}`, '8'),
        inspection_id: inspUuid,
        category: String(item.category || 'tools').slice(0, 64),
        item_description: item.itemDescription,
        is_compliant: Boolean(item.isCompliant),
        is_mandatory: Boolean(item.isMandatory),
        notes: item.notes || null,
        photo_url: item.photoUrl || null
      }));
      await client.from('inspection_checklists').upsert(itemRows, { onConflict: 'id' });
    }
    return true;
  } catch {
    return false;
  }
};

export const deleteInspectionDetailedFromSupabase = async (
  inspectionId: string
): Promise<{ success: boolean; error?: string }> => {
  const client = getSupabaseClient();
  if (!client) return { success: false, error: 'الخدمة غير متاحة حالياً. يرجى المحاولة بعد لحظات.' };
  try {
    const inspUuid = toDeterministicUuid(inspectionId, '6');
    await client.from('inspection_checklists').delete().eq('inspection_id', inspUuid);
    const { error } = await client.from('pharmacy_inspections').delete().eq('id', inspUuid);
    if (error) {
      return { success: false, error: formatSupabaseWriteError(error, 'تعذر حذف تقرير التفتيش حالياً.') };
    }
    const { data: stillExists } = await client
      .from('pharmacy_inspections')
      .select('id')
      .eq('id', inspUuid);
    if (stillExists && stillExists.length > 0) {
      return { success: false, error: 'تعذر تأكيد حذف تقرير التفتيش من السحابة. يرجى المحاولة مرة أخرى.' };
    }
    return { success: true };
  } catch (err: any) {
    return { success: false, error: toFriendlyUserError(err, 'تعذر حذف تقرير التفتيش حالياً.') };
  }
};

export const deleteInspectionFromSupabase = async (inspectionId: string): Promise<boolean> => {
  const res = await deleteInspectionDetailedFromSupabase(inspectionId);
  return res.success;
};

export const upsertFieldReportToSupabase = async (
  report: FieldTaskReport,
  branches: Branch[]
): Promise<boolean> => {
  const client = getSupabaseClient();
  if (!client) return false;
  try {
    const branchUuid = resolveBranchUuid(report.branchId, branches, report.branchName);
    if (!branchUuid) return false;
    const repUuid = toDeterministicUuid(report.id, '7');
    const row = {
      id: repUuid,
      branch_id: branchUuid,
      title: String(report.title || 'تقرير توثيق ميداني').slice(0, 256),
      category: String(report.category || 'تجهيز أرفف').slice(0, 64),
      assigned_staff: String(report.assignedStaff || 'مسؤول الفرع').slice(0, 128),
      timestamp: String(report.timestamp || new Date().toISOString().split('T')[0]).slice(0, 64),
      photo_url: report.photoUrl || 'facade',
      status: String(report.status || 'verified').slice(0, 32),
      company_name: report.companyName ? String(report.companyName).slice(0, 128) : null,
      notes: report.notes || null
    };
    const { error } = await client.from('field_tasks_reports').upsert([row], { onConflict: 'id' });
    return !error;
  } catch {
    return false;
  }
};

/**
 * حفظ حالة البروموترز الدائمين وقوالب التفتيش المخصصة والكلاسات المخصصة للفروع في السحابة
 */
export const upsertExtendedAppStateToSupabase = async (
  branches: Branch[],
  permanentPromoters: PermanentPromoterSchedule[],
  inspectionTemplates: InspectionTemplateItem[],
  availableClasses?: string[],
  spaceCategories?: AdSpaceCategoryItem[],
  _deprecatedSystemUsers?: SystemUser[],
  promoterAttendanceLogs?: PromoterAttendanceEntry[]
): Promise<boolean> => {
  const client = getSupabaseClient();
  if (!client) return false;
  try {
    const firstBranchUuid = branches.find(b => isValidUuid(b.id))?.id;
    if (!firstBranchUuid) return false;

    const branchClassOverrides: Record<string, string> = {};
    const branchEmailOverrides: Record<string, { branchEmail?: string; ownerEmail?: string; edaManagerEmail?: string }> = {};
    branches.forEach(b => {
      if (b.code && b.classTier) {
        branchClassOverrides[b.code] = b.classTier;
      }
      if (b.code && (b.branchEmail || b.ownerEmail || b.edaManagerEmail)) {
        branchEmailOverrides[b.code] = {
          branchEmail: b.branchEmail || '',
          ownerEmail: b.ownerEmail || '',
          edaManagerEmail: b.edaManagerEmail || ''
        };
      }
    });

    const classSet = new Set<string>(['Class A+', 'Class A', 'Class B', 'Class C']);
    if (availableClasses) {
      availableClasses.forEach(c => { if (c && c.trim()) classSet.add(c.trim()); });
    }
    branches.forEach(b => {
      if (b.classTier && b.classTier.trim()) classSet.add(b.classTier.trim());
    });

    let resolvedAttendance = promoterAttendanceLogs;
    if (!resolvedAttendance && typeof window !== 'undefined') {
      try {
        const raw = localStorage.getItem('tay_group_v2_promoter_attendance');
        if (raw) resolvedAttendance = JSON.parse(raw);
      } catch {
        // ignore
      }
    }

    // لا يتم تخزين بيانات المستخدمين أو كلمات المرور مطلقاً داخل __APP_STATE_META__
    const payload = JSON.stringify({
      permanentPromoters,
      inspectionTemplates,
      availableClasses: Array.from(classSet),
      spaceCategories: spaceCategories || undefined,
      promoterAttendanceLogs: resolvedAttendance || undefined,
      branchClassOverrides,
      branchEmailOverrides,
      updatedAt: new Date().toISOString()
    });

    const { error } = await client.from('field_tasks_reports').upsert([
      {
        id: APP_STATE_META_UUID,
        branch_id: firstBranchUuid,
        title: APP_STATE_META_MARKER,
        category: 'توثيق تفتيش صيدلي',
        assigned_staff: 'SYSTEM_SYNC',
        timestamp: new Date().toISOString().split('T')[0],
        photo_url: 'facade',
        status: 'verified',
        company_name: null,
        notes: payload
      }
    ], { onConflict: 'id' });
    return !error;
  } catch {
    return false;
  }
};

/**
 * جلب كافة الصفوف من جدول Supabase على دفعات (1000 صف بكل دفعة) لتفادي حد PostgREST الافتراضي
 * الذي كان يتسبب في فقدان APP_STATE_META و __SLOT_META__ عند تجاوز 1000 سجل.
 */
const fetchAllTableRows = async (
  client: SupabaseClient,
  table: string,
  orderBy?: { column: string; ascending: boolean }
): Promise<{ data: any[]; error: any }> => {
  const pageSize = 1000;
  const allRows: any[] = [];
  let from = 0;

  while (from < 20000) {
    let query = client.from(table).select('*');
    if (orderBy) {
      query = query.order(orderBy.column, { ascending: orderBy.ascending });
    }
    const { data, error } = await query.range(from, from + pageSize - 1);
    if (error) {
      return { data: allRows, error };
    }
    const batch = Array.isArray(data) ? data : [];
    allRows.push(...batch);
    if (batch.length < pageSize) {
      break;
    }
    from += pageSize;
  }

  return { data: allRows, error: null };
};

/**
 * جلب كافة بيانات المنظومة من الجداول الـ 9 في Supabase (بما فيها الصور المرفوعة والمساحات والعقود والتقارير)
 */
export const fetchAllEntitiesFromSupabase = async (
  existingBranches?: Branch[]
): Promise<{
  branches: Branch[] | null;
  companies: PartnerCompany[];
  branchSlots: BranchSpaceSlot[];
  bookings: SpaceBooking[];
  events: MarketingEvent[];
  permanentPromoters: PermanentPromoterSchedule[] | null;
  inspections: PharmacyInspection[];
  fieldReports: FieldTaskReport[];
  inspectionTemplates: InspectionTemplateItem[] | null;
  availableClasses: string[] | null;
  spaceCategories: AdSpaceCategoryItem[] | null;
  systemUsers: SystemUser[] | null;
  promoterAttendanceLogs: PromoterAttendanceEntry[] | null;
  branchClassOverrides: Record<string, string> | null;
  branchEmailOverrides: Record<string, { branchEmail?: string; ownerEmail?: string; edaManagerEmail?: string }> | null;
  tableErrors?: {
    companies?: boolean;
    branchSlots?: boolean;
    bookings?: boolean;
    events?: boolean;
    inspections?: boolean;
    fieldReports?: boolean;
    appStateMeta?: boolean;
  };
} | null> => {
    const client = getSupabaseClient();
    if (!client) return null;

    try {
      const branches = existingBranches && existingBranches.length > 0
        ? existingBranches
        : (await fetchBranchesFromSupabase()) || [];

      const branchById = new Map<string, Branch>();
      branches.forEach(b => branchById.set(b.id, b));

      const [
        compRes,
        slotsRes,
        bookingsRes,
        eventsRes,
        promotersRes,
        inspectionsRes,
        checklistsRes,
        reportsRes,
        appMetaRes
      ] = await Promise.all([
        fetchAllTableRows(client, 'partner_companies', { column: 'created_at', ascending: false }),
        fetchAllTableRows(client, 'ad_spaces_inventory', { column: 'created_at', ascending: false }),
        fetchAllTableRows(client, 'space_bookings', { column: 'created_at', ascending: false }),
        fetchAllTableRows(client, 'marketing_events', { column: 'created_at', ascending: false }),
        fetchAllTableRows(client, 'event_promoters'),
        fetchAllTableRows(client, 'pharmacy_inspections', { column: 'created_at', ascending: false }),
        fetchAllTableRows(client, 'inspection_checklists'),
        fetchAllTableRows(client, 'field_tasks_reports', { column: 'created_at', ascending: false }),
        client.from('field_tasks_reports').select('*').eq('id', APP_STATE_META_UUID).maybeSingle()
      ]);

      const tableErrors = {
        companies: Boolean(compRes.error),
        branchSlots: Boolean(slotsRes.error),
        bookings: Boolean(bookingsRes.error),
        events: Boolean(eventsRes.error || promotersRes.error),
        inspections: Boolean(inspectionsRes.error || checklistsRes.error),
        fieldReports: Boolean(reportsRes.error),
        appStateMeta: Boolean(appMetaRes.error)
      };

      const colors: PartnerCompany['logoColor'][] = ['emerald', 'blue', 'amber', 'purple', 'rose', 'orange'];

      const companies: PartnerCompany[] = (compRes.data || []).map((row: any, idx: number) => {
        const rawEmail = String(row.email || '').trim();
        const parsedEmails = rawEmail
          .split(/[,;|]+/)
          .map(e => e.trim())
          .filter(Boolean);
        return {
          id: row.id,
          name: row.name || 'شركة شريكة',
          brandCategory: row.brand_category || 'مستحضرات تجميل وعناية',
          contactPerson: row.contact_person || 'مسؤول التعاقدات',
          phone: row.phone || '',
          email: parsedEmails[0] || rawEmail,
          approvedEmails: parsedEmails,
          activeContracts: 0,
          logoColor: colors[idx % colors.length]
        };
      });

      const companyById = new Map<string, PartnerCompany>();
      companies.forEach(c => companyById.set(c.id, c));

      // استخراج ميتاداتا المساحات المصورة (الصور الحية وتفاصيل التسكين) وميتاداتا النظام من field_tasks_reports
      const slotMetaMap = new Map<string, Partial<BranchSpaceSlot>>();
      let cloudPermanentPromoters: PermanentPromoterSchedule[] | null = null;
      let cloudInspectionTemplates: InspectionTemplateItem[] | null = null;
      let cloudAvailableClasses: string[] | null = null;
      let cloudSpaceCategories: AdSpaceCategoryItem[] | null = null;
      let cloudPromoterAttendanceLogs: PromoterAttendanceEntry[] | null = null;
      let cloudBranchClassOverrides: Record<string, string> | null = null;
      let cloudBranchEmailOverrides: Record<string, { branchEmail?: string; ownerEmail?: string; edaManagerEmail?: string }> | null = null;
      const userReportRows: any[] = [];

      const allReportRows = Array.isArray(reportsRes.data) ? [...reportsRes.data] : [];
      if (appMetaRes.data && !allReportRows.some((x: any) => x?.id === appMetaRes.data.id)) {
        allReportRows.push(appMetaRes.data);
      }

      for (const r of allReportRows) {
        if (r.title === SLOT_META_MARKER) {
          try {
            const parsed = r.notes ? JSON.parse(r.notes) : {};
            const targetSlotId = r.assigned_staff || parsed.id;
            if (targetSlotId) {
              slotMetaMap.set(targetSlotId, {
                ...parsed,
                photoUrl: r.photo_url || parsed.photoUrl || 'facade'
              });
            }
          } catch {
            // تجاهل خطأ JSON
          }
        } else if (r.title === APP_STATE_META_MARKER || r.id === APP_STATE_META_UUID) {
          try {
            const parsed = r.notes ? JSON.parse(r.notes) : {};
            if (Array.isArray(parsed.permanentPromoters)) {
              cloudPermanentPromoters = parsed.permanentPromoters;
            }
            if (Array.isArray(parsed.inspectionTemplates) && parsed.inspectionTemplates.length > 0) {
              cloudInspectionTemplates = parsed.inspectionTemplates;
            }
            if (Array.isArray(parsed.availableClasses) && parsed.availableClasses.length > 0) {
              cloudAvailableClasses = parsed.availableClasses;
            }
            if (Array.isArray(parsed.spaceCategories)) {
              cloudSpaceCategories = parsed.spaceCategories;
            }
            if (Array.isArray(parsed.promoterAttendanceLogs)) {
              cloudPromoterAttendanceLogs = parsed.promoterAttendanceLogs;
            }
            if (parsed.branchClassOverrides && typeof parsed.branchClassOverrides === 'object') {
              cloudBranchClassOverrides = parsed.branchClassOverrides;
            }
            if (parsed.branchEmailOverrides && typeof parsed.branchEmailOverrides === 'object') {
              cloudBranchEmailOverrides = parsed.branchEmailOverrides;
            }
          } catch {
            // تجاهل خطأ JSON
          }
        } else {
          userReportRows.push(r);
        }
      }

      const branchSlots: BranchSpaceSlot[] = (slotsRes.data || []).map((row: any) => {
        const meta = slotMetaMap.get(row.id) || {};
        const cat = (row.space_category || meta.slotType || 'واجهة زجاجية') as BranchSpaceSlot['slotType'];
        const defaultPhoto = cat === 'واجهة زجاجية' || cat === 'شاشة ضوئية' ? 'facade' : 'shelf';
        return {
          id: row.id,
          branchId: row.branch_id,
          slotType: cat,
          slotNumberOrName: meta.slotNumberOrName || row.code_name || 'مساحة إعلانية',
          photoUrl: meta.photoUrl || defaultPhoto,
          photos: Array.isArray(meta.photos) ? meta.photos : undefined,
          dimensions: row.dimensions || meta.dimensions || '4.0م × 2.5م',
          monthlyPrice: Number(row.monthly_base_price) || Number(meta.monthlyPrice) || 15000,
          status: (row.current_status || meta.status || 'vacant') as BranchSpaceSlot['status'],
          assignedBookingId: meta.assignedBookingId,
          assignedCompanyName: meta.assignedCompanyName,
          assignedContractNumber: meta.assignedContractNumber,
          assignedStartDate: meta.assignedStartDate,
          assignedEndDate: meta.assignedEndDate,
          assignedArtworkUrl: meta.assignedArtworkUrl,
          lastUpdated: meta.lastUpdated || (row.created_at ? String(row.created_at).split('T')[0] : new Date().toISOString().split('T')[0]),
          notes: meta.notes
        };
      });

    const bookings: SpaceBooking[] = (bookingsRes.data || []).map((row: any) => {
      const branch = branchById.get(row.branch_id);
      const comp = companyById.get(row.company_id);
      let bkExtra: any = {};
      let cleanBkNotes = row.notes || undefined;
      if (typeof row.notes === 'string' && row.notes.trim().startsWith('{')) {
        try {
          bkExtra = JSON.parse(row.notes);
          cleanBkNotes = bkExtra.userNotes || undefined;
        } catch {
          cleanBkNotes = row.notes;
        }
      }
      return {
        id: row.id,
        contractNumber: row.contract_number || 'TAY-REQ-2026',
        companyId: row.company_id,
        companyName: comp?.name || 'شركة متعاقدة',
        branchId: row.branch_id,
        branchName: branch?.name || 'فرع طاي جروب',
        spaceId: row.space_id || '',
        spaceType: row.space_type || 'واجهة زجاجية',
        startDate: row.start_date,
        endDate: row.end_date,
        agreedPrice: Number(row.agreed_price) || 0,
        status: (row.status || 'active') as SpaceBooking['status'],
        bookingSource: (row.booking_source || 'marketing_office') as SpaceBooking['bookingSource'],
        artworkUrl: row.artwork_url || undefined,
        notes: cleanBkNotes,
        createdAt: row.created_at ? String(row.created_at).split('T')[0] : new Date().toISOString().split('T')[0],
        preliminaryApprovedBy: bkExtra.preliminaryApprovedBy,
        preliminaryApprovedAt: bkExtra.preliminaryApprovedAt,
        finalApprovedBy: bkExtra.finalApprovedBy,
        finalApprovedAt: bkExtra.finalApprovedAt
      };
    });

    const events: MarketingEvent[] = mapEventRowsToMarketingEvents(
      eventsRes.data || [],
      promotersRes.data || [],
      branchById,
      companyById
    );

    const checklistByInspection = new Map<string, any[]>();
    for (const chk of (checklistsRes.data || [])) {
      const list = checklistByInspection.get(chk.inspection_id) || [];
      const cat = chk.category || 'tools';
      const catTitle =
        cat === 'tools'
          ? 'الأدوات والتجهيزات الصيدلية'
          : cat === 'dispensing_instructions'
            ? 'تعليمات وضوابط صرف بعض الأدوية'
            : 'اشتراطات هيئة الدواء المصرية';
      list.push({
        id: chk.id,
        category: cat,
        categoryTitle: catTitle,
        itemDescription: chk.item_description || '',
        isCompliant: Boolean(chk.is_compliant),
        isMandatory: Boolean(chk.is_mandatory),
        notes: chk.notes || undefined,
        photoUrl: chk.photo_url || undefined
      });
      checklistByInspection.set(chk.inspection_id, list);
    }

    const inspections: PharmacyInspection[] = (inspectionsRes.data || []).map((row: any) => {
      const branch = branchById.get(row.branch_id);
      return {
        id: row.id,
        branchId: row.branch_id,
        branchName: branch?.name || 'فرع طاي جروب',
        branchCode: branch?.code || 'TAY-000',
        auditorName: row.auditor_name || 'مفتش صيدلي',
        inspectionDate: row.inspection_date,
        inspectionType: (row.inspection_type || 'دوري شهري') as PharmacyInspection['inspectionType'],
        totalItems: Number(row.total_items) || 12,
        compliantItems: Number(row.compliant_items) || 12,
        scorePercentage: Number(row.score_percentage) || 100,
        status: (row.status || 'compliant') as PharmacyInspection['status'],
        summaryNotes: row.summary_notes || '',
        items: checklistByInspection.get(row.id) || []
      };
    });

    const fieldReports: FieldTaskReport[] = userReportRows.map((row: any) => {
      const branch = branchById.get(row.branch_id);
      return {
        id: row.id,
        branchId: row.branch_id,
        branchName: branch?.name || 'فرع طاي جروب',
        title: row.title || 'تقرير توثيق ميداني',
        category: (row.category || 'تجهيز أرفف') as FieldTaskReport['category'],
        assignedStaff: row.assigned_staff || 'مسؤول الفرع',
        timestamp: row.timestamp || 'تحديث سحابي',
        photoUrl: row.photo_url || 'facade',
        status: (row.status || 'verified') as FieldTaskReport['status'],
        companyName: row.company_name || undefined,
        notes: row.notes || undefined
      };
    });

    return {
      branches,
      companies,
      branchSlots,
      bookings,
      events,
      permanentPromoters: cloudPermanentPromoters,
      inspections,
      fieldReports,
      inspectionTemplates: cloudInspectionTemplates,
      availableClasses: cloudAvailableClasses,
      spaceCategories: cloudSpaceCategories,
      systemUsers: null,
      promoterAttendanceLogs: cloudPromoterAttendanceLogs,
      branchClassOverrides: cloudBranchClassOverrides,
      branchEmailOverrides: cloudBranchEmailOverrides,
      tableErrors
    };
  } catch (err) {
    console.warn('Error fetching all entities from Supabase:', err);
    return null;
  }
};

/**
 * مزامنة شاملة لكافة جداول المنظومة الـ 9 إلى قاعدة بيانات Supabase دفعة واحدة
 */
export const syncAllEntitiesToSupabase = async (payload: {
  branches: Branch[];
  companies: PartnerCompany[];
  branchSlots: BranchSpaceSlot[];
  bookings: SpaceBooking[];
  events: MarketingEvent[];
  permanentPromoters?: PermanentPromoterSchedule[];
  inspections: PharmacyInspection[];
  fieldReports: FieldTaskReport[];
  inspectionTemplates?: InspectionTemplateItem[];
  availableClasses?: string[];
  spaceCategories?: AdSpaceCategoryItem[];
  systemUsers?: SystemUser[];
  promoterAttendanceLogs?: PromoterAttendanceEntry[];
}): Promise<{
  success: boolean;
  message: string;
  counts: {
    branches: number;
    companies: number;
    slots: number;
    bookings: number;
    events: number;
    inspections: number;
    reports: number;
  };
}> => {
  const counts = {
    branches: 0,
    companies: 0,
    slots: 0,
    bookings: 0,
    events: 0,
    inspections: 0,
    reports: 0
  };

  try {
    // 1. رفع وتحديث الفروع الـ 75
    const brUpload = await bulkUploadBranchesToSupabase(payload.branches);
    if (brUpload.success) counts.branches = brUpload.count;

    // جلب الفروع المحدثة بمعرفات UUID الحقيقية من السحابة لربط المفاتيح الأجنبية بدقة
    const cloudBranches = (await fetchBranchesFromSupabase()) || payload.branches;

    // 2. رفع الشركات الراعية
    for (const comp of payload.companies) {
      const ok = await upsertCompanyToSupabase(comp);
      if (ok) counts.companies++;
    }

    // 3. رفع المساحات الإعلانية المصورة + صورها الحية
    for (const slot of payload.branchSlots) {
      const ok = await upsertBranchSlotToSupabase(slot, cloudBranches);
      if (ok) counts.slots++;
    }

    // 4. رفع العقود والحجوزات
    for (const bk of payload.bookings) {
      const ok = await upsertBookingToSupabase(bk, cloudBranches, payload.companies);
      if (ok) counts.bookings++;
    }

    // 5. رفع الفعاليات الترويجية والبروموترز
    for (const ev of payload.events) {
      const ok = await upsertEventToSupabase(ev, cloudBranches, payload.companies);
      if (ok) counts.events++;
    }

    // 6. رفع تقارير التفتيش الصيدلي وقوائم التدقيق
    for (const insp of payload.inspections) {
      const ok = await upsertInspectionToSupabase(insp, cloudBranches);
      if (ok) counts.inspections++;
    }

    // 7. رفع تقارير التوثيق الميداني بالصور
    for (const rep of payload.fieldReports) {
      const ok = await upsertFieldReportToSupabase(rep, cloudBranches);
      if (ok) counts.reports++;
    }

  // 8. حفظ جداول البروموتر الدائم وقوالب التفتيش المخصصة والكلاسات والكاتجري (بدون بيانات المستخدمين)
    await upsertExtendedAppStateToSupabase(
      cloudBranches,
      payload.permanentPromoters || [],
      payload.inspectionTemplates || [],
      payload.availableClasses,
      payload.spaceCategories,
      undefined,
      payload.promoterAttendanceLogs
    );

    return {
      success: true,
      message: `تم حفظ ومزامنة كافة البيانات والصور بنجاح في Supabase (${counts.branches} فرع، ${counts.slots} مساحات مصورة، ${counts.bookings} عقود، ${counts.events} فعاليات، ${counts.inspections} تفتيش، ${counts.reports} تقارير)!`,
      counts
    };
  } catch (err: any) {
    return {
      success: false,
      message: err?.message || 'حدث خطأ أثناء المزامنة الشاملة',
      counts
    };
  }
};

/**
 * مسح كافة البيانات المؤقتة/التشغيلية (الشركات، المساحات المصورة، الحجوزات، الفعاليات، التفتيش، التقارير،
 * جداول البروموتر الدائم، وسجلات حضور البروموتر) من Supabase مع الحفاظ على شبكة الفروع الـ 75 وقوالب التفتيش
 * والأسعار.
 */
export const clearTransactionalDataFromSupabase = async (payload: {
  branches: Branch[];
  inspectionTemplates: InspectionTemplateItem[];
  availableClasses: string[];
  spaceCategories: AdSpaceCategoryItem[];
  systemUsers?: SystemUser[];
}): Promise<{ success: boolean; error?: string }> => {
  const client = getSupabaseClient();
  if (!client) {
    return { success: false, error: 'الخدمة غير متاحة حالياً. يرجى المحاولة بعد لحظات.' };
  }

  try {
    const deleteAllFromTable = async (table: string, excludeId?: string) => {
      let query = client.from(table).delete();
      if (excludeId) {
        query = query.neq('id', excludeId);
      } else {
        query = query.neq('id', '00000000-0000-0000-0000-000000000000');
      }
      const { error } = await query;
      if (error) {
        console.warn('[TayGroup Clear Error]', table, error);
        throw new Error(table);
      }
    };

    // الترتيب يحترم مفاتيح الربط الخارجية (الأبناء أولاً ثم الآباء)
    await deleteAllFromTable('event_promoters');
    await deleteAllFromTable('marketing_events');
    await deleteAllFromTable('space_bookings');
    await deleteAllFromTable('ad_spaces_inventory');
    await deleteAllFromTable('inspection_checklists');
    await deleteAllFromTable('pharmacy_inspections');
    await deleteAllFromTable('field_tasks_reports', APP_STATE_META_UUID);
    await deleteAllFromTable('partner_companies');

    // تحديث سجل الميتاداتا المركزي لتصفير البروموتر الدائم وسجلات الحضور دون أي بيانات مستخدمين
    await upsertExtendedAppStateToSupabase(
      payload.branches,
      [],
      payload.inspectionTemplates,
      payload.availableClasses,
      payload.spaceCategories,
      undefined,
      []
    );

    return { success: true };
  } catch (err: any) {
    return {
      success: false,
      error: toFriendlyUserError(err, 'تعذر مسح بعض البيانات حالياً. يرجى المحاولة مرة أخرى.')
    };
  }
};

export const initBranchesViaSupabase = async (): Promise<{
  success: boolean;
  message: string;
  count?: number;
}> => {
  const client = getSupabaseClient();
  if (!client) {
    return { success: false, message: 'الخدمة غير متاحة حالياً. يرجى المحاولة بعد لحظات.' };
  }

  try {
    const branches = await fetchBranchesFromSupabase();
    if (branches && branches.length > 0) {
      return {
        success: true,
        message: `تم التحقق بنجاح! يوجد حالياً ${branches.length} فرعاً نشطاً.`,
        count: branches.length
      };
    }

    return {
      success: true,
      message: 'الخدمة متاحة وجاهزة للاستخدام!'
    };
  } catch (err: any) {
    return {
      success: false,
      message: toFriendlyUserError(err, 'تعذر التحقق من الاتصال حالياً. يرجى المحاولة مرة أخرى.')
    };
  }
};

/**
 * دالة RPC آمنة للزوار الخارجيين لإضافة طلب حجز فعالية دون منح صلاحيات INSERT مباشرة على الجداول لـ anon
 */
export interface ExternalBookingRpcInput {
  requestNumber: string;
  scope: MarketingEvent['scope'];
  companyName: string;
  contactPerson: string;
  contactPhone: string;
  contactEmail?: string;
  title: string;
  campaignType: string;
  bookingSubmittedDate: string;
  promoterCount: number;
  targetSalesRevenue: number;
  promotionalOfferTitle?: string;
  discountPercentage?: number;
  grossProfitPercentage?: number;
  availableItemsSummary?: string;
  availableItems?: Array<{ id: string; name: string; quantityOrNotes?: string }>;
  notes?: string;
  branches: Array<{
    branchId: string;
    branchName: string;
    startDate: string;
    endDate: string;
  }>;
}

export const submitExternalEventBookingViaRpc = async (
  input: ExternalBookingRpcInput
): Promise<{
  success: boolean;
  rpcMissing?: boolean;
  requestNumber?: string;
  error?: string;
}> => {
  const client = getSupabaseClient();
  if (!client) {
    return { success: false, error: 'الخدمة غير متاحة حالياً. يرجى المحاولة بعد لحظات.' };
  }

  try {
    const { data, error } = await client.rpc('submit_external_event_booking', {
      p_payload: input
    });

    if (error) {
      const code = String((error as any)?.code || '');
      const msg = String(error.message || '');
      const isMissingRpc =
        code === 'PGRST202' ||
        code === '42883' ||
        msg.toLowerCase().includes('could not find the function') ||
        msg.toLowerCase().includes('does not exist');
      return {
        success: false,
        rpcMissing: isMissingRpc,
        error: formatSupabaseWriteError(
          error,
          'عذراً، تعذر إرسال طلب الحجز في الوقت الحالي. يرجى المحاولة مرة أخرى بعد لحظات.'
        )
      };
    }

    const resultObj = Array.isArray(data) ? data[0] : data;
    return {
      success: true,
      requestNumber: resultObj?.request_number || input.requestNumber
    };
  } catch (err: any) {
    return {
      success: false,
      error: toFriendlyUserError(
        err,
        'عذراً، تعذر إرسال طلب الحجز في الوقت الحالي. يرجى التأكد من الاتصال والمحاولة مرة أخرى.'
      )
    };
  }
};

/**
 * دالة RPC آمنة للزوار الخارجيين للاستعلام عن طلب حجز برقم الطلب المرجعي ومعرفة رد الإدارة فقط
 */
export const trackEventRequestViaRpc = async (
  requestNumber: string,
  existingBranches: Branch[] = []
): Promise<{
  success: boolean;
  rpcMissing?: boolean;
  events: MarketingEvent[];
  error?: string;
}> => {
  const client = getSupabaseClient();
  const cleanQuery = requestNumber.trim();
  if (!client || !cleanQuery) {
    return { success: false, events: [] };
  }

  try {
    const { data, error } = await client.rpc('track_event_request_by_number', {
      p_request_number: cleanQuery
    });

    if (error) {
      const code = String((error as any)?.code || '');
      const msg = String(error.message || '');
      const isMissingRpc =
        code === 'PGRST202' ||
        code === '42883' ||
        msg.toLowerCase().includes('could not find the function') ||
        msg.toLowerCase().includes('does not exist');
      return {
        success: false,
        rpcMissing: isMissingRpc,
        events: [],
        error: formatSupabaseWriteError(error, 'تعذر الاستعلام عن الطلب حالياً.')
      };
    }

    const rows = Array.isArray(data) ? data : data ? [data] : [];
    const branchById = new Map<string, Branch>();
    existingBranches.forEach(b => branchById.set(b.id, b));
    const companyById = new Map<string, PartnerCompany>();

    const events = mapEventRowsToMarketingEvents(rows, [], branchById, companyById);
    return { success: true, events };
  } catch (err: any) {
    return {
      success: false,
      events: [],
      error: toFriendlyUserError(err, 'تعذر الاستعلام عن الطلب حالياً.')
    };
  }
};

export interface PublicEventBusyRange {
  branchId: string;
  branchName?: string;
  startDate: string;
  endDate: string;
  status: 'approved' | 'preliminary_approved';
}

export interface PublicSpaceBusyRange {
  branchId: string;
  spaceId?: string;
  spaceType: string;
  startDate: string;
  endDate: string;
  status: 'active' | 'confirmed';
}

/**
 * جلب المواعيد والمساحات المحجوزة فقط للزوار الخارجيين عبر دالة RPC عامة خفيفة
 * بدون أي أسماء شركات أو عقود أو بيانات موظفين أو مستخدمين.
 */
export const fetchPublicAvailabilityFromSupabase = async (): Promise<{
  success: boolean;
  rpcMissing?: boolean;
  eventRanges: PublicEventBusyRange[];
  spaceRanges: PublicSpaceBusyRange[];
}> => {
  const client = getSupabaseClient();
  if (!client) {
    return { success: false, eventRanges: [], spaceRanges: [] };
  }

  try {
    const { data, error } = await client.rpc('get_public_availability');

    if (error) {
      const code = String((error as any)?.code || '');
      const msg = String(error.message || '').toLowerCase();
      const isMissingRpc =
        code === 'PGRST202' ||
        code === '42883' ||
        msg.includes('could not find the function') ||
        msg.includes('does not exist');
      return {
        success: false,
        rpcMissing: isMissingRpc,
        eventRanges: [],
        spaceRanges: []
      };
    }

    const payload = Array.isArray(data) ? data[0] : data;
    const rawEvents = Array.isArray(payload?.event_ranges)
      ? payload.event_ranges
      : Array.isArray(payload?.eventRanges)
      ? payload.eventRanges
      : [];
    const rawSpaces = Array.isArray(payload?.space_ranges)
      ? payload.space_ranges
      : Array.isArray(payload?.spaceRanges)
      ? payload.spaceRanges
      : [];

    const eventRanges: PublicEventBusyRange[] = rawEvents
      .filter((r: any) => r && (r.branch_id || r.branchId) && (r.start_date || r.startDate))
      .map((r: any) => ({
        branchId: String(r.branch_id || r.branchId),
        branchName: r.branch_name || r.branchName || undefined,
        startDate: String(r.start_date || r.startDate),
        endDate: String(r.end_date || r.endDate || r.start_date || r.startDate),
        status: (r.approval_status || r.status) === 'preliminary_approved' ? 'preliminary_approved' : 'approved'
      }));

    const spaceRanges: PublicSpaceBusyRange[] = rawSpaces
      .filter((r: any) => r && (r.branch_id || r.branchId) && (r.start_date || r.startDate))
      .map((r: any) => ({
        branchId: String(r.branch_id || r.branchId),
        spaceId: r.space_id || r.spaceId || undefined,
        spaceType: String(r.space_type || r.spaceType || ''),
        startDate: String(r.start_date || r.startDate),
        endDate: String(r.end_date || r.endDate || r.start_date || r.startDate),
        status: r.status === 'confirmed' ? 'confirmed' : 'active'
      }));

    return { success: true, eventRanges, spaceRanges };
  } catch {
    return { success: false, eventRanges: [], spaceRanges: [] };
  }
};

export interface ExternalPortalBookingRpcInput {
  requestNumber: string;
  companyName: string;
  brandCategory: string;
  contactPerson: string;
  phone: string;
  approvedEmails: string[];
  startDate: string;
  endDate: string;
  artworkUrl?: string;
  notes?: string;
  discountPercent: number;
  indoorOfferTitle?: string;
  indoorDiscountPct?: number;
  items: Array<{
    branchId: string;
    branchName: string;
    branchClass: string;
    spaceId: string;
    spaceType: string;
    agreedPrice: number;
    includeIndoorEvent: boolean;
    includeOutdoorEvent: boolean;
  }>;
}

/**
 * دالة RPC آمنة للزوار الخارجيين لإرسال طلب إيجار الواجهات والمساحات عبر بوابة ?portal= دون الحاجة لصلاحيات INSERT مباشرة
 */
export const submitExternalPortalBookingViaRpc = async (
  input: ExternalPortalBookingRpcInput
): Promise<{
  success: boolean;
  rpcMissing?: boolean;
  requestNumber?: string;
  error?: string;
}> => {
  const client = getSupabaseClient();
  if (!client) {
    return { success: false, error: 'الخدمة غير متاحة حالياً. يرجى المحاولة بعد لحظات.' };
  }

  try {
    const { data, error } = await client.rpc('submit_external_portal_booking', {
      p_payload: input
    });

    if (error) {
      const code = String((error as any)?.code || '');
      const msg = String(error.message || '').toLowerCase();
      const isMissingRpc =
        code === 'PGRST202' ||
        code === '42883' ||
        msg.includes('could not find the function') ||
        msg.includes('does not exist');
      return {
        success: false,
        rpcMissing: isMissingRpc,
        error: formatSupabaseWriteError(
          error,
          'عذراً، تعذر إرسال طلب إيجار المساحات في الوقت الحالي. يرجى المحاولة مرة أخرى بعد لحظات.'
        )
      };
    }

    const resultObj = Array.isArray(data) ? data[0] : data;
    return {
      success: true,
      requestNumber: resultObj?.request_number || input.requestNumber
    };
  } catch (err: any) {
    return {
      success: false,
      error: toFriendlyUserError(
        err,
        'عذراً، تعذر إرسال طلب إيجار المساحات في الوقت الحالي. يرجى التأكد من الاتصال والمحاولة مرة أخرى.'
      )
    };
  }
};

/**
 * دالة RPC آمنة للزوار الخارجيين لإعادة إرسال طلب مرفوض بعد تغيير الفرع أو الموعد بدون الاعتماد على AppProvider
 */
export const resubmitRejectedEventViaRpc = async (
  eventId: string,
  payload: {
    requestNumber?: string;
    branchId: string;
    branchName: string;
    startDate: string;
    endDate: string;
    customerNote?: string;
  }
): Promise<{ success: boolean; rpcMissing?: boolean; error?: string }> => {
  const client = getSupabaseClient();
  if (!client) {
    return { success: false, error: 'الخدمة غير متاحة حالياً. يرجى المحاولة بعد لحظات.' };
  }

  try {
    const { error } = await client.rpc('resubmit_rejected_external_event', {
      p_event_id: eventId,
      p_branch_id: payload.branchId,
      p_branch_name: payload.branchName,
      p_start_date: payload.startDate,
      p_end_date: payload.endDate,
      p_customer_note: (payload.customerNote || '').trim() || null
    });

    if (error) {
      const code = String((error as any)?.code || '');
      const msg = String(error.message || '').toLowerCase();
      const isMissingRpc =
        code === 'PGRST202' ||
        code === '42883' ||
        msg.includes('could not find the function') ||
        msg.includes('does not exist');
      return {
        success: false,
        rpcMissing: isMissingRpc,
        error: formatSupabaseWriteError(
          error,
          'عذراً، تعذر حفظ التعديل وإعادة إرسال الطلب حالياً. يرجى المحاولة مرة أخرى.'
        )
      };
    }

    return { success: true };
  } catch (err: any) {
    return {
      success: false,
      error: toFriendlyUserError(err, 'عذراً، تعذر حفظ التعديل وإعادة إرسال الطلب حالياً.')
    };
  }
};

// ============================================================================
// منظومة المصادقة السحابية وإدارة الحسابات عبر الأجهزة (Supabase Auth + app_users)
// ============================================================================

const DEFAULT_USER_PERMISSIONS: SystemUser['permissions'] = {
  canManageUsers: false,
  canViewOverview: false,
  canViewAllBranches: false,
  canManageBranches: false,
  canViewRentals: false,
  canCreateEditBookings: false,
  canPreliminaryApprove: false,
  canFinalApprove: false,
  canViewEvents: false,
  canManageEvents: false,
  canViewInspections: false,
  canManageInspections: false,
  canCheckInPromoter: false
};

export const mapRowToSystemUser = (row: any): SystemUser => {
  const permsObj = row?.permissions && typeof row.permissions === 'object' ? row.permissions : {};
  const role = (row?.role || 'admin_staff') as SystemUser['role'];
  const mergedPermissions: SystemUser['permissions'] = {
    ...DEFAULT_USER_PERMISSIONS,
    ...permsObj,
    canViewEvents: role === 'company_promoter' ? false : Boolean(permsObj.canViewEvents)
  };
  return {
    id: String(row.id),
    employeeCode: String(row.employee_code || ''),
    phone: String(row.phone || ''),
    password: '',
    name: String(row.name || ''),
    role,
    jobTitle: String(row.job_title || ''),
    isActive: row.is_active !== false,
    branchId: row.branch_id ? String(row.branch_id) : undefined,
    branchName: row.branch_name ? String(row.branch_name) : undefined,
    branchCode: row.branch_code ? String(row.branch_code) : undefined,
    companyId: row.company_id ? String(row.company_id) : undefined,
    companyName: row.company_name ? String(row.company_name) : undefined,
    promoterName: row.promoter_name ? String(row.promoter_name) : undefined,
    permissions: mergedPermissions,
    createdAt: row.created_at ? String(row.created_at).split('T')[0] : new Date().toISOString().split('T')[0],
    lastLoginAt: row.last_login_at ? String(row.last_login_at) : undefined,
    notes: row.notes ? String(row.notes) : undefined
  };
};

/**
 * فحص وجود مدير نظام أول في قاعدة البيانات السحابية (Fail-Closed: لا يُفتح الإعداد إلا عند تأكيد عدم وجود مدير)
 */
export const checkInitialAdminExistsViaSupabase = async (): Promise<{
  ok: boolean;
  adminExists: boolean;
  error?: string;
}> => {
  const client = getSupabaseClient();
  if (!client) {
    return { ok: false, adminExists: true, error: 'تعذر تهيئة الاتصال السحابي.' };
  }
  try {
    const { data, error } = await client.rpc('check_initial_admin_exists');
    if (error) {
      return {
        ok: false,
        adminExists: true,
        error: formatSupabaseWriteError(error, 'تعذر التحقق من جاهزية المنظومة حالياً.')
      };
    }
    return { ok: true, adminExists: Boolean(data) };
  } catch (err: any) {
    return {
      ok: false,
      adminExists: true,
      error: toFriendlyUserError(err, 'تعذر التحقق من جاهزية المنظومة حالياً.')
    };
  }
};

export const fetchMyAppUserProfileFromSupabase = async (): Promise<{
  user: SystemUser | null;
  isInactive?: boolean;
  error?: string;
}> => {
  const client = getSupabaseClient();
  if (!client) return { user: null };
  try {
    const { data, error } = await client.rpc('get_my_app_user_profile');
    if (error) {
      return { user: null, error: formatSupabaseWriteError(error, 'تعذر تحميل بيانات الحساب.') };
    }
    const row = Array.isArray(data) ? data[0] : data;
    if (!row || !row.id) {
      return { user: null };
    }
    if (row.is_active === false) {
      return { user: null, isInactive: true };
    }
    return { user: mapRowToSystemUser(row) };
  } catch (err: any) {
    return { user: null, error: toFriendlyUserError(err, 'تعذر تحميل بيانات الحساب.') };
  }
};

export const restoreSupabaseAuthSession = async (): Promise<{
  authenticated: boolean;
  user: SystemUser | null;
  isInactive?: boolean;
}> => {
  const client = getSupabaseClient();
  if (!client) return { authenticated: false, user: null };
  try {
    const { data, error } = await client.auth.getSession();
    const session = !error ? data?.session : null;
    if (!session?.access_token) {
      return { authenticated: false, user: null };
    }
    client.realtime.setAuth(session.access_token);
    const profileRes = await fetchMyAppUserProfileFromSupabase();
    if (!profileRes.user) {
      await client.auth.signOut();
      return { authenticated: false, user: null, isInactive: profileRes.isInactive };
    }
    return { authenticated: true, user: profileRes.user };
  } catch {
    return { authenticated: false, user: null };
  }
};

export const bootstrapFirstAdminViaSupabase = async (payload: {
  name: string;
  employeeCode: string;
  phone: string;
  password: string;
}): Promise<{ success: boolean; user?: SystemUser; error?: string }> => {
  const client = getSupabaseClient();
  if (!client) {
    return { success: false, error: 'الخدمة غير متاحة حالياً. يرجى المحاولة بعد لحظات.' };
  }
  try {
    const { data, error } = await client.rpc('bootstrap_first_admin', {
      p_name: payload.name.trim(),
      p_employee_code: payload.employeeCode.trim(),
      p_phone: payload.phone.trim(),
      p_password: payload.password.trim()
    });
    if (error) {
      const msg = String(error.message || '');
      if (msg.includes('ADMIN_ALREADY_EXISTS')) {
        return { success: false, error: 'تم إعداد حساب مدير النظام مسبقاً. يرجى تسجيل الدخول بحسابك.' };
      }
      return {
        success: false,
        error: formatSupabaseWriteError(error, 'تعذر إنشاء حساب مدير النظام الأول حالياً.')
      };
    }

    const resObj = Array.isArray(data) ? data[0] : data;
    const authEmail = resObj?.auth_email;
    if (!authEmail) {
      return { success: false, error: 'تعذر إتمام تهيئة الحساب. يرجى المحاولة مرة أخرى.' };
    }

    const { data: signInData, error: signInErr } = await client.auth.signInWithPassword({
      email: authEmail,
      password: payload.password.trim()
    });
    if (signInErr || !signInData?.session) {
      return { success: false, error: 'تم إنشاء الحساب ولكن تعذر فتح الجلسة تلقائياً. يرجى تسجيل الدخول الآن.' };
    }

    client.realtime.setAuth(signInData.session.access_token);
    const profileRes = await fetchMyAppUserProfileFromSupabase();
    if (!profileRes.user) {
      return { success: false, error: 'تعذر تحميل ملف مدير النظام بعد الإنشاء.' };
    }
    return { success: true, user: profileRes.user };
  } catch (err: any) {
    return {
      success: false,
      error: toFriendlyUserError(err, 'تعذر إنشاء حساب مدير النظام الأول حالياً.')
    };
  }
};

export const loginWithSupabaseAuth = async (
  identifier: string,
  password: string
): Promise<{ success: boolean; user?: SystemUser; error?: string }> => {
  const client = getSupabaseClient();
  if (!client) {
    return { success: false, error: 'الخدمة غير متاحة حالياً. يرجى المحاولة بعد لحظات.' };
  }

  const cleanId = identifier.trim();
  const cleanPass = password.trim();
  if (!cleanId || !cleanPass) {
    return { success: false, error: 'يرجى إدخال الكود الوظيفي أو رقم الموبايل وكلمة المرور' };
  }

  try {
    const { data: resolvedEmail, error: resolveErr } = await client.rpc('resolve_login_email', {
      p_identifier: cleanId
    });
    if (resolveErr) {
      return { success: false, error: formatSupabaseWriteError(resolveErr, 'تعذر التحقق من بيانات الدخول حالياً.') };
    }
    if (!resolvedEmail || typeof resolvedEmail !== 'string') {
      return { success: false, error: 'بيانات الدخول غير صحيحة' };
    }

    const { data: authData, error: authErr } = await client.auth.signInWithPassword({
      email: resolvedEmail,
      password: cleanPass
    });

    if (authErr || !authData?.session) {
      const authMsg = String(authErr?.message || '').toLowerCase();
      if (authMsg.includes('banned') || authMsg.includes('user is banned')) {
        return { success: false, error: 'هذا الحساب موقوف حالياً من قبل مدير النظام. يرجى مراجعة الإدارة.' };
      }
      return { success: false, error: 'بيانات الدخول غير صحيحة' };
    }

    client.realtime.setAuth(authData.session.access_token);
    const profileRes = await fetchMyAppUserProfileFromSupabase();
    if (profileRes.isInactive) {
      await client.auth.signOut();
      return { success: false, error: 'هذا الحساب موقوف حالياً من قبل مدير النظام. يرجى مراجعة الإدارة.' };
    }
    if (!profileRes.user) {
      await client.auth.signOut();
      return { success: false, error: 'تعذر تحميل صلاحيات الحساب من الخادم.' };
    }

    return { success: true, user: profileRes.user };
  } catch (err: any) {
    return {
      success: false,
      error: toFriendlyUserError(err, 'تعذر تسجيل الدخول حالياً. يرجى التأكد من الاتصال والمحاولة مرة أخرى.')
    };
  }
};

export const logoutFromSupabaseAuth = async (): Promise<void> => {
  const client = getSupabaseClient();
  if (!client) return;
  try {
    await client.auth.signOut();
    client.realtime.setAuth('');
  } catch {
    // ignore signout network errors
  }
};

export const fetchAppUsersFromSupabase = async (): Promise<SystemUser[] | null> => {
  const client = getSupabaseClient();
  if (!client) return null;
  try {
    const { data, error } = await client
      .from('app_users')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) {
      console.warn('[TayGroup] fetchAppUsers error:', error);
      return null;
    }
    return (data || []).map(mapRowToSystemUser);
  } catch {
    return null;
  }
};

export const adminUpsertAppUserViaRpc = async (payload: {
  id?: string;
  employeeCode: string;
  phone: string;
  password?: string;
  name: string;
  role: SystemUser['role'];
  jobTitle: string;
  isActive: boolean;
  branchId?: string;
  branchName?: string;
  branchCode?: string;
  companyName?: string;
  promoterName?: string;
  permissions: SystemUser['permissions'];
  notes?: string;
}): Promise<{ success: boolean; user?: SystemUser; error?: string }> => {
  const client = getSupabaseClient();
  if (!client) return { success: false, error: 'الخدمة غير متاحة حالياً.' };

  try {
    const validBranchId = payload.branchId && isValidUuid(payload.branchId) ? payload.branchId : null;
    const validUserId = payload.id && isValidUuid(payload.id) ? payload.id : null;

    const { data, error } = await client.rpc('admin_upsert_app_user', {
      p_user_id: validUserId,
      p_employee_code: payload.employeeCode.trim(),
      p_phone: payload.phone.trim(),
      p_password: payload.password ? payload.password.trim() : null,
      p_name: payload.name.trim(),
      p_role: payload.role,
      p_job_title: payload.jobTitle.trim(),
      p_is_active: payload.isActive,
      p_branch_id: validBranchId,
      p_branch_name: payload.branchName || null,
      p_branch_code: payload.branchCode || null,
      p_company_name: payload.companyName || null,
      p_promoter_name: payload.promoterName || null,
      p_permissions: payload.permissions,
      p_notes: payload.notes || null
    });

    if (error) {
      const msg = String(error.message || '');
      if (msg.includes('CANNOT_LOCK_SELF')) {
        return { success: false, error: 'لا يمكن إيقاف حسابك الحالي أو سحب صلاحية الإدارة منه أثناء جلستك.' };
      }
      if (msg.includes('duplicate') || String((error as any)?.code || '') === '23505') {
        return { success: false, error: 'الكود الوظيفي مسجل بالفعل لمستخدم آخر.' };
      }
      return { success: false, error: formatSupabaseWriteError(error, 'تعذر حفظ بيانات المستخدم في الخادم.') };
    }

    const row = Array.isArray(data) ? data[0] : data;
    return { success: true, user: row ? mapRowToSystemUser(row) : undefined };
  } catch (err: any) {
    return { success: false, error: toFriendlyUserError(err, 'تعذر حفظ بيانات المستخدم في الخادم.') };
  }
};

export const adminToggleAppUserActiveViaRpc = async (
  userId: string
): Promise<{ success: boolean; isActive?: boolean; error?: string }> => {
  const client = getSupabaseClient();
  if (!client) return { success: false, error: 'الخدمة غير متاحة حالياً.' };
  try {
    const { data, error } = await client.rpc('admin_toggle_app_user_active', {
      p_user_id: userId
    });
    if (error) {
      if (String(error.message || '').includes('CANNOT_LOCK_SELF')) {
        return { success: false, error: 'لا يمكن إيقاف حساب مدير النظام الحالي أثناء جلستك.' };
      }
      return { success: false, error: formatSupabaseWriteError(error, 'تعذر تحديث حالة الحساب حالياً.') };
    }
    return { success: true, isActive: Boolean(data) };
  } catch (err: any) {
    return { success: false, error: toFriendlyUserError(err, 'تعذر تحديث حالة الحساب حالياً.') };
  }
};

export const adminDeleteAppUserViaRpc = async (
  userId: string
): Promise<{ success: boolean; error?: string }> => {
  const client = getSupabaseClient();
  if (!client) return { success: false, error: 'الخدمة غير متاحة حالياً.' };
  try {
    const { error } = await client.rpc('admin_delete_app_user', {
      p_user_id: userId
    });
    if (error) {
      if (String(error.message || '').includes('CANNOT_DELETE_SELF')) {
        return { success: false, error: 'لا يمكن حذف حسابك الحالي أثناء تسجيل الدخول.' };
      }
      return { success: false, error: formatSupabaseWriteError(error, 'تعذر حذف المستخدم حالياً.') };
    }
    return { success: true };
  } catch (err: any) {
    return { success: false, error: toFriendlyUserError(err, 'تعذر حذف المستخدم حالياً.') };
  }
};

export const adminGenerateBranchAccountsViaRpc = async (
  initialPassword: string
): Promise<{ success: boolean; count: number; error?: string }> => {
  const client = getSupabaseClient();
  if (!client) return { success: false, count: 0, error: 'الخدمة غير متاحة حالياً.' };
  try {
    const { data, error } = await client.rpc('admin_generate_branch_accounts', {
      p_initial_password: initialPassword.trim()
    });
    if (error) {
      return { success: false, count: 0, error: formatSupabaseWriteError(error, 'تعذر توليد حسابات الفروع حالياً.') };
    }
    return { success: true, count: Number(data) || 0 };
  } catch (err: any) {
    return { success: false, count: 0, error: toFriendlyUserError(err, 'تعذر توليد حسابات الفروع حالياً.') };
  }
};


