import React, { useMemo, useState, useEffect } from 'react';
import { Branch, MarketingEvent } from '../types';
import { buildWhatsAppApprovalLink } from '../lib/whatsappHelper';
import {
  AlertTriangle,
  Building2,
  Calendar,
  CalendarDays,
  Check,
  CheckCheck,
  Edit3,
  Hash,
  LayoutGrid,
  MessageCircle,
  MessageSquareText,
  Plus,
  Search,
  Store,
  Tent,
  Users,
  X
} from 'lucide-react';

interface BranchEventsMapPanelProps {
  events: MarketingEvent[];
  branches: Branch[];
  selectedYear: number;
  canManageEvents: boolean;
  canPreliminaryApprove: boolean;
  canFinalApprove: boolean;
  onPreliminaryApproveSingle: (eventId: string) => void;
  onFinalApproveSingle: (eventId: string) => void;
  onOpenReplyModal: (ev: MarketingEvent) => void;
  onOpenEditModal: (ev: MarketingEvent) => void;
  onOpenAddEventModal: (scope: MarketingEvent['scope'], month?: number) => void;
}

const ARABIC_MONTHS = [
  { num: 1, name: 'يناير' },
  { num: 2, name: 'فبراير' },
  { num: 3, name: 'مارس' },
  { num: 4, name: 'أبريل' },
  { num: 5, name: 'مايو' },
  { num: 6, name: 'يونيو' },
  { num: 7, name: 'يوليو' },
  { num: 8, name: 'أغسطس' },
  { num: 9, name: 'سبتمبر' },
  { num: 10, name: 'أكتوبر' },
  { num: 11, name: 'نوفمبر' },
  { num: 12, name: 'ديسمبر' }
];

const ARABIC_WEEKDAYS_SHORT = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

type MapViewMode = 'month_days' | 'year_months';
type ApprovalFilter = 'all' | 'approved' | 'preliminary_approved' | 'pending_approval';
type ScopeFilter = 'all' | 'internal_branch' | 'outdoor_campaign';

interface MapBranchRow {
  rowKey: string;
  branchId: string;
  branchName: string;
  branchCode: string;
  governorate: string;
  district: string;
  classTier: string;
  isOutdoorRow: boolean;
}

interface SelectedCellDetail {
  row: MapBranchRow;
  month: number;
  day?: number;
  dateStr?: string;
  events: MarketingEvent[];
}

const normalizeText = (s: string): string =>
  (s || '').trim().toLowerCase().replace(/\s+/g, ' ');

const pad2 = (n: number): string => String(n).padStart(2, '0');

const getDaysInMonth = (year: number, month: number): number =>
  new Date(year, month, 0).getDate();

const getWeekdayAr = (year: number, month: number, day: number): { label: string; isWeekend: boolean } => {
  const dow = new Date(year, month - 1, day).getDay();
  // عطلة نهاية الأسبوع في مصر: الجمعة (5) والسبت (6)
  return { label: ARABIC_WEEKDAYS_SHORT[dow] || '', isWeekend: dow === 5 || dow === 6 };
};

const getEventSafeRange = (ev: MarketingEvent): { start: string; end: string } => {
  const s = (ev.startDate || '').trim();
  const e = (ev.endDate || s).trim();
  return { start: s, end: e >= s ? e : s };
};

const eventCoversDate = (ev: MarketingEvent, dateStr: string): boolean => {
  const { start, end } = getEventSafeRange(ev);
  if (!start) return false;
  return dateStr >= start && dateStr <= end;
};

const eventCoversMonth = (ev: MarketingEvent, year: number, month: number): boolean => {
  const { start, end } = getEventSafeRange(ev);
  if (!start) return false;
  const monthStart = `${year}-${pad2(month)}-01`;
  const monthEnd = `${year}-${pad2(month)}-${pad2(getDaysInMonth(year, month))}`;
  return start <= monthEnd && end >= monthStart;
};

const getStatusStyle = (ev: MarketingEvent) => {
  if (ev.approvalStatus === 'rejected') {
    return {
      cellBg: 'bg-red-100 border-red-300 text-red-900',
      badge: 'bg-red-100 text-red-900 border-red-300',
      label: 'مرفوض'
    };
  }
  if (ev.scope === 'outdoor_campaign') {
    if (ev.approvalStatus === 'approved') {
      return {
        cellBg: 'bg-purple-700 border-purple-800 text-white',
        badge: 'bg-purple-100 text-purple-900 border-purple-300',
        label: 'معتمد نهائي (خارجي)'
      };
    }
    return {
      cellBg: 'bg-purple-100 border-purple-300 text-purple-950',
      badge: 'bg-purple-100 text-purple-900 border-purple-300',
      label: ev.approvalStatus === 'preliminary_approved' ? 'مبدئية (خارجي)' : 'مراجعة (خارجي)'
    };
  }
  if (ev.approvalStatus === 'approved') {
    return {
      cellBg: 'bg-emerald-600 border-emerald-700 text-white',
      badge: 'bg-emerald-100 text-emerald-900 border-emerald-300',
      label: 'معتمد نهائياً'
    };
  }
  if (ev.approvalStatus === 'preliminary_approved') {
    return {
      cellBg: 'bg-indigo-600 border-indigo-700 text-white',
      badge: 'bg-indigo-100 text-indigo-900 border-indigo-300',
      label: 'موافقة مبدئية'
    };
  }
  return {
    cellBg: 'bg-amber-400 border-amber-500 text-slate-950',
    badge: 'bg-amber-100 text-amber-900 border-amber-300',
    label: 'قيد المراجعة'
  };
};

