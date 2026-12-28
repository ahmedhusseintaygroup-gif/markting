import React, { useState, useMemo } from 'react';
import { MarketingEvent } from '../types';
import {
  findIndoorConflictsForEvent,
  formatOverlapDateRangeAr
} from '../lib/eventConflicts';
import { buildWhatsAppApprovalLink } from '../lib/whatsappHelper';
import {
  AlertTriangle,
  Building2,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronUp,
  Clock,
  Edit3,
  Hash,
  MessageCircle,
  MessageSquareText,
  Search,
  Store,
  Tag,
  Tent,
  Trash2,
  Users,
  X,
  XCircle,
  Calendar,
  Sparkles
} from 'lucide-react';

export interface CompanyEventsGroupedPanelProps {
  events: MarketingEvent[];
  allEvents?: MarketingEvent[];
  accentTheme?: 'emerald' | 'purple' | 'slate';
  showScopeFilter?: boolean;
  canManageEvents: boolean;
  canPreliminaryApprove: boolean;
  canFinalApprove: boolean;
  externalSearchQuery?: string;
  onPreliminaryApproveSingle: (eventId: string) => void;
  onFinalApproveSingle: (eventId: string) => void;
  onBatchRespond: (
    eventIds: string[],
    payload: {
      approvalStatus: NonNullable<MarketingEvent['approvalStatus']>;
      adminResponseNote: string;
      noteOnlyIds?: string[];
    }
  ) => boolean | void;
  onOpenReplyModal: (ev: MarketingEvent) => void;
  onOpenPromotersModal: (eventId: string) => void;
  onOpenEditModal: (ev: MarketingEvent) => void;
  onDeleteEvent: (eventId: string) => void;
  defaultApprovalFilter?: ApprovalFilter;
  emptyTitle?: string;
  emptySubtitle?: string;
}

type ApprovalFilter = 'all' | 'pending_approval' | 'preliminary_approved' | 'approved' | 'rejected';

interface CompanyGroup {
  companyKey: string;
  companyName: string;
  items: MarketingEvent[];
  indoorCount: number;
  outdoorCount: number;
  pendingIds: string[];
  preliminaryIds: string[];
  approvedIds: string[];
  rejectedIds: string[];
  unapprovedIds: string[];
  totalTargetSales: number;
  totalActualSales: number;
  uniqueBranchesCount: number;
}

