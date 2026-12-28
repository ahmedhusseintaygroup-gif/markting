import React, { useState, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import {
  MarketingEvent,
  EventPromoter,
  PermanentPromoterSchedule,
  PromoterMonthlyEvaluation,
  WeekDay,
  OutdoorEventExpense,
  OutdoorEventOtherRevenue,
  OutdoorEventItem
} from '../types';
import {
  Calendar,
  Plus,
  Users,
  TrendingUp,
  Building2,
  CheckCircle2,
  Clock,
  X,
  Edit3,
  Trash2,
  Tag,
  Award,
  BarChart3,
  ArrowUpRight,
  Layers,
  Sparkles,
  Check,
  AlertCircle,
  AlertTriangle,
  Store,
  Tent,
  CalendarDays,
  UserCheck,
  Percent,
  Link2,
  Copy,
  Share2,
  ExternalLink,
  MessageSquareText,
  Hash,
  Search,
  RefreshCw,
  MessageCircle,
  LayoutGrid
} from 'lucide-react';
import { ExternalEventBookingView } from './ExternalEventBookingView';
import { CompanyEventsGroupedPanel } from './CompanyEventsGroupedPanel';
import { BranchEventsMapPanel } from './BranchEventsMapPanel';
import { buildWhatsAppApprovalLink } from '../lib/whatsappHelper';
import {
  findIndoorConflictsForEvent,
  findIndoorConflictsForBatch,
  formatOverlapDateRangeAr,
  IndoorApprovalConflictEntry
} from '../lib/eventConflicts';

const ARABIC_MONTHS: { num: number; name: string; prevMonthName: string }[] = [
  { num: 1, name: 'يناير', prevMonthName: 'ديسمبر (السنة السابقة)' },
  { num: 2, name: 'فبراير', prevMonthName: 'يناير' },
  { num: 3, name: 'مارس', prevMonthName: 'فبراير' },
  { num: 4, name: 'أبريل', prevMonthName: 'مارس' },
  { num: 5, name: 'مايو', prevMonthName: 'أبريل' },
  { num: 6, name: 'يونيو', prevMonthName: 'مايو' },
  { num: 7, name: 'يوليو', prevMonthName: 'يونيو' },
  { num: 8, name: 'أغسطس', prevMonthName: 'يوليو' },
  { num: 9, name: 'سبتمبر', prevMonthName: 'أغسطس' },
  { num: 10, name: 'أكتوبر', prevMonthName: 'سبتمبر' },
  { num: 11, name: 'نوفمبر', prevMonthName: 'أكتوبر' },
  { num: 12, name: 'ديسمبر', prevMonthName: 'نوفمبر' }
];

const WEEK_DAYS: WeekDay[] = [
  'السبت',
  'الأحد',
  'الإثنين',
  'الثلاثاء',
  'الأربعاء',
  'الخميس',
  'الجمعة'
];

type MainSectionTab =
  | 'annual_map'          // خريطة السنة كاملة ومقارنة النتائج (مع التعديل المباشر)
  | 'branch_map'          // خريطة الفروع باليوم والشهر والشركة
  | 'company_approvals'   // التجميع باسم الشركة الحاجزة والموافقة السريعة (داخلي + خارجي)
  | 'permanent_promoters' // البروموتر الدائم (الجدول السنوي + المتابعة الشهرية)
  | 'indoor_events'       // إيفينتات Indoor (حجز يوم 22 + العروض والحملات)
  | 'outdoor_events';     // الإيفينتات والقوافل الخارجية (Outdoor)

export const EventsView: React.FC = () => {
  const {
    events: rawEvents,
    permanentPromoters: rawPermanentPromoters,
    promoterAttendanceLogs,
    branches,
    companies,
    currentUser,
    addEvent,
    updateEvent,
    deleteEvent,
    updateEventStatus,
    updatePromoterStatus,
    addPermanentPromoter,
    updatePermanentPromoter,
    deletePermanentPromoter,
    updatePromoterMonthlyEvaluation,
    preliminaryApproveEvent,
    finalApproveEvent,
    respondToEventRequest,
    addCompany,
    refreshEventsFromCloud,
    reloadBranchesFromCloud,
    supabaseStatus,
    eventsRealtimeStatus,
    eventsActionAlert,
    clearEventsActionAlert
  } = useApp();

  const isBranchUser = currentUser?.role === 'branch_user';
  const isPromoterUser = currentUser?.role === 'company_promoter';
  const canManageEvents = Boolean(
    (currentUser?.permissions.canManageEvents || currentUser?.role === 'system_admin') && !isBranchUser
  );
  const canPreliminaryApprove = Boolean(
    currentUser?.permissions.canPreliminaryApprove ||
      currentUser?.role === 'marketing_manager' ||
      currentUser?.role === 'system_admin'
  );
  const canFinalApprove = Boolean(
    currentUser?.permissions.canFinalApprove ||
      currentUser?.role === 'senior_management' ||
      currentUser?.role === 'system_admin'
  );

  const getEventYear = (ev: MarketingEvent): number => {
    const parsed = Number((ev.startDate || '').split('-')[0]);
    return !isNaN(parsed) && parsed >= 2020 && parsed <= 2040 ? parsed : 2026;
  };

  // تقييد الإيفينتات والبروموترز لحساب الفرع (داخل الفرع فقط) أو البروموتر فقط
  const roleScopedEvents = useMemo(() => {
    if (isBranchUser && currentUser?.branchId) {
      return rawEvents.filter(
        e =>
          e.scope === 'internal_branch' &&
          (e.branchId === currentUser.branchId ||
            (e.branchIds && e.branchIds.includes(currentUser.branchId!)))
      );
    }
    if (isPromoterUser && currentUser) {
      return rawEvents.filter(
        e =>
          (currentUser.companyId && e.companyId === currentUser.companyId) ||
          e.promoters.some(
            p =>
              p.phone === currentUser.phone ||
              p.name.trim() === currentUser.name.trim()
          )
      );
    }
    return rawEvents;
  }, [rawEvents, isBranchUser, isPromoterUser, currentUser]);

  const roleScopedPermanentPromoters = useMemo(() => {
    if (isBranchUser && currentUser?.branchId) {
      return rawPermanentPromoters.filter(p => p.branchId === currentUser.branchId);
    }
    if (isPromoterUser && currentUser) {
      return rawPermanentPromoters.filter(
        p =>
          p.promoterPhone === currentUser.phone ||
          p.promoterName.trim() === currentUser.name.trim() ||
          (currentUser.companyId && p.companyId === currentUser.companyId)
      );
    }
    return rawPermanentPromoters;
  }, [rawPermanentPromoters, isBranchUser, isPromoterUser, currentUser]);

  const [activeSection, setActiveSection] = useState<MainSectionTab>(
    isBranchUser ? 'indoor_events' : 'company_approvals'
  );
  const [selectedYear, setSelectedYear] = useState<number>(2027);
  const [yearFilterMode, setYearFilterMode] = useState<'selected' | 'all'>('all');
  const [selectedEvaluationMonth, setSelectedEvaluationMonth] = useState<number>(10); // أكتوبر افتراضياً
  const [includePermanentInComparison, setIncludePermanentInComparison] = useState<boolean>(true);
  const [yearActionNotice, setYearActionNotice] = useState<string | null>(null);

  const availableYears = useMemo(() => {
    const yrs = new Set<number>([2025, 2026, 2027, 2028, 2029, 2030]);
    roleScopedEvents.forEach(e => yrs.add(getEventYear(e)));
    roleScopedPermanentPromoters.forEach(p => {
      if (p.year && p.year >= 2020 && p.year <= 2040) yrs.add(p.year);
    });
    return Array.from(yrs).sort((a, b) => a - b);
  }, [roleScopedEvents, roleScopedPermanentPromoters]);

  const allPendingEventsCount = useMemo(
    () => roleScopedEvents.filter(e => !e.approvalStatus || e.approvalStatus === 'pending_approval').length,
    [roleScopedEvents]
  );

  const pendingEventsByYear = useMemo(() => {
    const counts = new Map<number, number>();
    roleScopedEvents.forEach(e => {
      if (!e.approvalStatus || e.approvalStatus === 'pending_approval') {
        const y = getEventYear(e);
        counts.set(y, (counts.get(y) || 0) + 1);
      }
    });
    return counts;
  }, [roleScopedEvents]);

  const hiddenPendingEntries = useMemo(() => {
    if (yearFilterMode === 'all') return [] as Array<{ year: number; count: number }>;
    return Array.from(pendingEventsByYear.entries())
      .filter(([yr, cnt]) => yr !== selectedYear && cnt > 0)
      .sort((a, b) => a[0] - b[0])
      .map(([year, count]) => ({ year, count }));
  }, [yearFilterMode, selectedYear, pendingEventsByYear]);

  const events = useMemo(() => {
    if (yearFilterMode === 'all') return roleScopedEvents;
    return roleScopedEvents.filter(e => getEventYear(e) === selectedYear);
  }, [roleScopedEvents, selectedYear, yearFilterMode]);

  const permanentPromoters = useMemo(() => {
    if (yearFilterMode === 'all') return roleScopedPermanentPromoters;
    return roleScopedPermanentPromoters.filter(p => (p.year || 2026) === selectedYear);
  }, [roleScopedPermanentPromoters, selectedYear, yearFilterMode]);

  const showYearNotice = (msg: string) => {
    setYearActionNotice(msg);
    setTimeout(() => {
      setYearActionNotice(prev => (prev === msg ? null : prev));
    }, 4000);
  };

  // نافذة التعديل المباشر للشهر من خريطة السنة كاملة
  const [editingMapMonth, setEditingMapMonth] = useState<number | null>(null);

  // البحث برقم الطلب والرد الرسمي على طلبات الإيفينتات
  const [indoorRequestSearch, setIndoorRequestSearch] = useState<string>('');
  const [annualMapViewMode, setAnnualMapViewMode] = useState<'months' | 'by_company'>('months');
  const [indoorViewMode, setIndoorViewMode] = useState<'by_company' | 'cards'>('by_company');
  const [outdoorViewMode, setOutdoorViewMode] = useState<'by_company' | 'cards'>('by_company');
  const [copiedReqNumber, setCopiedReqNumber] = useState<string | null>(null);
  const [replyingEvent, setReplyingEvent] = useState<MarketingEvent | null>(null);
  const [replyDecision, setReplyDecision] = useState<
    NonNullable<MarketingEvent['approvalStatus']>
  >('approved');
  const [replyMessage, setReplyMessage] = useState<string>('');
  const [applyReplyToSameRequest, setApplyReplyToSameRequest] = useState<boolean>(true);

  const openReplyModal = (ev: MarketingEvent) => {
    setReplyingEvent(ev);
    setReplyDecision(
      ev.approvalStatus && ev.approvalStatus !== 'pending_approval'
        ? ev.approvalStatus
        : canFinalApprove
        ? 'approved'
        : 'preliminary_approved'
    );
    setReplyMessage(ev.adminResponseNote || '');
    setApplyReplyToSameRequest(true);
  };

  // نافذة التحذير عند محاولة الموافقة المبدئية على إيفينت داخلي في فرع ويوم محجوز مسبقاً لشركة أخرى
  const [pendingConflictWarning, setPendingConflictWarning] = useState<{
    mode: 'single_preliminary' | 'batch_respond';
    eventIds: string[];
    cleanEventIds: string[];
    conflictEntries: IndoorApprovalConflictEntry[];
    payload?: {
      approvalStatus: NonNullable<MarketingEvent['approvalStatus']>;
      adminResponseNote: string;
      noteOnlyIds?: string[];
    };
  } | null>(null);

  const handlePreliminaryApproveWithConflictCheck = (eventId: string): boolean => {
    const targetEv = rawEvents.find(item => item.id === eventId);
    if (targetEv && targetEv.scope === 'internal_branch') {
      const conflicts = findIndoorConflictsForEvent(targetEv, rawEvents);
      if (conflicts.length > 0) {
        setPendingConflictWarning({
          mode: 'single_preliminary',
          eventIds: [eventId],
          cleanEventIds: [],
          conflictEntries: [{ targetEvent: targetEv, conflicts }]
        });
        return false;
      }
    }
    preliminaryApproveEvent(eventId);
    return true;
  };

  const handleBatchRespondWithConflictCheck = (
    eventIds: string[],
    payload: {
      approvalStatus: NonNullable<MarketingEvent['approvalStatus']>;
      adminResponseNote: string;
      noteOnlyIds?: string[];
    }
  ): boolean => {
    if (payload.approvalStatus === 'preliminary_approved') {
      const { conflictEntries, cleanEventIds } = findIndoorConflictsForBatch(eventIds, rawEvents);
      if (conflictEntries.length > 0) {
        setPendingConflictWarning({
          mode: 'batch_respond',
          eventIds,
          cleanEventIds,
          conflictEntries,
          payload
        });
        return false;
      }
    }
    respondToEventRequest(eventIds, payload);
    return true;
  };

  const handleConfirmPendingConflictAction = (onlyCleanNonConflicting: boolean) => {
    if (!pendingConflictWarning) return;
    const idsToProcess = onlyCleanNonConflicting
      ? pendingConflictWarning.cleanEventIds
      : pendingConflictWarning.eventIds;

    if (pendingConflictWarning.mode === 'single_preliminary') {
      if (idsToProcess.length > 0) {
        idsToProcess.forEach(id => preliminaryApproveEvent(id));
        showYearNotice('تم تأكيد الموافقة المبدئية على الإيفينت رغم وجود تعارض في نفس اليوم والفرع ✓');
      }
    } else if (pendingConflictWarning.payload) {
      const noteOnlyIds = pendingConflictWarning.payload.noteOnlyIds || [];
      if (idsToProcess.length > 0 || (noteOnlyIds.length > 0 && pendingConflictWarning.payload.adminResponseNote.trim())) {
        respondToEventRequest(idsToProcess, pendingConflictWarning.payload);
        showYearNotice(
          onlyCleanNonConflicting
            ? idsToProcess.length > 0
              ? `تمت الموافقة المبدئية على (${idsToProcess.length}) فعاليات غير متعارضة فقط وتخطي المتعارضة ✓`
              : `تم تعميم الملاحظة فقط وتخطي الفعاليات المتعارضة ✓`
            : `تم تأكيد الموافقة المبدئية وحفظ الملاحظات على (${idsToProcess.length}) فعاليات ✓`
        );
      }
    }
    setPendingConflictWarning(null);
  };

  const handleSaveAdminReply = (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyingEvent) return;
    const siblingIds =
      applyReplyToSameRequest && replyingEvent.requestNumber
        ? rawEvents
            .filter(item => item.requestNumber === replyingEvent.requestNumber)
            .map(item => item.id)
        : [replyingEvent.id];
    handleBatchRespondWithConflictCheck(siblingIds, {
      approvalStatus: replyDecision,
      adminResponseNote: replyMessage
    });
    setReplyingEvent(null);
  };

  // نافذة إدارة حضور ومبيعات بروموترز فعالية محددة
  const [activePromoterEventId, setActivePromoterEventId] = useState<string | null>(null);
  const activePromoterEvent = activePromoterEventId
    ? roleScopedEvents.find(e => e.id === activePromoterEventId) || null
    : null;

  // نافذة ومشاركة اللينك الخارجي لحجز الإيفينتات الداخلية والخارجية
  const [isShareLinkModalOpen, setIsShareLinkModalOpen] = useState<boolean>(false);
  const [copiedLinkType, setCopiedLinkType] = useState<'all' | 'indoor' | 'outdoor' | null>(null);
  const [previewExternalScope, setPreviewExternalScope] = useState<'none' | 'all' | 'internal_branch' | 'outdoor_campaign'>('none');

  const getExternalBookingUrl = (type: 'all' | 'indoor' | 'outdoor') => {
    const base = `${window.location.origin}${window.location.pathname}`;
    if (type === 'indoor') return `${base}?booking=indoor`;
    if (type === 'outdoor') return `${base}?booking=outdoor`;
    return `${base}?booking=events`;
  };

  const handleCopyExternalLink = (type: 'all' | 'indoor' | 'outdoor') => {
    const url = getExternalBookingUrl(type);
    navigator.clipboard.writeText(url);
    setCopiedLinkType(type);
    setTimeout(() => setCopiedLinkType(null), 2500);
  };

  // نافذة إضافة / تعديل إيفينت (Indoor أو Outdoor)
  const [isEventModalOpen, setIsEventModalOpen] = useState<boolean>(false);
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formScope, setFormScope] = useState<'internal_branch' | 'outdoor_campaign'>('internal_branch');
  const [formBranchId, setFormBranchId] = useState(branches[0]?.id || '');
  const [formBranchIds, setFormBranchIds] = useState<string[]>(() =>
    branches[0]?.id ? [branches[0].id] : []
  );
  const [formBranchSearch, setFormBranchSearch] = useState<string>('');
  const [formCompanyId, setFormCompanyId] = useState(companies[0]?.id || '');
  const [formCustomCompanyName, setFormCustomCompanyName] = useState('');
  const [formStartDate, setFormStartDate] = useState('2026-11-10');
  const [formEndDate, setFormEndDate] = useState('2026-11-16');
  const [formPromoterCount, setFormPromoterCount] = useState(2);
  const [formTargetSales, setFormTargetSales] = useState(100000);
  const [formActualSales, setFormActualSales] = useState(0);
  const [formStatus, setFormStatus] = useState<MarketingEvent['status']>('scheduled');
  const [formBookingDate, setFormBookingDate] = useState('2026-10-22');
  const [formOfferTitle, setFormOfferTitle] = useState('');
  const [formDiscountPct, setFormDiscountPct] = useState(25);
  const [formCampaignType, setFormCampaignType] = useState('عروض وحملات ترويجية داخل الصيدلية');
  const [formNotes, setFormNotes] = useState('');

  // حقول خاصة بتسجيل بيانات الإيفينتات الخارجية (Outdoor):
  // فرع البيع (الرئيسي | Event | اختيار فرع من الفروع) + المصاريف (بدلات، إيجار بوث...) + إيرادات أخرى + الأصناف الموجودة + نسبة إجمالي الربح
  const [formSellingBranchType, setFormSellingBranchType] = useState<'main' | 'event' | 'branch'>('main');
  const [formSellingBranchId, setFormSellingBranchId] = useState<string>(branches[0]?.id || '');
  const [formGrossProfitPct, setFormGrossProfitPct] = useState<number>(28);
  const [formExpenses, setFormExpenses] = useState<OutdoorEventExpense[]>([
    { id: 'exp-default-1', type: 'بدلات', statement: 'بدلات انتقال وإعاشة فريق الإيفينت', amount: 0 },
    { id: 'exp-default-2', type: 'إيجار بوث', statement: 'إيجار بوث ومساحة العرض الخارجية', amount: 0 }
  ]);
  const [formOtherRevenues, setFormOtherRevenues] = useState<OutdoorEventOtherRevenue[]>([
    { id: 'rev-default-1', statement: '', amount: 0 }
  ]);
  const [formAvailableItems, setFormAvailableItems] = useState<OutdoorEventItem[]>([]);
  const [formAvailableItemsSummary, setFormAvailableItemsSummary] = useState<string>('');
  const [newItemName, setNewItemName] = useState<string>('');
  const [newItemNotes, setNewItemNotes] = useState<string>('');

  // نافذة إضافة / تعديل الجدول السنوي للبروموتر الدائم
  const [isPermanentModalOpen, setIsPermanentModalOpen] = useState<boolean>(false);
  const [editingPermanentId, setEditingPermanentId] = useState<string | null>(null);
  const [ppYear, setPpYear] = useState<number>(2026);
  const [ppCompanyId, setPpCompanyId] = useState(companies[0]?.id || '');
  const [ppCustomCompanyName, setPpCustomCompanyName] = useState('');
  const [ppBranchId, setPpBranchId] = useState(branches[0]?.id || '');
  const [ppPromoterName, setPpPromoterName] = useState('');
  const [ppPromoterPhone, setPpPromoterPhone] = useState('');
  const [ppProductLine, setPpProductLine] = useState('');
  const [ppAssignedDays, setPpAssignedDays] = useState<WeekDay[]>(['السبت', 'الإثنين', 'الأربعاء', 'الخميس']);
  const [ppShiftHours, setPpShiftHours] = useState('01:00 م - 09:00 م');
  const [ppMonthlyTarget, setPpMonthlyTarget] = useState(75000);
  const [ppNotes, setPpNotes] = useState('');

  // فلترة وأوضاع عرض لوحة تحكم التقارير الشهرية ومؤشرات الأداء (KPIs) للبروموتر الدائم
  const [ppFilterCompany, setPpFilterCompany] = useState<string>('all');
  const [ppFilterBranch, setPpFilterBranch] = useState<string>('all');
  const [ppFilterDay, setPpFilterDay] = useState<string>('all');
  const [ppReportScope, setPpReportScope] = useState<'single_month' | 'ytd_annual'>('single_month');
  const [ppSubView, setPpSubView] = useState<'all' | 'kpi_dashboard' | 'schedule_cards'>('all');

  // استخراج رقم الشهر من الفعالية
  const getEventMonth = (ev: MarketingEvent): number => {
    if (ev.targetMonth && ev.targetMonth >= 1 && ev.targetMonth <= 12) return ev.targetMonth;
    const parts = (ev.startDate || '').split('-');
    if (parts.length >= 2) {
      const m = parseInt(parts[1], 10);
      if (!isNaN(m) && m >= 1 && m <= 12) return m;
    }
    return 10;
  };

  // التحقق من قاعدة الحجز يوم 22 من الشهر السابق لإيفينتات Indoor
  const checkDay22RuleStatus = (bookingDateStr?: string, eventStartDateStr?: string) => {
    if (!bookingDateStr || !eventStartDateStr) {
      return { compliant: true, label: 'حجز معتمد ابتداءً من يوم 22 للشهر السابق' };
    }
    const bParts = bookingDateStr.split('-').map(Number);
    const sParts = eventStartDateStr.split('-').map(Number);
    if (bParts.length < 3 || sParts.length < 3) {
      return { compliant: true, label: `تاريخ الحجز: ${bookingDateStr}` };
    }
    const [bYear, bMonth, bDay] = bParts;
    const [sYear, sMonth] = sParts;

    // الشهر السابق للفعالية
    const expectedPrevMonth = sMonth === 1 ? 12 : sMonth - 1;
    const expectedPrevYear = sMonth === 1 ? sYear - 1 : sYear;

    if (bYear === expectedPrevYear && bMonth === expectedPrevMonth && bDay >= 22) {
      return {
        compliant: true,
        label: `ملتزم بقاعدة يوم 22 (حُجز في ${bookingDateStr})`
      };
    }
    if (bYear < expectedPrevYear || (bYear === expectedPrevYear && bMonth < expectedPrevMonth)) {
      return {
        compliant: true,
        label: `حجز مبكر معتمد (${bookingDateStr})`
      };
    }
    return {
      compliant: false,
      label: `تاريخ الحجز (${bookingDateStr}) خارج نافذة يوم 22 للشهر السابق`
    };
  };

  // حساب بيانات الـ 12 شهراً لخريطة السنة كاملة ومقارنة النتائج
  const annualMapData = useMemo(() => {
    return ARABIC_MONTHS.map(mObj => {
      const m = mObj.num;
      const monthEvents = events.filter(e => getEventMonth(e) === m);
      const indoorEvents = monthEvents.filter(e => e.scope === 'internal_branch');
      const outdoorEvents = monthEvents.filter(e => e.scope === 'outdoor_campaign');

      const indoorEventsTarget = indoorEvents.reduce((s, e) => s + (e.targetSalesRevenue || 0), 0);
      const indoorEventsActual = indoorEvents.reduce((s, e) => s + (e.actualSalesRevenue || 0), 0);

      const outdoorEventsTarget = outdoorEvents.reduce((s, e) => s + (e.targetSalesRevenue || 0), 0);
      const outdoorEventsActual = outdoorEvents.reduce((s, e) => s + (e.actualSalesRevenue || 0), 0);

      // حساب نتائج البروموتر الدائم في هذا الشهر
      let permanentTarget = 0;
      let permanentActual = 0;
      let totalAttendancePct = 0;
      let totalStyleScore = 0;
      let activePromotersCount = 0;

      permanentPromoters.forEach(pp => {
        if (pp.status !== 'active') return;
        activePromotersCount++;
        const ev = pp.monthlyEvaluations[m];
        if (ev) {
          permanentTarget += ev.targetSales || pp.monthlyTargetSales;
          permanentActual += ev.actualSales || 0;
          totalAttendancePct += ev.attendanceCommitment || 0;
          totalStyleScore += ev.salesStyleScore || 0;
        } else {
          permanentTarget += pp.monthlyTargetSales;
        }
      });

      const avgAttendance = activePromotersCount > 0 ? Math.round(totalAttendancePct / activePromotersCount) : 0;
      const avgStyle = activePromotersCount > 0 ? Math.round(totalStyleScore / activePromotersCount) : 0;

      // إجمالي داخل الفروع (إيفينتات Indoor + البروموتر الدائم حسب خيار العرض)
      const totalInternalTarget = indoorEventsTarget + (includePermanentInComparison ? permanentTarget : 0);
      const totalInternalActual = indoorEventsActual + (includePermanentInComparison ? permanentActual : 0);
      const totalInternalCount = indoorEvents.length + (includePermanentInComparison ? activePromotersCount : 0);

      // الفرق في النتيجة بين داخل الفروع وخارجها
      const revenueDiff = totalInternalActual - outdoorEventsActual;
      const indoorOnlyDiff = indoorEventsActual - outdoorEventsActual;

      return {
        month: m,
        monthName: mObj.name,
        prevMonthName: mObj.prevMonthName,
        indoorEvents,
        outdoorEvents,
        indoorEventsTarget,
        indoorEventsActual,
        outdoorEventsTarget,
        outdoorEventsActual,
        permanentTarget,
        permanentActual,
        activePromotersCount,
        avgAttendance,
        avgStyle,
        totalInternalTarget,
        totalInternalActual,
        totalInternalCount,
        revenueDiff,
        indoorOnlyDiff
      };
    });
  }, [events, permanentPromoters, includePermanentInComparison]);

  // الإجماليات السنوية الكبرى للمقارنة بين داخل الفروع وخارجها
  const annualTotals = useMemo(() => {
    const indoorEventsList = events.filter(e => e.scope === 'internal_branch');
    const outdoorEventsList = events.filter(e => e.scope === 'outdoor_campaign');

    const indoorCampaignsCount = indoorEventsList.length;
    const outdoorCampaignsCount = outdoorEventsList.length;
    const permanentPromotersCount = permanentPromoters.filter(p => p.status === 'active').length;

    const indoorCampaignsTarget = indoorEventsList.reduce((s, e) => s + (e.targetSalesRevenue || 0), 0);
    const indoorCampaignsActual = indoorEventsList.reduce((s, e) => s + (e.actualSalesRevenue || 0), 0);

    const outdoorCampaignsTarget = outdoorEventsList.reduce((s, e) => s + (e.targetSalesRevenue || 0), 0);
    const outdoorCampaignsActual = outdoorEventsList.reduce((s, e) => s + (e.actualSalesRevenue || 0), 0);

    let permanentAnnualTarget = 0;
    let permanentAnnualActual = 0;
    permanentPromoters.forEach(pp => {
      for (let m = 1; m <= 12; m++) {
        const ev = pp.monthlyEvaluations[m];
        permanentAnnualTarget += ev ? ev.targetSales : pp.monthlyTargetSales;
        permanentAnnualActual += ev ? ev.actualSales : 0;
      }
    });

    const totalInStoreActual = indoorCampaignsActual + (includePermanentInComparison ? permanentAnnualActual : 0);
    const totalInStoreTarget = indoorCampaignsTarget + (includePermanentInComparison ? permanentAnnualTarget : 0);
    const totalInStoreActivations = indoorCampaignsCount + (includePermanentInComparison ? permanentPromotersCount : 0);

    const inStoreAchievementPct = totalInStoreTarget > 0
      ? Math.round((totalInStoreActual / totalInStoreTarget) * 100)
      : 0;
    const outdoorAchievementPct = outdoorCampaignsTarget > 0
      ? Math.round((outdoorCampaignsActual / outdoorCampaignsTarget) * 100)
      : 0;

    const netRevenueDifference = totalInStoreActual - outdoorCampaignsActual;
    const indoorVsOutdoorCampaignDiff = indoorCampaignsActual - outdoorCampaignsActual;
    const netCountDifference = totalInStoreActivations - outdoorCampaignsCount;
    const pctDifference = outdoorCampaignsActual > 0
      ? Math.round(((totalInStoreActual - outdoorCampaignsActual) / outdoorCampaignsActual) * 100)
      : 100;

    return {
      indoorCampaignsCount,
      outdoorCampaignsCount,
      permanentPromotersCount,
      indoorCampaignsTarget,
      indoorCampaignsActual,
      outdoorCampaignsTarget,
      outdoorCampaignsActual,
      permanentAnnualTarget,
      permanentAnnualActual,
      totalInStoreActual,
      totalInStoreTarget,
      totalInStoreActivations,
      inStoreAchievementPct,
      outdoorAchievementPct,
      netRevenueDifference,
      indoorVsOutdoorCampaignDiff,
      netCountDifference,
      pctDifference
    };
  }, [events, permanentPromoters, includePermanentInComparison]);

  // دوال مساعدة لإدارة مصاريف الإيفينت الخارجي، الإيرادات الأخرى، والأصناف الموجودة
  const addExpenseRow = (presetType: string = 'بدلات', presetStatement: string = '') => {
    setFormExpenses(prev => [
      ...prev,
      {
        id: `exp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type: presetType,
        statement:
          presetStatement ||
          (presetType === 'بدلات'
            ? 'بدلات فريق الإيفينت والبروموترز'
            : presetType === 'إيجار بوث'
            ? 'إيجار بوث ومساحة الإيفينت الخارجي'
            : ''),
        amount: 0
      }
    ]);
  };

  const updateExpenseRow = (id: string, patch: Partial<OutdoorEventExpense>) => {
    setFormExpenses(prev => prev.map(item => (item.id === id ? { ...item, ...patch } : item)));
  };

  const removeExpenseRow = (id: string) => {
    setFormExpenses(prev => prev.filter(item => item.id !== id));
  };

  const addOtherRevenueRow = () => {
    setFormOtherRevenues(prev => [
      ...prev,
      {
        id: `rev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        statement: '',
        amount: 0
      }
    ]);
  };

  const updateOtherRevenueRow = (id: string, patch: Partial<OutdoorEventOtherRevenue>) => {
    setFormOtherRevenues(prev => prev.map(item => (item.id === id ? { ...item, ...patch } : item)));
  };

  const removeOtherRevenueRow = (id: string) => {
    setFormOtherRevenues(prev => prev.filter(item => item.id !== id));
  };

  const addAvailableItemRow = (customName?: string, customNotes?: string) => {
    const nameToUse = (customName !== undefined ? customName : newItemName).trim();
    const notesToUse = (customNotes !== undefined ? customNotes : newItemNotes).trim();
    if (!nameToUse) return;
    setFormAvailableItems(prev => [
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
    setFormAvailableItems(prev => prev.map(item => (item.id === id ? { ...item, ...patch } : item)));
  };

  const removeAvailableItemRow = (id: string) => {
    setFormAvailableItems(prev => prev.filter(item => item.id !== id));
  };

  const getOutdoorEventFinancials = (ev: Partial<MarketingEvent>) => {
    const actualSales = Number(ev.actualSalesRevenue) || 0;
    const targetSales = Number(ev.targetSalesRevenue) || 0;
    const grossProfitPct = ev.grossProfitPercentage !== undefined ? Number(ev.grossProfitPercentage) : 25;
    const grossProfitAmount = Math.round(actualSales * (grossProfitPct / 100));
    const targetGrossProfitAmount = Math.round(targetSales * (grossProfitPct / 100));
    const expensesList = (ev.expenses || []).filter(x => (Number(x.amount) || 0) > 0 || (x.statement && x.statement.trim() !== ''));
    const totalExpenses = (ev.expenses || []).reduce((sum, x) => sum + (Number(x.amount) || 0), 0);
    const otherRevenuesList = (ev.otherRevenues || []).filter(x => (Number(x.amount) || 0) > 0 || (x.statement && x.statement.trim() !== ''));
    const totalOtherRevenues = (ev.otherRevenues || []).reduce((sum, x) => sum + (Number(x.amount) || 0), 0);
    const netProfit = grossProfitAmount + totalOtherRevenues - totalExpenses;

    const sellingBranchLabel =
      ev.sellingBranchType === 'main' || ev.sellingBranchId === 'MAIN' || ev.branchId === 'MAIN'
        ? 'الرئيسي'
        : ev.sellingBranchType === 'event' || ev.sellingBranchId === 'EVENT' || ev.branchId === 'EVENT'
        ? 'Event'
        : ev.sellingBranchName || ev.branchName || 'الرئيسي';

    return {
      actualSales,
      targetSales,
      grossProfitPct,
      grossProfitAmount,
      targetGrossProfitAmount,
      expensesList,
      totalExpenses,
      otherRevenuesList,
      totalOtherRevenues,
      netProfit,
      sellingBranchLabel
    };
  };

  // تغيير سنة الحجز داخل نموذج الإيفينت بضغطة واحدة مع ضبط قاعدة يوم 22 تلقائياً
  const applyEventFormYear = (targetYear: number) => {
    const sParts = (formStartDate || `${targetYear}-01-10`).split('-');
    const eParts = (formEndDate || `${targetYear}-01-16`).split('-');
    const sMonth = sParts[1] || '01';
    const sDay = sParts[2] || '10';
    const nextStart = `${targetYear}-${sMonth}-${sDay}`;

    const oldS = new Date(formStartDate);
    const oldE = new Date(formEndDate);
    const diffDays =
      !isNaN(oldS.getTime()) && !isNaN(oldE.getTime()) && oldE >= oldS
        ? Math.max(0, Math.round((oldE.getTime() - oldS.getTime()) / (1000 * 60 * 60 * 24)))
        : 6;
    const nextStartObj = new Date(nextStart);
    const nextEndObj = new Date(nextStartObj);
    nextEndObj.setDate(nextEndObj.getDate() + diffDays);
    const nextEnd = !isNaN(nextEndObj.getTime())
      ? nextEndObj.toISOString().split('T')[0]
      : `${targetYear}-${eParts[1] || sMonth}-${eParts[2] || '16'}`;

    const monthNum = parseInt(sMonth, 10) || 1;
    const prevMonth = monthNum === 1 ? 12 : monthNum - 1;
    const prevYear = monthNum === 1 ? targetYear - 1 : targetYear;
    const paddedPrevMonth = String(prevMonth).padStart(2, '0');

    setFormStartDate(nextStart);
    setFormEndDate(nextEnd);
    setFormBookingDate(`${prevYear}-${paddedPrevMonth}-22`);
  };

  // فتح نافذة إضافة فعالية جديدة (مع إمكانية تحديد الشهر والنطاق مسبقاً من الخريطة)
  const openAddEventModal = (
    presetScope: 'internal_branch' | 'outdoor_campaign' = 'internal_branch',
    presetMonth?: number
  ) => {
    setEditingEventId(null);
    setFormScope(presetScope);
    const effectiveMonth = presetMonth ?? (selectedYear >= 2027 ? 1 : 11);
    const paddedMonth = String(effectiveMonth).padStart(2, '0');
    const prevMonth = effectiveMonth === 1 ? 12 : effectiveMonth - 1;
    const prevYear = effectiveMonth === 1 ? selectedYear - 1 : selectedYear;
    const paddedPrevMonth = String(prevMonth).padStart(2, '0');

    setFormTitle('');
    setFormBranchId(branches[0]?.id || '');
    setFormBranchIds(branches[0]?.id ? [branches[0].id] : []);
    setFormBranchSearch('');
    setFormSellingBranchType('main');
    setFormSellingBranchId(branches[0]?.id || '');
    setFormCompanyId(companies[0]?.id || '');
    setFormCustomCompanyName('');
    setFormStartDate(`${selectedYear}-${paddedMonth}-10`);
    setFormEndDate(`${selectedYear}-${paddedMonth}-16`);
    setFormBookingDate(`${prevYear}-${paddedPrevMonth}-22`);
    setFormPromoterCount(presetScope === 'internal_branch' ? 2 : 4);
    setFormTargetSales(presetScope === 'internal_branch' ? 110000 : 95000);
    setFormActualSales(0);
    setFormStatus(selectedYear < 2027 && effectiveMonth <= 10 ? 'completed' : 'scheduled');
    setFormOfferTitle(
      presetScope === 'internal_branch'
        ? 'خصم 25% + هدية فورية عند الشراء'
        : ''
    );
    setFormDiscountPct(25);
    setFormGrossProfitPct(28);
    setFormExpenses([
      { id: `exp-${Date.now()}-1`, type: 'بدلات', statement: 'بدلات انتقال وإعاشة فريق الإيفينت', amount: 0 },
      { id: `exp-${Date.now()}-2`, type: 'إيجار بوث', statement: 'إيجار بوث ومساحة العرض الخارجية', amount: 0 }
    ]);
    setFormOtherRevenues([
      { id: `rev-${Date.now()}-1`, statement: '', amount: 0 }
    ]);
    setFormAvailableItems([]);
    setFormAvailableItemsSummary('');
    setNewItemName('');
    setNewItemNotes('');
    setFormCampaignType(
      presetScope === 'internal_branch'
        ? 'عروض وحملات ترويجية داخل الصيدلية (Indoor)'
        : 'قافلة طبية وجناح خارجي (Outdoor)'
    );
    setFormNotes('');
    setIsEventModalOpen(true);
  };

  // فتح نافذة تعديل فعالية قائمة
  const openEditEventModal = (ev: MarketingEvent) => {
    setEditingEventId(ev.id);
    setFormTitle(ev.title);
    setFormScope(ev.scope);
    const initialSingleBranchId =
      ev.branchId && ev.branchId !== 'MAIN' && ev.branchId !== 'EVENT'
        ? ev.branchId
        : branches[0]?.id || '';
    setFormBranchId(initialSingleBranchId);
    if (ev.branchIds && ev.branchIds.length > 0) {
      setFormBranchIds(ev.branchIds);
    } else if (ev.branchNames && ev.branchNames.length > 0) {
      const matchedIds = branches
        .filter(b => ev.branchNames?.includes(b.name))
        .map(b => b.id);
      setFormBranchIds(matchedIds.length > 0 ? matchedIds : initialSingleBranchId ? [initialSingleBranchId] : []);
    } else {
      setFormBranchIds(initialSingleBranchId ? [initialSingleBranchId] : []);
    }
    setFormBranchSearch('');

    // استرجاع إعداد فرع البيع للإيفينت الخارجي
    if (ev.sellingBranchType) {
      setFormSellingBranchType(ev.sellingBranchType);
      setFormSellingBranchId(
        ev.sellingBranchType === 'branch'
          ? (ev.sellingBranchId || ev.branchId || branches[0]?.id || '')
          : (branches[0]?.id || '')
      );
    } else if (ev.branchId === 'MAIN' || ev.branchName === 'الرئيسي') {
      setFormSellingBranchType('main');
      setFormSellingBranchId(branches[0]?.id || '');
    } else if (ev.branchId === 'EVENT' || ev.branchName === 'Event') {
      setFormSellingBranchType('event');
      setFormSellingBranchId(branches[0]?.id || '');
    } else {
      setFormSellingBranchType('branch');
      setFormSellingBranchId(ev.branchId || branches[0]?.id || '');
    }

    setFormCompanyId(ev.companyId);
    setFormCustomCompanyName(ev.companyName || '');
    setFormStartDate(ev.startDate);
    setFormEndDate(ev.endDate);
    setFormPromoterCount(ev.promoterCount);
    setFormTargetSales(ev.targetSalesRevenue);
    setFormActualSales(ev.actualSalesRevenue);
    setFormStatus(ev.status);
    setFormBookingDate(ev.bookingSubmittedDate || '2026-09-22');
    setFormOfferTitle(ev.promotionalOfferTitle || '');
    setFormDiscountPct(ev.discountPercentage ?? 25);
    setFormGrossProfitPct(ev.grossProfitPercentage ?? 28);
    setFormExpenses(
      ev.expenses && ev.expenses.length > 0
        ? ev.expenses
        : [
            { id: `exp-${Date.now()}-1`, type: 'بدلات', statement: 'بدلات انتقال وإعاشة فريق الإيفينت', amount: 0 },
            { id: `exp-${Date.now()}-2`, type: 'إيجار بوث', statement: 'إيجار بوث ومساحة العرض الخارجية', amount: 0 }
          ]
    );
    setFormOtherRevenues(
      ev.otherRevenues && ev.otherRevenues.length > 0
        ? ev.otherRevenues
        : [{ id: `rev-${Date.now()}-1`, statement: '', amount: 0 }]
    );
    setFormAvailableItems(ev.availableItems || []);
    setFormAvailableItemsSummary(ev.availableItemsSummary || '');
    setNewItemName('');
    setNewItemNotes('');
    setFormCampaignType(ev.campaignType || 'عروض وحملات ترويجية');
    setFormNotes(ev.notes || '');
    setIsEventModalOpen(true);
  };

  // حفظ الإيفينت (إضافة أو تعديل)
  const handleSaveEvent = (e: React.FormEvent) => {
    e.preventDefault();
    const isOutdoor = formScope === 'outdoor_campaign';
    const selectedIndoorBranches = branches.filter(b => formBranchIds.includes(b.id));
    const fallbackIndoorBranch = branches.find(b => b.id === formBranchId) || branches[0];
    const effectiveIndoorBranches =
      selectedIndoorBranches.length > 0
        ? selectedIndoorBranches
        : fallbackIndoorBranch
        ? [fallbackIndoorBranch]
        : [];
    const outdoorSelectedBranch = branches.find(b => b.id === formSellingBranchId) || branches[0];

    let resolvedBranchId = effectiveIndoorBranches[0]?.id || 'MAIN';
    let resolvedBranchName = effectiveIndoorBranches.map(b => b.name).join(' ، ') || 'الرئيسي';
    let sellingBranchId = resolvedBranchId;
    let sellingBranchName = resolvedBranchName;
    const resolvedBranchIds = isOutdoor ? undefined : effectiveIndoorBranches.map(b => b.id);
    const resolvedBranchNames = isOutdoor ? undefined : effectiveIndoorBranches.map(b => b.name);

    if (isOutdoor) {
      if (formSellingBranchType === 'main') {
        resolvedBranchId = 'MAIN';
        resolvedBranchName = 'الرئيسي';
        sellingBranchId = 'MAIN';
        sellingBranchName = 'الرئيسي';
      } else if (formSellingBranchType === 'event') {
        resolvedBranchId = 'EVENT';
        resolvedBranchName = 'Event';
        sellingBranchId = 'EVENT';
        sellingBranchName = 'Event';
      } else {
        resolvedBranchId = outdoorSelectedBranch?.id || 'MAIN';
        resolvedBranchName = outdoorSelectedBranch ? `${outdoorSelectedBranch.code} - ${outdoorSelectedBranch.name}` : 'فرع من الفروع';
        sellingBranchId = resolvedBranchId;
        sellingBranchName = outdoorSelectedBranch?.name || resolvedBranchName;
      }
    }

    let company = companies.find(c => c.id === formCompanyId);
    if (!company) {
      const nameToUse = formCustomCompanyName.trim() || (isOutdoor ? 'إيفينت خارجي - طاي جروب' : 'شركة رعاية شريكة');
      company = addCompany({
        name: nameToUse,
        brandCategory: 'مستحضرات تجميل وعناية',
        contactPerson: 'مسؤول الفعاليات',
        phone: '01000000000',
        email: 'partner@taygroup.com',
        logoColor: 'orange'
      });
    }
    if (!company) return;

    // تنظيف وحفظ قوائم المصاريف، الإيرادات الأخرى، والأصناف الموجودة للإيفينتات الخارجية
    const cleanedExpenses: OutdoorEventExpense[] = isOutdoor
      ? formExpenses
          .filter(x => (Number(x.amount) || 0) > 0 || (x.statement && x.statement.trim() !== ''))
          .map(x => ({
            ...x,
            type: x.type || 'أخرى',
            statement: x.statement.trim() || x.type || 'مصروف إيفينت',
            amount: Number(x.amount) || 0
          }))
      : [];

    const cleanedOtherRevenues: OutdoorEventOtherRevenue[] = isOutdoor
      ? formOtherRevenues
          .filter(x => (Number(x.amount) || 0) > 0 || (x.statement && x.statement.trim() !== ''))
          .map(x => ({
            ...x,
            statement: x.statement.trim() || 'إيراد إضافي',
            amount: Number(x.amount) || 0
          }))
      : [];

    const finalAvailableItems: OutdoorEventItem[] = isOutdoor
      ? [
          ...formAvailableItems.filter(i => i.name.trim() !== ''),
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

    const safeStartDate = formStartDate || new Date().toISOString().split('T')[0];
    const safeEndDate = formEndDate && formEndDate >= safeStartDate ? formEndDate : safeStartDate;
    const derivedMonth = Number(safeStartDate.split('-')[1]) || 10;
    const ruleCheck = checkDay22RuleStatus(formBookingDate, safeStartDate);
    const targetPromoterCount = Math.max(1, Number(formPromoterCount) || 1);

    if (editingEventId) {
      const existingEv = rawEvents.find(ev => ev.id === editingEventId);
      const existingPromoters = existingEv?.promoters || [];
      let syncedPromoters: EventPromoter[] = existingPromoters;
      if (targetPromoterCount > existingPromoters.length) {
        const extras: EventPromoter[] = Array.from({
          length: targetPromoterCount - existingPromoters.length
        }).map((_, idx) => ({
          id: `p-${Date.now()}-${existingPromoters.length + idx}`,
          name: `مروج مبيعات معتمد ${existingPromoters.length + idx + 1}`,
          phone: `010${Math.floor(10000000 + Math.random() * 89999999)}`,
          status: 'scheduled',
          salesAchieved: 0
        }));
        syncedPromoters = [...existingPromoters, ...extras];
      } else if (targetPromoterCount < existingPromoters.length) {
        syncedPromoters = existingPromoters.slice(0, targetPromoterCount);
      }

      updateEvent(editingEventId, {
        title: formTitle,
        scope: formScope,
        eventType: formScope === 'internal_branch' ? 'indoor_campaign' : 'outdoor_convoy',
        branchId: resolvedBranchId,
        branchName: sellingBranchName,
        branchIds: resolvedBranchIds,
        branchNames: resolvedBranchNames,
        companyId: company.id,
        companyName: company.name,
        startDate: safeStartDate,
        endDate: safeEndDate,
        promoterCount: targetPromoterCount,
        promoters: syncedPromoters,
        targetSalesRevenue: Number(formTargetSales),
        actualSalesRevenue: Number(formActualSales),
        status: formStatus,
        targetMonth: derivedMonth,
        bookingSubmittedDate: formScope === 'internal_branch' ? formBookingDate : undefined,
        isBookedFromDay22Rule: formScope === 'internal_branch' ? ruleCheck.compliant : undefined,
        promotionalOfferTitle: formScope === 'internal_branch' ? formOfferTitle : undefined,
        discountPercentage: formScope === 'internal_branch' ? Number(formDiscountPct) : undefined,
        sellingBranchType: isOutdoor ? formSellingBranchType : undefined,
        sellingBranchId: isOutdoor ? sellingBranchId : undefined,
        sellingBranchName: isOutdoor ? sellingBranchName : undefined,
        expenses: isOutdoor ? cleanedExpenses : undefined,
        otherRevenues: isOutdoor ? cleanedOtherRevenues : undefined,
        availableItems: isOutdoor ? finalAvailableItems : undefined,
        availableItemsSummary: isOutdoor ? formAvailableItemsSummary.trim() : undefined,
        grossProfitPercentage: isOutdoor ? Number(formGrossProfitPct) : undefined,
        campaignType: formCampaignType,
        notes: formNotes
      });
    } else {
      const perPromoterSales =
        Number(formPromoterCount) > 0
          ? Math.round(Number(formActualSales) / Number(formPromoterCount))
          : 0;
      const generatedPromoters: EventPromoter[] = Array.from({ length: Number(formPromoterCount) }).map((_, idx) => ({
        id: `p-${Date.now()}-${idx}`,
        name: `مروج مبيعات معتمد ${idx + 1}`,
        phone: `010${Math.floor(10000000 + Math.random() * 89999999)}`,
        status: Number(formActualSales) > 0 ? 'present' : 'scheduled',
        checkInTime: Number(formActualSales) > 0 ? '10:00 ص' : undefined,
        salesAchieved: perPromoterSales
      }));

      addEvent({
        title: formTitle,
        scope: formScope,
        eventType: formScope === 'internal_branch' ? 'indoor_campaign' : 'outdoor_convoy',
        branchId: resolvedBranchId,
        branchName: sellingBranchName,
        branchIds: resolvedBranchIds,
        branchNames: resolvedBranchNames,
        companyId: company.id,
        companyName: company.name,
        startDate: formStartDate,
        endDate: formEndDate,
        promoterCount: Number(formPromoterCount),
        targetSalesRevenue: Number(formTargetSales),
        actualSalesRevenue: Number(formActualSales),
        status: formStatus,
        targetMonth: derivedMonth,
        bookingSubmittedDate: formScope === 'internal_branch' ? formBookingDate : undefined,
        isBookedFromDay22Rule: formScope === 'internal_branch' ? ruleCheck.compliant : undefined,
        promotionalOfferTitle: formScope === 'internal_branch' ? formOfferTitle : undefined,
        discountPercentage: formScope === 'internal_branch' ? Number(formDiscountPct) : undefined,
        sellingBranchType: isOutdoor ? formSellingBranchType : undefined,
        sellingBranchId: isOutdoor ? sellingBranchId : undefined,
        sellingBranchName: isOutdoor ? sellingBranchName : undefined,
        expenses: isOutdoor ? cleanedExpenses : undefined,
        otherRevenues: isOutdoor ? cleanedOtherRevenues : undefined,
        availableItems: isOutdoor ? finalAvailableItems : undefined,
        availableItemsSummary: isOutdoor ? formAvailableItemsSummary.trim() : undefined,
        grossProfitPercentage: isOutdoor ? Number(formGrossProfitPct) : undefined,
        campaignType: formCampaignType,
        notes: formNotes,
        promoters: generatedPromoters
      });
    }

    const savedYear = Number((formStartDate || '').split('-')[0]);
    if (!isNaN(savedYear) && savedYear >= 2020 && savedYear <= 2040 && yearFilterMode === 'selected' && savedYear !== selectedYear) {
      setSelectedYear(savedYear);
      showYearNotice(`تم حفظ الإيفينت لسنة ${savedYear} والتبديل لعرض حجوزات ${savedYear} تلقائياً ✓`);
    }

    setIsEventModalOpen(false);
    setEditingEventId(null);
  };

  // إنشاء تقييمات 12 شهراً افتراضية لسنة معينة
  const buildDefaultMonthlyEvaluations = (
    targetYear: number,
    assignedDaysCount: number,
    monthlyTarget: number
  ): Record<number, PromoterMonthlyEvaluation> => {
    const scheduledDaysPerMonth = assignedDaysCount * 4;
    const isFutureYear = targetYear >= 2027;
    const evaluations: Record<number, PromoterMonthlyEvaluation> = {};
    for (let m = 1; m <= 12; m++) {
      const markEvaluated = !isFutureYear && m <= 10;
      evaluations[m] = {
        month: m,
        scheduledDays: scheduledDaysPerMonth,
        attendedDays: markEvaluated ? scheduledDaysPerMonth : 0,
        attendanceCommitment: markEvaluated ? 95 : 0,
        salesStyleScore: markEvaluated ? 90 : 0,
        salesStyleRating: 'ممتاز',
        salesStyleNotes: isFutureYear
          ? `خطة مجدولة لسنة ${targetYear} — بانتظار بدء التنفيذ`
          : 'متابعة شهرية منتظمة وفق الجدول السنوي',
        targetSales: Number(monthlyTarget),
        actualSales: markEvaluated ? Number(monthlyTarget) : 0,
        evaluationStatus: markEvaluated ? 'evaluated' : 'pending'
      };
    }
    return evaluations;
  };

  // ترحيل / نسخ بروموتر دائم إلى سنة أخرى (مثل 2027)
  const duplicatePromoterToYear = (pp: PermanentPromoterSchedule, targetYear: number) => {
    const alreadyExists = roleScopedPermanentPromoters.some(
      existing =>
        (existing.year || 2026) === targetYear &&
        existing.branchId === pp.branchId &&
        existing.companyId === pp.companyId &&
        existing.promoterName.trim() === pp.promoterName.trim()
    );
    if (alreadyExists) {
      setSelectedYear(targetYear);
      setYearFilterMode('selected');
      showYearNotice(`البروموتر "${pp.promoterName}" مسجل بالفعل في جدول سنة ${targetYear}`);
      return;
    }

    addPermanentPromoter({
      year: targetYear,
      companyId: pp.companyId,
      companyName: pp.companyName,
      branchId: pp.branchId,
      branchName: pp.branchName,
      promoterName: pp.promoterName,
      promoterPhone: pp.promoterPhone,
      productLine: pp.productLine,
      assignedDays: [...pp.assignedDays],
      shiftHours: pp.shiftHours,
      monthlyTargetSales: pp.monthlyTargetSales,
      status: 'active',
      lastAnnualUpdate: new Date().toISOString().split('T')[0],
      notes: pp.notes || `مُرحّل من جدول سنة ${pp.year}`,
      monthlyEvaluations: buildDefaultMonthlyEvaluations(
        targetYear,
        pp.assignedDays.length,
        pp.monthlyTargetSales
      )
    });

    setSelectedYear(targetYear);
    setYearFilterMode('selected');
    showYearNotice(`تم نسخ جدول البروموتر "${pp.promoterName}" لسنة ${targetYear} بنجاح ✓`);
  };

  // نسخ جميع البروموترز الدائمين من سنة إلى سنة (مثلاً 2026 -> 2027)
  const copyAllPromotersToYear = (sourceYear: number, targetYear: number) => {
    const sourceList = roleScopedPermanentPromoters.filter(p => (p.year || 2026) === sourceYear);
    if (sourceList.length === 0) {
      showYearNotice(`لا يوجد بروموترز دائمون في سنة ${sourceYear} لترحيلهم`);
      return;
    }
    let copiedCount = 0;
    sourceList.forEach(pp => {
      const exists = roleScopedPermanentPromoters.some(
        existing =>
          (existing.year || 2026) === targetYear &&
          existing.branchId === pp.branchId &&
          existing.companyId === pp.companyId &&
          existing.promoterName.trim() === pp.promoterName.trim()
      );
      if (exists) return;
      addPermanentPromoter({
        year: targetYear,
        companyId: pp.companyId,
        companyName: pp.companyName,
        branchId: pp.branchId,
        branchName: pp.branchName,
        promoterName: pp.promoterName,
        promoterPhone: pp.promoterPhone,
        productLine: pp.productLine,
        assignedDays: [...pp.assignedDays],
        shiftHours: pp.shiftHours,
        monthlyTargetSales: pp.monthlyTargetSales,
        status: 'active',
        lastAnnualUpdate: new Date().toISOString().split('T')[0],
        notes: pp.notes || `مُرحّل من جدول سنة ${sourceYear}`,
        monthlyEvaluations: buildDefaultMonthlyEvaluations(
          targetYear,
          pp.assignedDays.length,
          pp.monthlyTargetSales
        )
      });
      copiedCount++;
    });

    setSelectedYear(targetYear);
    setYearFilterMode('selected');
    showYearNotice(
      copiedCount > 0
        ? `تم ترحيل ونسخ (${copiedCount}) بروموتر دائم من سنة ${sourceYear} إلى سنة ${targetYear} بنجاح ✓`
        : `جميع البروموترز من سنة ${sourceYear} موجودون بالفعل في جدول سنة ${targetYear}`
    );
  };

  // فتح نافذة إضافة / تعديل بروموتر دائم في الجدول السنوي
  const openAddPermanentModal = (presetYear?: number) => {
    setEditingPermanentId(null);
    setPpYear(presetYear || selectedYear);
    setPpCompanyId(companies[0]?.id || '');
    setPpCustomCompanyName('');
    setPpBranchId(branches[0]?.id || '');
    setPpPromoterName('');
    setPpPromoterPhone('');
    setPpProductLine('');
    setPpAssignedDays(['السبت', 'الأحد', 'الثلاثاء', 'الخميس']);
    setPpShiftHours('01:00 م - 09:00 م');
    setPpMonthlyTarget(75000);
    setPpNotes('');
    setIsPermanentModalOpen(true);
  };

  const openEditPermanentModal = (pp: PermanentPromoterSchedule) => {
    setEditingPermanentId(pp.id);
    setPpYear(pp.year || selectedYear);
    setPpCompanyId(pp.companyId);
    setPpCustomCompanyName(pp.companyName || '');
    setPpBranchId(pp.branchId);
    setPpPromoterName(pp.promoterName);
    setPpPromoterPhone(pp.promoterPhone);
    setPpProductLine(pp.productLine);
    setPpAssignedDays(pp.assignedDays);
    setPpShiftHours(pp.shiftHours);
    setPpMonthlyTarget(pp.monthlyTargetSales);
    setPpNotes(pp.notes || '');
    setIsPermanentModalOpen(true);
  };

  const toggleWeekDay = (day: WeekDay) => {
    setPpAssignedDays(prev =>
      prev.includes(day) ? prev.filter(d => d !== day) : [...prev, day]
    );
  };

  const handleSavePermanentPromoter = (e: React.FormEvent) => {
    e.preventDefault();
    const branch = branches.find(b => b.id === ppBranchId) || branches[0];
    let company = companies.find(c => c.id === ppCompanyId);
    if (!company) {
      const nameToUse = ppCustomCompanyName.trim() || 'شركة الشريك المعتمدة';
      company = addCompany({
        name: nameToUse,
        brandCategory: 'مستحضرات تجميل وعناية',
        contactPerson: 'مسؤول المبيعات',
        phone: '01000000000',
        email: 'partner@taygroup.com',
        logoColor: 'blue'
      });
    }
    if (!branch || !company || ppAssignedDays.length === 0) return;

    const targetYear = Number(ppYear) || selectedYear;

    if (editingPermanentId) {
      updatePermanentPromoter(editingPermanentId, {
        year: targetYear,
        companyId: company.id,
        companyName: company.name,
        branchId: branch.id,
        branchName: branch.name,
        promoterName: ppPromoterName,
        promoterPhone: ppPromoterPhone,
        productLine: ppProductLine,
        assignedDays: ppAssignedDays,
        shiftHours: ppShiftHours,
        monthlyTargetSales: Number(ppMonthlyTarget),
        notes: ppNotes
      });
    } else {
      const evaluations = buildDefaultMonthlyEvaluations(
        targetYear,
        ppAssignedDays.length,
        Number(ppMonthlyTarget)
      );

      addPermanentPromoter({
        year: targetYear,
        companyId: company.id,
        companyName: company.name,
        branchId: branch.id,
        branchName: branch.name,
        promoterName: ppPromoterName,
        promoterPhone: ppPromoterPhone,
        productLine: ppProductLine,
        assignedDays: ppAssignedDays,
        shiftHours: ppShiftHours,
        monthlyTargetSales: Number(ppMonthlyTarget),
        status: 'active',
        lastAnnualUpdate: new Date().toISOString().split('T')[0],
        notes: ppNotes,
        monthlyEvaluations: evaluations
      });
    }

    if (yearFilterMode === 'selected' && targetYear !== selectedYear) {
      setSelectedYear(targetYear);
      showYearNotice(`تم حفظ البروموتر الدائم في جدول سنة ${targetYear} والتبديل لعرضها ✓`);
    }

    setIsPermanentModalOpen(false);
    setEditingPermanentId(null);
  };

  // بيانات الشهر المختار للتعديل من الخريطة السنوية
  const selectedMapMonthData = editingMapMonth !== null
    ? annualMapData.find(d => d.month === editingMapMonth) || null
    : null;

  // فلترة قائمة البروموتر الدائم
  const filteredPermanentPromoters = useMemo(() => {
    return permanentPromoters.filter(pp => {
      const matchComp = ppFilterCompany === 'all' || pp.companyId === ppFilterCompany;
      const matchBranch = ppFilterBranch === 'all' || pp.branchId === ppFilterBranch;
      const matchDay = ppFilterDay === 'all' || pp.assignedDays.includes(ppFilterDay as WeekDay);
      return matchComp && matchBranch && matchDay;
    });
  }, [permanentPromoters, ppFilterCompany, ppFilterBranch, ppFilterDay]);

  // حساب مؤشرات قياس الأداء الشهرية والتراكمية (KPIs) للبروموترز الدائمين
  const promoterKpiReport = useMemo(() => {
    const prevMonthNum = selectedEvaluationMonth > 1 ? selectedEvaluationMonth - 1 : 1;

    const rows = filteredPermanentPromoters.map(pp => {
      const defaultScheduled = pp.assignedDays.length * 4;

      if (ppReportScope === 'ytd_annual') {
        // تجميع الأداء السنوي التراكمي للبروموتر عبر الـ 12 شهراً
        let totalScheduled = 0;
        let totalAttended = 0;
        let sumAttendancePct = 0;
        let sumStyleScore = 0;
        let totalTarget = 0;
        let totalActual = 0;
        let evaluatedMonths = 0;

        for (let m = 1; m <= 12; m++) {
          const ev = pp.monthlyEvaluations[m];
          if (ev) {
            totalScheduled += ev.scheduledDays || defaultScheduled;
            totalAttended += ev.attendedDays || 0;
            sumAttendancePct += ev.attendanceCommitment || 0;
            sumStyleScore += ev.salesStyleScore || 0;
            totalTarget += ev.targetSales || pp.monthlyTargetSales;
            totalActual += ev.actualSales || 0;
            evaluatedMonths++;
          } else {
            totalScheduled += defaultScheduled;
            totalTarget += pp.monthlyTargetSales;
          }
        }

        const avgAttendanceCommitment = evaluatedMonths > 0
          ? Math.round(sumAttendancePct / evaluatedMonths)
          : 0;
        const avgSalesStyleScore = evaluatedMonths > 0
          ? Math.round(sumStyleScore / evaluatedMonths)
          : 0;
        const derivedRating: PromoterMonthlyEvaluation['salesStyleRating'] =
          avgSalesStyleScore >= 90
            ? 'ممتاز'
            : avgSalesStyleScore >= 82
            ? 'جيد جداً'
            : avgSalesStyleScore >= 72
            ? 'جيد'
            : 'يحتاج تطوير';

        const salesAchievementPct = totalTarget > 0
          ? Math.round((totalActual / totalTarget) * 100)
          : 0;
        const salesVariance = totalActual - totalTarget;
        const compositeKpiScore = Math.round(
          avgAttendanceCommitment * 0.3 +
            avgSalesStyleScore * 0.3 +
            Math.min(130, salesAchievementPct) * 0.4
        );

        const latestEval = pp.monthlyEvaluations[selectedEvaluationMonth];

        return {
          promoter: pp,
          evalData: {
            month: selectedEvaluationMonth,
            scheduledDays: totalScheduled,
            attendedDays: totalAttended,
            attendanceCommitment: avgAttendanceCommitment,
            salesStyleScore: avgSalesStyleScore,
            salesStyleRating: derivedRating,
            salesStyleNotes: latestEval?.salesStyleNotes || 'تقييم سنوي تراكمي منتظم عبر شهور السنة',
            targetSales: totalTarget,
            actualSales: totalActual,
            evaluationStatus: 'evaluated' as const
          },
          prevAttendanceCommitment: avgAttendanceCommitment,
          prevSalesStyleScore: avgSalesStyleScore,
          prevActualSales: totalActual,
          salesAchievementPct,
          salesVariance,
          compositeKpiScore,
          dailyProductivity: totalAttended > 0 ? Math.round(totalActual / totalAttended) : 0
        };
      }

      // تقرير الشهر المحدد (مع المقارنة بالشهر السابق)
      const currentEval: PromoterMonthlyEvaluation = pp.monthlyEvaluations[selectedEvaluationMonth] || {
        month: selectedEvaluationMonth,
        scheduledDays: defaultScheduled,
        attendedDays: defaultScheduled,
        attendanceCommitment: 95,
        salesStyleScore: 90,
        salesStyleRating: 'ممتاز',
        salesStyleNotes: 'متابعة شهرية منتظمة',
        targetSales: pp.monthlyTargetSales,
        actualSales: 0,
        evaluationStatus: 'pending'
      };

      const prevEval: PromoterMonthlyEvaluation = pp.monthlyEvaluations[prevMonthNum] || currentEval;
      const salesAchievementPct = currentEval.targetSales > 0
        ? Math.round((currentEval.actualSales / currentEval.targetSales) * 100)
        : 0;
      const salesVariance = currentEval.actualSales - currentEval.targetSales;

      // مؤشر الأداء المركب (30% التزام بالحضور + 30% جودة أسلوب البيع + 40% تحقيق المبيعات)
      const compositeKpiScore = Math.round(
        currentEval.attendanceCommitment * 0.3 +
          currentEval.salesStyleScore * 0.3 +
          Math.min(130, salesAchievementPct) * 0.4
      );

      return {
        promoter: pp,
        evalData: currentEval,
        prevAttendanceCommitment: prevEval.attendanceCommitment,
        prevSalesStyleScore: prevEval.salesStyleScore,
        prevActualSales: prevEval.actualSales,
        salesAchievementPct,
        salesVariance,
        compositeKpiScore,
        dailyProductivity: currentEval.attendedDays > 0
          ? Math.round(currentEval.actualSales / currentEval.attendedDays)
          : 0
      };
    });

    const count = rows.length;
    const totalScheduledDays = rows.reduce((s, r) => s + r.evalData.scheduledDays, 0);
    const totalAttendedDays = rows.reduce((s, r) => s + r.evalData.attendedDays, 0);
    const avgAttendanceRate = count > 0
      ? Number((rows.reduce((s, r) => s + r.evalData.attendanceCommitment, 0) / count).toFixed(1))
      : 0;
    const prevAvgAttendanceRate = count > 0
      ? Number((rows.reduce((s, r) => s + r.prevAttendanceCommitment, 0) / count).toFixed(1))
      : 0;
    const attendanceDelta = Number((avgAttendanceRate - prevAvgAttendanceRate).toFixed(1));
    const highAttendanceCount = rows.filter(r => r.evalData.attendanceCommitment >= 95).length;

    const avgSalesStyleScore = count > 0
      ? Number((rows.reduce((s, r) => s + r.evalData.salesStyleScore, 0) / count).toFixed(1))
      : 0;
    const prevAvgSalesStyleScore = count > 0
      ? Number((rows.reduce((s, r) => s + r.prevSalesStyleScore, 0) / count).toFixed(1))
      : 0;
    const styleScoreDelta = Number((avgSalesStyleScore - prevAvgSalesStyleScore).toFixed(1));

    const ratingCounts = {
      excellent: rows.filter(r => r.evalData.salesStyleRating === 'ممتاز').length,
      veryGood: rows.filter(r => r.evalData.salesStyleRating === 'جيد جداً').length,
      good: rows.filter(r => r.evalData.salesStyleRating === 'جيد').length,
      needsImprovement: rows.filter(r => r.evalData.salesStyleRating === 'يحتاج تطوير').length
    };

    const totalTargetSales = rows.reduce((s, r) => s + r.evalData.targetSales, 0);
    const totalActualSales = rows.reduce((s, r) => s + r.evalData.actualSales, 0);
    const prevTotalActualSales = rows.reduce((s, r) => s + r.prevActualSales, 0);
    const totalSalesVariance = totalActualSales - totalTargetSales;
    const overallAchievementPct = totalTargetSales > 0
      ? Number(((totalActualSales / totalTargetSales) * 100).toFixed(1))
      : 0;
    const monthOverMonthSalesGrowthPct = prevTotalActualSales > 0
      ? Number((((totalActualSales - prevTotalActualSales) / prevTotalActualSales) * 100).toFixed(1))
      : 0;

    const exceededTargetCount = rows.filter(r => r.salesAchievementPct >= 100).length;
    const avgCompositeKpi = count > 0
      ? Math.round(rows.reduce((s, r) => s + r.compositeKpiScore, 0) / count)
      : 0;
    const avgDailySalesPerPromoter = totalAttendedDays > 0
      ? Math.round(totalActualSales / totalAttendedDays)
      : 0;

    const topPerformerBySales = [...rows].sort((a, b) => b.evalData.actualSales - a.evalData.actualSales)[0] || null;
    const topPerformerByStyle = [...rows].sort((a, b) => b.evalData.salesStyleScore - a.evalData.salesStyleScore)[0] || null;

    return {
      rows,
      count,
      totalScheduledDays,
      totalAttendedDays,
      avgAttendanceRate,
      attendanceDelta,
      highAttendanceCount,
      avgSalesStyleScore,
      styleScoreDelta,
      ratingCounts,
      totalTargetSales,
      totalActualSales,
      totalSalesVariance,
      overallAchievementPct,
      monthOverMonthSalesGrowthPct,
      exceededTargetCount,
      avgCompositeKpi,
      avgDailySalesPerPromoter,
      topPerformerBySales,
      topPerformerByStyle
    };
  }, [filteredPermanentPromoters, selectedEvaluationMonth, ppReportScope]);

  // سلسلة البيانات الشهرية (12 شهراً) لمنحنى تطور أداء البروموترز الدائمين
  const promoterAnnualKpiSeries = useMemo(() => {
    return ARABIC_MONTHS.map(mObj => {
      const m = mObj.num;
      let monthTarget = 0;
      let monthActual = 0;
      let sumAtt = 0;
      let sumStyle = 0;
      let scheduledDays = 0;
      let attendedDays = 0;
      const count = filteredPermanentPromoters.length;

      filteredPermanentPromoters.forEach(pp => {
        const ev = pp.monthlyEvaluations[m];
        const defDays = pp.assignedDays.length * 4;
        if (ev) {
          monthTarget += ev.targetSales || pp.monthlyTargetSales;
          monthActual += ev.actualSales || 0;
          sumAtt += ev.attendanceCommitment || 0;
          sumStyle += ev.salesStyleScore || 0;
          scheduledDays += ev.scheduledDays || defDays;
          attendedDays += ev.attendedDays || 0;
        } else {
          monthTarget += pp.monthlyTargetSales;
          scheduledDays += defDays;
        }
      });

      const avgAttendance = count > 0 ? Math.round(sumAtt / count) : 0;
      const avgStyle = count > 0 ? Math.round(sumStyle / count) : 0;
      const achievementPct = monthTarget > 0 ? Math.round((monthActual / monthTarget) * 100) : 0;

      return {
        month: m,
        monthName: mObj.name,
        monthTarget,
        monthActual,
        variance: monthActual - monthTarget,
        achievementPct,
        avgAttendance,
        avgStyle,
        scheduledDays,
        attendedDays
      };
    });
  }, [filteredPermanentPromoters]);

  const indoorEventsList = events.filter(e => e.scope === 'internal_branch');
  const filteredIndoorEventsList = useMemo(() => {
    const q = indoorRequestSearch.trim().toLowerCase();
    if (!q) return indoorEventsList;
    const searchSource = roleScopedEvents.filter(e => e.scope === 'internal_branch');
    return searchSource.filter(ev => {
      return (
        (ev.requestNumber || '').toLowerCase().includes(q) ||
        ev.title.toLowerCase().includes(q) ||
        ev.companyName.toLowerCase().includes(q) ||
        ev.branchName.toLowerCase().includes(q) ||
        (ev.requesterPhone || '').toLowerCase().includes(q)
      );
    });
  }, [indoorEventsList, roleScopedEvents, indoorRequestSearch]);
  const outdoorEventsList = events.filter(e => e.scope === 'outdoor_campaign');

  const branchAttendanceLogs = useMemo(() => {
    if (isBranchUser && currentUser?.branchId) {
      return promoterAttendanceLogs.filter(l => l.branchId === currentUser.branchId);
    }
    return promoterAttendanceLogs;
  }, [promoterAttendanceLogs, isBranchUser, currentUser]);

  if (previewExternalScope !== 'none') {
    return (
      <ExternalEventBookingView
        initialScope={previewExternalScope}
        onBackToAdmin={() => setPreviewExternalScope('none')}
      />
    );
  }

  // واجهة مخصصة لحساب الفرع (branch_user): متابعة مواعيد الإيفينتات داخل فرعه والبروموتر فقط بدون أي صلاحيات تعديل أو قوافل خارجية
  if (isBranchUser) {
    return (
      <div className="space-y-6">
        {/* رأس الصفحة لحساب الفرع */}
        <div className="bg-gradient-to-l from-emerald-950 via-slate-900 to-slate-950 text-white rounded-2xl p-5 border border-emerald-800/50 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 text-[11px] font-bold px-2.5 py-0.5 rounded-full">
                بوابة الفرع ({currentUser?.branchCode}) · متابعة المواعيد فقط
              </span>
              <span className="text-xs text-slate-300 font-mono">
                {indoorEventsList.length} إيفينت داخلي · {permanentPromoters.length} بروموتر دائم بالفرع
              </span>
            </div>
            <h1 className="text-lg sm:text-xl font-extrabold text-white">
              متابعة مواعيد الإيفينتات داخل الفرع والبروموتر ({currentUser?.branchName})
            </h1>
            <p className="text-xs text-emerald-100/85">
              استعراض مواعيد الإيفينتات الداخلية المقامة داخل الفرع، وجدول تواجد ومواعيد عمل البروموترز المكلفين بالفرع وسجل حضورهم اليومي.
            </p>
          </div>

          {/* أزرار التبديل بين مواعيد الإيفينتات ومواعيد البروموتر + اختيار السنة */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="flex items-center gap-1 bg-white/10 border border-white/15 rounded-xl p-1 text-xs">
              {[2026, 2027, 2028].map(yr => (
                <button
                  key={yr}
                  type="button"
                  onClick={() => {
                    setSelectedYear(yr);
                    setYearFilterMode('selected');
                  }}
                  className={`px-2.5 py-1 rounded-lg font-mono font-extrabold transition-colors cursor-pointer ${
                    yearFilterMode === 'selected' && selectedYear === yr
                      ? 'bg-amber-400 text-slate-950'
                      : 'text-white hover:bg-white/15'
                  }`}
                >
                  {yr}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setYearFilterMode('all')}
                className={`px-2.5 py-1 rounded-lg font-bold transition-colors cursor-pointer ${
                  yearFilterMode === 'all'
                    ? 'bg-emerald-500 text-slate-950'
                    : 'text-slate-200 hover:bg-white/15'
                }`}
              >
                الكل
              </button>
            </div>

            <button
              type="button"
              onClick={() => setActiveSection('indoor_events')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                activeSection === 'indoor_events'
                  ? 'bg-emerald-500 text-slate-950 font-extrabold shadow-xs'
                  : 'bg-white/10 text-white hover:bg-white/20 border border-white/15'
              }`}
            >
              <Calendar className="w-4 h-4" />
              <span>مواعيد الإيفينتات بالفرع ({indoorEventsList.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveSection('permanent_promoters')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                activeSection === 'permanent_promoters'
                  ? 'bg-amber-400 text-slate-950 font-extrabold shadow-xs'
                  : 'bg-white/10 text-white hover:bg-white/20 border border-white/15'
              }`}
            >
              <UserCheck className="w-4 h-4" />
              <span>جدول ومواعيد البروموتر ({permanentPromoters.length})</span>
            </button>
          </div>
        </div>

        {/* القسم الأول: مواعيد الإيفينتات داخل الفرع */}
        {activeSection !== 'permanent_promoters' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                <Calendar className="w-4 h-4 text-emerald-700" />
                <span>جدول مواعيد الإيفينتات الداخلية المقامة بفرع {currentUser?.branchName}</span>
              </h2>
              <span className="text-xs font-mono text-slate-500">
                إجمالي الفعاليات الداخلية: {indoorEventsList.length}
              </span>
            </div>

            {indoorEventsList.length === 0 ? (
              <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-8 text-center text-xs text-slate-500">
                <Calendar className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                <p className="font-bold text-slate-700 text-sm">لا توجد إيفينتات داخلية مجدولة حالياً في هذا الفرع</p>
                <p className="mt-1">ستظهر هنا تلقائياً كافة مواعيد الإيفينتات المعتمدة لفرعكم من إدارة التسويق.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {indoorEventsList.map((ev) => (
                  <div
                    key={ev.id}
                    className="bg-white border border-slate-200 rounded-2xl p-5 shadow-2xs flex flex-col justify-between space-y-4"
                  >
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-bold px-2.5 py-0.5 rounded-lg">
                            إيفينت داخلي بالفرع
                          </span>
                          <span
                            className={`text-[11px] font-bold px-2.5 py-0.5 rounded-lg ${
                              ev.status === 'live_in_progress'
                                ? 'bg-amber-100 text-amber-900 border border-amber-300'
                                : ev.status === 'completed'
                                ? 'bg-slate-100 text-slate-700 border border-slate-200'
                                : 'bg-blue-50 text-blue-800 border border-blue-200'
                            }`}
                          >
                            {ev.status === 'live_in_progress'
                              ? 'جارٍ الآن بالفرع'
                              : ev.status === 'completed'
                              ? 'مكتمل'
                              : 'مجدول'}
                          </span>
                        </div>

                        <span className="font-mono text-xs font-extrabold text-emerald-900 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg">
                          {ev.startDate} ← {ev.endDate}
                        </span>
                      </div>

                      <div>
                        <h3 className="text-base font-extrabold text-slate-900">{ev.title}</h3>
                        <p className="text-xs text-slate-600 mt-0.5">
                          الشركة المنظمة / الراعية: <strong className="text-slate-900">{ev.companyName}</strong>
                        </p>
                      </div>

                      {ev.promotionalOfferTitle && (
                        <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 text-xs flex items-center justify-between gap-2">
                          <div>
                            <span className="text-[10px] text-emerald-800 font-bold block">العرض الترويجي خلال الإيفينت:</span>
                            <strong className="text-emerald-950">{ev.promotionalOfferTitle}</strong>
                          </div>
                          {ev.discountPercentage !== undefined && (
                            <span className="bg-emerald-700 text-white font-mono text-[11px] font-bold px-2.5 py-1 rounded-lg shrink-0">
                              خصم {ev.discountPercentage}%
                            </span>
                          )}
                        </div>
                      )}

                      {/* قائمة البروموترز المشاركين في هذا الإيفينت */}
                      <div className="pt-2 border-t border-slate-100 space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-slate-800 flex items-center gap-1.5">
                            <Users className="w-3.5 h-3.5 text-blue-600" />
                            <span>فريق البروموترز المكلف بالإيفينت ({ev.promoters.length}):</span>
                          </span>
                        </div>

                        {ev.promoters.length === 0 ? (
                          <p className="text-[11px] text-slate-400">لم يتم تسجيل أسماء بروموترز فرعيين لهذه الفعالية بعد</p>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {ev.promoters.map((p) => (
                              <div
                                key={p.id}
                                className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between text-xs"
                              >
                                <div className="min-w-0">
                                  <span className="font-bold text-slate-900 block truncate">{p.name}</span>
                                  <span className="text-[10px] font-mono text-slate-500 block" dir="ltr">
                                    {p.phone}
                                  </span>
                                  {p.checkInTime && (
                                    <span className="text-[10px] text-emerald-700 font-semibold block">
                                      وقت الحضور: {p.checkInTime}
                                    </span>
                                  )}
                                </div>
                                <span
                                  className={`text-[10px] font-bold px-2 py-0.5 rounded shrink-0 ${
                                    p.status === 'present'
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : p.status === 'absent'
                                      ? 'bg-red-100 text-red-800'
                                      : 'bg-blue-100 text-blue-800'
                                  }`}
                                >
                                  {p.status === 'present' ? 'حاضر ✓' : p.status === 'absent' ? 'غائب' : 'مجدول'}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* القسم الثاني: جدول ومواعيد البروموتر داخل الفرع */}
        <div className="space-y-4">
          <div className="flex items-center justify-between pt-2 border-t border-slate-200">
            <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-blue-700" />
              <span>جدول ومواعيد تواجد البروموتر الدائم داخل الفرع ({permanentPromoters.length})</span>
            </h2>
          </div>

          {/* خريطة أيام الأسبوع لتواجد البروموتر بالفرع */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs">
            <h3 className="text-xs font-bold text-slate-800 mb-3 flex items-center gap-1.5">
              <CalendarDays className="w-4 h-4 text-blue-600" />
              <span>مواعيد أيام الأسبوع وفترات عمل البروموترز بالفرع:</span>
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
              {WEEK_DAYS.map((day) => {
                const promotersOnDay = permanentPromoters.filter((pp) => pp.assignedDays.includes(day));
                return (
                  <div key={day} className="border border-slate-200 rounded-xl p-2.5 bg-slate-50/70">
                    <div className="flex items-center justify-between pb-1.5 mb-2 border-b border-slate-200">
                      <span className="text-xs font-bold text-slate-900">{day}</span>
                      <span className="text-[10px] font-mono font-bold text-blue-800 bg-blue-50 px-1.5 py-0.2 rounded">
                        {promotersOnDay.length} بروموتر
                      </span>
                    </div>
                    {promotersOnDay.length === 0 ? (
                      <span className="text-[10px] text-slate-400 block text-center py-2">لا يوجد</span>
                    ) : (
                      <div className="space-y-1.5">
                        {promotersOnDay.map((pp) => (
                          <div key={pp.id} className="p-2 rounded-lg bg-white border border-slate-200 text-[10px] space-y-0.5">
                            <span className="font-bold text-slate-900 block truncate">{pp.promoterName}</span>
                            <span className="text-blue-700 font-semibold block truncate">{pp.companyName}</span>
                            <span className="text-slate-500 font-mono block truncate">{pp.shiftHours}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* بطاقات بيانات ومواعيد البروموترز المكلفين بالفرع (للاطلاع فقط) */}
          {permanentPromoters.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {permanentPromoters.map((pp) => (
                <div
                  key={pp.id}
                  className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs flex flex-col justify-between space-y-3 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-bold bg-blue-50 text-blue-800 border border-blue-200 px-2 py-0.5 rounded">
                        {pp.companyName}
                      </span>
                      <h4 className="text-sm font-extrabold text-slate-900 mt-1">{pp.promoterName}</h4>
                      <p className="text-[11px] text-slate-500">{pp.productLine}</p>
                    </div>
                    <span className="font-mono text-xs font-bold text-slate-700 bg-slate-100 px-2.5 py-1 rounded-lg" dir="ltr">
                      {pp.promoterPhone}
                    </span>
                  </div>

                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">أيام الحضور الأسبوعية:</span>
                      <strong className="text-slate-900">{pp.assignedDays.join(' · ')}</strong>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">مواعيد الشفت بالفرع:</span>
                      <strong className="font-mono text-blue-800">{pp.shiftHours}</strong>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* سجل إثبات الحضور والملاحظات اليومية للبروموترز داخل هذا الفرع */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-emerald-600" />
                <span>سجل حضور وملاحظات البروموترز اليومي داخل الفرع ({branchAttendanceLogs.length})</span>
              </h3>
            </div>

            {branchAttendanceLogs.length === 0 ? (
              <p className="text-xs text-slate-500 bg-slate-50 p-4 rounded-xl text-center">
                لا توجد تسجيلات حضور يومية مسجلة من البروموترز في هذا الفرع حتى الآن.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 text-xs">
                {branchAttendanceLogs.slice(0, 10).map((log) => (
                  <div key={log.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900">{log.promoterName}</span>
                        <span className="text-[11px] font-semibold text-blue-700 bg-blue-50 px-2 py-0.5 rounded">
                          {log.companyName}
                        </span>
                      </div>
                      {log.notes && (
                        <p className="text-[11px] text-slate-600 mt-0.5">الملاحظات: {log.notes}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 font-mono text-[11px] shrink-0">
                      <span className="bg-slate-100 text-slate-700 px-2 py-0.5 rounded">{log.date}</span>
                      <span className="bg-emerald-50 text-emerald-800 border border-emerald-200 px-2 py-0.5 rounded font-bold">
                        حضور: {log.checkInTime}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* رأس الصفحة وأزرار الإجراءات السريعة */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-3 border-b border-slate-200">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <span className="bg-emerald-100 text-emerald-800 text-[11px] font-bold px-2.5 py-0.5 rounded-full border border-emerald-200">
              منظومة الفعاليات والبروموترز السنوية {selectedYear}
            </span>
            <span className="text-xs text-slate-500">
              · بروموتر دائم (جدول سنوي ومتابعة شهرية) + إيفينتات Indoor (حجز يوم 22) + قوافل خارجية
            </span>
          </div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">
            إدارة الإيفينتات داخل الفروع وخارجها وخريطة السنة الكاملة
          </h1>
          <p className="text-xs text-slate-600 mt-0.5">
            مقارنة شاملة لإجمالي الفعاليات داخل الفروع (بروموتر دائم + Indoor عروض وحملات) مقابل القوافل الخارجية مع التعديل المباشر من خريطة السنة
          </p>
        </div>

        {canManageEvents ? (
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setIsShareLinkModalOpen(true)}
              className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold text-white bg-gradient-to-l from-orange-700 to-amber-600 hover:from-orange-800 hover:to-amber-700 rounded-lg transition-all shadow-sm"
            >
              <Link2 className="w-4 h-4" />
              <span>لينك يرسل خارجي لحجز الإيفينتات (Indoor & Outdoor)</span>
            </button>

            <button
              onClick={() => openAddPermanentModal()}
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors"
            >
              <UserCheck className="w-4 h-4" />
              <span>تحديث الجدول السنوي (إضافة بروموتر دائم)</span>
            </button>

            <button
              onClick={() => openAddEventModal('internal_branch')}
              className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors shadow-xs"
            >
              <Plus className="w-4 h-4" />
              <span>حجز إيفينت Indoor ({selectedYear})</span>
            </button>

            <button
              onClick={() => openAddEventModal('outdoor_campaign')}
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-purple-800 bg-purple-50 hover:bg-purple-100 border border-purple-200 rounded-lg transition-colors"
            >
              <Tent className="w-4 h-4" />
              <span>إضافة قافلة خارجية ({selectedYear})</span>
            </button>
          </div>
        ) : (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 px-3.5 py-2 rounded-xl text-xs font-bold">
            {isBranchUser
              ? `عرض الإيفينتات والبروموترز الخاصة بـ ${currentUser?.branchName || 'الفرع'} فقط`
              : 'وضع الاطلاع والاعتماد (حساب غير مخول بإضافة أو حذف الفعاليات)'}
          </div>
        )}
      </div>

      {/* شريط تحديد السنة المالية الموحد للبروموترز وحجوزات الإيفينتات (دعم 2026 / 2027 / 2028+) */}
      <div className="bg-white border-2 border-amber-300/90 rounded-xl p-3.5 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex overflow-x-auto no-scrollbar items-center gap-2 pb-1 lg:flex-wrap lg:pb-0">
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-900 ml-1 shrink-0 whitespace-nowrap">
            <Calendar className="w-4 h-4 text-orange-600" />
            <span className="hidden sm:inline">السنة المحددة للحجوزات والبروموترز:</span>
            <span className="sm:hidden">السنة:</span>
          </div>

          {[2026, 2027, 2028].map(yr => {
            const evCount = roleScopedEvents.filter(e => getEventYear(e) === yr).length;
            const ppCount = roleScopedPermanentPromoters.filter(p => (p.year || 2026) === yr).length;
            const yrPending = pendingEventsByYear.get(yr) || 0;
            const isActive = yearFilterMode === 'selected' && selectedYear === yr;
            return (
              <button
                key={yr}
                type="button"
                onClick={() => {
                  setSelectedYear(yr);
                  setYearFilterMode('selected');
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer flex items-center gap-2 border shrink-0 whitespace-nowrap ${
                  isActive
                    ? 'bg-orange-700 text-white border-orange-800 shadow-xs'
                    : yr === 2027
                    ? 'bg-amber-50 text-amber-950 border-amber-300 hover:bg-amber-100'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <span className="font-mono text-sm">{yr}</span>
                <span
                  className={`text-[10px] px-1.5 py-0.5 rounded-md font-bold ${
                    isActive ? 'bg-white/20 text-white' : 'bg-white text-slate-700 border border-slate-200'
                  }`}
                >
                  {evCount} إيفينت · {ppCount} بروموتر
                </span>
                {yrPending > 0 && (
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded-full font-extrabold ${
                      isActive ? 'bg-amber-300 text-slate-950' : 'bg-orange-600 text-white'
                    }`}
                  >
                    {yrPending} معلق
                  </span>
                )}
              </button>
            );
          })}

          <select
            value={yearFilterMode === 'all' ? 'all' : String(selectedYear)}
            onChange={(e) => {
              if (e.target.value === 'all') {
                setYearFilterMode('all');
              } else {
                setSelectedYear(Number(e.target.value));
                setYearFilterMode('selected');
              }
            }}
            className="border border-slate-300 bg-white rounded-xl px-2.5 py-1.5 text-xs font-mono font-bold text-slate-800"
            title="اختر أي سنة أخرى"
          >
            <option value="all">كل السنوات ({roleScopedEvents.length} إيفينت)</option>
            {availableYears.map(yr => (
              <option key={yr} value={yr}>
                سنة {yr}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {canManageEvents && yearFilterMode === 'selected' && selectedYear >= 2027 && (
            <button
              type="button"
              onClick={() => copyAllPromotersToYear(selectedYear - 1, selectedYear)}
              className="px-3 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-900 border border-blue-200 font-bold flex items-center gap-1.5 cursor-pointer"
              title={`نسخ وترحيل جدول البروموترز الدائمين من سنة ${selectedYear - 1} إلى سنة ${selectedYear}`}
            >
              <Copy className="w-3.5 h-3.5 text-blue-700" />
              <span>ترحيل بروموترز {selectedYear - 1} إلى {selectedYear}</span>
            </button>
          )}
          <span className="text-[11px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg">
            {yearFilterMode === 'all'
              ? `عرض جميع السنوات (${events.length} إيفينت · ${permanentPromoters.length} بروموتر)`
              : `المعروض حالياً: خطة وحجوزات سنة ${selectedYear}`}
          </span>
        </div>
      </div>

      {allPendingEventsCount > 0 && (hiddenPendingEntries.length > 0 || activeSection !== 'company_approvals') && (
        <div className="bg-amber-50 border-2 border-amber-400 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
          <div className="flex items-start sm:items-center gap-2.5 text-xs text-amber-950">
            <AlertTriangle className="w-5 h-5 text-orange-600 shrink-0 mt-0.5 sm:mt-0" />
            <div>
              <strong className="font-extrabold">
                يوجد {allPendingEventsCount} طلب حجز إيفينت بانتظار الموافقة
                {hiddenPendingEntries.length > 0 && (
                  <span className="text-orange-800">
                    {' '}
                    (منها {hiddenPendingEntries.map(h => `${h.count} في سنة ${h.year}`).join(' و ')} مخفية حالياً بسبب تصفية سنة {selectedYear})
                  </span>
                )}
              </strong>
              <p className="text-[11px] text-amber-900 mt-0.5">
                جميع الطلبات الواردة من روابط الحجز الخارجية تظهر مباشرة في تبويب «التجميع بالشركة والموافقة السريعة».
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {hiddenPendingEntries.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setYearFilterMode('all');
                  setActiveSection('company_approvals');
                }}
                className="px-3 py-1.5 rounded-lg bg-white hover:bg-amber-100 text-amber-950 border border-amber-400 text-xs font-bold cursor-pointer"
              >
                عرض كل السنوات
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (hiddenPendingEntries.length > 0) setYearFilterMode('all');
                setActiveSection('company_approvals');
              }}
              className="px-3.5 py-1.5 rounded-lg bg-orange-700 hover:bg-orange-800 text-white text-xs font-extrabold cursor-pointer shadow-xs"
            >
              فتح طلبات الموافقة ({allPendingEventsCount})
            </button>
          </div>
        </div>
      )}

      {yearActionNotice && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-slate-950 text-white px-5 py-3 rounded-2xl shadow-2xl border border-amber-400/50 flex items-center gap-2.5 text-xs font-bold">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{yearActionNotice}</span>
        </div>
      )}

      {/* شريط سريع لنسخ ومشاركة لينك الحجز الخارجي للإيفينتات الداخلية والخارجية */}
      <div className="bg-gradient-to-l from-orange-950 via-slate-900 to-purple-950 text-white rounded-xl p-4 shadow-xs border border-orange-800/40 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3">
          <div className="p-2.5 rounded-xl bg-amber-500/20 text-amber-300 border border-amber-400/30 shrink-0">
            <Share2 className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-extrabold text-white">
                روابط الحجز الخارجي المباشر للشركات والمنظمين (Indoor & Outdoor Events)
              </h2>
              <span className="bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 text-[10px] font-bold px-2 py-0.5 rounded-full">
                يسمع تلقائياً في قاعدة البيانات
              </span>
            </div>
            <p className="text-[11px] text-orange-100/85 mt-0.5">
              انسخ اللينك وأرسله لأي شركة أو منظم لحجز إيفينت داخلي بالفروع أو إيفينت خارجي (مع تحديد فرع البيع والأصناف والمصاريف ونسبة الربح)
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleCopyExternalLink('all')}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-bold text-white transition-colors"
          >
            {copiedLinkType === 'all' ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                <span className="text-emerald-300">تم نسخ اللينك الموحد!</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-amber-300" />
                <span>نسخ لينك موحد (داخلي + خارجي)</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => handleCopyExternalLink('indoor')}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600/30 hover:bg-emerald-600/50 border border-emerald-400/40 text-xs font-bold text-emerald-100 transition-colors"
          >
            {copiedLinkType === 'indoor' ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-300" />
                <span>تم نسخ لينك Indoor!</span>
              </>
            ) : (
              <>
                <Store className="w-3.5 h-3.5 text-emerald-300" />
                <span>نسخ لينك Indoor فقط</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => handleCopyExternalLink('outdoor')}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-purple-600/30 hover:bg-purple-600/50 border border-purple-400/40 text-xs font-bold text-purple-100 transition-colors"
          >
            {copiedLinkType === 'outdoor' ? (
              <>
                <Check className="w-3.5 h-3.5 text-purple-300" />
                <span>تم نسخ لينك Outdoor!</span>
              </>
            ) : (
              <>
                <Tent className="w-3.5 h-3.5 text-purple-300" />
                <span>نسخ لينك Outdoor فقط</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setPreviewExternalScope('all')}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>معاينة صفحة الحجز الخارجي</span>
          </button>
        </div>
      </div>

      {/* بطاقات المقارنة الكبرى: إجمالي داخل الفروع vs خارج الفروع + توضيح الفرق في النتيجة */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div>
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-emerald-700" />
              <span>ملخص النتيجة السنوية: إجمالي الإيفينتات داخل الفروع مقابل خارجها والفرق في النتيجة ({selectedYear})</span>
            </h2>
            <p className="text-[11px] text-slate-500 mt-0.5">
              يوضح إجمالي الفعاليات والعوائد داخل الفروع (البروموتر الدائم السنوي + إيفينتات Indoor الترويجية) مقارنة بالقوافل الخارجية
            </p>
          </div>

          <label className="flex items-center gap-2 text-xs bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={includePermanentInComparison}
              onChange={(e) => setIncludePermanentInComparison(e.target.checked)}
              className="rounded text-emerald-600 focus:ring-0"
            />
            <span className="font-semibold text-slate-700">
              احتساب مبيعات البروموتر الدائم ضمن إجمالي داخل الفروع
            </span>
          </label>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* 1. إجمالي داخل الفروع */}
          <div className="bg-gradient-to-br from-blue-50/80 to-indigo-50/50 border border-blue-200 rounded-xl p-4 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-blue-900 flex items-center gap-1.5">
                  <Store className="w-4 h-4 text-blue-700" />
                  إجمالي الإيفينتات داخل الفروع (In-Store)
                </span>
                <span className="bg-blue-700 text-white text-[11px] font-bold px-2.5 py-0.5 rounded-full font-mono">
                  {annualTotals.indoorCampaignsCount} حملة Indoor + {annualTotals.permanentPromotersCount} بروموتر دائم
                </span>
              </div>

              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl font-extrabold font-mono text-slate-900 tabular-nums">
                  {annualTotals.totalInStoreActual.toLocaleString('ar-EG')}
                </span>
                <span className="text-xs font-bold text-slate-600">ج.م مبيعات محققة</span>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2 text-[11px] bg-white/80 p-2.5 rounded-lg border border-blue-100">
                <div>
                  <span className="text-slate-500 block">عوائد إيفينتات Indoor (عروض يوم 22):</span>
                  <strong className="font-mono text-blue-900 font-bold">
                    {annualTotals.indoorCampaignsActual.toLocaleString('ar-EG')} ج.م ({annualTotals.indoorCampaignsCount} فعالية)
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block">عوائد البروموتر الدائم (الجدول السنوي):</span>
                  <strong className="font-mono text-indigo-900 font-bold">
                    {annualTotals.permanentAnnualActual.toLocaleString('ar-EG')} ج.م ({annualTotals.permanentPromotersCount} عقود)
                  </strong>
                </div>
              </div>
            </div>

            <div className="mt-3 pt-2.5 border-t border-blue-200/60 flex items-center justify-between text-xs">
              <span className="text-slate-600">
                المستهدف: <strong className="font-mono">{annualTotals.totalInStoreTarget.toLocaleString('ar-EG')} ج.م</strong>
              </span>
              <span className="font-mono font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                تحقيق %{annualTotals.inStoreAchievementPct}
              </span>
            </div>
          </div>

          {/* 2. إجمالي خارج الفروع */}
          <div className="bg-gradient-to-br from-purple-50/80 to-fuchsia-50/40 border border-purple-200 rounded-xl p-4 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-purple-900 flex items-center gap-1.5">
                  <Tent className="w-4 h-4 text-purple-700" />
                  إجمالي الإيفينتات خارج الفروع (Outdoor)
                </span>
                <span className="bg-purple-700 text-white text-[11px] font-bold px-2.5 py-0.5 rounded-full font-mono">
                  {annualTotals.outdoorCampaignsCount} قافلة وحملة خارجية
                </span>
              </div>

              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl font-extrabold font-mono text-slate-900 tabular-nums">
                  {annualTotals.outdoorCampaignsActual.toLocaleString('ar-EG')}
                </span>
                <span className="text-xs font-bold text-slate-600">ج.م مبيعات محققة</span>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2 text-[11px] bg-white/80 p-2.5 rounded-lg border border-purple-100">
                <div>
                  <span className="text-slate-500 block">متوسط العائد للقافلة الخارجية:</span>
                  <strong className="font-mono text-purple-900 font-bold">
                    {annualTotals.outdoorCampaignsCount > 0
                      ? Math.round(annualTotals.outdoorCampaignsActual / annualTotals.outdoorCampaignsCount).toLocaleString('ar-EG')
                      : 0}{' '}
                    ج.م
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block">إجمالي المروجين المشاركين:</span>
                  <strong className="font-mono text-purple-900 font-bold">
                    {outdoorEventsList.reduce((s, e) => s + (e.promoterCount || 0), 0)} بروموتر ميداني
                  </strong>
                </div>
              </div>
            </div>

            <div className="mt-3 pt-2.5 border-t border-purple-200/60 flex items-center justify-between text-xs">
              <span className="text-slate-600">
                المستهدف: <strong className="font-mono">{annualTotals.outdoorCampaignsTarget.toLocaleString('ar-EG')} ج.م</strong>
              </span>
              <span className="font-mono font-bold text-purple-800 bg-purple-100/80 px-2 py-0.5 rounded border border-purple-200">
                تحقيق %{annualTotals.outdoorAchievementPct}
              </span>
            </div>
          </div>

          {/* 3. توضيح الفرق في النتيجة (Variance & Result Difference) */}
          <div className="bg-gradient-to-br from-emerald-950 via-slate-900 to-slate-950 text-white rounded-xl p-4 flex flex-col justify-between shadow-sm">
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                  <TrendingUp className="w-4 h-4 text-emerald-400" />
                  الفرق في النتيجة (داخلي مقابل خارجي)
                </span>
                <span className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[10px] font-bold px-2 py-0.5 rounded">
                  تفوق داخل الفروع بـ %{Math.abs(annualTotals.pctDifference)}
                </span>
              </div>

              <div className="mt-1">
                <span className="text-[11px] text-slate-300 block">صافي فارق المبيعات السنوي:</span>
                <div className="flex items-baseline gap-2 mt-0.5">
                  <span className="text-2xl font-extrabold font-mono text-emerald-400 tabular-nums">
                    +{annualTotals.netRevenueDifference.toLocaleString('ar-EG')} ج.م
                  </span>
                  <span className="text-[11px] text-emerald-200">لصالح داخل الفروع</span>
                </div>
              </div>

              <div className="mt-3 space-y-1.5 text-[11px] bg-white/5 p-2.5 rounded-lg border border-white/10">
                <div className="flex items-center justify-between">
                  <span className="text-slate-300">فارق حملات Indoor فقط مقابل Outdoor:</span>
                  <strong className="font-mono text-amber-300">
                    +{annualTotals.indoorVsOutdoorCampaignDiff.toLocaleString('ar-EG')} ج.م
                  </strong>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-300">مساهمة البروموتر الدائم السنوي:</span>
                  <strong className="font-mono text-blue-300">
                    +{annualTotals.permanentAnnualActual.toLocaleString('ar-EG')} ج.م
                  </strong>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-300">فارق نسبة تحقيق المستهدف:</span>
                  <strong className="font-mono text-emerald-300">
                    +{annualTotals.inStoreAchievementPct - annualTotals.outdoorAchievementPct}% كفاءة أعلى داخل الفروع
                  </strong>
                </div>
              </div>
            </div>

            <div className="mt-3 pt-2 border-t border-white/10 flex items-center justify-between text-[11px] text-slate-300">
              <span>إجمالي عام الفعاليات (داخلي + خارجي):</span>
              <strong className="font-mono text-white font-bold">
                {(annualTotals.totalInStoreActual + annualTotals.outdoorCampaignsActual).toLocaleString('ar-EG')} ج.م
              </strong>
            </div>
          </div>
        </div>
      </div>

      {/* شريط التنقل بين الأقسام الرئيسية */}
      <div className="flex overflow-x-auto no-scrollbar gap-1.5 lg:grid lg:grid-cols-6 lg:gap-2 bg-white p-2 rounded-xl border border-slate-200 shadow-2xs">
        <button
          onClick={() => setActiveSection('annual_map')}
          className={`flex items-center justify-center gap-1.5 py-2.5 px-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer shrink-0 whitespace-nowrap ${
            activeSection === 'annual_map'
              ? 'bg-slate-900 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <CalendarDays className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>1. خريطة السنة</span>
        </button>

        <button
          onClick={() => setActiveSection('branch_map')}
          className={`flex items-center justify-center gap-1.5 py-2.5 px-2.5 rounded-lg text-xs font-extrabold transition-all cursor-pointer shrink-0 whitespace-nowrap ${
            activeSection === 'branch_map'
              ? 'bg-gradient-to-l from-teal-700 to-emerald-700 text-white shadow-xs'
              : 'bg-teal-50/80 text-teal-950 border border-teal-200 hover:bg-teal-100'
          }`}
        >
          <LayoutGrid className="w-4 h-4 shrink-0" />
          <span>2. خريطة الفروع</span>
        </button>

        <button
          onClick={() => setActiveSection('company_approvals')}
          className={`flex items-center justify-center gap-1.5 py-2.5 px-2.5 rounded-lg text-xs font-extrabold transition-all cursor-pointer shrink-0 whitespace-nowrap ${
            activeSection === 'company_approvals'
              ? 'bg-gradient-to-l from-orange-700 to-amber-600 text-white shadow-xs'
              : 'bg-amber-50/80 text-orange-950 border border-amber-200 hover:bg-amber-100'
          }`}
        >
          <Building2 className="w-4 h-4 shrink-0" />
          <span>3. الموافقات بالشركة</span>
          {allPendingEventsCount > 0 && (
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono font-extrabold ${
                activeSection === 'company_approvals'
                  ? 'bg-white text-orange-900'
                  : 'bg-orange-600 text-white'
              }`}
            >
              {allPendingEventsCount}
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveSection('permanent_promoters')}
          className={`flex items-center justify-center gap-1.5 py-2.5 px-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer shrink-0 whitespace-nowrap ${
            activeSection === 'permanent_promoters'
              ? 'bg-blue-700 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <UserCheck className="w-4 h-4 shrink-0" />
          <span>4. البروموتر الدائم</span>
        </button>

        <button
          onClick={() => setActiveSection('indoor_events')}
          className={`flex items-center justify-center gap-1.5 py-2.5 px-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer shrink-0 whitespace-nowrap ${
            activeSection === 'indoor_events'
              ? 'bg-emerald-700 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Tag className="w-4 h-4 shrink-0" />
          <span>5. Indoor ({indoorEventsList.length})</span>
        </button>

        <button
          onClick={() => setActiveSection('outdoor_events')}
          className={`flex items-center justify-center gap-1.5 py-2.5 px-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer shrink-0 whitespace-nowrap ${
            activeSection === 'outdoor_events'
              ? 'bg-purple-700 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Tent className="w-4 h-4 shrink-0" />
          <span>6. Outdoor ({outdoorEventsList.length})</span>
        </button>
      </div>

      {/* شريط التحديث اللحظي للفعاليات */}
      <div className="flex items-center justify-end gap-2">
        {eventsRealtimeStatus === 'live' && (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>مزامنة لحظية مفعّلة</span>
          </span>
        )}
        <button
          type="button"
          onClick={() => { refreshEventsFromCloud(); }}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold border border-slate-200 cursor-pointer"
        >
          <RefreshCw className="w-3 h-3" />
          <span>تحديث فوري</span>
        </button>
      </div>

      {/* تنبيه واضح في شاشة الإيفينتات إذا كان مفتاح الخادم السحابي غير مضاف بعد */}
      {supabaseStatus === 'unconfigured' && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3.5 rounded-xl border-2 border-amber-300 bg-amber-50 text-amber-950 text-xs font-bold shadow-2xs">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="space-y-0.5 leading-relaxed">
              <div className="font-extrabold">الإيفينتات المسجلة محجوبة مؤقتاً بسبب إعدادات الاستضافة</div>
              <p className="font-semibold text-amber-900">
                أضف مفتاح <code className="font-mono bg-amber-100 px-1.5 py-0.5 rounded border border-amber-300">SUPABASE_SERVICE_ROLE_KEY</code> في لوحة الأسرار (<strong>Secrets</strong>) ثم اضغط «إعادة التحقق وجلب الإيفينتات» لإظهار جميع الإيفينتات والشركات المسجلة وحفظ التعديلات.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => { reloadBranchesFromCloud(); }}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-extrabold shrink-0 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>إعادة التحقق وجلب الإيفينتات</span>
          </button>
        </div>
      )}

      {/* إشعار فوري لنتيجة الحفظ أو أي خطأ في تعديل/رفض/حذف الإيفينتات */}
      {eventsActionAlert && (
        <div
          className={`flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-xs font-extrabold shadow-xs ${
            eventsActionAlert.type === 'error'
              ? 'bg-red-50 border-red-300 text-red-900'
              : 'bg-emerald-50 border-emerald-300 text-emerald-900'
          }`}
        >
          <div className="flex items-center gap-2">
            {eventsActionAlert.type === 'error' ? (
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            )}
            <span>{eventsActionAlert.message}</span>
          </div>
          <button
            type="button"
            onClick={clearEventsActionAlert}
            className="p-1 rounded-lg hover:bg-black/5 cursor-pointer shrink-0"
            aria-label="إغلاق"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ===================================================================== */}
      {/* خريطة الفروع التفاعلية (الفرع × اليوم / الشهر × الشركة)               */}
      {/* ===================================================================== */}
      {activeSection === 'branch_map' && (
        <BranchEventsMapPanel
          events={events}
          branches={isBranchUser && currentUser?.branchId ? branches.filter(b => b.id === currentUser.branchId) : branches}
          selectedYear={selectedYear}
          canManageEvents={canManageEvents}
          canPreliminaryApprove={canPreliminaryApprove}
          canFinalApprove={canFinalApprove}
          onPreliminaryApproveSingle={handlePreliminaryApproveWithConflictCheck}
          onFinalApproveSingle={finalApproveEvent}
          onOpenReplyModal={openReplyModal}
          onOpenEditModal={openEditEventModal}
          onOpenAddEventModal={openAddEventModal}
        />
      )}

      {/* ===================================================================== */}
      {/* القسم المخصص: التجميع باسم الشركة الحاجزة والموافقة السريعة الموحدة   */}
      {/* ===================================================================== */}
      {activeSection === 'company_approvals' && (
        <div className="space-y-5">
          <div className="bg-gradient-to-r from-[#2b1205] via-[#4a1d08] to-slate-900 text-white rounded-xl p-5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="bg-amber-500/20 text-amber-300 border border-amber-400/30 text-[11px] font-bold px-2.5 py-0.5 rounded-full">
                  التجميع باسم الشركة الحاجزة · موافقة أسرع بضغطة واحدة
                </span>
                <span className="bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 text-[11px] font-bold px-2.5 py-0.5 rounded-full">
                  داخلي Indoor + خارجي Outdoor
                </span>
              </div>
              <h3 className="text-base font-extrabold text-white mt-1">
                تجميع كافة الإيفينتات والطلبات باسم الشركة الحاجزة للاعتماد والموافقة السريعة
              </h3>
              <p className="text-xs text-orange-100/90 max-w-3xl leading-relaxed">
                يتم تجميع جميع فعاليات كل شركة (داخل الفروع وخارجها) في بطاقة واحدة مرتبة حسب الطلبات التي تنتظر الموافقة أولاً، لتتمكن من تنفيذ <strong>الموافقة المبدئية أو الاعتماد النهائي أو إرسال رد موحد للشركة بالكامل</strong> بضغطة واحدة أو اعتماد كل فرع منفرداً.
              </p>
            </div>
          </div>

          <CompanyEventsGroupedPanel
            events={events}
            allEvents={rawEvents}
            accentTheme="slate"
            showScopeFilter={true}
            defaultApprovalFilter="pending_approval"
            canManageEvents={canManageEvents}
            canPreliminaryApprove={canPreliminaryApprove}
            canFinalApprove={canFinalApprove}
            onPreliminaryApproveSingle={handlePreliminaryApproveWithConflictCheck}
            onFinalApproveSingle={finalApproveEvent}
            onBatchRespond={handleBatchRespondWithConflictCheck}
            onOpenReplyModal={openReplyModal}
            onOpenPromotersModal={setActivePromoterEventId}
            onOpenEditModal={openEditEventModal}
            onDeleteEvent={deleteEvent}
          />
        </div>
      )}

      {/* ===================================================================== */}
      {/* القسم الأول: خريطة السنة كاملة (12 شهراً) مع التجميع بالشركة والموافقة */}
      {/* ===================================================================== */}
      {activeSection === 'annual_map' && (
        <div className="space-y-6">
          <div className="bg-amber-50/90 border border-amber-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="space-y-1">
              <h3 className="text-xs font-bold text-amber-950 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-amber-700" />
                <span>خريطة السنة التفاعلية الكاملة (يناير – ديسمبر {selectedYear}) — انقر على أي شهر أو اعرض مجمّعاً بالشركة الحاجزة</span>
              </h3>
              <p className="text-[11px] text-amber-900 leading-relaxed">
                تعرض الخريطة لكل شهر: <strong>إجمالي داخل الفروع</strong> مقابل <strong>إجمالي خارج الفروع (Outdoor)</strong>، كما يمكنك التبديل فوراً لوضع <strong>التجميع باسم الشركة الحاجزة</strong> للموافقة السريعة على فعاليات السنة لكل شركة دفعة واحدة.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-amber-300 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setAnnualMapViewMode('months')}
                  className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                    annualMapViewMode === 'months'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-700 hover:bg-amber-50'
                  }`}
                >
                  خريطة الشهور (12 شهراً)
                </button>
                <button
                  type="button"
                  onClick={() => setAnnualMapViewMode('by_company')}
                  className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer flex items-center gap-1 ${
                    annualMapViewMode === 'by_company'
                      ? 'bg-orange-700 text-white'
                      : 'text-orange-900 hover:bg-amber-50'
                  }`}
                >
                  <Building2 className="w-3.5 h-3.5" />
                  <span>تجميع باسم الشركة والموافقة السريعة</span>
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-xs font-bold text-amber-900">السنة:</span>
                <select
                  value={selectedYear}
                  onChange={(e) => {
                    setSelectedYear(Number(e.target.value));
                    setYearFilterMode('selected');
                  }}
                  className="border border-amber-300 bg-white rounded-lg px-3 py-1.5 text-xs font-mono font-bold text-slate-900"
                >
                  {availableYears.map(yr => (
                    <option key={yr} value={yr}>{yr}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {annualMapViewMode === 'by_company' ? (
            <CompanyEventsGroupedPanel
              events={events}
              allEvents={rawEvents}
              accentTheme="slate"
              showScopeFilter={true}
              canManageEvents={canManageEvents}
              canPreliminaryApprove={canPreliminaryApprove}
              canFinalApprove={canFinalApprove}
              onPreliminaryApproveSingle={handlePreliminaryApproveWithConflictCheck}
              onFinalApproveSingle={finalApproveEvent}
              onBatchRespond={handleBatchRespondWithConflictCheck}
              onOpenReplyModal={openReplyModal}
              onOpenPromotersModal={setActivePromoterEventId}
              onOpenEditModal={openEditEventModal}
              onDeleteEvent={deleteEvent}
            />
          ) : (
            <>
          {/* شبكة الـ 12 شهراً التفاعلية */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {annualMapData.map((mData) => {
              const isCurrentMonth = mData.month === 10;
              const maxBarVal = Math.max(1, mData.totalInternalActual, mData.outdoorEventsActual, mData.totalInternalTarget);
              const internalBarPct = Math.min(100, Math.round((mData.totalInternalActual / maxBarVal) * 100));
              const outdoorBarPct = Math.min(100, Math.round((mData.outdoorEventsActual / maxBarVal) * 100));

              return (
                <div
                  key={mData.month}
                  className={`bg-white rounded-xl border transition-all flex flex-col justify-between p-4 shadow-2xs hover:shadow-md ${
                    isCurrentMonth
                      ? 'border-emerald-600 ring-1 ring-emerald-600'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div>
                    {/* رأس بطاقة الشهر */}
                    <div className="flex items-center justify-between pb-2.5 border-b border-slate-100">
                      <div className="flex items-center gap-2">
                        <span className="w-7 h-7 rounded-lg bg-slate-900 text-white font-mono text-xs font-bold flex items-center justify-center">
                          {mData.month}
                        </span>
                        <div>
                          <h4 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                            <span>شهر {mData.monthName} {selectedYear}</span>
                            {isCurrentMonth && (
                              <span className="bg-emerald-100 text-emerald-800 text-[10px] px-1.5 py-0.5 rounded font-bold">
                                الشهر الجاري
                              </span>
                            )}
                          </h4>
                          <span className="text-[10px] text-slate-500 block">
                            حجز Indoor يبدأ يوم 22 {mData.prevMonthName}
                          </span>
                        </div>
                      </div>

                      <button
                        onClick={() => setEditingMapMonth(mData.month)}
                        className="flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>تعديل الشهر</span>
                      </button>
                    </div>

                    {/* مقارنة داخل الفروع vs خارج الفروع للشهر */}
                    <div className="mt-3 space-y-2.5 text-xs">
                      {/* داخل الفروع */}
                      <div className="bg-blue-50/60 border border-blue-100 rounded-lg p-2.5 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-blue-950 flex items-center gap-1">
                            <Store className="w-3.5 h-3.5 text-blue-700" />
                            داخل الفروع (Indoor + بروموتر دائم)
                          </span>
                          <span className="font-mono font-bold text-blue-900">
                            {mData.totalInternalActual.toLocaleString('ar-EG')} ج.م
                          </span>
                        </div>
                        <div className="w-full bg-blue-100 rounded-full h-1.5 overflow-hidden">
                          <div
                            className="bg-blue-600 h-full rounded-full"
                            style={{ width: `${internalBarPct}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[10px] text-slate-600">
                          <span>
                            إيفينتات Indoor: <strong>{mData.indoorEvents.length}</strong> ({mData.indoorEventsActual.toLocaleString('ar-EG')} ج.م)
                          </span>
                          <span>
                            بروموتر دائم: <strong>{mData.activePromotersCount}</strong> ({mData.permanentActual.toLocaleString('ar-EG')} ج.م)
                          </span>
                        </div>
                      </div>

                      {/* خارج الفروع */}
                      <div className="bg-purple-50/60 border border-purple-100 rounded-lg p-2.5 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-purple-950 flex items-center gap-1">
                            <Tent className="w-3.5 h-3.5 text-purple-700" />
                            خارج الفروع (قوافل Outdoor)
                          </span>
                          <span className="font-mono font-bold text-purple-900">
                            {mData.outdoorEventsActual.toLocaleString('ar-EG')} ج.م
                          </span>
                        </div>
                        <div className="w-full bg-purple-100 rounded-full h-1.5 overflow-hidden">
                          <div
                            className="bg-purple-600 h-full rounded-full"
                            style={{ width: `${outdoorBarPct}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[10px] text-slate-600">
                          <span>عدد القوافل الخارجية: <strong>{mData.outdoorEvents.length}</strong></span>
                          <span>المستهدف: {mData.outdoorEventsTarget.toLocaleString('ar-EG')} ج.م</span>
                        </div>
                      </div>

                      {/* الفرق في النتيجة لهذا الشهر */}
                      <div className="bg-slate-900 text-white rounded-lg p-2.5 flex items-center justify-between">
                        <div>
                          <span className="text-[10px] text-slate-400 block">الفرق في النتيجة (داخلي - خارجي):</span>
                          <span className={`font-mono font-bold text-xs ${
                            mData.revenueDiff >= 0 ? 'text-emerald-400' : 'text-amber-400'
                          }`}>
                            {mData.revenueDiff >= 0 ? '+' : ''}
                            {mData.revenueDiff.toLocaleString('ar-EG')} ج.م
                          </span>
                        </div>
                        <div className="text-left">
                          <span className="text-[10px] text-slate-400 block">التزام البروموتر الدائم:</span>
                          <span className="font-mono text-[11px] font-bold text-blue-300">
                            حضور %{mData.avgAttendance} · بيع %{mData.avgStyle}
                          </span>
                        </div>
                      </div>

                      {/* قائمة مختصرة للفعاليات المسجلة بالشهر */}
                      <div className="space-y-1 pt-1">
                        {mData.indoorEvents.map(ev => (
                          <div
                            key={ev.id}
                            onClick={() => openEditEventModal(ev)}
                            className="flex items-center justify-between text-[11px] p-1.5 rounded bg-slate-50 hover:bg-blue-50 border border-slate-200/80 cursor-pointer transition-colors"
                          >
                            <div className="truncate pr-1">
                              <span className="inline-block w-2 h-2 rounded-full bg-blue-600 ml-1.5" />
                              <span className="font-semibold text-slate-800">{ev.title}</span>
                              {ev.discountPercentage && (
                                <span className="mr-1.5 bg-emerald-100 text-emerald-800 px-1.5 py-0.2 rounded text-[10px] font-bold">
                                  عرض {ev.discountPercentage}%
                                </span>
                              )}
                            </div>
                            <Edit3 className="w-3 h-3 text-slate-400 shrink-0" />
                          </div>
                        ))}
                        {mData.outdoorEvents.map(ev => (
                          <div
                            key={ev.id}
                            onClick={() => openEditEventModal(ev)}
                            className="flex items-center justify-between text-[11px] p-1.5 rounded bg-slate-50 hover:bg-purple-50 border border-slate-200/80 cursor-pointer transition-colors"
                          >
                            <div className="truncate pr-1">
                              <span className="inline-block w-2 h-2 rounded-full bg-purple-600 ml-1.5" />
                              <span className="font-semibold text-slate-800">{ev.title}</span>
                            </div>
                            <Edit3 className="w-3 h-3 text-slate-400 shrink-0" />
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* أزرار سريعة أسفل بطاقة الشهر */}
                  <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between gap-1.5">
                    <button
                      onClick={() => openAddEventModal('internal_branch', mData.month)}
                      className="flex-1 py-1 text-[11px] font-bold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded border border-emerald-200 transition-colors"
                    >
                      + إيفينت Indoor
                    </button>
                    <button
                      onClick={() => openAddEventModal('outdoor_campaign', mData.month)}
                      className="flex-1 py-1 text-[11px] font-bold text-purple-800 bg-purple-50 hover:bg-purple-100 rounded border border-purple-200 transition-colors"
                    >
                      + قافلة Outdoor
                    </button>
                    <button
                      onClick={() => {
                        setSelectedEvaluationMonth(mData.month);
                        setActiveSection('permanent_promoters');
                      }}
                      className="py-1 px-2 text-[11px] font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded transition-colors"
                      title="متابعة البروموتر الدائم لهذا الشهر"
                    >
                      تقييم البروموتر
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* جدول المقارنة السنوي الشامل (12 شهراً) لتوضيح الفرق في النتيجة */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
            <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  الجدول المقارن لنتائج خريطة السنة كاملة ({selectedYear}) — داخل الفروع مقابل خارج الفروع
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  انقر على زر التعديل أمام أي شهر لتحديث الأرقام أو تعديل الفعاليات وحجوزات يوم 22 والمتابعة الشهرية للبروموتر الدائم
                </p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-right">
                <thead className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-3">الشهر</th>
                    <th className="py-2.5 px-3">موعد حجز Indoor (يوم 22)</th>
                    <th className="py-2.5 px-3 text-blue-800">مبيعات Indoor (عروض)</th>
                    <th className="py-2.5 px-3 text-indigo-800">مبيعات البروموتر الدائم</th>
                    <th className="py-2.5 px-3 bg-blue-50 text-blue-950">إجمالي داخل الفروع</th>
                    <th className="py-2.5 px-3 bg-purple-50 text-purple-950">إجمالي خارج الفروع (Outdoor)</th>
                    <th className="py-2.5 px-3 bg-emerald-50 text-emerald-950">الفرق في النتيجة (الفارق)</th>
                    <th className="py-2.5 px-3 text-center">تعديل من الخريطة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {annualMapData.map((row) => (
                    <tr key={row.month} className="hover:bg-slate-50/90">
                      <td className="py-2.5 px-3 font-bold text-slate-900">
                        {row.month} - {row.monthName}
                      </td>
                      <td className="py-2.5 px-3 text-[11px] text-slate-600">
                        ابتداءً من 22 {row.prevMonthName}
                      </td>
                      <td className="py-2.5 px-3 font-mono font-semibold text-blue-800">
                        {row.indoorEventsActual.toLocaleString('ar-EG')} ج.م ({row.indoorEvents.length})
                      </td>
                      <td className="py-2.5 px-3 font-mono font-semibold text-indigo-800">
                        {row.permanentActual.toLocaleString('ar-EG')} ج.م ({row.activePromotersCount})
                      </td>
                      <td className="py-2.5 px-3 font-mono font-bold bg-blue-50/50 text-blue-950">
                        {row.totalInternalActual.toLocaleString('ar-EG')} ج.م
                      </td>
                      <td className="py-2.5 px-3 font-mono font-bold bg-purple-50/50 text-purple-950">
                        {row.outdoorEventsActual.toLocaleString('ar-EG')} ج.م ({row.outdoorEvents.length})
                      </td>
                      <td className="py-2.5 px-3 font-mono font-bold bg-emerald-50/50 text-emerald-800">
                        {row.revenueDiff >= 0 ? '+' : ''}
                        {row.revenueDiff.toLocaleString('ar-EG')} ج.م
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <button
                          onClick={() => setEditingMapMonth(row.month)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded border border-blue-200"
                        >
                          <Edit3 className="w-3 h-3" />
                          <span>تعديل</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
            </>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* القسم الثاني: البروموتر الدائم (لوحة التقارير الشهرية ومؤشرات الأداء KPIs + الجدول السنوي) */}
      {/* ===================================================================== */}
      {activeSection === 'permanent_promoters' && (
        <div className="space-y-6">
          {/* ترويسة لوحة تحكم التقارير الشهرية ومؤشرات قياس الأداء للبروموترز الدائمين */}
          <div className="bg-gradient-to-r from-slate-900 via-blue-950 to-indigo-950 text-white rounded-xl p-5 shadow-sm">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs text-blue-300">
                  <span className="font-bold text-amber-300">
                    لوحة تحكم التقارير الشهرية ومؤشرات الأداء (KPIs)
                  </span>
                  <span>·</span>
                  <span>البروموترز الدائمون بالفروع ({selectedYear})</span>
                  <span>·</span>
                  <span>متابعة الحضور وجودة أسلوب البيع والمبيعات المحققة مقابل المستهدفة</span>
                </div>
                <h3 className="text-base font-bold text-white mt-1">
                  تقارير الأداء الشهرية ومؤشرات القياس (KPIs) للبروموترز الدائمين والجدول السنوي
                </h3>
                <p className="text-xs text-blue-100/85 max-w-3xl leading-relaxed">
                  تحليل تفصيلي شهري وتراكمي لأداء البروموترز الدائمين يشمل: <strong>مؤشر نسبة الحضور الفعلي مقابل المجدول</strong>، <strong>مؤشر جودة أسلوب البيع وتوزيع التقديرات</strong>، و<strong>مقارنة تحليلية بين المبيعات المحققة والمستهدفة</strong> لكل بروموتر وشركة وفرع.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <div className="inline-flex rounded-lg bg-white/10 p-1 border border-white/15 text-xs">
                  <button
                    onClick={() => setPpSubView('all')}
                    className={`px-2.5 py-1.5 rounded-md font-bold transition-colors ${
                      ppSubView === 'all' ? 'bg-white text-slate-900' : 'text-blue-100 hover:bg-white/10'
                    }`}
                  >
                    عرض متكامل
                  </button>
                  <button
                    onClick={() => setPpSubView('kpi_dashboard')}
                    className={`px-2.5 py-1.5 rounded-md font-bold transition-colors ${
                      ppSubView === 'kpi_dashboard' ? 'bg-white text-slate-900' : 'text-blue-100 hover:bg-white/10'
                    }`}
                  >
                    لوحة التقارير و KPIs فقط
                  </button>
                  <button
                    onClick={() => setPpSubView('schedule_cards')}
                    className={`px-2.5 py-1.5 rounded-md font-bold transition-colors ${
                      ppSubView === 'schedule_cards' ? 'bg-white text-slate-900' : 'text-blue-100 hover:bg-white/10'
                    }`}
                  >
                    الجدول السنوي وبطاقات التقييم
                  </button>
                </div>

                <button
                  onClick={() => openAddPermanentModal()}
                  className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors shadow-xs"
                >
                  <Plus className="w-4 h-4" />
                  <span>إضافة بروموتر للجدول السنوي</span>
                </button>
              </div>
            </div>
          </div>

          {/* شريط الفلترة والتحكم في فترة التقرير الشهري / السنوي */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-3">
            <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
              {/* اختيار الشهر أو الإجمالي السنوي */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-bold text-slate-700 flex items-center gap-1 ml-1">
                  <Calendar className="w-4 h-4 text-blue-700" />
                  فترة تقرير الأداء (KPIs):
                </span>

                <button
                  onClick={() => setPpReportScope('ytd_annual')}
                  className={`px-2.5 py-1 rounded-md text-xs font-bold transition-colors ${
                    ppReportScope === 'ytd_annual'
                      ? 'bg-slate-900 text-white shadow-2xs'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  إجمالي السنة (12 شهراً)
                </button>

                {ARABIC_MONTHS.map(m => (
                  <button
                    key={m.num}
                    onClick={() => {
                      setPpReportScope('single_month');
                      setSelectedEvaluationMonth(m.num);
                    }}
                    className={`px-2.5 py-1 rounded-md text-xs font-bold transition-colors ${
                      ppReportScope === 'single_month' && selectedEvaluationMonth === m.num
                        ? 'bg-blue-700 text-white shadow-2xs'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {m.name}
                  </button>
                ))}
              </div>

              {/* فلاتر السنة والشركة والفرع ويوم الأسبوع */}
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <select
                  value={yearFilterMode === 'all' ? 'all' : String(selectedYear)}
                  onChange={(e) => {
                    if (e.target.value === 'all') {
                      setYearFilterMode('all');
                    } else {
                      setSelectedYear(Number(e.target.value));
                      setYearFilterMode('selected');
                    }
                  }}
                  className="border-2 border-amber-400 rounded-lg px-2.5 py-1.5 bg-amber-50 font-mono font-extrabold text-amber-950"
                >
                  <option value="all">كل السنوات</option>
                  {availableYears.map(yr => (
                    <option key={yr} value={yr}>سنة {yr}</option>
                  ))}
                </select>

                <select
                  value={ppFilterCompany}
                  onChange={(e) => setPpFilterCompany(e.target.value)}
                  className="border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white font-semibold text-slate-700"
                >
                  <option value="all">جميع الشركات الشريكة ({companies.length})</option>
                  {companies.map(c => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>

                <select
                  value={ppFilterBranch}
                  onChange={(e) => setPpFilterBranch(e.target.value)}
                  className="border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white font-semibold text-slate-700"
                >
                  <option value="all">جميع الفروع المستضيفة</option>
                  {branches.map(b => (
                    <option key={b.id} value={b.id}>{b.code} - {b.name}</option>
                  ))}
                </select>

                <select
                  value={ppFilterDay}
                  onChange={(e) => setPpFilterDay(e.target.value)}
                  className="border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white font-semibold text-slate-700"
                >
                  <option value="all">كل أيام الأسبوع</option>
                  {WEEK_DAYS.map(d => (
                    <option key={d} value={d}>يوم {d}</option>
                  ))}
                </select>

                {(ppFilterCompany !== 'all' || ppFilterBranch !== 'all' || ppFilterDay !== 'all') && (
                  <button
                    onClick={() => {
                      setPpFilterCompany('all');
                      setPpFilterBranch('all');
                      setPpFilterDay('all');
                    }}
                    className="px-2.5 py-1.5 text-xs font-bold text-red-700 bg-red-50 hover:bg-red-100 rounded-lg"
                  >
                    إعادة ضبط الفلاتر
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* ===================================================================== */}
          {/* أولاً: لوحة تحكم التقارير الشهرية ومؤشرات قياس الأداء (KPIs Dashboard)  */}
          {/* ===================================================================== */}
          {(ppSubView === 'all' || ppSubView === 'kpi_dashboard') && (
            <div className="space-y-6">
              {/* 1. بطاقات مؤشرات قياس الأداء الأربع (4 Executive KPI Cards) */}
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
                {/* KPI 1: مؤشر نسبة الحضور والالتزام */}
                <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-2xs flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
                      <span className="font-bold text-slate-800 flex items-center gap-1.5">
                        <UserCheck className="w-4 h-4 text-blue-700" />
                        KPI 1: مؤشر نسبة الحضور
                      </span>
                      <span className="font-mono text-[11px] text-slate-500">
                        {ppReportScope === 'ytd_annual'
                          ? `إجمالي ${selectedYear}`
                          : `شهر ${ARABIC_MONTHS.find(m => m.num === selectedEvaluationMonth)?.name}`}
                      </span>
                    </div>

                    <div className="flex items-baseline justify-between gap-2 my-1">
                      <div className="flex items-baseline gap-1.5">
                        <span className="text-2xl font-extrabold font-mono text-slate-900 tabular-nums">
                          %{promoterKpiReport.avgAttendanceRate}
                        </span>
                        <span className="text-xs text-slate-500 font-semibold">متوسط الالتزام</span>
                      </div>

                      {ppReportScope === 'single_month' && (
                        <span
                          className={`text-[11px] font-mono font-bold ${
                            promoterKpiReport.attendanceDelta >= 0 ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {promoterKpiReport.attendanceDelta >= 0 ? '+' : ''}
                          {promoterKpiReport.attendanceDelta}% عن الشهر السابق
                        </span>
                      )}
                    </div>

                    {/* شريط تقدم نسبة الحضور */}
                    <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden my-2.5">
                      <div
                        className={`h-full rounded-full transition-all ${
                          promoterKpiReport.avgAttendanceRate >= 95
                            ? 'bg-emerald-600'
                            : promoterKpiReport.avgAttendanceRate >= 85
                            ? 'bg-blue-600'
                            : 'bg-amber-500'
                        }`}
                        style={{ width: `${Math.min(100, promoterKpiReport.avgAttendanceRate)}%` }}
                      />
                    </div>
                  </div>

                  <div className="pt-2.5 border-t border-slate-100 text-[11px] text-slate-600 space-y-1">
                    <div className="flex items-center justify-between">
                      <span>إجمالي أيام الحضور الفعلي / المجدول:</span>
                      <strong className="font-mono text-slate-900 tabular-nums">
                        {promoterKpiReport.totalAttendedDays} / {promoterKpiReport.totalScheduledDays} يوم عمل
                      </strong>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>بروموترز بالتزام كامل (≥ 95%):</span>
                      <strong className="font-mono text-emerald-700 tabular-nums">
                        {promoterKpiReport.highAttendanceCount} من {promoterKpiReport.count} بروموترز
                      </strong>
                    </div>
                  </div>
                </div>

                {/* KPI 2: مؤشر جودة أسلوب البيع */}
                <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-2xs flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
                      <span className="font-bold text-slate-800 flex items-center gap-1.5">
                        <Award className="w-4 h-4 text-indigo-700" />
                        KPI 2: جودة أسلوب البيع
                      </span>
                      <span className="font-semibold text-indigo-700">
                        {promoterKpiReport.avgSalesStyleScore >= 90
                          ? 'تقدير عام: ممتاز'
                          : promoterKpiReport.avgSalesStyleScore >= 82
                          ? 'تقدير عام: جيد جداً'
                          : 'تقدير عام: جيد'}
                      </span>
                    </div>

                    <div className="flex items-baseline justify-between gap-2 my-1">
                      <div className="flex items-baseline gap-1.5">
                        <span className="text-2xl font-extrabold font-mono text-slate-900 tabular-nums">
                          {promoterKpiReport.avgSalesStyleScore}
                        </span>
                        <span className="text-xs text-slate-500 font-mono">/ 100 درجة</span>
                      </div>

                      {ppReportScope === 'single_month' && (
                        <span
                          className={`text-[11px] font-mono font-bold ${
                            promoterKpiReport.styleScoreDelta >= 0 ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {promoterKpiReport.styleScoreDelta >= 0 ? '+' : ''}
                          {promoterKpiReport.styleScoreDelta} نقطة
                        </span>
                      )}
                    </div>

                    {/* شريط جودة أسلوب البيع */}
                    <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden my-2.5">
                      <div
                        className="h-full rounded-full bg-indigo-600 transition-all"
                        style={{ width: `${Math.min(100, promoterKpiReport.avgSalesStyleScore)}%` }}
                      />
                    </div>
                  </div>

                  <div className="pt-2.5 border-t border-slate-100 text-[11px] text-slate-600 space-y-1">
                    <div className="flex items-center justify-between">
                      <span>توزيع التقديرات:</span>
                      <span className="font-mono font-semibold text-slate-800">
                        ممتاز ({promoterKpiReport.ratingCounts.excellent}) · جيد جداً ({promoterKpiReport.ratingCounts.veryGood}) · جيد ({promoterKpiReport.ratingCounts.good + promoterKpiReport.ratingCounts.needsImprovement})
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>الأعلى تقييماً في أسلوب البيع:</span>
                      <strong className="text-indigo-800 truncate max-w-[160px]">
                        {promoterKpiReport.topPerformerByStyle
                          ? `${promoterKpiReport.topPerformerByStyle.promoter.promoterName} (${promoterKpiReport.topPerformerByStyle.evalData.salesStyleScore}%)`
                          : '—'}
                      </strong>
                    </div>
                  </div>
                </div>

                {/* KPI 3: مقارنة المبيعات المحققة والمستهدفة */}
                <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-2xs flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
                      <span className="font-bold text-slate-800 flex items-center gap-1.5">
                        <TrendingUp className="w-4 h-4 text-emerald-700" />
                        KPI 3: المحقق مقابل المستهدف
                      </span>
                      <span
                        className={`font-mono font-bold text-xs ${
                          promoterKpiReport.overallAchievementPct >= 100
                            ? 'text-emerald-700'
                            : 'text-blue-700'
                        }`}
                      >
                        تحقيق %{promoterKpiReport.overallAchievementPct}
                      </span>
                    </div>

                    <div className="flex items-baseline justify-between gap-2 my-1">
                      <div className="flex items-baseline gap-1.5">
                        <span className="text-2xl font-extrabold font-mono text-slate-900 tabular-nums">
                          {promoterKpiReport.totalActualSales.toLocaleString('ar-EG')}
                        </span>
                        <span className="text-xs text-slate-500 font-bold">ج.م محققة</span>
                      </div>

                      {ppReportScope === 'single_month' && (
                        <span
                          className={`text-[11px] font-mono font-bold ${
                            promoterKpiReport.monthOverMonthSalesGrowthPct >= 0
                              ? 'text-emerald-700'
                              : 'text-amber-700'
                          }`}
                        >
                          {promoterKpiReport.monthOverMonthSalesGrowthPct >= 0 ? '+' : ''}
                          {promoterKpiReport.monthOverMonthSalesGrowthPct}% نمو شهري
                        </span>
                      )}
                    </div>

                    {/* شريط مقارنة المحقق بالمستهدف */}
                    <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden my-2.5">
                      <div
                        className={`h-full rounded-full transition-all ${
                          promoterKpiReport.overallAchievementPct >= 100
                            ? 'bg-emerald-600'
                            : 'bg-blue-600'
                        }`}
                        style={{ width: `${Math.min(100, promoterKpiReport.overallAchievementPct)}%` }}
                      />
                    </div>
                  </div>

                  <div className="pt-2.5 border-t border-slate-100 text-[11px] text-slate-600 space-y-1">
                    <div className="flex items-center justify-between">
                      <span>المبيعات المستهدفة للفترة:</span>
                      <strong className="font-mono text-slate-800 tabular-nums">
                        {promoterKpiReport.totalTargetSales.toLocaleString('ar-EG')} ج.م
                      </strong>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>صافي الفارق عن المستهدف:</span>
                      <strong
                        className={`font-mono tabular-nums ${
                          promoterKpiReport.totalSalesVariance >= 0
                            ? 'text-emerald-700'
                            : 'text-red-600'
                        }`}
                      >
                        {promoterKpiReport.totalSalesVariance >= 0 ? '+' : ''}
                        {promoterKpiReport.totalSalesVariance.toLocaleString('ar-EG')} ج.م
                      </strong>
                    </div>
                  </div>
                </div>

                {/* KPI 4: مؤشر الأداء المركب والإنتاجية اليومية */}
                <div className="bg-slate-900 text-white rounded-xl p-4 shadow-2xs flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between text-xs text-slate-300 mb-2">
                      <span className="font-bold text-amber-300 flex items-center gap-1.5">
                        <BarChart3 className="w-4 h-4 text-amber-400" />
                        KPI 4: مؤشر الكفاءة المركب
                      </span>
                      <span className="font-mono text-[11px] text-slate-300">
                        {promoterKpiReport.exceededTargetCount}/{promoterKpiReport.count} تخطوا المستهدف
                      </span>
                    </div>

                    <div className="flex items-baseline justify-between gap-2 my-1">
                      <div className="flex items-baseline gap-1.5">
                        <span className="text-2xl font-extrabold font-mono text-emerald-400 tabular-nums">
                          %{promoterKpiReport.avgCompositeKpi}
                        </span>
                        <span className="text-xs text-slate-300">كفاءة الأداء الشامل</span>
                      </div>
                    </div>

                    <div className="w-full bg-white/10 h-2 rounded-full overflow-hidden my-2.5">
                      <div
                        className="h-full rounded-full bg-emerald-400 transition-all"
                        style={{ width: `${Math.min(100, promoterKpiReport.avgCompositeKpi)}%` }}
                      />
                    </div>
                  </div>

                  <div className="pt-2.5 border-t border-white/10 text-[11px] text-slate-300 space-y-1">
                    <div className="flex items-center justify-between">
                      <span>متوسط إنتاجية يوم العمل الفعلي:</span>
                      <strong className="font-mono text-white tabular-nums">
                        {promoterKpiReport.avgDailySalesPerPromoter.toLocaleString('ar-EG')} ج.م / يوم
                      </strong>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>الأعلى مبيعات بالفترة:</span>
                      <strong className="text-amber-300 truncate max-w-[165px]">
                        {promoterKpiReport.topPerformerBySales
                          ? `${promoterKpiReport.topPerformerBySales.promoter.promoterName} (${promoterKpiReport.topPerformerBySales.evalData.actualSales.toLocaleString('ar-EG')} ج.م)`
                          : '—'}
                      </strong>
                    </div>
                  </div>
                </div>
              </div>

              {/* 2. لوحة المقارنة البصرية: المبيعات المحققة مقابل المستهدفة + مؤشرات الحضور وأسلوب البيع لكل بروموتر */}
              <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
                {/* الرسم المقارن للمبيعات المحققة مقابل المستهدفة لكل بروموتر */}
                <div className="xl:col-span-2 bg-white border border-slate-200 rounded-xl p-5 shadow-2xs space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
                    <div>
                      <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                        <BarChart3 className="w-4 h-4 text-emerald-700" />
                        <span>
                          مقارنة المبيعات المحققة والمستهدفة لكل بروموتر دائم (
                          {ppReportScope === 'ytd_annual'
                            ? `إجمالي السنة ${selectedYear}`
                            : `شهر ${ARABIC_MONTHS.find(m => m.num === selectedEvaluationMonth)?.name} ${selectedYear}`}
                          )
                        </span>
                      </h4>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        مقارنة مباشرة بين المستهدف البيعي المعتمد والمبيعات الفعلية المحققة وصافي الفارق المالي لكل بروموتر
                      </p>
                    </div>

                    <div className="flex items-center gap-3 text-[11px] text-slate-600 shrink-0">
                      <span className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-xs bg-slate-300 inline-block" />
                        المبيعات المستهدفة
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600 inline-block" />
                        محقق (≥100%)
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-xs bg-blue-600 inline-block" />
                        محقق (&lt;100%)
                      </span>
                    </div>
                  </div>

                  <div className="space-y-3.5">
                    {promoterKpiReport.rows.map((row) => {
                      const maxRef = Math.max(
                        1,
                        ...promoterKpiReport.rows.map(r => Math.max(r.evalData.targetSales, r.evalData.actualSales))
                      );
                      const targetWidthPct = Math.min(100, Math.round((row.evalData.targetSales / maxRef) * 100));
                      const actualWidthPct = Math.min(100, Math.round((row.evalData.actualSales / maxRef) * 100));
                      const isSurplus = row.salesVariance >= 0;

                      return (
                        <div
                          key={row.promoter.id}
                          className="p-3 rounded-xl border border-slate-200/90 bg-slate-50/50 hover:bg-slate-50 transition-colors space-y-2"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs">
                            <div>
                              <span className="font-bold text-slate-900">{row.promoter.promoterName}</span>
                              <span className="text-slate-400 mx-1.5">·</span>
                              <span className="font-semibold text-blue-700">{row.promoter.companyName}</span>
                              <span className="text-slate-400 mx-1.5">·</span>
                              <span className="text-slate-600">{row.promoter.branchName}</span>
                            </div>

                            <div className="flex items-center gap-3 font-mono text-xs tabular-nums">
                              <span className="text-slate-600">
                                المستهدف: <strong>{row.evalData.targetSales.toLocaleString('ar-EG')}</strong>
                              </span>
                              <span className="text-slate-900">
                                المحقق: <strong className="text-emerald-800">{row.evalData.actualSales.toLocaleString('ar-EG')} ج.م</strong>
                              </span>
                              <span
                                className={`font-bold ${
                                  isSurplus ? 'text-emerald-700' : 'text-amber-700'
                                }`}
                              >
                                ({isSurplus ? '+' : ''}{row.salesVariance.toLocaleString('ar-EG')} ج.م · %{row.salesAchievementPct})
                              </span>
                            </div>
                          </div>

                          {/* أشرطة المقارنة المزدوجة (المستهدف مقابل المحقق) */}
                          <div className="space-y-1.5">
                            <div className="flex items-center gap-2">
                              <span className="text-[10px] text-slate-500 w-14 shrink-0">المستهدف</span>
                              <div className="flex-1 bg-slate-200/70 h-2 rounded-full overflow-hidden">
                                <div
                                  className="bg-slate-400 h-full rounded-full transition-all"
                                  style={{ width: `${targetWidthPct}%` }}
                                />
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="text-[10px] font-bold text-slate-700 w-14 shrink-0">المحقق</span>
                              <div className="flex-1 bg-slate-200/70 h-2.5 rounded-full overflow-hidden">
                                <div
                                  className={`h-full rounded-full transition-all ${
                                    row.salesAchievementPct >= 100 ? 'bg-emerald-600' : 'bg-blue-600'
                                  }`}
                                  style={{ width: `${actualWidthPct}%` }}
                                />
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* تحليل مؤشر الحضور وجودة أسلوب البيع والملاحظات الإشرافية */}
                <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-2xs flex flex-col justify-between space-y-4">
                  <div className="space-y-4">
                    <div className="pb-3 border-b border-slate-100">
                      <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                        <Award className="w-4 h-4 text-indigo-700" />
                        <span>تحليل مؤشري الحضور وجودة أسلوب البيع</span>
                      </h4>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        مقارنة نسبة الالتزام بالحضور ودرجة أسلوب البيع لكل بروموتر
                      </p>
                    </div>

                    <div className="space-y-3">
                      {promoterKpiReport.rows.map((row) => (
                        <div
                          key={row.promoter.id}
                          className="p-2.5 rounded-lg border border-slate-200/80 bg-slate-50/40 space-y-1.5 text-xs"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-slate-900 truncate">
                              {row.promoter.promoterName}
                              <span className="text-slate-400 font-normal mx-1">·</span>
                              <span className="text-[11px] text-blue-700 font-semibold">{row.promoter.companyName}</span>
                            </span>
                            <span className="font-mono text-[11px] font-bold text-slate-700">
                              KPI مركب: %{row.compositeKpiScore}
                            </span>
                          </div>

                          <div className="grid grid-cols-2 gap-2 pt-0.5">
                            {/* نسبة الحضور */}
                            <div>
                              <div className="flex items-center justify-between text-[10px] text-slate-600 mb-0.5">
                                <span>الحضور ({row.evalData.attendedDays}/{row.evalData.scheduledDays} يوم)</span>
                                <strong className="font-mono text-blue-800">%{row.evalData.attendanceCommitment}</strong>
                              </div>
                              <div className="w-full bg-slate-200 h-1.5 rounded-full overflow-hidden">
                                <div
                                  className="bg-blue-600 h-full rounded-full"
                                  style={{ width: `${Math.min(100, row.evalData.attendanceCommitment)}%` }}
                                />
                              </div>
                            </div>

                            {/* جودة أسلوب البيع */}
                            <div>
                              <div className="flex items-center justify-between text-[10px] text-slate-600 mb-0.5">
                                <span>أسلوب البيع ({row.evalData.salesStyleRating})</span>
                                <strong className="font-mono text-indigo-800">{row.evalData.salesStyleScore}/100</strong>
                              </div>
                              <div className="w-full bg-slate-200 h-1.5 rounded-full overflow-hidden">
                                <div
                                  className="bg-indigo-600 h-full rounded-full"
                                  style={{ width: `${Math.min(100, row.evalData.salesStyleScore)}%` }}
                                />
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* ملخص توزيع تقديرات أسلوب البيع */}
                  <div className="p-3 rounded-xl bg-indigo-50/70 border border-indigo-100 text-xs space-y-1.5">
                    <span className="font-bold text-indigo-950 block">
                      ملخص جودة أسلوب البيع للفترة المحددة:
                    </span>
                    <div className="grid grid-cols-2 gap-2 text-[11px] text-indigo-900">
                      <div>
                        تقدير ممتاز (≥90%): <strong className="font-mono">{promoterKpiReport.ratingCounts.excellent} بروموترز</strong>
                      </div>
                      <div>
                        تقدير جيد جداً (82-89%): <strong className="font-mono">{promoterKpiReport.ratingCounts.veryGood} بروموترز</strong>
                      </div>
                      <div>
                        تقدير جيد (72-81%): <strong className="font-mono">{promoterKpiReport.ratingCounts.good} بروموترز</strong>
                      </div>
                      <div>
                        يحتاج تطوير (&lt;72%): <strong className="font-mono">{promoterKpiReport.ratingCounts.needsImprovement} بروموترز</strong>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* 3. منحنى تطور أداء البروموترز الدائمين على مدار الـ 12 شهراً (12-Month KPI Trend) */}
              <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-2xs space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
                  <div>
                    <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <TrendingUp className="w-4 h-4 text-blue-700" />
                      <span>منحنى تطور التقارير الشهرية للبروموترز الدائمين على مدار الـ 12 شهراً ({selectedYear})</span>
                    </h4>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      انقر على أي شهر لعرض تقرير مؤشرات الأداء (KPIs) التفصيلي الخاص به ومقارنة المبيعات المحققة بالمستهدفة
                    </p>
                  </div>
                  <span className="text-xs font-mono text-slate-500">
                    إجمالي مستهدف السنة: {annualTotals.permanentAnnualTarget.toLocaleString('ar-EG')} ج.م · المحقق: {annualTotals.permanentAnnualActual.toLocaleString('ar-EG')} ج.م
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-12 gap-2.5">
                  {promoterAnnualKpiSeries.map((mItem) => {
                    const maxMonthSales = Math.max(
                      1,
                      ...promoterAnnualKpiSeries.map(x => Math.max(x.monthTarget, x.monthActual))
                    );
                    const targetHeightPct = Math.max(12, Math.round((mItem.monthTarget / maxMonthSales) * 100));
                    const actualHeightPct = Math.max(12, Math.round((mItem.monthActual / maxMonthSales) * 100));
                    const isSelected = ppReportScope === 'single_month' && selectedEvaluationMonth === mItem.month;

                    return (
                      <div
                        key={mItem.month}
                        onClick={() => {
                          setPpReportScope('single_month');
                          setSelectedEvaluationMonth(mItem.month);
                        }}
                        className={`p-2.5 rounded-xl border cursor-pointer transition-all flex flex-col justify-between ${
                          isSelected
                            ? 'border-blue-700 bg-blue-50/50 ring-1 ring-blue-700'
                            : 'border-slate-200 hover:border-slate-300 bg-slate-50/40'
                        }`}
                      >
                        <div className="flex items-center justify-between text-[11px] mb-2">
                          <span className="font-bold text-slate-900">{mItem.monthName}</span>
                          <span
                            className={`font-mono text-[10px] font-bold ${
                              mItem.achievementPct >= 100 ? 'text-emerald-700' : 'text-blue-700'
                            }`}
                          >
                            %{mItem.achievementPct}
                          </span>
                        </div>

                        {/* أعمدة المقارنة بين المستهدف والمحقق */}
                        <div className="h-20 flex items-end justify-center gap-2 py-1 border-b border-slate-200/80">
                          <div className="w-3.5 bg-slate-200 rounded-t flex flex-col justify-end h-full overflow-hidden" title={`المستهدف: ${mItem.monthTarget.toLocaleString('ar-EG')} ج.م`}>
                            <div
                              className="w-full bg-slate-400 rounded-t transition-all"
                              style={{ height: `${targetHeightPct}%` }}
                            />
                          </div>
                          <div className="w-3.5 bg-slate-200 rounded-t flex flex-col justify-end h-full overflow-hidden" title={`المحقق: ${mItem.monthActual.toLocaleString('ar-EG')} ج.م`}>
                            <div
                              className={`w-full rounded-t transition-all ${
                                mItem.achievementPct >= 100 ? 'bg-emerald-600' : 'bg-blue-600'
                              }`}
                              style={{ height: `${actualHeightPct}%` }}
                            />
                          </div>
                        </div>

                        <div className="mt-2 space-y-0.5 text-[10px] font-mono tabular-nums">
                          <div className="flex items-center justify-between text-slate-700">
                            <span>المحقق:</span>
                            <strong className="text-slate-900">{Math.round(mItem.monthActual / 1000)}k</strong>
                          </div>
                          <div className="flex items-center justify-between text-slate-500">
                            <span>حضور:</span>
                            <strong className="text-blue-700">%{mItem.avgAttendance}</strong>
                          </div>
                          <div className="flex items-center justify-between text-slate-500">
                            <span>أسلوب:</span>
                            <strong className="text-indigo-700">{mItem.avgStyle}%</strong>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 4. جدول التقرير الشهري التفصيلي لمؤشرات قياس الأداء (Monthly KPI Matrix Table) */}
              <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-2xs space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
                  <div>
                    <h4 className="text-sm font-bold text-slate-900">
                      سجل التقارير الشهرية ومصفوفة مؤشرات الأداء (KPIs) —{' '}
                      {ppReportScope === 'ytd_annual'
                        ? `التقرير السنوي التراكمي (${selectedYear})`
                        : `تقرير شهر ${ARABIC_MONTHS.find(m => m.num === selectedEvaluationMonth)?.name} ${selectedYear}`}
                    </h4>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      يمكنك تعديل أيام الحضور، نسبة الالتزام، درجة وتقدير أسلوب البيع، والمبيعات المحققة والمستهدفة مباشرة من الجدول
                    </p>
                  </div>

                  {ppReportScope === 'ytd_annual' && (
                    <span className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-lg font-semibold">
                      لتعديل القيم شهرياً، اختر أحد الشهور (يناير – ديسمبر) من الشريط العلوي
                    </span>
                  )}
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-right border-collapse">
                    <thead>
                      <tr className="bg-slate-900 text-white">
                        <th className="py-2.5 px-3 font-bold rounded-tr-lg">البروموتر الدائم والشركة</th>
                        <th className="py-2.5 px-3 font-bold">الفرع وأيام التواجد</th>
                        <th className="py-2.5 px-3 font-bold text-center">أيام الحضور / المجدول</th>
                        <th className="py-2.5 px-3 font-bold text-center">KPI 1: نسبة الحضور</th>
                        <th className="py-2.5 px-3 font-bold text-center">KPI 2: جودة أسلوب البيع</th>
                        <th className="py-2.5 px-3 font-bold text-center">المبيعات المستهدفة</th>
                        <th className="py-2.5 px-3 font-bold text-center">المبيعات المحققة</th>
                        <th className="py-2.5 px-3 font-bold text-center">KPI 3: الفارق والتحقيق</th>
                        <th className="py-2.5 px-3 font-bold text-center rounded-tl-lg">مؤشر الكفاءة الكلي</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {promoterKpiReport.rows.length === 0 ? (
                        <tr>
                          <td colSpan={9} className="py-10 text-center text-slate-500">
                            <div className="flex flex-col items-center justify-center gap-2">
                              <UserCheck className="w-8 h-8 text-slate-300" />
                              <span className="font-bold text-slate-700">
                                لا يوجد بروموترز دائمون مسجلون في جدول سنة {selectedYear} حالياً
                              </span>
                              <span className="text-[11px] text-slate-400">
                                يمكنك إضافة بروموتر دائم جديد لسنة {selectedYear} أو ترحيل جدول سنة {selectedYear - 1} بضغطة واحدة
                              </span>
                              <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
                                <button
                                  onClick={() => openAddPermanentModal(selectedYear)}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-lg shadow-xs cursor-pointer"
                                >
                                  <Plus className="w-4 h-4" />
                                  <span>إضافة بروموتر دائم لسنة {selectedYear}</span>
                                </button>
                                {selectedYear >= 2027 && (
                                  <button
                                    type="button"
                                    onClick={() => copyAllPromotersToYear(selectedYear - 1, selectedYear)}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-amber-950 bg-amber-100 hover:bg-amber-200 border border-amber-300 rounded-lg cursor-pointer"
                                  >
                                    <Copy className="w-3.5 h-3.5" />
                                    <span>نسخ جدول بروموترز {selectedYear - 1} إلى {selectedYear}</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          </td>
                        </tr>
                      ) : (
                        promoterKpiReport.rows.map((row) => {
                        const pp = row.promoter;
                        const ev = row.evalData;
                        const isEditable = ppReportScope === 'single_month';

                        return (
                          <tr key={pp.id} className="hover:bg-slate-50 transition-colors">
                            <td className="py-3 px-3">
                              <div className="font-bold text-slate-900">{pp.promoterName}</div>
                              <div className="text-[11px] text-slate-500">
                                <span className="text-blue-700 font-semibold">{pp.companyName}</span> · {pp.productLine}
                              </div>
                            </td>

                            <td className="py-3 px-3">
                              <div className="font-semibold text-slate-800">{pp.branchName}</div>
                              <div className="text-[10px] text-slate-500">
                                {pp.assignedDays.join(' · ')} ({pp.shiftHours})
                              </div>
                            </td>

                            {/* أيام الحضور / المجدول */}
                            <td className="py-3 px-3 text-center font-mono tabular-nums">
                              {isEditable ? (
                                <div className="inline-flex items-center gap-1">
                                  <input
                                    type="number"
                                    min={0}
                                    max={31}
                                    value={ev.attendedDays}
                                    onChange={(e) => {
                                      const newAttended = Number(e.target.value);
                                      const sched = ev.scheduledDays || 16;
                                      const computedPct = Math.min(100, Math.round((newAttended / sched) * 100));
                                      updatePromoterMonthlyEvaluation(pp.id, selectedEvaluationMonth, {
                                        attendedDays: newAttended,
                                        attendanceCommitment: computedPct
                                      });
                                    }}
                                    className="w-14 border border-slate-300 rounded px-1.5 py-1 text-center font-bold text-slate-900 bg-white"
                                  />
                                  <span className="text-slate-400">/</span>
                                  <span className="text-slate-600">{ev.scheduledDays}</span>
                                </div>
                              ) : (
                                <span className="font-bold text-slate-800">
                                  {ev.attendedDays} / {ev.scheduledDays} يوم
                                </span>
                              )}
                            </td>

                            {/* KPI 1: نسبة الحضور */}
                            <td className="py-3 px-3 text-center font-mono tabular-nums">
                              {isEditable ? (
                                <div className="inline-flex items-center gap-1">
                                  <input
                                    type="number"
                                    min={0}
                                    max={100}
                                    value={ev.attendanceCommitment}
                                    onChange={(e) =>
                                      updatePromoterMonthlyEvaluation(pp.id, selectedEvaluationMonth, {
                                        attendanceCommitment: Number(e.target.value)
                                      })
                                    }
                                    className="w-14 border border-slate-300 rounded px-1.5 py-1 text-center font-bold text-blue-800 bg-white"
                                  />
                                  <span className="text-slate-500">%</span>
                                </div>
                              ) : (
                                <span className="font-bold text-blue-800">%{ev.attendanceCommitment}</span>
                              )}
                            </td>

                            {/* KPI 2: جودة أسلوب البيع */}
                            <td className="py-3 px-3 text-center">
                              {isEditable ? (
                                <div className="flex flex-col items-center gap-1">
                                  <div className="inline-flex items-center gap-1 font-mono">
                                    <input
                                      type="number"
                                      min={0}
                                      max={100}
                                      value={ev.salesStyleScore}
                                      onChange={(e) => {
                                        const score = Number(e.target.value);
                                        const autoRating: PromoterMonthlyEvaluation['salesStyleRating'] =
                                          score >= 90
                                            ? 'ممتاز'
                                            : score >= 82
                                            ? 'جيد جداً'
                                            : score >= 72
                                            ? 'جيد'
                                            : 'يحتاج تطوير';
                                        updatePromoterMonthlyEvaluation(pp.id, selectedEvaluationMonth, {
                                          salesStyleScore: score,
                                          salesStyleRating: autoRating
                                        });
                                      }}
                                      className="w-14 border border-slate-300 rounded px-1.5 py-1 text-center font-bold text-indigo-800 bg-white"
                                    />
                                    <span className="text-[10px] text-slate-500">/100</span>
                                  </div>
                                  <select
                                    value={ev.salesStyleRating}
                                    onChange={(e) =>
                                      updatePromoterMonthlyEvaluation(pp.id, selectedEvaluationMonth, {
                                        salesStyleRating: e.target.value as PromoterMonthlyEvaluation['salesStyleRating']
                                      })
                                    }
                                    className="border border-slate-200 rounded px-1.5 py-0.5 text-[10px] font-bold text-indigo-900 bg-indigo-50"
                                  >
                                    <option value="ممتاز">ممتاز</option>
                                    <option value="جيد جداً">جيد جداً</option>
                                    <option value="جيد">جيد</option>
                                    <option value="يحتاج تطوير">يحتاج تطوير</option>
                                  </select>
                                </div>
                              ) : (
                                <div className="font-mono">
                                  <strong className="text-indigo-800">{ev.salesStyleScore}/100</strong>
                                  <span className="block text-[10px] text-slate-500">{ev.salesStyleRating}</span>
                                </div>
                              )}
                            </td>

                            {/* المبيعات المستهدفة */}
                            <td className="py-3 px-3 text-center font-mono tabular-nums">
                              {isEditable ? (
                                <input
                                  type="number"
                                  value={ev.targetSales}
                                  onChange={(e) =>
                                    updatePromoterMonthlyEvaluation(pp.id, selectedEvaluationMonth, {
                                      targetSales: Number(e.target.value)
                                    })
                                  }
                                  className="w-24 border border-slate-300 rounded px-2 py-1 text-center font-bold text-slate-700 bg-white"
                                />
                              ) : (
                                <span className="font-semibold text-slate-700">
                                  {ev.targetSales.toLocaleString('ar-EG')} ج.م
                                </span>
                              )}
                            </td>

                            {/* المبيعات المحققة */}
                            <td className="py-3 px-3 text-center font-mono tabular-nums">
                              {isEditable ? (
                                <input
                                  type="number"
                                  value={ev.actualSales}
                                  onChange={(e) =>
                                    updatePromoterMonthlyEvaluation(pp.id, selectedEvaluationMonth, {
                                      actualSales: Number(e.target.value),
                                      evaluationStatus: 'evaluated'
                                    })
                                  }
                                  className="w-24 border border-slate-300 rounded px-2 py-1 text-center font-bold text-emerald-800 bg-white"
                                />
                              ) : (
                                <span className="font-bold text-emerald-800">
                                  {ev.actualSales.toLocaleString('ar-EG')} ج.م
                                </span>
                              )}
                            </td>

                            {/* KPI 3: الفارق ونسبة التحقيق */}
                            <td className="py-3 px-3 text-center font-mono tabular-nums">
                              <div
                                className={`font-bold ${
                                  row.salesVariance >= 0 ? 'text-emerald-700' : 'text-red-600'
                                }`}
                              >
                                {row.salesVariance >= 0 ? '+' : ''}
                                {row.salesVariance.toLocaleString('ar-EG')} ج.م
                              </div>
                              <div className="text-[10px] text-slate-500">
                                تحقيق %{row.salesAchievementPct}
                              </div>
                            </td>

                            {/* مؤشر الكفاءة المركب */}
                            <td className="py-3 px-3 text-center font-mono tabular-nums">
                              <span
                                className={`inline-block font-extrabold text-xs px-2 py-1 rounded ${
                                  row.compositeKpiScore >= 95
                                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                    : row.compositeKpiScore >= 85
                                    ? 'bg-blue-50 text-blue-800 border border-blue-200'
                                    : 'bg-amber-50 text-amber-800 border border-amber-200'
                                }`}
                              >
                                %{row.compositeKpiScore}
                              </span>
                            </td>
                          </tr>
                        );
                      })
                    )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ===================================================================== */}
          {/* ثانياً: الجدول السنوي لتوزيع أيام الأسبوع وبطاقات التقييم التفصيلية     */}
          {/* ===================================================================== */}
          {(ppSubView === 'all' || ppSubView === 'schedule_cards') && (
            <div className="space-y-6">
              {/* مصفوفة توزيع أيام الأسبوع للبروموتر الدائم */}
              <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-2xs">
                <h4 className="text-xs font-bold text-slate-900 mb-3 flex items-center gap-1.5">
                  <CalendarDays className="w-4 h-4 text-blue-700" />
                  <span>خريطة توزيع البروموتر الدائم على أيام الأسبوع (الجدول السنوي المعتمد {selectedYear})</span>
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
                  {WEEK_DAYS.map(day => {
                    const promotersOnDay = permanentPromoters.filter(pp => pp.assignedDays.includes(day));
                    return (
                      <div key={day} className="border border-slate-200 rounded-lg p-2.5 bg-slate-50/70">
                        <div className="flex items-center justify-between pb-1.5 mb-2 border-b border-slate-200">
                          <span className="text-xs font-bold text-slate-900">{day}</span>
                          <span className="text-blue-800 text-[10px] font-mono font-bold">
                            {promotersOnDay.length} فروع
                          </span>
                        </div>
                        <div className="space-y-1.5">
                          {promotersOnDay.map(pp => (
                            <div
                              key={pp.id}
                              onClick={() => openEditPermanentModal(pp)}
                              className="p-1.5 rounded bg-white border border-slate-200/90 hover:border-blue-400 cursor-pointer text-[10px] transition-colors"
                            >
                              <span className="font-bold text-slate-900 block truncate">{pp.promoterName}</span>
                              <span className="text-blue-700 font-semibold block truncate">{pp.companyName}</span>
                              <span className="text-slate-500 block truncate">{pp.branchName}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* بطاقات المتابعة الشهرية للبروموتر الدائم (الالتزام بالحضور + أسلوب البيع + حجم المبيعات) */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {filteredPermanentPromoters.length === 0 ? (
                  <div className="col-span-full bg-white border border-dashed border-blue-200 rounded-xl p-8 text-center">
                    <UserCheck className="w-10 h-10 text-blue-300 mx-auto mb-2" />
                    <h4 className="text-sm font-bold text-slate-800">
                      لا توجد بطاقات متابعة للبروموترز الدائمين في سنة {selectedYear} حالياً
                    </h4>
                    <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                      يمكنك جدولة أول بروموتر دائم لسنة {selectedYear} أو نسخ جدول سنة {selectedYear - 1} بالكامل بضغطة واحدة.
                    </p>
                    <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                      <button
                        onClick={() => openAddPermanentModal(selectedYear)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-lg shadow-xs cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                        <span>إضافة بروموتر دائم لسنة {selectedYear}</span>
                      </button>
                      {selectedYear >= 2027 && (
                        <button
                          type="button"
                          onClick={() => copyAllPromotersToYear(selectedYear - 1, selectedYear)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-amber-950 bg-amber-100 hover:bg-amber-200 border border-amber-300 rounded-lg cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          <span>ترحيل بروموترز {selectedYear - 1} إلى {selectedYear}</span>
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  filteredPermanentPromoters.map(pp => {
                  const monthEval: PromoterMonthlyEvaluation = pp.monthlyEvaluations[selectedEvaluationMonth] || {
                    month: selectedEvaluationMonth,
                    scheduledDays: pp.assignedDays.length * 4,
                    attendedDays: pp.assignedDays.length * 4,
                    attendanceCommitment: 95,
                    salesStyleScore: 90,
                    salesStyleRating: 'ممتاز',
                    salesStyleNotes: '',
                    targetSales: pp.monthlyTargetSales,
                    actualSales: 0,
                    evaluationStatus: 'pending'
                  };
                  const salesAchievementPct = monthEval.targetSales > 0
                    ? Math.round((monthEval.actualSales / monthEval.targetSales) * 100)
                    : 0;
                  const salesVariance = monthEval.actualSales - monthEval.targetSales;
                  const monthName = ARABIC_MONTHS.find(m => m.num === selectedEvaluationMonth)?.name || '';

                  return (
                    <div
                      key={pp.id}
                      className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs flex flex-col justify-between space-y-4"
                    >
                      <div>
                        {/* رأس بطاقة البروموتر الدائم */}
                        <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-100">
                          <div>
                            <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                              <span className="font-bold text-blue-700">بروموتر دائم · جدول {pp.year}</span>
                              <span>·</span>
                              <span className="font-mono">آخر تحديث سنوي: {pp.lastAnnualUpdate}</span>
                            </div>
                            <h4 className="text-sm font-bold text-slate-900 mt-1">
                              {pp.promoterName} — <span className="text-blue-700">{pp.companyName}</span>
                            </h4>
                            <p className="text-xs text-slate-600 mt-0.5">
                              الفرع: <strong>{pp.branchName}</strong> · خط المنتجات: {pp.productLine}
                            </p>
                          </div>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => duplicatePromoterToYear(pp, (pp.year || 2026) + 1)}
                              className="px-2 py-1 text-[10px] font-bold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg transition-colors cursor-pointer"
                              title={`نسخ جدول هذا البروموتر إلى سنة ${(pp.year || 2026) + 1}`}
                            >
                              نسخ لـ {(pp.year || 2026) + 1}
                            </button>
                            <button
                              onClick={() => openEditPermanentModal(pp)}
                              className="p-1.5 text-slate-500 hover:text-blue-700 hover:bg-blue-50 rounded-lg transition-colors"
                              title="تعديل الجدول السنوي (السنة / الشركة / الفرع / أيام الأسبوع)"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => deletePermanentPromoter(pp.id)}
                              className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                              title="حذف من الجدول السنوي"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        {/* أيام الأسبوع المحددة بالجدول السنوي */}
                        <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs">
                          <span className="text-slate-500 font-semibold ml-1">أيام التواجد الأسبوعية ({pp.shiftHours}):</span>
                          {WEEK_DAYS.map(d => {
                            const isAssigned = pp.assignedDays.includes(d);
                            return (
                              <span
                                key={d}
                                className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                                  isAssigned
                                    ? 'bg-slate-900 text-white'
                                    : 'bg-slate-100 text-slate-400 line-through'
                                }`}
                              >
                                {d}
                              </span>
                            );
                          })}
                        </div>

                        {/* لوحة المتابعة الشهرية الثلاثية (شهر محدد) */}
                        <div className="mt-4 bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-3">
                          <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                            <span className="text-xs font-bold text-slate-900">
                              تقرير وتقييم شهر {monthName} {selectedYear} (قابل للتعديل المباشر):
                            </span>
                            <span className={`text-[11px] font-mono font-bold ${
                              salesAchievementPct >= 100
                                ? 'text-emerald-700'
                                : 'text-blue-700'
                            }`}>
                              تحقيق المبيعات %{salesAchievementPct} ({salesVariance >= 0 ? '+' : ''}{salesVariance.toLocaleString('ar-EG')} ج.م)
                            </span>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                            {/* 1. الالتزام بالحضور */}
                            <div className="bg-white p-2.5 rounded-lg border border-slate-200 space-y-1.5">
                              <span className="text-[11px] font-bold text-slate-700 block">
                                1. الالتزام بالحضور (%)
                              </span>
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="number"
                                  min={0}
                                  max={100}
                                  value={monthEval.attendanceCommitment}
                                  onChange={(e) =>
                                    updatePromoterMonthlyEvaluation(pp.id, selectedEvaluationMonth, {
                                      attendanceCommitment: Number(e.target.value)
                                    })
                                  }
                                  className="w-16 border border-slate-300 rounded px-2 py-1 font-mono font-bold text-emerald-800 text-center"
                                />
                                <span className="font-mono font-bold text-slate-600">%</span>
                              </div>
                              <span className="text-[10px] text-slate-500 block font-mono">
                                حضور {monthEval.attendedDays} من {monthEval.scheduledDays} يوم عمل
                              </span>
                            </div>

                            {/* 2. أسلوب البيع */}
                            <div className="bg-white p-2.5 rounded-lg border border-slate-200 space-y-1.5">
                              <div className="flex items-center justify-between">
                                <span className="text-[11px] font-bold text-slate-700">2. أسلوب البيع</span>
                                <span className="text-[10px] font-bold text-indigo-700">
                                  {monthEval.salesStyleRating}
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="number"
                                  min={0}
                                  max={100}
                                  value={monthEval.salesStyleScore}
                                  onChange={(e) =>
                                    updatePromoterMonthlyEvaluation(pp.id, selectedEvaluationMonth, {
                                      salesStyleScore: Number(e.target.value)
                                    })
                                  }
                                  className="w-16 border border-slate-300 rounded px-2 py-1 font-mono font-bold text-blue-800 text-center"
                                />
                                <span className="text-[10px] text-slate-500">درجة التقييم / 100</span>
                              </div>
                            </div>

                            {/* 3. حجم المبيعات */}
                            <div className="bg-white p-2.5 rounded-lg border border-slate-200 space-y-1.5">
                              <span className="text-[11px] font-bold text-slate-700 block">
                                3. حجم المبيعات (ج.م)
                              </span>
                              <input
                                type="number"
                                value={monthEval.actualSales}
                                onChange={(e) =>
                                  updatePromoterMonthlyEvaluation(pp.id, selectedEvaluationMonth, {
                                    actualSales: Number(e.target.value),
                                    evaluationStatus: 'evaluated'
                                  })
                                }
                                className="w-full border border-slate-300 rounded px-2 py-1 font-mono font-bold text-emerald-900"
                              />
                              <span className="text-[10px] text-slate-500 block font-mono">
                                المستهدف: {monthEval.targetSales.toLocaleString('ar-EG')} ج.م
                              </span>
                            </div>
                          </div>

                          {/* ملاحظات أسلوب البيع */}
                          <div>
                            <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                              تقييم وملاحظات أسلوب البيع والتعامل مع العملاء لشهر {monthName}:
                            </label>
                            <input
                              type="text"
                              value={monthEval.salesStyleNotes}
                              onChange={(e) =>
                                updatePromoterMonthlyEvaluation(pp.id, selectedEvaluationMonth, {
                                  salesStyleNotes: e.target.value
                                })
                              }
                              placeholder="أدخل ملاحظات المشرف عن أسلوب البيع والالتزام..."
                              className="w-full border border-slate-300 bg-white rounded-lg px-2.5 py-1.5 text-xs"
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* القسم الثالث: إيفينتات الفروع الداخلية (Indoor) وحجز يوم 22 والعروض     */}
      {/* ===================================================================== */}
      {activeSection === 'indoor_events' && (
        <div className="space-y-6">
          {/* لافتة قاعدة الحجز ابتداءً من يوم 22 من الشهر السابق */}
          <div className="bg-gradient-to-r from-emerald-950 via-teal-950 to-slate-900 text-white rounded-xl p-5 shadow-sm">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 text-[11px] font-bold px-2.5 py-0.5 rounded-full">
                    القسم الثاني من الإيفينتات الداخلية: إيفينتات الفروع الترويجية (Indoor)
                  </span>
                  <span className="bg-amber-500/20 text-amber-300 border border-amber-400/30 text-[11px] font-bold px-2.5 py-0.5 rounded-full">
                    يُفتح الحجز للشركات ابتداءً من يوم 22 من الشهر السابق
                  </span>
                </div>
                <h3 className="text-base font-bold text-white mt-1">
                  حجوزات إيفينتات Indoor للعروض والحملات الترويجية داخل الصيدليات
                </h3>
                <p className="text-xs text-emerald-100/90 max-w-3xl leading-relaxed">
                  يتم حجز إيفينتات الـ Indoor من قبل الشركات الراعية <strong>ابتداءً من يوم 22 من الشهر الذي يسبقه</strong>، ويشترط أن تتضمن الفعالية <strong>عروضاً ترويجية وخصومات أو حملات هدايا فورية</strong> لعملاء الفرع.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleCopyExternalLink('indoor')}
                  className="flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-bold text-emerald-200 bg-white/10 hover:bg-white/20 border border-emerald-400/30 rounded-lg transition-colors"
                >
                  {copiedLinkType === 'indoor' ? (
                    <>
                      <Check className="w-4 h-4 text-emerald-300" />
                      <span>تم نسخ لينك حجز Indoor</span>
                    </>
                  ) : (
                    <>
                      <Link2 className="w-4 h-4" />
                      <span>نسخ لينك حجز خارجي (Indoor)</span>
                    </>
                  )}
                </button>

                <button
                  onClick={() => openAddEventModal('internal_branch', 11)}
                  className="flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold text-slate-950 bg-emerald-400 hover:bg-emerald-300 rounded-lg transition-colors shrink-0 shadow-xs"
                >
                  <Plus className="w-4 h-4" />
                  <span>تسجيل حجز إيفينت Indoor جديد</span>
                </button>
              </div>
            </div>
          </div>

          {/* شريط البحث والتبديل بين التجميع باسم الشركة الحاجزة والعرض الفردي */}
          <div className="bg-white rounded-xl border border-slate-200 p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={indoorRequestSearch}
                onChange={e => setIndoorRequestSearch(e.target.value)}
                placeholder="ابحث باسم الشركة الحاجزة أو رقم الطلب (TAY-IN-...) أو الفرع..."
                className="w-full border border-slate-300 focus:border-emerald-600 rounded-lg pr-9 pl-3 py-2 text-xs font-semibold focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setIndoorViewMode('by_company')}
                  className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-all cursor-pointer ${
                    indoorViewMode === 'by_company'
                      ? 'bg-emerald-700 text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Building2 className="w-3.5 h-3.5" />
                  <span>تجميع باسم الشركة الحاجزة (موافقة أسهل)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIndoorViewMode('cards')}
                  className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                    indoorViewMode === 'cards'
                      ? 'bg-slate-900 text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  عرض فردي للبطاقات
                </button>
              </div>

              <div className="text-xs text-slate-500 font-semibold">
                المعروض:{' '}
                <strong className="font-mono text-emerald-800">{filteredIndoorEventsList.length}</strong> /{' '}
                <strong className="font-mono">{indoorEventsList.length}</strong>
              </div>
            </div>
          </div>

          {indoorViewMode === 'by_company' ? (
            <CompanyEventsGroupedPanel
              events={indoorEventsList}
              allEvents={rawEvents}
              accentTheme="emerald"
              externalSearchQuery={indoorRequestSearch}
              canManageEvents={canManageEvents}
              canPreliminaryApprove={canPreliminaryApprove}
              canFinalApprove={canFinalApprove}
              onPreliminaryApproveSingle={handlePreliminaryApproveWithConflictCheck}
              onFinalApproveSingle={finalApproveEvent}
              onBatchRespond={handleBatchRespondWithConflictCheck}
              onOpenReplyModal={openReplyModal}
              onOpenPromotersModal={setActivePromoterEventId}
              onOpenEditModal={openEditEventModal}
              onDeleteEvent={deleteEvent}
              emptyTitle="لا توجد إيفينتات Indoor مطابقة حالياً"
              emptySubtitle="يمكن للشركات حجز إيفينتات العروض والحملات الترويجية داخل الفروع ابتداءً من يوم 22 من الشهر السابق."
            />
          ) : (
          /* شبكة بطاقات إيفينتات Indoor */
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {filteredIndoorEventsList.length === 0 ? (
              <div className="col-span-full bg-white border border-dashed border-emerald-300 rounded-xl p-8 text-center">
                <Tag className="w-10 h-10 text-emerald-400 mx-auto mb-2" />
                <h4 className="text-sm font-bold text-slate-800">لا توجد إيفينتات Indoor مطابقة حالياً</h4>
                <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                  يمكن للشركات حجز إيفينتات العروض والحملات الترويجية داخل الفروع ابتداءً من يوم 22 من الشهر السابق.
                </p>
                <button
                  onClick={() => openAddEventModal('internal_branch', 11)}
                  className="mt-3 inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg shadow-xs"
                >
                  <Plus className="w-4 h-4" />
                  <span>تسجيل حجز إيفينت Indoor جديد</span>
                </button>
              </div>
            ) : (
              filteredIndoorEventsList.map(ev => {
              const progressPct = Math.min(
                100,
                Math.round((ev.actualSalesRevenue / (ev.targetSalesRevenue || 1)) * 100)
              );
              const ruleStatus = checkDay22RuleStatus(ev.bookingSubmittedDate, ev.startDate);
              const evMonthObj = ARABIC_MONTHS.find(m => m.num === getEventMonth(ev));

              return (
                <div
                  key={ev.id}
                  className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs flex flex-col justify-between hover:border-emerald-300 transition-all"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {ev.requestNumber && (
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(ev.requestNumber!);
                              setCopiedReqNumber(ev.requestNumber!);
                              setTimeout(() => setCopiedReqNumber(null), 2000);
                            }}
                            title="انقر لنسخ رقم الطلب المرجعي"
                            className="inline-flex items-center gap-1 bg-slate-900 hover:bg-slate-800 text-amber-300 font-mono text-[10px] font-extrabold px-2 py-0.5 rounded cursor-pointer"
                          >
                            <Hash className="w-3 h-3" />
                            <span>{ev.requestNumber}</span>
                            {copiedReqNumber === ev.requestNumber && (
                              <span className="text-emerald-300 mr-0.5">✓</span>
                            )}
                          </button>
                        )}
                        <span className="bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold px-2 py-0.5 rounded">
                          إيفينت Indoor · شهر {evMonthObj?.name}
                        </span>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                          ruleStatus.compliant
                            ? 'bg-blue-50 text-blue-800 border-blue-200'
                            : 'bg-amber-50 text-amber-800 border-amber-200'
                        }`}>
                          {ruleStatus.label}
                        </span>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                          ev.approvalStatus === 'approved'
                            ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                            : ev.approvalStatus === 'preliminary_approved'
                            ? 'bg-indigo-100 text-indigo-900 border-indigo-300'
                            : ev.approvalStatus === 'rejected'
                            ? 'bg-red-100 text-red-900 border-red-300'
                            : 'bg-amber-100 text-amber-900 border-amber-300'
                        }`}>
                          {ev.approvalStatus === 'approved'
                            ? 'معتمد نهائياً (الإدارة العليا)'
                            : ev.approvalStatus === 'preliminary_approved'
                            ? 'موافقة مبدئية (بانتظار الإدارة العليا)'
                            : ev.approvalStatus === 'rejected'
                            ? 'مرفوض / معتذر عنه'
                            : 'بانتظار الموافقة المبدئية'}
                        </span>
                      </div>

                      {canManageEvents && (
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => openEditEventModal(ev)}
                            className="p-1 text-slate-500 hover:text-blue-700 hover:bg-blue-50 rounded"
                            title="تعديل الفعالية والعرض الترويجي"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => deleteEvent(ev.id)}
                            className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded"
                            title="حذف الفعالية"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>

                    <h3 className="text-sm font-bold text-slate-900 leading-snug">{ev.title}</h3>

                    {/* صندوق العروض والحملة الترويجية المصاحبة لإيفينت Indoor */}
                    <div className="mt-2.5 bg-emerald-50/70 border border-emerald-200 rounded-lg p-2.5 text-xs space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-emerald-950 flex items-center gap-1">
                          <Tag className="w-3.5 h-3.5 text-emerald-700" />
                          العرض والحملة الترويجية:
                        </span>
                        {ev.discountPercentage !== undefined && (
                          <span className="bg-emerald-700 text-white text-[10px] font-mono font-bold px-2 py-0.5 rounded">
                            خصم وعروض حتى {ev.discountPercentage}%
                          </span>
                        )}
                      </div>
                      <p className="text-emerald-900 font-semibold">
                        {ev.promotionalOfferTitle || 'عروض ترويجية وهدايا فورية على منتجات الشركة داخل الفرع'}
                      </p>
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-2 text-xs bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                      <div className={ev.branchNames && ev.branchNames.length > 1 ? 'col-span-2' : ''}>
                        <span className="text-slate-400 block text-[10px]">
                          {ev.branchNames && ev.branchNames.length > 1
                            ? `الفروع المستضيفة (${ev.branchNames.length} فروع)`
                            : 'الفرع المستضيف'}
                        </span>
                        {ev.branchNames && ev.branchNames.length > 1 ? (
                          <div className="flex flex-wrap gap-1 mt-1">
                            {ev.branchNames.map((bName, idx) => (
                              <span
                                key={idx}
                                className="inline-flex items-center px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 border border-emerald-200 text-[11px] font-bold"
                              >
                                {bName}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="font-semibold text-slate-800 line-clamp-1">{ev.branchName}</span>
                        )}
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px]">الشركة الحاجزة</span>
                        <span className="font-semibold text-slate-800 line-clamp-1">{ev.companyName}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px]">تاريخ تنفيذ الفعالية</span>
                        <span className="font-mono text-slate-700">{ev.startDate} ← {ev.endDate}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px]">تاريخ حجز الشركة (قاعدة يوم 22)</span>
                        <span className="font-mono font-bold text-blue-800">{ev.bookingSubmittedDate || '2026-09-22'}</span>
                      </div>
                    </div>

                    {/* شريط المبيعات */}
                    <div className="mt-3 space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-500">المبيعات المحققة مقابل المستهدف:</span>
                        <span className="font-mono font-bold text-slate-900">
                          {ev.actualSalesRevenue.toLocaleString('ar-EG')} / {ev.targetSalesRevenue.toLocaleString('ar-EG')} ج.م (%{progressPct})
                        </span>
                      </div>
                      <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${progressPct >= 100 ? 'bg-emerald-600' : 'bg-blue-600'}`}
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>
                    </div>
                    {/* عرض رد الإدارة المسجل إن وجد */}
                    {ev.adminResponseNote && (
                      <div className="mt-3 p-2.5 rounded-lg bg-orange-50/80 border border-orange-200 text-xs space-y-0.5">
                        <div className="flex items-center justify-between text-[11px] font-extrabold text-orange-950">
                          <span className="flex items-center gap-1">
                            <MessageSquareText className="w-3.5 h-3.5 text-orange-600" />
                            <span>رد الإدارة المرسل لصاحب الطلب:</span>
                          </span>
                          {ev.adminRespondedAt && (
                            <span className="font-mono text-[10px] text-orange-700">{ev.adminRespondedAt}</span>
                          )}
                        </div>
                        <p className="text-slate-800 font-semibold">{ev.adminResponseNote}</p>
                      </div>
                    )}

                    {/* تنبيه تعارض حجز في نفس اليوم والفرع */}
                    {(!ev.approvalStatus || ev.approvalStatus === 'pending_approval') &&
                      (() => {
                        const cardConflicts = findIndoorConflictsForEvent(ev, rawEvents);
                        if (cardConflicts.length === 0) return null;
                        return (
                          <div className="mt-3 p-2.5 rounded-lg bg-rose-50 border border-rose-300 text-rose-950 text-xs space-y-1">
                            <div className="font-extrabold flex items-center gap-1.5 text-rose-800">
                              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                              <span>تحذير: الفرع واليوم تم الموافقة عليه مسبقاً لشركة أخرى!</span>
                            </div>
                            {cardConflicts.map((cf, cfIdx) => (
                              <div key={`${cf.existingEvent.id}-${cfIdx}`} className="text-[11px] font-semibold pr-5">
                                • محجوز لشركة{' '}
                                <strong className="font-extrabold text-rose-950 underline decoration-rose-400">
                                  {cf.existingEvent.companyName}
                                </strong>{' '}
                                ({cf.sharedBranchName} —{' '}
                                <span className="font-mono">
                                  {formatOverlapDateRangeAr(cf.overlapStart, cf.overlapEnd)}
                                </span>{' '}
                                ·{' '}
                                {cf.existingEvent.approvalStatus === 'approved'
                                  ? 'معتمد نهائياً'
                                  : 'موافقة مبدئية'}
                                )
                              </div>
                            ))}
                          </div>
                        );
                      })()}
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                    <button
                      onClick={() => setActivePromoterEventId(ev.id)}
                      className="flex items-center gap-1.5 text-xs font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 px-3 py-1.5 rounded-lg"
                    >
                      <Users className="w-3.5 h-3.5" />
                      <span>متابعة فريق البروموترز ({ev.promoters.length})</span>
                    </button>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {(canManageEvents || canPreliminaryApprove || canFinalApprove) && (
                        <button
                          type="button"
                          onClick={() => openReplyModal(ev)}
                          className="flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-extrabold text-orange-950 bg-amber-100 hover:bg-amber-200 border border-amber-300 rounded-lg cursor-pointer"
                        >
                          <MessageSquareText className="w-3.5 h-3.5 text-orange-700" />
                          <span>{ev.adminResponseNote ? 'تعديل الرد' : 'رد على الطلب'}</span>
                        </button>
                      )}
                      {canPreliminaryApprove &&
                        (!ev.approvalStatus || ev.approvalStatus === 'pending_approval') && (
                          <button
                            onClick={() => handlePreliminaryApproveWithConflictCheck(ev.id)}
                            className="px-2.5 py-1.5 text-[11px] font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer"
                          >
                            موافقة مبدئية (مدير التسويق)
                          </button>
                        )}
                      {canFinalApprove && ev.approvalStatus !== 'approved' && (
                        <button
                          onClick={() => finalApproveEvent(ev.id)}
                          className="px-2.5 py-1.5 text-[11px] font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
                        >
                          اعتماد نهائي (الإدارة العليا)
                        </button>
                      )}
                      {canManageEvents && (
                        <button
                          onClick={() => openEditEventModal(ev)}
                          className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                        >
                          تعديل البيانات والعروض
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
          </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* القسم الرابع: الإيفينتات والقوافل الخارجية (Outdoor Campaigns)          */}
      {/* ===================================================================== */}
      {activeSection === 'outdoor_events' && (
        <div className="space-y-6">
          <div className="bg-gradient-to-r from-purple-950 via-fuchsia-950 to-slate-900 text-white rounded-xl p-5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="bg-purple-500/20 text-purple-300 border border-purple-400/30 text-[11px] font-bold px-2.5 py-0.5 rounded-full">
                  الإيفينتات خارج الفروع (Outdoor Events & Booths)
                </span>
                <span className="bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 text-[11px] font-bold px-2.5 py-0.5 rounded-full">
                  فرع البيع: الرئيسي / Event / اختيار فرع + حساب المصاريف والإيرادات والأصناف ونسبة إجمالي الربح
                </span>
              </div>
              <h3 className="text-base font-bold text-white mt-1">
                إدارة الإيفينتات الخارجية (Outdoor): فرع البيع، المصاريف (بدلات وإيجار بوث)، الإيرادات الأخرى، والأصناف ونسبة إجمالي الربح
              </h3>
              <p className="text-xs text-purple-200/90 max-w-3xl">
                لا يوجد فرع مرتبط إلزامي بالإيفينت الخارجي؛ يتم تحديد <strong>فرع البيع</strong> (الرئيسي أو Event أو فرع من الفروع)، مع رصد المصاريف والإيرادات الأخرى وتحديد الأصناف الموجودة ونسبة إجمالي الربح لحساب صافي الربح بدقة.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleCopyExternalLink('outdoor')}
                className="flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-bold text-purple-200 bg-white/10 hover:bg-white/20 border border-purple-400/30 rounded-lg transition-colors"
              >
                {copiedLinkType === 'outdoor' ? (
                  <>
                    <Check className="w-4 h-4 text-purple-300" />
                    <span>تم نسخ لينك حجز Outdoor</span>
                  </>
                ) : (
                  <>
                    <Link2 className="w-4 h-4" />
                    <span>نسخ لينك حجز خارجي (Outdoor)</span>
                  </>
                )}
              </button>

              <button
                onClick={() => openAddEventModal('outdoor_campaign', 11)}
                className="flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold text-slate-950 bg-purple-300 hover:bg-purple-200 rounded-lg transition-colors shrink-0 shadow-xs"
              >
                <Plus className="w-4 h-4" />
                <span>تسجيل إيفينت خارجي (Outdoor) جديد</span>
              </button>
            </div>
          </div>

          {/* شريط الملخص المالي الإجمالي للإيفينتات الخارجية */}
          {outdoorEventsList.length > 0 && (() => {
            const totals = outdoorEventsList.reduce(
              (acc, ev) => {
                const fin = getOutdoorEventFinancials(ev);
                acc.sales += fin.actualSales;
                acc.grossProfit += fin.grossProfitAmount;
                acc.otherRevenues += fin.totalOtherRevenues;
                acc.expenses += fin.totalExpenses;
                acc.netProfit += fin.netProfit;
                return acc;
              },
              { sales: 0, grossProfit: 0, otherRevenues: 0, expenses: 0, netProfit: 0 }
            );
            return (
              <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-2xs">
                  <span className="text-[11px] text-slate-500 block">إجمالي مبيعات Outdoor</span>
                  <strong className="text-base font-extrabold font-mono text-slate-900">
                    {totals.sales.toLocaleString('ar-EG')} ج.م
                  </strong>
                </div>
                <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-3.5 shadow-2xs">
                  <span className="text-[11px] text-emerald-800 block">إجمالي الربح من المبيعات</span>
                  <strong className="text-base font-extrabold font-mono text-emerald-900">
                    {totals.grossProfit.toLocaleString('ar-EG')} ج.م
                  </strong>
                </div>
                <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-3.5 shadow-2xs">
                  <span className="text-[11px] text-blue-800 block">إجمالي الإيرادات الأخرى</span>
                  <strong className="text-base font-extrabold font-mono text-blue-900">
                    +{totals.otherRevenues.toLocaleString('ar-EG')} ج.م
                  </strong>
                </div>
                <div className="bg-rose-50/70 border border-rose-200 rounded-xl p-3.5 shadow-2xs">
                  <span className="text-[11px] text-rose-800 block">إجمالي المصاريف (بدلات/بوث)</span>
                  <strong className="text-base font-extrabold font-mono text-rose-900">
                    -{totals.expenses.toLocaleString('ar-EG')} ج.م
                  </strong>
                </div>
                <div className="bg-slate-900 text-white rounded-xl p-3.5 shadow-2xs col-span-2 md:col-span-1">
                  <span className="text-[11px] text-purple-300 block">صافي ربح الإيفينتات الخارجية</span>
                  <strong className={`text-base font-extrabold font-mono ${totals.netProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {totals.netProfit >= 0 ? '+' : ''}{totals.netProfit.toLocaleString('ar-EG')} ج.م
                  </strong>
                </div>
              </div>
            );
          })()}

          {/* شريط التبديل بين التجميع باسم الشركة الحاجزة والعرض الفردي للإيفينتات الخارجية */}
          <div className="bg-white rounded-xl border border-purple-200 p-3 flex flex-wrap items-center justify-between gap-2.5">
            <span className="text-xs font-extrabold text-purple-950 flex items-center gap-1.5">
              <Building2 className="w-4 h-4 text-purple-700" />
              <span>طريقة عرض واعتماد الإيفينتات الخارجية (Outdoor):</span>
            </span>
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl text-xs font-bold">
              <button
                type="button"
                onClick={() => setOutdoorViewMode('by_company')}
                className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-all cursor-pointer ${
                  outdoorViewMode === 'by_company'
                    ? 'bg-purple-700 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Building2 className="w-3.5 h-3.5" />
                <span>تجميع باسم الشركة الحاجزة (موافقة أسهل)</span>
              </button>
              <button
                type="button"
                onClick={() => setOutdoorViewMode('cards')}
                className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                  outdoorViewMode === 'cards'
                    ? 'bg-slate-900 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                عرض تفصيلي بالحسابات
              </button>
            </div>
          </div>

          {outdoorViewMode === 'by_company' ? (
            <CompanyEventsGroupedPanel
              events={outdoorEventsList}
              allEvents={rawEvents}
              accentTheme="purple"
              canManageEvents={canManageEvents}
              canPreliminaryApprove={canPreliminaryApprove}
              canFinalApprove={canFinalApprove}
              onPreliminaryApproveSingle={handlePreliminaryApproveWithConflictCheck}
              onFinalApproveSingle={finalApproveEvent}
              onBatchRespond={handleBatchRespondWithConflictCheck}
              onOpenReplyModal={openReplyModal}
              onOpenPromotersModal={setActivePromoterEventId}
              onOpenEditModal={openEditEventModal}
              onDeleteEvent={deleteEvent}
              emptyTitle="لا توجد قوافل أو فعاليات خارجية (Outdoor) مسجلة حالياً"
              emptySubtitle="يمكنك تسجيل إيفينت خارجي وتحديد فرع البيع والمصاريف والإيرادات الأخرى والأصناف ونسبة إجمالي الربح."
            />
          ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {outdoorEventsList.length === 0 ? (
              <div className="col-span-full bg-white border border-dashed border-purple-300 rounded-xl p-8 text-center">
                <Tent className="w-10 h-10 text-purple-400 mx-auto mb-2" />
                <h4 className="text-sm font-bold text-slate-800">لا توجد قوافل أو فعاليات خارجية (Outdoor) مسجلة حالياً</h4>
                <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                  يمكنك تسجيل إيفينت خارجي وتحديد فرع البيع (الرئيسي أو Event أو فرع من الفروع) والمصاريف (بدلات وإيجار بوث) والإيرادات الأخرى والأصناف ونسبة إجمالي الربح.
                </p>
                <button
                  onClick={() => openAddEventModal('outdoor_campaign', 11)}
                  className="mt-3 inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-purple-700 hover:bg-purple-800 rounded-lg shadow-xs"
                >
                  <Plus className="w-4 h-4" />
                  <span>تسجيل إيفينت خارجي (Outdoor) جديد</span>
                </button>
              </div>
            ) : (
              outdoorEventsList.map(ev => {
              const progressPct = Math.min(
                100,
                Math.round((ev.actualSalesRevenue / (ev.targetSalesRevenue || 1)) * 100)
              );
              const evMonthObj = ARABIC_MONTHS.find(m => m.num === getEventMonth(ev));
              const fin = getOutdoorEventFinancials(ev);
              const itemsList = ev.availableItems || [];

              return (
                <div
                  key={ev.id}
                  className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs flex flex-col justify-between hover:border-purple-300 transition-all space-y-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {ev.requestNumber && (
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(ev.requestNumber!);
                              setCopiedReqNumber(ev.requestNumber!);
                              setTimeout(() => setCopiedReqNumber(null), 2000);
                            }}
                            title="انقر لنسخ رقم الطلب المرجعي"
                            className="inline-flex items-center gap-1 bg-slate-900 hover:bg-slate-800 text-amber-300 font-mono text-[10px] font-extrabold px-2 py-0.5 rounded cursor-pointer"
                          >
                            <Hash className="w-3 h-3" />
                            <span>{ev.requestNumber}</span>
                            {copiedReqNumber === ev.requestNumber && (
                              <span className="text-emerald-300 mr-0.5">✓</span>
                            )}
                          </button>
                        )}
                        <span className="bg-purple-50 text-purple-800 border border-purple-200 text-[10px] font-bold px-2 py-0.5 rounded">
                          إيفينت خارجي Outdoor · شهر {evMonthObj?.name}
                        </span>
                        <span className="bg-indigo-50 text-indigo-900 border border-indigo-200 text-[10px] font-bold px-2.5 py-0.5 rounded">
                          فرع البيع: {fin.sellingBranchLabel}
                        </span>
                        <span className="bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-mono font-bold px-2 py-0.5 rounded">
                          نسبة إجمالي الربح: %{fin.grossProfitPct}
                        </span>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                          ev.approvalStatus === 'approved'
                            ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                            : ev.approvalStatus === 'preliminary_approved'
                            ? 'bg-indigo-100 text-indigo-900 border-indigo-300'
                            : ev.approvalStatus === 'rejected'
                            ? 'bg-red-100 text-red-900 border-red-300'
                            : 'bg-amber-100 text-amber-900 border-amber-300'
                        }`}>
                          {ev.approvalStatus === 'approved'
                            ? 'معتمد نهائياً'
                            : ev.approvalStatus === 'preliminary_approved'
                            ? 'موافقة مبدئية'
                            : ev.approvalStatus === 'rejected'
                            ? 'مرفوض / معتذر عنه'
                            : 'بانتظار الموافقة'}
                        </span>
                      </div>

                      {canManageEvents && (
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => openEditEventModal(ev)}
                            className="p-1 text-slate-500 hover:text-purple-700 hover:bg-purple-50 rounded"
                            title="تعديل بيانات وحسابات الإيفينت الخارجي"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => deleteEvent(ev.id)}
                            className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded"
                            title="حذف الإيفينت"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>

                    <h3 className="text-sm font-bold text-slate-900">{ev.title}</h3>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                      <div>
                        <span className="text-slate-400 block text-[10px]">فرع البيع المعتمد</span>
                        <span className="font-bold text-purple-900 line-clamp-1">{fin.sellingBranchLabel}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px]">الشركة / الجهة</span>
                        <span className="font-semibold text-slate-800 line-clamp-1">{ev.companyName}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px]">الفترة</span>
                        <span className="font-mono text-slate-700 text-[11px]">{ev.startDate} ← {ev.endDate}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px]">فريق الإيفينت</span>
                        <span className="font-mono font-bold text-purple-800">{ev.promoterCount} بروموترز</span>
                      </div>
                    </div>

                    {/* الأصناف الموجودة في الإيفينت */}
                    <div className="p-2.5 rounded-lg bg-purple-50/50 border border-purple-100 text-xs space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-purple-950 flex items-center gap-1">
                          <Layers className="w-3.5 h-3.5 text-purple-700" />
                          الأصناف الموجودة في الإيفينت:
                        </span>
                        <span className="text-[10px] font-bold text-purple-700">
                          {itemsList.length > 0 ? `${itemsList.length} أصناف مسجلة` : 'لم يحدد بعد'}
                        </span>
                      </div>

                      {itemsList.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {itemsList.map(item => (
                            <span
                              key={item.id}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-purple-200 text-[11px] font-semibold text-slate-800"
                            >
                              <span>{item.name}</span>
                              {item.quantityOrNotes && (
                                <span className="text-[10px] text-purple-700 font-mono">({item.quantityOrNotes})</span>
                              )}
                            </span>
                          ))}
                        </div>
                      )}

                      {ev.availableItemsSummary && (
                        <p className="text-[11px] text-slate-700">{ev.availableItemsSummary}</p>
                      )}

                      {itemsList.length === 0 && !ev.availableItemsSummary && (
                        <p className="text-[11px] text-slate-400">انقر على "تعديل البيانات" لإضافة الأصناف الموجودة في الإيفينت</p>
                      )}
                    </div>

                    {/* تفاصيل المصاريف (بدلات، إيجار بوث...) والإيرادات الأخرى */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                      {/* المصاريف */}
                      <div className="p-2.5 rounded-lg bg-rose-50/50 border border-rose-200/80 space-y-1.5">
                        <div className="flex items-center justify-between border-b border-rose-200/60 pb-1">
                          <span className="font-bold text-rose-950">المصاريف (بدلات / إيجار بوث):</span>
                          <strong className="font-mono text-rose-700">{fin.totalExpenses.toLocaleString('ar-EG')} ج.م</strong>
                        </div>
                        {fin.expensesList.length === 0 ? (
                          <span className="text-[11px] text-slate-400 block">لا توجد مصاريف مسجلة</span>
                        ) : (
                          <div className="space-y-1 max-h-28 overflow-y-auto">
                            {fin.expensesList.map(exp => (
                              <div key={exp.id} className="flex items-center justify-between text-[11px]">
                                <span className="text-slate-700 truncate">
                                  <strong className="text-rose-800">{exp.type}:</strong> {exp.statement}
                                </span>
                                <span className="font-mono font-bold text-rose-800 shrink-0 mr-1">
                                  {Number(exp.amount).toLocaleString('ar-EG')} ج.م
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* الإيرادات الأخرى */}
                      <div className="p-2.5 rounded-lg bg-blue-50/50 border border-blue-200/80 space-y-1.5">
                        <div className="flex items-center justify-between border-b border-blue-200/60 pb-1">
                          <span className="font-bold text-blue-950">إيرادات أخرى (البيان والمبلغ):</span>
                          <strong className="font-mono text-blue-700">{fin.totalOtherRevenues.toLocaleString('ar-EG')} ج.م</strong>
                        </div>
                        {fin.otherRevenuesList.length === 0 ? (
                          <span className="text-[11px] text-slate-400 block">لا توجد إيرادات أخرى مسجلة</span>
                        ) : (
                          <div className="space-y-1 max-h-28 overflow-y-auto">
                            {fin.otherRevenuesList.map(rev => (
                              <div key={rev.id} className="flex items-center justify-between text-[11px]">
                                <span className="text-slate-700 truncate">{rev.statement}</span>
                                <span className="font-mono font-bold text-blue-800 shrink-0 mr-1">
                                  +{Number(rev.amount).toLocaleString('ar-EG')} ج.م
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* شريط المبيعات وملخص الربحية */}
                    <div className="space-y-2 pt-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-500">المبيعات المحققة مقابل المستهدف:</span>
                        <span className="font-mono font-bold text-slate-900">
                          {ev.actualSalesRevenue.toLocaleString('ar-EG')} / {ev.targetSalesRevenue.toLocaleString('ar-EG')} ج.م (%{progressPct})
                        </span>
                      </div>
                      <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-purple-600"
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>

                      {/* شريط خلاصة الربح للإيفينت الخارجي */}
                      <div className="grid grid-cols-3 gap-2 pt-1 text-[11px] bg-slate-900 text-white p-2.5 rounded-lg">
                        <div>
                          <span className="text-slate-400 block text-[10px]">إجمالي الربح (%{fin.grossProfitPct})</span>
                          <strong className="font-mono text-emerald-300">{fin.grossProfitAmount.toLocaleString('ar-EG')} ج.م</strong>
                        </div>
                        <div>
                          <span className="text-slate-400 block text-[10px]">إيرادات أخرى - مصاريف</span>
                          <strong className="font-mono text-blue-300">
                            {(fin.totalOtherRevenues - fin.totalExpenses >= 0 ? '+' : '')}
                            {(fin.totalOtherRevenues - fin.totalExpenses).toLocaleString('ar-EG')} ج.م
                          </strong>
                        </div>
                        <div className="text-left">
                          <span className="text-slate-400 block text-[10px]">صافي ربح الإيفينت</span>
                          <strong className={`font-mono text-xs ${fin.netProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                            {fin.netProfit >= 0 ? '+' : ''}{fin.netProfit.toLocaleString('ar-EG')} ج.م
                          </strong>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                    <button
                      onClick={() => setActivePromoterEventId(ev.id)}
                      className="flex items-center gap-1.5 text-xs font-bold text-purple-700 bg-purple-50 hover:bg-purple-100 px-3 py-1.5 rounded-lg"
                    >
                      <Users className="w-3.5 h-3.5" />
                      <span>إدارة حضور ومبيعات القافلة ({ev.promoters.length})</span>
                    </button>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {(canManageEvents || canPreliminaryApprove || canFinalApprove) && (
                        <button
                          type="button"
                          onClick={() => openReplyModal(ev)}
                          className="flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-extrabold text-orange-950 bg-amber-100 hover:bg-amber-200 border border-amber-300 rounded-lg cursor-pointer"
                        >
                          <MessageSquareText className="w-3.5 h-3.5 text-orange-700" />
                          <span>{ev.adminResponseNote ? 'تعديل الرد' : 'رد على الطلب'}</span>
                        </button>
                      )}
                      {canPreliminaryApprove &&
                        (!ev.approvalStatus || ev.approvalStatus === 'pending_approval') && (
                          <button
                            onClick={() => preliminaryApproveEvent(ev.id)}
                            className="px-2.5 py-1.5 text-[11px] font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg"
                          >
                            موافقة مبدئية (مدير التسويق)
                          </button>
                        )}
                      {canFinalApprove && ev.approvalStatus !== 'approved' && (
                        <button
                          onClick={() => finalApproveEvent(ev.id)}
                          className="px-2.5 py-1.5 text-[11px] font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
                        >
                          اعتماد نهائي (الإدارة العليا)
                        </button>
                      )}
                      {canManageEvents && (
                        <button
                          onClick={() => openEditEventModal(ev)}
                          className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                        >
                          تعديل البيانات والحسابات
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
          </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* نافذة التعديل المباشر للشهر من خلال خريطة السنة الكاملة               */}
      {/* ===================================================================== */}
      {selectedMapMonthData && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-4xl w-full p-6 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div>
                <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded border border-emerald-200">
                  التعديل المباشر من خريطة السنة كاملة ({selectedYear})
                </span>
                <h3 className="text-base font-bold text-slate-900 mt-1">
                  إدارة وتعديل نتائج شهر {selectedMapMonthData.monthName} {selectedYear} (داخلي + بروموتر دائم + خارجي)
                </h3>
              </div>
              <button
                onClick={() => setEditingMapMonth(null)}
                className="text-slate-400 hover:text-slate-700 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* ملخص المقارنة المباشر للشهر */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-blue-50 border border-blue-200">
                <span className="text-blue-800 block font-semibold">إجمالي داخل الفروع ({selectedMapMonthData.monthName}):</span>
                <strong className="font-mono text-base font-bold text-blue-950">
                  {selectedMapMonthData.totalInternalActual.toLocaleString('ar-EG')} ج.م
                </strong>
                <span className="text-[10px] text-blue-700 block mt-0.5">
                  Indoor: {selectedMapMonthData.indoorEventsActual.toLocaleString('ar-EG')} + بروموتر دائم: {selectedMapMonthData.permanentActual.toLocaleString('ar-EG')}
                </span>
              </div>

              <div className="p-3 rounded-xl bg-purple-50 border border-purple-200">
                <span className="text-purple-800 block font-semibold">إجمالي خارج الفروع ({selectedMapMonthData.monthName}):</span>
                <strong className="font-mono text-base font-bold text-purple-950">
                  {selectedMapMonthData.outdoorEventsActual.toLocaleString('ar-EG')} ج.م
                </strong>
                <span className="text-[10px] text-purple-700 block mt-0.5">
                  عدد القوافل الخارجية: {selectedMapMonthData.outdoorEvents.length}
                </span>
              </div>

              <div className="p-3 rounded-xl bg-slate-900 text-white">
                <span className="text-slate-300 block font-semibold">الفرق في النتيجة للشهر:</span>
                <strong className="font-mono text-base font-bold text-emerald-400">
                  {selectedMapMonthData.revenueDiff >= 0 ? '+' : ''}
                  {selectedMapMonthData.revenueDiff.toLocaleString('ar-EG')} ج.م
                </strong>
                <span className="text-[10px] text-slate-300 block mt-0.5">
                  حجز شركات Indoor يبدأ 22 {selectedMapMonthData.prevMonthName}
                </span>
              </div>
            </div>

            {/* أولاً: تعديل إيفينتات Indoor و Outdoor في هذا الشهر */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-slate-900">
                  1. إيفينتات الفروع الداخلية (Indoor) والقوافل الخارجية (Outdoor) في شهر {selectedMapMonthData.monthName}:
                </h4>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => openAddEventModal('internal_branch', selectedMapMonthData.month)}
                    className="px-2.5 py-1 text-[11px] font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
                  >
                    + إضافة إيفينت Indoor بالشهر
                  </button>
                  <button
                    onClick={() => openAddEventModal('outdoor_campaign', selectedMapMonthData.month)}
                    className="px-2.5 py-1 text-[11px] font-bold text-white bg-purple-700 hover:bg-purple-800 rounded-lg"
                  >
                    + إضافة قافلة Outdoor بالشهر
                  </button>
                </div>
              </div>

              <div className="space-y-3">
                {(() => {
                  const monthEvents = [
                    ...selectedMapMonthData.indoorEvents,
                    ...selectedMapMonthData.outdoorEvents
                  ];
                  if (monthEvents.length === 0) {
                    return (
                      <div className="p-5 rounded-xl border border-dashed border-slate-300 text-center text-xs text-slate-500">
                        لا توجد فعاليات Indoor أو Outdoor مسجلة في شهر {selectedMapMonthData.monthName} حتى الآن.
                      </div>
                    );
                  }
                  const byCompanyMap = new Map<string, MarketingEvent[]>();
                  monthEvents.forEach(ev => {
                    const key = (ev.companyName || 'شركة غير محددة').trim();
                    const list = byCompanyMap.get(key) || [];
                    list.push(ev);
                    byCompanyMap.set(key, list);
                  });

                  return Array.from(byCompanyMap.entries()).map(([compName, compEvents]) => {
                    const pendingIds = compEvents
                      .filter(e => !e.approvalStatus || e.approvalStatus === 'pending_approval')
                      .map(e => e.id);
                    const unapprovedIds = compEvents
                      .filter(e => e.approvalStatus !== 'approved')
                      .map(e => e.id);

                    return (
                      <div
                        key={compName}
                        className="rounded-xl border border-slate-200 overflow-hidden bg-white shadow-2xs"
                      >
                        <div className="px-3.5 py-2.5 bg-slate-100/90 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="flex items-center gap-2">
                            <Building2 className="w-4 h-4 text-orange-700" />
                            <strong className="text-slate-900 font-extrabold">{compName}</strong>
                            <span className="px-2 py-0.5 rounded-full bg-slate-900 text-white text-[10px] font-mono font-bold">
                              {compEvents.length} فعالية
                            </span>
                            {pendingIds.length > 0 && (
                              <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-bold">
                                {pendingIds.length} بانتظار الموافقة
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            {canPreliminaryApprove && pendingIds.length > 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleBatchRespondWithConflictCheck(pendingIds, {
                                    approvalStatus: 'preliminary_approved',
                                    adminResponseNote: `تمت الموافقة المبدئية على فعاليات ${compName} لشهر ${selectedMapMonthData.monthName}.`
                                  })
                                }
                                className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold cursor-pointer"
                              >
                                موافقة مبدئية للشركة ({pendingIds.length})
                              </button>
                            )}
                            {canFinalApprove && unapprovedIds.length > 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  respondToEventRequest(unapprovedIds, {
                                    approvalStatus: 'approved',
                                    adminResponseNote: `تم الاعتماد النهائي لفعاليات ${compName} لشهر ${selectedMapMonthData.monthName}.`
                                  })
                                }
                                className="px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold cursor-pointer"
                              >
                                اعتماد نهائي للشركة ({unapprovedIds.length})
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="divide-y divide-slate-100">
                          {compEvents.map(ev => (
                            <div
                              key={ev.id}
                              className="p-3 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                            >
                              <div className="space-y-0.5">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                    ev.scope === 'internal_branch'
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : 'bg-purple-100 text-purple-800'
                                  }`}>
                                    {ev.scope === 'internal_branch' ? 'داخلي Indoor' : 'خارجي Outdoor'}
                                  </span>
                                  <span className="font-bold text-slate-900">{ev.branchName}</span>
                                  <span className="text-slate-500">· {ev.title}</span>
                                  <span
                                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${
                                      ev.approvalStatus === 'approved'
                                        ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                                        : ev.approvalStatus === 'preliminary_approved'
                                        ? 'bg-indigo-100 text-indigo-900 border-indigo-300'
                                        : ev.approvalStatus === 'rejected'
                                        ? 'bg-red-100 text-red-900 border-red-300'
                                        : 'bg-amber-100 text-amber-900 border-amber-300'
                                    }`}
                                  >
                                    {ev.approvalStatus === 'approved'
                                      ? 'معتمد نهائياً ✓'
                                      : ev.approvalStatus === 'preliminary_approved'
                                      ? 'موافقة مبدئية'
                                      : ev.approvalStatus === 'rejected'
                                      ? 'مرفوض'
                                      : 'بانتظار الموافقة'}
                                  </span>
                                </div>
                                <p className="text-[11px] text-slate-500 font-mono">
                                  {ev.startDate} ← {ev.endDate}
                                  {ev.promotionalOfferTitle ? ` · ${ev.promotionalOfferTitle}` : ''}
                                </p>
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                <div className="flex items-center gap-1">
                                  <span className="text-[10px] text-slate-500">المحقق:</span>
                                  <input
                                    type="number"
                                    value={ev.actualSalesRevenue}
                                    onChange={(e) =>
                                      updateEvent(ev.id, { actualSalesRevenue: Number(e.target.value) })
                                    }
                                    className="w-24 border border-slate-300 bg-white rounded px-2 py-1 font-mono font-bold text-emerald-800"
                                  />
                                </div>

                                {canFinalApprove && ev.approvalStatus !== 'approved' && (
                                  <button
                                    type="button"
                                    onClick={() => finalApproveEvent(ev.id)}
                                    className="px-2 py-1 text-[10px] font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded cursor-pointer"
                                  >
                                    اعتماد
                                  </button>
                                )}

                                <button
                                  type="button"
                                  onClick={() => openEditEventModal(ev)}
                                  className="px-2 py-1 text-[11px] font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded border border-blue-200 cursor-pointer"
                                >
                                  تعديل
                                </button>
                                <button
                                  type="button"
                                  onClick={() => deleteEvent(ev.id)}
                                  className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  });
                })()}
              </div>
            </div>

            {/* ثانياً: تعديل المتابعة الشهرية للبروموتر الدائم في هذا الشهر مباشرة من الخريطة */}
            <div className="space-y-3 pt-3 border-t border-slate-200">
              <h4 className="text-xs font-bold text-slate-900">
                2. تعديل المتابعة الشهرية للبروموتر الدائم لشهر {selectedMapMonthData.monthName} (الالتزام بالحضور · أسلوب البيع · حجم المبيعات):
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {permanentPromoters.map(pp => {
                  const ev = pp.monthlyEvaluations[selectedMapMonthData.month] || {
                    month: selectedMapMonthData.month,
                    scheduledDays: 16,
                    attendedDays: 16,
                    attendanceCommitment: 95,
                    salesStyleScore: 90,
                    salesStyleRating: 'ممتاز',
                    salesStyleNotes: '',
                    targetSales: pp.monthlyTargetSales,
                    actualSales: 0,
                    evaluationStatus: 'in_progress'
                  };
                  return (
                    <div key={pp.id} className="p-3 rounded-xl border border-slate-200 bg-white text-xs space-y-2">
                      <div className="flex items-center justify-between">
                        <div>
                          <span className="font-bold text-slate-900 block">{pp.promoterName}</span>
                          <span className="text-[10px] text-slate-500">{pp.companyName} · {pp.branchName}</span>
                        </div>
                        <span className="text-[10px] font-mono bg-slate-100 px-2 py-0.5 rounded">
                          {pp.assignedDays.join('، ')}
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-2 pt-1">
                        <div>
                          <label className="text-[10px] text-slate-500 block">الالتزام بالحضور %</label>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={ev.attendanceCommitment}
                            onChange={(e) =>
                              updatePromoterMonthlyEvaluation(pp.id, selectedMapMonthData.month, {
                                attendanceCommitment: Number(e.target.value)
                              })
                            }
                            className="w-full border border-slate-300 rounded px-2 py-1 font-mono font-bold text-blue-800"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] text-slate-500 block">أسلوب البيع %</label>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={ev.salesStyleScore}
                            onChange={(e) =>
                              updatePromoterMonthlyEvaluation(pp.id, selectedMapMonthData.month, {
                                salesStyleScore: Number(e.target.value)
                              })
                            }
                            className="w-full border border-slate-300 rounded px-2 py-1 font-mono font-bold text-indigo-800"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] text-slate-500 block">حجم المبيعات (ج.م)</label>
                          <input
                            type="number"
                            value={ev.actualSales}
                            onChange={(e) =>
                              updatePromoterMonthlyEvaluation(pp.id, selectedMapMonthData.month, {
                                actualSales: Number(e.target.value),
                                evaluationStatus: 'evaluated'
                              })
                            }
                            className="w-full border border-slate-300 rounded px-2 py-1 font-mono font-bold text-emerald-800"
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end pt-3 border-t border-slate-200">
              <button
                onClick={() => setEditingMapMonth(null)}
                className="px-5 py-2 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-lg"
              >
                حفظ وإغلاق نافذة تعديل الشهر
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* نافذة إضافة / تعديل إيفينت (Indoor بحجز يوم 22 وعروض، أو Outdoor)       */}
      {/* ===================================================================== */}
      {isEventModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 max-w-2xl w-full p-5 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900">
                {editingEventId
                  ? formScope === 'outdoor_campaign'
                    ? 'تعديل بيانات وحسابات الإيفينت الخارجي (Outdoor)'
                    : 'تعديل بيانات ونتائج الإيفينت'
                  : formScope === 'outdoor_campaign'
                  ? 'تسجيل إيفينت خارجي (Outdoor) جديد'
                  : 'جدولة وحجز إيفينت جديد'}
              </h3>
              <button onClick={() => setIsEventModalOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEvent} className="mt-4 space-y-3.5 text-xs">
              <div>
                <label className="font-semibold text-slate-700 block mb-1">عنوان الإيفينت / الحملة الترويجية:</label>
                <input
                  type="text"
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="مثال: مهرجان عروض العناية بالبشرة وفحص الكولاجين - بيوديرما"
                  className="w-full border border-slate-300 rounded-lg p-2 focus:outline-none focus:ring-1 focus:ring-emerald-600"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">نطاق الإيفينت:</label>
                  <select
                    value={formScope}
                    onChange={(e) => setFormScope(e.target.value as any)}
                    className="w-full border border-slate-300 rounded-lg p-2 bg-white"
                  >
                    <option value="internal_branch">داخل الفرع (Indoor - يُحجز من يوم 22 بالشهر السابق)</option>
                    <option value="outdoor_campaign">خارج الفرع (Outdoor - قافلة / جناح خارجي)</option>
                  </select>
                </div>

                <div>
                  <label className="font-semibold text-slate-700 block mb-1">حالة التنفيذ:</label>
                  <select
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value as any)}
                    className="w-full border border-slate-300 rounded-lg p-2 bg-white"
                  >
                    <option value="scheduled">مجدولة</option>
                    <option value="live_in_progress">جارية ومباشرة الآن</option>
                    <option value="completed">مكتملة وتم رصد النتائج</option>
                    <option value="postponed">مؤجلة</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">الشركة الراعية / الحاجزة:</label>
                  {companies.length > 0 ? (
                    <select
                      value={formCompanyId}
                      onChange={(e) => setFormCompanyId(e.target.value)}
                      className="w-full border border-slate-300 rounded-lg p-2 bg-white"
                    >
                      {companies.map(c => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      value={formCustomCompanyName}
                      onChange={(e) => setFormCustomCompanyName(e.target.value)}
                      placeholder="أدخل اسم الشركة الراعية (أو اتركه لطاي جروب)"
                      className="w-full border border-slate-300 rounded-lg p-2 bg-white focus:outline-none focus:ring-1 focus:ring-emerald-600"
                      required={formScope === 'internal_branch'}
                    />
                  )}
                </div>

                {/* في الإيفينت الداخلي Indoor يظهر اختيار فرع أو أكثر من فرع، بينما في الإيفينت الخارجي Outdoor يظهر "فرع البيع" */}
                {formScope === 'internal_branch' ? (
                  <div className="sm:col-span-2 p-3.5 rounded-xl bg-emerald-50/60 border border-emerald-200 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="font-bold text-emerald-950 flex items-center gap-1.5">
                        <Store className="w-4 h-4 text-emerald-700" />
                        <span>الفروع المستضيفة للإيفينت الداخلي (إمكانية اختيار أكثر من فرع):</span>
                      </label>
                      <div className="flex items-center gap-1.5">
                        <span className="bg-emerald-700 text-white text-[11px] font-bold px-2.5 py-0.5 rounded-full">
                          محدد: {formBranchIds.length} فرع
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const q = formBranchSearch.trim().toLowerCase();
                            const visibleIds = branches
                              .filter(
                                b =>
                                  !q ||
                                  b.name.toLowerCase().includes(q) ||
                                  b.code.toLowerCase().includes(q) ||
                                  b.governorate.toLowerCase().includes(q)
                              )
                              .map(b => b.id);
                            setFormBranchIds(prev => Array.from(new Set([...prev, ...visibleIds])));
                          }}
                          className="px-2 py-0.5 rounded bg-white hover:bg-emerald-100 text-emerald-800 border border-emerald-300 text-[10px] font-bold"
                        >
                          تحديد الكل
                        </button>
                        {formBranchIds.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setFormBranchIds([])}
                            className="px-2 py-0.5 rounded bg-white hover:bg-red-50 text-red-600 border border-red-200 text-[10px] font-bold"
                          >
                            إلغاء التحديد
                          </button>
                        )}
                      </div>
                    </div>

                    <input
                      type="text"
                      value={formBranchSearch}
                      onChange={(e) => setFormBranchSearch(e.target.value)}
                      placeholder="ابحث باسم الفرع أو الكود أو المحافظة لاختيار فرع أو عدة فروع..."
                      className="w-full border border-emerald-300 rounded-lg p-2 bg-white text-xs"
                    />

                    {formBranchIds.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 p-2 rounded-lg bg-white border border-emerald-200">
                        {branches
                          .filter(b => formBranchIds.includes(b.id))
                          .map(b => (
                            <span
                              key={b.id}
                              className="inline-flex items-center gap-1 bg-emerald-100 text-emerald-950 border border-emerald-300 px-2 py-0.5 rounded-md text-[11px] font-bold"
                            >
                              <span className="font-mono text-[10px] text-emerald-700">[{b.code}]</span>
                              <span>{b.name}</span>
                              <button
                                type="button"
                                onClick={() =>
                                  setFormBranchIds(prev => prev.filter(id => id !== b.id))
                                }
                                className="text-emerald-700 hover:text-red-600 font-extrabold mr-0.5"
                              >
                                ×
                              </button>
                            </span>
                          ))}
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-44 overflow-y-auto p-1">
                      {branches
                        .filter(b => {
                          const q = formBranchSearch.trim().toLowerCase();
                          if (!q) return true;
                          return (
                            b.name.toLowerCase().includes(q) ||
                            b.code.toLowerCase().includes(q) ||
                            b.governorate.toLowerCase().includes(q) ||
                            b.district.toLowerCase().includes(q)
                          );
                        })
                        .map(b => {
                          const isSelected = formBranchIds.includes(b.id);
                          return (
                            <button
                              key={b.id}
                              type="button"
                              onClick={() =>
                                setFormBranchIds(prev =>
                                  prev.includes(b.id)
                                    ? prev.filter(id => id !== b.id)
                                    : [...prev, b.id]
                                )
                              }
                              className={`text-right p-2 rounded-lg border transition-all flex items-center justify-between gap-2 ${
                                isSelected
                                  ? 'bg-emerald-700 text-white border-emerald-800 shadow-2xs'
                                  : 'bg-white text-slate-800 border-emerald-200 hover:bg-emerald-50'
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <div
                                  className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                                    isSelected
                                      ? 'bg-white text-emerald-800 border-white'
                                      : 'border-slate-300 bg-slate-50'
                                  }`}
                                >
                                  {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                                </div>
                                <span className="font-bold text-xs truncate">{b.name}</span>
                              </div>
                              <span
                                className={`text-[10px] font-mono px-1.5 py-0.5 rounded shrink-0 ${
                                  isSelected
                                    ? 'bg-emerald-800 text-emerald-100'
                                    : 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                {b.code}
                              </span>
                            </button>
                          );
                        })}
                    </div>
                  </div>
                ) : (
                  <div>
                    <label className="font-bold text-purple-900 block mb-1">
                      فرع البيع (لا يوجد فرع مرتبط):
                    </label>
                    <div className="grid grid-cols-3 gap-1.5 mb-2">
                      <button
                        type="button"
                        onClick={() => setFormSellingBranchType('main')}
                        className={`py-1.5 px-2 rounded-lg text-xs font-bold border transition-all ${
                          formSellingBranchType === 'main'
                            ? 'bg-purple-700 text-white border-purple-700 shadow-2xs'
                            : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
                        }`}
                      >
                        الرئيسي
                      </button>
                      <button
                        type="button"
                        onClick={() => setFormSellingBranchType('event')}
                        className={`py-1.5 px-2 rounded-lg text-xs font-bold border transition-all ${
                          formSellingBranchType === 'event'
                            ? 'bg-purple-700 text-white border-purple-700 shadow-2xs'
                            : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
                        }`}
                      >
                        Event
                      </button>
                      <button
                        type="button"
                        onClick={() => setFormSellingBranchType('branch')}
                        className={`py-1.5 px-2 rounded-lg text-xs font-bold border transition-all ${
                          formSellingBranchType === 'branch'
                            ? 'bg-purple-700 text-white border-purple-700 shadow-2xs'
                            : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
                        }`}
                      >
                        فرع من الفروع
                      </button>
                    </div>
                    {formSellingBranchType === 'branch' && (
                      <select
                        value={formSellingBranchId}
                        onChange={(e) => setFormSellingBranchId(e.target.value)}
                        className="w-full border border-purple-300 rounded-lg p-2 bg-purple-50/40 font-semibold text-slate-800"
                      >
                        {branches.map(b => (
                          <option key={b.id} value={b.id}>{b.code} - {b.name}</option>
                        ))}
                      </select>
                    )}
                  </div>
                )}
              </div>

              {/* حقول خاصة بإيفينتات Indoor (حجز يوم 22 + العروض والحملات الترويجية) */}
              {formScope === 'internal_branch' && (
                <div className="p-3.5 rounded-xl bg-emerald-50/80 border border-emerald-200 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-emerald-950 flex items-center gap-1">
                      <Tag className="w-3.5 h-3.5 text-emerald-700" />
                      بيانات حجز الشركة (قاعدة يوم 22) والعروض الترويجية للـ Indoor
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="font-semibold text-emerald-900 block mb-1">
                        تاريخ تقديم حجز الشركة (ابتداءً من يوم 22 للشهر السابق):
                      </label>
                      <input
                        type="date"
                        value={formBookingDate}
                        onChange={(e) => setFormBookingDate(e.target.value)}
                        className="w-full border border-emerald-300 bg-white rounded-lg p-1.5 font-mono"
                      />
                    </div>
                    <div>
                      <label className="font-semibold text-emerald-900 block mb-1">
                        نسبة الخصم الترويجي بالفعالية (%):
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={90}
                        value={formDiscountPct}
                        onChange={(e) => setFormDiscountPct(Number(e.target.value))}
                        className="w-full border border-emerald-300 bg-white rounded-lg p-1.5 font-mono font-bold text-emerald-800"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="font-semibold text-emerald-900 block mb-1">
                      تفاصيل العروض والحملة الترويجية داخل الفرع:
                    </label>
                    <input
                      type="text"
                      value={formOfferTitle}
                      onChange={(e) => setFormOfferTitle(e.target.value)}
                      placeholder="مثال: خصم 25% + قطعة ثانية مجاناً + فحص بشرة مجاني للعملاء"
                      className="w-full border border-emerald-300 bg-white rounded-lg p-2"
                    />
                  </div>
                </div>
              )}

              <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="font-extrabold text-amber-950 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-orange-600" />
                    <span>تحديد سنة الحجز / الفعالية:</span>
                  </label>
                  <div className="flex flex-wrap items-center gap-1">
                    {[2026, 2027, 2028, 2029, 2030].map(yr => {
                      const activeFormYr = Number((formStartDate || '').split('-')[0]) || selectedYear;
                      return (
                        <button
                          key={yr}
                          type="button"
                          onClick={() => applyEventFormYear(yr)}
                          className={`px-2.5 py-1 rounded-lg font-mono font-extrabold text-[11px] transition-colors cursor-pointer ${
                            activeFormYr === yr
                              ? 'bg-orange-700 text-white shadow-2xs'
                              : 'bg-white text-slate-800 border border-amber-300 hover:bg-amber-100'
                          }`}
                        >
                          {yr}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">تاريخ بدء الفعالية:</label>
                    <input
                      type="date"
                      value={formStartDate}
                      onChange={(e) => {
                        setFormStartDate(e.target.value);
                        if (formEndDate < e.target.value) setFormEndDate(e.target.value);
                      }}
                      className="w-full border border-slate-300 bg-white rounded-lg p-1.5 font-mono font-bold"
                      required
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">تاريخ انتهاء الفعالية:</label>
                    <input
                      type="date"
                      value={formEndDate}
                      min={formStartDate}
                      onChange={(e) => setFormEndDate(e.target.value)}
                      className="w-full border border-slate-300 bg-white rounded-lg p-1.5 font-mono font-bold"
                      required
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">عدد البروموترز:</label>
                  <input
                    type="number"
                    min={1}
                    max={25}
                    value={formPromoterCount}
                    onChange={(e) => setFormPromoterCount(Number(e.target.value))}
                    className="w-full border border-slate-300 rounded-lg p-2 font-mono font-bold"
                    required
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">المبيعات المستهدفة (ج.م):</label>
                  <input
                    type="number"
                    value={formTargetSales}
                    onChange={(e) => setFormTargetSales(Number(e.target.value))}
                    className="w-full border border-slate-300 rounded-lg p-2 font-mono font-bold text-slate-800"
                    required
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">المبيعات الفعلية المحققة:</label>
                  <input
                    type="number"
                    value={formActualSales}
                    onChange={(e) => setFormActualSales(Number(e.target.value))}
                    className="w-full border border-slate-300 rounded-lg p-2 font-mono font-bold text-emerald-700"
                  />
                </div>
              </div>

              {/* ===================================================================== */}
              {/* حقول خاصة بالإيفينتات الخارجية (Outdoor): الأصناف، نسبة إجمالي الربح، المصاريف، والإيرادات الأخرى */}
              {/* ===================================================================== */}
              {formScope === 'outdoor_campaign' && (() => {
                const liveGrossProfit = Math.round((Number(formActualSales) || 0) * ((Number(formGrossProfitPct) || 0) / 100));
                const liveTotalExpenses = formExpenses.reduce((s, x) => s + (Number(x.amount) || 0), 0);
                const liveTotalOtherRev = formOtherRevenues.reduce((s, x) => s + (Number(x.amount) || 0), 0);
                const liveNetProfit = liveGrossProfit + liveTotalOtherRev - liveTotalExpenses;
                const liveSellingBranch =
                  formSellingBranchType === 'main'
                    ? 'الرئيسي'
                    : formSellingBranchType === 'event'
                    ? 'Event'
                    : branches.find(b => b.id === formSellingBranchId)?.name || 'فرع مختار';

                return (
                  <div className="space-y-4 pt-2 border-t border-purple-200">
                    {/* 1. تحديد الأصناف الموجودة ونسبة إجمالي الربح */}
                    <div className="p-3.5 rounded-xl bg-purple-50/70 border border-purple-200 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <span className="font-bold text-purple-950 flex items-center gap-1.5">
                          <Layers className="w-4 h-4 text-purple-700" />
                          <span>1. الأصناف الموجودة في الإيفينت ونسبة إجمالي الربح</span>
                        </span>
                        <div className="flex items-center gap-2 bg-white px-2.5 py-1 rounded-lg border border-purple-200">
                          <Percent className="w-3.5 h-3.5 text-emerald-700" />
                          <span className="font-bold text-slate-700">نسبة إجمالي الربح (%):</span>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            step="0.5"
                            value={formGrossProfitPct}
                            onChange={(e) => setFormGrossProfitPct(Number(e.target.value))}
                            className="w-16 border border-purple-300 rounded px-1.5 py-0.5 font-mono font-bold text-emerald-800 text-center"
                          />
                          <span className="text-[11px] font-mono text-emerald-700 font-bold">
                            = {liveGrossProfit.toLocaleString('ar-EG')} ج.م ربح مبيعات
                          </span>
                        </div>
                      </div>

                      {/* إضافة سريعة للأصناف الموجودة */}
                      <div className="space-y-2">
                        <label className="font-semibold text-purple-900 block">
                          إضافة الأصناف الموجودة في الإيفينت الخارجي:
                        </label>
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            value={newItemName}
                            onChange={(e) => setNewItemName(e.target.value)}
                            placeholder="اسم الصنف أو المجموعة (مثال: واقيات شمس، فيتامينات، عناية بالبشرة...)"
                            className="flex-1 border border-purple-300 bg-white rounded-lg p-2"
                          />
                          <input
                            type="text"
                            value={newItemNotes}
                            onChange={(e) => setNewItemNotes(e.target.value)}
                            placeholder="الكمية أو البيان (اختياري)"
                            className="sm:w-44 border border-purple-300 bg-white rounded-lg p-2"
                          />
                          <button
                            type="button"
                            onClick={() => addAvailableItemRow()}
                            className="px-3 py-2 bg-purple-700 hover:bg-purple-800 text-white font-bold rounded-lg shrink-0 flex items-center justify-center gap-1"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>إضافة صنف</span>
                          </button>
                        </div>

                        {/* أزرار سريعة لأبرز مجموعات الأصناف */}
                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          <span className="text-[10px] text-slate-500 ml-1">إضافة سريعة:</span>
                          {[
                            'مستحضرات تجميل وعناية بالبشرة',
                            'واقيات شمس Sunblock',
                            'فيتامينات ومكملات غذائية',
                            'منتجات العناية بالشعر',
                            'عناية الأم والطفل',
                            'أجهزة قياس سكر وضغط'
                          ].map(preset => (
                            <button
                              type="button"
                              key={preset}
                              onClick={() => addAvailableItemRow(preset, '')}
                              className="px-2 py-0.5 text-[10px] font-semibold bg-white hover:bg-purple-100 text-purple-800 border border-purple-200 rounded-md transition-colors"
                            >
                              + {preset}
                            </button>
                          ))}
                        </div>

                        {/* قائمة الأصناف المضافة */}
                        {formAvailableItems.length > 0 && (
                          <div className="space-y-1.5 pt-1">
                            {formAvailableItems.map(item => (
                              <div key={item.id} className="flex items-center gap-2 bg-white p-1.5 rounded-lg border border-purple-200">
                                <input
                                  type="text"
                                  value={item.name}
                                  onChange={(e) => updateAvailableItemRow(item.id, { name: e.target.value })}
                                  className="flex-1 border border-slate-200 rounded px-2 py-1 font-semibold text-slate-800"
                                />
                                <input
                                  type="text"
                                  value={item.quantityOrNotes || ''}
                                  onChange={(e) => updateAvailableItemRow(item.id, { quantityOrNotes: e.target.value })}
                                  placeholder="الكمية / البيان"
                                  className="w-36 border border-slate-200 rounded px-2 py-1 text-slate-600"
                                />
                                <button
                                  type="button"
                                  onClick={() => removeAvailableItemRow(item.id)}
                                  className="p-1 text-slate-400 hover:text-red-600"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}

                        <div>
                          <input
                            type="text"
                            value={formAvailableItemsSummary}
                            onChange={(e) => setFormAvailableItemsSummary(e.target.value)}
                            placeholder="ملاحظات أو بيان إضافي عن الأصناف الموجودة وتشكيلة البوث..."
                            className="w-full border border-purple-200 bg-white rounded-lg p-2 text-xs"
                          />
                        </div>
                      </div>
                    </div>

                    {/* 2. مصاريف الإيفينت الخارجي (بدلات، إيجار بوث، ومصاريف أخرى) */}
                    <div className="p-3.5 rounded-xl bg-rose-50/70 border border-rose-200 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="font-bold text-rose-950 block">
                            2. مصاريف الإيفينت الخارجي (مثل: بدلات، إيجار بوث، انتقالات...)
                          </span>
                          <span className="text-[10px] text-rose-700">
                            إجمالي المصاريف المسجلة: <strong className="font-mono">{liveTotalExpenses.toLocaleString('ar-EG')} ج.م</strong>
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => addExpenseRow('بدلات', 'بدلات فريق الإيفينت')}
                            className="px-2.5 py-1 text-[11px] font-bold bg-white hover:bg-rose-100 text-rose-800 border border-rose-300 rounded-lg"
                          >
                            + بدلات
                          </button>
                          <button
                            type="button"
                            onClick={() => addExpenseRow('إيجار بوث', 'إيجار بوث ومساحة الإيفينت')}
                            className="px-2.5 py-1 text-[11px] font-bold bg-white hover:bg-rose-100 text-rose-800 border border-rose-300 rounded-lg"
                          >
                            + إيجار بوث
                          </button>
                          <button
                            type="button"
                            onClick={() => addExpenseRow('أخرى', '')}
                            className="px-2.5 py-1 text-[11px] font-bold bg-rose-700 hover:bg-rose-800 text-white rounded-lg"
                          >
                            + مصروف آخر
                          </button>
                        </div>
                      </div>

                      <div className="space-y-2">
                        {formExpenses.map((exp) => (
                          <div key={exp.id} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-white p-2 rounded-lg border border-rose-200">
                            <div className="sm:col-span-3">
                              <select
                                value={exp.type}
                                onChange={(e) => updateExpenseRow(exp.id, { type: e.target.value })}
                                className="w-full border border-slate-300 rounded-md p-1.5 font-bold text-rose-900 bg-rose-50/40"
                              >
                                <option value="بدلات">بدلات</option>
                                <option value="إيجار بوث">إيجار بوث</option>
                                <option value="انتقالات">انتقالات ونقل</option>
                                <option value="تجهيزات ودعاية">تجهيزات ودعاية</option>
                                <option value="ضيافة وإعاشة">ضيافة وإعاشة</option>
                                <option value="أخرى">مصروفات أخرى</option>
                              </select>
                            </div>
                            <div className="sm:col-span-5">
                              <input
                                type="text"
                                value={exp.statement}
                                onChange={(e) => updateExpenseRow(exp.id, { statement: e.target.value })}
                                placeholder="البيان (مثال: بدلات فريق البروموترز / إيجار بوث النادي)"
                                className="w-full border border-slate-300 rounded-md p-1.5"
                              />
                            </div>
                            <div className="sm:col-span-3 flex items-center gap-1">
                              <input
                                type="number"
                                min={0}
                                value={exp.amount}
                                onChange={(e) => updateExpenseRow(exp.id, { amount: Number(e.target.value) })}
                                placeholder="المبلغ"
                                className="w-full border border-slate-300 rounded-md p-1.5 font-mono font-bold text-rose-800"
                              />
                              <span className="text-[10px] text-slate-500 shrink-0">ج.م</span>
                            </div>
                            <div className="sm:col-span-1 text-left">
                              <button
                                type="button"
                                onClick={() => removeExpenseRow(exp.id)}
                                className="p-1 text-slate-400 hover:text-red-600"
                                title="حذف بند المصروف"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* 3. إيرادات أخرى (يتم تسجيل البيان والمبلغ) */}
                    <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200 space-y-3">
                      <div className="flex items-center justify-between">
                        <div>
                          <span className="font-bold text-blue-950 block">
                            3. إيرادات أخرى (تسجيل البيان والمبلغ)
                          </span>
                          <span className="text-[10px] text-blue-700">
                            إجمالي الإيرادات الأخرى: <strong className="font-mono">{liveTotalOtherRev.toLocaleString('ar-EG')} ج.م</strong>
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={addOtherRevenueRow}
                          className="px-2.5 py-1 text-[11px] font-bold bg-blue-700 hover:bg-blue-800 text-white rounded-lg flex items-center gap-1"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>إضافة بيان إيراد آخر</span>
                        </button>
                      </div>

                      <div className="space-y-2">
                        {formOtherRevenues.map((rev) => (
                          <div key={rev.id} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-white p-2 rounded-lg border border-blue-200">
                            <div className="sm:col-span-8">
                              <input
                                type="text"
                                value={rev.statement}
                                onChange={(e) => updateOtherRevenueRow(rev.id, { statement: e.target.value })}
                                placeholder="البيان (مثال: مساهمة شركة راعية، دعم إعلاني، تأجير ركن بالبوث...)"
                                className="w-full border border-slate-300 rounded-md p-1.5"
                              />
                            </div>
                            <div className="sm:col-span-3 flex items-center gap-1">
                              <input
                                type="number"
                                min={0}
                                value={rev.amount}
                                onChange={(e) => updateOtherRevenueRow(rev.id, { amount: Number(e.target.value) })}
                                placeholder="المبلغ"
                                className="w-full border border-slate-300 rounded-md p-1.5 font-mono font-bold text-blue-800"
                              />
                              <span className="text-[10px] text-slate-500 shrink-0">ج.م</span>
                            </div>
                            <div className="sm:col-span-1 text-left">
                              <button
                                type="button"
                                onClick={() => removeOtherRevenueRow(rev.id)}
                                className="p-1 text-slate-400 hover:text-red-600"
                                title="حذف بند الإيراد"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* 4. ملخص الحساب المالي التلقائي للإيفينت الخارجي */}
                    <div className="p-3.5 rounded-xl bg-slate-900 text-white space-y-2">
                      <div className="flex items-center justify-between border-b border-white/10 pb-2">
                        <span className="font-bold text-purple-300">
                          ملخص الحساب المالي للإيفينت الخارجي (فرع البيع: {liveSellingBranch})
                        </span>
                        <span className="font-mono text-[11px] text-emerald-300">
                          نسبة إجمالي الربح: %{formGrossProfitPct}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                        <div>
                          <span className="text-slate-400 block">إجمالي ربح المبيعات:</span>
                          <strong className="font-mono text-emerald-300">{liveGrossProfit.toLocaleString('ar-EG')} ج.م</strong>
                        </div>
                        <div>
                          <span className="text-slate-400 block">+ الإيرادات الأخرى:</span>
                          <strong className="font-mono text-blue-300">+{liveTotalOtherRev.toLocaleString('ar-EG')} ج.م</strong>
                        </div>
                        <div>
                          <span className="text-slate-400 block">- إجمالي المصاريف:</span>
                          <strong className="font-mono text-rose-300">-{liveTotalExpenses.toLocaleString('ar-EG')} ج.م</strong>
                        </div>
                        <div>
                          <span className="text-slate-400 block">= صافي ربح الإيفينت:</span>
                          <strong className={`font-mono text-sm ${liveNetProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                            {liveNetProfit >= 0 ? '+' : ''}{liveNetProfit.toLocaleString('ar-EG')} ج.م
                          </strong>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}

              <div>
                <label className="font-semibold text-slate-700 block mb-1">ملاحظات وتجهيزات الفعالية:</label>
                <textarea
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  rows={2}
                  className="w-full border border-slate-300 rounded-lg p-2"
                  placeholder="تفاصيل الأجهزة الترويجية، الهدايا، العينات المجانية..."
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsEventModalOpen(false)}
                  className="px-4 py-2 text-xs text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg shadow-xs"
                >
                  {editingEventId ? 'حفظ التعديلات وتحديث الخريطة السنوية' : 'حفظ وجدولة الإيفينت'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* نافذة إضافة / تعديل الجدول السنوي للبروموتر الدائم                     */}
      {/* ===================================================================== */}
      {isPermanentModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 max-w-lg w-full p-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {editingPermanentId ? 'تحديث بيانات الجدول السنوي للبروموتر الدائم' : 'إضافة بروموتر دائم للجدول السنوي'}
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  تحديد السنة، الشركة، الفرع، وأيام الأسبوع المعتمدة للسنة المالية <strong className="font-mono text-blue-700">{ppYear}</strong>
                </p>
              </div>
              <button onClick={() => setIsPermanentModalOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSavePermanentPromoter} className="mt-4 space-y-3.5 text-xs">
              {/* تحديد السنة المالية لجدول البروموتر */}
              <div className="p-3 rounded-xl bg-blue-50/80 border border-blue-200 flex flex-wrap items-center justify-between gap-2">
                <label className="font-extrabold text-blue-950 flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-blue-700" />
                  <span>سنة جدول البروموتر الدائم:</span>
                </label>
                <div className="flex flex-wrap items-center gap-1.5">
                  {[2026, 2027, 2028, 2029, 2030].map(yr => (
                    <button
                      key={yr}
                      type="button"
                      onClick={() => setPpYear(yr)}
                      className={`px-2.5 py-1 rounded-lg font-mono font-extrabold text-xs transition-colors cursor-pointer ${
                        ppYear === yr
                          ? 'bg-blue-700 text-white shadow-2xs'
                          : 'bg-white text-blue-950 border border-blue-200 hover:bg-blue-100'
                      }`}
                    >
                      {yr}
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">الشركة الشريكة:</label>
                  {companies.length > 0 ? (
                    <select
                      value={ppCompanyId}
                      onChange={(e) => setPpCompanyId(e.target.value)}
                      className="w-full border border-slate-300 rounded-lg p-2 bg-white"
                    >
                      {companies.map(c => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      value={ppCustomCompanyName}
                      onChange={(e) => setPpCustomCompanyName(e.target.value)}
                      placeholder="أدخل اسم الشركة الشريكة"
                      className="w-full border border-slate-300 rounded-lg p-2 bg-white focus:outline-none focus:ring-1 focus:ring-blue-600"
                      required
                    />
                  )}
                </div>

                <div>
                  <label className="font-semibold text-slate-700 block mb-1">الفرع المحدد بالجدول السنوي:</label>
                  <select
                    value={ppBranchId}
                    onChange={(e) => setPpBranchId(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg p-2 bg-white"
                  >
                    {branches.map(b => (
                      <option key={b.id} value={b.id}>{b.code} - {b.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">اسم البروموتر الدائم:</label>
                  <input
                    type="text"
                    value={ppPromoterName}
                    onChange={(e) => setPpPromoterName(e.target.value)}
                    placeholder="الاسم الثلاثي للبروموتر"
                    className="w-full border border-slate-300 rounded-lg p-2"
                    required
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">رقم الهاتف:</label>
                  <input
                    type="text"
                    value={ppPromoterPhone}
                    onChange={(e) => setPpPromoterPhone(e.target.value)}
                    placeholder="010XXXXXXXX"
                    className="w-full border border-slate-300 rounded-lg p-2 font-mono"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">خط المنتجات / القسم المسؤول عنه:</label>
                <input
                  type="text"
                  value={ppProductLine}
                  onChange={(e) => setPpProductLine(e.target.value)}
                  placeholder="مثال: منتجات العناية بالبشرة وواقيات الشمس"
                  className="w-full border border-slate-300 rounded-lg p-2"
                  required
                />
              </div>

              {/* اختيار أيام الأسبوع */}
              <div>
                <label className="font-semibold text-slate-700 block mb-1.5">
                  أيام الأسبوع المحددة بالجدول السنوي ({ppAssignedDays.length} أيام أسبوعياً):
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {WEEK_DAYS.map(day => {
                    const active = ppAssignedDays.includes(day);
                    return (
                      <button
                        type="button"
                        key={day}
                        onClick={() => toggleWeekDay(day)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all ${
                          active
                            ? 'bg-blue-700 text-white border-blue-700 shadow-2xs'
                            : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {active ? '✓ ' : ''}{day}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">مواعيد الشفت اليومي:</label>
                  <input
                    type="text"
                    value={ppShiftHours}
                    onChange={(e) => setPpShiftHours(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg p-2"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">حجم المبيعات المستهدف شهرياً (ج.م):</label>
                  <input
                    type="number"
                    value={ppMonthlyTarget}
                    onChange={(e) => setPpMonthlyTarget(Number(e.target.value))}
                    className="w-full border border-slate-300 rounded-lg p-2 font-mono font-bold text-emerald-800"
                    required
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsPermanentModalOpen(false)}
                  className="px-4 py-2 text-xs text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-lg shadow-xs"
                >
                  حفظ في الجدول السنوي
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* نافذة إدارة حضور البروموترز وتوثيق مبيعاتهم المباشرة لفعالية محددة */}
      {activePromoterEvent && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 max-w-xl w-full p-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div>
                <h3 className="text-sm font-bold text-slate-900">سجل حضور ومبيعات البروموترز بالفعالية</h3>
                <p className="text-xs text-slate-500 mt-0.5">{activePromoterEvent.title} · {activePromoterEvent.branchName}</p>
              </div>
              <button onClick={() => setActivePromoterEventId(null)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-4 space-y-3 max-h-96 overflow-y-auto">
              {activePromoterEvent.promoters.map((p) => (
                <div key={p.id} className="p-3 rounded-lg border border-slate-200 bg-slate-50/70 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="font-bold text-slate-900 text-sm block">{p.name}</span>
                      <span className="text-slate-500 font-mono text-[11px]">{p.phone}</span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => updatePromoterStatus(activePromoterEvent.id, p.id, 'present')}
                        className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors ${
                          p.status === 'present'
                            ? 'bg-emerald-700 text-white'
                            : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        حاضر بالفرع
                      </button>
                      <button
                        onClick={() => updatePromoterStatus(activePromoterEvent.id, p.id, 'absent')}
                        className={`px-2 py-1 rounded text-xs transition-colors ${
                          p.status === 'absent'
                            ? 'bg-red-700 text-white'
                            : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        غائب
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-200 text-slate-600">
                    <span>وقت تسجيل الحضور: <strong className="font-mono text-slate-800">{p.checkInTime || 'لم يسجل'}</strong></span>
                    <div className="flex items-center gap-2">
                      <span>المبيعات المحققة:</span>
                      <input
                        type="number"
                        defaultValue={p.salesAchieved}
                        onBlur={(e) => updatePromoterStatus(activePromoterEvent.id, p.id, p.status, Number(e.target.value))}
                        className="w-24 border border-slate-300 rounded px-2 py-0.5 font-mono font-bold text-emerald-800 bg-white text-left"
                      />
                      <span>ج.م</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-4 pt-3 border-t border-slate-200 flex justify-end">
              <button
                onClick={() => setActivePromoterEventId(null)}
                className="px-4 py-1.5 text-xs font-bold text-white bg-slate-900 rounded-lg hover:bg-slate-800"
              >
                إغلاق وتحديث السجل
              </button>
            </div>
          </div>
        </div>
      )}

      {/* نافذة مشاركة وإرسال اللينك الخارجي لحجز الإيفينتات الداخلية والخارجية */}
      {isShareLinkModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-2xl w-full p-6 space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div className="flex items-center gap-2.5">
                <div className="p-2.5 rounded-xl bg-orange-100 text-orange-800">
                  <Link2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">
                    إرسال ومشاركة لينك الحجز الخارجي للإيفينتات (Indoor & Outdoor)
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    يمكنك إرسال الرابط للشركات الراعية أو فرق التنظيم لتسجيل بيانات الإيفينت مباشرة بدون الدخول للوحة الإدارة
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsShareLinkModalOpen(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3.5 text-xs">
              {/* 1. اللينك الموحد */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-slate-900 text-sm flex items-center gap-1.5">
                    <Share2 className="w-4 h-4 text-orange-700" />
                    <span>1. لينك حجز موحد (يتيح اختيار إيفينت داخلي Indoor أو خارجي Outdoor)</span>
                  </span>
                  <span className="bg-orange-100 text-orange-800 text-[10px] font-bold px-2.5 py-0.5 rounded-full">
                    موصى به للشركات
                  </span>
                </div>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={getExternalBookingUrl('all')}
                    className="flex-1 bg-white border border-slate-300 rounded-lg px-3 py-2 font-mono text-[11px] text-slate-700 select-all"
                    dir="ltr"
                  />
                  <button
                    type="button"
                    onClick={() => handleCopyExternalLink('all')}
                    className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold flex items-center justify-center gap-1.5 shrink-0"
                  >
                    {copiedLinkType === 'all' ? (
                      <>
                        <Check className="w-4 h-4 text-emerald-400" />
                        <span>تم النسخ</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" />
                        <span>نسخ اللينك</span>
                      </>
                    )}
                  </button>
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(
                      `مرحباً، يمكنكم حجز وتنسيق الإيفينتات الداخلية والخارجية لدى مجموعة صيدليات طاي مباشرة عبر الرابط التالي:\n${getExternalBookingUrl('all')}`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center justify-center gap-1.5 shrink-0"
                  >
                    <span>إرسال واتساب</span>
                  </a>
                </div>
              </div>

              {/* 2. لينك الإيفينتات الداخلية فقط */}
              <div className="p-4 rounded-xl bg-emerald-50/60 border border-emerald-200 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-emerald-950 text-sm flex items-center gap-1.5">
                    <Store className="w-4 h-4 text-emerald-700" />
                    <span>2. لينك مخصص لحجز الإيفينتات الداخلية بالفروع (Indoor Events - قاعدة يوم 22)</span>
                  </span>
                </div>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={getExternalBookingUrl('indoor')}
                    className="flex-1 bg-white border border-emerald-300 rounded-lg px-3 py-2 font-mono text-[11px] text-slate-700 select-all"
                    dir="ltr"
                  />
                  <button
                    type="button"
                    onClick={() => handleCopyExternalLink('indoor')}
                    className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold flex items-center justify-center gap-1.5 shrink-0"
                  >
                    {copiedLinkType === 'indoor' ? (
                      <>
                        <Check className="w-4 h-4" />
                        <span>تم النسخ</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" />
                        <span>نسخ اللينك</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsShareLinkModalOpen(false);
                      setPreviewExternalScope('internal_branch');
                    }}
                    className="px-3 py-2 rounded-lg bg-white hover:bg-emerald-100 text-emerald-900 border border-emerald-300 font-bold shrink-0"
                  >
                    معاينة
                  </button>
                </div>
              </div>

              {/* 3. لينك الإيفينتات الخارجية فقط */}
              <div className="p-4 rounded-xl bg-purple-50/60 border border-purple-200 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-purple-950 text-sm flex items-center gap-1.5">
                    <Tent className="w-4 h-4 text-purple-700" />
                    <span>3. لينك مخصص لحجز الإيفينتات والقوافل الخارجية (Outdoor Events)</span>
                  </span>
                </div>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={getExternalBookingUrl('outdoor')}
                    className="flex-1 bg-white border border-purple-300 rounded-lg px-3 py-2 font-mono text-[11px] text-slate-700 select-all"
                    dir="ltr"
                  />
                  <button
                    type="button"
                    onClick={() => handleCopyExternalLink('outdoor')}
                    className="px-4 py-2 rounded-lg bg-purple-700 hover:bg-purple-800 text-white font-bold flex items-center justify-center gap-1.5 shrink-0"
                  >
                    {copiedLinkType === 'outdoor' ? (
                      <>
                        <Check className="w-4 h-4" />
                        <span>تم النسخ</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" />
                        <span>نسخ اللينك</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsShareLinkModalOpen(false);
                      setPreviewExternalScope('outdoor_campaign');
                    }}
                    className="px-3 py-2 rounded-lg bg-white hover:bg-purple-100 text-purple-900 border border-purple-300 font-bold shrink-0"
                  >
                    معاينة
                  </button>
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setIsShareLinkModalOpen(false);
                  setPreviewExternalScope('all');
                }}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold"
              >
                <ExternalLink className="w-4 h-4" />
                <span>فتح ومعاينة بوابة حجز الإيفينتات الخارجية الآن</span>
              </button>

              <button
                type="button"
                onClick={() => setIsShareLinkModalOpen(false)}
                className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-lg"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* نافذة الرد الرسمي على طلب حجز الإيفينت (يظهر لصاحب الطلب برقم المرجع) */}
      {/* ===================================================================== */}
      {replyingEvent && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto">
          <form
            onSubmit={handleSaveAdminReply}
            className="bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl border border-orange-200 max-w-xl w-full p-4 sm:p-6 space-y-4 sm:space-y-5 text-xs max-h-[92vh] overflow-y-auto safe-area-pb"
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="inline-flex items-center gap-1 bg-slate-900 text-amber-400 font-mono text-xs font-extrabold px-2.5 py-0.5 rounded-lg">
                    <Hash className="w-3.5 h-3.5" />
                    <span>{replyingEvent.requestNumber || replyingEvent.id.slice(0, 8)}</span>
                  </span>
                  <span className="text-[11px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                    يظهر لصاحب الطلب فور الحفظ
                  </span>
                </div>
                <h3 className="text-base font-extrabold text-slate-900 mt-1.5">
                  الرد الرسمي على طلب الإيفينت — {replyingEvent.companyName}
                </h3>
                <p className="text-slate-500 mt-0.5">
                  الفرع: <strong className="text-slate-800">{replyingEvent.branchName}</strong> · الفترة:{' '}
                  <strong className="font-mono text-slate-800">
                    {replyingEvent.startDate} ← {replyingEvent.endDate}
                  </strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReplyingEvent(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block font-extrabold text-slate-800 mb-1.5">
                  حالة القرار / الموافقة على الطلب:
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {[
                    {
                      id: 'preliminary_approved' as const,
                      label: 'موافقة مبدئية (مدير التسويق)',
                      activeCls: 'border-indigo-600 bg-indigo-50 text-indigo-950'
                    },
                    {
                      id: 'approved' as const,
                      label: 'اعتماد وموافقة نهائية ✓',
                      activeCls: 'border-emerald-600 bg-emerald-50 text-emerald-950'
                    },
                    {
                      id: 'rejected' as const,
                      label: 'رفض / اعتذار عن الموعد',
                      activeCls: 'border-red-600 bg-red-50 text-red-950'
                    },
                    {
                      id: 'pending_approval' as const,
                      label: 'قيد المراجعة مع إرسال ملاحظة',
                      activeCls: 'border-amber-600 bg-amber-50 text-amber-950'
                    }
                  ].map(opt => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setReplyDecision(opt.id)}
                      className={`p-2.5 rounded-xl border-2 text-right font-extrabold transition-all cursor-pointer ${
                        replyDecision === opt.id
                          ? opt.activeCls
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block font-extrabold text-slate-800 mb-1">
                  نص رد الإدارة الموجه للشركة (يظهر عند الاستعلام برقم الطلب):
                </label>
                <textarea
                  rows={3}
                  value={replyMessage}
                  onChange={e => setReplyMessage(e.target.value)}
                  placeholder="مثال: تمت الموافقة على تنفيذ الإيفينت في المواعيد المطلوبة، يرجى إرسال أسماء البروموترز قبل الموعد بـ 48 ساعة..."
                  className="w-full border border-slate-300 focus:border-orange-600 rounded-xl p-3 text-xs font-semibold focus:outline-none"
                  required
                />
              </div>

              {replyingEvent.requestNumber &&
                rawEvents.filter(item => item.requestNumber === replyingEvent.requestNumber).length > 1 && (
                  <label className="flex items-center gap-2.5 p-3 rounded-xl bg-amber-50 border border-amber-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={applyReplyToSameRequest}
                      onChange={e => setApplyReplyToSameRequest(e.target.checked)}
                      className="w-4 h-4 rounded text-orange-600"
                    />
                    <span className="font-bold text-amber-950">
                      تطبيق نفس القرار ونص الرد على جميع الفروع التابعة لنفس رقم الطلب (
                      {rawEvents.filter(item => item.requestNumber === replyingEvent.requestNumber).length} فروع)
                    </span>
                  </label>
                )}
              {replyingEvent.auditLog && replyingEvent.auditLog.length > 0 && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-slate-800">
                    <Clock className="w-3.5 h-3.5 text-slate-600" />
                    <span>سجل القرارات والتعديلات ({replyingEvent.auditLog.length})</span>
                  </div>
                  <div className="max-h-32 overflow-y-auto space-y-1.5 pl-1">
                    {[...replyingEvent.auditLog].reverse().map(entry => (
                      <div key={entry.id} className="text-[11px] flex flex-wrap items-center justify-between gap-2 bg-white px-2.5 py-1.5 rounded-lg border border-slate-200">
                        <span className="font-bold text-slate-800">
                          {entry.actorName} ·{' '}
                          <span className="text-orange-800">
                            {entry.action === 'approved'
                              ? 'اعتماد نهائي'
                              : entry.action === 'preliminary_approved'
                              ? 'موافقة مبدئية'
                              : entry.action === 'rejected'
                              ? 'رفض'
                              : entry.action === 'created'
                              ? 'إنشاء الطلب'
                              : entry.action === 'replied'
                              ? 'رد'
                              : 'تحديث'}
                          </span>
                        </span>
                        <span className="text-[10px] font-mono text-slate-500">
                          {new Date(entry.timestamp).toLocaleString('ar-EG')}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
              {(() => {
                const targetSiblings =
                  applyReplyToSameRequest && replyingEvent.requestNumber
                    ? rawEvents.filter(item => item.requestNumber === replyingEvent.requestNumber)
                    : [replyingEvent];
                const wa = buildWhatsAppApprovalLink({
                  companyName: replyingEvent.companyName,
                  phone: replyingEvent.requesterPhone,
                  requestNumber: replyingEvent.requestNumber,
                  scope: replyingEvent.scope,
                  approvalStatus: replyDecision,
                  adminResponseNote: replyMessage,
                  branchSummaries: targetSiblings.map(item => ({
                    branchName: item.branchName,
                    startDate: item.startDate,
                    endDate: item.endDate
                  }))
                });
                return (
                  <a
                    href={wa.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-green-600 hover:bg-green-700 text-white font-extrabold shadow-xs"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>إرسال الرد عبر واتساب</span>
                  </a>
                );
              })()}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setReplyingEvent(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-orange-700 to-amber-600 hover:from-orange-800 hover:to-amber-700 text-white font-extrabold shadow-xs cursor-pointer"
                >
                  حفظ وإرسال الرد لصاحب الطلب
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* نافذة التحذير عند محاولة الموافقة المبدئية على إيفينت داخلي في فرع ويوم محجوز مسبقاً لشركة أخرى */}
      {pendingConflictWarning && (
        <div className="fixed inset-0 z-[70] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border-2 border-rose-400 max-w-2xl w-full overflow-hidden">
            {/* رأس التحذير */}
            <div className="bg-gradient-to-l from-rose-700 via-red-600 to-rose-700 text-white px-5 py-4 flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-white/20 border border-white/30 flex items-center justify-center shrink-0 mt-0.5">
                  <AlertTriangle className="w-6 h-6 text-amber-200" />
                </div>
                <div>
                  <span className="text-[11px] font-extrabold bg-black/25 px-2.5 py-0.5 rounded-full text-amber-200">
                    رسالة تحذيرية · تعارض حجز إيفينت داخل الفرع
                  </span>
                  <h3 className="text-base font-extrabold mt-1">
                    تنبيه: هذا اليوم والفرع تمّت الموافقة عليه وحجزه مسبقاً لشركة أخرى!
                  </h3>
                  <p className="text-xs text-rose-100 mt-0.5">
                    يوجد حجز إيفينت داخلي موافق عليه بالفعل في نفس الفرع وفي نفس التاريخ. راجع تفاصيل الشركة المحجوز لها قبل اتخاذ القرار:
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPendingConflictWarning(null)}
                className="text-white/80 hover:text-white p-1 rounded-lg hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* تفاصيل كل تعارض مع اسم الشركة المحجوز لها بوضوح */}
            <div className="p-5 space-y-3 max-h-[60vh] overflow-y-auto text-xs">
              {pendingConflictWarning.conflictEntries.map((entry) => (
                <div
                  key={entry.targetEvent.id}
                  className="rounded-xl border-2 border-rose-200 bg-rose-50/50 p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-rose-200/80">
                    <div>
                      <span className="text-[10px] font-bold text-slate-500 block">
                        الطلب الجاري الموافقة المبدئية عليه:
                      </span>
                      <strong className="text-sm font-extrabold text-slate-900">
                        {entry.targetEvent.companyName} — {entry.targetEvent.branchName}
                      </strong>
                      <span className="block text-[11px] text-slate-600 mt-0.5">
                        {entry.targetEvent.title}
                      </span>
                    </div>
                    <span className="font-mono font-extrabold text-[11px] bg-white border border-slate-200 text-slate-800 px-2.5 py-1 rounded-lg">
                      {entry.targetEvent.startDate} ← {entry.targetEvent.endDate}
                    </span>
                  </div>

                  <div className="space-y-2">
                    <span className="text-[11px] font-extrabold text-rose-800 flex items-center gap-1.5">
                      <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                      <span>محجوز وموافق عليه مسبقاً لصالح:</span>
                    </span>

                    {entry.conflicts.map((cf, idx) => (
                      <div
                        key={`${cf.existingEvent.id}-${idx}`}
                        className="p-3 rounded-xl bg-white border-2 border-rose-300 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1 bg-rose-100 text-rose-950 border border-rose-300 px-2.5 py-0.5 rounded-lg font-extrabold text-xs">
                              <Building2 className="w-3.5 h-3.5 text-rose-700" />
                              <span>محجوز لشركة: {cf.existingEvent.companyName}</span>
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold border ${
                                cf.existingEvent.approvalStatus === 'approved'
                                  ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                                  : 'bg-indigo-100 text-indigo-900 border-indigo-300'
                              }`}
                            >
                              {cf.existingEvent.approvalStatus === 'approved'
                                ? 'معتمد نهائياً ✓✓'
                                : 'موافقة مبدئية ✓'}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-700 font-semibold">
                            الفرع: <strong className="text-slate-900">{cf.sharedBranchName}</strong> · الإيفينت:{' '}
                            <strong className="text-slate-900">{cf.existingEvent.title}</strong>
                          </div>
                        </div>

                        <div className="text-right sm:text-left shrink-0 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5">
                          <span className="text-[10px] font-bold text-rose-700 block">التاريخ المتعارض:</span>
                          <span className="font-mono font-extrabold text-rose-950 text-[11px]">
                            {formatOverlapDateRangeAr(cf.overlapStart, cf.overlapEnd)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            {/* أزرار اتخاذ القرار */}
            <div className="px-5 py-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
              <button
                type="button"
                onClick={() => setPendingConflictWarning(null)}
                className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-extrabold cursor-pointer shadow-xs"
              >
                إلغاء وعدم الموافقة الآن
              </button>

              <div className="flex flex-wrap items-center gap-2">
                {pendingConflictWarning.mode === 'batch_respond' &&
                  pendingConflictWarning.cleanEventIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => handleConfirmPendingConflictAction(true)}
                      className="px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-extrabold cursor-pointer shadow-xs"
                    >
                      الموافقة على غير المتعارض فقط ({pendingConflictWarning.cleanEventIds.length})
                    </button>
                  )}

                <button
                  type="button"
                  onClick={() => handleConfirmPendingConflictAction(false)}
                  className="px-4 py-2.5 rounded-xl bg-rose-100 hover:bg-rose-200 text-rose-900 border border-rose-300 font-extrabold cursor-pointer"
                >
                  تأكيد الموافقة المبدئية رغم التعارض
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
