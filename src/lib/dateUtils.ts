const CAIRO_TIME_ZONE = 'Africa/Cairo';

const cairoDatePartsFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: CAIRO_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit'
});

const cairoTimeFormatter = new Intl.DateTimeFormat('ar-EG', {
  timeZone: CAIRO_TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit'
});

const cairoTimeWithSecondsFormatter = new Intl.DateTimeFormat('ar-EG', {
  timeZone: CAIRO_TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit'
});

const extractYmdParts = (date: Date): { year: string; month: string; day: string } => {
  const parts = cairoDatePartsFormatter.formatToParts(date);
  let year = '2026';
  let month = '01';
  let day = '01';
  for (const part of parts) {
    if (part.type === 'year') year = part.value;
    else if (part.type === 'month') month = part.value;
    else if (part.type === 'day') day = part.value;
  }
  return { year, month, day };
};

/**
 * التاريخ اليومي بتوقيت القاهرة (Africa/Cairo) بصيغة YYYY-MM-DD
 */
export const todayInCairo = (): string => {
  const { year, month, day } = extractYmdParts(new Date());
  return `${year}-${month}-${day}`;
};

/**
 * تحويل أي كائن Date أو نص تاريخ/طابع زمني إلى YYYY-MM-DD بتوقيت القاهرة
 */
export const toCairoDateString = (input?: Date | string | number | null): string => {
  if (!input) return todayInCairo();
  if (typeof input === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input.trim())) {
    return input.trim();
  }
  const d = input instanceof Date ? input : new Date(input);
  if (isNaN(d.getTime())) return todayInCairo();
  const { year, month, day } = extractYmdParts(d);
  return `${year}-${month}-${day}`;
};

/**
 * إضافة أيام لتاريخ YYYY-MM-DD بأمان دون انزياح المنطقة الزمنية
 */
export const addDaysInCairo = (dateStr: string | undefined, days: number): string => {
  const base = toCairoDateString(dateStr);
  const [y, m, d] = base.split('-').map(Number);
  const utc = new Date(Date.UTC(y || 2026, (m || 1) - 1, (d || 1) + days));
  const yy = utc.getUTCFullYear();
  const mm = String(utc.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(utc.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
};

/**
 * إضافة أشهر لتاريخ YYYY-MM-DD بأمان
 */
export const addMonthsInCairo = (dateStr: string | undefined, months: number): string => {
  const base = toCairoDateString(dateStr);
  const [y, m, d] = base.split('-').map(Number);
  const utc = new Date(Date.UTC(y || 2026, (m || 1) - 1 + months, d || 1));
  const yy = utc.getUTCFullYear();
  const mm = String(utc.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(utc.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
};

/**
 * فرق الأيام بين تاريخين YYYY-MM-DD
 */
export const diffDaysYmd = (startStr: string, endStr: string): number => {
  const s = toCairoDateString(startStr);
  const e = toCairoDateString(endStr);
  const [sy, sm, sd] = s.split('-').map(Number);
  const [ey, em, ed] = e.split('-').map(Number);
  const sMs = Date.UTC(sy, sm - 1, sd);
  const eMs = Date.UTC(ey, em - 1, ed);
  return Math.max(0, Math.round((eMs - sMs) / (1000 * 60 * 60 * 24)));
};

export const currentYearInCairo = (): number => {
  return Number(extractYmdParts(new Date()).year) || 2026;
};

export const nowTimeInCairo = (withSeconds = false): string => {
  return (withSeconds ? cairoTimeWithSecondsFormatter : cairoTimeFormatter).format(new Date());
};
