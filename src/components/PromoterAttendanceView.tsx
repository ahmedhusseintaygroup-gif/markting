import React, { useState, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { todayInCairo } from '../lib/dateUtils';
import {
  UserCheck,
  CheckCircle2,
  FileText,
  LogOut,
  MapPin,
  Clock
} from 'lucide-react';

export const PromoterAttendanceView: React.FC = () => {
  const {
    currentUser,
    branches,
    events,
    promoterAttendanceLogs,
    recordPromoterCheckIn,
    recordPromoterCheckOut,
    slicePagination,
    loadMoreSlice,
    logout
  } = useApp();

  const isPromoterAccount = currentUser?.role === 'company_promoter';
  const promoterDisplayName = currentUser?.promoterName || currentUser?.name || 'بروموتر الشركة';
  const promoterCompany = currentUser?.companyName || 'شركة شريكة';

  // الإيفينتات المرتبطة بالبروموتر لتحديد الفرع تلقائياً إن وجد
  const myEvents = useMemo(() => {
    if (!isPromoterAccount) return events;
    const cleanName = (currentUser?.promoterName || currentUser?.name || '').trim().toLowerCase();
    const cleanPhone = (currentUser?.phone || '').trim();
    const cleanComp = (currentUser?.companyName || '').trim().toLowerCase();

    return events.filter(ev => {
      const hasPromoter = ev.promoters.some(
        p =>
          p.name.toLowerCase().includes(cleanName) ||
          (cleanPhone && p.phone === cleanPhone)
      );
      const sameCompany = cleanComp && ev.companyName.toLowerCase().includes(cleanComp.split(' ')[0]);
      const sameBranch =
        currentUser?.branchId &&
        (ev.branchId === currentUser.branchId || ev.branchIds?.includes(currentUser.branchId));
      return hasPromoter || sameCompany || sameBranch;
    });
  }, [events, currentUser, isPromoterAccount]);

  const myLogs = useMemo(() => {
    if (!isPromoterAccount) return promoterAttendanceLogs;
    return promoterAttendanceLogs.filter(
      l =>
        l.userId === currentUser?.id ||
        l.promoterPhone === currentUser?.phone ||
        l.promoterName.includes(currentUser?.promoterName || '')
    );
  }, [promoterAttendanceLogs, currentUser, isPromoterAccount]);

  const todayStr = todayInCairo();
  const activeTodayLog = useMemo(
    () => myLogs.find(l => l.date === todayStr && l.status === 'present'),
    [myLogs, todayStr]
  );

  const [selectedBranchId, setSelectedBranchId] = useState<string>(
    currentUser?.branchId || myEvents[0]?.branchId || branches[0]?.id || ''
  );
  const [notesInput, setNotesInput] = useState<string>('');
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg(prev => (prev === msg ? null : prev));
    }, 3500);
  };

  const handleCheckIn = (e: React.FormEvent) => {
    e.preventDefault();
    const branch =
      branches.find(b => b.id === selectedBranchId) ||
      branches.find(b => b.id === currentUser?.branchId) ||
      branches[0];

    if (!branch) return;

    const matchedEvent =
      myEvents.find(ev => ev.branchId === branch.id || ev.branchIds?.includes(branch.id)) || myEvents[0];

    recordPromoterCheckIn({
      branchId: branch.id,
      branchName: branch.name,
      eventId: matchedEvent?.id,
      eventTitle: matchedEvent?.title,
      companyName: promoterCompany,
      promoterName: promoterDisplayName,
      promoterPhone: currentUser?.phone || '01000000201',
      salesAchieved: 0,
      notes: notesInput.trim() || 'تم إثبات الحضور الميداني بالفرع'
    });

    setNotesInput('');
    showToast(`تم تسجيل وإثبات الحضور وحفظ الملاحظات اليومية في "${branch.name}" بنجاح ✓`);
  };

  const handleQuickCheckOut = (logId: string, existingNotes: string) => {
    const finalNotes = notesInput.trim() ? `${existingNotes} | ${notesInput.trim()}` : existingNotes;
    recordPromoterCheckOut(logId, 0, finalNotes);
    setNotesInput('');
    showToast('تم تسجيل الانصراف وحفظ الملاحظات اليومية بنجاح ✓');
  };

  return (
    <div className="max-w-xl mx-auto px-4 py-8 space-y-6">
      {toastMsg && (
        <div className="fixed bottom-5 left-5 right-5 sm:left-auto sm:right-5 z-50 bg-slate-900 text-white px-4 py-3 rounded-xl shadow-lg border border-emerald-500/40 flex items-center gap-2 text-xs font-bold">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* شريط علوي مختصر جداً لبيانات البروموتر وزر تسجيل الخروج فقط */}
      <div className="bg-white rounded-2xl border border-orange-200/80 p-4 shadow-xs flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-orange-600 to-amber-600 text-white flex items-center justify-center shrink-0 shadow-xs">
            <UserCheck className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm sm:text-base font-black text-slate-900 truncate">
              {promoterDisplayName}
            </h1>
            <p className="text-xs text-slate-500 truncate">
              {promoterCompany}
              {currentUser?.employeeCode ? ` • كود: ${currentUser.employeeCode}` : ''}
            </p>
          </div>
        </div>

        {isPromoterAccount && (
          <button
            type="button"
            onClick={logout}
            className="px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold text-xs flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>تسجيل خروج</span>
          </button>
        )}
      </div>

      {/* البطاقة الأساسية الوحيدة: زر تسجيل الحضور + مساحة كتابة الملاحظات اليومية */}
      <div className="bg-white rounded-3xl border border-orange-200 p-6 shadow-sm space-y-5">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-base font-black text-slate-900">
              إثبات الحضور والملاحظات اليومية
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              سجّل حضورك الميداني بالفرع واكتب ملاحظاتك اليومية مباشرة
            </p>
          </div>
          <span className="font-mono text-xs font-bold text-orange-800 bg-orange-50 px-3 py-1 rounded-full border border-orange-200">
            {todayStr}
          </span>
        </div>

        <form onSubmit={handleCheckIn} className="space-y-4">
          {/* اختيار الفرع */}
          <div>
            <label className="block text-xs font-extrabold text-slate-800 mb-1.5 flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-orange-600" />
              <span>الفرع المتواجد به اليوم</span>
            </label>
            <select
              value={selectedBranchId}
              onChange={(e) => setSelectedBranchId(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 focus:outline-none focus:border-orange-500"
              required
            >
              {branches.map(b => (
                <option key={b.id} value={b.id}>
                  {b.code} - {b.name} ({b.governorate})
                </option>
              ))}
            </select>
          </div>

          {/* مساحة كتابة الملاحظات اليومية للبروموتر */}
          <div>
            <label className="block text-xs font-extrabold text-slate-800 mb-1.5 flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-orange-600" />
              <span>الملاحظات اليومية للبروموتر</span>
            </label>
            <textarea
              rows={5}
              value={notesInput}
              onChange={(e) => setNotesInput(e.target.value)}
              placeholder="اكتب ملاحظاتك اليومية هنا (حالة توافر الأصناف، تفاعل العملاء، ملاحظات العرض داخل الفرع)..."
              className="w-full px-3.5 py-3 bg-slate-50 border border-slate-200 rounded-2xl text-xs leading-relaxed text-slate-900 focus:outline-none focus:border-orange-500 focus:bg-white transition-all"
              required
            />
          </div>

          {/* زر تسجيل الحضور البارز */}
          <button
            type="submit"
            className="w-full py-3.5 px-5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-black text-sm rounded-2xl shadow-md flex items-center justify-center gap-2 cursor-pointer transition-all"
          >
            <CheckCircle2 className="w-5 h-5" />
            <span>تسجيل الحضور وحفظ الملاحظات اليومية</span>
          </button>

          {/* زر تسجيل الانصراف في حال كان حاضراً اليوم */}
          {activeTodayLog && (
            <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3 bg-emerald-50/70 p-3 rounded-2xl border border-emerald-200 text-xs">
              <div className="flex items-center gap-2 text-emerald-900 font-bold">
                <Clock className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>تم إثبات حضورك اليوم الساعة {activeTodayLog.checkInTime} ({activeTodayLog.branchName})</span>
              </div>
              <button
                type="button"
                onClick={() => handleQuickCheckOut(activeTodayLog.id, activeTodayLog.notes)}
                className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl shrink-0 cursor-pointer"
              >
                تسجيل انصراف
              </button>
            </div>
          )}
        </form>
      </div>

      {/* عرض مختصر لآخر الملاحظات المسجلة */}
      {myLogs.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-2.5">
          <h3 className="text-xs font-extrabold text-slate-700">
            آخر سجلات الحضور والملاحظات اليومية ({myLogs.length})
          </h3>
          <div className="space-y-2 max-h-56 overflow-y-auto">
            {myLogs.slice(0, 5).map(log => (
              <div
                key={log.id}
                className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-xs space-y-1"
              >
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span className="font-bold text-slate-800">{log.branchName}</span>
                  <span className="font-mono">
                    {log.date} • حضور: {log.checkInTime}
                    {log.checkOutTime ? ` • انصراف: ${log.checkOutTime}` : ''}
                  </span>
                </div>
                <p className="text-slate-700 leading-relaxed">{log.notes}</p>
              </div>
            ))}
          </div>
          {slicePagination.promoterAttendance?.hasMore && (
            <div className="pt-2 flex justify-center">
              <button
                type="button"
                disabled={slicePagination.promoterAttendance.loading}
                onClick={() => loadMoreSlice('promoterAttendance')}
                className="px-4 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-700 text-xs font-bold cursor-pointer transition-colors"
              >
                {slicePagination.promoterAttendance.loading ? 'جاري التحميل...' : 'تحميل المزيد من سجلات الحضور'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
