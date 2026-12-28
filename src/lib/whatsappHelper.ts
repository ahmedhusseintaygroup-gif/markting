import { MarketingEvent } from '../types';

export interface WhatsAppReplyPayload {
  companyName: string;
  phone?: string;
  requestNumber?: string;
  scope?: MarketingEvent['scope'];
  approvalStatus: NonNullable<MarketingEvent['approvalStatus']>;
  adminResponseNote?: string;
  branchSummaries?: Array<{
    branchName: string;
    startDate: string;
    endDate: string;
  }>;
}

const APPROVAL_STATUS_LABEL_AR: Record<NonNullable<MarketingEvent['approvalStatus']>, string> = {
  approved: 'تمت الموافقة والاعتماد النهائي ✅',
  preliminary_approved: 'تمت الموافقة المبدئية ✓ (جارٍ الاعتماد النهائي)',
  rejected: 'نعتذر، تم رفض الطلب / الموعد غير متاح ❌',
  pending_approval: 'قيد المراجعة لدى إدارة التسويق ⏳'
};

/**
 * تنسيق رقم الهاتف المصري/الدولي لصيغة wa.me (مثال: 01012345678 -> 201012345678)
 */
export const normalizePhoneForWhatsApp = (rawPhone?: string): string => {
  if (!rawPhone) return '';
  // تحويل الأرقام العربية/الهندية إلى أرقام إنجليزية
  const arabicDigits = '٠١٢٣٤٥٦٧٨٩';
  const normalized = rawPhone
    .split('')
    .map(ch => {
      const idx = arabicDigits.indexOf(ch);
      return idx >= 0 ? String(idx) : ch;
    })
    .join('')
    .replace(/[^\d+]/g, '');

  let digits = normalized.replace(/^\+/, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (!digits) return '';

  // إذا كان رقماً مصرياً يبدأ بـ 01 (11 رقماً) نضيف كود الدولة 20
  if (digits.startsWith('01') && digits.length === 11) {
    return `20${digits.slice(1)}`;
  }
  if (digits.startsWith('1') && digits.length === 10) {
    return `20${digits}`;
  }
  return digits;
};

/**
 * إنشاء رابط متابعة مباشر لحالة الطلب على المنظومة
 */
export const buildEventTrackingUrl = (
  requestNumber?: string,
  scope: MarketingEvent['scope'] = 'internal_branch'
): string => {
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://taymarketing.taygroup.company';
  const bookingType = scope === 'outdoor_campaign' ? 'outdoor' : 'indoor';
  if (!requestNumber) {
    return `${origin}/?booking=${bookingType}`;
  }
  return `${origin}/?booking=${bookingType}&track=${encodeURIComponent(requestNumber)}`;
};

/**
 * إنشاء رسالة واتساب جاهزة ورابط الإرسال المباشر (wa.me) مع رابط المتابعة
 */
export const buildWhatsAppApprovalLink = (payload: WhatsAppReplyPayload): {
  url: string;
  message: string;
  hasPhone: boolean;
  phoneNormalized: string;
} => {
  const phoneNormalized = normalizePhoneForWhatsApp(payload.phone);
  const statusLabel =
    APPROVAL_STATUS_LABEL_AR[payload.approvalStatus] || APPROVAL_STATUS_LABEL_AR.pending_approval;
  const trackingUrl = buildEventTrackingUrl(payload.requestNumber, payload.scope);

  const lines: string[] = [
    `مرحباً شركة *${payload.companyName}*،`,
    `تحية طيبة من إدارة التسويق بمجموعة صيدليات طاي (Tay Group).`,
    '',
    payload.requestNumber ? `رقم الطلب: *${payload.requestNumber}*` : '',
    `حالة الطلب: *${statusLabel}*`
  ];

  if (payload.branchSummaries && payload.branchSummaries.length > 0) {
    lines.push('', 'الفروع والمواعيد:');
    payload.branchSummaries.slice(0, 8).forEach(item => {
      const dateStr =
        item.endDate && item.endDate !== item.startDate
          ? `من ${item.startDate} إلى ${item.endDate}`
          : `يوم ${item.startDate}`;
      lines.push(`• ${item.branchName} (${dateStr})`);
    });
    if (payload.branchSummaries.length > 8) {
      lines.push(`• وعدد (${payload.branchSummaries.length - 8}) فروع أخرى داخل تفاصيل الطلب.`);
    }
  }

  if (payload.adminResponseNote && payload.adminResponseNote.trim()) {
    lines.push('', `ملاحظة الإدارة: ${payload.adminResponseNote.trim()}`);
  }

  lines.push('', 'يمكنكم متابعة حالة الطلب والتفاصيل عبر الرابط التالي:', trackingUrl);

  const message = lines.filter(l => l !== '').reduce<string[]>((acc, line, idx, arr) => {
    acc.push(line);
    return acc;
  }, []).join('\n');

  const finalMessage = lines
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  const url = phoneNormalized
    ? `https://wa.me/${phoneNormalized}?text=${encodeURIComponent(finalMessage)}`
    : `https://wa.me/?text=${encodeURIComponent(finalMessage)}`;

  return {
    url,
    message: finalMessage,
    hasPhone: Boolean(phoneNormalized),
    phoneNormalized
  };
};
