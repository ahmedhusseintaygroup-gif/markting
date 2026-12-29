import React, { useState, useMemo, useEffect } from 'react';
import { useOptionalApp } from '../context/AppContext';
import { usePublicPortalData } from '../hooks/usePublicPortalData';
import {
  MarketingEvent,
  EventPromoter,
  OutdoorEventItem
} from '../types';
import {
  getApprovedBusyRangesForBranch,
  getOverlappingBusyRanges,
  formatOverlapDateRangeAr,
  BusyBranchDateRange
} from '../lib/eventConflicts';
import {
  submitExternalEventBookingViaRpc,
  trackEventRequestViaRpc,
  resubmitRejectedEventViaRpc
} from '../lib/supabase';
import { todayInCairo, currentYearInCairo } from '../lib/dateUtils';
import {
  Calendar,
  Store,
  Tent,
  Building2,
  CheckCircle2,
  Plus,
  Trash2,
  Sparkles,
  Percent,
  ArrowRight,
  Copy,
  Check,
  ShieldCheck,
  Package,
  Clock,
  Search,
  MessageSquareText,
  RefreshCw,
  XCircle,
  AlertCircle,
  Hash,
  Link2
} from 'lucide-react';

type EventScope = MarketingEvent['scope'];

interface BranchDateSchedule {
  startDate: string;
  endDate: string;
}

interface RecentRequestSummary {
  requestNumber: string;
  title: string;
  companyName: string;
  scope: EventScope;
  branchesCount: number;
  createdAt: string;
}

const RECENT_REQUESTS_STORAGE_KEY = 'tay_recent_event_requests_v1';
const MAX_ALEXANDRIA_INDOOR_BRANCHES = 6;
const MAX_INDOOR_DAYS_PER_BRANCH = 5;

const normalizeArabicText = (val?: string | null): string =>
  (val || '').trim().toLowerCase().replace(/[أإآ]/g, 'ا').replace(/\s+/g, ' ');

const isAlexandriaBranch = (branch?: { governorate?: string } | null): boolean =>
  normalizeArabicText(branch?.governorate).includes('اسكندرية');

const parseIsoUtcMs = (dateStr: string): number | null => {
  const parts = (dateStr || '').split('-').map(Number);
  if (parts.length !== 3 || parts.some(n => !Number.isFinite(n))) return null;
  const [y, m, d] = parts;
  return Date.UTC(y, m - 1, d);
};