const shortCompanyLabel = (name: string): string => {
  const clean = (name || 'شركة').trim();
  return clean.length > 10 ? clean.slice(0, 9) + '…' : clean;
};

const resolveBranchKeyForEvent = (
  ev: MarketingEvent,
  branchById: Map<string, Branch>,
  branchIdByNormName: Map<string, string>
): string[] => {
  if (ev.scope === 'outdoor_campaign' || ev.branchId === 'EVENT') {
    return ['__OUTDOOR__'];
  }
  const keys = new Set<string>();
  const addIdOrName = (id?: string, name?: string) => {
    if (id && branchById.has(id)) {
      keys.add(id);
      return;
    }
    const norm = normalizeText(name || '');
    if (norm && branchIdByNormName.has(norm)) {
      keys.add(branchIdByNormName.get(norm)!);
      return;
    }
    if (name && name.trim()) {
      keys.add(`name:${normalizeText(name)}`);
    } else if (id) {
      keys.add(id);
    }
  };

  if (ev.branchIds && ev.branchIds.length > 0) {
    ev.branchIds.forEach((bId, idx) => addIdOrName(bId, ev.branchNames?.[idx]));
  } else {
    addIdOrName(ev.branchId, ev.branchName);
  }
  return keys.size > 0 ? Array.from(keys) : ['unknown'];
};

