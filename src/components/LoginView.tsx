import React, { useState } from 'react';
import { useApp, ROLE_LABELS_AR } from '../context/AppContext';
import { SystemUser, UserRole } from '../types';
import {
  ShieldCheck,
  Lock,
  UserCheck,
  Phone,
  KeyRound,
  AlertCircle,
  CheckCircle2,
  Building2,
  Users,
  Store,
  Briefcase,
  Sparkles,
  LogIn,
  Eye,
  EyeOff
} from 'lucide-react';

export const LoginView: React.FC = () => {
  const { login, users } = useApp();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [selectedRoleFilter, setSelectedRoleFilter] = useState<UserRole | 'all'>('all');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const res = login(identifier, password);
    if (!res.success) {
      setErrorMsg(res.error || 'تعذر تسجيل الدخول');
    }
  };

  const handleQuickLogin = (user: SystemUser) => {
    setErrorMsg(null);
    setIdentifier(user.employeeCode);
    setPassword(user.password);
    const res = login(user.employeeCode, user.password);
    if (!res.success) {
      setErrorMsg(res.error || 'تعذر تسجيل الدخول');
    }
  };

  const roleBadgeStyle = (role: UserRole) => {
    switch (role) {
      case 'system_admin':
        return 'bg-rose-100 text-rose-900 border-rose-300';
      case 'senior_management':
        return 'bg-amber-100 text-amber-900 border-amber-300';
      case 'marketing_manager':
        return 'bg-purple-100 text-purple-900 border-purple-300';
      case 'admin_staff':
        return 'bg-sky-100 text-sky-900 border-sky-300';
      case 'branch_user':
        return 'bg-emerald-100 text-emerald-900 border-emerald-300';
      case 'company_promoter':
        return 'bg-orange-100 text-orange-900 border-orange-300';
    }
  };

  const roleSummaryDescription = (role: UserRole) => {
    switch (role) {
      case 'system_admin':
        return 'كافة صلاحيات النظام + إضافة المستخدمين وتحديد الصلاحيات وإيقاف وتشغيل الحسابات';
      case 'senior_management':
        return 'الاطلاع على كل الخطط والإيفينتات وخطط الإيجارات والتنفيذ + الاعتماد النهائي للاتفاقيات';
      case 'marketing_manager':
        return 'متابعة العمل + الموافقة المبدئية على الاتفاقيات لرفعها لاعتماد الإدارة العليا';
      case 'admin_staff':
        return 'متابعة الطلبات وإدخال البيانات والعقود والإيفينتات والتفتيش';
      case 'branch_user':
        return 'معرفة الإيفينتات الخاصة بالفرع + مراجعة أدوات وقرارات التفتيش الصيدلي + صور وأماكن الإيجارات فقط';
      case 'company_promoter':
        return 'تسجيل الدخول + إثبات الحضور الفعلي بالفرع + تسجيل الملاحظات والمبيعات المحققة';
    }
  };

  const filteredDemoUsers = users.filter(
    u => selectedRoleFilter === 'all' || u.role === selectedRoleFilter
  );

  return (
    <div dir="rtl" className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-orange-950 flex flex-col justify-between p-4 sm:p-6 lg:p-10 text-slate-900">
      <div className="max-w-6xl w-full mx-auto my-auto grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        
        {/* بطاقة تسجيل الدخول الرئيسية */}
        <div className="lg:col-span-5 bg-white rounded-3xl shadow-2xl border border-orange-200/60 p-6 sm:p-8 flex flex-col justify-between">
          <div>
            {/* الشعار والهوية */}
            <div className="flex items-center gap-3.5 pb-5 border-b border-slate-100">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-orange-600 via-orange-500 to-amber-500 flex items-center justify-center text-white font-black text-xl shadow-lg shadow-orange-600/30">
                طاي
              </div>
              <div>
                <h1 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight">
                  مجموعة صيدليات طاي جروب
                </h1>
                <p className="text-xs font-semibold text-orange-700 mt-0.5">
                  بوابة الدخول الموحدة لإدارة التسويق والفروع الـ 75 والبروموترز
                </p>
              </div>
            </div>

            <div className="mt-6">
              <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                <Lock className="w-4 h-4 text-orange-600" />
                <span>تسجيل الدخول للنظام</span>
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                أدخل رقم الكود الوظيفي (مثال: <span className="font-mono font-bold text-slate-700">ADM-001</span> أو <span className="font-mono font-bold text-slate-700">TAY-001</span>) أو رقم الموبايل وكلمة المرور
              </p>
            </div>

            {errorMsg && (
              <div className="mt-4 bg-rose-50 border border-rose-200 text-rose-900 rounded-2xl p-3.5 flex items-start gap-2.5 text-xs font-bold">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  رقم الكود الوظيفي أو رقم الموبايل
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-400 absolute right-3.5 top-3" />
                  <input
                    type="text"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="مثال: ADM-001 أو TAY-001 أو 01000000001"
                    className="w-full pr-10 pl-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500 font-mono"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  كلمة المرور
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute right-3.5 top-3" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="أدخل كلمة المرور"
                    className="w-full pr-10 pl-10 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500 font-mono"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(prev => !prev)}
                    className="absolute left-3 top-2.5 text-slate-400 hover:text-slate-600 p-0.5"
                    title={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-3 px-4 bg-gradient-to-r from-orange-600 via-orange-500 to-amber-500 hover:from-orange-700 hover:to-amber-600 text-white font-extrabold text-sm rounded-xl shadow-lg shadow-orange-600/25 flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                <span>دخول إلى المنظومة</span>
              </button>
            </form>
          </div>

          <div className="mt-6 pt-4 border-t border-slate-100 text-[11px] text-slate-500 space-y-1.5">
            <div className="flex items-center gap-1.5 font-bold text-slate-700">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>نظام صلاحيات متعدد المستويات (RBAC) جاهز للنشر</span>
            </div>
            <p className="leading-relaxed">
              يتحكم مدير النظام في إضافة المستخدمين وتحديد صلاحيات كل حساب وإيقاف أو تفعيل الحسابات في أي وقت.
            </p>
          </div>
        </div>

        {/* لوحة الحسابات الجاهزة للتجربة الفورية (6 فئات مستخدمين) */}
        <div className="lg:col-span-7 bg-slate-900/90 backdrop-blur-md text-white rounded-3xl border border-slate-800 p-6 sm:p-8 flex flex-col justify-between shadow-2xl">
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-800">
              <div>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-orange-500/20 text-orange-300 border border-orange-500/30 mb-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>جاهز للنشر والتشغيل الفعلي</span>
                </span>
                <h2 className="text-base sm:text-lg font-extrabold text-white">
                  الحسابات المعتمدة في النظام (اضغط للدخول المباشر)
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  اختر حساباً للدخول المباشر أو سجّل الدخول بالكود الوظيفي وكلمة المرور
                </p>
              </div>
            </div>

            {/* فلاتر الأدوار الـ 6 */}
            <div className="flex items-center gap-1.5 flex-wrap mt-4">
              <button
                type="button"
                onClick={() => setSelectedRoleFilter('all')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  selectedRoleFilter === 'all'
                    ? 'bg-orange-500 text-white'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                الكل ({users.length})
              </button>
              {(['system_admin', 'senior_management', 'marketing_manager', 'admin_staff', 'branch_user', 'company_promoter'] as UserRole[]).map(role => {
                const count = users.filter(u => u.role === role).length;
                return (
                  <button
                    key={role}
                    type="button"
                    onClick={() => setSelectedRoleFilter(role)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      selectedRoleFilter === role
                        ? 'bg-orange-500 text-white'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {ROLE_LABELS_AR[role]} ({count})
                  </button>
                );
              })}
            </div>

            {/* قائمة الحسابات */}
            <div className="mt-4 space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
              {filteredDemoUsers.map((u) => (
                <div
                  key={u.id}
                  className={`p-3.5 rounded-2xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    u.isActive
                      ? 'bg-slate-800/90 border-slate-700 hover:border-orange-500/60'
                      : 'bg-rose-950/30 border-rose-800/50 opacity-75'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`text-[11px] font-extrabold px-2 py-0.5 rounded-md border ${roleBadgeStyle(u.role)}`}>
                        {ROLE_LABELS_AR[u.role]}
                      </span>
                      <span className="font-bold text-sm text-white">{u.name}</span>
                      {!u.isActive && (
                        <span className="text-[10px] font-extrabold bg-rose-600 text-white px-2 py-0.5 rounded">
                          حساب موقوف
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-300 leading-relaxed">
                      {roleSummaryDescription(u.role)}
                    </p>
                    <div className="flex items-center gap-3 flex-wrap pt-1 text-[11px] font-mono text-slate-400">
                      <span>الكود: <strong className="text-orange-300">{u.employeeCode}</strong></span>
                      <span>الموبايل: <strong className="text-slate-200">{u.phone}</strong></span>
                      <span>كلمة المرور: <strong className="text-emerald-300">{u.password}</strong></span>
                      {u.branchName && (
                        <span className="font-sans text-emerald-300 font-bold">
                          • الفرع: {u.branchName}
                        </span>
                      )}
                      {u.companyName && (
                        <span className="font-sans text-amber-300 font-bold">
                          • الشركة: {u.companyName}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleQuickLogin(u)}
                      className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-orange-600 to-amber-600 hover:from-orange-500 hover:to-amber-500 text-white font-extrabold text-xs flex items-center gap-1.5 shadow-sm cursor-pointer"
                    >
                      <UserCheck className="w-3.5 h-3.5" />
                      <span>دخول بهذا الحساب</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* ملخص دورة العمل والاعتماد */}
          <div className="mt-5 pt-4 border-t border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-[11px]">
            <div className="bg-slate-800/70 rounded-xl p-2.5 border border-slate-700/70">
              <div className="font-extrabold text-amber-300 mb-0.5">1. إدخال ومتابعة الطلبات</div>
              <div className="text-slate-300">موظفو الإدارة يدخلون العقود والطلبات والإيفينتات ويتابعون التنفيذ</div>
            </div>
            <div className="bg-slate-800/70 rounded-xl p-2.5 border border-slate-700/70">
              <div className="font-extrabold text-purple-300 mb-0.5">2. الموافقة المبدئية</div>
              <div className="text-slate-300">مدير إدارة التسويق يراجع الاتفاقيات ويصدر الموافقة المبدئية</div>
            </div>
            <div className="bg-slate-800/70 rounded-xl p-2.5 border border-slate-700/70">
              <div className="font-extrabold text-emerald-300 mb-0.5">3. الاعتماد النهائي</div>
              <div className="text-slate-300">الإدارة العليا تطلع على كافة الخطط وتصدر الاعتماد النهائي للتنفيذ</div>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
};
