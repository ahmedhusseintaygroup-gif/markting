import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import {
  ShieldCheck,
  Lock,
  Phone,
  KeyRound,
  AlertCircle,
  LogIn,
  Eye,
  EyeOff,
  UserPlus,
  CheckCircle2,
  RefreshCw
} from 'lucide-react';

export const LoginView: React.FC = () => {
  const {
    login,
    bootstrapStatus,
    bootstrapError,
    refreshBootstrapStatus,
    bootstrapFirstAdmin
  } = useApp();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // يُفتح إعداد مدير النظام الأول حصرياً إذا أكدت قاعدة البيانات السحابية خلو جدول المستخدمين من أي مدير
  const needsInitialSetup = bootstrapStatus === 'needs_initial_admin';
  const [setupName, setSetupName] = useState('');
  const [setupCode, setSetupCode] = useState('ADM-001');
  const [setupPhone, setSetupPhone] = useState('');
  const [setupPassword, setSetupPassword] = useState('');
  const [setupConfirmPassword, setSetupConfirmPassword] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setErrorMsg(null);
    setIsSubmitting(true);
    try {
      const res = await login(identifier, password);
      if (!res.success) {
        setErrorMsg(res.error || 'تعذر تسجيل الدخول');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleInitialAdminSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || !needsInitialSetup) return;
    setErrorMsg(null);

    const cleanName = setupName.trim();
    const cleanCode = setupCode.trim();
    const cleanPhone = setupPhone.trim();
    const cleanPass = setupPassword.trim();

    if (!cleanName || !cleanCode || !cleanPhone) {
      setErrorMsg('يرجى استكمال اسم المدير والكود الوظيفي ورقم الموبايل.');
      return;
    }
    if (cleanPass.length < 8) {
      setErrorMsg('يجب ألا تقل كلمة مرور مدير النظام عن 8 أحرف أو أرقام.');
      return;
    }
    if (cleanPass !== setupConfirmPassword.trim()) {
      setErrorMsg('كلمتا المرور غير متطابقتين.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await bootstrapFirstAdmin({
        name: cleanName,
        employeeCode: cleanCode,
        phone: cleanPhone,
        password: cleanPass
      });
      if (!res.success) {
        setErrorMsg(res.error || 'تعذر إنشاء حساب مدير النظام الأول.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div dir="rtl" className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-orange-950 flex flex-col justify-center p-4 sm:p-6 lg:p-10 text-slate-900">
      <div className="max-w-5xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* بطاقة تسجيل الدخول الرئيسية */}
        <div className="lg:col-span-6 bg-white rounded-3xl shadow-2xl border border-orange-200/60 p-6 sm:p-8 flex flex-col justify-between">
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

            {bootstrapStatus === 'checking' ? (
              <div className="mt-8 py-8 flex flex-col items-center justify-center text-center space-y-3">
                <RefreshCw className="w-6 h-6 text-orange-600 animate-spin" />
                <p className="text-xs font-bold text-slate-600">
                  جاري التحقق من حالة المنظومة وحسابات الإدارة على الخادم...
                </p>
              </div>
            ) : needsInitialSetup ? (
              <>
                <div className="mt-6">
                  <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                    <UserPlus className="w-4 h-4 text-orange-600" />
                    <span>إعداد حساب مدير النظام الأول</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    لا توجد حسابات إدارة مسجلة في قاعدة البيانات بعد. أنشئ حساب مدير النظام بكلمة مرور قوية للبدء.
                  </p>
                </div>

                {errorMsg && (
                  <div className="mt-4 bg-rose-50 border border-rose-200 text-rose-900 rounded-2xl p-3.5 flex items-start gap-2.5 text-xs font-bold">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                <form onSubmit={handleInitialAdminSetup} className="mt-5 space-y-3.5">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">اسم مدير النظام *</label>
                    <input
                      type="text"
                      value={setupName}
                      onChange={(e) => setSetupName(e.target.value)}
                      placeholder="أدخل الاسم الكامل"
                      className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
                      required
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">الكود الوظيفي *</label>
                      <input
                        type="text"
                        value={setupCode}
                        onChange={(e) => setSetupCode(e.target.value)}
                        placeholder="أدخل الكود الوظيفي"
                        className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500 font-mono"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">رقم الموبايل *</label>
                      <input
                        type="tel"
                        value={setupPhone}
                        onChange={(e) => setSetupPhone(e.target.value)}
                        placeholder="أدخل رقم الموبايل"
                        className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500 font-mono"
                        required
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">كلمة المرور (8 أحرف على الأقل) *</label>
                    <input
                      type="password"
                      value={setupPassword}
                      onChange={(e) => setSetupPassword(e.target.value)}
                      placeholder="أدخل كلمة مرور قوية"
                      className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500 font-mono"
                      required
                      minLength={8}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">تأكيد كلمة المرور *</label>
                    <input
                      type="password"
                      value={setupConfirmPassword}
                      onChange={(e) => setSetupConfirmPassword(e.target.value)}
                      placeholder="أعد إدخال كلمة المرور"
                      className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500 font-mono"
                      required
                      minLength={8}
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full py-3 px-4 bg-gradient-to-r from-orange-600 via-orange-500 to-amber-500 hover:from-orange-700 hover:to-amber-600 text-white font-extrabold text-sm rounded-xl shadow-lg shadow-orange-600/25 flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>إنشاء الحساب والدخول للمنظومة</span>
                  </button>
                </form>
              </>
            ) : (
              <>
                <div className="mt-6">
                  <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                    <Lock className="w-4 h-4 text-orange-600" />
                    <span>تسجيل الدخول للنظام</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    أدخل الكود الوظيفي أو رقم الموبايل وكلمة المرور المعتمدة من الإدارة
                  </p>
                </div>

                {bootstrapStatus === 'error' && (
                  <div className="mt-4 bg-amber-50 border border-amber-200 text-amber-950 rounded-2xl p-3.5 flex items-start justify-between gap-2.5 text-xs font-bold">
                    <div className="flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <span>
                        {bootstrapError || 'تعذر التحقق من الخادم السحابي حالياً، تأكد من الاتصال بالإنترنت وتنفيذ ملف schema_rls_and_rpcs.sql.'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        void refreshBootstrapStatus();
                      }}
                      className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 transition-colors cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>إعادة الفحص</span>
                    </button>
                  </div>
                )}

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
                        autoComplete="username"
                        value={identifier}
                        onChange={(e) => setIdentifier(e.target.value)}
                        placeholder="أدخل الكود الوظيفي أو رقم الموبايل"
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
                        autoComplete="current-password"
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
                    disabled={isSubmitting}
                    className="w-full py-3 px-4 bg-gradient-to-r from-orange-600 via-orange-500 to-amber-500 hover:from-orange-700 hover:to-amber-600 text-white font-extrabold text-sm rounded-xl shadow-lg shadow-orange-600/25 flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60"
                  >
                    <LogIn className="w-4 h-4" />
                    <span>دخول إلى المنظومة</span>
                  </button>
                </form>
              </>
            )}
          </div>

          <div className="mt-6 pt-4 border-t border-slate-100 text-[11px] text-slate-500 space-y-1.5">
            <div className="flex items-center gap-1.5 font-bold text-slate-700">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>دخول محمي بنظام صلاحيات متعدد المستويات (RBAC)</span>
            </div>
            <p className="leading-relaxed">
              تُدار الحسابات والصلاحيات حصرياً من خلال مدير النظام، ولا يتم عرض أي بيانات دخول على الشاشة العامة.
            </p>
          </div>
        </div>

        {/* لوحة تعريفية بدورة العمل والاعتماد بدون كشف أي حسابات */}
        <div className="lg:col-span-6 bg-slate-900/90 backdrop-blur-md text-white rounded-3xl border border-slate-800 p-6 sm:p-8 flex flex-col justify-between shadow-2xl">
          <div className="space-y-5">
            <div className="pb-4 border-b border-slate-800">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-orange-500/20 text-orange-300 border border-orange-500/30 mb-2">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>منظومة الإدارة المركزية والفروع</span>
              </span>
              <h2 className="text-base sm:text-lg font-extrabold text-white">
                بيئة تشغيل موحدة وآمنة لـ 75 فرعاً
              </h2>
              <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                للحصول على بيانات الدخول الخاصة بك أو إعادة تعيين كلمة المرور، يرجى التواصل مباشرة مع إدارة تقنية المعلومات أو مدير النظام.
              </p>
            </div>

            <div className="space-y-3 text-xs">
              <div className="bg-slate-800/70 rounded-2xl p-4 border border-slate-700/70">
                <div className="font-extrabold text-amber-300 mb-1">1. إدخال ومتابعة الطلبات</div>
                <div className="text-slate-300 leading-relaxed">
                  إدارة العقود والمساحات الإعلانية والإيفينتات الداخلية والخارجية وتقارير التوثيق الميداني.
                </div>
              </div>
              <div className="bg-slate-800/70 rounded-2xl p-4 border border-slate-700/70">
                <div className="font-extrabold text-purple-300 mb-1">2. المراجعة والموافقة المبدئية</div>
                <div className="text-slate-300 leading-relaxed">
                  مراجعة إدارة التسويق للتواريخ والاشتراطات والتكاليف وإصدار التوصية والموافقة المبدئية.
                </div>
              </div>
              <div className="bg-slate-800/70 rounded-2xl p-4 border border-slate-700/70">
                <div className="font-extrabold text-emerald-300 mb-1">3. الاعتماد النهائي والمتابعة</div>
                <div className="text-slate-300 leading-relaxed">
                  اعتماد الإدارة العليا ومتابعة تنفيذ الحملات والتفتيش الصيدلي وحضور البروموترز.
                </div>
              </div>
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-slate-800 text-[11px] text-slate-400 flex items-center justify-between gap-2">
            <span>مجموعة صيدليات طاي جروب</span>
            <span className="text-emerald-400 font-bold">دخول مشفر ومحمي بالصلاحيات</span>
          </div>
        </div>
      </div>
    </div>
  );
};
