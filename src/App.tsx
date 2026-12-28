/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { OverviewView } from './components/OverviewView';
import { BranchesView } from './components/BranchesView';
import { RentalsView } from './components/RentalsView';
import { EventsView } from './components/EventsView';
import { CompanyPortal } from './components/CompanyPortal';
import { InspectionView } from './components/InspectionView';
import { LiveFeedView } from './components/LiveFeedView';
import { SchemaView } from './components/SchemaView';
import { CompaniesView } from './components/CompaniesView';
import { ExternalEventBookingView } from './components/ExternalEventBookingView';
import { LoginView } from './components/LoginView';
import { UsersManagementView } from './components/UsersManagementView';
import { PromoterAttendanceView } from './components/PromoterAttendanceView';
import { MobileBottomNav } from './components/MobileBottomNav';
import { ExternalLink, ShieldCheck, Database, AlertCircle, CheckCircle2, X } from 'lucide-react';

const MainLayout: React.FC = () => {
  const { activeTab, setActiveTab, currentUser, eventsActionAlert, clearEventsActionAlert } = useApp();

  // فحص ما إذا كان الرابط مرسلاً كرابط خارجي لحجز الإيفينتات (?booking=events أو ?booking=indoor أو ?booking=outdoor)
  // أو كرابط خارجي لبوابة تسجيل الشركات وإيجار الواجهات والأماكن (?portal=company أو ?booking=rentals أو ?booking=company)
  const [externalBookingMode, setExternalBookingMode] = useState<'none' | 'all' | 'internal_branch' | 'outdoor_campaign' | 'company_portal'>(() => {
    const params = new URLSearchParams(window.location.search);
    const portalParam = (params.get('portal') || '').toLowerCase();
    const bookingParam = (params.get('booking') || '').toLowerCase();
    if (
      portalParam === 'company' ||
      portalParam === 'rentals' ||
      portalParam === 'spaces' ||
      bookingParam === 'company' ||
      bookingParam === 'rentals' ||
      bookingParam === 'spaces'
    ) {
      return 'company_portal';
    }
    if (bookingParam === 'indoor' || bookingParam === 'internal') return 'internal_branch';
    if (bookingParam === 'outdoor') return 'outdoor_campaign';
    if (bookingParam === 'events' || bookingParam === 'all' || bookingParam === 'event') return 'all';
    return 'none';
  });

  // حالة طي القائمة الجانبية (مخزنة في المتصفح)
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(() => {
    const saved = localStorage.getItem('tay_sidebar_collapsed');
    return saved ? JSON.parse(saved) : false;
  });

  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem('tay_sidebar_collapsed', JSON.stringify(isSidebarCollapsed));
    } catch {
      // ignore storage quota errors
    }
  }, [isSidebarCollapsed]);

  const handleToggleSidebar = () => {
    if (window.innerWidth < 1024) {
      setMobileSidebarOpen(prev => !prev);
    } else {
      setIsSidebarCollapsed(prev => !prev);
    }
  };

  if (externalBookingMode === 'company_portal') {
    return (
      <div className="min-h-screen bg-[#faf6f3] text-slate-900 font-['Cairo',sans-serif] py-6 px-4 sm:px-6 lg:px-8">
        <CompanyPortal
          isExternalStandalone={true}
          onBackToAdmin={() => {
            const url = new URL(window.location.href);
            url.searchParams.delete('portal');
            url.searchParams.delete('booking');
            window.history.replaceState({}, '', url.toString());
            setExternalBookingMode('none');
            setActiveTab('rentals');
          }}
        />
      </div>
    );
  }

  if (externalBookingMode !== 'none') {
    return (
      <ExternalEventBookingView
        initialScope={externalBookingMode}
      />
    );
  }

  if (!currentUser) {
    return <LoginView />;
  }

  // واجهة مستقلة ومبسطة تماماً لحساب البروموتر بدون أي قوائم جانبية أو أشرطة تنقل أو روابط إضافية
  if (currentUser.role === 'company_promoter') {
    return (
      <div className="min-h-screen bg-[#faf6f3] text-slate-900 font-['Cairo',sans-serif]">
        <PromoterAttendanceView />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#faf6f3] text-slate-900 flex flex-col font-['Cairo',sans-serif]">
      
      {/* القائمة الجانبية القابلة للطي والمصممة باللون البرتقالي الغامق */}
      <Sidebar 
        isCollapsed={isSidebarCollapsed} 
        setIsCollapsed={setIsSidebarCollapsed} 
        mobileOpen={mobileSidebarOpen}
        setMobileOpen={setMobileSidebarOpen}
      />

      {/* منطقة المحتوى الرئيسي المزاحة حسب عرض القائمة الجانبية في نمط RTL */}
      <div 
        className={`flex-1 flex flex-col transition-all duration-300 ease-in-out ${
          isSidebarCollapsed ? 'lg:mr-20' : 'lg:mr-72'
        }`}
      >
        {/* الشريط العلوي المطور */}
        <Header 
          onToggleSidebar={handleToggleSidebar} 
          isSidebarCollapsed={isSidebarCollapsed} 
        />

        {/* محتوى الشاشات والتبويبات */}
        <main className="flex-1 w-full max-w-[1600px] mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 safe-area-bottom-offset lg:pb-6">
          {eventsActionAlert && activeTab !== 'events' && (
            <div
              key={eventsActionAlert.id}
              className={`mb-4 flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-sm font-bold shadow-sm ${
                eventsActionAlert.type === 'error'
                  ? 'bg-red-50 border-red-200 text-red-800'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-800'
              }`}
              role="alert"
            >
              <div className="flex items-center gap-2 min-w-0">
                {eventsActionAlert.type === 'error' ? (
                  <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                )}
                <span className="truncate">{eventsActionAlert.message}</span>
              </div>
              <button
                type="button"
                onClick={clearEventsActionAlert}
                className="p-1 rounded-lg hover:bg-black/5 transition-colors shrink-0 cursor-pointer"
                aria-label="إغلاق التنبيه"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
          {activeTab === 'overview' && <OverviewView />}
          {activeTab === 'branches' && <BranchesView />}
          {activeTab === 'rentals' && <RentalsView />}
          {activeTab === 'companies' && <CompaniesView />}
          {activeTab === 'events' && <EventsView />}
          {activeTab === 'company_portal' && <CompanyPortal />}
          {activeTab === 'inspection' && <InspectionView />}
          {activeTab === 'live_feed' && <LiveFeedView />}
          {activeTab === 'schema' && <SchemaView />}
          {activeTab === 'users' && <UsersManagementView />}
          {activeTab === 'promoter_portal' && <PromoterAttendanceView />}
        </main>

        {/* تذييل الصفحة بتنسيق اللون البرتقالي المائل للغامق */}
        <footer className="hidden lg:block bg-white/80 border-t border-orange-100 py-6 text-xs text-slate-500 mt-12">
          <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <div className="bg-white p-1 rounded-lg border border-orange-200 shadow-xs flex items-center justify-center">
                <img 
                  src="/assets/aistudio/Picture1_1deccf98.png" 
                  alt="طاي جروب - د/ أسامة الطيبي" 
                  className="h-6 w-auto max-w-[36px] object-contain" 
                />
              </div>
              <span className="font-bold text-slate-800">مجموعة صيدليات طاي (Tay Group · د/ أسامة الطيبي)</span>
              <span className="hidden sm:inline">· منظومة المتابعة والتشغيل</span>
            </div>

            {currentUser.role !== 'branch_user' && (
              <div className="flex items-center gap-4 text-xs font-semibold">
                <button 
                  onClick={() => setActiveTab('company_portal')} 
                  className="hover:text-orange-700 flex items-center gap-1 transition-colors text-orange-800"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>بوابة حجز الشركات</span>
                </button>
                <span>·</span>
                <button 
                  onClick={() => setActiveTab('inspection')} 
                  className="hover:text-amber-700 flex items-center gap-1 transition-colors text-slate-600"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-amber-600" />
                  <span>التفتيش الصيدلي</span>
                </button>
                {currentUser.role === 'system_admin' && (
                  <>
                    <span>·</span>
                    <button 
                      onClick={() => setActiveTab('schema')} 
                      className="hover:text-slate-900 flex items-center gap-1 transition-colors text-slate-600"
                    >
                      <Database className="w-3.5 h-3.5" />
                      <span>هيكلية قاعدة البيانات (ERD)</span>
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </footer>
      </div>

      {/* شريط التنقل السفلي الثابت للهواتف */}
      <MobileBottomNav onOpenMenu={() => setMobileSidebarOpen(true)} />

    </div>
  );
};

export default function App() {
  return (
    <AppProvider>
      <MainLayout />
    </AppProvider>
  );
}
