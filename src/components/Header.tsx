import React, { useState } from 'react';
import { useApp, AppTab, ROLE_LABELS_AR } from '../context/AppContext';
import { 
  Menu, 
  Search, 
  ExternalLink, 
  Bell, 
  Camera, 
  ShieldCheck, 
  Building2, 
  Store, 
  Sparkles,
  Flame,
  ChevronDown,
  X,
  UploadCloud,
  RefreshCw,
  CheckCircle2,
  Trash2,
  AlertTriangle,
  Users,
  LogOut
} from 'lucide-react';

interface HeaderProps {
  onToggleSidebar: () => void;
  isSidebarCollapsed: boolean;
}

export const Header: React.FC<HeaderProps> = ({ 
  onToggleSidebar, 
  isSidebarCollapsed 
}) => {
  const { 
    activeTab, 
    setActiveTab, 
    stats, 
    branches, 
    setSelectedBranchId, 
    syncAllToSupabase, 
    isSyncingToCloud,
    clearAllDemoData,
    currentUser,
    logout
  } = useApp();
  const [searchQuery, setSearchQuery] = useState('');
  const [showSearchResults, setShowSearchResults] = useState(false);
  const [showAlertsPopover, setShowAlertsPopover] = useState(false);
  const [showClearConfirmModal, setShowClearConfirmModal] = useState(false);
  const [isClearingData, setIsClearingData] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  const handleGlobalSync = async () => {
    const res = await syncAllToSupabase();
    setSyncNotice(res.message);
    setTimeout(() => setSyncNotice(null), 4500);
  };

  const getTabTitle = (tab: AppTab) => {
    switch (tab) {
      case 'overview':
        return { title: 'لوحة القيادة والمتابعة المركزية', subtitle: `إشراف مباشر على ${stats.totalBranches} فرعاً وإيرادات التعاقدات` };
      case 'branches':
        return { title: `شبكة فروع صيدليات طاي (${stats.totalBranches} فرعاً)`, subtitle: 'سجلات التراخيص، الأكواد المكانية GLN، واستوديو تصوير وتسكين المساحات' };
      case 'rentals':
        return { title: 'إدارة إيجارات الواجهات والأرفف', subtitle: 'متابعة عقود الرعاة وتسكين البنرات والبلانوجرام' };
      case 'events':
        return { title: 'الايفينتات الترويجية وحملات البروموتر', subtitle: 'إدارة الفرق الميدانية ونسب تحقيق المبيعات المستهدفة' };
      case 'companies':
        return { title: 'إدارة الشركات الشريكة والرعاة', subtitle: 'إضافة، تعديل، وحذف سجلات شركات الأدوية ومستحضرات التجميل والتعاقدات' };
      case 'company_portal':
        return { title: 'بوابة حجز وإدارة المساحات للشركات', subtitle: 'واجهة مخصصة لرعاة الأدوية ومستحضرات التجميل' };
      case 'inspection':
        return { title: 'منظومة التفتيش الصيدلي الذكي', subtitle: 'قوائم تدقيق هيئة الدواء ونسب المطابقة والتوثيق الفوتوغرافي' };
      case 'live_feed':
        return { title: 'التغطية الميدانية الحية بالصور', subtitle: 'توثيق لحظي للمنشآت، التركيبات، وجولات المتابعة' };
      case 'schema':
        return { title: 'هيكلية قاعدة البيانات المترابطة', subtitle: 'مخطط العلاقات (ERD) ومواصفات الجداول ومفاتيح الربط' };
      case 'users':
        return { title: 'إدارة المستخدمين والصلاحيات وتشغيل الحسابات', subtitle: 'إضافة مستخدمين جدد وتحديد الصلاحيات وإيقاف وتشغيل الحسابات' };
      case 'promoter_portal':
        return { title: 'بوابة البروموتر لإثبات الحضور وتسجيل الملاحظات', subtitle: 'تسجيل الحضور والانصراف الفوري بالفرع وتدوين الملاحظات والمبيعات' };
    }
  };

  const currentTabInfo = getTabTitle(
    currentUser?.role === 'company_promoter' ? 'promoter_portal' : activeTab
  );

  // البحث السريع في الفروع الـ 75
  const searchResults = searchQuery.trim() === '' 
    ? [] 
    : branches.filter(b => 
        b.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        b.code.toLowerCase().includes(searchQuery.toLowerCase()) ||
        b.address.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (b.licenseNumber && b.licenseNumber.includes(searchQuery)) ||
        (b.glnCode && b.glnCode.includes(searchQuery)) ||
        (b.branchEmail && b.branchEmail.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (b.ownerEmail && b.ownerEmail.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (b.edaManagerEmail && b.edaManagerEmail.toLowerCase().includes(searchQuery.toLowerCase()))
      ).slice(0, 6);

  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-orange-100 shadow-xs">
      <div className="px-3 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-14 sm:h-16 gap-2 sm:gap-4">
          
          {/* الجانب الأيمن: زر طي/فتح القائمة الجانبية + الشعار الرسمي + عنوان القسم الحالي */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              onClick={onToggleSidebar}
              className="p-2 rounded-xl text-orange-950 hover:text-white bg-orange-50 hover:bg-gradient-to-r hover:from-orange-700 hover:to-amber-600 transition-all shadow-xs border border-orange-200 shrink-0"
              title={isSidebarCollapsed ? 'توسيع القائمة الجانبية' : 'طي القائمة الجانبية'}
              aria-label="القائمة الجانبية"
            >
              <Menu className="w-5 h-5" />
            </button>

            {/* اللوجو الرسمي لمجموعة صيدليات طاي */}
            <div className="hidden sm:flex items-center pl-2 border-l border-orange-200/60 shrink-0">
              <img 
                src="/assets/aistudio/Picture1_1deccf98.png" 
                alt="طاي جروب - د/ أسامة الطيبي" 
                className="h-9 w-auto max-w-[50px] object-contain bg-white rounded-lg p-0.5 border border-orange-200/80 shadow-xs" 
              />
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                  {currentTabInfo.title}
                </h2>
                <span className="hidden md:inline-flex items-center gap-1 text-[11px] font-bold text-orange-950 bg-orange-50 px-2 py-0.5 rounded-full border border-orange-200">
                  <Flame className="w-3 h-3 text-orange-500" />
                  <span>طاي جروب · د/ أسامة الطيبي</span>
                </span>
              </div>
              <p className="text-[11px] text-slate-500 truncate hidden sm:block">
                {currentTabInfo.subtitle}
              </p>
            </div>
          </div>

          {/* المنتصف: مربع البحث السريع في الـ 75 فرعاً (مخفي لحساب البروموتر وحساب الفرع الواحد) */}
          {currentUser?.role !== 'company_promoter' && currentUser?.role !== 'branch_user' && (
            <div className="relative hidden md:block max-w-xs w-full">
              <div className="relative">
                <Search className="w-4 h-4 text-orange-500 absolute right-3 top-2.5" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setShowSearchResults(true);
                  }}
                  onFocus={() => setShowSearchResults(true)}
                  placeholder="بحث سريع: اسم الفرع، الكود، الترخيص..."
                  className="w-full pr-9 pl-4 py-1.5 text-xs bg-orange-50/40 border border-orange-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500 focus:bg-white transition-all text-slate-800 placeholder:text-slate-400"
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    className="absolute left-2.5 top-2 text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* قائمة نتائج البحث السريع */}
              {showSearchResults && searchResults.length > 0 && (
                <div 
                  className="absolute top-full right-0 left-0 mt-1.5 bg-white border border-orange-100 rounded-xl shadow-xl overflow-hidden z-50 text-xs divide-y divide-orange-50"
                >
                  <div className="p-2 bg-orange-50/80 text-[11px] font-bold text-orange-950 flex justify-between items-center">
                    <span>فروع مطابقة ({searchResults.length})</span>
                    <button onClick={() => setShowSearchResults(false)} className="text-slate-400 hover:text-slate-700">
                      إغلاق
                    </button>
                  </div>
                  {searchResults.map(b => (
                    <div
                      key={b.id}
                      onClick={() => {
                        setSelectedBranchId(b.id);
                        setActiveTab('branches');
                        setShowSearchResults(false);
                        setSearchQuery('');
                      }}
                      className="p-2.5 hover:bg-orange-50/60 cursor-pointer transition-colors"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-900">{b.name}</span>
                        <span className="font-mono text-[10px] bg-orange-100 text-orange-900 px-1.5 py-0.2 rounded font-bold">
                          {b.code}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-500 mt-0.5 truncate">{b.address}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* الجانب الأيسر: الإجراءات السريعة باللون البرتقالي الغامق */}
          <div className="flex items-center gap-2 shrink-0">
            
            {currentUser?.role !== 'company_promoter' && currentUser?.role !== 'branch_user' && (
              <>
                {/* زر مزامنة كافة البيانات والصور سحابياً */}
                <button
                  onClick={handleGlobalSync}
                  disabled={isSyncingToCloud}
                  className="hidden lg:flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-emerald-950 bg-emerald-50 hover:bg-emerald-100 rounded-xl transition-colors border border-emerald-200 disabled:opacity-60 cursor-pointer"
                  title="مزامنة ورفع كافة البيانات والصور (9 جداول) إلى قاعدة بيانات Supabase"
                >
                  {isSyncingToCloud ? (
                    <RefreshCw className="w-3.5 h-3.5 text-emerald-700 animate-spin" />
                  ) : (
                    <UploadCloud className="w-3.5 h-3.5 text-emerald-700" />
                  )}
                  <span>{isSyncingToCloud ? 'جاري المزامنة...' : 'رفع للسحابة'}</span>
                </button>

                {/* زر فتح استوديو التصوير والتسكين */}
                <button
                  onClick={() => setActiveTab('branches')}
                  className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-orange-950 bg-orange-100/80 hover:bg-orange-200/90 rounded-xl transition-colors border border-orange-200"
                  title="تصوير الواجهات والأرفف وتسكين العقود"
                >
                  <Camera className="w-3.5 h-3.5 text-orange-700" />
                  <span>استوديو التصوير</span>
                </button>

                {/* زر بوابة الشركات باللون البرتقالي الغامق */}
                <button
                  onClick={() => setActiveTab('company_portal')}
                  className={`flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3.5 py-1.5 sm:py-2 text-xs font-bold rounded-xl transition-all shadow-md shrink-0 ${
                    activeTab === 'company_portal'
                      ? 'bg-gradient-to-r from-orange-700 via-orange-600 to-amber-600 text-white ring-2 ring-orange-400/50 shadow-orange-950/40'
                      : 'bg-gradient-to-r from-orange-700 via-orange-600 to-amber-600 hover:from-orange-800 hover:via-orange-700 hover:to-amber-700 text-white shadow-orange-950/30'
                  }`}
                  title="بوابة الحجز المباشر لشركات الأدوية والتجميل"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-amber-200 shrink-0" />
                  <span className="hidden sm:inline">بوابة حجز الشركات</span>
                  <span className="sm:hidden">الحجز</span>
                  {stats.pendingBookings > 0 && (
                    <span className="bg-amber-300 text-slate-950 text-[10px] px-1.5 py-0.2 rounded font-mono font-extrabold animate-pulse">
                      {stats.pendingBookings}
                    </span>
                  )}
                </button>

                {/* جرس التنبيهات مع شارة الطلبات المعلقة */}
                <div className="relative">
                  <button
                    onClick={() => setShowAlertsPopover(!showAlertsPopover)}
                    className="p-2 rounded-xl text-slate-600 hover:text-orange-800 hover:bg-orange-50 transition-colors relative border border-slate-200/80"
                    title="تنبيهات المنظومة"
                  >
                    <Bell className="w-4 h-4" />
                    {(stats.pendingBookings + stats.pendingEvents) > 0 && (
                      <span className="absolute top-1 left-1 w-2.5 h-2.5 bg-orange-600 rounded-full ring-2 ring-white animate-ping" />
                    )}
                    {(stats.pendingBookings + stats.pendingEvents) > 0 && (
                      <span className="absolute top-1 left-1 w-2.5 h-2.5 bg-orange-700 rounded-full ring-2 ring-white" />
                    )}
                  </button>

                  {/* نافذة التنبيهات المنسدلة */}
                  {showAlertsPopover && (
                    <div className="fixed sm:absolute left-3 right-3 sm:left-0 sm:right-auto top-16 sm:top-auto sm:mt-2 sm:w-72 bg-white rounded-xl shadow-2xl border border-orange-200 p-3 z-50 text-xs space-y-2">
                      <div className="flex items-center justify-between pb-2 border-b border-orange-100">
                        <span className="font-bold text-slate-900 flex items-center gap-1.5">
                          <Flame className="w-3.5 h-3.5 text-orange-500" />
                          <span>تنبيهات التسويق والميدان</span>
                        </span>
                        <button 
                          onClick={() => setShowAlertsPopover(false)} 
                          className="text-slate-400 hover:text-slate-600"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="space-y-1.5">
                        {stats.pendingEvents > 0 && (
                          <div 
                            onClick={() => {
                              setActiveTab('events');
                              setShowAlertsPopover(false);
                            }}
                            className="p-2.5 bg-orange-50 rounded-lg border border-orange-300 cursor-pointer hover:bg-orange-100 transition-colors"
                          >
                            <strong className="text-orange-950 block font-extrabold">
                              {stats.pendingEvents} طلب إيفينت بانتظار الموافقة
                            </strong>
                            <span className="text-[11px] text-orange-800 block mt-0.5">
                              طلبات واردة عبر رابط الحجز (اضغط للمراجعة)
                            </span>
                          </div>
                        )}

                        {stats.pendingBookings > 0 ? (
                          <div 
                            onClick={() => {
                              setActiveTab('rentals');
                              setShowAlertsPopover(false);
                            }}
                            className="p-2.5 bg-amber-50 rounded-lg border border-amber-200 cursor-pointer hover:bg-amber-100 transition-colors"
                          >
                            <strong className="text-amber-900 block font-bold">
                              {stats.pendingBookings} طلبات حجز مساحات جديدة
                            </strong>
                            <span className="text-[11px] text-amber-700 block mt-0.5">
                              تتطلب مراجعة واعتماد مدير التسويق
                            </span>
                          </div>
                        ) : stats.pendingEvents === 0 ? (
                          <div className="p-2.5 text-center text-slate-500 text-[11px]">
                            لا توجد طلبات معلقة، كافة العمليات معتمدة ومسكّنة.
                          </div>
                        ) : null}

                        <div 
                          onClick={() => {
                            setActiveTab('events');
                            setShowAlertsPopover(false);
                          }}
                          className="p-2.5 bg-slate-50 rounded-lg border border-slate-200 cursor-pointer hover:bg-slate-100 transition-colors"
                        >
                          <strong className="text-slate-900 block font-bold">
                            {stats.activeEvents} فعاليات إيفينت مسجلة ونشطة
                          </strong>
                          <span className="text-[11px] text-slate-600 block mt-0.5">
                            فحص البشرة وقوافل التوعية الصحية الميدانية
                          </span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}

            {currentUser?.permissions.canManageUsers && (
              <>
                <button
                  type="button"
                  onClick={() => setShowClearConfirmModal(true)}
                  className="hidden lg:flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-bold rounded-xl transition-colors border bg-red-50 text-red-800 border-red-200 hover:bg-red-100 cursor-pointer"
                  title="مسح وتصفير كافة البيانات المؤقتة والتجريبية من الجهاز والسحابة"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>مسح البيانات المؤقتة</span>
                </button>
                <button
                  onClick={() => setActiveTab('users')}
                  className={`hidden md:flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xl transition-colors border cursor-pointer ${
                    activeTab === 'users'
                      ? 'bg-rose-600 text-white border-rose-600'
                      : 'bg-rose-50 text-rose-900 border-rose-200 hover:bg-rose-100'
                  }`}
                  title="إدارة المستخدمين والصلاحيات"
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>إدارة المستخدمين</span>
                </button>
              </>
            )}

            {/* شارة المستخدم الحالي وزر الخروج السريع */}
            {currentUser && (
              <div className="flex items-center gap-1.5 bg-slate-100 border border-slate-200 rounded-xl p-1 sm:px-2.5 sm:py-1 text-xs shrink-0">
                <div className="hidden xl:flex flex-col text-right">
                  <span className="font-extrabold text-slate-900 text-[11px] leading-tight">
                    {currentUser.name}
                  </span>
                  <span className="text-[10px] font-bold text-orange-700 leading-tight">
                    {ROLE_LABELS_AR[currentUser.role]} ({currentUser.employeeCode})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={logout}
                  className="p-1.5 sm:px-2 sm:py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                  title="تسجيل الخروج أو تبديل الحساب"
                  aria-label="تسجيل الخروج"
                >
                  <LogOut className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
                  <span className="hidden sm:inline">خروج / تبديل</span>
                </button>
              </div>
            )}

          </div>

        </div>
      </div>

      {/* نافذة تأكيد مسح البيانات التجريبية */}
      {showClearConfirmModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full p-6 text-xs space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-red-100 text-red-700 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">مسح وتصفير كافة البيانات التجريبية</h3>
                <p className="text-[11px] text-slate-500 mt-0.5">تصفير عقود الرعاة، الفعاليات، البروموترز، وتقارير التفتيش</p>
              </div>
            </div>

            <p className="text-slate-600 bg-red-50/60 p-3 rounded-xl border border-red-100 leading-relaxed">
              سيتم مسح جميع السجلات المؤقتة والتجريبية من الجهاز ومن سحابة Supabase (الشركات، المساحات المصورة، الحجوزات، الفعاليات، جداول وحضور البروموترز، تقارير التفتيش والميدان، والحسابات التجريبية المؤقتة) وإعادة التطبيق إلى حالته النظيفة تماماً.
              <br />
              <strong className="text-slate-900 block mt-1">ملاحظة: سيتم الحفاظ على شبكة الـ 75 فرعاً الرسمية لمجموعة صيدليات طاي وقوالب اشتراطات هيئة الدواء وأسعار الكلاسات وحساب مدير النظام وأي حسابات مضافة يدوياً.</strong>
            </p>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                disabled={isClearingData}
                onClick={() => setShowClearConfirmModal(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors disabled:opacity-50"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={isClearingData}
                onClick={async () => {
                  setIsClearingData(true);
                  try {
                    const res = await clearAllDemoData(false);
                    setShowClearConfirmModal(false);
                    setSyncNotice(res.message);
                    setTimeout(() => setSyncNotice(null), 5500);
                  } finally {
                    setIsClearingData(false);
                  }
                }}
                className="px-4 py-2 text-xs font-bold text-white bg-red-600 hover:bg-red-700 rounded-xl transition-colors shadow-sm flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
              >
                {isClearingData ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <Trash2 className="w-4 h-4" />
                )}
                <span>{isClearingData ? 'جاري المسح...' : 'نعم، امسح كل البيانات المؤقتة'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {syncNotice && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-slate-950 text-white px-5 py-3 rounded-2xl shadow-2xl border border-emerald-500/40 flex items-center gap-3 text-xs font-bold">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{syncNotice}</span>
        </div>
      )}
    </header>
  );
};
