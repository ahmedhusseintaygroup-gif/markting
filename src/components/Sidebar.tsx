import React from 'react';
import { useApp, AppTab, ROLE_LABELS_AR } from '../context/AppContext';
import { 
  BarChart3, 
  Store, 
  Building2, 
  Calendar, 
  ShieldCheck, 
  Camera, 
  Database, 
  ExternalLink,
  Flame,
  Sparkles,
  Layers,
  Users,
  UserCheck,
  LogOut,
  PanelRightClose,
  PanelRightOpen,
  X
} from 'lucide-react';

interface SidebarProps {
  isCollapsed: boolean;
  setIsCollapsed: (collapsed: boolean | ((prev: boolean) => boolean)) => void;
  mobileOpen: boolean;
  setMobileOpen: (open: boolean) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  isCollapsed,
  setIsCollapsed,
  mobileOpen,
  setMobileOpen
}) => {
  const { activeTab, setActiveTab, stats, companies, currentUser, users, logout } = useApp();

  const isBranchUser = currentUser?.role === 'branch_user';
  const isPromoterUser = currentUser?.role === 'company_promoter';
  const perms = currentUser?.permissions;

  const rawCategories = [
    {
      title: 'العمليات والتسويق',
      items: [
        {
          id: 'overview' as AppTab,
          label: 'لوحة القيادة والمتابعة',
          icon: <BarChart3 className="w-5 h-5 shrink-0" />,
          badge: null,
          visible: Boolean(perms?.canViewOverview && !isBranchUser && !isPromoterUser)
        },
        {
          id: 'branches' as AppTab,
          label: isBranchUser ? `بيانات وصور الفرع (${currentUser?.branchCode || ''})` : 'دليل شبكة الفروع',
          icon: <Store className="w-5 h-5 shrink-0" />,
          badge: isBranchUser ? 'فرعي فقط' : `${stats.totalBranches} فرعاً`,
          visible: Boolean((perms?.canViewAllBranches || isBranchUser) && !isPromoterUser)
        },
        {
          id: 'rentals' as AppTab,
          label: isBranchUser ? 'صور وأماكن الإيجارات بالفرع' : 'إيجارات الواجهات والأرفف',
          icon: <Layers className="w-5 h-5 shrink-0" />,
          badge: !isBranchUser && stats.pendingBookings > 0 ? `${stats.pendingBookings} معلق` : null,
          badgeColor: 'bg-amber-500 text-slate-950 font-bold',
          visible: Boolean(perms?.canViewRentals && !isPromoterUser)
        },
        {
          id: 'companies' as AppTab,
          label: 'الشركات الشريكة والرعاة',
          icon: <Building2 className="w-5 h-5 shrink-0" />,
          badge: `${companies.length} شركة`,
          badgeColor: 'bg-orange-950 text-orange-200 border border-orange-800',
          visible: Boolean((perms?.canViewOverview || perms?.canCreateEditBookings) && !isBranchUser && !isPromoterUser)
        },
        {
          id: 'events' as AppTab,
          label: isBranchUser ? 'الإيفينتات الخاصة بالفرع' : 'الايفينتات وحملات البروموتر',
          icon: <Calendar className="w-5 h-5 shrink-0" />,
          badge: !isBranchUser && stats.pendingEvents > 0
            ? `${stats.pendingEvents} معلق`
            : stats.activeEvents > 0
            ? `${stats.activeEvents} نشط`
            : null,
          badgeColor: !isBranchUser && stats.pendingEvents > 0
            ? 'bg-amber-400 text-slate-950 font-extrabold animate-pulse'
            : 'bg-orange-700 text-white font-bold',
          visible: Boolean(perms?.canViewEvents && !isPromoterUser)
        },
        {
          id: 'promoter_portal' as AppTab,
          label: isPromoterUser ? 'إثبات الحضور وتسجيل الملاحظات' : 'سجل حضور وملاحظات البروموترز',
          icon: <UserCheck className="w-5 h-5 shrink-0" />,
          badge: isPromoterUser ? 'بوابة البروموتر' : null,
          badgeColor: 'bg-emerald-500 text-slate-950 font-bold',
          visible: Boolean(isPromoterUser || perms?.canCheckInPromoter || perms?.canManageEvents || perms?.canViewOverview)
        }
      ]
    },
    {
      title: 'التوثيق الميداني والرقابة',
      items: [
        {
          id: 'inspection' as AppTab,
          label: isBranchUser ? 'أدوات وقرارات التفتيش الصيدلي' : 'التفتيش الصيدلي الذكي',
          icon: <ShieldCheck className="w-5 h-5 shrink-0" />,
          badge: `%${stats.complianceAverage}`,
          visible: Boolean(perms?.canViewInspections && !isPromoterUser)
        },
        {
          id: 'live_feed' as AppTab,
          label: 'التغطية الحية بالصور',
          icon: <Camera className="w-5 h-5 shrink-0" />,
          badge: 'مباشر',
          visible: Boolean((perms?.canViewOverview || perms?.canCreateEditBookings) && !isBranchUser && !isPromoterUser)
        }
      ]
    },
    {
      title: 'إدارة النظام والبوابات',
      items: [
        {
          id: 'users' as AppTab,
          label: 'إدارة المستخدمين والصلاحيات',
          icon: <Users className="w-5 h-5 shrink-0" />,
          badge: `${users.length} مستخدم`,
          badgeColor: 'bg-rose-600 text-white font-bold',
          visible: Boolean(perms?.canManageUsers || currentUser?.role === 'system_admin')
        },
        {
          id: 'company_portal' as AppTab,
          label: 'بوابة حجز الشركات الخارجية',
          icon: <ExternalLink className="w-5 h-5 shrink-0" />,
          badge: 'رابط خارجي',
          badgeColor: 'bg-gradient-to-r from-orange-600 to-amber-600 text-slate-950 font-bold',
          visible: Boolean((perms?.canViewOverview || perms?.canCreateEditBookings) && !isBranchUser && !isPromoterUser)
        },
        {
          id: 'schema' as AppTab,
          label: 'هيكلية قاعدة البيانات (ERD)',
          icon: <Database className="w-5 h-5 shrink-0" />,
          badge: null,
          visible: Boolean(currentUser?.role === 'system_admin')
        }
      ]
    }
  ];

  const navCategories = rawCategories
    .map(cat => ({
      ...cat,
      items: cat.items.filter(i => i.visible)
    }))
    .filter(cat => cat.items.length > 0);

  const handleSelectTab = (tab: AppTab) => {
    setActiveTab(tab);
    if (mobileOpen) {
      setMobileOpen(false);
    }
  };

  return (
    <>
      {/* خلفية معتمة للهواتف عند فتح القائمة */}
      {mobileOpen && (
        <div 
          onClick={() => setMobileOpen(false)}
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-xs lg:hidden transition-opacity"
        />
      )}

      {/* الشريط الجانبي باللون البرتقالي المائل للغامق */}
      <aside
        className={`fixed top-0 right-0 z-50 h-screen transition-all duration-300 ease-in-out flex flex-col 
          bg-gradient-to-b from-[#241206] via-[#1b0d04] to-[#130802] text-slate-100 border-l border-orange-900/40 shadow-2xl
          ${mobileOpen ? 'translate-x-0 w-72' : 'translate-x-full lg:translate-x-0'}
          ${isCollapsed ? 'lg:w-20' : 'lg:w-72'}
        `}
      >
        {/* رأس القائمة الجانبية: هوية طاي جروب باللون البرتقالي الغامق */}
        <div className="h-16 px-4 flex items-center justify-between border-b border-orange-950/80 bg-[#2b1507]/80">
          
          {/* الشعار والاسم في حالة التوسيع */}
          {!isCollapsed ? (
            <div className="flex items-center gap-3 overflow-hidden">
              <div className="bg-white rounded-xl p-1.5 shadow-md shadow-orange-950/40 shrink-0 border border-orange-400/30 flex items-center justify-center">
                <img 
                  src="/assets/aistudio/Picture1_1deccf98.png" 
                  alt="شعار طاي جروب - د/ أسامة الطيبي" 
                  className="h-10 w-auto max-w-[56px] object-contain"
                />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h1 className="font-extrabold text-sm text-white tracking-tight truncate">
                    طاي جروب
                  </h1>
                  <span className="bg-orange-600/30 text-orange-200 text-[10px] font-bold px-1.5 py-0.2 rounded border border-orange-500/40">
                    {isBranchUser ? currentUser?.branchCode : `${stats.totalBranches} فرعاً`}
                  </span>
                </div>
                <p className="text-[11px] text-orange-200/90 truncate font-semibold">
                  {currentUser ? ROLE_LABELS_AR[currentUser.role] : 'د/ أسامة الطيبي · التسويق'}
                </p>
              </div>
            </div>
          ) : (
            /* في حالة الطي */
            <div className="mx-auto">
              <div className="bg-white rounded-xl p-1.5 shadow-md shadow-orange-950/40 border border-orange-400/30 flex items-center justify-center" title="طاي جروب - د/ أسامة الطيبي">
                <img 
                  src="/assets/aistudio/Picture1_1deccf98.png" 
                  alt="Tay Group" 
                  className="w-9 h-9 object-contain"
                />
              </div>
            </div>
          )}

          {/* زر غلق القائمة في الموبايل أو طي/توسيع القائمة على سطح المكتب */}
          <div className="flex items-center gap-1">
            <button
              onClick={() => setMobileOpen(false)}
              className="p-1.5 rounded-lg text-orange-300 hover:text-white hover:bg-orange-950/60 lg:hidden"
              title="إغلاق القائمة"
            >
              <X className="w-5 h-5" />
            </button>

            <button
              onClick={() => setIsCollapsed(!isCollapsed)}
              className="hidden lg:flex p-1.5 rounded-lg text-orange-300 hover:text-white hover:bg-orange-950/60 transition-colors"
              title={isCollapsed ? 'توسيع القائمة الجانبية' : 'طي القائمة الجانبية'}
            >
              {isCollapsed ? (
                <PanelRightOpen className="w-5 h-5 text-amber-400" />
              ) : (
                <PanelRightClose className="w-5 h-5 text-orange-300 hover:text-amber-300" />
              )}
            </button>
          </div>
        </div>

        {/* شارة سريعة ملهمة باللون البرتقالي الغامق */}
        {!isCollapsed && (
          <div className="px-4 py-3 bg-gradient-to-r from-orange-950/70 via-amber-950/40 to-orange-950/50 border-b border-orange-900/30 flex items-center justify-between text-xs">
            <div className="flex items-center gap-2 text-orange-200 truncate">
              <Flame className="w-4 h-4 text-orange-400 animate-pulse shrink-0" />
              <span className="font-semibold text-[11px] truncate">
                {isBranchUser
                  ? currentUser?.branchName || 'فرع طاي جروب'
                  : isPromoterUser
                  ? currentUser?.companyName || 'بروموتر الشركة'
                  : 'حملات ترويجية نشطة'}
              </span>
            </div>
            <span className="font-mono font-bold text-amber-400 text-xs shrink-0">
              {currentUser?.employeeCode}
            </span>
          </div>
        )}

        {/* قائمة الروابط والتبويبات المقسمة */}
        <div className="flex-1 overflow-y-auto py-3 px-2.5 space-y-5 scrollbar-thin scrollbar-thumb-orange-950 scrollbar-track-transparent">
          {navCategories.map((category, idx) => (
            <div key={idx} className="space-y-1">
              {!isCollapsed && (
                <div className="px-3 pb-1 text-[11px] font-bold uppercase tracking-wider text-orange-300/70">
                  {category.title}
                </div>
              )}

              <div className="space-y-1">
                {category.items.map((item) => {
                  const isActive = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => handleSelectTab(item.id)}
                      title={isCollapsed ? item.label : undefined}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-bold transition-all group relative cursor-pointer ${
                        isActive
                          ? 'bg-gradient-to-r from-orange-700 via-orange-600 to-amber-600 text-white shadow-lg shadow-orange-950/60'
                          : 'text-slate-300 hover:text-white hover:bg-orange-950/60'
                      } ${isCollapsed ? 'justify-center px-0' : ''}`}
                    >
                      {/* مؤشر تفاعلي ملون */}
                      <span className={`transition-transform duration-200 group-hover:scale-110 ${
                        isActive ? 'text-amber-200' : 'text-orange-400 group-hover:text-amber-400'
                      }`}>
                        {item.icon}
                      </span>

                      {!isCollapsed && (
                        <div className="flex-1 flex items-center justify-between min-w-0 text-right">
                          <span className="truncate">{item.label}</span>
                          {item.badge && (
                            <span className={`text-[10px] px-2 py-0.5 rounded-full font-mono ${
                              item.badgeColor 
                                ? item.badgeColor 
                                : isActive 
                                ? 'bg-white/20 text-white' 
                                : 'bg-orange-950/90 text-orange-200 border border-orange-800/50'
                            }`}>
                              {item.badge}
                            </span>
                          )}
                        </div>
                      )}

                      {/* شارة صغيرة عند الطي */}
                      {isCollapsed && item.badge && (
                        <span className="absolute top-1.5 left-2 w-2 h-2 rounded-full bg-amber-400 ring-2 ring-[#241206]" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {/* ذيل القائمة: معلومات المستخدم الحالي وزر تسجيل الخروج */}
        <div className="p-3 border-t border-orange-950/80 bg-[#190c04] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-amber-500 via-orange-600 to-orange-700 flex items-center justify-center text-white font-bold text-xs shrink-0 ring-2 ring-orange-800/40">
              {currentUser?.name ? currentUser.name.slice(0, 2) : 'طاي'}
            </div>
            {!isCollapsed && (
              <div className="min-w-0 flex-1">
                <h4 className="text-xs font-bold text-white truncate">{currentUser?.name}</h4>
                <p className="text-[10px] text-orange-200/80 truncate">
                  {currentUser ? `${ROLE_LABELS_AR[currentUser.role]} (${currentUser.employeeCode})` : ''}
                </p>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={logout}
            title="تسجيل الخروج أو تبديل الحساب"
            className="p-2 rounded-xl bg-rose-950/70 hover:bg-rose-700 text-rose-200 hover:text-white transition-colors shrink-0 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>

      </aside>
    </>
  );
};