export const BranchEventsMapPanel: React.FC<BranchEventsMapPanelProps> = ({
  events,
  branches,
  selectedYear,
  canManageEvents,
  canPreliminaryApprove,
  canFinalApprove,
  onPreliminaryApproveSingle,
  onFinalApproveSingle,
  onOpenReplyModal,
  onOpenEditModal,
  onOpenAddEventModal
}) => {
  const [viewMode, setViewMode] = useState<MapViewMode>('month_days');
  const [selectedMonth, setSelectedMonth] = useState<number>(() => new Date().getMonth() + 1);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [govFilter, setGovFilter] = useState<string>('all');
  const [companyFilter, setCompanyFilter] = useState<string>('all');
  const [approvalFilter, setApprovalFilter] = useState<ApprovalFilter>('all');
  const [scopeFilter, setScopeFilter] = useState<ScopeFilter>('all');
  const [onlyBranchesWithEvents, setOnlyBranchesWithEvents] = useState<boolean>(true);
  const [selectedCell, setSelectedCell] = useState<SelectedCellDetail | null>(null);

  // ربط سريع للبحث عن الفرع بالمعرّف أو بالاسم الموحّد
  const { branchById, branchIdByNormName } = useMemo(() => {
    const byId = new Map<string, Branch>();
    const idByName = new Map<string, string>();
    branches.forEach(b => {
      byId.set(b.id, b);
      idByName.set(normalizeText(b.name), b.id);
    });
    return { branchById: byId, branchIdByNormName: idByName };
  }, [branches]);

  // استبعاد الطلبات المرفوضة تماماً من الخريطة وجميع عداداتها وفلاترها
  const nonRejectedEvents = useMemo(
    () => events.filter(ev => ev.approvalStatus !== 'rejected'),
    [events]
  );

  // إحصاء عدد الفعاليات في كل شهر للسنة المختارة (لتسهيل التنقل بين الشهور)
  const monthEventCounts = useMemo(() => {
    const counts: Record<number, number> = {};
    for (let m = 1; m <= 12; m++) counts[m] = 0;
    nonRejectedEvents.forEach(ev => {
      if (scopeFilter !== 'all' && ev.scope !== scopeFilter) return;
      for (let m = 1; m <= 12; m++) {
        if (eventCoversMonth(ev, selectedYear, m)) counts[m] += 1;
      }
    });
    return counts;
  }, [nonRejectedEvents, selectedYear, scopeFilter]);

  // القفز تلقائياً لأول شهر به فعاليات إذا كان الشهر المختار فارغاً عند تغيير السنة
  useEffect(() => {
    if (monthEventCounts[selectedMonth] > 0) return;
    const firstBusy = ARABIC_MONTHS.find(m => monthEventCounts[m.num] > 0);
    if (firstBusy) {
      setSelectedMonth(firstBusy.num);
    }
  }, [selectedYear, monthEventCounts]); // eslint-disable-line react-hooks/exhaustive-deps

  // قائمة المحافظات والشركات للفلترة
  const availableGovernorates = useMemo(
    () => Array.from(new Set(branches.map(b => b.governorate).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'ar')),
    [branches]
  );

  const availableCompanies = useMemo(
    () => Array.from(new Set(nonRejectedEvents.map(e => (e.companyName || '').trim()).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'ar')),
    [nonRejectedEvents]
  );

  // تطبيق فلاتر البحث والشركة والحالة والنطاق على الفعاليات (بدون المرفوضة)
  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return nonRejectedEvents.filter(ev => {
      if (scopeFilter !== 'all' && ev.scope !== scopeFilter) return false;
      const st = ev.approvalStatus || 'pending_approval';
      if (approvalFilter !== 'all' && st !== approvalFilter) return false;
      if (companyFilter !== 'all' && (ev.companyName || '').trim() !== companyFilter) return false;
      if (!q) return true;
      return (
        (ev.branchName || '').toLowerCase().includes(q) ||
        (ev.companyName || '').toLowerCase().includes(q) ||
        (ev.title || '').toLowerCase().includes(q) ||
        (ev.requestNumber || '').toLowerCase().includes(q)
      );
    });
  }, [nonRejectedEvents, scopeFilter, approvalFilter, companyFilter, searchQuery]);

  // خريطة الفعاليات مفهرسة بمفتاح الفرع
  const eventsByRowKey = useMemo(() => {
    const map = new Map<string, MarketingEvent[]>();
    filteredEvents.forEach(ev => {
      const keys = resolveBranchKeyForEvent(ev, branchById, branchIdByNormName);
      keys.forEach(key => {
        const list = map.get(key) || [];
        list.push(ev);
        map.set(key, list);
      });
    });
    return map;
  }, [filteredEvents, branchById, branchIdByNormName]);

  // بناء صفوف الفروع للخريطة (مع إضافة أي فرع ذُكر في فعالية حتى لو لم يكن في القائمة الحالية، وصف خارجي عند الحاجة)
  const branchRows = useMemo<MapBranchRow[]>(() => {
    const q = searchQuery.trim().toLowerCase();
    const rows: MapBranchRow[] = branches.map(b => ({
      rowKey: b.id,
      branchId: b.id,
      branchName: b.name,
      branchCode: b.code,
      governorate: b.governorate,
      district: b.district,
      classTier: b.classTier,
      isOutdoorRow: false
    }));

    const knownKeys = new Set(rows.map(r => r.rowKey));

    // إضافة صفوف افتراضية لأي فرع غير موجود بالقاعدة لكنه مرتبط بفعالية
    eventsByRowKey.forEach((evs, key) => {
      if (knownKeys.has(key)) return;
      if (key === '__OUTDOOR__') {
        rows.push({
          rowKey: '__OUTDOOR__',
          branchId: 'EVENT',
          branchName: 'الفعاليات الخارجية (Outdoor Events)',
          branchCode: 'OUT',
          governorate: 'خارجي',
          district: 'قوافل / نوادي / جامعات',
          classTier: 'Outdoor',
          isOutdoorRow: true
        });
      } else {
        const sample = evs[0];
        rows.push({
          rowKey: key,
          branchId: sample?.branchId || key,
          branchName: sample?.branchName || 'فرع غير محدد',
          branchCode: '-',
          governorate: 'غير محدد',
          district: '',
          classTier: '-',
          isOutdoorRow: false
        });
      }
      knownKeys.add(key);
    });

    return rows
      .filter(row => {
        if (govFilter !== 'all' && !row.isOutdoorRow && row.governorate !== govFilter) return false;
        const rowEvs = eventsByRowKey.get(row.rowKey) || [];
        const relevantInPeriod =
          viewMode === 'month_days'
            ? rowEvs.filter(ev => eventCoversMonth(ev, selectedYear, selectedMonth))
            : rowEvs.filter(ev => {
                for (let m = 1; m <= 12; m++) {
                  if (eventCoversMonth(ev, selectedYear, m)) return true;
                }
                return false;
              });

        if (onlyBranchesWithEvents && relevantInPeriod.length === 0) return false;

        if (!q) return true;
        const matchesBranchMeta =
          row.branchName.toLowerCase().includes(q) ||
          row.branchCode.toLowerCase().includes(q) ||
          row.governorate.toLowerCase().includes(q) ||
          row.district.toLowerCase().includes(q);
        return matchesBranchMeta || relevantInPeriod.length > 0;
      })
      .sort((a, b) => {
        if (a.isOutdoorRow !== b.isOutdoorRow) return a.isOutdoorRow ? 1 : -1;
        const aCount = (eventsByRowKey.get(a.rowKey) || []).filter(ev =>
          viewMode === 'month_days' ? eventCoversMonth(ev, selectedYear, selectedMonth) : true
        ).length;
        const bCount = (eventsByRowKey.get(b.rowKey) || []).filter(ev =>
          viewMode === 'month_days' ? eventCoversMonth(ev, selectedYear, selectedMonth) : true
        ).length;
        if (bCount !== aCount) return bCount - aCount;
        return a.branchName.localeCompare(b.branchName, 'ar');
      });
  }, [branches, eventsByRowKey, govFilter, searchQuery, onlyBranchesWithEvents, viewMode, selectedYear, selectedMonth]);

  // أيام الشهر المختار مع اسم اليوم العربي
  const monthDays = useMemo(() => {
    const count = getDaysInMonth(selectedYear, selectedMonth);
    return Array.from({ length: count }, (_, idx) => {
      const day = idx + 1;
      const dateStr = `${selectedYear}-${pad2(selectedMonth)}-${pad2(day)}`;
      const { label, isWeekend } = getWeekdayAr(selectedYear, selectedMonth, day);
      return { day, dateStr, weekday: label, isWeekend };
    });
  }, [selectedYear, selectedMonth]);

  // ملخص مؤشرات سريعة
  const summaryStats = useMemo(() => {
    const activePeriodEvents = filteredEvents.filter(ev =>
      viewMode === 'month_days'
        ? eventCoversMonth(ev, selectedYear, selectedMonth)
        : ARABIC_MONTHS.some(m => eventCoversMonth(ev, selectedYear, m.num))
    );
    const activeBranches = new Set<string>();
    activePeriodEvents.forEach(ev => {
      resolveBranchKeyForEvent(ev, branchById, branchIdByNormName).forEach(k => activeBranches.add(k));
    });

    // حساب عدد أيام التعارض (وجود أكثر من شركة غير مرفوضة في نفس الفرع واليوم)
    let conflictDays = 0;
    if (viewMode === 'month_days') {
      branchRows.forEach(row => {
        if (row.isOutdoorRow) return;
        const rowEvs = eventsByRowKey.get(row.rowKey) || [];
        monthDays.forEach(d => {
          const dayActive = rowEvs.filter(
            ev => ev.approvalStatus !== 'rejected' && eventCoversDate(ev, d.dateStr)
          );
          const companies = new Set(dayActive.map(e => normalizeText(e.companyName)));
          if (companies.size > 1) conflictDays += 1;
        });
      });
    }

    return {
      totalEvents: activePeriodEvents.length,
      activeBranches: activeBranches.size,
      approved: activePeriodEvents.filter(e => e.approvalStatus === 'approved').length,
      preliminary: activePeriodEvents.filter(e => e.approvalStatus === 'preliminary_approved').length,
      pending: activePeriodEvents.filter(e => !e.approvalStatus || e.approvalStatus === 'pending_approval').length,
      conflictDays
    };
  }, [filteredEvents, viewMode, selectedYear, selectedMonth, branchById, branchIdByNormName, branchRows, eventsByRowKey, monthDays]);

  const currentMonthName = ARABIC_MONTHS.find(m => m.num === selectedMonth)?.name || '';

  return (
    <div className="space-y-4">
      {/* رأس الخريطة ومؤشرات سريعة */}
      <div className="bg-gradient-to-l from-[#1e293b] via-[#0f172a] to-[#064e3b] text-white rounded-2xl p-4 sm:p-5 shadow-sm space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 bg-emerald-500/20 text-emerald-200 border border-emerald-400/30 text-[11px] font-extrabold px-2.5 py-0.5 rounded-full">
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>خريطة الفروع التفاعلية · {selectedYear}</span>
              </span>
              {viewMode === 'month_days' && (
                <span className="inline-flex items-center gap-1 bg-amber-500/20 text-amber-200 border border-amber-400/30 text-[11px] font-extrabold px-2.5 py-0.5 rounded-full">
                  <Calendar className="w-3.5 h-3.5" />
                  <span>شهر {currentMonthName} ({monthDays.length} يوم)</span>
                </span>
              )}
            </div>
            <h3 className="text-base sm:text-lg font-extrabold text-white">
              خريطة توزيع الإيفينتات باسم الفرع والشركة واليوم والشهر
            </h3>
            <p className="text-xs text-slate-300 max-w-3xl leading-relaxed">
              تُظهر الخريطة كل فرع وما عليه من فعاليات، واسم الشركة الحاجزة، وتحديد الأيام داخل الشهر أو عرض الـ 12 شهراً بالكامل. انقر على أي خلية ملوّنة لعرض التفاصيل واتخاذ قرار الموافقة أو التعديل فوراً.
            </p>
          </div>

          {/* مبدّل نمط الخريطة */}
          <div className="flex items-center gap-1.5 bg-white/10 p-1 rounded-xl border border-white/15 shrink-0 self-start lg:self-auto">
            <button
              type="button"
              onClick={() => setViewMode('month_days')}
              className={`px-3 py-2 rounded-lg text-xs font-extrabold transition-all cursor-pointer flex items-center gap-1.5 ${
                viewMode === 'month_days'
                  ? 'bg-emerald-500 text-slate-950 shadow-xs'
                  : 'text-slate-200 hover:bg-white/10'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>بالأيام (داخل الشهر)</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('year_months')}
              className={`px-3 py-2 rounded-lg text-xs font-extrabold transition-all cursor-pointer flex items-center gap-1.5 ${
                viewMode === 'year_months'
                  ? 'bg-amber-400 text-slate-950 shadow-xs'
                  : 'text-slate-200 hover:bg-white/10'
              }`}
            >
              <CalendarDays className="w-3.5 h-3.5" />
              <span>بالشهور (12 شهراً)</span>
            </button>
          </div>
        </div>

        {/* بطاقات ملخص سريعة */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-xs">
          <div className="bg-white/10 rounded-xl px-3 py-2 border border-white/10">
            <span className="text-[10px] text-slate-300 block">فروع بها فعاليات</span>
            <strong className="font-mono text-base font-extrabold text-white">
              {summaryStats.activeBranches}
            </strong>
          </div>
          <div className="bg-white/10 rounded-xl px-3 py-2 border border-white/10">
            <span className="text-[10px] text-slate-300 block">إجمالي الإيفينتات</span>
            <strong className="font-mono text-base font-extrabold text-amber-300">
              {summaryStats.totalEvents}
            </strong>
          </div>
          <div className="bg-emerald-500/15 rounded-xl px-3 py-2 border border-emerald-400/25">
            <span className="text-[10px] text-emerald-200 block">معتمد نهائياً</span>
            <strong className="font-mono text-base font-extrabold text-emerald-300">
              {summaryStats.approved}
            </strong>
          </div>
          <div className="bg-indigo-500/15 rounded-xl px-3 py-2 border border-indigo-400/25">
            <span className="text-[10px] text-indigo-200 block">موافقة مبدئية</span>
            <strong className="font-mono text-base font-extrabold text-indigo-200">
              {summaryStats.preliminary}
            </strong>
          </div>
          <div className="bg-amber-500/15 rounded-xl px-3 py-2 border border-amber-400/25">
            <span className="text-[10px] text-amber-200 block">قيد المراجعة</span>
            <strong className="font-mono text-base font-extrabold text-amber-300">
              {summaryStats.pending}
            </strong>
          </div>
          <div
            className={`rounded-xl px-3 py-2 border ${
              summaryStats.conflictDays > 0
                ? 'bg-rose-500/25 border-rose-400/50'
                : 'bg-white/10 border-white/10'
            }`}
          >
            <span className="text-[10px] text-rose-100 block">أيام بها تداخل شركات</span>
            <strong className="font-mono text-base font-extrabold text-rose-200">
              {viewMode === 'month_days' ? summaryStats.conflictDays : '—'}
            </strong>
          </div>
        </div>
      </div>

      {/* شريط اختيار الشهر (في وضع الأيام) */}
      {viewMode === 'month_days' && (
        <div className="bg-white rounded-xl border border-slate-200 p-2.5 shadow-2xs">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {ARABIC_MONTHS.map(m => {
              const cnt = monthEventCounts[m.num] || 0;
              const active = selectedMonth === m.num;
              return (
                <button
                  key={m.num}
                  type="button"
                  onClick={() => setSelectedMonth(m.num)}
                  className={`px-3 py-2 rounded-lg text-xs font-extrabold transition-all shrink-0 cursor-pointer flex items-center gap-1.5 border ${
                    active
                      ? 'bg-emerald-700 text-white border-emerald-800 shadow-xs'
                      : cnt > 0
                      ? 'bg-emerald-50/70 text-emerald-950 border-emerald-200 hover:bg-emerald-100'
                      : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <span>{m.name}</span>
                  <span
                    className={`px-1.5 py-0.2 rounded-full font-mono text-[10px] ${
                      active
                        ? 'bg-white/25 text-white'
                        : cnt > 0
                        ? 'bg-emerald-700 text-white'
                        : 'bg-slate-200 text-slate-500'
                    }`}
                  >
                    {cnt}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* شريط الفلاتر والبحث */}
      <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-2xs space-y-3 text-xs">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="ابحث باسم الفرع أو الكود أو الشركة أو الإيفينت..."
              className="w-full pr-9 pl-3 py-2 rounded-lg border border-slate-300 bg-slate-50 focus:bg-white focus:border-emerald-600 focus:outline-none font-semibold"
            />
          </div>

          <select
            value={companyFilter}
            onChange={e => setCompanyFilter(e.target.value)}
            className="border border-slate-300 rounded-lg px-2.5 py-2 bg-white font-bold text-slate-700"
          >
            <option value="all">كل الشركات ({availableCompanies.length})</option>
            {availableCompanies.map(comp => (
              <option key={comp} value={comp}>
                {comp}
              </option>
            ))}
          </select>

          <select
            value={govFilter}
            onChange={e => setGovFilter(e.target.value)}
            className="border border-slate-300 rounded-lg px-2.5 py-2 bg-white font-bold text-slate-700"
          >
            <option value="all">كل المحافظات</option>
            {availableGovernorates.map(gov => (
              <option key={gov} value={gov}>
                {gov}
              </option>
            ))}
          </select>

          <select
            value={scopeFilter}
            onChange={e => setScopeFilter(e.target.value as ScopeFilter)}
            className="border border-slate-300 rounded-lg px-2.5 py-2 bg-white font-bold text-slate-700"
          >
            <option value="all">داخلي + خارجي</option>
            <option value="internal_branch">داخل الفروع فقط (Indoor)</option>
            <option value="outdoor_campaign">خارجي فقط (Outdoor)</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-slate-100">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {[
              { id: 'all' as const, label: 'الكل' },
              { id: 'approved' as const, label: 'معتمد نهائياً' },
              { id: 'preliminary_approved' as const, label: 'موافقة مبدئية' },
              { id: 'pending_approval' as const, label: 'قيد المراجعة' }
            ].map(opt => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setApprovalFilter(opt.id)}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-colors shrink-0 cursor-pointer ${
                  approvalFilter === opt.id
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none font-bold text-slate-700">
              <input
                type="checkbox"
                checked={onlyBranchesWithEvents}
                onChange={e => setOnlyBranchesWithEvents(e.target.checked)}
                className="w-4 h-4 rounded text-emerald-700"
              />
              <span>الفروع التي بها إيفينتات فقط</span>
            </label>

            {canManageEvents && (
              <button
                type="button"
                onClick={() => onOpenAddEventModal('internal_branch', selectedMonth)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-extrabold text-[11px] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>إضافة إيفينت</span>
              </button>
            )}
          </div>
        </div>

        {/* مفتاح الألوان */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 text-[11px] font-bold text-slate-600">
          <span className="text-slate-500">دليل الألوان:</span>
          <span className="inline-flex items-center gap-1">
            <span className="w-3 h-3 rounded bg-emerald-600 inline-block" />
            معتمد نهائياً
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-3 h-3 rounded bg-indigo-600 inline-block" />
            موافقة مبدئية
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-3 h-3 rounded bg-amber-400 inline-block" />
            قيد المراجعة
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-3 h-3 rounded bg-purple-700 inline-block" />
            خارجي (Outdoor)
          </span>
          <span className="inline-flex items-center gap-1 text-rose-700">
            <AlertTriangle className="w-3.5 h-3.5" />
            تداخل أكثر من شركة بنفس اليوم
          </span>
        </div>
      </div>

      {/* الخريطة التفاعلية الرئيسية */}
      {branchRows.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-3">
          <Store className="w-10 h-10 text-slate-300 mx-auto" />
          <div className="space-y-1">
            <h4 className="font-extrabold text-slate-800 text-sm">
              لا توجد فروع أو إيفينتات مطابقة للتصفية الحالية
            </h4>
            <p className="text-xs text-slate-500">
              {onlyBranchesWithEvents
                ? 'جرّب اختيار شهر آخر به فعاليات، أو ألغِ خيار "الفروع التي بها إيفينتات فقط" لعرض جميع الفروع.'
                : 'جرّب تعديل كلمات البحث أو الفلاتر المختارة.'}
            </p>
          </div>
          {onlyBranchesWithEvents && (
            <button
              type="button"
              onClick={() => setOnlyBranchesWithEvents(false)}
              className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold cursor-pointer"
            >
              عرض جميع الفروع ({branches.length})
            </button>
          )}
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="font-extrabold text-slate-800 flex items-center gap-1.5">
              <Store className="w-4 h-4 text-emerald-700" />
              <span>
                {viewMode === 'month_days'
                  ? `جدول ${currentMonthName} ${selectedYear} — (${branchRows.length} فرع × ${monthDays.length} يوم)`
                  : `نظرة سنوية ${selectedYear} — (${branchRows.length} فرع × 12 شهراً)`}
              </span>
            </div>
            <span className="text-[11px] text-slate-500 font-semibold">
              اسحب أفقياً لاستعراض جميع {viewMode === 'month_days' ? 'الأيام' : 'الشهور'} · انقر على أي حجز للتفاصيل
            </span>
          </div>

          <div className="overflow-x-auto max-h-[68vh] relative">
            {viewMode === 'month_days' ? (
              <table className="border-collapse w-max min-w-full text-[11px]">
                <thead className="sticky top-0 z-20 bg-slate-900 text-white">
                  <tr>
                    <th className="sticky right-0 z-30 bg-slate-900 text-right px-3 py-2.5 border-l border-slate-700 min-w-[170px] sm:min-w-[215px]">
                      اسم الفرع / المحافظة
                    </th>
                    {monthDays.map(d => (
                      <th
                        key={d.dateStr}
                        className={`px-1 py-1.5 text-center border-l border-slate-700/70 min-w-[68px] ${
                          d.isWeekend ? 'bg-amber-900/70 text-amber-100' : ''
                        }`}
                      >
                        <div className="text-[9px] font-semibold opacity-85">{d.weekday}</div>
                        <div className="font-mono text-xs font-extrabold">{d.day}</div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {branchRows.map((row, rIdx) => {
                    const rowEvs = eventsByRowKey.get(row.rowKey) || [];
                    const monthCount = rowEvs.filter(ev =>
                      eventCoversMonth(ev, selectedYear, selectedMonth)
                    ).length;

                    return (
                      <tr
                        key={row.rowKey}
                        className={rIdx % 2 === 0 ? 'bg-white' : 'bg-slate-50/50'}
                      >
                        <td
                          className={`sticky right-0 z-10 px-3 py-2 border-b border-l border-slate-200 ${
                            row.isOutdoorRow
                              ? 'bg-purple-50 text-purple-950'
                              : rIdx % 2 === 0
                              ? 'bg-white'
                              : 'bg-slate-50'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="font-extrabold text-slate-900 text-xs flex items-center gap-1 truncate max-w-[140px] sm:max-w-[165px]">
                                {row.isOutdoorRow ? (
                                  <Tent className="w-3.5 h-3.5 text-purple-700 shrink-0" />
                                ) : (
                                  <Store className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                                )}
                                <span className="truncate">{row.branchName}</span>
                              </div>
                              <div className="text-[10px] text-slate-500 mt-0.5 truncate max-w-[155px]">
                                {row.isOutdoorRow
                                  ? row.district
                                  : `${row.governorate}${row.branchCode && row.branchCode !== '-' ? ` · ${row.branchCode}` : ''}`}
                              </div>
                            </div>
                            {monthCount > 0 && (
                              <span
                                className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono font-extrabold shrink-0 ${
                                  row.isOutdoorRow
                                    ? 'bg-purple-700 text-white'
                                    : 'bg-emerald-100 text-emerald-900 border border-emerald-200'
                                }`}
                              >
                                {monthCount}
                              </span>
                            )}
                          </div>
                        </td>

                        {monthDays.map(d => {
                          const dayEvents = rowEvs.filter(ev => eventCoversDate(ev, d.dateStr));
                          if (dayEvents.length === 0) {
                            return (
                              <td
                                key={d.dateStr}
                                className={`border-b border-l border-slate-100 p-0.5 h-12 ${
                                  d.isWeekend ? 'bg-amber-50/40' : ''
                                }`}
                              />
                            );
                          }

                          const activeNonRejected = dayEvents.filter(e => e.approvalStatus !== 'rejected');
                          const distinctCompanies = new Set(
                            activeNonRejected.map(e => normalizeText(e.companyName))
                          );
                          const hasConflict = !row.isOutdoorRow && distinctCompanies.size > 1;
                          const primary = activeNonRejected[0] || dayEvents[0];
                          const style = getStatusStyle(primary);

                          return (
                            <td
                              key={d.dateStr}
                              className={`border-b border-l border-slate-200 p-0.5 align-top ${
                                d.isWeekend ? 'bg-amber-50/40' : ''
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  setSelectedCell({
                                    row,
                                    month: selectedMonth,
                                    day: d.day,
                                    dateStr: d.dateStr,
                                    events: dayEvents
                                  })
                                }
                                title={dayEvents
                                  .map(e => `${e.companyName} — ${e.title} (${e.startDate} ← ${e.endDate})`)
                                  .join('\n')}
                                className={`w-full min-h-[44px] rounded-md border px-1 py-1 text-center transition-transform hover:scale-[1.03] cursor-pointer flex flex-col items-center justify-center gap-0.5 ${
                                  style.cellBg
                                } ${hasConflict ? 'ring-2 ring-rose-500 ring-offset-0' : ''}`}
                              >
                                <span className="font-extrabold text-[10px] leading-tight truncate max-w-[62px]">
                                  {shortCompanyLabel(primary.companyName)}
                                </span>
                                {dayEvents.length > 1 ? (
                                  <span
                                    className={`inline-flex items-center gap-0.5 px-1 rounded text-[9px] font-mono font-extrabold ${
                                      hasConflict
                                        ? 'bg-rose-600 text-white'
                                        : 'bg-black/20 text-white'
                                    }`}
                                  >
                                    {hasConflict && <AlertTriangle className="w-2.5 h-2.5" />}
                                    <span>+{dayEvents.length - 1}</span>
                                  </span>
                                ) : (
                                  <span className="text-[8px] opacity-90 truncate max-w-[60px] leading-none">
                                    {primary.title.slice(0, 10)}
                                  </span>
                                )}
                              </button>
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              /* وضع خريطة الـ 12 شهراً (الفرع × الشهر) */
              <table className="border-collapse w-max min-w-full text-[11px]">
                <thead className="sticky top-0 z-20 bg-slate-900 text-white">
                  <tr>
                    <th className="sticky right-0 z-30 bg-slate-900 text-right px-3 py-2.5 border-l border-slate-700 min-w-[175px] sm:min-w-[220px]">
                      اسم الفرع / المحافظة
                    </th>
                    {ARABIC_MONTHS.map(m => (
                      <th
                        key={m.num}
                        className="px-2 py-2 text-center border-l border-slate-700/70 min-w-[110px]"
                      >
                        <div className="font-extrabold text-xs">{m.name}</div>
                        <div className="text-[10px] font-mono text-slate-300 font-normal">
                          {monthEventCounts[m.num] || 0} إيفينت
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {branchRows.map((row, rIdx) => {
                    const rowEvs = eventsByRowKey.get(row.rowKey) || [];
                    return (
                      <tr
                        key={row.rowKey}
                        className={rIdx % 2 === 0 ? 'bg-white' : 'bg-slate-50/50'}
                      >
                        <td
                          className={`sticky right-0 z-10 px-3 py-2.5 border-b border-l border-slate-200 ${
                            row.isOutdoorRow
                              ? 'bg-purple-50 text-purple-950'
                              : rIdx % 2 === 0
                              ? 'bg-white'
                              : 'bg-slate-50'
                          }`}
                        >
                          <div className="font-extrabold text-slate-900 text-xs flex items-center gap-1 truncate max-w-[165px]">
                            {row.isOutdoorRow ? (
                              <Tent className="w-3.5 h-3.5 text-purple-700 shrink-0" />
                            ) : (
                              <Store className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                            )}
                            <span className="truncate">{row.branchName}</span>
                          </div>
                          <div className="text-[10px] text-slate-500 mt-0.5 truncate max-w-[165px]">
                            {row.isOutdoorRow ? row.district : `${row.governorate} · ${rowEvs.length} فعالية`}
                          </div>
                        </td>

                        {ARABIC_MONTHS.map(m => {
                          const mEvs = rowEvs.filter(ev => eventCoversMonth(ev, selectedYear, m.num));
                          if (mEvs.length === 0) {
                            return (
                              <td
                                key={m.num}
                                className="border-b border-l border-slate-100 p-1 text-center text-slate-300"
                              >
                                —
                              </td>
                            );
                          }

                          return (
                            <td
                              key={m.num}
                              className="border-b border-l border-slate-200 p-1 align-top"
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  setSelectedCell({
                                    row,
                                    month: m.num,
                                    events: mEvs
                                  })
                                }
                                className="w-full text-right space-y-1 cursor-pointer group"
                              >
                                {mEvs.slice(0, 3).map(ev => {
                                  const st = getStatusStyle(ev);
                                  const dayStart = Number((ev.startDate || '').split('-')[2]) || '';
                                  const dayEnd = Number((ev.endDate || ev.startDate || '').split('-')[2]) || dayStart;
                                  return (
                                    <div
                                      key={ev.id}
                                      className={`rounded-md border px-1.5 py-1 text-[10px] leading-tight group-hover:brightness-95 transition ${st.cellBg}`}
                                    >
                                      <div className="font-extrabold truncate max-w-[96px]">
                                        {ev.companyName}
                                      </div>
                                      <div className="font-mono text-[9px] opacity-90 flex items-center justify-between gap-1">
                                        <span>
                                          {dayStart === dayEnd ? `يوم ${dayStart}` : `${dayStart}–${dayEnd}`}
                                        </span>
                                        <span className="truncate max-w-[52px] font-sans">
                                          {ev.title}
                                        </span>
                                      </div>
                                    </div>
                                  );
                                })}
                                {mEvs.length > 3 && (
                                  <div className="text-[10px] font-extrabold text-center text-slate-700 bg-slate-100 rounded py-0.5 border border-slate-200">
                                    +{mEvs.length - 3} فعالية أخرى
                                  </div>
                                )}
                              </button>
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* نافذة تفاصيل الخلية المختارة (بطاقة من الأسفل على الموبايل ومتمركزة على الديسكتوب) */}
      {selectedCell && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto"
          onClick={() => setSelectedCell(null)}
        >
          <div
            onClick={e => e.stopPropagation()}
            className="bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl border border-slate-200 max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden"
          >
            {/* رأس النافذة */}
            <div className="bg-gradient-to-l from-slate-900 to-emerald-950 text-white px-5 py-4 flex items-start justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/15 text-emerald-200 text-[10px] font-extrabold">
                    <Store className="w-3 h-3" />
                    <span>{selectedCell.row.branchName}</span>
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-200 text-[10px] font-mono font-extrabold">
                    <Calendar className="w-3 h-3" />
                    <span>
                      {selectedCell.day
                        ? `${getWeekdayAr(selectedYear, selectedCell.month, selectedCell.day).label} ${selectedCell.day} ${ARABIC_MONTHS.find(m => m.num === selectedCell.month)?.name} ${selectedYear}`
                        : `${ARABIC_MONTHS.find(m => m.num === selectedCell.month)?.name} ${selectedYear}`}
                    </span>
                  </span>
                </div>
                <h4 className="text-sm sm:text-base font-extrabold text-white">
                  الإيفينتات المسجلة ({selectedCell.events.length} فعالية)
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCell(null)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer shrink-0"
                aria-label="إغلاق"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* قائمة الإيفينتات بالخلية */}
            <div className="p-4 sm:p-5 space-y-3 overflow-y-auto text-xs">
              {selectedCell.events.length > 1 &&
                !selectedCell.row.isOutdoorRow &&
                selectedCell.day &&
                new Set(
                  selectedCell.events
                    .filter(e => e.approvalStatus !== 'rejected')
                    .map(e => normalizeText(e.companyName))
                ).size > 1 && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-300 text-rose-900 font-extrabold flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>تنبيه: يوجد أكثر من شركة في نفس الفرع خلال هذا اليوم!</span>
                  </div>
                )}

              {selectedCell.events.map(ev => {
                const st = getStatusStyle(ev);
                const wa = buildWhatsAppApprovalLink({
                  companyName: ev.companyName,
                  phone: ev.requesterPhone,
                  requestNumber: ev.requestNumber,
                  scope: ev.scope,
                  approvalStatus: ev.approvalStatus || 'pending_approval',
                  adminResponseNote: ev.adminResponseNote,
                  branchSummaries: [
                    {
                      branchName: ev.branchName,
                      startDate: ev.startDate,
                      endDate: ev.endDate
                    }
                  ]
                });
                return (
                  <div
                    key={ev.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-900 text-white font-extrabold text-[11px]">
                            <Building2 className="w-3 h-3 text-amber-300" />
                            <span>{ev.companyName}</span>
                          </span>
                          <span className={`px-2 py-0.5 rounded-md border font-extrabold text-[10px] ${st.badge}`}>
                            {st.label}
                          </span>
                          {ev.requestNumber && (
                            <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md bg-white border border-slate-200 font-mono text-[10px] font-bold text-slate-700">
                              <Hash className="w-2.5 h-2.5 text-orange-600" />
                              {ev.requestNumber}
                            </span>
                          )}
                        </div>
                        <div className="font-extrabold text-slate-900 text-sm">
                          {ev.title}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600">
                      <span className="font-mono font-bold text-slate-800 inline-flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-emerald-700" />
                        من {ev.startDate} إلى {ev.endDate}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Users className="w-3.5 h-3.5 text-slate-500" />
                        {ev.promoterCount} بروموتر
                      </span>
                      <span>
                        المستهدف:{' '}
                        <strong className="font-mono text-slate-800">
                          {ev.targetSalesRevenue.toLocaleString('ar-EG')} ج.م
                        </strong>
                      </span>
                    </div>

                    {ev.adminResponseNote && ev.adminResponseNote.trim() && (
                      <div className="text-[11px] bg-orange-50 border border-orange-200 text-orange-950 rounded-lg px-2.5 py-1.5 flex items-start gap-1.5">
                        <MessageSquareText className="w-3.5 h-3.5 text-orange-600 shrink-0 mt-0.5" />
                        <span className="font-semibold whitespace-pre-line">
                          ملاحظات الإدارة: {ev.adminResponseNote}
                        </span>
                      </div>
                    )}

                    {/* أزرار إجراءات سريعة */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-200">
                      {canPreliminaryApprove && (!ev.approvalStatus || ev.approvalStatus === 'pending_approval') && (
                        <button
                          type="button"
                          onClick={() => {
                            onPreliminaryApproveSingle(ev.id);
                            setSelectedCell(null);
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[36px] rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-[11px] cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>موافقة مبدئية</span>
                        </button>
                      )}
                      {canFinalApprove && ev.approvalStatus !== 'approved' && (
                        <button
                          type="button"
                          onClick={() => {
                            onFinalApproveSingle(ev.id);
                            setSelectedCell(null);
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[36px] rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-extrabold text-[11px] cursor-pointer"
                        >
                          <CheckCheck className="w-3.5 h-3.5" />
                          <span>اعتماد نهائي</span>
                        </button>
                      )}
                      {(canManageEvents || canPreliminaryApprove || canFinalApprove) && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedCell(null);
                            onOpenReplyModal(ev);
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[36px] rounded-lg bg-amber-100 hover:bg-amber-200 text-orange-950 border border-amber-300 font-extrabold text-[11px] cursor-pointer"
                        >
                          <MessageSquareText className="w-3.5 h-3.5" />
                          <span>رد / ملاحظة</span>
                        </button>
                      )}
                      {canManageEvents && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedCell(null);
                            onOpenEditModal(ev);
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[36px] rounded-lg bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 font-bold text-[11px] cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>تعديل</span>
                        </button>
                      )}
                      <a
                        href={wa.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[36px] rounded-lg bg-green-600 hover:bg-green-700 text-white font-extrabold text-[11px]"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>واتساب</span>
                      </a>
                    </div>
                  </div>
                );
              })}

              {viewMode === 'year_months' && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedMonth(selectedCell.month);
                    setViewMode('month_days');
                    setSelectedCell(null);
                  }}
                  className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-xs cursor-pointer"
                >
                  عرض تفاصيل أيام شهر {ARABIC_MONTHS.find(m => m.num === selectedCell.month)?.name} كاملة
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
