import { MarketingEvent } from '../types';

export interface IndoorBookingConflictDetail {
  existingEvent: MarketingEvent;
  sharedBranchName: string;
  overlapStart: string;
  overlapEnd: string;
}

export interface IndoorApprovalConflictEntry {
  targetEvent: MarketingEvent;
  conflicts: IndoorBookingConflictDetail[];
}

const normalizeBranchName = (name: string): string =>
  (name || '').trim().toLowerCase().replace(/\s+/g, ' ');

const extractBranchEntries = (ev: MarketingEvent): Array<{ id: string; name: string }> => {
  const ids =
    ev.branchIds && ev.branchIds.length > 0
      ? ev.branchIds.filter(Boolean)
      : ev.branchId && ev.branchId !== 'MAIN' && ev.branchId !== 'EVENT'
      ? [ev.branchId]
      : [];

  const names =
    ev.branchNames && ev.branchNames.length > 0
      ? ev.branchNames.filter(Boolean)
      : ev.branchName
      ? ev.branchName
          .split(/[،,]/)
          .map(s => s.trim())
          .filter(Boolean)
      : [];

  const maxLen = Math.max(ids.length, names.length);
  const result: Array<{ id: string; name: string }> = [];
  for (let i = 0; i < maxLen; i++) {
    result.push({
      id: ids[i] || '',
      name: names[i] || ev.branchName || ''
    });
  }
  return result;
};

const findSharedBranchName = (a: MarketingEvent, b: MarketingEvent): string | null => {
  const entriesA = extractBranchEntries(a);
  const entriesB = extractBranchEntries(b);

  for (const ea of entriesA) {
    for (const eb of entriesB) {
      const sameId = Boolean(ea.id && eb.id && ea.id === eb.id);
      const sameName = Boolean(
        ea.name &&
          eb.name &&
          normalizeBranchName(ea.name) === normalizeBranchName(eb.name)
      );
      if (sameId || sameName) {
        return ea.name || eb.name || a.branchName || b.branchName;
      }
    }
  }
  return null;
};

const getDateRangeOverlap = (
  startA?: string,
  endA?: string,
  startB?: string,
  endB?: string
): { overlapStart: string; overlapEnd: string } | null => {
  const sA = (startA || '').trim();
  const eA = (endA || startA || '').trim();
  const sB = (startB || '').trim();
  const eB = (endB || startB || '').trim();

  if (!sA || !sB) return null;
  const normEA = eA >= sA ? eA : sA;
  const normEB = eB >= sB ? eB : sB;

  if (sA <= normEB && normEA >= sB) {
    return {
      overlapStart: sA > sB ? sA : sB,
      overlapEnd: normEA < normEB ? normEA : normEB
    };
  }
  return null;
};

/**
 * فحص تعارض حجز إيفينت داخلي (Indoor) مع أي إيفينت داخلي آخر تمّت الموافقة المبدئية أو النهائية عليه مسبقاً
 * في نفس الفرع وفي نفس اليوم أو فترة متداخلة.
 */
export const findIndoorConflictsForEvent = (
  targetEvent: MarketingEvent,
  allEvents: MarketingEvent[]
): IndoorBookingConflictDetail[] => {
  if (targetEvent.scope !== 'internal_branch') return [];

  const conflicts: IndoorBookingConflictDetail[] = [];

  for (const other of allEvents) {
    if (other.id === targetEvent.id) continue;
    if (other.scope !== 'internal_branch') continue;

    // نتحقق فقط من الحجوزات التي تمّت الموافقة عليها مسبقاً (مبدئياً أو نهائياً)
    const isPreviouslyApproved =
      other.approvalStatus === 'preliminary_approved' ||
      other.approvalStatus === 'approved';
    if (!isPreviouslyApproved) continue;

    const sharedBranchName = findSharedBranchName(targetEvent, other);
    if (!sharedBranchName) continue;

    const overlap = getDateRangeOverlap(
      targetEvent.startDate,
      targetEvent.endDate,
      other.startDate,
      other.endDate
    );
    if (!overlap) continue;

    conflicts.push({
      existingEvent: other,
      sharedBranchName,
      overlapStart: overlap.overlapStart,
      overlapEnd: overlap.overlapEnd
    });
  }

  return conflicts;
};

export const findIndoorConflictsForBatch = (
  eventIds: string[],
  allEvents: MarketingEvent[]
): {
  conflictEntries: IndoorApprovalConflictEntry[];
  cleanEventIds: string[];
} => {
  const conflictEntries: IndoorApprovalConflictEntry[] = [];
  const cleanEventIds: string[] = [];

  for (const id of eventIds) {
    const ev = allEvents.find(item => item.id === id);
    if (!ev) continue;
    const conflicts = findIndoorConflictsForEvent(ev, allEvents);
    if (conflicts.length > 0) {
      conflictEntries.push({ targetEvent: ev, conflicts });
    } else {
      cleanEventIds.push(id);
    }
  }

  return { conflictEntries, cleanEventIds };
};

export const formatOverlapDateRangeAr = (overlapStart: string, overlapEnd: string): string => {
  if (!overlapStart) return '';
  if (!overlapEnd || overlapStart === overlapEnd) {
    return `يوم ${overlapStart}`;
  }
  return `من ${overlapStart} إلى ${overlapEnd}`;
};

export interface BusyBranchDateRange {
  startDate: string;
  endDate: string;
  status: 'approved' | 'preliminary_approved';
}

/**
 * استخراج الفترات المحجوزة مسبقاً (موافقة مبدئية أو نهائية) لفرع معين دون كشف أسماء الشركات أو بياناتها الخاصة
 * للاستخدام الآمن داخل لينك الحجز الخارجي قبل إرسال الطلب.
 */
export const getApprovedBusyRangesForBranch = (
  branchId: string,
  branchName: string,
  allEvents: MarketingEvent[]
): BusyBranchDateRange[] => {
  const normTargetName = normalizeBranchName(branchName);
  const ranges: BusyBranchDateRange[] = [];

  for (const ev of allEvents) {
    if (ev.scope !== 'internal_branch') continue;
    if (ev.approvalStatus !== 'approved' && ev.approvalStatus !== 'preliminary_approved') continue;

    const entries = extractBranchEntries(ev);
    const matches = entries.some(e => {
      const sameId = Boolean(branchId && e.id && e.id === branchId);
      const sameName = Boolean(normTargetName && e.name && normalizeBranchName(e.name) === normTargetName);
      return sameId || sameName;
    });
    if (!matches || !ev.startDate) continue;

    const normEnd = ev.endDate && ev.endDate >= ev.startDate ? ev.endDate : ev.startDate;
    ranges.push({
      startDate: ev.startDate,
      endDate: normEnd,
      status: ev.approvalStatus
    });
  }

  return ranges.sort((a, b) => a.startDate.localeCompare(b.startDate));
};

export const getOverlappingBusyRanges = (
  startDate: string,
  endDate: string,
  busyRanges: BusyBranchDateRange[]
): Array<{ overlapStart: string; overlapEnd: string; status: 'approved' | 'preliminary_approved' }> => {
  const overlaps: Array<{ overlapStart: string; overlapEnd: string; status: 'approved' | 'preliminary_approved' }> = [];
  for (const r of busyRanges) {
    const ov = getDateRangeOverlap(startDate, endDate, r.startDate, r.endDate);
    if (ov) {
      overlaps.push({ ...ov, status: r.status });
    }
  }
  return overlaps;
};