export const CompanyEventsGroupedPanel: React.FC<CompanyEventsGroupedPanelProps> = ({
  events,
  allEvents,
  accentTheme = 'emerald',
  showScopeFilter = false,
  canManageEvents,
  canPreliminaryApprove,
  canFinalApprove,
  externalSearchQuery = '',
  onPreliminaryApproveSingle,
  onFinalApproveSingle,
  onBatchRespond,
  onOpenReplyModal,
  onOpenPromotersModal,
  onOpenEditModal,
  onDeleteEvent,
  defaultApprovalFilter = 'all',
  emptyTitle = 'لا توجد فعاليات مطابقة للعرض حالياً',
  emptySubtitle = 'جرّب تغيير خيارات التصفية أو تسجيل فعالية جديدة.'
}) => {
  const [localSearch, setLocalSearch] = useState<string>('');
  const [approvalFilter, setApprovalFilter] = useState<ApprovalFilter>(defaultApprovalFilter);
  const [conflictOnly, setConflictOnly] = useState<boolean>(false);
  const [scopeFilter, setScopeFilter] = useState<'all' | 'internal_branch' | 'outdoor_campaign'>('all');
  const [collapsedCompanies, setCollapsedCompanies] = useState<Record<string, boolean>>({});
  const [copiedReq, setCopiedReq] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [auditModalEvent, setAuditModalEvent] = useState<MarketingEvent | null>(null);

  // رد موحد سريع على مستوى الشركة بالكامل
  const [companyReplyTarget, setCompanyReplyTarget] = useState<CompanyGroup | null>(null);
  const [companyReplyDecision, setCompanyReplyDecision] = useState<
    NonNullable<MarketingEvent['approvalStatus']>
  >('approved');
  const [companyReplyNote, setCompanyReplyNote] = useState<string>('');
  const [companyReplyOnlyPending, setCompanyReplyOnlyPending] = useState<boolean>(true);
  const [companyReplyBroadcastNote, setCompanyReplyBroadcastNote] = useState<boolean>(true);
  const [draftNotesByCompany, setDraftNotesByCompany] = useState<Record<string, string>>({});

  const showQuickToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3200);
  };

  const combinedSearch = (externalSearchQuery || localSearch).trim().toLowerCase();

  // حساب عدادات حالات الموافقة قبل التصفية حسب الحالة
  const statusCounts = useMemo(() => {
    const base = events.filter(ev => {
      if (showScopeFilter && scopeFilter !== 'all' && ev.scope !== scopeFilter) return false;
      if (!combinedSearch) return true;
      return (
        ev.companyName.toLowerCase().includes(combinedSearch) ||
        ev.branchName.toLowerCase().includes(combinedSearch) ||
        ev.title.toLowerCase().includes(combinedSearch) ||
        (ev.requestNumber || '').toLowerCase().includes(combinedSearch) ||
        (ev.requesterPhone || '').toLowerCase().includes(combinedSearch)
      );
    });
    const conflictPool = allEvents || events;
    const conflictIds = new Set<string>();
    base.forEach(ev => {
      if (ev.scope === 'internal_branch' && findIndoorConflictsForEvent(ev, conflictPool).length > 0) {
        conflictIds.add(ev.id);
      }
    });
    return {
      all: base.length,
      pending: base.filter(e => !e.approvalStatus || e.approvalStatus === 'pending_approval').length,
      preliminary: base.filter(e => e.approvalStatus === 'preliminary_approved').length,
      approved: base.filter(e => e.approvalStatus === 'approved').length,
      rejected: base.filter(e => e.approvalStatus === 'rejected').length,
      conflicts: conflictIds.size,
      conflictIds,
      base
    };
  }, [events, allEvents, showScopeFilter, scopeFilter, combinedSearch]);

  const filteredEvents = useMemo(() => {
    return statusCounts.base.filter(ev => {
      const st = ev.approvalStatus || 'pending_approval';
      if (approvalFilter !== 'all' && st !== approvalFilter) return false;
      if (conflictOnly && !statusCounts.conflictIds.has(ev.id)) return false;
      return true;
    });
  }, [statusCounts.base, statusCounts.conflictIds, approvalFilter, conflictOnly]);

  // التجميع حسب اسم الشركة الحاجزة مع ترتيب الشركات التي لديها طلبات بانتظار الموافقة أولاً
  const companyGroups = useMemo<CompanyGroup[]>(() => {
    const map = new Map<string, MarketingEvent[]>();
    filteredEvents.forEach(ev => {
      const cleanName = (ev.companyName || 'شركة غير محددة').trim();
      const key = cleanName.toLowerCase();
      const arr = map.get(key) || [];
      arr.push(ev);
      map.set(key, arr);
    });

    const groups: CompanyGroup[] = Array.from(map.entries()).map(([companyKey, items]) => {
      const sortedItems = [...items].sort((a, b) => {
        const score = (st?: MarketingEvent['approvalStatus']) =>
          !st || st === 'pending_approval' ? 0 : st === 'preliminary_approved' ? 1 : st === 'approved' ? 2 : 3;
        const diff = score(a.approvalStatus) - score(b.approvalStatus);
        if (diff !== 0) return diff;
        return (a.startDate || '').localeCompare(b.startDate || '');
      });

      const pendingIds = sortedItems
        .filter(e => !e.approvalStatus || e.approvalStatus === 'pending_approval')
        .map(e => e.id);
      const preliminaryIds = sortedItems
        .filter(e => e.approvalStatus === 'preliminary_approved')
        .map(e => e.id);
      const approvedIds = sortedItems
        .filter(e => e.approvalStatus === 'approved')
        .map(e => e.id);
      const rejectedIds = sortedItems
        .filter(e => e.approvalStatus === 'rejected')
        .map(e => e.id);
      const unapprovedIds = sortedItems
        .filter(e => e.approvalStatus !== 'approved')
        .map(e => e.id);

      const branchSet = new Set(sortedItems.map(e => e.branchName || e.branchId));

      return {
        companyKey,
        companyName: sortedItems[0]?.companyName || 'شركة غير محددة',
        items: sortedItems,
        indoorCount: sortedItems.filter(e => e.scope === 'internal_branch').length,
        outdoorCount: sortedItems.filter(e => e.scope === 'outdoor_campaign').length,
        pendingIds,
        preliminaryIds,
        approvedIds,
        rejectedIds,
        unapprovedIds,
        totalTargetSales: sortedItems.reduce((s, e) => s + (Number(e.targetSalesRevenue) || 0), 0),
        totalActualSales: sortedItems.reduce((s, e) => s + (Number(e.actualSalesRevenue) || 0), 0),
        uniqueBranchesCount: branchSet.size
      };
    });

    return groups.sort((a, b) => {
      const aWaiting = a.pendingIds.length + a.preliminaryIds.length;
      const bWaiting = b.pendingIds.length + b.preliminaryIds.length;
      if (bWaiting !== aWaiting) return bWaiting - aWaiting;
      if (b.items.length !== a.items.length) return b.items.length - a.items.length;
      return a.companyName.localeCompare(b.companyName, 'ar');
    });
  }, [filteredEvents]);

  const toggleCompanyCollapse = (companyKey: string) => {
    setCollapsedCompanies(prev => ({
      ...prev,
      [companyKey]: !prev[companyKey]
    }));
  };

  const setAllCollapsed = (collapsed: boolean) => {
    const next: Record<string, boolean> = {};
    companyGroups.forEach(g => {
      next[g.companyKey] = collapsed;
    });
    setCollapsedCompanies(next);
  };

  const handleQuickCompanyPreliminaryApprove = (group: CompanyGroup) => {
    if (group.pendingIds.length === 0) return;
    const applied = onBatchRespond(group.pendingIds, {
      approvalStatus: 'preliminary_approved',
      adminResponseNote: `تمت الموافقة المبدئية على طلبات شركة ${group.companyName} (${group.pendingIds.length} فعالية) وجارٍ الاعتماد النهائي.`
    });
    if (applied !== false) {
      showQuickToast(
        `تمت الموافقة المبدئية على (${group.pendingIds.length}) فعاليات لشركة ${group.companyName} بنجاح ✓`
      );
    }
  };

  const handleQuickCompanyFinalApprove = (group: CompanyGroup) => {
    if (group.unapprovedIds.length === 0) return;
    const applied = onBatchRespond(group.unapprovedIds, {
      approvalStatus: 'approved',
      adminResponseNote: `تمت الموافقة والاعتماد النهائي على جميع فعاليات شركة ${group.companyName} (${group.unapprovedIds.length} فعالية) في المواعيد المحددة.`
    });
    if (applied !== false) {
      showQuickToast(
        `تم الاعتماد النهائي لـ (${group.unapprovedIds.length}) فعاليات لشركة ${group.companyName} بنجاح ✓`
      );
    }
  };

  const getSiblingRequestItems = (group: CompanyGroup): MarketingEvent[] => {
    const reqNums = new Set(
      group.items.map(i => (i.requestNumber || '').trim()).filter(Boolean)
    );
    const pool = allEvents && allEvents.length > 0 ? allEvents : events;
    const itemIdSet = new Set(group.items.map(i => i.id));
    if (reqNums.size === 0) return [];
    return pool.filter(
      ev => !itemIdSet.has(ev.id) && ev.requestNumber && reqNums.has(ev.requestNumber.trim())
    );
  };

  const getLatestGroupNote = (items: MarketingEvent[]): string => {
    const withNotes = items.filter(i => i.adminResponseNote && i.adminResponseNote.trim());
    if (withNotes.length === 0) return '';
    const sorted = [...withNotes].sort((a, b) =>
      (b.adminRespondedAt || '').localeCompare(a.adminRespondedAt || '')
    );
    return (sorted[0]?.adminResponseNote || '').trim();
  };

  const openCompanyUnifiedReply = (group: CompanyGroup) => {
    const siblings = getSiblingRequestItems(group);
    const existingNote = getLatestGroupNote([...group.items, ...siblings]);
    setCompanyReplyTarget(group);
    setCompanyReplyDecision(canFinalApprove ? 'approved' : 'preliminary_approved');
    setCompanyReplyNote(draftNotesByCompany[group.companyKey] ?? existingNote);
    setCompanyReplyOnlyPending(group.unapprovedIds.length > 0 && group.approvedIds.length > 0);
    setCompanyReplyBroadcastNote(true);
  };

  const submitCompanyUnifiedReply = (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyReplyTarget) return;
    const targetIds = companyReplyOnlyPending
      ? companyReplyTarget.unapprovedIds.length > 0
        ? companyReplyTarget.unapprovedIds
        : companyReplyTarget.items.map(i => i.id)
      : companyReplyTarget.items.map(i => i.id);

    const statusIdSet = new Set(targetIds);
    const trimmedCustomNote = companyReplyNote.trim();
    const finalNote =
      trimmedCustomNote ||
      (companyReplyDecision === 'approved'
        ? `تم الاعتماد النهائي لفعاليات شركة ${companyReplyTarget.companyName}.`
        : companyReplyDecision === 'preliminary_approved'
        ? `تمت الموافقة المبدئية لفعاليات شركة ${companyReplyTarget.companyName}.`
        : `تم تحديث حالة طلبات شركة ${companyReplyTarget.companyName}.`);

    // تعميم نص الملاحظة على باقي فروع نفس الطلب أو الشركة (بما فيها المعتمدة أو المخفية بالفلتر) دون تغيير حالتها
    const siblingItems = getSiblingRequestItems(companyReplyTarget);
    const noteOnlyIds =
      companyReplyBroadcastNote && finalNote
        ? Array.from(
            new Set(
              [...companyReplyTarget.items, ...siblingItems]
                .map(i => i.id)
                .filter(id => !statusIdSet.has(id))
            )
          )
        : [];

    const applied = onBatchRespond(targetIds, {
      approvalStatus: companyReplyDecision,
      adminResponseNote: finalNote,
      noteOnlyIds: noteOnlyIds.length > 0 ? noteOnlyIds : undefined
    });

    if (applied === false) {
      setDraftNotesByCompany(prev => ({
        ...prev,
        [companyReplyTarget.companyKey]: companyReplyNote
      }));
      showQuickToast(
        'تم فتح تنبيه التعارض — راجع التعارضات لتأكيد حفظ الرد وتعميم الملاحظات ✓'
      );
      setCompanyReplyTarget(null);
      return;
    }

    setDraftNotesByCompany(prev => {
      if (!(companyReplyTarget.companyKey in prev)) return prev;
      const next = { ...prev };
      delete next[companyReplyTarget.companyKey];
      return next;
    });
    const extraMsg =
      noteOnlyIds.length > 0
        ? ` وتعميم الملاحظة على (${noteOnlyIds.length}) فرع/فعالية أخرى`
        : '';
    showQuickToast(
      `تم حفظ الرد الموحد وتطبيقه على (${targetIds.length}) فعالية${extraMsg} لشركة ${companyReplyTarget.companyName} ✓`
    );
    setCompanyReplyTarget(null);
  };

  const headerAccent =
    accentTheme === 'purple'
      ? 'from-purple-50 via-fuchsia-50/40 to-white border-purple-200'
      : accentTheme === 'slate'
      ? 'from-orange-50 via-amber-50/50 to-white border-orange-200'
      : 'from-emerald-50 via-teal-50/40 to-white border-emerald-200';

  const iconAccent =
    accentTheme === 'purple'
      ? 'bg-purple-700 text-white'
      : accentTheme === 'slate'
      ? 'bg-orange-700 text-white'
      : 'bg-emerald-700 text-white';

  const canApproveOrManage = canManageEvents || canPreliminaryApprove || canFinalApprove;

  return (
    <div className="space-y-4">
      {toastMsg && (
        <div className="bg-emerald-900 text-white px-4 py-2.5 rounded-xl shadow-md flex items-center justify-between text-xs font-extrabold">
          <span className="flex items-center gap-2">
            <CheckCheck className="w-4 h-4 text-emerald-300" />
            <span>{toastMsg}</span>
          </span>
        </div>
      )}

      {/* شريط التصفية السريعة حسب حالة الموافقة والبحث وتوسيع/طي الشركات */}
      <div className="bg-white rounded-xl border border-slate-200 p-3.5 space-y-3 shadow-2xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* أزرار التصفية السريعة حسب حالة الموافقة */}
          <div className="flex overflow-x-auto no-scrollbar items-center gap-1.5 pb-1 sm:flex-wrap sm:pb-0 text-xs">
            {[
              { id: 'all' as const, label: `الكل (${statusCounts.all})`, active: 'bg-slate-900 text-white border-slate-900' },
              {
                id: 'pending_approval' as const,
                label: `بانتظار الموافقة (${statusCounts.pending})`,
                active: 'bg-amber-600 text-white border-amber-700'
              },
              {
                id: 'preliminary_approved' as const,
                label: `موافقة مبدئية (${statusCounts.preliminary})`,
                active: 'bg-indigo-600 text-white border-indigo-700'
              },
              {
                id: 'approved' as const,
                label: `معتمد نهائياً (${statusCounts.approved})`,
                active: 'bg-emerald-700 text-white border-emerald-800'
              },
              {
                id: 'rejected' as const,
                label: `مرفوض (${statusCounts.rejected})`,
                active: 'bg-red-600 text-white border-red-700'
              }
            ].map(pill => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setApprovalFilter(pill.id)}
                className={`px-3 py-1.5 rounded-lg font-bold border transition-all cursor-pointer shrink-0 whitespace-nowrap min-h-[36px] ${
                  approvalFilter === pill.id
                    ? pill.active
                    : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                }`}
              >
                {pill.label}
              </button>
            ))}

            {statusCounts.conflicts > 0 && (
              <button
                type="button"
                onClick={() => setConflictOnly(prev => !prev)}
                className={`px-3 py-1.5 rounded-lg font-extrabold border transition-all cursor-pointer flex items-center gap-1 shrink-0 whitespace-nowrap min-h-[36px] ${
                  conflictOnly
                    ? 'bg-rose-700 text-white border-rose-800 shadow-xs'
                    : 'bg-rose-50 hover:bg-rose-100 text-rose-900 border-rose-300'
                }`}
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>تعارض مواعيد ({statusCounts.conflicts})</span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {showScopeFilter && (
              <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => setScopeFilter('all')}
                  className={`px-2.5 py-1 rounded-md cursor-pointer ${
                    scopeFilter === 'all' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                  }`}
                >
                  الكل
                </button>
                <button
                  type="button"
                  onClick={() => setScopeFilter('internal_branch')}
                  className={`px-2.5 py-1 rounded-md cursor-pointer ${
                    scopeFilter === 'internal_branch' ? 'bg-emerald-700 text-white shadow-2xs' : 'text-slate-600'
                  }`}
                >
                  داخلي Indoor
                </button>
                <button
                  type="button"
                  onClick={() => setScopeFilter('outdoor_campaign')}
                  className={`px-2.5 py-1 rounded-md cursor-pointer ${
                    scopeFilter === 'outdoor_campaign' ? 'bg-purple-700 text-white shadow-2xs' : 'text-slate-600'
                  }`}
                >
                  خارجي Outdoor
                </button>
              </div>
            )}

            {!externalSearchQuery && (
              <div className="relative w-full sm:w-60">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={localSearch}
                  onChange={e => setLocalSearch(e.target.value)}
                  placeholder="بحث باسم الشركة أو الفرع أو رقم الطلب..."
                  className="w-full border border-slate-300 focus:border-emerald-600 rounded-lg pr-8 pl-2.5 py-1.5 text-xs font-semibold focus:outline-none"
                />
              </div>
            )}

            {companyGroups.length > 1 && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setAllCollapsed(false)}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold cursor-pointer"
                >
                  فتح كل الشركات
                </button>
                <button
                  type="button"
                  onClick={() => setAllCollapsed(true)}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold cursor-pointer"
                >
                  طي الكل
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-[11px] text-slate-600">
          <span className="flex items-center gap-1.5 font-bold">
            <Building2 className="w-4 h-4 text-orange-600" />
            <span>
              إجمالي الشركات الحاجزة المعروضة:{' '}
              <strong className="font-mono text-slate-900">{companyGroups.length}</strong> شركة ({filteredEvents.length}{' '}
              فعالية)
            </span>
          </span>
          <span className="text-emerald-800 font-bold flex items-center gap-1">
            <Sparkles className="w-3.5 h-3.5 text-amber-500" />
            <span>الشركات التي لديها طلبات بانتظار الموافقة تظهر أولاً للموافقة الفورية بضغطة واحدة</span>
          </span>
        </div>
      </div>

      {/* قائمة مجموعات الشركات */}
      {companyGroups.length === 0 ? (
        <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-8 text-center space-y-1.5">
          <Building2 className="w-10 h-10 text-slate-300 mx-auto" />
          <h4 className="text-sm font-extrabold text-slate-800">{emptyTitle}</h4>
          <p className="text-xs text-slate-500">{emptySubtitle}</p>
        </div>
      ) : (
        <div className="space-y-4">
          {companyGroups.map(group => {
            const isCollapsed = Boolean(collapsedCompanies[group.companyKey]);
            const hasPending = group.pendingIds.length > 0;
            const hasUnapproved = group.unapprovedIds.length > 0;

            return (
              <div
                key={group.companyKey}
                className={`bg-white rounded-2xl border overflow-hidden shadow-xs transition-all ${
                  hasPending
                    ? 'border-amber-300 ring-1 ring-amber-200/70'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                {/* رأس بطاقة الشركة الحاجزة مع أزرار الموافقة السريعة المجمعة */}
                <div className={`p-4 bg-gradient-to-l ${headerAccent} border-b`}>
                  <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
                    <div
                      onClick={() => toggleCompanyCollapse(group.companyKey)}
                      className="flex items-start sm:items-center gap-3 cursor-pointer flex-1 min-w-0"
                    >
                      <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 shadow-xs ${iconAccent}`}>
                        <Building2 className="w-5 h-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="text-sm sm:text-base font-extrabold text-slate-900 truncate">
                            {group.companyName}
                          </h4>
                          <span className="px-2.5 py-0.5 rounded-full bg-slate-900 text-white text-[11px] font-mono font-extrabold">
                            {group.items.length} فعالية
                          </span>
                          {group.indoorCount > 0 && (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-200 text-[10px] font-bold">
                              {group.indoorCount} داخلي Indoor
                            </span>
                          )}
                          {group.outdoorCount > 0 && (
                            <span className="px-2 py-0.5 rounded-full bg-purple-100 text-purple-900 border border-purple-200 text-[10px] font-bold">
                              {group.outdoorCount} خارجي Outdoor
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 mt-1.5 text-[11px]">
                          {group.pendingIds.length > 0 && (
                            <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-950 border border-amber-300 font-extrabold">
                              ⏳ {group.pendingIds.length} بانتظار الموافقة
                            </span>
                          )}
                          {group.preliminaryIds.length > 0 && (
                            <span className="px-2 py-0.5 rounded-md bg-indigo-100 text-indigo-950 border border-indigo-300 font-bold">
                              ✓ {group.preliminaryIds.length} موافقة مبدئية
                            </span>
                          )}
                          {group.approvedIds.length > 0 && (
                            <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-950 border border-emerald-300 font-bold">
                              ✓✓ {group.approvedIds.length} معتمد نهائياً
                            </span>
                          )}
                          {group.rejectedIds.length > 0 && (
                            <span className="px-2 py-0.5 rounded-md bg-red-100 text-red-900 border border-red-200 font-bold">
                              ✕ {group.rejectedIds.length} مرفوض
                            </span>
                          )}
                          <span className="text-slate-500 font-semibold">
                            · الفروع: <strong className="font-mono text-slate-800">{group.uniqueBranchesCount}</strong>
                          </span>
                          <span className="text-slate-500 font-semibold">
                            · المستهدف:{' '}
                            <strong className="font-mono text-emerald-800">
                              {group.totalTargetSales.toLocaleString('ar-EG')} ج.م
                            </strong>
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* أزرار الموافقة السريعة المجمعة لكل فعاليات هذه الشركة */}
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {canPreliminaryApprove && hasPending && (
                        <button
                          type="button"
                          onClick={() => handleQuickCompanyPreliminaryApprove(group)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold shadow-xs transition-all cursor-pointer"
                        >
                          <Check className="w-4 h-4" />
                          <span>موافقة مبدئية للكل ({group.pendingIds.length})</span>
                        </button>
                      )}

                      {canFinalApprove && hasUnapproved && (
                        <button
                          type="button"
                          onClick={() => handleQuickCompanyFinalApprove(group)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-extrabold shadow-xs transition-all cursor-pointer"
                        >
                          <CheckCheck className="w-4 h-4" />
                          <span>اعتماد نهائي للكل ({group.unapprovedIds.length})</span>
                        </button>
                      )}

                      {canApproveOrManage && (
                        <button
                          type="button"
                          onClick={() => openCompanyUnifiedReply(group)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-100 hover:bg-amber-200 text-orange-950 border border-amber-300 text-xs font-extrabold transition-all cursor-pointer"
                        >
                          <MessageSquareText className="w-3.5 h-3.5 text-orange-700" />
                          <span>رد موحد للشركة</span>
                        </button>
                      )}

                      {(() => {
                        const phoneItem = group.items.find(i => i.requesterPhone && i.requesterPhone.trim());
                        const reqItem = group.items.find(i => i.requestNumber);
                        const groupStatus: NonNullable<MarketingEvent['approvalStatus']> =
                          group.approvedIds.length === group.items.length
                            ? 'approved'
                            : group.pendingIds.length > 0
                            ? 'pending_approval'
                            : group.preliminaryIds.length > 0
                            ? 'preliminary_approved'
                            : 'rejected';
                        const wa = buildWhatsAppApprovalLink({
                          companyName: group.companyName,
                          phone: phoneItem?.requesterPhone,
                          requestNumber: reqItem?.requestNumber,
                          scope: reqItem?.scope || 'internal_branch',
                          approvalStatus: groupStatus,
                          adminResponseNote: getLatestGroupNote(group.items) || undefined,
                          branchSummaries: group.items.map(i => ({
                            branchName: i.branchName,
                            startDate: i.startDate,
                            endDate: i.endDate
                          }))
                        });
                        return (
                          <a
                            href={wa.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-green-600 hover:bg-green-700 text-white text-xs font-extrabold shadow-xs transition-all"
                            title={
                              wa.hasPhone
                                ? `إرسال حالة الطلب عبر واتساب إلى ${wa.phoneNormalized}`
                                : 'فتح واتساب ومشاركة رسالة الرد مع رابط المتابعة'
                            }
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>واتساب</span>
                          </a>
                        );
                      })()}

                      <button
                        type="button"
                        onClick={() => toggleCompanyCollapse(group.companyKey)}
                        className="p-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-600 cursor-pointer"
                        title={isCollapsed ? 'عرض فعاليات الشركة' : 'طي القائمة'}
                      >
                        {isCollapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                </div>

                {/* قائمة فعاليات هذه الشركة (كل فرع وتاريخه وحالة موافقته وأزرار الموافقة الفورية) */}
                {!isCollapsed && (
                  <div className="divide-y divide-slate-100">
                    {group.items.map(ev => {
                      const st = ev.approvalStatus || 'pending_approval';
                      return (
                        <div
                          key={ev.id}
                          className="p-3.5 sm:px-5 hover:bg-slate-50/70 transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs"
                        >
                          <div className="space-y-1.5 flex-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {ev.requestNumber && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    navigator.clipboard.writeText(ev.requestNumber!);
                                    setCopiedReq(ev.requestNumber!);
                                    setTimeout(() => setCopiedReq(null), 1800);
                                  }}
                                  className="inline-flex items-center gap-1 bg-slate-900 hover:bg-slate-800 text-amber-300 font-mono text-[10px] font-extrabold px-2 py-0.5 rounded cursor-pointer"
                                  title="نسخ رقم الطلب المرجعي"
                                >
                                  <Hash className="w-3 h-3" />
                                  <span>{ev.requestNumber}</span>
                                  {copiedReq === ev.requestNumber && <span className="text-emerald-300">✓</span>}
                                </button>
                              )}

                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold border ${
                                  ev.scope === 'internal_branch'
                                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                    : 'bg-purple-50 text-purple-800 border-purple-200'
                                }`}
                              >
                                {ev.scope === 'internal_branch' ? (
                                  <>
                                    <Store className="w-3 h-3" />
                                    <span>داخلي Indoor</span>
                                  </>
                                ) : (
                                  <>
                                    <Tent className="w-3 h-3" />
                                    <span>خارجي Outdoor</span>
                                  </>
                                )}
                              </span>

                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-extrabold border ${
                                  st === 'approved'
                                    ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                                    : st === 'preliminary_approved'
                                    ? 'bg-indigo-100 text-indigo-900 border-indigo-300'
                                    : st === 'rejected'
                                    ? 'bg-red-100 text-red-900 border-red-300'
                                    : 'bg-amber-100 text-amber-900 border-amber-300'
                                }`}
                              >
                                {st === 'approved'
                                  ? 'معتمد نهائياً ✓✓'
                                  : st === 'preliminary_approved'
                                  ? 'موافقة مبدئية ✓'
                                  : st === 'rejected'
                                  ? 'مرفوض / معتذر عنه'
                                  : 'بانتظار الموافقة'}
                              </span>

                              {st === 'pending_approval' &&
                                Array.isArray(ev.auditLog) &&
                                ev.auditLog.some(a => a.fromStatus === 'rejected' && a.toStatus === 'pending_approval') && (
                                  <span className="px-2 py-0.5 rounded text-[10px] font-extrabold bg-blue-100 text-blue-900 border border-blue-300">
                                    تم تغيير الفرع — أُعيد للمراجعة
                                  </span>
                                )}
                            </div>

                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                              <strong className="text-slate-900 font-extrabold text-xs sm:text-sm">
                                {ev.branchName}
                              </strong>
                              <span className="text-slate-600 font-semibold">{ev.title}</span>
                            </div>

                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                              <span className="inline-flex items-center gap-1 font-mono font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded">
                                <Calendar className="w-3 h-3 text-emerald-700" />
                                <span>
                                  {ev.startDate} ← {ev.endDate}
                                </span>
                              </span>
                              {ev.promotionalOfferTitle && (
                                <span className="inline-flex items-center gap-1 text-emerald-800 font-semibold">
                                  <Tag className="w-3 h-3" />
                                  <span>{ev.promotionalOfferTitle}</span>
                                </span>
                              )}
                              <span>
                                المستهدف:{' '}
                                <strong className="font-mono text-slate-800">
                                  {ev.targetSalesRevenue.toLocaleString('ar-EG')} ج.م
                                </strong>
                              </span>
                              <span>
                                المحقق:{' '}
                                <strong className="font-mono text-emerald-700">
                                  {ev.actualSalesRevenue.toLocaleString('ar-EG')} ج.م
                                </strong>
                              </span>
                            </div>

                            {ev.adminResponseNote && (
                              <div className="text-[11px] bg-orange-50/80 border border-orange-200 text-orange-950 rounded-lg px-2.5 py-1.5 inline-flex items-start gap-1.5 max-w-full">
                                <MessageSquareText className="w-3.5 h-3.5 text-orange-600 shrink-0 mt-0.5" />
                                <span className="font-semibold whitespace-pre-line">رد الإدارة: {ev.adminResponseNote}</span>
                              </div>
                            )}

                            {/* تنبيه استباقي فوري في حالة تعارض الفرع واليوم مع حجز موافق عليه مسبقاً */}
                            {ev.scope === 'internal_branch' &&
                              st === 'pending_approval' &&
                              (() => {
                                const rowConflicts = findIndoorConflictsForEvent(
                                  ev,
                                  allEvents || events
                                );
                                if (rowConflicts.length === 0) return null;
                                return (
                                  <div className="mt-1.5 p-2.5 rounded-lg bg-rose-50 border border-rose-300 text-rose-950 text-[11px] space-y-1">
                                    <div className="font-extrabold flex items-center gap-1.5 text-rose-800">
                                      <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                                      <span>
                                        تحذير: هذا الفرع واليوم تم الموافقة عليه مسبقاً لشركة أخرى!
                                      </span>
                                    </div>
                                    {rowConflicts.map((cf, cfIdx) => (
                                      <div
                                        key={`${cf.existingEvent.id}-${cfIdx}`}
                                        className="text-rose-900 font-semibold pr-5"
                                      >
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

                          {/* أزرار الموافقة الفورية على مستوى هذا الفرع/الفعالية */}
                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            {canPreliminaryApprove && st === 'pending_approval' && (
                              <button
                                type="button"
                                onClick={() => onPreliminaryApproveSingle(ev.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>موافقة مبدئية</span>
                              </button>
                            )}

                            {canFinalApprove && st !== 'approved' && (
                              <button
                                type="button"
                                onClick={() => onFinalApproveSingle(ev.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold cursor-pointer"
                              >
                                <CheckCheck className="w-3.5 h-3.5" />
                                <span>اعتماد نهائي</span>
                              </button>
                            )}

                            {canApproveOrManage && st !== 'rejected' && (
                              <button
                                type="button"
                                onClick={() =>
                                  onBatchRespond([ev.id], {
                                    approvalStatus: 'rejected',
                                    adminResponseNote: 'تم الاعتذار عن الموعد المطلوب لهذا الفرع، يرجى التنسيق لاختيار موعد بديل.'
                                  })
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] rounded-lg bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-[11px] font-bold cursor-pointer"
                                title="رفض / اعتذار عن هذا الفرع"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                <span>رفض</span>
                              </button>
                            )}

                            {canApproveOrManage && (
                              <button
                                type="button"
                                onClick={() => onOpenReplyModal(ev)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] rounded-lg bg-amber-100 hover:bg-amber-200 text-orange-950 border border-amber-300 text-[11px] font-bold cursor-pointer"
                              >
                                <MessageSquareText className="w-3.5 h-3.5 text-orange-700" />
                                <span>رد</span>
                              </button>
                            )}

                            {(() => {
                              const waRow = buildWhatsAppApprovalLink({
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
                                <a
                                  href={waRow.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 min-h-[36px] min-w-[36px] rounded-lg bg-green-600 hover:bg-green-700 text-white text-[11px] font-bold"
                                  title={
                                    waRow.hasPhone
                                      ? `إرسال واتساب للرقم ${waRow.phoneNormalized}`
                                      : 'مشاركة حالة الطلب عبر واتساب'
                                  }
                                >
                                  <MessageCircle className="w-3.5 h-3.5" />
                                </a>
                              );
                            })()}

                            {ev.auditLog && ev.auditLog.length > 0 && (
                              <button
                                type="button"
                                onClick={() => setAuditModalEvent(ev)}
                                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 text-[11px] font-bold cursor-pointer"
                                title="سجل القرارات والتعديلات"
                              >
                                <Clock className="w-3.5 h-3.5 text-slate-600" />
                                <span>({ev.auditLog.length})</span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => onOpenPromotersModal(ev.id)}
                              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 text-[11px] font-bold cursor-pointer"
                              title="متابعة فريق البروموترز"
                            >
                              <Users className="w-3.5 h-3.5" />
                              <span>({ev.promoters.length})</span>
                            </button>

                            {canManageEvents && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => onOpenEditModal(ev)}
                                  className="p-1.5 rounded-lg bg-slate-100 hover:bg-blue-50 text-slate-600 hover:text-blue-700 cursor-pointer"
                                  title="تعديل الفعالية"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDeleteEvent(ev.id)}
                                  className="p-1.5 rounded-lg bg-slate-100 hover:bg-red-50 text-slate-500 hover:text-red-600 cursor-pointer"
                                  title="حذف الفعالية"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* نافذة الرد والموافقة الموحدة على مستوى الشركة الحاجزة */}
      {companyReplyTarget && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto">
          <form
            onSubmit={submitCompanyUnifiedReply}
            className="bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl border border-orange-200 max-w-lg w-full p-4 sm:p-6 space-y-4 text-xs max-h-[92vh] overflow-y-auto safe-area-pb"
          >
            <div className="pb-3 border-b border-slate-200">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-orange-100 text-orange-900 font-extrabold text-[11px]">
                <Building2 className="w-3.5 h-3.5" />
                <span>قرار ورد موحد على مستوى الشركة الحاجزة</span>
              </span>
              <h3 className="text-base font-extrabold text-slate-900 mt-1.5">
                {companyReplyTarget.companyName} ({companyReplyTarget.items.length} فعالية)
              </h3>
              <p className="text-slate-500 mt-0.5">
                اختر قرار الموافقة واكتب نص الرد ليتم تعميمه فوراً على فعاليات هذه الشركة وإظهاره عند الاستعلام برقم الطلب.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {[
                {
                  id: 'preliminary_approved' as const,
                  label: 'موافقة مبدئية ✓',
                  cls: 'border-indigo-600 bg-indigo-50 text-indigo-950'
                },
                {
                  id: 'approved' as const,
                  label: 'اعتماد نهائي للكل ✓✓',
                  cls: 'border-emerald-600 bg-emerald-50 text-emerald-950'
                },
                {
                  id: 'rejected' as const,
                  label: 'اعتذار / رفض',
                  cls: 'border-red-600 bg-red-50 text-red-950'
                },
                {
                  id: 'pending_approval' as const,
                  label: 'إرسال ملاحظة مع الإبقاء قيد المراجعة',
                  cls: 'border-amber-600 bg-amber-50 text-amber-950'
                }
              ].map(opt => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setCompanyReplyDecision(opt.id)}
                  className={`p-2.5 rounded-xl border-2 text-right font-extrabold cursor-pointer transition-all ${
                    companyReplyDecision === opt.id
                      ? opt.cls
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div>
              <label className="block font-extrabold text-slate-800 mb-1">
                نص الرد والملاحظات الموجهة لشركة {companyReplyTarget.companyName}:
              </label>
              <textarea
                rows={3}
                value={companyReplyNote}
                onChange={e => setCompanyReplyNote(e.target.value)}
                placeholder="مثال: تمت الموافقة على جدول فعاليات الشركة في جميع الفروع المختارة، برجاء إرسال بيانات البروموترز..."
                className="w-full border border-slate-300 focus:border-orange-600 rounded-xl p-3 text-xs font-semibold focus:outline-none"
              />
              <p className="text-[11px] text-emerald-800 font-semibold mt-1">
                تظهر هذه الملاحظات فوراً للشركة الحاجزة أعلى صفحة متابعة الطلب وعند كل فرع.
              </p>
            </div>

            {companyReplyTarget.approvedIds.length > 0 && companyReplyTarget.unapprovedIds.length > 0 && (
              <label className="flex items-center gap-2 p-3 rounded-xl bg-amber-50 border border-amber-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={companyReplyOnlyPending}
                  onChange={e => setCompanyReplyOnlyPending(e.target.checked)}
                  className="w-4 h-4 rounded text-orange-600"
                />
                <span className="font-bold text-amber-950">
                  تغيير الحالة للفعاليات غير المعتمدة فقط ({companyReplyTarget.unapprovedIds.length} فعالية) وعدم تغيير حالة المعتمدة مسبقاً ({companyReplyTarget.approvedIds.length})
                </span>
              </label>
            )}

            {(() => {
              const siblingsCount = getSiblingRequestItems(companyReplyTarget).length;
              const hasProtectedApproved =
                companyReplyOnlyPending &&
                companyReplyTarget.approvedIds.length > 0 &&
                companyReplyTarget.unapprovedIds.length > 0;
              const extraNoteTargets = (hasProtectedApproved ? companyReplyTarget.approvedIds.length : 0) + siblingsCount;
              if (extraNoteTargets === 0) return null;
              return (
                <label className="flex items-start gap-2 p-3 rounded-xl bg-emerald-50 border border-emerald-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={companyReplyBroadcastNote}
                    onChange={e => setCompanyReplyBroadcastNote(e.target.checked)}
                    className="w-4 h-4 rounded text-emerald-700 mt-0.5"
                  />
                  <span className="font-bold text-emerald-950 leading-relaxed">
                    تعميم نص الملاحظات فقط على باقي فروع نفس الطلب/الشركة ({extraNoteTargets} فرع/فعالية أخرى بما فيها المعتمدة أو المخفية بالتصفية) دون تغيير حالتها
                  </span>
                </label>
              );
            })()}

            <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
              {(() => {
                const phoneItem = companyReplyTarget.items.find(i => i.requesterPhone && i.requesterPhone.trim());
                const reqItem = companyReplyTarget.items.find(i => i.requestNumber);
                const targetItems = companyReplyOnlyPending
                  ? companyReplyTarget.items.filter(i => i.approvalStatus !== 'approved')
                  : companyReplyTarget.items;
                const waUnified = buildWhatsAppApprovalLink({
                  companyName: companyReplyTarget.companyName,
                  phone: phoneItem?.requesterPhone,
                  requestNumber: reqItem?.requestNumber,
                  scope: reqItem?.scope || 'internal_branch',
                  approvalStatus: companyReplyDecision,
                  adminResponseNote: companyReplyNote,
                  branchSummaries: (targetItems.length > 0 ? targetItems : companyReplyTarget.items).map(i => ({
                    branchName: i.branchName,
                    startDate: i.startDate,
                    endDate: i.endDate
                  }))
                });
                return (
                  <a
                    href={waUnified.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-green-600 hover:bg-green-700 text-white font-extrabold text-xs shadow-xs"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>إرسال القرار عبر واتساب</span>
                  </a>
                );
              })()}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCompanyReplyTarget(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-emerald-700 to-teal-700 hover:from-emerald-800 hover:to-teal-800 text-white font-extrabold shadow-xs cursor-pointer"
                >
                  تنفيذ وحفظ القرار للشركة
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* نافذة سجل القرارات والتعديلات (Audit Log) */}
      {auditModalEvent && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl border border-slate-200 max-w-lg w-full p-4 sm:p-5 space-y-4 text-xs max-h-[90vh] overflow-y-auto safe-area-pb">
            <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-200">
              <div>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-bold text-[10px]">
                  <Clock className="w-3 h-3" />
                  <span>سجل القرارات والتعديلات</span>
                </span>
                <h3 className="text-sm font-extrabold text-slate-900 mt-1">
                  {auditModalEvent.companyName} — {auditModalEvent.branchName}
                </h3>
                {auditModalEvent.requestNumber && (
                  <p className="text-[11px] font-mono text-slate-500">{auditModalEvent.requestNumber}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setAuditModalEvent(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="max-h-72 overflow-y-auto space-y-2.5 pl-1">
              {[...(auditModalEvent.auditLog || [])].reverse().map(entry => {
                const actionLabel =
                  entry.action === 'approved'
                    ? 'اعتماد نهائي'
                    : entry.action === 'preliminary_approved'
                    ? 'موافقة مبدئية'
                    : entry.action === 'rejected'
                    ? 'رفض / اعتذار'
                    : entry.action === 'replied'
                    ? 'رد الإدارة'
                    : entry.action === 'created'
                    ? 'إنشاء الطلب'
                    : entry.action === 'status_changed'
                    ? 'تغيير الحالة'
                    : 'تعديل البيانات';
                const actionCls =
                  entry.action === 'approved'
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : entry.action === 'preliminary_approved'
                    ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                    : entry.action === 'rejected'
                    ? 'bg-red-50 text-red-800 border-red-200'
                    : 'bg-slate-100 text-slate-700 border-slate-200';
                return (
                  <div key={entry.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className={`px-2 py-0.5 rounded-md border font-extrabold text-[10px] ${actionCls}`}>
                        {actionLabel}
                      </span>
                      <span className="text-[10px] font-mono text-slate-500">
                        {new Date(entry.timestamp).toLocaleString('ar-EG')}
                      </span>
                    </div>
                    <div className="font-bold text-slate-800">
                      {entry.actorName}
                      {entry.actorRole && (
                        <span className="text-slate-500 font-semibold"> ({entry.actorRole})</span>
                      )}
                    </div>
                    {entry.note && <p className="text-slate-600 text-[11px]">{entry.note}</p>}
                  </div>
                );
              })}
            </div>

            <div className="pt-2 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={() => setAuditModalEvent(null)}
                className="px-4 py-1.5 rounded-lg bg-slate-900 text-white font-bold cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
