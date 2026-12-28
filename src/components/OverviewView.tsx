import React, { useState, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { 
  Building2, 
  Store, 
  Calendar, 
  ShieldCheck, 
  Camera, 
  ExternalLink, 
  TrendingUp, 
  ArrowUpRight,
  Clock,
  AlertTriangle,
  Flame,
  MapPin,
  Users,
  Layers,
  Check,
  X,
  Search,
  Mail,
  Activity,
  BarChart3,
  Filter,
  ChevronLeft
} from 'lucide-react';

export const OverviewView: React.FC = () => {
  const { 
    stats, 
    setActiveTab, 
    setSelectedBranchId,
    bookings, 
    updateBookingStatus,
    events, 
    permanentPromoters,
    inspections, 
    fieldReports, 
    companies, 
    branches,
    branchSlots
  } = useApp();

  const [selectedGov, setSelectedGov] = useState<string>('all');
  const [branchSearch, setBranchSearch] = useState<string>('');
  const [eventsTabMode, setEventsTabMode] = useState<'events' | 'promoters'>('events');

  // حساب المساحات لكل فرع بناءً على المساحات المسجلة (branchSlots) أو سعة الأرفف والشاشات، والعقود الفعالة
  const branchCapacityMap = useMemo(() => {
    const map = new Map<string, { totalSpaces: number; occupiedSpaces: number }>();
    branches.forEach((b) => {
      const slotsForBranch = branchSlots.filter((s) => s.branchId === b.id);
      const activeBookingsForBranch = bookings.filter(
        (bk) => bk.branchId === b.id && (bk.status === 'active' || bk.status === 'confirmed')
      );
      const defaultTotal = Math.max(1, Number(b.totalShelves || 0) + Number(b.digitalScreens || 0));
      const totalSpaces = slotsForBranch.length > 0 ? slotsForBranch.length : defaultTotal;
      const occupiedFromSlots = slotsForBranch.filter((s) => s.status === 'occupied').length;
      const occupiedSpaces = Math.min(
        totalSpaces,
        Math.max(occupiedFromSlots, activeBookingsForBranch.length)
      );
      map.set(b.id, { totalSpaces, occupiedSpaces });
    });
    return map;
  }, [branches, branchSlots, bookings]);

  // استخراج قائمة المحافظات المتاحة مع عدد الفروع ونسب الإشغال
  const governorateStats = useMemo(() => {
    const map = new Map<string, { count: number; totalSpaces: number; occupiedSpaces: number; activeBranches: number }>();
    branches.forEach((b) => {
      const gov = b.governorate || 'غير محدد';
      const cap = branchCapacityMap.get(b.id) || { totalSpaces: 6, occupiedSpaces: 0 };
      const current = map.get(gov) || { count: 0, totalSpaces: 0, occupiedSpaces: 0, activeBranches: 0 };
      current.count += 1;
      current.totalSpaces += cap.totalSpaces;
      current.occupiedSpaces += cap.occupiedSpaces;
      if (!b.status || b.status === 'active') current.activeBranches += 1;
      map.set(gov, current);
    });
    return Array.from(map.entries())
      .map(([gov, data]) => ({
        governorate: gov,
        ...data,
        occupancyRate: data.totalSpaces > 0 ? Math.round((data.occupiedSpaces / data.totalSpaces) * 100) : 0
      }))
      .sort((a, b) => b.count - a.count);
  }, [branches, branchCapacityMap]);

  // الفروع المفلترة حسب المحافظة والبحث السريع
  const filteredBranches = useMemo(() => {
    return branches.filter((b) => {
      const matchesGov = selectedGov === 'all' || b.governorate === selectedGov;
      const q = branchSearch.trim().toLowerCase();
      const matchesSearch = !q ||
        b.name.toLowerCase().includes(q) ||
        b.code.toLowerCase().includes(q) ||
        (b.district && b.district.toLowerCase().includes(q)) ||
        (b.managerName && b.managerName.toLowerCase().includes(q)) ||
        (b.pharmacistInCharge && b.pharmacistInCharge.toLowerCase().includes(q)) ||
        (b.branchEmail && b.branchEmail.toLowerCase().includes(q)) ||
        (b.ownerEmail && b.ownerEmail.toLowerCase().includes(q)) ||
        (b.edaManagerEmail && b.edaManagerEmail.toLowerCase().includes(q));
      return matchesGov && matchesSearch;
    });
  }, [branches, selectedGov, branchSearch]);

  // إحصائيات الفئات التسويقية (Class Tiers)
  const classTierStats = useMemo(() => {
    const map = new Map<string, { count: number; totalSpaces: number; occupiedSpaces: number }>();
    filteredBranches.forEach((b) => {
      const cls = b.classTier || 'Class B';
      const cap = branchCapacityMap.get(b.id) || { totalSpaces: 6, occupiedSpaces: 0 };
      const cur = map.get(cls) || { count: 0, totalSpaces: 0, occupiedSpaces: 0 };
      cur.count += 1;
      cur.totalSpaces += cap.totalSpaces;
      cur.occupiedSpaces += cap.occupiedSpaces;
      map.set(cls, cur);
    });
    return Array.from(map.entries()).map(([tier, data]) => ({
      tier,
      ...data,
      occupancyRate: data.totalSpaces > 0 ? Math.round((data.occupiedSpaces / data.totalSpaces) * 100) : 0
    }));
  }, [filteredBranches, branchCapacityMap]);

  // إحصائيات المساحات الإعلانية الإجمالية
  const spaceUtilization = useMemo(() => {
    let totalSpaces = 0;
    let occupiedSpaces = 0;
    filteredBranches.forEach((b) => {
      const cap = branchCapacityMap.get(b.id) || { totalSpaces: 6, occupiedSpaces: 0 };
      totalSpaces += cap.totalSpaces;
      occupiedSpaces += cap.occupiedSpaces;
    });
    const rate = totalSpaces > 0 ? Math.round((occupiedSpaces / totalSpaces) * 100) : 0;
    const photographedSlots = branchSlots.filter(s => Boolean(s.photoUrl)).length;
    return { totalSpaces, occupiedSpaces, availableSpaces: Math.max(0, totalSpaces - occupiedSpaces), rate, photographedSlots };
  }, [filteredBranches, branchCapacityMap, branchSlots]);

  // إحصائيات الايفينتات (Indoor vs Outdoor) والبروموترز
  const eventsSummary = useMemo(() => {
    const indoorCount = events.filter(e => e.scope === 'internal_branch' || e.eventType === 'indoor_campaign').length;
    const outdoorCount = events.filter(e => e.scope === 'outdoor_campaign' || e.eventType === 'outdoor_convoy').length;
    const totalEventSales = events.reduce((sum, e) => sum + Number(e.actualSalesRevenue || 0), 0);
    const totalEventTargets = events.reduce((sum, e) => sum + Number(e.targetSalesRevenue || 0), 0);
    const activePromotersCount = permanentPromoters.filter(p => p.status === 'active').length;
    return { indoorCount, outdoorCount, totalEventSales, totalEventTargets, activePromotersCount };
  }, [events, permanentPromoters]);

  // الطلبات المعلقة من بوابة الشركات
  const pendingBookingsList = useMemo(() => {
    return bookings.filter(b => b.status === 'pending_approval');
  }, [bookings]);

  const handleOpenBranchProfile = (branchId: string) => {
    setSelectedBranchId(branchId);
    setActiveTab('branches');
  };

  return (
    <div className="space-y-6">
      
      {/* الشريط القيادي التنفيذي (Executive Command Header) */}
      <div className="bg-slate-950 rounded-2xl border border-slate-800 text-white shadow-lg overflow-hidden">
        <div className="p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5 relative">
          <div className="absolute -top-24 -left-24 w-80 h-80 bg-orange-600/15 rounded-full blur-3xl pointer-events-none" />
          
          <div className="relative z-10 flex flex-col sm:flex-row items-start sm:items-center gap-4">
            <div className="bg-white p-2.5 rounded-xl border border-slate-700 shrink-0 flex items-center justify-center shadow-md">
              <img 
                src="/assets/aistudio/Picture1_1deccf98.png" 
                alt="طاي جروب - Tay Group" 
                className="h-12 sm:h-14 w-auto max-w-[76px] object-contain"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="bg-orange-600/20 text-orange-300 border border-orange-500/30 text-[11px] font-bold px-2.5 py-0.5 rounded-md flex items-center gap-1.5">
                  <Activity className="w-3.5 h-3.5 text-orange-400" />
                  <span>مركز القيادة والمتابعة التشغيلية</span>
                </span>
                <span className="text-xs text-slate-400 font-mono tabular-nums">
                  {stats.totalBranches} فرعاً · إشراف د/ أسامة الطيبي
                </span>
              </div>
              <h1 className="text-lg sm:text-2xl font-extrabold text-white tracking-tight">
                لوحة المتابعة الشاملة لإيجارات المساحات، الفعاليات، والتفتيش الصيدلي
              </h1>
              <p className="text-xs text-slate-400 max-w-2xl leading-relaxed">
                رصد فوري لنسب إشغال الواجهات والأرفف الإعلانية، أداء البروموترز والايفينتات، ومؤشرات الامتثال لدى هيئة الدواء المصرية عبر كافة المحافظات.
              </p>
            </div>
          </div>

          {/* أزرار الوصول السريع للعمليات */}
          <div className="relative z-10 flex flex-wrap items-center gap-2 self-start lg:self-center shrink-0">
            <button
              onClick={() => setActiveTab('company_portal')}
              className="flex items-center gap-2 px-3.5 py-2 text-xs font-bold text-white bg-orange-600 hover:bg-orange-500 rounded-xl transition-colors shadow-sm cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>بوابة حجز الشركات</span>
            </button>

            <button
              onClick={() => setActiveTab('rentals')}
              className="flex items-center gap-2 px-3.5 py-2 text-xs font-bold text-slate-200 bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded-xl transition-colors cursor-pointer"
            >
              <Building2 className="w-3.5 h-3.5 text-orange-400" />
              <span>إدارة العقود والمساحات</span>
            </button>

            <button
              onClick={() => setActiveTab('branches')}
              className="flex items-center gap-2 px-3.5 py-2 text-xs font-bold text-slate-200 bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded-xl transition-colors cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5 text-amber-400" />
              <span>استوديو الفروع</span>
            </button>
          </div>
        </div>

        {/* شريط التصفية الجغرافي السريع (Governorate Filter Bar) */}
        <div className="bg-slate-900/90 border-t border-slate-800/80 px-5 py-2.5 flex items-center justify-between gap-4 overflow-x-auto">
          <div className="flex items-center gap-1.5 shrink-0">
            <Filter className="w-3.5 h-3.5 text-orange-400" />
            <span className="text-[11px] font-bold text-slate-300 ml-2">نطاق العرض الجغرافي:</span>
            <button
              onClick={() => setSelectedGov('all')}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                selectedGov === 'all'
                  ? 'bg-orange-600 text-white'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              كافة المحافظات ({branches.length})
            </button>
            {governorateStats.map((g) => (
              <button
                key={g.governorate}
                onClick={() => setSelectedGov(g.governorate)}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
                  selectedGov === g.governorate
                    ? 'bg-orange-600 text-white'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800'
                }`}
              >
                <span>{g.governorate}</span>
                <span className={`font-mono text-[10px] px-1.5 py-0.2 rounded ${
                  selectedGov === g.governorate ? 'bg-orange-700 text-orange-100' : 'bg-slate-800 text-slate-400'
                }`}>
                  {g.count}
                </span>
              </button>
            ))}
          </div>

          {selectedGov !== 'all' && (
            <button
              onClick={() => setSelectedGov('all')}
              className="text-[11px] text-orange-400 hover:text-orange-300 font-bold shrink-0 cursor-pointer"
            >
              إعادة تعيين الفلتر
            </button>
          )}
        </div>
      </div>

      {/* شبكة مؤشرات الأداء الرئيسية (6 High-Density KPIs) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        
        {/* 1. الفروع والتغطية */}
        <div 
          onClick={() => setActiveTab('branches')} 
          className="bg-white p-4 rounded-xl border border-slate-200/90 hover:border-orange-400 transition-all cursor-pointer shadow-2xs hover:shadow-md flex flex-col justify-between group"
        >
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-slate-600">الفروع النشطة</span>
              <div className="w-8 h-8 rounded-lg bg-orange-50 border border-orange-100 flex items-center justify-center text-orange-600 group-hover:bg-orange-600 group-hover:text-white transition-colors">
                <Store className="w-4 h-4" />
              </div>
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-extrabold text-slate-900 font-mono tabular-nums">
                {filteredBranches.length}
              </span>
              <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded font-mono tabular-nums">
                {filteredBranches.filter(b => !b.status || b.status === 'active').length} يعمل
              </span>
            </div>
          </div>
          <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
            <span>{selectedGov === 'all' ? `${governorateStats.length} محافظات رئيسية` : `محافظة ${selectedGov}`}</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-orange-600 transition-colors" />
          </div>
        </div>

        {/* 2. إشغال المساحات الإعلانية */}
        <div 
          onClick={() => setActiveTab('rentals')} 
          className="bg-white p-4 rounded-xl border border-slate-200/90 hover:border-orange-400 transition-all cursor-pointer shadow-2xs hover:shadow-md flex flex-col justify-between group"
        >
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-slate-600">إشغال المساحات</span>
              <div className="w-8 h-8 rounded-lg bg-orange-50 border border-orange-100 flex items-center justify-center text-orange-600 group-hover:bg-orange-600 group-hover:text-white transition-colors">
                <Layers className="w-4 h-4" />
              </div>
            </div>
            <div className="flex items-baseline justify-between">
              <span className="text-2xl font-extrabold text-slate-900 font-mono tabular-nums">
                %{spaceUtilization.rate}
              </span>
              <span className="text-xs font-mono tabular-nums text-slate-500">
                {spaceUtilization.occupiedSpaces}/{spaceUtilization.totalSpaces} مساحة
              </span>
            </div>
            <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden mt-2">
              <div 
                className="h-full bg-orange-600 rounded-full transition-all duration-500" 
                style={{ width: `${Math.min(100, spaceUtilization.rate)}%` }}
              />
            </div>
          </div>
          <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
            <span>متاح للحجز: <strong className="text-slate-800 font-mono tabular-nums">{spaceUtilization.availableSpaces}</strong></span>
            <span className="text-orange-600 font-bold">التسكين</span>
          </div>
        </div>

        {/* 3. العقود النشطة والإيرادات */}
        <div 
          onClick={() => setActiveTab('rentals')} 
          className="bg-white p-4 rounded-xl border border-slate-200/90 hover:border-orange-400 transition-all cursor-pointer shadow-2xs hover:shadow-md flex flex-col justify-between group"
        >
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-slate-600">العقود والإيرادات</span>
              <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600 group-hover:bg-emerald-600 group-hover:text-white transition-colors">
                <TrendingUp className="w-4 h-4" />
              </div>
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-extrabold text-slate-900 font-mono tabular-nums">
                {stats.activeContracts}
              </span>
              <span className="text-xs text-slate-500 font-medium">عقد سارٍ</span>
            </div>
          </div>
          <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px]">
            <span className="text-slate-500">إجمالي التعاقدات:</span>
            <span className="font-mono tabular-nums font-extrabold text-emerald-700">
              {stats.totalRevenue.toLocaleString('ar-EG')} ج.م
            </span>
          </div>
        </div>

        {/* 4. طلبات الحجز المعلقة */}
        <div 
          onClick={() => setActiveTab('rentals')} 
          className={`bg-white p-4 rounded-xl border transition-all cursor-pointer shadow-2xs hover:shadow-md flex flex-col justify-between group ${
            stats.pendingBookings > 0 ? 'border-amber-300 bg-amber-50/20' : 'border-slate-200/90 hover:border-orange-400'
          }`}
        >
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-slate-600">طلبات البوابة</span>
              <div className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${
                stats.pendingBookings > 0 
                  ? 'bg-amber-100 text-amber-700 border border-amber-200' 
                  : 'bg-slate-100 text-slate-600'
              }`}>
                <Clock className="w-4 h-4" />
              </div>
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-extrabold text-slate-900 font-mono tabular-nums">
                {stats.pendingBookings}
              </span>
              <span className={`text-[11px] font-bold px-1.5 py-0.5 rounded ${
                stats.pendingBookings > 0 ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-600'
              }`}>
                {stats.pendingBookings > 0 ? 'قيد المراجعة' : 'مكتملة'}
              </span>
            </div>
          </div>
          <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
            <span>{stats.pendingBookings > 0 ? 'بانتظار قرار الاعتماد' : 'لا توجد طلبات معلقة'}</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-amber-600" />
          </div>
        </div>

        {/* 5. الفعاليات والبروموترز */}
        <div 
          onClick={() => setActiveTab('events')} 
          className="bg-white p-4 rounded-xl border border-slate-200/90 hover:border-orange-400 transition-all cursor-pointer shadow-2xs hover:shadow-md flex flex-col justify-between group"
        >
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-slate-600">الفعاليات والبروموترز</span>
              <div className="w-8 h-8 rounded-lg bg-orange-50 border border-orange-100 flex items-center justify-center text-orange-600 group-hover:bg-orange-600 group-hover:text-white transition-colors">
                <Calendar className="w-4 h-4" />
              </div>
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-extrabold text-slate-900 font-mono tabular-nums">
                {events.length}
              </span>
              <span className="text-xs text-slate-500">فعالية</span>
              <span className="text-slate-300">·</span>
              <span className="text-sm font-extrabold text-orange-600 font-mono tabular-nums">
                {eventsSummary.activePromotersCount}
              </span>
              <span className="text-[11px] text-slate-500">بروموتر</span>
            </div>
          </div>
          <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
            <span>داخلي: <strong className="font-mono text-slate-800">{eventsSummary.indoorCount}</strong> · خارجي: <strong className="font-mono text-slate-800">{eventsSummary.outdoorCount}</strong></span>
            <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-orange-600" />
          </div>
        </div>

        {/* 6. مؤشر التفتيش الصيدلي */}
        <div 
          onClick={() => setActiveTab('inspection')} 
          className="bg-white p-4 rounded-xl border border-slate-200/90 hover:border-orange-400 transition-all cursor-pointer shadow-2xs hover:shadow-md flex flex-col justify-between group"
        >
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-slate-600">الامتثال الصيدلي</span>
              <div className="w-8 h-8 rounded-lg bg-amber-50 border border-amber-100 flex items-center justify-center text-amber-600 group-hover:bg-amber-600 group-hover:text-white transition-colors">
                <ShieldCheck className="w-4 h-4" />
              </div>
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-extrabold text-slate-900 font-mono tabular-nums">
                %{stats.complianceAverage}
              </span>
              <span className="text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded font-mono tabular-nums">
                {inspections.length} جولة
              </span>
            </div>
          </div>
          <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
            <span>معايير هيئة الدواء والتبريد</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-amber-600" />
          </div>
        </div>

      </div>

      {/* شريط التنبيه التفاعلي للطلبات المعلقة (مع إمكانية الاعتماد المباشر) */}
      {pendingBookingsList.length > 0 && (
        <div className="bg-amber-50/90 border border-amber-300 rounded-2xl p-4 shadow-2xs">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0 mt-0.5 shadow-xs">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-extrabold text-amber-950">
                    طلبات حجز مساحات معلقة بانتظار الاعتماد ({pendingBookingsList.length})
                  </h3>
                  <span className="text-[11px] font-bold bg-amber-200/80 text-amber-900 px-2 py-0.5 rounded-md font-mono tabular-nums">
                    إجمالي: {pendingBookingsList.reduce((s, b) => s + Number(b.agreedPrice || 0), 0).toLocaleString('ar-EG')} ج.م
                  </span>
                </div>
                <p className="text-xs text-amber-900/80 mt-0.5">
                  يمكنك اعتماد الطلبات مباشرة لتفعيل عقودها فوراً، أو الانتقال لقسم إيجار المساحات لتسكينها على الكود الفوتوغرافي.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {pendingBookingsList.slice(0, 2).map((booking) => (
                <div 
                  key={booking.id}
                  className="bg-white border border-amber-200 rounded-xl px-3 py-2 flex items-center gap-3 shadow-2xs"
                >
                  <div className="text-xs">
                    <span className="font-bold text-slate-900 block">{booking.companyName}</span>
                    <span className="text-[11px] text-slate-500">
                      {booking.branchName} · <strong className="font-mono text-amber-700">{booking.agreedPrice.toLocaleString('ar-EG')} ج.م</strong>
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => updateBookingStatus(booking.id, 'active')}
                      title="اعتماد وتفعيل العقد"
                      className="p-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white transition-colors cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => updateBookingStatus(booking.id, 'cancelled')}
                      title="إلغاء الطلب"
                      className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 transition-colors cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
              <button
                onClick={() => setActiveTab('rentals')}
                className="px-3.5 py-2 text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white rounded-xl transition-colors cursor-pointer"
              >
                معاينة كافة الطلبات
              </button>
            </div>
          </div>
        </div>
      )}

      {/* القسم التحليلي: التوزيع الجغرافي للمحافظات + توزيع الفئات التسويقية (Class Tiers) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* توزيع الفروع ونسب الإشغال حسب المحافظات */}
        <div className="lg:col-span-2 bg-white border border-slate-200/90 rounded-2xl p-5 shadow-2xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 mb-4 border-b border-slate-100">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                <MapPin className="w-4 h-4 text-orange-600" />
                <span>خريطة الانتشار الجغرافي ومعدلات إشغال المساحات بالمحافظات</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                اضغط على أي محافظة لتصفية لوحة المتابعة وعرض فروعها وتفاصيلها التشغيلية
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums font-bold text-slate-600 bg-slate-100 px-2.5 py-1 rounded-lg self-start sm:self-auto">
              إجمالي المساحات: {spaceUtilization.occupiedSpaces} مؤجر من {spaceUtilization.totalSpaces}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {governorateStats.map((gov) => {
              const isSelected = selectedGov === gov.governorate;
              return (
                <div
                  key={gov.governorate}
                  onClick={() => setSelectedGov(isSelected ? 'all' : gov.governorate)}
                  className={`p-3.5 rounded-xl border transition-all cursor-pointer ${
                    isSelected
                      ? 'border-orange-500 bg-orange-50/40 ring-1 ring-orange-500/30'
                      : 'border-slate-200/80 hover:border-orange-300 bg-slate-50/40 hover:bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-extrabold text-slate-900">{gov.governorate}</span>
                      <span className="text-[11px] font-mono tabular-nums font-bold text-orange-800 bg-orange-100/80 px-2 py-0.5 rounded-md">
                        {gov.count} فرع
                      </span>
                    </div>
                    <span className="text-xs font-mono tabular-nums font-extrabold text-slate-800">
                      إشغال %{gov.occupancyRate}
                    </span>
                  </div>

                  <div className="w-full h-2 bg-slate-200/80 rounded-full overflow-hidden mb-2">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        gov.occupancyRate >= 70
                          ? 'bg-emerald-600'
                          : gov.occupancyRate >= 40
                          ? 'bg-orange-500'
                          : 'bg-amber-500'
                      }`}
                      style={{ width: `${Math.min(100, gov.occupancyRate)}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-slate-500 font-mono tabular-nums">
                    <span>المساحات المؤجرة: <strong className="text-slate-800">{gov.occupiedSpaces}</strong> / {gov.totalSpaces}</span>
                    <span>متاح: <strong className="text-emerald-700">{Math.max(0, gov.totalSpaces - gov.occupiedSpaces)}</strong></span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* توزيع الفئات التسويقية (Class Tiers Breakdown) */}
        <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-2xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-4 mb-4 border-b border-slate-100">
              <div>
                <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-orange-600" />
                  <span>تصنيف الفئات التسويقية (Classes)</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  توزيع الفروع حسب القوة البيعية والكثافة
                </p>
              </div>
              <button
                onClick={() => setActiveTab('branches')}
                className="text-xs font-bold text-orange-700 hover:text-orange-900 cursor-pointer"
              >
                تعديل الفئات
              </button>
            </div>

            <div className="space-y-3">
              {classTierStats.map((item) => {
                const badgeStyle =
                  item.tier === 'Class A+'
                    ? 'bg-orange-600 text-white'
                    : item.tier === 'Class A'
                    ? 'bg-amber-500 text-white'
                    : item.tier === 'Class B'
                    ? 'bg-slate-800 text-white'
                    : 'bg-slate-200 text-slate-800';

                return (
                  <div key={item.tier} className="p-3 rounded-xl border border-slate-100 bg-slate-50/60">
                    <div className="flex items-center justify-between mb-1.5">
                      <div className="flex items-center gap-2">
                        <span className={`text-[11px] font-mono font-extrabold px-2 py-0.5 rounded ${badgeStyle}`}>
                          {item.tier}
                        </span>
                        <span className="text-xs font-bold text-slate-800 font-mono tabular-nums">
                          {item.count} فرع
                        </span>
                      </div>
                      <span className="text-xs font-mono tabular-nums font-bold text-slate-600">
                        {item.occupiedSpaces}/{item.totalSpaces} مساحة (%{item.occupancyRate})
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-orange-600 rounded-full"
                        style={{ width: `${Math.min(100, item.occupancyRate)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>المساحات الموثقة بالصور:</span>
            <span className="font-mono tabular-nums font-bold text-slate-900">
              {spaceUtilization.photographedSlots} من {branchSlots.length} مساحة مسجلة
            </span>
          </div>
        </div>

      </div>

      {/* القسم التشغيلي الأوسط: دليل الفروع السريع والجاهزية + الايفينتات والبروموترز */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* جدول الفروع السريع والجاهزية التشغيلية (7 أعمدة) */}
        <div className="lg:col-span-7 bg-white border border-slate-200/90 rounded-2xl overflow-hidden shadow-2xs flex flex-col">
          <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                <Store className="w-4 h-4 text-orange-600" />
                <span>دليل جاهزية الفروع السريع ({filteredBranches.length} فرع)</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                متابعة الإشغال، الفئة التسويقية، وحالة الإيميلات الرسمية (الفرع / المالك / هيئة الدواء)
              </p>
            </div>

            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={branchSearch}
                  onChange={(e) => setBranchSearch(e.target.value)}
                  placeholder="ابحث باسم أو كود الفرع..."
                  className="pr-8 pl-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-orange-500 focus:bg-white w-48 sm:w-56"
                />
              </div>
              <button
                onClick={() => setActiveTab('branches')}
                className="text-xs font-bold text-orange-700 hover:text-orange-900 px-2.5 py-1.5 rounded-lg bg-orange-50 hover:bg-orange-100 transition-colors shrink-0 cursor-pointer"
              >
                كل الفروع
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-right border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200/80 text-[11px] font-bold text-slate-500">
                  <th className="py-2.5 px-4">الفرع والكود</th>
                  <th className="py-2.5 px-3">المحافظة</th>
                  <th className="py-2.5 px-3">الفئة</th>
                  <th className="py-2.5 px-3">إشغال المساحات</th>
                  <th className="py-2.5 px-3">الإيميلات الرسمية</th>
                  <th className="py-2.5 px-4 text-left">إجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredBranches.slice(0, 8).map((branch) => {
                  const cap = branchCapacityMap.get(branch.id) || { totalSpaces: 6, occupiedSpaces: 0 };
                  const occRate = cap.totalSpaces > 0
                    ? Math.round((cap.occupiedSpaces / cap.totalSpaces) * 100)
                    : 0;
                  const emailsCount = [branch.branchEmail, branch.ownerEmail, branch.edaManagerEmail].filter(Boolean).length;

                  return (
                    <tr 
                      key={branch.id} 
                      onClick={() => handleOpenBranchProfile(branch.id)}
                      className="hover:bg-orange-50/30 transition-colors cursor-pointer group"
                    >
                      <td className="py-2.5 px-4">
                        <div className="font-bold text-slate-900 group-hover:text-orange-700 transition-colors">
                          {branch.name}
                        </div>
                        <div className="text-[11px] text-slate-400 font-mono tabular-nums">
                          {branch.code} · {branch.pharmacistInCharge || branch.managerName}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-slate-600">
                        {branch.governorate}
                      </td>
                      <td className="py-2.5 px-3">
                        <span className={`inline-block font-mono text-[10px] font-extrabold px-2 py-0.5 rounded ${
                          branch.classTier === 'Class A+'
                            ? 'bg-orange-100 text-orange-900 border border-orange-200'
                            : branch.classTier === 'Class A'
                            ? 'bg-amber-100 text-amber-900 border border-amber-200'
                            : 'bg-slate-100 text-slate-700 border border-slate-200'
                        }`}>
                          {branch.classTier}
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-2 font-mono tabular-nums">
                          <span className="font-bold text-slate-800">
                            {cap.occupiedSpaces}/{cap.totalSpaces}
                          </span>
                          <span className="text-[10px] text-slate-400">(%{occRate})</span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-1" title={`ميل الفرع: ${branch.branchEmail || 'غير مسجل'}\nميل المالك: ${branch.ownerEmail || 'غير مسجل'}\nميل مدير هيئة الدواء: ${branch.edaManagerEmail || 'غير مسجل'}`}>
                          <Mail className={`w-3.5 h-3.5 ${emailsCount === 3 ? 'text-emerald-600' : emailsCount > 0 ? 'text-amber-600' : 'text-slate-300'}`} />
                          <span className={`text-[11px] font-mono tabular-nums font-bold ${
                            emailsCount === 3 ? 'text-emerald-700' : emailsCount > 0 ? 'text-amber-700' : 'text-slate-400'
                          }`}>
                            {emailsCount}/3 مسجل
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-left">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenBranchProfile(branch.id);
                          }}
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-orange-700 hover:text-orange-900 bg-orange-50 hover:bg-orange-100 px-2.5 py-1 rounded-lg transition-colors cursor-pointer"
                        >
                          <span>ملف الفرع</span>
                          <ChevronLeft className="w-3 h-3" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {filteredBranches.length > 8 && (
            <div className="p-3 bg-slate-50/70 border-t border-slate-100 text-center mt-auto">
              <button
                onClick={() => setActiveTab('branches')}
                className="text-xs font-bold text-slate-600 hover:text-orange-700 transition-colors cursor-pointer"
              >
                عرض كافة الفروع المطابقة ({filteredBranches.length} فرعاً) ←
              </button>
            </div>
          )}
        </div>

        {/* لوحة الفعاليات والبروموترز الدائمين (5 أعمدة) */}
        <div className="lg:col-span-5 bg-white border border-slate-200/90 rounded-2xl overflow-hidden shadow-2xs flex flex-col">
          <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                <Flame className="w-4 h-4 text-orange-600" />
                <span>الأنشطة الترويجية والبروموترز</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                متابعة الايفينتات (Indoor / Outdoor) والبروموترز الدائمين
              </p>
            </div>

            <div className="flex items-center bg-slate-100 p-1 rounded-xl shrink-0">
              <button
                onClick={() => setEventsTabMode('events')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  eventsTabMode === 'events'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                الفعاليات ({events.length})
              </button>
              <button
                onClick={() => setEventsTabMode('promoters')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  eventsTabMode === 'promoters'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                البروموترز ({permanentPromoters.length})
              </button>
            </div>
          </div>

          <div className="divide-y divide-slate-100 flex-1">
            {eventsTabMode === 'events' ? (
              events.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500 space-y-2.5">
                  <Calendar className="w-8 h-8 text-slate-300 mx-auto" />
                  <p className="font-bold text-slate-700">لا توجد فعاليات ترويجية مسجلة حالياً</p>
                  <p className="text-[11px] text-slate-400 max-w-xs mx-auto">
                    يمكنك حجز ايفينتات الفروع (تبدأ من يوم 22 بالشهر السابق) أو الفعاليات الخارجية من قسم الايفينتات.
                  </p>
                  <button
                    onClick={() => setActiveTab('events')}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-white bg-orange-600 hover:bg-orange-700 px-3.5 py-1.5 rounded-xl transition-colors cursor-pointer"
                  >
                    <span>جدولة فعالية جديدة</span>
                  </button>
                </div>
              ) : (
                events.slice(0, 5).map((event) => {
                  const targetRatio = event.targetSalesRevenue > 0
                    ? Math.round((event.actualSalesRevenue / event.targetSalesRevenue) * 100)
                    : 0;
                  const isIndoor = event.scope === 'internal_branch' || event.eventType === 'indoor_campaign';
                  return (
                    <div key={event.id} className="p-4 hover:bg-slate-50/70 transition-colors">
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-bold text-slate-900">{event.title}</span>
                            <span className={`text-[10px] px-2 py-0.5 rounded font-bold ${
                              isIndoor
                                ? 'bg-orange-50 text-orange-800 border border-orange-200'
                                : 'bg-indigo-50 text-indigo-800 border border-indigo-200'
                            }`}>
                              {isIndoor ? 'Indoor داخل الفرع' : 'Outdoor خارجي'}
                            </span>
                            <span className={`text-[10px] px-2 py-0.5 rounded font-bold ${
                              event.status === 'live_in_progress'
                                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                : 'bg-amber-50 text-amber-800 border border-amber-200'
                            }`}>
                              {event.status === 'live_in_progress' ? 'جارية الآن' : 'مجدولة'}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {event.branchName} · الراعي: <strong className="text-slate-700">{event.companyName}</strong>
                          </div>
                        </div>

                        <div className="text-left shrink-0">
                          <span className="text-xs font-extrabold text-slate-900 font-mono tabular-nums block">
                            {event.actualSalesRevenue.toLocaleString('ar-EG')} ج.م
                          </span>
                          <span className="text-[10px] font-mono tabular-nums text-emerald-700 font-bold">
                            تحقيق %{targetRatio} من المستهدف
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })
              )
            ) : permanentPromoters.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 space-y-2.5">
                <Users className="w-8 h-8 text-slate-300 mx-auto" />
                <p className="font-bold text-slate-700">لا يوجد جدول بروموترز دائمين مسجل حالياً</p>
                <p className="text-[11px] text-slate-400 max-w-xs mx-auto">
                  يتم تحديد الشركات والفروع وأيام الأسبوع للبروموترز الدائمين ومتابعتهم شهرياً في قسم الايفينتات.
                </p>
                <button
                  onClick={() => setActiveTab('events')}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-white bg-orange-600 hover:bg-orange-700 px-3.5 py-1.5 rounded-xl transition-colors cursor-pointer"
                >
                  <span>إضافة بروموتر دائم</span>
                </button>
              </div>
            ) : (
              permanentPromoters.slice(0, 5).map((p) => (
                <div key={p.id} className="p-4 hover:bg-slate-50/70 transition-colors flex items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-900">{p.promoterName}</span>
                      <span className="text-[10px] bg-orange-50 text-orange-800 border border-orange-200 px-2 py-0.5 rounded font-bold">
                        {p.companyName}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {p.branchName} · خط الإنتاج: {p.productLine}
                    </p>
                  </div>
                  <div className="text-left shrink-0">
                    <span className="text-[11px] font-mono tabular-nums font-bold text-slate-700 block">
                      {p.assignedDays.length} أيام/أسبوع
                    </span>
                    <span className={`text-[10px] font-bold ${
                      p.status === 'active' ? 'text-emerald-700' : 'text-amber-700'
                    }`}>
                      {p.status === 'active' ? 'منتظم' : 'إجازة / متوقف'}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="p-3 bg-slate-50/70 border-t border-slate-100 flex items-center justify-between text-xs mt-auto">
            <span className="text-slate-500">
              إجمالي مبيعات الفعاليات: <strong className="font-mono tabular-nums text-slate-900">{eventsSummary.totalEventSales.toLocaleString('ar-EG')} ج.م</strong>
            </span>
            <button
              onClick={() => setActiveTab('events')}
              className="font-bold text-orange-700 hover:text-orange-900 cursor-pointer flex items-center gap-1"
            >
              <span>خريطة السنة والتقارير</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

      </div>

      {/* القسم السفلي: التفتيش الصيدلي + التوثيق الميداني + الشركات المتعاقدة */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* 1. سجل التفتيش والامتثال الصيدلي */}
        <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-2xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3.5 mb-3.5 border-b border-slate-100">
              <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-amber-600" />
                <span>أحدث جولات التفتيش الصيدلي</span>
              </h3>
              <button 
                onClick={() => setActiveTab('inspection')}
                className="text-xs text-orange-700 hover:text-orange-900 font-bold cursor-pointer"
              >
                سجل التدقيق
              </button>
            </div>

            <div className="space-y-2.5">
              {inspections.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500 space-y-2 bg-slate-50/60 rounded-xl border border-slate-100">
                  <ShieldCheck className="w-7 h-7 text-amber-500 mx-auto" />
                  <p className="font-bold text-slate-700">لا توجد جولات تفتيش مسجلة بعد</p>
                  <p className="text-[11px] text-slate-400">قم بتسجيل جولات التفتيش الدوري ومراجعة التراخيص وثلاجات الأدوية</p>
                  <button
                    onClick={() => setActiveTab('inspection')}
                    className="inline-flex items-center gap-1 text-xs font-bold text-amber-900 bg-amber-100 hover:bg-amber-200 px-3 py-1.5 rounded-lg mt-1 cursor-pointer"
                  >
                    <span>بدء جولة تفتيش</span>
                  </button>
                </div>
              ) : (
                inspections.slice(0, 4).map((insp) => (
                  <div key={insp.id} className="p-3 rounded-xl border border-slate-100 bg-slate-50/50 hover:bg-white transition-colors">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-900">{insp.branchName}</span>
                      <span className={`text-xs font-mono tabular-nums font-extrabold px-2 py-0.5 rounded ${
                        insp.scorePercentage >= 90
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : insp.scorePercentage >= 75
                          ? 'bg-amber-50 text-amber-700 border border-amber-200'
                          : 'bg-rose-50 text-rose-700 border border-rose-200'
                      }`}>
                        %{insp.scorePercentage}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1 line-clamp-1">{insp.summaryNotes}</p>
                    <div className="flex items-center justify-between text-[10px] text-slate-400 mt-1.5 font-mono tabular-nums">
                      <span>المفتش: {insp.auditorName}</span>
                      <span>{insp.inspectionDate}</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>متوسط جاهزية الفروع:</span>
            <span className="font-mono tabular-nums font-extrabold text-amber-700">%{stats.complianceAverage}</span>
          </div>
        </div>

        {/* 2. شريط التوثيق الميداني الفوتوغرافي */}
        <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-2xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3.5 mb-3.5 border-b border-slate-100">
              <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                <Camera className="w-4 h-4 text-orange-600" />
                <span>أحدث تقارير التوثيق الميداني</span>
              </h3>
              <button 
                onClick={() => setActiveTab('live_feed')}
                className="text-xs text-orange-700 hover:text-orange-900 font-bold cursor-pointer"
              >
                شريط التوثيق
              </button>
            </div>

            <div className="space-y-2.5">
              {fieldReports.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500 space-y-2 bg-slate-50/60 rounded-xl border border-slate-100">
                  <Camera className="w-7 h-7 text-orange-400 mx-auto" />
                  <p className="font-bold text-slate-700">لا توجد تقارير ميدانية مصورة حالياً</p>
                  <p className="text-[11px] text-slate-400">ارفع صور تركيبات البانرات، الأرفف، والفعاليات لتوثيق التنفيذ</p>
                  <button
                    onClick={() => setActiveTab('live_feed')}
                    className="inline-flex items-center gap-1 text-xs font-bold text-orange-800 bg-orange-100 hover:bg-orange-200 px-3 py-1.5 rounded-lg mt-1 cursor-pointer"
                  >
                    <span>رفع توثيق فوتوغرافي</span>
                  </button>
                </div>
              ) : (
                fieldReports.slice(0, 4).map((rep) => (
                  <div key={rep.id} className="p-3 rounded-xl border border-slate-100 bg-slate-50/50 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {rep.photoUrl ? (
                        <img 
                          src={rep.photoUrl} 
                          alt={rep.title} 
                          className="w-10 h-10 rounded-lg object-cover border border-slate-200 shrink-0"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-lg bg-orange-100 text-orange-700 flex items-center justify-center shrink-0">
                          <Camera className="w-4 h-4" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <h4 className="text-xs font-bold text-slate-900 truncate">{rep.title}</h4>
                        <p className="text-[11px] text-slate-500 truncate">
                          {rep.branchName} · <span className="font-mono">{rep.timestamp}</span>
                        </p>
                      </div>
                    </div>
                    <span className="text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded shrink-0">
                      موثق
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>إجمالي التقارير المرفوعة:</span>
            <span className="font-mono tabular-nums font-extrabold text-slate-900">{fieldReports.length} تقرير</span>
          </div>
        </div>

        {/* 3. الشركات الشريكة والرعاة */}
        <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-2xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3.5 mb-3.5 border-b border-slate-100">
              <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                <Building2 className="w-4 h-4 text-orange-600" />
                <span>الشركات المتعاقدة والرعاة ({companies.length})</span>
              </h3>
              <button 
                onClick={() => setActiveTab('companies')}
                className="text-xs text-orange-700 hover:text-orange-900 font-bold cursor-pointer"
              >
                دليل الشركات
              </button>
            </div>

            <div className="space-y-2.5">
              {companies.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500 space-y-2 bg-slate-50/60 rounded-xl border border-slate-100">
                  <Building2 className="w-7 h-7 text-slate-400 mx-auto" />
                  <p className="font-bold text-slate-700">لا توجد شركات شريكة مسجلة بعد</p>
                  <p className="text-[11px] text-slate-400">أضف شركات الأدوية والتجميل المتعاقدة لربطها بالعقود والايفينتات</p>
                  <button
                    onClick={() => setActiveTab('companies')}
                    className="inline-flex items-center gap-1 text-xs font-bold text-orange-800 bg-orange-100 hover:bg-orange-200 px-3 py-1.5 rounded-lg mt-1 cursor-pointer"
                  >
                    <span>إضافة شركة شريكة</span>
                  </button>
                </div>
              ) : (
                companies.slice(0, 5).map((comp) => (
                  <div key={comp.id} className="p-2.5 rounded-xl border border-slate-100 bg-slate-50/50 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-xs font-bold text-slate-900 block truncate">{comp.name}</span>
                      <span className="text-[11px] text-slate-500 block truncate">
                        {comp.brandCategory} · {comp.contactPerson}
                      </span>
                    </div>
                    <span className="font-mono tabular-nums text-[11px] font-bold text-orange-900 bg-orange-100/80 border border-orange-200 px-2.5 py-0.5 rounded-md shrink-0">
                      {comp.activeContracts} عقود
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>بوابة الحجز الذاتي للشركات:</span>
            <button
              onClick={() => setActiveTab('company_portal')}
              className="font-bold text-orange-700 hover:text-orange-900 cursor-pointer"
            >
              فتح البوابة الخارجية ←
            </button>
          </div>
        </div>

      </div>

    </div>
  );
};
