import React from 'react';
import { useApp, AppTab } from '../context/AppContext';
import {
  BarChart3,
  Calendar,
  Store,
  Layers,
  ShieldCheck,
  Menu
} from 'lucide-react';

interface MobileBottomNavProps {
  onOpenMenu: () => void;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({ onOpenMenu }) => {
  const { activeTab, setActiveTab, stats, currentUser } = useApp();

  if (!currentUser || currentUser.role === 'company_promoter') {
    return null;
  }

  const isBranchUser = currentUser.role === 'branch_user';
  const perms = currentUser.permissions;

  const allItems: Array<{
    id: AppTab;
    label: string;
    icon: React.ReactNode;
    badge?: number;
    badgeCls?: string;
    visible: boolean;
  }> = [
    {
      id: 'overview',
      label: 'الرئيسية',
      icon: <BarChart3 className="w-5 h-5" />,
      visible: Boolean(perms?.canViewOverview && !isBranchUser)
    },
    {
      id: 'events',
      label: 'الإيفينتات',
      icon: <Calendar className="w-5 h-5" />,
      badge: !isBranchUser && stats.pendingEvents > 0 ? stats.pendingEvents : undefined,
      badgeCls: 'bg-orange-600 text-white',
      visible: Boolean(perms?.canViewEvents)
    },
    {
      id: 'branches',
      label: isBranchUser ? 'فرعي' : 'الفروع',
      icon: <Store className="w-5 h-5" />,
      visible: Boolean(perms?.canViewAllBranches || isBranchUser)
    },
    {
      id: 'rentals',
      label: 'الإيجارات',
      icon: <Layers className="w-5 h-5" />,
      badge: !isBranchUser && stats.pendingBookings > 0 ? stats.pendingBookings : undefined,
      badgeCls: 'bg-amber-500 text-slate-950',
      visible: Boolean(perms?.canViewRentals)
    },
    {
      id: 'inspection',
      label: 'التفتيش',
      icon: <ShieldCheck className="w-5 h-5" />,
      visible: Boolean(perms?.canViewInspections && isBranchUser)
    }
  ];

  const items = allItems.filter(i => i.visible);

  return (
    <nav
      aria-label="التنقل السريع"
      className="fixed bottom-0 inset-x-0 z-40 lg:hidden bg-white/95 backdrop-blur-md border-t border-orange-200/80 shadow-[0_-6px_20px_rgba(36,18,6,0.08)] safe-area-pb"
    >
      <div className="flex items-stretch justify-around px-1 pt-1.5">
        {items.map(item => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`relative flex-1 flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-xl text-[10px] font-bold transition-colors cursor-pointer min-w-0 ${
                isActive
                  ? 'text-orange-800 bg-orange-50'
                  : 'text-slate-500 hover:text-orange-700'
              }`}
            >
              <span className="relative">
                {item.icon}
                {item.badge !== undefined && item.badge > 0 && (
                  <span
                    className={`absolute -top-1.5 -left-2.5 min-w-[17px] h-[17px] px-1 rounded-full text-[9px] font-mono font-extrabold flex items-center justify-center ring-2 ring-white ${
                      item.badgeCls || 'bg-orange-600 text-white'
                    }`}
                  >
                    {item.badge > 99 ? '99+' : item.badge}
                  </span>
                )}
              </span>
              <span className="truncate max-w-full">{item.label}</span>
              {isActive && (
                <span className="w-5 h-0.5 rounded-full bg-orange-700 mt-0.5" />
              )}
            </button>
          );
        })}

        <button
          type="button"
          onClick={onOpenMenu}
          className="flex-1 flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-xl text-[10px] font-bold text-slate-600 hover:text-orange-800 hover:bg-orange-50 transition-colors cursor-pointer min-w-0"
        >
          <Menu className="w-5 h-5" />
          <span>المزيد</span>
        </button>
      </div>
    </nav>
  );
};