const formatIsoUtc = (ms: number): string => {
  const dt = new Date(ms);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const getInclusiveDaysCount = (startStr: string, endStr: string): number => {
  const sMs = parseIsoUtcMs(startStr);
  const eMs = parseIsoUtcMs(endStr || startStr);
  if (sMs === null || eMs === null) return 1;
  if (eMs < sMs) return 1;
  return Math.floor((eMs - sMs) / 86400000) + 1;
};

const addDaysToIsoDate = (dateStr: string, daysToAdd: number): string => {
  const ms = parseIsoUtcMs(dateStr);
  if (ms === null) return dateStr;
  return formatIsoUtc(ms + daysToAdd * 86400000);
};

const clampEndDateForIndoor = (startStr: string, endStr: string): string => {
  if (!startStr) return endStr;
  if (!endStr || endStr < startStr) return startStr;
  if (getInclusiveDaysCount(startStr, endStr) > MAX_INDOOR_DAYS_PER_BRANCH) {
    return addDaysToIsoDate(startStr, MAX_INDOOR_DAYS_PER_BRANCH - 1);
  }
  return endStr;
};

const getMonthsForRange = (startStr: string, endStr: string): string[] => {
  const months = new Set<string>();
  if (startStr && startStr.length >= 7) months.add(startStr.slice(0, 7));
  if (endStr && endStr.length >= 7) months.add(endStr.slice(0, 7));
  return Array.from(months);
};

// دالة مساعدة للتحقق من قاعدة يوم 22 للشهر السابق لتاريخ بداية محدد
const evaluateDay22Rule = (
  targetStartDate: string,
  submittedDate: string
): { compliant: boolean; text: string } => {
  const startParts = (targetStartDate || '2026-11-10').split('-').map(Number);
  const bookParts = (submittedDate || '2026-10-22').split('-').map(Number);
  const evYear = startParts[0] || 2026;
  const evMonth = startParts[1] || 11;
  const bkYear = bookParts[0] || 2026;
  const bkMonth = bookParts[1] || 10;
  const bkDay = bookParts[2] || 22;

  const expectedPrevMonth = evMonth === 1 ? 12 : evMonth - 1;
  const expectedPrevYear = evMonth === 1 ? evYear - 1 : evYear;

  if (bkYear < expectedPrevYear || (bkYear === expectedPrevYear && bkMonth < expectedPrevMonth)) {
    return { compliant: true, text: 'مطابق ومسبوق قبل يوم 22' };
  }
  if (bkYear === expectedPrevYear && bkMonth === expectedPrevMonth && bkDay <= 22) {
    return { compliant: true, text: `مطابق لقاعدة يوم 22 (${bkDay}/${bkMonth})` };
  }
  return { compliant: false, text: `تاريخ التقديم متأخر عن يوم 22 (${submittedDate})` };
};

interface ExternalEventBookingViewProps {
  initialScope?: 'all' | 'internal_branch' | 'outdoor_campaign';
  onBackToAdmin?: () => void;
}

export const ExternalEventBookingView: React.FC<ExternalEventBookingViewProps> = ({
  initialScope = 'all',
  onBackToAdmin
}) => {
  const appCtx = useOptionalApp();
  const isStandalone = !appCtx;
  const publicData = usePublicPortalData(isStandalone);

  const branches = appCtx ? appCtx.branches : publicData.branches;
  const companies = appCtx ? appCtx.companies : [];
  const events = appCtx ? appCtx.events : [];
  const eventsRealtimeStatus = appCtx ? appCtx.eventsRealtimeStatus : 'offline';
  const lastEventsSyncAt = appCtx ? appCtx.lastEventsSyncAt : publicData.lastSyncedAt;
  const isSyncingToCloud = appCtx ? appCtx.isSyncingToCloud : publicData.isLoading;
  const refreshAvailability = appCtx
    ? appCtx.refreshEventsFromCloud
    : publicData.refreshPublicAvailability;

  // قراءة رقم طلب للمتابعة من الرابط إن وجد (?track=TAY-...)
  const initialTrackCode = useMemo(() => {
    if (typeof window === 'undefined') return '';
    const params = new URLSearchParams(window.location.search);
    return (params.get('track') || params.get('request') || '').trim();
  }, []);

  // التبويب الرئيسي: حجز جديد | متابعة طلب سابق برقم الطلب ومعرفة الرد
  const [portalMode, setPortalMode] = useState<'book' | 'track'>(
    initialTrackCode ? 'track' : 'book'
  );

  const [selectedScope, setSelectedScope] = useState<EventScope>(
    initialScope === 'outdoor_campaign' ? 'outdoor_campaign' : 'internal_branch'
  );

  // بيانات الشركة والجهة الحاجزة
  const [companyMode, setCompanyMode] = useState<'existing' | 'new'>(() =>
    companies.length > 0 ? 'existing' : 'new'
  );
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>(companies[0]?.id || '');
  const [newCompanyName, setNewCompanyName] = useState<string>('');
  const [contactPerson, setContactPerson] = useState<string>('');
  const [contactPhone, setContactPhone] = useState<string>('');
  const [contactEmail, setContactEmail] = useState<string>('');

  // البيانات الأساسية للإيفينت
  const [title, setTitle] = useState<string>('');
  const [campaignType, setCampaignType] = useState<string>(
    initialScope === 'outdoor_campaign'
      ? 'قافلة طبية وجناح خارجي (Outdoor)'
      : 'عروض وحملات ترويجية داخل الصيدلية (Indoor)'
  );
  const [bookingYear, setBookingYear] = useState<number>(2027);
  const [startDate, setStartDate] = useState<string>('2027-01-10');
  const [endDate, setEndDate] = useState<string>(() =>
    initialScope === 'outdoor_campaign' ? '2027-01-16' : '2027-01-14'
  );
  const [bookingDate, setBookingDate] = useState<string>(todayInCairo());
  const [promoterCount, setPromoterCount] = useState<number>(
    initialScope === 'outdoor_campaign' ? 4 : 2
  );
  const [targetSales, setTargetSales] = useState<number>(
    initialScope === 'outdoor_campaign' ? 95000 : 110000
  );
  const [actualSales] = useState<number>(0);
  const [notes, setNotes] = useState<string>('');
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // بيانات خاصة بالإيفينت الداخلي (Indoor) - إمكانية اختيار أكثر من فرع وكل فرع بتاريخه الخاص
  const [indoorBranchIds, setIndoorBranchIds] = useState<string[]>(() =>
    branches[0]?.id ? [branches[0].id] : []
  );
  const [indoorBranchSchedules, setIndoorBranchSchedules] = useState<
    Record<string, BranchDateSchedule>
  >(() =>
    branches[0]?.id
      ? { [branches[0].id]: { startDate: '2027-01-10', endDate: '2027-01-14' } }
      : {}
  );
  const [branchSearch, setBranchSearch] = useState<string>('');
  const [branchGovFilter, setBranchGovFilter] = useState<string>('all');
  const [branchClassFilter, setBranchClassFilter] = useState<string>('all');
  const [branchLimitNotice, setBranchLimitNotice] = useState<string | null>(null);
  const [offerTitle, setOfferTitle] = useState<string>('خصم 25% + هدية فورية عند الشراء');
  const [discountPct, setDiscountPct] = useState<number>(25);

  // بيانات خاصة بالإيفينت الخارجي (Outdoor)
  const [grossProfitPct, setGrossProfitPct] = useState<number>(28);
  const [availableItems, setAvailableItems] = useState<OutdoorEventItem[]>([
    { id: 'itm-1', name: 'منتجات العناية بالبشرة والواقي الشمسي', quantityOrNotes: '120 عبوة متنوعة' },
    { id: 'itm-2', name: 'أجهزة قياس السكر والضغط ومستلزمات الفحص', quantityOrNotes: '35 جهاز + شرائط' }
  ]);
  const [availableItemsSummary, setAvailableItemsSummary] = useState<string>('');
  const [newItemName, setNewItemName] = useState<string>('');
  const [newItemNotes, setNewItemNotes] = useState<string>('');

  // حالة متابعة الطلبات السابقة برقم الطلب
  const [trackQuery, setTrackQuery] = useState<string>(initialTrackCode);
  const [activeTrackedQuery, setActiveTrackedQuery] = useState<string>(initialTrackCode);
  const [isRefreshingTrack, setIsRefreshingTrack] = useState<boolean>(false);
  const [rpcTrackedEvents, setRpcTrackedEvents] = useState<MarketingEvent[]>([]);
  const [recentRequests, setRecentRequests] = useState<RecentRequestSummary[]>(() => {
    try {
      const saved = localStorage.getItem(RECENT_REQUESTS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        return Array.isArray(parsed) ? parsed : [];
      }
    } catch {
      // ignore
    }
    return [];
  });

  // حالة تأكيد الحجز
  const [submittedBooking, setSubmittedBooking] = useState<{
    referenceCode: string;
    title: string;
    scope: EventScope;
    companyName: string;
    branchItems: Array<{
      branchId: string;
      branchCode: string;
      branchName: string;
      governorate: string;
      startDate: string;
      endDate: string;
    }>;
    startDate: string;
    endDate: string;
    promoterCount: number;
    targetSales: number;
  } | null>(null);

  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedRefCode, setCopiedRefCode] = useState(false);
  const [copiedTrackLink, setCopiedTrackLink] = useState(false);

  // حالة تغيير الفرع لطلب مرفوض وإعادة إرساله على نفس رقم الطلب
  const [rebookTargetEvent, setRebookTargetEvent] = useState<MarketingEvent | null>(null);
  const [rebookBranchId, setRebookBranchId] = useState<string>('');
  const [rebookStartDate, setRebookStartDate] = useState<string>('');
  const [rebookEndDate, setRebookEndDate] = useState<string>('');
  const [rebookNote, setRebookNote] = useState<string>('');
  const [rebookBranchSearch, setRebookBranchSearch] = useState<string>('');
  const [rebookGovFilter, setRebookGovFilter] = useState<string>('all');
  const [rebookError, setRebookError] = useState<string | null>(null);
  const [isRebooking, setIsRebooking] = useState<boolean>(false);
  const [rebookSuccessMsg, setRebookSuccessMsg] = useState<string | null>(null);

  // مزامنة وضع الشركة ومعرف الشركة المختارة عند تحميل الشركات من السحابة
  useEffect(() => {
    if (companies.length === 0) {
      setCompanyMode('new');
      setSelectedCompanyId('');
    } else if (!selectedCompanyId || !companies.some(c => c.id === selectedCompanyId)) {
      setSelectedCompanyId(companies[0].id);
    }
  }, [companies, selectedCompanyId]);

  // مزامنة معرفات الفروع المختارة إذا تم تحديثها من السحابة (مع احترام حد الإسكندرية 6 فروع فقط)
  useEffect(() => {
    if (branches.length === 0) return;
    setIndoorBranchIds(prev => {
      const validIds = prev.filter(id => branches.some(b => b.id === id));
      let alexUsed = 0;
      const cappedIds = validIds.filter(id => {
        const br = branches.find(b => b.id === id);
        if (isAlexandriaBranch(br)) {
          if (alexUsed >= MAX_ALEXANDRIA_INDOOR_BRANCHES) return false;
          alexUsed += 1;
        }
        return true;
      });
      if (cappedIds.length === prev.length) return prev;
      if (cappedIds.length > 0) return cappedIds;
      return branches[0]?.id ? [branches[0].id] : [];
    });
  }, [branches]);

  // عند فتح رابط متابعة طلب (?track=TAY-...) اجلب أحدث حالة عبر دالة RPC المخصصة
  useEffect(() => {
    if (!initialTrackCode) return;
    setIsRefreshingTrack(true);
    Promise.all([
      trackEventRequestViaRpc(initialTrackCode, branches).then(res => {
        if (res.success) setRpcTrackedEvents(res.events);
      }),
      refreshAvailability()
    ]).finally(() => setIsRefreshingTrack(false));
  }, [initialTrackCode, refreshAvailability]);

  // ضمان مزامنة الفروع المختارة مع جدول مواعيدها (بحد أقصى 5 أيام للفرع)
  useEffect(() => {
    const safeDefaultEnd = clampEndDateForIndoor(startDate, endDate);
    setIndoorBranchSchedules(prev => {
      let changed = false;
      const next = { ...prev };
      for (const bId of indoorBranchIds) {
        if (!next[bId]) {
          next[bId] = { startDate, endDate: safeDefaultEnd };
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [indoorBranchIds, startDate, endDate]);

  // التبديل بين داخلي وخارجي
  const handleSwitchScope = (scope: EventScope) => {
    setSelectedScope(scope);
    setFormError(null);
    if (scope === 'internal_branch') {
      setCampaignType('عروض وحملات ترويجية داخل الصيدلية (Indoor)');
      setPromoterCount(2);
      setTargetSales(110000);
      setEndDate(prev => clampEndDateForIndoor(startDate, prev));
    } else {
      setCampaignType('قافلة طبية وجناح خارجي (Outdoor)');
      setPromoterCount(4);
      setTargetSales(95000);
    }
  };

  // قائمة المحافظات والكلاسات المتاحة للفلترة السريعة
  const availableGovernorates = useMemo(() => {
    return Array.from(new Set(branches.map(b => b.governorate)));
  }, [branches]);

  const availableClassTiers = useMemo(() => {
    return Array.from(new Set(branches.map(b => b.classTier).filter(Boolean)));
  }, [branches]);

  // فلترة الفروع للبحث السريع والمحافظة والكلاس
  const filteredBranches = useMemo(() => {
    return branches.filter(b => {
      const matchesGov = branchGovFilter === 'all' || b.governorate === branchGovFilter;
      if (!matchesGov) return false;
      const matchesClass = branchClassFilter === 'all' || b.classTier === branchClassFilter;
      if (!matchesClass) return false;
      if (!branchSearch.trim()) return true;
      const q = branchSearch.toLowerCase();
      return (
        b.name.toLowerCase().includes(q) ||
        b.code.toLowerCase().includes(q) ||
        b.district.toLowerCase().includes(q) ||
        b.governorate.toLowerCase().includes(q) ||
        b.classTier.toLowerCase().includes(q)
      );
    });
  }, [branches, branchSearch, branchGovFilter, branchClassFilter]);

  const selectedAlexandriaCount = useMemo(() => {
    return indoorBranchIds.filter(id => isAlexandriaBranch(branches.find(b => b.id === id))).length;
  }, [indoorBranchIds, branches]);

  const toggleIndoorBranch = (branchId: string) => {
    setFormError(null);
    if (indoorBranchIds.includes(branchId)) {
      setBranchLimitNotice(null);
      setIndoorBranchIds(prev => prev.filter(id => id !== branchId));
      return;
    }
    const targetBranch = branches.find(b => b.id === branchId);
    if (isAlexandriaBranch(targetBranch) && selectedAlexandriaCount >= MAX_ALEXANDRIA_INDOOR_BRANCHES) {
      setBranchLimitNotice(
        `الحد الأقصى لحجز فروع الإسكندرية هو ${MAX_ALEXANDRIA_INDOOR_BRANCHES} فروع فقط في الطلب، أما باقي المحافظات فالعدد مفتوح.`
      );
      return;
    }
    setBranchLimitNotice(null);
    const safeDefaultEnd = clampEndDateForIndoor(startDate, endDate);
    setIndoorBranchIds(prev => (prev.includes(branchId) ? prev : [...prev, branchId]));
    setIndoorBranchSchedules(curr => ({
      ...curr,
      [branchId]: curr[branchId] || { startDate, endDate: safeDefaultEnd }
    }));
  };

  const selectAllFilteredIndoorBranches = () => {
    setFormError(null);
    const candidateBranches = filteredBranches.filter(b => !indoorBranchIds.includes(b.id));
    if (candidateBranches.length === 0) return;

    const remainingAlex = Math.max(0, MAX_ALEXANDRIA_INDOOR_BRANCHES - selectedAlexandriaCount);
    const nonAlexIds = candidateBranches.filter(b => !isAlexandriaBranch(b)).map(b => b.id);
    const alexCandidates = candidateBranches.filter(b => isAlexandriaBranch(b)).map(b => b.id);
    const alexToAdd = alexCandidates.slice(0, remainingAlex);
    const toAdd = [...nonAlexIds, ...alexToAdd];

    if (toAdd.length === 0 && alexCandidates.length > 0) {
      setBranchLimitNotice(
        `الحد الأقصى لحجز فروع الإسكندرية هو ${MAX_ALEXANDRIA_INDOOR_BRANCHES} فروع فقط في الطلب، أما باقي المحافظات فالعدد مفتوح.`
      );
      return;
    }

    if (alexCandidates.length > remainingAlex) {
      setBranchLimitNotice(
        `تم تحديد كافة فروع المحافظات الأخرى مع الالتزام بالحد الأقصى لفروع الإسكندرية (${MAX_ALEXANDRIA_INDOOR_BRANCHES} فروع فقط).`
      );
    } else {
      setBranchLimitNotice(null);
    }

    const safeDefaultEnd = clampEndDateForIndoor(startDate, endDate);
    setIndoorBranchIds(prev => Array.from(new Set([...prev, ...toAdd])));
    setIndoorBranchSchedules(curr => {
      const next = { ...curr };
      toAdd.forEach(id => {
        if (!next[id]) {
          next[id] = { startDate, endDate: safeDefaultEnd };
        }
      });
      return next;
    });
  };

  const clearIndoorBranchesSelection = () => {
    setBranchLimitNotice(null);
    setIndoorBranchIds([]);
  };

  // تحديث تاريخ بداية أو نهاية فرع محدد (بحد أقصى 5 أيام للفرع الواحد)
  const updateSingleBranchSchedule = (
    branchId: string,
    field: 'startDate' | 'endDate',
    value: string
  ) => {
    let clampedNotice = false;
    setIndoorBranchSchedules(prev => {
      const current = prev[branchId] || {
        startDate,
        endDate: clampEndDateForIndoor(startDate, endDate)
      };
      const updated: BranchDateSchedule = { ...current, [field]: value };
      if (field === 'startDate' && updated.endDate < value) {
        updated.endDate = value;
      }
      if (field === 'endDate' && value < updated.startDate) {
        updated.endDate = updated.startDate;
      }
      const clampedEnd = clampEndDateForIndoor(updated.startDate, updated.endDate);
      if (clampedEnd !== updated.endDate) {
        updated.endDate = clampedEnd;
        clampedNotice = true;
      }
      return {
        ...prev,
        [branchId]: updated
      };
    });
    if (clampedNotice) {
      setBranchLimitNotice(
        `أقصى مدة حجز مسموحة للفرع الواحد هي ${MAX_INDOOR_DAYS_PER_BRANCH} أيام فقط، تم ضبط تاريخ النهاية تلقائياً.`
      );
    }
  };

  // تغيير سنة الحجز (مثلاً 2026 أو 2027 أو 2028) وتحديث تواريخ الإيفينت والفروع المختارة تلقائياً
  const applyBookingYear = (targetYear: number) => {
    setBookingYear(targetYear);
    const shiftDateYear = (dStr: string, fallbackMd: string) => {
      const parts = (dStr || '').split('-');
      if (parts.length === 3) {
        return `${targetYear}-${parts[1]}-${parts[2]}`;
      }
      return `${targetYear}-${fallbackMd}`;
    };

    const nextStart = shiftDateYear(startDate, '01-10');
    const rawNextEnd = shiftDateYear(endDate, '01-14');
    const nextEnd =
      selectedScope === 'internal_branch'
        ? clampEndDateForIndoor(nextStart, rawNextEnd)
        : rawNextEnd < nextStart
        ? nextStart
        : rawNextEnd;
    setStartDate(nextStart);
    setEndDate(nextEnd);

    setIndoorBranchSchedules(prev => {
      const next: Record<string, BranchDateSchedule> = {};
      Object.entries(prev).forEach(([bId, sched]) => {
        const bStart = shiftDateYear(sched.startDate, '01-10');
        const bEnd = shiftDateYear(sched.endDate, '01-14');
        next[bId] = {
          startDate: bStart,
          endDate: clampEndDateForIndoor(bStart, bEnd)
        };
      });
      return next;
    });
  };

  // تطبيق التاريخ الافتراضي على جميع الفروع المختارة دفعة واحدة
  const applyDefaultDatesToAllSelectedBranches = () => {
    const safeEnd = clampEndDateForIndoor(startDate, endDate);
    if (safeEnd !== endDate) {
      setEndDate(safeEnd);
    }
    setIndoorBranchSchedules(prev => {
      const next = { ...prev };
      indoorBranchIds.forEach(bId => {
        next[bId] = { startDate, endDate: safeEnd };
      });
      return next;
    });
  };

  // تفاصيل الفروع المختارة بالترتيب مع تواريخها
  const selectedIndoorBranchRows = useMemo(() => {
    return indoorBranchIds
      .map(id => branches.find(b => b.id === id))
      .filter((b): b is NonNullable<typeof b> => Boolean(b))
      .map(b => {
        const sched = indoorBranchSchedules[b.id] || {
          startDate,
          endDate: clampEndDateForIndoor(startDate, endDate)
        };
        const rowStart = sched.startDate || startDate;
        const rowEnd = clampEndDateForIndoor(rowStart, sched.endDate || endDate);
        return {
          branch: b,
          startDate: rowStart,
          endDate: rowEnd,
          durationDays: getInclusiveDaysCount(rowStart, rowEnd)
        };
      });
  }, [indoorBranchIds, branches, indoorBranchSchedules, startDate, endDate]);

  // كشف تكرار حجز نفس الفرع لنفس الشركة في نفس الشهر (عند توفر سجل الفعاليات)
  const duplicateCompanyBranchMonthMap = useMemo(() => {
    const map = new Map<string, string>();
    if (selectedScope !== 'internal_branch' || events.length === 0) return map;

    const chosenExisting =
      companyMode === 'existing' ? companies.find(c => c.id === selectedCompanyId) : undefined;
    const effCompId = chosenExisting?.id || '';
    const effCompNameNorm = normalizeArabicText(chosenExisting ? chosenExisting.name : newCompanyName);
    if (!effCompId && !effCompNameNorm) return map;

    selectedIndoorBranchRows.forEach(row => {
      const rowMonths = getMonthsForRange(row.startDate, row.endDate);
      const rowBranchNameNorm = normalizeArabicText(row.branch.name);

      const conflict = events.find(ev => {
        if (ev.scope !== 'internal_branch') return false;
        if (ev.approvalStatus === 'rejected') return false;

        const sameCompany =
          (effCompId && ev.companyId === effCompId) ||
          (effCompNameNorm && normalizeArabicText(ev.companyName) === effCompNameNorm);
        if (!sameCompany) return false;

        const sameBranch =
          ev.branchId === row.branch.id ||
          (rowBranchNameNorm && normalizeArabicText(ev.branchName) === rowBranchNameNorm);
        if (!sameBranch) return false;

        const evMonths = getMonthsForRange(ev.startDate, ev.endDate || ev.startDate);
        return rowMonths.some(m => evMonths.includes(m));
      });

      if (conflict) {
        const conflictMonth =
          getMonthsForRange(conflict.startDate, conflict.endDate || conflict.startDate).find(m =>
            rowMonths.includes(m)
          ) || rowMonths[0];
        map.set(row.branch.id, conflictMonth || '');
      }
    });

    return map;
  }, [
    selectedScope,
    events,
    companyMode,
    companies,
    selectedCompanyId,
    newCompanyName,
    selectedIndoorBranchRows
  ]);

  // حساب الفترات المحجوزة مسبقاً لكل فرع (دون كشف أسماء الشركات أو بياناتها الخاصة لحماية الخصوصية)
  const branchBusyRangesMap = useMemo(() => {
    const map = new Map<string, BusyBranchDateRange[]>();
    if (!isStandalone) {
      branches.forEach(b => {
        map.set(b.id, getApprovedBusyRangesForBranch(b.id, b.name, events));
      });
      return map;
    }

    const norm = (val?: string) => (val || '').trim().toLowerCase().replace(/\s+/g, ' ');
    branches.forEach(b => {
      const targetName = norm(b.name);
      const ranges: BusyBranchDateRange[] = publicData.eventBusyRanges
        .filter(r => {
          const sameId = Boolean(r.branchId && r.branchId === b.id);
          const sameName = Boolean(targetName && r.branchName && norm(r.branchName) === targetName);
          return sameId || sameName;
        })
        .map(r => ({
          startDate: r.startDate,
          endDate: r.endDate >= r.startDate ? r.endDate : r.startDate,
          status: r.status
        }))
        .sort((a, bRange) => a.startDate.localeCompare(bRange.startDate));
      map.set(b.id, ranges);
    });
    return map;
  }, [isStandalone, branches, events, publicData.eventBusyRanges]);

  const selectedBranchOverlaps = useMemo(() => {
    if (selectedScope !== 'internal_branch') return [];
    const list: Array<{
      branchId: string;
      branchName: string;
      branchCode: string;
      overlaps: Array<{ overlapStart: string; overlapEnd: string; status: 'approved' | 'preliminary_approved' }>;
    }> = [];
    selectedIndoorBranchRows.forEach(row => {
      const busy = branchBusyRangesMap.get(row.branch.id) || [];
      const overlaps = getOverlappingBusyRanges(row.startDate, row.endDate, busy);
      if (overlaps.length > 0) {
        list.push({
          branchId: row.branch.id,
          branchName: row.branch.name,
          branchCode: row.branch.code,
          overlaps
        });
      }
    });
    return list;
  }, [selectedScope, selectedIndoorBranchRows, branchBusyRangesMap]);

  // قائمة الفروع المفلترة داخل نافذة تغيير الفرع لطلب مرفوض
  const rebookFilteredBranches = useMemo(() => {
    const q = rebookBranchSearch.trim().toLowerCase();
    return branches.filter(b => {
      if (rebookGovFilter !== 'all' && b.governorate !== rebookGovFilter) return false;
      if (!q) return true;
      return (
        b.name.toLowerCase().includes(q) ||
        b.code.toLowerCase().includes(q) ||
        b.governorate.toLowerCase().includes(q) ||
        (b.district || '').toLowerCase().includes(q)
      );
    });
  }, [branches, rebookBranchSearch, rebookGovFilter]);

  const rebookSelectedBranch = useMemo(
    () => branches.find(b => b.id === rebookBranchId) || null,
    [branches, rebookBranchId]
  );

  const rebookOverlaps = useMemo(() => {
    if (!rebookBranchId || !rebookStartDate) return [];
    const busy = branchBusyRangesMap.get(rebookBranchId) || [];
    return getOverlappingBusyRanges(
      rebookStartDate,
      rebookEndDate && rebookEndDate >= rebookStartDate ? rebookEndDate : rebookStartDate,
      busy
    );
  }, [rebookBranchId, rebookStartDate, rebookEndDate, branchBusyRangesMap]);

  const openRebookBranchModal = (ev: MarketingEvent) => {
    setRebookTargetEvent(ev);
    setRebookBranchId(ev.branchId);
    setRebookStartDate(ev.startDate);
    setRebookEndDate(ev.endDate || ev.startDate);
    setRebookNote('');
    setRebookBranchSearch('');
    setRebookGovFilter('all');
    setRebookError(null);
  };

  const handleConfirmRebookBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rebookTargetEvent) return;
    setRebookError(null);

    const chosenBranch = branches.find(b => b.id === rebookBranchId);
    if (!chosenBranch) {
      setRebookError('يرجى اختيار الفرع البديل أولاً.');
      return;
    }
    if (!rebookStartDate) {
      setRebookError('يرجى تحديد تاريخ بداية الفعالية.');
      return;
    }
    const safeEnd = rebookEndDate && rebookEndDate >= rebookStartDate ? rebookEndDate : rebookStartDate;

    if (
      rebookTargetEvent.scope === 'internal_branch' &&
      getInclusiveDaysCount(rebookStartDate, safeEnd) > MAX_INDOOR_DAYS_PER_BRANCH
    ) {
      setRebookError(
        `أقصى مدة حجز مسموحة للفرع الواحد هي ${MAX_INDOOR_DAYS_PER_BRANCH} أيام فقط.`
      );
      return;
    }

    const isSameBranch =
      chosenBranch.id === rebookTargetEvent.branchId ||
      chosenBranch.name.trim() === rebookTargetEvent.branchName.trim();
    const isSameDates =
      rebookStartDate === rebookTargetEvent.startDate &&
      safeEnd === (rebookTargetEvent.endDate || rebookTargetEvent.startDate);

    if (isSameBranch && isSameDates) {
      setRebookError('يرجى اختيار فرع بديل مختلف أو تعديل الموعد قبل إعادة الإرسال.');
      return;
    }

    setIsRebooking(true);
    try {
      const res = appCtx
        ? await appCtx.resubmitRejectedEventAsync(rebookTargetEvent.id, {
            branchId: chosenBranch.id,
            branchName: chosenBranch.name,
            startDate: rebookStartDate,
            endDate: safeEnd,
            customerNote: rebookNote
          })
        : await resubmitRejectedEventViaRpc(rebookTargetEvent.id, {
            requestNumber: rebookTargetEvent.requestNumber,
            branchId: chosenBranch.id,
            branchName: chosenBranch.name,
            startDate: rebookStartDate,
            endDate: safeEnd,
            customerNote: rebookNote
          });
      if (!res.success) {
        setRebookError(
          res.error || 'عذراً، تعذر حفظ التعديل وإعادة إرسال الطلب حالياً. يرجى التأكد من اتصال الإنترنت والمحاولة مرة أخرى.'
        );
        return;
      }

      if (isStandalone) {
        await fetchTrackedViaRpc(activeTrackedQuery || rebookTargetEvent.requestNumber || '');
        await refreshAvailability();
      }

      setRebookTargetEvent(null);
      setRebookSuccessMsg(
        `تم تعديل الطلب إلى "${chosenBranch.name}" (${rebookStartDate} ← ${safeEnd}) بنجاح. الطلب الآن قيد المراجعة مرة أخرى على نفس رقم الطلب.`
      );
      setTimeout(() => setRebookSuccessMsg(null), 8000);
    } catch {
      setRebookError('عذراً، حدث عطل مؤقت أثناء حفظ التعديل. يرجى المحاولة مرة أخرى بعد لحظات.');
    } finally {
      setIsRebooking(false);
    }
  };

  // التحقق من قاعدة يوم 22 للشهر السابق
  const day22RuleStatus = useMemo(() => {
    const earliestStart =
      selectedScope === 'internal_branch' && selectedIndoorBranchRows.length > 0
        ? selectedIndoorBranchRows
            .map(r => r.startDate)
            .sort()[0] || startDate
        : startDate;
    return evaluateDay22Rule(earliestStart, bookingDate);
  }, [selectedScope, selectedIndoorBranchRows, startDate, bookingDate]);

  // حساب إجمالي الربح المتوقع للإيفينت الخارجي
  const outdoorGrossProfitAmount = useMemo(() => {
    const baseSales = Number(actualSales) > 0 ? Number(actualSales) : Number(targetSales) || 0;
    return Math.round(baseSales * ((Number(grossProfitPct) || 0) / 100));
  }, [actualSales, targetSales, grossProfitPct]);

  // دوال إدارة الأصناف للإيفينت الخارجي
  const addAvailableItemRow = (customName?: string, customNotes?: string) => {
    const nameToUse = (customName !== undefined ? customName : newItemName).trim();
    const notesToUse = (customNotes !== undefined ? customNotes : newItemNotes).trim();
    if (!nameToUse) return;
    setAvailableItems(prev => [
      ...prev,
      {
        id: `itm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: nameToUse,
        quantityOrNotes: notesToUse || undefined
      }
    ]);
    if (customName === undefined) {
      setNewItemName('');
      setNewItemNotes('');
    }
  };

  const updateAvailableItemRow = (id: string, patch: Partial<OutdoorEventItem>) => {
    setAvailableItems(prev => prev.map(item => (item.id === id ? { ...item, ...patch } : item)));
  };

  const removeAvailableItemRow = (id: string) => {
    setAvailableItems(prev => prev.filter(item => item.id !== id));
  };

  const handleCopyCurrentLink = () => {
    const url = `${window.location.origin}${window.location.pathname}?booking=${
      selectedScope === 'internal_branch' ? 'indoor' : 'outdoor'
    }`;
    navigator.clipboard.writeText(url);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2500);
  };

  const buildTrackDirectLink = (refCode: string) => {
    if (typeof window === 'undefined') return `?booking=indoor&track=${refCode}`;
    return `${window.location.origin}${window.location.pathname}?booking=${
      selectedScope === 'internal_branch' ? 'indoor' : 'outdoor'
    }&track=${encodeURIComponent(refCode)}`;
  };

  const saveRecentRequest = (entry: RecentRequestSummary) => {
    setRecentRequests(prev => {
      const next = [entry, ...prev.filter(r => r.requestNumber !== entry.requestNumber)].slice(0, 12);
      try {
        localStorage.setItem(RECENT_REQUESTS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore quota errors
      }
      return next;
    });
  };

  const handleSubmitBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setFormError(null);
    const isOutdoor = selectedScope === 'outdoor_campaign';

    if (!isOutdoor && selectedIndoorBranchRows.length === 0) {
      setFormError('يرجى اختيار فرع واحد على الأقل لتسجيل حجز الإيفينت الداخلي وتحديد تاريخه.');
      return;
    }

    if (!isOutdoor) {
      const alexCount = selectedIndoorBranchRows.filter(r => isAlexandriaBranch(r.branch)).length;
      if (alexCount > MAX_ALEXANDRIA_INDOOR_BRANCHES) {
        setFormError(
          `الحد الأقصى لحجز فروع الإسكندرية هو ${MAX_ALEXANDRIA_INDOOR_BRANCHES} فروع فقط في الطلب، أما باقي المحافظات فالعدد مفتوح.`
        );
        return;
      }

      const overDurationBranch = selectedIndoorBranchRows.find(
        r => getInclusiveDaysCount(r.startDate, r.endDate) > MAX_INDOOR_DAYS_PER_BRANCH
      );
      if (overDurationBranch) {
        setFormError(
          `أقصى مدة حجز مسموحة للفرع الواحد هي ${MAX_INDOOR_DAYS_PER_BRANCH} أيام فقط (تم تجاوز المدة في ${overDurationBranch.branch.name}).`
        );
        return;
      }

      if (duplicateCompanyBranchMonthMap.size > 0) {
        const firstEntry = Array.from(duplicateCompanyBranchMonthMap.entries())[0];
        const dupRow = selectedIndoorBranchRows.find(r => r.branch.id === firstEntry[0]);
        setFormError(
          `لا يجوز حجز نفس الفرع لنفس الشركة مرتين في نفس الشهر (${dupRow?.branch.name || ''}${firstEntry[1] ? ` — شهر ${firstEntry[1]}` : ''}).`
        );
        return;
      }
    }

    if (isOutdoor && (!startDate || (endDate && endDate < startDate))) {
      setFormError('يرجى التأكد من أن تاريخ نهاية الإيفينت لا يسبق تاريخ البداية.');
      return;
    }

    // تحديد الشركة مع التحقق من البيانات الأساسية عند تسجيل شركة جديدة
    let company = companyMode === 'existing' ? companies.find(c => c.id === selectedCompanyId) : undefined;
    const needsNewCompany = companyMode === 'new' || !company;
    if (needsNewCompany) {
      const nameToUse = newCompanyName.trim();
      if (!nameToUse) {
        setFormError('يرجى إدخال اسم الشركة أو الجهة الحاجزة.');
        return;
      }
      if (!contactPerson.trim()) {
        setFormError('يرجى إدخال اسم مسؤول التواصل بالشركة.');
        return;
      }
      if (!contactPhone.trim()) {
        setFormError('يرجى إدخال رقم الهاتف للتواصل ومتابعة حالة الطلب.');
        return;
      }
    }

    setIsSubmitting(true);
    try {
      const chosenExistingCompany = companyMode === 'existing' ? companies.find(c => c.id === selectedCompanyId) : undefined;
      const effectiveCompanyName = chosenExistingCompany ? chosenExistingCompany.name : newCompanyName.trim();
      const effectiveContactPerson = contactPerson.trim() || chosenExistingCompany?.contactPerson || 'مسؤول التواصل';
      const effectiveContactPhone = contactPhone.trim() || chosenExistingCompany?.phone || '';
      const effectiveContactEmail = contactEmail.trim() || chosenExistingCompany?.email || '';

      // توليد رقم طلب مرجعي فريد يحمل سنة الحجز الفعلية للرجوع إليه ومعرفة رد الإدارة
      const earliestDateForCode =
        !isOutdoor && selectedIndoorBranchRows.length > 0
          ? selectedIndoorBranchRows.map(r => r.startDate).sort()[0] || startDate
          : startDate;
      const yearStr = Number((earliestDateForCode || '').split('-')[0]) || bookingYear || currentYearInCairo();
      const randomDigits = Math.floor(100000 + Math.random() * 900000);
      const refCode = isOutdoor
        ? `TAY-OUT-${yearStr}-${randomDigits}`
        : `TAY-IN-${yearStr}-${randomDigits}`;

      const finalTitle =
        title.trim() ||
        (isOutdoor
          ? `قافلة وإيفينت خارجي - ${effectiveCompanyName}`
          : `إيفينت وحملة ترويجية - ${effectiveCompanyName}`);

      const contactInfoNote =
        effectiveContactPerson || effectiveContactPhone
          ? `[رقم الطلب: ${refCode} | المسؤول: ${effectiveContactPerson} | ت: ${effectiveContactPhone || '-'}] `
          : `[رقم الطلب: ${refCode}] `;

      const finalItemsForRpc: OutdoorEventItem[] = isOutdoor
        ? [
            ...availableItems.filter(i => i.name.trim() !== ''),
            ...(newItemName.trim()
              ? [
                  {
                    id: `itm-${Date.now()}`,
                    name: newItemName.trim(),
                    quantityOrNotes: newItemNotes.trim() || undefined
                  }
                ]
              : [])
          ]
        : [];

      // المحاولة الأولى: إرسال الطلب عبر دالة RPC المعتمدة للزوار الخارجيين (دون INSERT مباشر لـ anon)
      const rpcRes = await submitExternalEventBookingViaRpc({
        requestNumber: refCode,
        scope: isOutdoor ? 'outdoor_campaign' : 'internal_branch',
        companyName: effectiveCompanyName,
        contactPerson: effectiveContactPerson,
        contactPhone: effectiveContactPhone,
        contactEmail: effectiveContactEmail || undefined,
        title: finalTitle,
        campaignType,
        bookingSubmittedDate: bookingDate,
        promoterCount: Number(promoterCount),
        targetSalesRevenue: Number(targetSales),
        promotionalOfferTitle: isOutdoor ? undefined : offerTitle,
        discountPercentage: isOutdoor ? undefined : Number(discountPct),
        grossProfitPercentage: isOutdoor ? Number(grossProfitPct) : undefined,
        availableItemsSummary: isOutdoor ? availableItemsSummary.trim() : undefined,
        availableItems: isOutdoor ? finalItemsForRpc : undefined,
        notes: `${contactInfoNote}${notes}`.trim(),
        branches: isOutdoor
          ? [
              {
                branchId: 'EVENT',
                branchName: 'Event',
                startDate,
                endDate: endDate && endDate >= startDate ? endDate : startDate
              }
            ]
          : selectedIndoorBranchRows.map(r => ({
              branchId: r.branch.id,
              branchName: r.branch.name,
              startDate: r.startDate || startDate,
              endDate: r.endDate && r.endDate >= (r.startDate || startDate) ? r.endDate : (r.startDate || startDate)
            }))
      });

      if (rpcRes.success) {
        const finalRefCode = rpcRes.requestNumber || refCode;
        const savedBranchItems = isOutdoor
          ? [
              {
                branchId: 'EVENT',
                branchCode: 'OUTDOOR',
                branchName: 'فعالية خارجية (Outdoor Event)',
                governorate: 'خارجي',
                startDate,
                endDate: endDate && endDate >= startDate ? endDate : startDate
              }
            ]
          : selectedIndoorBranchRows.map(r => ({
              branchId: r.branch.id,
              branchCode: r.branch.code,
              branchName: r.branch.name,
              governorate: r.branch.governorate,
              startDate: r.startDate || startDate,
              endDate: r.endDate && r.endDate >= (r.startDate || startDate) ? r.endDate : (r.startDate || startDate)
            }));

        saveRecentRequest({
          requestNumber: finalRefCode,
          title: finalTitle,
          companyName: effectiveCompanyName,
          scope: isOutdoor ? 'outdoor_campaign' : 'internal_branch',
          branchesCount: savedBranchItems.length,
          createdAt: todayInCairo()
        });

        const allStarts = savedBranchItems.map(i => i.startDate).sort();
        const allEnds = savedBranchItems.map(i => i.endDate).sort();
        setSubmittedBooking({
          referenceCode: finalRefCode,
          title: finalTitle,
          scope: isOutdoor ? 'outdoor_campaign' : 'internal_branch',
          companyName: effectiveCompanyName,
          branchItems: savedBranchItems,
          startDate: allStarts[0] || startDate,
          endDate: allEnds[allEnds.length - 1] || endDate,
          promoterCount: Number(promoterCount),
          targetSales: Number(targetSales)
        });
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      if (!rpcRes.rpcMissing || !appCtx) {
        setFormError(
          rpcRes.error ||
            'عذراً، تعذر إرسال طلب الحجز في الوقت الحالي. يرجى التأكد من البيانات والمحاولة مرة أخرى.'
        );
        return;
      }

      // بديل تلقائي فقط داخل لوحة الإدارة عند غياب دالة RPC بعد داخل قاعدة البيانات
      const { addCompanyAsync, addEventAsync } = appCtx;
      if (needsNewCompany) {
        const companyRes = await addCompanyAsync({
          name: newCompanyName.trim(),
          brandCategory: 'مستحضرات تجميل وعناية',
          contactPerson: contactPerson.trim(),
          phone: contactPhone.trim(),
          email: contactEmail.trim(),
          logoColor: isOutdoor ? 'purple' : 'emerald'
        });
        if (!companyRes.success) {
          setFormError(
            'عذراً، تعذر تسجيل بيانات الشركة في الوقت الحالي. يرجى التأكد من اتصال الإنترنت والمحاولة مرة أخرى، أو التواصل مع فريقنا للمساعدة.'
          );
          return;
        }
        company = companyRes.company;
      }
      if (!company) return;

      const perPromoterSales =
        Number(promoterCount) > 0 ? Math.round(Number(actualSales) / Number(promoterCount)) : 0;

      if (!isOutdoor) {
        // إنشاء سجل إيفينت مستقل لكل فرع بتاريخه الخاص ومربوط بنفس رقم الطلب المرجعي
        const bookedBranchItems: Array<{
          branchId: string;
          branchCode: string;
          branchName: string;
          governorate: string;
          startDate: string;
          endDate: string;
        }> = [];

        const savePromises = selectedIndoorBranchRows.map(async (row, bIdx) => {
          const branchStart = row.startDate || startDate;
          const branchEnd = row.endDate && row.endDate >= branchStart ? row.endDate : branchStart;
          const derivedMonth = Number(branchStart.split('-')[1]) || 11;
          const branchRule = evaluateDay22Rule(branchStart, bookingDate);

          const generatedPromoters: EventPromoter[] = Array.from({
            length: Number(promoterCount)
          }).map((_, idx) => ({
            id: `p-${Date.now()}-${bIdx}-${idx}`,
            name: `مروج مبيعات معتمد ${idx + 1}`,
            phone: contactPhone.trim() || `010${Math.floor(10000000 + Math.random() * 89999999)}`,
            status: 'scheduled',
            salesAchieved: perPromoterSales
          }));

          const saveRes = await addEventAsync({
            title:
              selectedIndoorBranchRows.length > 1
                ? `${finalTitle} (${row.branch.name})`
                : finalTitle,
            scope: 'internal_branch',
            eventType: 'indoor_campaign',
            branchId: row.branch.id,
            branchName: row.branch.name,
            branchIds: [row.branch.id],
            branchNames: [row.branch.name],
            companyId: company!.id,
            companyName: company!.name,
            startDate: branchStart,
            endDate: branchEnd,
            promoterCount: Number(promoterCount),
            targetSalesRevenue: Number(targetSales),
            actualSalesRevenue: 0,
            status: 'scheduled',
            approvalStatus: 'pending_approval',
            requestNumber: refCode,
            requesterName: contactPerson.trim() || company!.contactPerson,
            requesterPhone: contactPhone.trim() || company!.phone,
            requesterEmail: contactEmail.trim() || company!.email,
            targetMonth: derivedMonth,
            bookingSubmittedDate: bookingDate,
            isBookedFromDay22Rule: branchRule.compliant,
            promotionalOfferTitle: offerTitle,
            discountPercentage: Number(discountPct),
            campaignType,
            notes: `${contactInfoNote}${notes}`.trim(),
            promoters: generatedPromoters
          });

          bookedBranchItems.push({
            branchId: row.branch.id,
            branchCode: row.branch.code,
            branchName: row.branch.name,
            governorate: row.branch.governorate,
            startDate: branchStart,
            endDate: branchEnd
          });

          return { row, saveRes };
        });

        const results = await Promise.all(savePromises);
        const failed = results.filter(r => !r.saveRes.success);
        if (failed.length > 0) {
          const failedNames = failed.map(f => f.row.branch.name).join('، ');
          setFormError(
            failed.length === results.length
              ? 'عذراً، تعذر إرسال طلب الحجز في الوقت الحالي. لم يتم إصدار رقم متابعة بعد — يرجى التأكد من اتصال الإنترنت والمحاولة مرة أخرى.'
              : `تم استلام طلبك لـ ${results.length - failed.length} من أصل ${results.length} فروع، وتعذر تسجيل الفروع التالية: ${failedNames}. يرجى إعادة المحاولة لهذه الفروع.`
          );
          if (failed.length === results.length) {
            return;
          }
        }

        const savedItems = bookedBranchItems.filter(item =>
          results.some(r => r.row.branch.id === item.branchId && r.saveRes.success)
        );
        const allStarts = savedItems.map(i => i.startDate).sort();
        const allEnds = savedItems.map(i => i.endDate).sort();
        const finalRefCode = results.find(r => r.saveRes.success && r.saveRes.event?.requestNumber)?.saveRes.event?.requestNumber || refCode;

        saveRecentRequest({
          requestNumber: finalRefCode,
          title: finalTitle,
          companyName: company.name,
          scope: 'internal_branch',
          branchesCount: savedItems.length,
          createdAt: todayInCairo()
        });

        setSubmittedBooking({
          referenceCode: finalRefCode,
          title: finalTitle,
          scope: 'internal_branch',
          companyName: company.name,
          branchItems: savedItems,
          startDate: allStarts[0] || startDate,
          endDate: allEnds[allEnds.length - 1] || endDate,
          promoterCount: Number(promoterCount),
          targetSales: Number(targetSales)
        });
      } else {
        // حجز إيفينت خارجي (Outdoor) مع رقم طلب مرجعي أيضاً
        const finalItems: OutdoorEventItem[] = [
          ...availableItems.filter(i => i.name.trim() !== ''),
          ...(newItemName.trim()
            ? [
                {
                  id: `itm-${Date.now()}`,
                  name: newItemName.trim(),
                  quantityOrNotes: newItemNotes.trim() || undefined
                }
              ]
            : [])
        ];

        const derivedMonth = Number((startDate || '2027-01-01').split('-')[1]) || 1;
        const generatedPromoters: EventPromoter[] = Array.from({
          length: Number(promoterCount)
        }).map((_, idx) => ({
          id: `p-${Date.now()}-${idx}`,
          name: `مروج مبيعات معتمد ${idx + 1}`,
          phone: contactPhone.trim() || `010${Math.floor(10000000 + Math.random() * 89999999)}`,
          status: 'scheduled',
          salesAchieved: perPromoterSales
        }));

        const saveRes = await addEventAsync({
          title: finalTitle,
          scope: 'outdoor_campaign',
          eventType: 'outdoor_convoy',
          branchId: 'EVENT',
          branchName: 'Event',
          companyId: company.id,
          companyName: company.name,
          startDate,
          endDate,
          promoterCount: Number(promoterCount),
          targetSalesRevenue: Number(targetSales),
          actualSalesRevenue: 0,
          status: 'scheduled',
          approvalStatus: 'pending_approval',
          requestNumber: refCode,
          requesterName: contactPerson.trim() || company.contactPerson,
          requesterPhone: contactPhone.trim() || company.phone,
          requesterEmail: contactEmail.trim() || company.email,
          targetMonth: derivedMonth,
          bookingSubmittedDate: bookingDate,
          sellingBranchType: 'event',
          sellingBranchId: 'EVENT',
          sellingBranchName: 'Event',
          expenses: [],
          otherRevenues: [],
          availableItems: finalItems,
          availableItemsSummary: availableItemsSummary.trim(),
          grossProfitPercentage: Number(grossProfitPct),
          campaignType,
          notes: `${contactInfoNote}${notes}`.trim(),
          promoters: generatedPromoters
        });

        if (!saveRes.success) {
          setFormError(
            'عذراً، تعذر إرسال طلب الحجز في الوقت الحالي. يرجى التأكد من اتصال الإنترنت والمحاولة مرة أخرى، أو التواصل مع فريقنا للمساعدة.'
          );
          return;
        }

        const finalOutdoorRefCode = saveRes.event?.requestNumber || refCode;
        saveRecentRequest({
          requestNumber: finalOutdoorRefCode,
          title: finalTitle,
          companyName: company.name,
          scope: 'outdoor_campaign',
          branchesCount: 1,
          createdAt: todayInCairo()
        });

        setSubmittedBooking({
          referenceCode: finalOutdoorRefCode,
          title: finalTitle,
          scope: 'outdoor_campaign',
          companyName: company.name,
          branchItems: [
            {
              branchId: 'EVENT',
              branchCode: 'OUTDOOR',
              branchName: 'فعالية خارجية (Outdoor Event)',
              governorate: 'خارجي',
              startDate,
              endDate
            }
          ],
          startDate,
          endDate,
          promoterCount: Number(promoterCount),
          targetSales: Number(targetSales)
        });
      }

      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err: any) {
      console.warn('[Booking Submit Error]', err);
      setFormError(
        'عذراً، حدث عطل مؤقت أثناء إرسال طلبك. يرجى التأكد من اتصال الإنترنت والمحاولة مرة أخرى بعد لحظات.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  // ============================================================================
  // منطق البحث ومتابعة الطلب برقم الطلب لمعرفة الرد (عبر دالة RPC الآمنة)
  // ============================================================================
  const fetchTrackedViaRpc = async (queryText: string) => {
    const clean = queryText.trim();
    if (!clean) {
      setRpcTrackedEvents([]);
      return;
    }
    setIsRefreshingTrack(true);
    try {
      const res = await trackEventRequestViaRpc(clean, branches);
      if (res.success) {
        setRpcTrackedEvents(res.events);
      } else if (res.rpcMissing) {
        setRpcTrackedEvents([]);
      }
    } finally {
      setIsRefreshingTrack(false);
    }
  };

  const handleRunTrackSearch = async (e?: React.FormEvent, overrideCode?: string) => {
    if (e) e.preventDefault();
    const q = (overrideCode !== undefined ? overrideCode : trackQuery).trim();
    setTrackQuery(q);
    setActiveTrackedQuery(q);
    await fetchTrackedViaRpc(q);
  };

  const handleRefreshCloudStatus = async () => {
    setIsRefreshingTrack(true);
    try {
      await Promise.all([
        activeTrackedQuery.trim() ? fetchTrackedViaRpc(activeTrackedQuery) : Promise.resolve(),
        refreshAvailability()
      ]);
    } finally {
      setIsRefreshingTrack(false);
    }
  };

  // الفعاليات المطابقة لرقم الطلب المدخل (من نتائج RPC أو الذاكرة المحلية)
  const trackedMatchedEvents = useMemo(() => {
    const q = activeTrackedQuery.trim().toLowerCase();
    if (!q) return [];
    const byId = new Map<string, MarketingEvent>();
    rpcTrackedEvents.forEach(ev => byId.set(ev.id, ev));
    events.forEach(ev => {
      if (byId.has(ev.id)) return;
      const reqNum = (ev.requestNumber || '').toLowerCase();
      const notesStr = (ev.notes || '').toLowerCase();
      const phoneStr = (ev.requesterPhone || '').toLowerCase();
      if (reqNum === q || reqNum.includes(q) || notesStr.includes(q) || (q.length >= 8 && phoneStr.includes(q))) {
        byId.set(ev.id, ev);
      }
    });
    return Array.from(byId.values());
  }, [rpcTrackedEvents, events, activeTrackedQuery]);

  // تجميع النتائج حسب رقم الطلب
  const trackedRequestGroups = useMemo(() => {
    const map = new Map<string, MarketingEvent[]>();
    trackedMatchedEvents.forEach(ev => {
      const key = ev.requestNumber || `EVENT-${ev.id.slice(0, 8)}`;
      const list = map.get(key) || [];
      list.push(ev);
      map.set(key, list);
    });
    return Array.from(map.entries()).map(([requestNumber, items]) => {
      const allApproved = items.every(i => i.approvalStatus === 'approved');
      const allRejected = items.every(i => i.approvalStatus === 'rejected');
      const anyApproved = items.some(i => i.approvalStatus === 'approved');
      const anyPreliminary = items.some(i => i.approvalStatus === 'preliminary_approved');
      const anyRejected = items.some(i => i.approvalStatus === 'rejected');

      let overallStatus: 'approved' | 'preliminary_approved' | 'rejected' | 'partial' | 'pending' = 'pending';
      if (allApproved) overallStatus = 'approved';
      else if (allRejected) overallStatus = 'rejected';
      else if (anyApproved || anyRejected) overallStatus = 'partial';
      else if (anyPreliminary) overallStatus = 'preliminary_approved';

      // تجميع ملاحظات ورد الإدارة الموحدة عبر فروع الطلب لإبرازها أعلى بطاقة الطلب
      const noteMap = new Map<
        string,
        { note: string; count: number; respondedBy?: string; respondedAt?: string }
      >();
      items.forEach(ev => {
        const cleanNote = (ev.adminResponseNote || '').trim();
        if (!cleanNote) return;
        const prev = noteMap.get(cleanNote);
        if (!prev) {
          noteMap.set(cleanNote, {
            note: cleanNote,
            count: 1,
            respondedBy: ev.adminRespondedBy,
            respondedAt: ev.adminRespondedAt
          });
        } else {
          prev.count += 1;
          if ((ev.adminRespondedAt || '') > (prev.respondedAt || '')) {
            prev.respondedAt = ev.adminRespondedAt;
            prev.respondedBy = ev.adminRespondedBy || prev.respondedBy;
          }
        }
      });
      const unifiedAdminNotes = Array.from(noteMap.values()).sort((a, b) =>
        (b.respondedAt || '').localeCompare(a.respondedAt || '')
      );

      return {
        requestNumber,
        items,
        primary: items[0],
        overallStatus,
        unifiedAdminNotes
      };
    });
  }, [trackedMatchedEvents]);

  const getApprovalBadge = (status?: MarketingEvent['approvalStatus']) => {
    if (status === 'approved') {
      return {
        label: 'معتمد نهائياً من الإدارة العليا ✓',
        cls: 'bg-emerald-100 text-emerald-900 border-emerald-300'
      };
    }
    if (status === 'preliminary_approved') {
      return {
        label: 'موافقة مبدئية (مدير التسويق) — بانتظار الاعتماد النهائي',
        cls: 'bg-indigo-100 text-indigo-900 border-indigo-300'
      };
    }
    if (status === 'rejected') {
      return {
        label: 'مرفوض / معتذر عن الموعد',
        cls: 'bg-red-100 text-red-900 border-red-300'
      };
    }
    return {
      label: 'قيد المراجعة — بانتظار رد الإدارة',
      cls: 'bg-amber-100 text-amber-900 border-amber-300'
    };
  };

  return (
    <div className="min-h-screen bg-[#faf6f3] text-slate-900 font-['Cairo',sans-serif] pb-16" dir="rtl">
      {/* شريط علوي رسمي لبوابة الحجز الخارجي */}
      <header className="bg-gradient-to-l from-[#3b1506] via-[#5c2209] to-[#7c2d12] text-white border-b border-orange-900/40 shadow-md sticky top-0 z-30">
        <div className="max-w-5xl mx-auto px-3 sm:px-6 py-2.5 sm:py-3.5 flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <div className="bg-white p-1 sm:p-1.5 rounded-xl shadow-sm shrink-0">
              <img
                src="/assets/aistudio/Picture1_1deccf98.png"
                alt="مجموعة صيدليات طاي"
                className="h-7 sm:h-9 w-auto object-contain"
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-xs sm:text-lg font-extrabold tracking-tight text-white truncate">
                  <span className="hidden sm:inline">بوابة الحجز الخارجي للإيفينتات والفعاليات — مجموعة صيدليات طاي</span>
                  <span className="sm:hidden">بوابة حجز الإيفينتات — صيدليات طاي</span>
                </h1>
                <span className="hidden sm:inline-flex items-center gap-1 bg-emerald-500/20 text-emerald-200 border border-emerald-400/30 text-[11px] font-bold px-2.5 py-0.5 rounded-full">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>رابط حجز ومتابعة مباشر</span>
                </span>
              </div>
              <p className="hidden sm:block text-xs text-orange-200/90 mt-0.5">
                احجز إيفينتاتك الداخلية في أكثر من فرع بتواريخ مخصصة لكل فرع، واحصل على رقم طلب مرجعي للرجوع إليه ومعرفة رد الإدارة
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopyCurrentLink}
              className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white border border-white/20 text-[11px] sm:text-xs font-bold transition-colors cursor-pointer"
            >
              {copiedLink ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-300" />
                  <span className="text-emerald-200">تم النسخ</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">نسخ رابط هذه الصفحة</span>
                  <span className="sm:hidden">نسخ الرابط</span>
                </>
              )}
            </button>

            {onBackToAdmin && (
              <button
                type="button"
                onClick={onBackToAdmin}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold transition-colors shadow-xs cursor-pointer"
              >
                <ArrowRight className="w-3.5 h-3.5" />
                <span>العودة للوحة الإدارة</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-3 sm:px-6 pt-4 sm:pt-6 space-y-4 sm:space-y-6">
        {/* شريط التبديل الرئيسي: تسجيل حجز جديد | الاستعلام برقم الطلب ومعرفة الرد */}
        <div className="bg-white rounded-2xl border border-orange-200/80 p-1.5 sm:p-2 shadow-xs grid grid-cols-2 gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => setPortalMode('book')}
            className={`p-2.5 sm:p-3.5 rounded-xl text-right transition-all flex items-center gap-2 sm:gap-3 cursor-pointer ${
              portalMode === 'book'
                ? 'bg-gradient-to-l from-emerald-800 to-emerald-700 text-white shadow-sm'
                : 'bg-slate-50 hover:bg-emerald-50/60 text-slate-800 border border-slate-200'
            }`}
          >
            <div
              className={`w-8 h-8 sm:w-10 sm:h-10 rounded-lg sm:rounded-xl flex items-center justify-center shrink-0 ${
                portalMode === 'book' ? 'bg-white/15 text-emerald-200' : 'bg-emerald-100 text-emerald-800'
              }`}
            >
              <Calendar className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-extrabold leading-tight">
                <span className="hidden sm:inline">1. تسجيل طلب حجز إيفينت جديد</span>
                <span className="sm:hidden">حجز جديد</span>
              </div>
              <div className={`hidden sm:block text-[11px] mt-0.5 ${portalMode === 'book' ? 'text-emerald-100' : 'text-slate-500'}`}>
                اختيار أكثر من فرع مع تحديد تاريخ خاص لكل فرع والحصول على رقم طلب
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setPortalMode('track')}
            className={`p-2.5 sm:p-3.5 rounded-xl text-right transition-all flex items-center gap-2 sm:gap-3 cursor-pointer ${
              portalMode === 'track'
                ? 'bg-gradient-to-l from-orange-800 to-amber-700 text-white shadow-sm'
                : 'bg-slate-50 hover:bg-orange-50/70 text-slate-800 border border-slate-200'
            }`}
          >
            <div
              className={`w-8 h-8 sm:w-10 sm:h-10 rounded-lg sm:rounded-xl flex items-center justify-center shrink-0 ${
                portalMode === 'track' ? 'bg-white/15 text-amber-200' : 'bg-orange-100 text-orange-800'
              }`}
            >
              <Search className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-extrabold leading-tight">
                <span className="hidden sm:inline">2. متابعة حالة الطلب برقم المرجع ومعرفة الرد</span>
                <span className="sm:hidden">متابعة الطلب</span>
              </div>
              <div className={`hidden sm:block text-[11px] mt-0.5 ${portalMode === 'track' ? 'text-amber-100' : 'text-slate-500'}`}>
                أدخل رقم الطلب لمعرفة حالة الموافقة ورد إدارة التسويق والإدارة العليا
              </div>
            </div>
          </button>
        </div>

        {/* ======================================================================== */}
        {/* شاشة متابعة الطلب برقم الطلب ومعرفة الرد */}
        {/* ======================================================================== */}
        {portalMode === 'track' ? (
          <div className="space-y-5">
            <div className="bg-white rounded-2xl border border-orange-200 p-5 sm:p-6 shadow-xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                    <Hash className="w-5 h-5 text-orange-600" />
                    <span>الاستعلام عن طلب حجز إيفينت ومعرفة رد الإدارة</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    أدخل رقم الطلب المرجعي الذي حصلت عليه عند الحجز (مثل <span className="font-mono font-bold text-orange-800">TAY-IN-2027-XXXXXX</span>) لعرض مواعيد الفروع وحالة الاعتماد ورد الإدارة.
                  </p>
                </div>

                <div className="flex items-center gap-2 self-start sm:self-auto">
                  {eventsRealtimeStatus === 'live' && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                      <span>متابعة لحظية{lastEventsSyncAt ? ` · ${lastEventsSyncAt}` : ''}</span>
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={handleRefreshCloudStatus}
                    disabled={isRefreshingTrack || isSyncingToCloud}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition-colors cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingTrack || isSyncingToCloud ? 'animate-spin text-orange-600' : ''}`} />
                    <span>تحديث حالة الرد الآن</span>
                  </button>
                </div>
              </div>

              <form onSubmit={handleRunTrackSearch} className="flex flex-col sm:flex-row gap-2.5">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={trackQuery}
                    onChange={e => setTrackQuery(e.target.value)}
                    placeholder="اكتب رقم الطلب المرجعي (مثال: TAY-IN-2027-123456) أو رقم الموبايل المسجل..."
                    className="w-full border-2 border-orange-200 focus:border-orange-600 rounded-xl pr-10 pl-4 py-3 text-sm font-mono font-bold text-slate-900 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="px-6 py-3 rounded-xl bg-gradient-to-r from-orange-700 to-amber-600 hover:from-orange-800 hover:to-amber-700 text-white font-extrabold text-sm shadow-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Search className="w-4 h-4" />
                  <span>استعلام ومعرفة الرد</span>
                </button>
              </form>

              {/* طلبات حديثة من نفس المتصفح لسهولة الرجوع السريع */}
              {recentRequests.length > 0 && (
                <div className="pt-2 border-t border-slate-100 space-y-2">
                  <span className="text-[11px] font-bold text-slate-500 block">
                    طلباتك الأخيرة المسجلة من هذا الجهاز (انقر لمتابعة الرد مباشرة):
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {recentRequests.map(req => (
                      <button
                        key={req.requestNumber}
                        type="button"
                        onClick={() => handleRunTrackSearch(undefined, req.requestNumber)}
                        className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                          activeTrackedQuery.toLowerCase() === req.requestNumber.toLowerCase()
                            ? 'bg-orange-700 text-white border-orange-800 shadow-xs'
                            : 'bg-orange-50/70 hover:bg-orange-100 text-orange-950 border-orange-200'
                        }`}
                      >
                        <span className="font-mono font-extrabold">{req.requestNumber}</span>
                        <span className="text-[11px] opacity-85">
                          ({req.companyName} · {req.branchesCount} فرع)
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* رسالة نجاح إعادة الإرسال بعد تغيير الفرع */}
            {rebookSuccessMsg && (
              <div className="rounded-2xl border-2 border-emerald-400 bg-emerald-50 p-4 flex items-start gap-3 text-emerald-950 shadow-xs">
                <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                <div className="text-xs sm:text-sm font-extrabold leading-relaxed flex-1">
                  {rebookSuccessMsg}
                </div>
                <button
                  type="button"
                  onClick={() => setRebookSuccessMsg(null)}
                  className="text-emerald-700 hover:text-emerald-900 p-1 cursor-pointer"
                  aria-label="إغلاق"
                >
                  <XCircle className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* نتائج البحث عن الطلب */}
            {activeTrackedQuery.trim() ? (
              trackedRequestGroups.length === 0 ? (
                <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center space-y-2">
                  <AlertCircle className="w-10 h-10 text-amber-500 mx-auto" />
                  <h3 className="text-sm font-extrabold text-slate-900">
                    لم يتم العثور على طلب مطابق لرقم "{activeTrackedQuery}"
                  </h3>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    تأكد من كتابة رقم الطلب المرجعي بشكل صحيح، أو اضغط على زر «تحديث حالة الرد الآن» بالأعلى لجلب أحدث البيانات المسجلة.
                  </p>
                </div>
              ) : (
                <div className="space-y-5">
                  {trackedRequestGroups.map(group => {
                    const overallMeta =
                      group.overallStatus === 'approved'
                        ? {
                            label: 'تمت الموافقة والاعتماد النهائي على جميع الفروع ✓',
                            bg: 'bg-emerald-50 border-emerald-300 text-emerald-950',
                            badge: 'bg-emerald-700 text-white'
                          }
                        : group.overallStatus === 'rejected'
                        ? {
                            label: 'تم الاعتذار / رفض الطلب من الإدارة',
                            bg: 'bg-red-50 border-red-300 text-red-950',
                            badge: 'bg-red-600 text-white'
                          }
                        : group.overallStatus === 'partial'
                        ? {
                            label: 'تم الرد جزئياً — راجع حالة كل فرع بالأسفل',
                            bg: 'bg-blue-50 border-blue-300 text-blue-950',
                            badge: 'bg-blue-700 text-white'
                          }
                        : group.overallStatus === 'preliminary_approved'
                        ? {
                            label: 'موافقة مبدئية من مدير التسويق — بانتظار الاعتماد النهائي',
                            bg: 'bg-indigo-50 border-indigo-300 text-indigo-950',
                            badge: 'bg-indigo-700 text-white'
                          }
                        : {
                            label: 'طلبك قيد المراجعة لدى إدارة التسويق — سيتم الرد قريباً',
                            bg: 'bg-amber-50 border-amber-300 text-amber-950',
                            badge: 'bg-amber-600 text-white'
                          };

                    return (
                      <div
                        key={group.requestNumber}
                        className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden"
                      >
                        {/* رأس بطاقة الطلب */}
                        <div className={`p-5 border-b ${overallMeta.bg}`}>
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono font-extrabold text-sm bg-slate-900 text-amber-400 px-3 py-1 rounded-lg">
                                  {group.requestNumber}
                                </span>
                                <span className={`text-xs font-extrabold px-3 py-1 rounded-full ${overallMeta.badge}`}>
                                  {overallMeta.label}
                                </span>
                              </div>
                              <h3 className="text-base font-extrabold text-slate-900 pt-1">
                                {group.primary.title}
                              </h3>
                              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-700">
                                <span>
                                  الشركة: <strong>{group.primary.companyName}</strong>
                                </span>
                                {group.primary.requesterName && (
                                  <span>
                                    · المنسق: <strong>{group.primary.requesterName}</strong>
                                  </span>
                                )}
                                <span>
                                  · عدد الفروع بالطلب: <strong className="font-mono">{group.items.length}</strong>
                                </span>
                                {group.primary.bookingSubmittedDate && (
                                  <span>
                                    · تاريخ التقديم: <strong className="font-mono">{group.primary.bookingSubmittedDate}</strong>
                                  </span>
                                )}
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard.writeText(buildTrackDirectLink(group.requestNumber));
                                setCopiedTrackLink(true);
                                setTimeout(() => setCopiedTrackLink(false), 2500);
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 text-xs font-bold shrink-0 cursor-pointer"
                            >
                              {copiedTrackLink ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Link2 className="w-3.5 h-3.5 text-orange-600" />}
                              <span>{copiedTrackLink ? 'تم نسخ رابط المتابعة' : 'نسخ رابط متابعة الطلب'}</span>
                            </button>
                          </div>

                          {/* عرض بارز ومباشر لملاحظات ورد الإدارة الموحد على مستوى الطلب */}
                          {group.unifiedAdminNotes.length > 0 && (
                            <div className="mt-4 rounded-xl bg-white/95 border-2 border-orange-300 shadow-2xs p-3.5 space-y-2.5">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-orange-950">
                                  <MessageSquareText className="w-4 h-4 text-orange-600 shrink-0" />
                                  <span>رد وملاحظات الإدارة على الطلب:</span>
                                </span>
                                {group.unifiedAdminNotes[0]?.respondedAt && (
                                  <span className="text-[10px] font-mono text-slate-500">
                                    {group.unifiedAdminNotes[0].respondedAt}
                                  </span>
                                )}
                              </div>
                              <div className="space-y-2">
                                {group.unifiedAdminNotes.map((entry, nIdx) => (
                                  <div
                                    key={nIdx}
                                    className="rounded-lg bg-orange-50/80 border border-orange-200 px-3 py-2.5 text-xs"
                                  >
                                    <p className="font-bold text-slate-900 leading-relaxed whitespace-pre-line">
                                      {entry.note}
                                    </p>
                                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[10px] text-slate-600">
                                      {entry.respondedBy && (
                                        <span>
                                          بواسطة: <strong className="text-slate-800">{entry.respondedBy}</strong>
                                        </span>
                                      )}
                                      {group.items.length > 1 && (
                                        <span className="px-2 py-0.5 rounded-full bg-white border border-orange-200 font-bold text-orange-900">
                                          {entry.count === group.items.length
                                            ? 'ملاحظة موحدة لجميع الفروع'
                                            : `مطبّقة على ${entry.count} من ${group.items.length} فرع`}
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>

                        {/* تفاصيل كل فرع وتاريخه ورد الإدارة عليه */}
                        <div className="p-5 space-y-3">
                          <h4 className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
                            <Store className="w-4 h-4 text-emerald-700" />
                            <span>تفاصيل الفروع وتواريخها وحالة الرد ({group.items.length} فرع):</span>
                          </h4>

                          <div className="space-y-3">
                            {group.items.map((ev, idx) => {
                              const badge = getApprovalBadge(ev.approvalStatus);
                              return (
                                <div
                                  key={ev.id}
                                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3 text-xs"
                                >
                                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                    <div className="flex items-center gap-2.5">
                                      <span className="w-6 h-6 rounded-lg bg-emerald-700 text-white font-mono font-extrabold text-xs flex items-center justify-center shrink-0">
                                        {idx + 1}
                                      </span>
                                      <div>
                                        <div className="font-extrabold text-slate-900 text-sm">
                                          {ev.branchName}
                                        </div>
                                        <div className="text-[11px] text-slate-600 font-mono mt-0.5 flex items-center gap-1.5">
                                          <Calendar className="w-3.5 h-3.5 text-emerald-700" />
                                          <span>
                                            من <strong>{ev.startDate}</strong> إلى <strong>{ev.endDate}</strong>
                                          </span>
                                        </div>
                                      </div>
                                    </div>

                                    <span className={`px-3 py-1 rounded-full border text-[11px] font-extrabold self-start sm:self-auto ${badge.cls}`}>
                                      {badge.label}
                                    </span>
                                  </div>

                                  {/* صندوق رد الإدارة الرسمي */}
                                  <div
                                    className={`rounded-xl p-3.5 border ${
                                      ev.approvalStatus === 'rejected'
                                        ? 'bg-red-50/80 border-red-200'
                                        : ev.adminResponseNote || ev.approvalStatus === 'approved' || ev.approvalStatus === 'preliminary_approved'
                                        ? 'bg-white border-emerald-200'
                                        : 'bg-amber-50/60 border-amber-200/80'
                                    }`}
                                  >
                                    <div className="flex items-center justify-between gap-2 mb-1">
                                      <span className="font-extrabold text-slate-900 flex items-center gap-1.5 text-xs">
                                        <MessageSquareText className="w-4 h-4 text-orange-600" />
                                        <span>رد الإدارة على هذا الفرع:</span>
                                      </span>
                                      {ev.adminRespondedAt && (
                                        <span className="text-[10px] font-mono text-slate-500">
                                          {ev.adminRespondedAt}
                                        </span>
                                      )}
                                    </div>

                                    {ev.adminResponseNote && ev.adminResponseNote.trim() ? (
                                      <p className="text-xs font-bold text-slate-800 leading-relaxed whitespace-pre-line">
                                        {ev.adminResponseNote.trim()}
                                      </p>
                                    ) : ev.approvalStatus === 'approved' ? (
                                      <p className="text-xs font-bold text-emerald-800">
                                        تمت الموافقة النهائية على حجز هذا الفرع في المواعيد المحددة. يرجى الالتزام بموعد التواجد وتجهيز البروموترز.
                                      </p>
                                    ) : ev.approvalStatus === 'preliminary_approved' ? (
                                      <p className="text-xs font-bold text-indigo-800">
                                        تمت الموافقة المبدئية من مدير إدارة التسويق ({ev.preliminaryApprovedBy || 'إدارة التسويق'}) وجارٍ استكمال الاعتماد النهائي من الإدارة العليا.
                                      </p>
                                    ) : ev.approvalStatus === 'rejected' ? (
                                      <p className="text-xs font-bold text-red-800">
                                        نعتذر عن عدم إمكانية تنفيذ الإيفينت في هذا الموعد، يرجى التواصل مع إدارة التسويق لاختيار موعد بديل.
                                      </p>
                                    ) : (
                                      <p className="text-xs text-amber-900">
                                        الطلب مسجل وقيد المراجعة حالياً لدى إدارة التسويق. يمكنك الرجوع برقم الطلب في أي وقت لمتابعة الرد فور صدوره.
                                      </p>
                                    )}

                                    {(ev.adminRespondedBy || ev.preliminaryApprovedBy || ev.finalApprovedBy) && (
                                      <div className="mt-2 pt-2 border-t border-slate-100 flex flex-wrap gap-3 text-[11px] text-slate-500">
                                        {ev.preliminaryApprovedBy && (
                                          <span>
                                            موافقة مبدئية: <strong className="text-slate-700">{ev.preliminaryApprovedBy}</strong> ({ev.preliminaryApprovedAt})
                                          </span>
                                        )}
                                        {ev.finalApprovedBy && (
                                          <span>
                                            اعتماد نهائي: <strong className="text-emerald-800">{ev.finalApprovedBy}</strong> ({ev.finalApprovedAt})
                                          </span>
                                        )}
                                        {ev.adminRespondedBy && (
                                          <span>
                                            الرد بواسطة: <strong className="text-slate-800">{ev.adminRespondedBy}</strong>
                                          </span>
                                        )}
                                      </div>
                                    )}

                                    {ev.approvalStatus === 'rejected' && ev.scope === 'internal_branch' && (
                                      <div className="mt-3 pt-3 border-t border-red-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                                        <span className="text-[11px] font-bold text-red-900">
                                          يمكنك اختيار فرع بديل أو موعد آخر على نفس رقم الطلب ليظهر قيد المراجعة مرة أخرى:
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() => openRebookBranchModal(ev)}
                                          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[40px] rounded-xl bg-gradient-to-l from-orange-700 to-amber-600 hover:from-orange-800 hover:to-amber-700 text-white text-xs font-extrabold shadow-xs transition-all cursor-pointer shrink-0"
                                        >
                                          <Store className="w-4 h-4" />
                                          <span>تغيير الفرع وإعادة الإرسال للمراجعة</span>
                                        </button>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )
            ) : (
              <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-2 text-xs text-slate-500">
                <Clock className="w-9 h-9 text-orange-400 mx-auto" />
                <div className="font-extrabold text-slate-800 text-sm">
                  أدخل رقم الطلب المرجعي في الخانة بالأعلى لمتابعة حالة الحجز والرد
                </div>
                <p>
                  كل طلب حجز يتم إرساله عبر هذه البوابة يحصل تلقائياً على رقم مرجعي ثابت يمكنك الرجوع إليه في أي وقت.
                </p>
              </div>
            )}
          </div>
        ) : submittedBooking ? (
          /* ======================================================================== */
          /* شاشة إيصال تأكيد الحجز بعد الإرسال مع رقم الطلب وجدول تواريخ الفروع */
          /* ======================================================================== */
          <div className="bg-white border-2 border-emerald-500 rounded-2xl p-6 sm:p-8 shadow-lg space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200">
              <div className="flex items-center gap-3.5">
                <div className="w-14 h-14 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-8 h-8" />
                </div>
                <div>
                  <span className="inline-block bg-emerald-100 text-emerald-800 text-xs font-extrabold px-3 py-0.5 rounded-full mb-1">
                    تم استلام وتسجيل طلب الحجز بنجاح
                  </span>
                  <h2 className="text-xl font-extrabold text-slate-900">
                    {submittedBooking.title}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    احتفظ برقم الطلب المرجعي أدناه للرجوع إليه في أي وقت لمعرفة حالة الموافقة ورد الإدارة
                  </p>
                </div>
              </div>

              <div className="bg-slate-900 text-white px-5 py-3.5 rounded-2xl text-center space-y-1.5 shrink-0">
                <span className="text-[11px] text-slate-300 block font-bold">
                  رقم الطلب المرجعي للمتابعة ومعرفة الرد
                </span>
                <strong className="font-mono text-lg font-extrabold text-amber-400 tracking-wider block select-all">
                  {submittedBooking.referenceCode}
                </strong>
                <div className="flex items-center justify-center gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(submittedBooking.referenceCode);
                      setCopiedRefCode(true);
                      setTimeout(() => setCopiedRefCode(false), 2500);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-[11px] font-bold text-white cursor-pointer"
                  >
                    {copiedRefCode ? <Check className="w-3 h-3 text-emerald-300" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedRefCode ? 'تم النسخ' : 'نسخ الرقم'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(buildTrackDirectLink(submittedBooking.referenceCode));
                      setCopiedTrackLink(true);
                      setTimeout(() => setCopiedTrackLink(false), 2500);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-[11px] font-extrabold text-slate-950 cursor-pointer"
                  >
                    {copiedTrackLink ? <Check className="w-3 h-3" /> : <Link2 className="w-3 h-3" />}
                    <span>{copiedTrackLink ? 'تم نسخ الرابط' : 'نسخ رابط المتابعة'}</span>
                  </button>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                <span className="text-slate-500 block mb-1">الشركة / الجهة المنظمة:</span>
                <strong className="text-sm font-extrabold text-slate-900">
                  {submittedBooking.companyName}
                </strong>
              </div>

              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                <span className="text-slate-500 block mb-1">إجمالي الفروع المحجوزة بالطلب:</span>
                <strong className="text-sm font-extrabold text-emerald-800 font-mono">
                  {submittedBooking.branchItems.length} فرع
                </strong>
              </div>

              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                <span className="text-slate-500 block mb-1">عدد البروموترز والمستهدف لكل فرع:</span>
                <strong className="text-sm font-mono font-extrabold text-slate-900">
                  {submittedBooking.promoterCount} بروموتر · {submittedBooking.targetSales.toLocaleString('ar-EG')} ج.م
                </strong>
              </div>
            </div>

            {/* جدول الفروع المحجوزة وتاريخ كل فرع */}
            <div className="bg-emerald-50/50 border border-emerald-200 rounded-2xl p-4 space-y-2.5 text-xs">
              <h3 className="font-extrabold text-emerald-950 flex items-center gap-1.5">
                <Store className="w-4 h-4 text-emerald-700" />
                <span>جدول الفروع ومواعيد الإيفينت المسجلة بهذا الطلب:</span>
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {submittedBooking.branchItems.map((item, idx) => (
                  <div
                    key={`${item.branchId}-${idx}`}
                    className="bg-white border border-emerald-200 rounded-xl p-3 flex items-center justify-between gap-2"
                  >
                    <div>
                      <div className="font-extrabold text-slate-900">
                        <span className="font-mono text-emerald-700 ml-1">[{item.branchCode}]</span>
                        {item.branchName}
                      </div>
                      <div className="text-[11px] text-slate-500">{item.governorate}</div>
                    </div>
                    <div className="text-left font-mono font-bold text-emerald-900 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200 text-[11px] shrink-0">
                      {item.startDate} ← {item.endDate}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-200">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setTrackQuery(submittedBooking.referenceCode);
                    setActiveTrackedQuery(submittedBooking.referenceCode);
                    setPortalMode('track');
                  }}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-extrabold transition-colors shadow-sm cursor-pointer"
                >
                  <Search className="w-4 h-4" />
                  <span>متابعة حالة الطلب ومعرفة الرد الآن</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setSubmittedBooking(null);
                    setTitle('');
                    setNotes('');
                  }}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-extrabold transition-colors shadow-sm cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>تسجيل حجز إيفينت جديد آخر</span>
                </button>
              </div>

              {onBackToAdmin && (
                <button
                  type="button"
                  onClick={onBackToAdmin}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors cursor-pointer"
                >
                  <ArrowRight className="w-4 h-4" />
                  <span>العودة لجدول الإيفينتات في لوحة الإدارة</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <>
            {/* بطاقة اختيار نوع الإيفينت المراد حجزه (Indoor vs Outdoor) */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                    <Sparkles className="w-5 h-5 text-orange-600" />
                    <span>اختر نوع الإيفينت المطلوب حجزه</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    يمكنك عبر هذا الرابط حجز إيفينت داخلي في أكثر من فرع مع تحديد تاريخ خاص لكل فرع (Indoor) أو حجز إيفينت وقافلة خارجية (Outdoor)
                  </p>
                </div>

                <span className="text-[11px] font-mono bg-slate-100 text-slate-700 px-3 py-1 rounded-lg border border-slate-200">
                  إجمالي الفعاليات المسجلة حالياً: <strong>{events.length}</strong> فعالية
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* خيار الإيفينت الداخلي Indoor */}
                <button
                  type="button"
                  onClick={() => handleSwitchScope('internal_branch')}
                  className={`text-right p-4 rounded-xl border-2 transition-all flex items-start gap-3.5 cursor-pointer ${
                    selectedScope === 'internal_branch'
                      ? 'border-emerald-600 bg-emerald-50/70 shadow-sm'
                      : 'border-slate-200 bg-white hover:border-emerald-300 hover:bg-slate-50'
                  }`}
                >
                  <div
                    className={`p-3 rounded-xl shrink-0 ${
                      selectedScope === 'internal_branch'
                        ? 'bg-emerald-700 text-white'
                        : 'bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    <Store className="w-6 h-6" />
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-extrabold text-slate-900">
                        1. حجز إيفينت داخلي بالفروع (Indoor Event)
                      </span>
                      {selectedScope === 'internal_branch' && (
                        <span className="bg-emerald-700 text-white text-[10px] font-bold px-2 py-0.5 rounded-full">
                          محدد حالياً
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                      اختيار فرع واحد أو عدة فروع وتحديد تاريخ بداية ونهاية مخصص لكل فرع، مع الحصول على رقم طلب لمتابعة الرد.
                    </p>
                  </div>
                </button>

                {/* خيار الإيفينت الخارجي Outdoor */}
                <button
                  type="button"
                  onClick={() => handleSwitchScope('outdoor_campaign')}
                  className={`text-right p-4 rounded-xl border-2 transition-all flex items-start gap-3.5 cursor-pointer ${
                    selectedScope === 'outdoor_campaign'
                      ? 'border-purple-600 bg-purple-50/70 shadow-sm'
                      : 'border-slate-200 bg-white hover:border-purple-300 hover:bg-slate-50'
                  }`}
                >
                  <div
                    className={`p-3 rounded-xl shrink-0 ${
                      selectedScope === 'outdoor_campaign'
                        ? 'bg-purple-700 text-white'
                        : 'bg-purple-100 text-purple-800'
                    }`}
                  >
                    <Tent className="w-6 h-6" />
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-extrabold text-slate-900">
                        2. حجز إيفينت خارجي / قافلة (Outdoor Event)
                      </span>
                      {selectedScope === 'outdoor_campaign' && (
                        <span className="bg-purple-700 text-white text-[10px] font-bold px-2 py-0.5 rounded-full">
                          محدد حالياً
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                      الفعاليات الخارجية والأجنحة بالأندية والجامعات والمولات (تحديد الأصناف المتوفرة ونسبة إجمالي الربح والمستهدف والبروموترز).
                    </p>
                  </div>
                </button>
              </div>
            </div>

            {/* استمارة الحجز التفصيلية */}
            <form
              onSubmit={handleSubmitBooking}
              className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-x-clip"
            >
              {/* رأس الاستمارة */}
              <div
                className={`px-4 sm:px-6 py-3.5 sm:py-4 rounded-t-2xl border-b flex flex-wrap items-center justify-between gap-2 ${
                  selectedScope === 'internal_branch'
                    ? 'bg-emerald-900 text-white border-emerald-800'
                    : 'bg-purple-900 text-white border-purple-800'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  {selectedScope === 'internal_branch' ? (
                    <Store className="w-5 h-5 text-emerald-300" />
                  ) : (
                    <Tent className="w-5 h-5 text-purple-300" />
                  )}
                  <div>
                    <h3 className="text-sm sm:text-base font-extrabold">
                      {selectedScope === 'internal_branch'
                        ? 'استمارة حجز إيفينت داخلي متعدد الفروع بتواريخ مخصصة (Indoor Booking)'
                        : 'استمارة تسجيل وحجز إيفينت خارجي (Outdoor Event & Booth)'}
                    </h3>
                    <p className="text-[11px] opacity-85">
                      سيتم إصدار رقم طلب مرجعي فوري بعد الإرسال يمكنك الرجوع إليه لمعرفة رد الإدارة
                    </p>
                  </div>
                </div>

                <span className="text-xs font-mono bg-white/15 px-3 py-1 rounded-lg">
                  {selectedScope === 'internal_branch'
                    ? 'كل فرع بتاريخه الخاص + رقم متابعة للطلب'
                    : 'تحديد الأصناف المتوفرة ونسبة إجمالي الربح'}
                </span>
              </div>

              <div className="p-3.5 sm:p-6 space-y-5 sm:space-y-6 text-xs">
                {formError && (
                  <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 font-bold flex items-center gap-2">
                    <XCircle className="w-4 h-4 text-red-600 shrink-0" />
                    <span>{formError}</span>
                  </div>
                )}

                {/* القسم 1: بيانات الشركة والجهة المنظمة */}
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                      <Building2 className="w-4 h-4 text-orange-700" />
                      <span>أولاً: بيانات الشركة الراعية / الجهة المنظمة للإيفينت</span>
                    </h4>

                    {companies.length > 0 && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setCompanyMode('existing')}
                          className={`px-3 py-1 rounded-lg font-bold transition-colors cursor-pointer ${
                            companyMode === 'existing'
                              ? 'bg-slate-900 text-white'
                              : 'bg-white text-slate-700 border border-slate-300'
                          }`}
                        >
                          اختيار من الشركات المسجلة ({companies.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setCompanyMode('new')}
                          className={`px-3 py-1 rounded-lg font-bold transition-colors cursor-pointer ${
                            companyMode === 'new'
                              ? 'bg-orange-700 text-white'
                              : 'bg-white text-slate-700 border border-slate-300'
                          }`}
                        >
                          + تسجيل اسم شركة جديدة
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-4 gap-3.5">
                    {companyMode === 'existing' ? (
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          الشركة المعلنة / المنظمة *
                        </label>
                        <select
                          value={selectedCompanyId}
                          onChange={e => setSelectedCompanyId(e.target.value)}
                          className="w-full border border-slate-300 rounded-lg p-2.5 bg-white font-bold text-slate-900"
                        >
                          {companies.map(c => (
                            <option key={c.id} value={c.id}>
                              {c.name} ({c.brandCategory})
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : (
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          اسم الشركة أو الجهة الجديدة *
                        </label>
                        <input
                          type="text"
                          value={newCompanyName}
                          onChange={e => setNewCompanyName(e.target.value)}
                          placeholder="مثال: شركة لوريال مصر..."
                          className="w-full border border-orange-300 rounded-lg p-2.5 bg-white font-bold"
                          required={companyMode === 'new'}
                        />
                      </div>
                    )}

                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        اسم منسق الحجز / المسؤول
                      </label>
                      <input
                        type="text"
                        value={contactPerson}
                        onChange={e => setContactPerson(e.target.value)}
                        placeholder="الاسم الثلاثي لمنسق الفعالية"
                        className="w-full border border-slate-300 rounded-lg p-2.5 bg-white"
                      />
                    </div>

                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        رقم الموبايل / واتساب للتواصل
                      </label>
                      <input
                        type="text"
                        value={contactPhone}
                        onChange={e => setContactPhone(e.target.value)}
                        placeholder="010XXXXXXXX"
                        className="w-full border border-slate-300 rounded-lg p-2.5 bg-white font-mono"
                      />
                    </div>

                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        البريد الإلكتروني (اختياري)
                      </label>
                      <input
                        type="email"
                        value={contactEmail}
                        onChange={e => setContactEmail(e.target.value)}
                        placeholder="events@company.com"
                        className="w-full border border-slate-300 rounded-lg p-2.5 bg-white font-mono"
                      />
                    </div>
                  </div>
                </div>

                {/* القسم 2: بيانات الإيفينت الأساسية والفروع وتاريخ كل فرع */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="md:col-span-2">
                    <label className="block font-bold text-slate-700 mb-1">
                      {selectedScope === 'internal_branch'
                        ? 'اسم الإيفينت / الحملة الترويجية داخل الفروع *'
                        : 'اسم الإيفينت الخارجي ومكان الانعقاد (النادي / الجامعة / المول) *'}
                    </label>
                    <input
                      type="text"
                      value={title}
                      onChange={e => setTitle(e.target.value)}
                      placeholder={
                        selectedScope === 'internal_branch'
                          ? 'مثال: أسبوع العناية بالبشرة وفحص البشرة المجاني'
                          : 'مثال: إيفينت وبوث طبي بنادي الصيد / قافلة جامعة القاهرة'
                      }
                      className="w-full border border-slate-300 rounded-lg p-2.5 font-bold text-slate-900"
                      required
                    />
                  </div>

                  {/* تحديد سنة الحجز المطلوبة (يدعم 2026 / 2027 / 2028+) */}
                  <div className="md:col-span-2 p-3.5 rounded-xl bg-amber-50/90 border-2 border-amber-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <span className="font-extrabold text-amber-950 text-xs sm:text-sm flex items-center gap-1.5">
                        <Calendar className="w-4 h-4 text-orange-600" />
                        <span>تحديد سنة الحجز المطلوبة (حجوزات 2026 / 2027 / 2028)</span>
                      </span>
                      <p className="text-[11px] text-amber-900 mt-0.5">
                        اختر سنة الحجز ليتم ضبط التواريخ الافتراضية وجدول الفروع تلقائياً على السنة المختارة
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {[2026, 2027, 2028, 2029, 2030].map(yr => (
                        <button
                          key={yr}
                          type="button"
                          onClick={() => applyBookingYear(yr)}
                          className={`px-3.5 py-1.5 rounded-xl font-mono font-extrabold text-xs transition-all cursor-pointer border ${
                            bookingYear === yr
                              ? 'bg-orange-700 text-white border-orange-800 shadow-sm'
                              : 'bg-white text-slate-800 border-amber-300 hover:bg-amber-100'
                          }`}
                        >
                          {yr}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* في حالة Indoor: اختيار أكثر من فرع + جدول تحديد تاريخ مستقل لكل فرع */}
                  {selectedScope === 'internal_branch' && (
                    <div className="md:col-span-2 p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <label className="font-extrabold text-emerald-950 text-sm flex items-center gap-1.5">
                            <Store className="w-4 h-4 text-emerald-700" />
                            <span>ثانياً: اختيار الفروع المستضيفة وتحديد تاريخ كل فرع على حدة *</span>
                          </label>
                          <p className="text-[11px] text-emerald-800 mt-0.5">
                            اختر فرعاً واحداً أو أكثر من القائمة، ثم حدد تاريخ البداية والنهاية المخصص لكل فرع بالجدول أسفله
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-extrabold px-3 py-1 rounded-full shadow-2xs bg-emerald-700 text-white">
                            تم اختيار {indoorBranchIds.length} فرع
                          </span>
                          <span
                            className={`text-xs font-extrabold px-3 py-1 rounded-full shadow-2xs ${
                              selectedAlexandriaCount >= MAX_ALEXANDRIA_INDOOR_BRANCHES
                                ? 'bg-amber-600 text-white'
                                : 'bg-white text-emerald-900 border border-emerald-300'
                            }`}
                          >
                            الإسكندرية: {selectedAlexandriaCount}/{MAX_ALEXANDRIA_INDOOR_BRANCHES}
                          </span>
                          <button
                            type="button"
                            onClick={selectAllFilteredIndoorBranches}
                            className="px-2.5 py-1 rounded-lg bg-white hover:bg-emerald-100 text-emerald-800 border border-emerald-300 text-[11px] font-bold transition-colors cursor-pointer"
                          >
                            تحديد المعروض
                          </button>
                          {indoorBranchIds.length > 0 && (
                            <button
                              type="button"
                              onClick={clearIndoorBranchesSelection}
                              className="px-2.5 py-1 rounded-lg bg-white hover:bg-red-50 text-red-600 border border-red-200 text-[11px] font-bold transition-colors cursor-pointer"
                            >
                              إلغاء التحديد
                            </button>
                          )}
                        </div>
                      </div>

                      {/* رسالة توضيحية دائمة حول قواعد وضوابط حجز الفروع */}
                      <div
                        className={`rounded-xl border px-3.5 py-2.5 flex items-start gap-2 text-xs font-bold ${
                          selectedAlexandriaCount >= MAX_ALEXANDRIA_INDOOR_BRANCHES
                            ? 'bg-amber-50 border-amber-300 text-amber-950'
                            : 'bg-white/90 border-emerald-200 text-emerald-950'
                        }`}
                      >
                        <AlertCircle
                          className={`w-4 h-4 shrink-0 mt-0.5 ${
                            selectedAlexandriaCount >= MAX_ALEXANDRIA_INDOOR_BRANCHES
                              ? 'text-amber-600'
                              : 'text-emerald-700'
                          }`}
                        />
                        <div className="space-y-0.5 leading-relaxed">
                          <p>
                            ضوابط الحجز: أقصى عدد لفروع <strong>الإسكندرية</strong> هو{' '}
                            <strong className="font-mono">{MAX_ALEXANDRIA_INDOOR_BRANCHES}</strong> فروع (باقي المحافظات مفتوحة بدون حد أقصى)، وأقصى مدة للفرع الواحد{' '}
                            <strong className="font-mono">{MAX_INDOOR_DAYS_PER_BRANCH} أيام</strong>، ولا يجوز حجز نفس الفرع لنفس الشركة مرتين في نفس الشهر.
                          </p>
                        </div>
                      </div>

                      {branchLimitNotice && (
                        <div className="rounded-xl bg-amber-100 border-2 border-amber-400 text-amber-950 px-3.5 py-2.5 flex items-start justify-between gap-2 text-xs font-extrabold">
                          <div className="flex items-start gap-2">
                            <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                            <span>{branchLimitNotice}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setBranchLimitNotice(null)}
                            className="text-amber-800 hover:text-amber-950 px-1 font-bold cursor-pointer shrink-0"
                            aria-label="إغلاق التنبيه"
                          >
                            ×
                          </button>
                        </div>
                      )}

                      {/* شريط البحث والفلترة بالمحافظة والكلاس */}
                      <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setBranchGovFilter('all')}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                              branchGovFilter === 'all'
                                ? 'bg-emerald-800 text-white border-emerald-800'
                                : 'bg-white text-slate-700 border-emerald-200 hover:bg-emerald-100/50'
                            }`}
                          >
                            كل المحافظات ({branches.length})
                          </button>
                          {availableGovernorates.map(gov => (
                            <button
                              key={gov}
                              type="button"
                              onClick={() => setBranchGovFilter(gov)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                                branchGovFilter === gov
                                  ? 'bg-emerald-800 text-white border-emerald-800'
                                  : 'bg-white text-slate-700 border-emerald-200 hover:bg-emerald-100/50'
                              }`}
                            >
                              {gov}
                            </button>
                          ))}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            value={branchClassFilter}
                            onChange={e => setBranchClassFilter(e.target.value)}
                            className="border border-emerald-300 rounded-lg px-2.5 py-1.5 bg-white text-xs font-bold text-slate-700"
                          >
                            <option value="all">كل الكلاسات</option>
                            {availableClassTiers.map(cls => (
                              <option key={cls} value={cls}>
                                {cls}
                              </option>
                            ))}
                          </select>

                          <input
                            type="text"
                            value={branchSearch}
                            onChange={e => setBranchSearch(e.target.value)}
                            placeholder="ابحث باسم الفرع أو الكود أو المنطقة..."
                            className="border border-emerald-300 rounded-lg px-3 py-1.5 bg-white text-xs sm:w-56"
                          />
                        </div>
                      </div>

                      {/* شبكة اختيار الفروع المتعددة */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-56 overflow-y-auto p-1">
                        {filteredBranches.map(b => {
                          const isSelected = indoorBranchIds.includes(b.id);
                          const busyList = branchBusyRangesMap.get(b.id) || [];
                          const bSchedule = indoorBranchSchedules[b.id] || { startDate, endDate };
                          const hasBusyInWindow = getOverlappingBusyRanges(
                            bSchedule.startDate,
                            bSchedule.endDate,
                            busyList
                          ).length > 0;
                          const isAtLimit =
                            !isSelected &&
                            isAlexandriaBranch(b) &&
                            selectedAlexandriaCount >= MAX_ALEXANDRIA_INDOOR_BRANCHES;
                          return (
                            <button
                              key={b.id}
                              type="button"
                              onClick={() => toggleIndoorBranch(b.id)}
                              className={`text-right p-2.5 rounded-xl border transition-all flex items-start gap-2.5 cursor-pointer ${
                                isSelected
                                  ? 'bg-emerald-700 text-white border-emerald-800 shadow-xs'
                                  : isAtLimit
                                  ? 'bg-slate-50 text-slate-400 border-slate-200 opacity-70 hover:opacity-90'
                                  : 'bg-white text-slate-800 border-emerald-200/80 hover:border-emerald-400 hover:bg-emerald-50/40'
                              }`}
                            >
                              <div
                                className={`w-4 h-4 rounded mt-0.5 flex items-center justify-center border shrink-0 ${
                                  isSelected
                                    ? 'bg-white text-emerald-800 border-white'
                                    : 'border-slate-300 bg-slate-50'
                                }`}
                              >
                                {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center justify-between gap-1">
                                  <span className="font-bold text-xs truncate">{b.name}</span>
                                  <span
                                    className={`text-[10px] font-mono px-1.5 py-0.5 rounded shrink-0 ${
                                      isSelected
                                        ? 'bg-emerald-800 text-emerald-100'
                                        : 'bg-slate-100 text-slate-600'
                                    }`}
                                  >
                                    {b.code}
                                  </span>
                                </div>
                                <div
                                  className={`text-[10px] mt-0.5 flex items-center justify-between gap-1 ${
                                    isSelected ? 'text-emerald-100' : 'text-slate-500'
                                  }`}
                                >
                                  <span className="truncate">{b.governorate} — {b.district} ({b.classTier})</span>
                                  {busyList.length > 0 && (
                                    <span
                                      className={`shrink-0 px-1.5 py-0.2 rounded font-bold text-[9px] ${
                                        hasBusyInWindow
                                          ? 'bg-amber-400 text-slate-950'
                                          : isSelected
                                          ? 'bg-emerald-800 text-amber-200'
                                          : 'bg-amber-50 text-amber-800 border border-amber-200'
                                      }`}
                                    >
                                      {hasBusyInWindow ? 'محجوز بالتاريخ' : `${busyList.length} حجز`}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>

                      {/* جدول تواريخ الفروع المختارة (كل فرع بتاريخه الخاص) */}
                      <div className="bg-white rounded-xl border-2 border-emerald-300 p-4 space-y-3">
                        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-emerald-100">
                          <div>
                            <h5 className="font-extrabold text-emerald-950 text-sm flex items-center gap-1.5">
                              <Calendar className="w-4 h-4 text-emerald-700" />
                              <span>جدول تواريخ الفروع المختارة ({selectedIndoorBranchRows.length} فرع — كل فرع بتاريخه)</span>
                            </h5>
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              يمكنك تعديل تاريخ البداية والنهاية لكل فرع بشكل مستقل، أو تعميم تاريخ موحد على جميع الفروع المختارة ثم تعديل أي فرع منها
                            </p>
                          </div>

                          {/* أداة تعميم تاريخ افتراضي سريع على الفروع المختارة */}
                          <div className="flex flex-wrap items-end gap-2 bg-emerald-50/70 p-2.5 rounded-xl border border-emerald-200">
                            <div>
                              <label className="block text-[10px] font-bold text-emerald-900 mb-0.5">
                                بداية افتراضية:
                              </label>
                              <input
                                type="date"
                                value={startDate}
                                onChange={e => {
                                  const val = e.target.value;
                                  setStartDate(val);
                                  setEndDate(prevEnd => clampEndDateForIndoor(val, prevEnd));
                                }}
                                className="border border-emerald-300 rounded-lg px-2 py-1 bg-white font-mono text-[11px]"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] font-bold text-emerald-900 mb-0.5">
                                نهاية افتراضية (بحد أقصى 5 أيام):
                              </label>
                              <input
                                type="date"
                                value={clampEndDateForIndoor(startDate, endDate)}
                                min={startDate}
                                max={addDaysToIsoDate(startDate, MAX_INDOOR_DAYS_PER_BRANCH - 1)}
                                onChange={e => {
                                  const raw = e.target.value;
                                  const clamped = clampEndDateForIndoor(startDate, raw);
                                  if (clamped !== raw) {
                                    setBranchLimitNotice(
                                      `أقصى مدة حجز مسموحة للفرع الواحد هي ${MAX_INDOOR_DAYS_PER_BRANCH} أيام فقط.`
                                    );
                                  }
                                  setEndDate(clamped);
                                }}
                                className="border border-emerald-300 rounded-lg px-2 py-1 bg-white font-mono text-[11px]"
                              />
                            </div>
                            <button
                              type="button"
                              onClick={applyDefaultDatesToAllSelectedBranches}
                              className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-[11px] cursor-pointer"
                            >
                              تطبيق على كل المحدد
                            </button>
                          </div>
                        </div>

                        {selectedIndoorBranchRows.length === 0 ? (
                          <div className="text-center py-6 text-slate-500 text-xs">
                            اختر فرعاً واحداً أو أكثر من الشبكة أعلاه ليظهر هنا وتحدد له تاريخه الخاص.
                          </div>
                        ) : (
                          <div className="space-y-2.5 max-h-80 overflow-y-auto pl-1">
                            {selectedIndoorBranchRows.map((row, idx) => {
                              const rule = evaluateDay22Rule(row.startDate, bookingDate);
                              const busyRanges = branchBusyRangesMap.get(row.branch.id) || [];
                              const overlaps = getOverlappingBusyRanges(row.startDate, row.endDate, busyRanges);
                              const duplicateMonth = duplicateCompanyBranchMonthMap.get(row.branch.id);
                              const selectedYearPrefix = (row.startDate || String(bookingYear)).slice(0, 4);
                              const relevantBusy = busyRanges.filter(r => r.startDate.startsWith(selectedYearPrefix));
                              const displayBusy = (relevantBusy.length > 0 ? relevantBusy : busyRanges).slice(0, 5);
                              return (
                                <div
                                  key={row.branch.id}
                                  className={`p-3 rounded-xl border transition-colors space-y-2 ${
                                    duplicateMonth
                                      ? 'bg-rose-50/70 border-rose-400'
                                      : overlaps.length > 0
                                      ? 'bg-amber-50/70 border-amber-400'
                                      : 'bg-slate-50/80 border-slate-200 hover:border-emerald-300'
                                  }`}
                                >
                                  <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center">
                                    <div className="md:col-span-5 flex items-center gap-2.5 min-w-0">
                                      <span className="w-6 h-6 rounded-lg bg-emerald-700 text-white font-mono font-extrabold text-[11px] flex items-center justify-center shrink-0">
                                        {idx + 1}
                                      </span>
                                      <div className="min-w-0">
                                        <div className="font-extrabold text-slate-900 text-xs truncate">
                                          <span className="font-mono text-emerald-700 ml-1">[{row.branch.code}]</span>
                                          {row.branch.name}
                                        </div>
                                        <div className="text-[10px] text-slate-500 flex items-center gap-1.5 flex-wrap">
                                          <span>{row.branch.governorate} · {row.branch.classTier}</span>
                                          <span className="text-emerald-700 font-bold">· {rule.text}</span>
                                          <span className="font-mono font-extrabold text-orange-800 bg-orange-50 border border-orange-200 px-1.5 py-0.2 rounded">
                                            المدة: {row.durationDays} / {MAX_INDOOR_DAYS_PER_BRANCH} أيام
                                          </span>
                                        </div>
                                      </div>
                                    </div>

                                    <div className="md:col-span-3">
                                      <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                                        تاريخ بداية هذا الفرع *
                                      </label>
                                      <input
                                        type="date"
                                        value={row.startDate}
                                        onChange={e =>
                                          updateSingleBranchSchedule(row.branch.id, 'startDate', e.target.value)
                                        }
                                        className={`w-full min-h-[42px] border rounded-lg px-2.5 py-2 bg-white font-mono font-bold text-slate-900 text-xs ${
                                          overlaps.length > 0 ? 'border-amber-500' : 'border-emerald-300'
                                        }`}
                                        required
                                      />
                                    </div>

                                    <div className="md:col-span-3">
                                      <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                                        تاريخ نهاية هذا الفرع (بحد أقصى 5 أيام) *
                                      </label>
                                      <input
                                        type="date"
                                        value={row.endDate}
                                        min={row.startDate}
                                        max={addDaysToIsoDate(row.startDate, MAX_INDOOR_DAYS_PER_BRANCH - 1)}
                                        onChange={e =>
                                          updateSingleBranchSchedule(row.branch.id, 'endDate', e.target.value)
                                        }
                                        className={`w-full min-h-[42px] border rounded-lg px-2.5 py-2 bg-white font-mono font-bold text-slate-900 text-xs ${
                                          overlaps.length > 0 ? 'border-amber-500' : 'border-emerald-300'
                                        }`}
                                        required
                                      />
                                    </div>

                                    <div className="md:col-span-1 flex justify-end">
                                      <button
                                        type="button"
                                        onClick={() => toggleIndoorBranch(row.branch.id)}
                                        className="p-2 rounded-lg text-red-500 hover:bg-red-50 hover:text-red-700 transition-colors cursor-pointer"
                                        title="إزالة هذا الفرع"
                                      >
                                        <Trash2 className="w-4 h-4" />
                                      </button>
                                    </div>
                                  </div>

                                  {duplicateMonth && (
                                    <div className="flex items-start gap-1.5 p-2 rounded-lg bg-rose-100 border border-rose-300 text-[11px] text-rose-950 font-extrabold">
                                      <AlertCircle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
                                      <span>
                                        غير مسموح: هذه الشركة لديها حجز مسجل بالفعل في فرع {row.branch.name} خلال شهر {duplicateMonth}، ولا يجوز حجز نفس الفرع لنفس الشركة مرتين في الشهر.
                                      </span>
                                    </div>
                                  )}

                                  {overlaps.length > 0 && (
                                    <div className="flex items-start gap-1.5 p-2 rounded-lg bg-rose-50 border border-rose-200 text-[11px] text-rose-900 font-bold">
                                      <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                                      <span>
                                        تنبيه: هذا الفرع محجوز مسبقاً في{' '}
                                        {overlaps
                                          .map(o => formatOverlapDateRangeAr(o.overlapStart, o.overlapEnd))
                                          .join(' ، ')}
                                        . يُنصح باختيار تاريخ آخر متاح قبل إرسال الطلب.
                                      </span>
                                    </div>
                                  )}

                                  {displayBusy.length > 0 && (
                                    <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                                      <span className="font-bold text-slate-600">التواريخ المحجوزة مسبقاً بهذا الفرع:</span>
                                      {displayBusy.map((br, bIndex) => (
                                        <span
                                          key={`${br.startDate}-${br.endDate}-${bIndex}`}
                                          className="px-2 py-0.5 rounded-md bg-white border border-amber-300 text-amber-950 font-mono font-bold"
                                        >
                                          {br.endDate !== br.startDate
                                            ? `${br.startDate} ← ${br.endDate}`
                                            : br.startDate}
                                        </span>
                                      ))}
                                      {relevantBusy.length > 5 && (
                                        <span className="text-slate-500 font-bold">
                                          +{relevantBusy.length - 5} مواعيد أخرى
                                        </span>
                                      )}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* حقول تاريخ الإيفينت الخارجي فقط (للداخلي التواريخ محددة لكل فرع أعلاه) */}
                  {selectedScope === 'outdoor_campaign' && (
                    <>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          تاريخ بداية الإيفينت *
                        </label>
                        <input
                          type="date"
                          value={startDate}
                          onChange={e => {
                            setStartDate(e.target.value);
                            if (endDate < e.target.value) setEndDate(e.target.value);
                          }}
                          className="w-full border border-slate-300 rounded-lg p-2.5 font-mono"
                          required
                        />
                      </div>

                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          تاريخ نهاية الإيفينت *
                        </label>
                        <input
                          type="date"
                          value={endDate}
                          min={startDate}
                          onChange={e => setEndDate(e.target.value)}
                          className="w-full border border-slate-300 rounded-lg p-2.5 font-mono"
                          required
                        />
                      </div>
                    </>
                  )}

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      عدد البروموترز المشاركين {selectedScope === 'internal_branch' ? '(لكل فرع)' : ''} *
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={30}
                      value={promoterCount}
                      onChange={e => setPromoterCount(Number(e.target.value))}
                      className="w-full border border-slate-300 rounded-lg p-2.5 font-mono font-bold"
                      required
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      المبيعات المستهدفة {selectedScope === 'internal_branch' ? '(لكل فرع - ج.م)' : '(ج.م)'} *
                    </label>
                    <input
                      type="number"
                      value={targetSales}
                      onChange={e => setTargetSales(Number(e.target.value))}
                      className="w-full border border-slate-300 rounded-lg p-2.5 font-mono font-bold text-emerald-800"
                      required
                    />
                  </div>
                </div>

                {/* القسم المخصص للإيفينتات الداخلية Indoor: قاعدة يوم 22 والعرض الترويجي */}
                {selectedScope === 'internal_branch' && (
                  <div className="p-4 rounded-xl bg-amber-50/90 border border-amber-200 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-extrabold text-amber-950 text-sm flex items-center gap-1.5">
                        <Calendar className="w-4 h-4 text-amber-700" />
                        <span>بيانات حجز يوم 22 والعروض والحملات داخل الصيدلية (Indoor)</span>
                      </span>
                      <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300">
                        {day22RuleStatus.text}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div>
                        <label className="block font-bold text-amber-950 mb-1">
                          تاريخ تقديم الحجز (قاعدة يوم 22 للشهر السابق)
                        </label>
                        <input
                          type="date"
                          value={bookingDate}
                          onChange={e => setBookingDate(e.target.value)}
                          className="w-full border border-amber-300 rounded-lg p-2.5 bg-white font-mono"
                        />
                      </div>

                      <div>
                        <label className="block font-bold text-amber-950 mb-1">
                          عنوان العرض الترويجي للجمهور *
                        </label>
                        <input
                          type="text"
                          value={offerTitle}
                          onChange={e => setOfferTitle(e.target.value)}
                          placeholder="مثال: خصم 25% + جلسة فحص بشرة مجانية"
                          className="w-full border border-amber-300 rounded-lg p-2.5 bg-white font-bold"
                          required
                        />
                      </div>

                      <div>
                        <label className="block font-bold text-amber-950 mb-1">
                          نسبة الخصم الترويجي للعملاء (%)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={90}
                          value={discountPct}
                          onChange={e => setDiscountPct(Number(e.target.value))}
                          className="w-full border border-amber-300 rounded-lg p-2.5 bg-white font-mono font-bold text-emerald-800"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* القسم المخصص للإيفينتات الخارجية Outdoor: نسبة الربح والأصناف الموجودة */}
                {selectedScope === 'outdoor_campaign' && (
                  <div className="space-y-5">
                    <div className="p-4 rounded-xl bg-purple-50/70 border border-purple-200 space-y-4">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="bg-white p-3.5 rounded-xl border border-purple-200">
                          <label className="block font-extrabold text-purple-950 mb-1 flex items-center gap-1.5">
                            <Percent className="w-4 h-4 text-purple-700" />
                            <span>نسبة إجمالي الربح على مبيعات الإيفينت الخارجي (%) *</span>
                          </label>
                          <div className="flex items-center gap-3 mt-2">
                            <input
                              type="number"
                              min={0}
                              max={100}
                              step="0.5"
                              value={grossProfitPct}
                              onChange={e => setGrossProfitPct(Number(e.target.value))}
                              className="w-28 border border-purple-300 rounded-lg p-2 font-mono font-extrabold text-base text-purple-900 text-center"
                            />
                            <div className="text-[11px] text-slate-600">
                              <div>إجمالي الربح المتوقع من المبيعات:</div>
                              <strong className="font-mono text-sm text-emerald-700">
                                {outdoorGrossProfitAmount.toLocaleString('ar-EG')} ج.م
                              </strong>
                            </div>
                          </div>
                        </div>

                        <div className="bg-white p-3.5 rounded-xl border border-purple-200">
                          <label className="block font-extrabold text-purple-950 mb-1 flex items-center gap-1.5">
                            <Package className="w-4 h-4 text-purple-700" />
                            <span>ملخص الأصناف والخطوط العلاجية المتوفرة في الإيفينت</span>
                          </label>
                          <input
                            type="text"
                            value={availableItemsSummary}
                            onChange={e => setAvailableItemsSummary(e.target.value)}
                            placeholder="مثال: منتجات العناية بالبشرة والشعر + فيتامينات + أجهزة قياس..."
                            className="w-full border border-purple-200 rounded-lg p-2 bg-slate-50/70 mt-1"
                          />
                        </div>
                      </div>

                      {/* قائمة الأصناف الموجودة بالتفصيل */}
                      <div className="bg-white p-4 rounded-xl border border-purple-200 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-extrabold text-slate-900">
                            قائمة الأصناف الموجودة في الإيفينت ({availableItems.length} صنف)
                          </span>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {[
                              'واقي شمس وعناية بالبشرة',
                              'منتجات عناية بالشعر',
                              'فيتامينات ومكملات غذائية',
                              'أجهزة قياس سكر وضغط',
                              'حفاضات وعناية بالطفل'
                            ].map(preset => (
                              <button
                                key={preset}
                                type="button"
                                onClick={() => addAvailableItemRow(preset, 'متوفر بالبوث')}
                                className="px-2 py-1 rounded bg-purple-50 hover:bg-purple-100 text-purple-800 border border-purple-200 text-[11px] font-bold cursor-pointer"
                              >
                                + {preset}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            value={newItemName}
                            onChange={e => setNewItemName(e.target.value)}
                            placeholder="اسم الصنف أو المجموعة الدوائية / التجميلية..."
                            className="flex-1 border border-slate-300 rounded-lg p-2"
                          />
                          <input
                            type="text"
                            value={newItemNotes}
                            onChange={e => setNewItemNotes(e.target.value)}
                            placeholder="الكمية أو الملاحظة (مثال: 100 عبوة)"
                            className="sm:w-56 border border-slate-300 rounded-lg p-2"
                          />
                          <button
                            type="button"
                            onClick={() => addAvailableItemRow()}
                            className="px-4 py-2 rounded-lg bg-purple-700 hover:bg-purple-800 text-white font-bold shrink-0 cursor-pointer"
                          >
                            + إضافة صنف
                          </button>
                        </div>

                        {availableItems.length > 0 && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                            {availableItems.map(item => (
                              <div
                                key={item.id}
                                className="flex items-center justify-between gap-2 p-2 rounded-lg bg-slate-50 border border-slate-200"
                              >
                                <div className="flex-1 min-w-0">
                                  <input
                                    type="text"
                                    value={item.name}
                                    onChange={e =>
                                      updateAvailableItemRow(item.id, { name: e.target.value })
                                    }
                                    className="w-full bg-white border border-slate-200 rounded px-2 py-1 font-bold text-slate-800 text-xs"
                                  />
                                </div>
                                <input
                                  type="text"
                                  value={item.quantityOrNotes || ''}
                                  onChange={e =>
                                    updateAvailableItemRow(item.id, {
                                      quantityOrNotes: e.target.value
                                    })
                                  }
                                  placeholder="الكمية"
                                  className="w-28 bg-white border border-slate-200 rounded px-2 py-1 text-slate-600 text-xs"
                                />
                                <button
                                  type="button"
                                  onClick={() => removeAvailableItemRow(item.id)}
                                  className="text-red-500 hover:text-red-700 p-1 cursor-pointer"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* ملاحظات إضافية */}
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    ملاحظات وتجهيزات مطلوبة (اختياري)
                  </label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={e => setNotes(e.target.value)}
                    placeholder="أي ملاحظات حول الاستاندات، الهدايا، أسماء البروموترز، أو مواعيد التواجد..."
                    className="w-full border border-slate-300 rounded-lg p-2.5"
                  />
                </div>

                {selectedBranchOverlaps.length > 0 && (
                  <div className="p-3.5 rounded-xl bg-amber-50 border-2 border-amber-400 text-xs text-amber-950 space-y-1.5">
                    <div className="flex items-center gap-2 font-extrabold">
                      <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
                      <span>
                        يوجد تداخل في التواريخ مع حجوزات مؤكدة مسبقاً في ({selectedBranchOverlaps.length}) فرع:
                      </span>
                    </div>
                    <ul className="list-disc pr-5 space-y-0.5 text-[11px] font-bold text-amber-900">
                      {selectedBranchOverlaps.map(item => (
                        <li key={item.branchId}>
                          {item.branchName} ({item.branchCode}): محجوز مسبقاً{' '}
                          {item.overlaps.map(o => formatOverlapDateRangeAr(o.overlapStart, o.overlapEnd)).join(' ، ')}
                        </li>
                      ))}
                    </ul>
                    <p className="text-[11px] text-amber-800">
                      يمكنك تعديل التواريخ أعلاه الآن لتسريع الموافقة، أو إرسال الطلب كما هو لمراجعة إدارة التسويق.
                    </p>
                  </div>
                )}

                {/* زر إرسال وتأكيد الحجز */}
                <div className="sticky bottom-0 z-20 -mx-3.5 px-3.5 sm:mx-0 sm:px-0 py-3 sm:py-4 sm:pt-4 border-t border-slate-200 bg-white/95 backdrop-blur-md safe-area-pb sm:static sm:bg-transparent sm:backdrop-blur-none flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2 sm:gap-3 rounded-b-2xl">
                  <div className="hidden sm:flex text-xs text-slate-600 items-center gap-1.5">
                    <Hash className="w-4 h-4 text-emerald-700" />
                    <span>
                      سيتم إصدار <strong>رقم طلب مرجعي</strong> فور الإرسال للرجوع إليه ومعرفة رد الإدارة
                    </span>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className={`w-full sm:w-auto justify-center px-5 sm:px-6 py-3 rounded-xl text-white font-extrabold text-sm shadow-md transition-all flex items-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                      selectedScope === 'internal_branch'
                        ? 'bg-emerald-700 hover:bg-emerald-800'
                        : 'bg-purple-700 hover:bg-purple-800'
                    }`}
                  >
                    {isSubmitting ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>جاري إرسال طلبك...</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        <span>
                          {selectedScope === 'internal_branch'
                            ? `إرسال طلب الحجز (${selectedIndoorBranchRows.length} فرع) وإصدار رقم المتابعة`
                            : 'تأكيد وإرسال حجز الإيفينت الخارجي وإصدار رقم المتابعة'}
                        </span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </form>
          </>
        )}
      </main>

      {/* نافذة تغيير الفرع لطلب مرفوض وإعادة إرساله على نفس رقم الطلب */}
      {rebookTargetEvent && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto">
          <form
            onSubmit={handleConfirmRebookBranch}
            className="bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl border border-orange-200 max-w-2xl w-full p-4 sm:p-6 space-y-4 text-xs max-h-[92vh] overflow-y-auto safe-area-pb"
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200">
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1 bg-orange-100 text-orange-950 border border-orange-200 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold">
                  <Store className="w-3.5 h-3.5 text-orange-700" />
                  <span>تعديل الفرع على نفس رقم الطلب ({rebookTargetEvent.requestNumber || rebookTargetEvent.companyName})</span>
                </span>
                <h3 className="text-sm sm:text-base font-extrabold text-slate-900 mt-1.5">
                  اختيار فرع بديل وإعادة إرسال الطلب للمراجعة
                </h3>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  الفرع المرفوض حالياً: <strong className="text-red-800">{rebookTargetEvent.branchName}</strong> ({rebookTargetEvent.startDate} ← {rebookTargetEvent.endDate})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRebookTargetEvent(null)}
                disabled={isRebooking}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer shrink-0"
                aria-label="إغلاق"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            {rebookTargetEvent.adminResponseNote && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-900 text-[11px] font-bold">
                سبب الاعتذار: {rebookTargetEvent.adminResponseNote}
              </div>
            )}

            {rebookError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-300 text-red-800 font-bold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                <span>{rebookError}</span>
              </div>
            )}

            {/* تحديد التواريخ المطلوبة */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200">
              <div>
                <label className="block font-extrabold text-slate-700 mb-1">
                  تاريخ بداية الفعالية *
                </label>
                <input
                  type="date"
                  value={rebookStartDate}
                  onChange={e => {
                    const v = e.target.value;
                    setRebookStartDate(v);
                    setRebookEndDate(prevEnd =>
                      rebookTargetEvent.scope === 'internal_branch'
                        ? clampEndDateForIndoor(v, prevEnd)
                        : prevEnd < v
                        ? v
                        : prevEnd
                    );
                    setRebookError(null);
                  }}
                  className="w-full min-h-[42px] border border-slate-300 focus:border-orange-600 rounded-xl px-3 py-2 bg-white font-mono font-bold text-slate-900"
                  required
                />
              </div>
              <div>
                <label className="block font-extrabold text-slate-700 mb-1">
                  تاريخ نهاية الفعالية {rebookTargetEvent.scope === 'internal_branch' ? '(بحد أقصى 5 أيام)' : ''} *
                </label>
                <input
                  type="date"
                  value={rebookEndDate}
                  min={rebookStartDate}
                  max={
                    rebookTargetEvent.scope === 'internal_branch'
                      ? addDaysToIsoDate(rebookStartDate, MAX_INDOOR_DAYS_PER_BRANCH - 1)
                      : undefined
                  }
                  onChange={e => {
                    const v = e.target.value;
                    setRebookEndDate(
                      rebookTargetEvent.scope === 'internal_branch'
                        ? clampEndDateForIndoor(rebookStartDate, v)
                        : v
                    );
                    setRebookError(null);
                  }}
                  className="w-full min-h-[42px] border border-slate-300 focus:border-orange-600 rounded-xl px-3 py-2 bg-white font-mono font-bold text-slate-900"
                  required
                />
              </div>
            </div>

            {/* البحث والفلترة لاختيار الفرع البديل */}
            <div className="space-y-2.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <label className="font-extrabold text-slate-900 text-xs">
                  اختر الفرع البديل المطلوب *
                </label>
                <div className="relative w-full sm:w-60">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={rebookBranchSearch}
                    onChange={e => setRebookBranchSearch(e.target.value)}
                    placeholder="ابحث باسم الفرع أو الكود..."
                    className="w-full border border-slate-300 focus:border-emerald-600 rounded-xl pr-8 pl-3 py-2 text-xs font-semibold focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex overflow-x-auto no-scrollbar gap-1.5 pb-1">
                <button
                  type="button"
                  onClick={() => setRebookGovFilter('all')}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border shrink-0 whitespace-nowrap cursor-pointer ${
                    rebookGovFilter === 'all'
                      ? 'bg-emerald-800 text-white border-emerald-800'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  كل المحافظات
                </button>
                {availableGovernorates.map(gov => (
                  <button
                    key={gov}
                    type="button"
                    onClick={() => setRebookGovFilter(gov)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border shrink-0 whitespace-nowrap cursor-pointer ${
                      rebookGovFilter === gov
                        ? 'bg-emerald-800 text-white border-emerald-800'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {gov}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto p-1 border border-slate-200 rounded-xl bg-slate-50/70">
                {rebookFilteredBranches.map(b => {
                  const isSelected = rebookBranchId === b.id;
                  const isRejectedOriginal =
                    b.id === rebookTargetEvent.branchId || b.name.trim() === rebookTargetEvent.branchName.trim();
                  const busyList = branchBusyRangesMap.get(b.id) || [];
                  const hasOverlap = getOverlappingBusyRanges(
                    rebookStartDate,
                    rebookEndDate && rebookEndDate >= rebookStartDate ? rebookEndDate : rebookStartDate,
                    busyList
                  ).length > 0;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => {
                        setRebookBranchId(b.id);
                        setRebookError(null);
                      }}
                      className={`text-right p-2.5 rounded-xl border transition-all flex items-start justify-between gap-2 cursor-pointer ${
                        isSelected
                          ? 'bg-emerald-700 text-white border-emerald-800 shadow-xs'
                          : isRejectedOriginal
                          ? 'bg-red-50/60 text-slate-700 border-red-200 hover:border-red-300'
                          : 'bg-white text-slate-800 border-slate-200 hover:border-emerald-400'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="font-extrabold text-xs truncate">
                          <span className={`font-mono ml-1 ${isSelected ? 'text-emerald-200' : 'text-emerald-700'}`}>
                            [{b.code}]
                          </span>
                          {b.name}
                        </div>
                        <div className={`text-[10px] mt-0.5 truncate ${isSelected ? 'text-emerald-100' : 'text-slate-500'}`}>
                          {b.governorate}{b.district ? ` — ${b.district}` : ''}
                        </div>
                      </div>
                      <div className="flex flex-col items-end gap-1 shrink-0">
                        {isSelected && <Check className="w-4 h-4 text-white" />}
                        {isRejectedOriginal && (
                          <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold ${isSelected ? 'bg-red-400/30 text-white' : 'bg-red-100 text-red-800'}`}>
                            السابق
                          </span>
                        )}
                        {hasOverlap && (
                          <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold ${isSelected ? 'bg-amber-300 text-slate-950' : 'bg-amber-100 text-amber-900'}`}>
                            محجوز بالتاريخ
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
                {rebookFilteredBranches.length === 0 && (
                  <div className="col-span-full text-center py-4 text-slate-500 text-xs">
                    لا توجد فروع مطابقة للبحث.
                  </div>
                )}
              </div>
            </div>

            {/* تحذير فوري إن كان الفرع الجديد والتاريخ المختاران محجوزين مسبقاً */}
            {rebookOverlaps.length > 0 && rebookSelectedBranch && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-[11px] font-bold flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <span>
                  تنبيه: فرع {rebookSelectedBranch.name} محجوز مسبقاً في{' '}
                  {rebookOverlaps.map(o => formatOverlapDateRangeAr(o.overlapStart, o.overlapEnd)).join(' ، ')}. يُنصح باختيار فرع أو موعد آخر متاح لتسريع الموافقة.
                </span>
              </div>
            )}

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                ملاحظة لإدارة التسويق (اختياري)
              </label>
              <textarea
                rows={2}
                value={rebookNote}
                onChange={e => setRebookNote(e.target.value)}
                placeholder="مثال: تم اختيار هذا الفرع البديل لتوافر فريق البروموترز بنفس الموعد..."
                className="w-full border border-slate-300 focus:border-orange-600 rounded-xl p-2.5 text-xs font-semibold focus:outline-none"
              />
            </div>

            <div className="pt-3 border-t border-slate-200 flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2">
              <button
                type="button"
                disabled={isRebooking}
                onClick={() => setRebookTargetEvent(null)}
                className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={isRebooking}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-l from-emerald-700 to-teal-700 hover:from-emerald-800 hover:to-teal-800 text-white font-extrabold shadow-sm cursor-pointer disabled:opacity-60"
              >
                {isRebooking ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>جاري حفظ التعديل وإعادة الإرسال...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>تأكيد التعديل وإعادة الإرسال للمراجعة</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
