import React, { useState } from 'react';
import {
  useApp,
  ROLE_LABELS_AR,
  getDefaultPermissionsForRole
} from '../context/AppContext';
import { SystemUser, UserRole, UserPermissions } from '../types';
import {
  Users,
  UserPlus,
  ShieldCheck,
  Search,
  Edit3,
  Trash2,
  Power,
  CheckCircle2,
  XCircle,
  Store,
  Briefcase,
  Lock,
  Phone,
  KeyRound,
  X,
  Check,
  Sparkles,
  Building2,
  SlidersHorizontal,
  Eye,
  EyeOff
} from 'lucide-react';

const PERMISSION_LABELS: { key: keyof UserPermissions; label: string; desc: string }[] = [
  {
    key: 'canManageUsers',
    label: 'إدارة المستخدمين والصلاحيات',
    desc: 'إضافة مستخدمين جدد وتحديد الصلاحيات وإيقاف وتشغيل الحسابات'
  },
  {
    key: 'canViewOverview',
    label: 'الاطلاع على لوحة القيادة والخطط العامة',
    desc: 'مشاهدة مؤشرات الأداء والملخص التنفيذي العام'
  },
  {
    key: 'canViewAllBranches',
    label: 'الاطلاع على كافة الفروع (75 فرعاً)',
    desc: 'في حال إيقافها يقتصر الحساب على رؤية الفرع المربوط به فقط'
  },
  {
    key: 'canManageBranches',
    label: 'إضافة وتعديل بيانات الفروع والكلاسات',
    desc: 'تحديث بيانات التراخيص والكلاسات وإضافة فروع جديدة'
  },
  {
    key: 'canViewRentals',
    label: 'الاطلاع على صور وأماكن وخطط الإيجارات',
    desc: 'مشاهدة المساحات الإعلانية المصورة والواجهات والأرفف'
  },
  {
    key: 'canCreateEditBookings',
    label: 'إدخال ومتابعة طلبات وعقود الإيجارات',
    desc: 'إضافة عقود جديدة وتسكين المساحات ومتابعة الطلبات'
  },
  {
    key: 'canPreliminaryApprove',
    label: 'الموافقة المبدئية على الاتفاقيات (مدير التسويق)',
    desc: 'مراجعة الاتفاقيات وإصدار الموافقة المبدئية لرفعها للإدارة العليا'
  },
  {
    key: 'canFinalApprove',
    label: 'الاعتماد النهائي للاتفاقيات والخطط (الإدارة العليا)',
    desc: 'اعتماد العقود والإيفينتات نهائياً وتفعيلها رسمياً'
  },
  {
    key: 'canViewEvents',
    label: 'الاطلاع على الإيفينتات والخطط السنوية',
    desc: 'مشاهدة تقويم الإيفينتات الداخلية والخارجية'
  },
  {
    key: 'canManageEvents',
    label: 'إدخال وتعديل الإيفينتات وجداول البروموترز',
    desc: 'إضافة وتحديث فعاليات Indoor وOutdoor وجداول البروموتر الدائم'
  },
  {
    key: 'canViewInspections',
    label: 'مراجعة أدوات التفتيش الصيدلي وقراراته',
    desc: 'الاطلاع على بنود التفتيش الصيدلي وتقارير وقرارات اللجان'
  },
  {
    key: 'canManageInspections',
    label: 'إجراء وتعديل التفتيش الصيدلي وبنوده',
    desc: 'إدخال زيارات تفتيش جديدة وتعديل بنود الفحص المعيارية'
  },
  {
    key: 'canCheckInPromoter',
    label: 'إثبات حضور البروموتر وتسجيل الملاحظات',
    desc: 'تسجيل الدخول والحضور الفعلي بالفرع وإدخال الملاحظات والمبيعات'
  }
];

export const UsersManagementView: React.FC = () => {
  const {
    users,
    currentUser,
    branches,
    companies,
    addUser,
    updateUser,
    toggleUserActive,
    deleteUser,
    generateAllBranchAccounts
  } = useApp();

  const [roleFilter, setRoleFilter] = useState<UserRole | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [confirmDeleteUserId, setConfirmDeleteUserId] = useState<string | null>(null);

  // حالة نافذة إضافة / تعديل مستخدم
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<SystemUser | null>(null);

  const [isGenerateBranchesModalOpen, setIsGenerateBranchesModalOpen] = useState(false);
  const [branchInitialPassword, setBranchInitialPassword] = useState('');
  const [showBranchPassword, setShowBranchPassword] = useState(false);

  const [formName, setFormName] = useState('');
  const [formEmployeeCode, setFormEmployeeCode] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formPassword, setFormPassword] = useState('');
  const [showFormPassword, setShowFormPassword] = useState(false);
  const [formRole, setFormRole] = useState<UserRole>('admin_staff');
  const [formJobTitle, setFormJobTitle] = useState('');
  const [formIsActive, setFormIsActive] = useState(true);
  const [formBranchId, setFormBranchId] = useState('');
  const [formCompanyName, setFormCompanyName] = useState('');
  const [formPromoterName, setFormPromoterName] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [formPermissions, setFormPermissions] = useState<UserPermissions>(() =>
    getDefaultPermissionsForRole('admin_staff')
  );

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg(prev => (prev === msg ? null : prev));
    }, 3500);
  };

  const handleOpenAddModal = (presetRole: UserRole = 'admin_staff') => {
    setEditingUser(null);
    setFormRole(presetRole);
    setFormPermissions(getDefaultPermissionsForRole(presetRole));
    setFormIsActive(true);
    setFormPassword('');
    setShowFormPassword(false);
    setFormName('');
    setFormPhone('');
    setFormNotes('');

    const firstBranch = branches[0];
    setFormBranchId(firstBranch?.id || '');
    setFormCompanyName(companies[0]?.name || '');
    setFormPromoterName('');

    const prefixMap: Record<UserRole, string> = {
      system_admin: 'ADM',
      senior_management: 'EXEC',
      marketing_manager: 'MKT',
      admin_staff: 'EMP',
      branch_user: 'TAY',
      company_promoter: 'PRM'
    };
    const prefix = prefixMap[presetRole];
    const nextIdx = users.filter(u => u.role === presetRole).length + 1;
    setFormEmployeeCode(`${prefix}-${String(nextIdx).padStart(3, '0')}`);
    setFormJobTitle(ROLE_LABELS_AR[presetRole]);
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (user: SystemUser) => {
    setEditingUser(user);
    setFormName(user.name);
    setFormEmployeeCode(user.employeeCode);
    setFormPhone(user.phone);
    setFormPassword('');
    setShowFormPassword(false);
    setFormRole(user.role);
    setFormJobTitle(user.jobTitle);
    setFormIsActive(user.isActive);
    setFormBranchId(user.branchId || branches[0]?.id || '');
    setFormCompanyName(user.companyName || '');
    setFormPromoterName(user.promoterName || user.name);
    setFormNotes(user.notes || '');
    setFormPermissions({ ...user.permissions });
    setIsModalOpen(true);
  };

  const handleRoleChangeInForm = (newRole: UserRole) => {
    setFormRole(newRole);
    setFormPermissions(getDefaultPermissionsForRole(newRole));
    setFormJobTitle(ROLE_LABELS_AR[newRole]);
    if (!editingUser) {
      if (newRole === 'branch_user' && formBranchId) {
        const b = branches.find(br => br.id === formBranchId);
        if (b) {
          setFormEmployeeCode(b.code);
          setFormName(`مدير ${b.name}`);
          setFormJobTitle(`مدير فرع (${b.code})`);
        }
      } else {
        const prefixMap: Record<UserRole, string> = {
          system_admin: 'ADM',
          senior_management: 'EXEC',
          marketing_manager: 'MKT',
          admin_staff: 'EMP',
          branch_user: 'TAY',
          company_promoter: 'PRM'
        };
        const nextIdx = users.filter(u => u.role === newRole).length + 1;
        setFormEmployeeCode(`${prefixMap[newRole]}-${String(nextIdx).padStart(3, '0')}`);
      }
    }
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPass = formPassword.trim();
    if (!formName.trim() || !formEmployeeCode.trim() || (!editingUser && !cleanPass)) {
      showToast('يرجى إدخال اسم المستخدم والكود الوظيفي وكلمة المرور');
      return;
    }
    if (!editingUser && cleanPass.length < 6) {
      showToast('يجب ألا تقل كلمة المرور عن 6 أحرف أو أرقام');
      return;
    }
    if (editingUser && cleanPass && cleanPass.length < 6) {
      showToast('يجب ألا تقل كلمة المرور الجديدة عن 6 أحرف أو أرقام');
      return;
    }

    const selectedBranch = branches.find(b => b.id === formBranchId);

    const basePayload = {
      name: formName.trim(),
      employeeCode: formEmployeeCode.trim(),
      phone: formPhone.trim() || '01000000000',
      role: formRole,
      jobTitle: formJobTitle.trim() || ROLE_LABELS_AR[formRole],
      isActive: formIsActive,
      branchId: (formRole === 'branch_user' || formRole === 'company_promoter') ? selectedBranch?.id : undefined,
      branchName: (formRole === 'branch_user' || formRole === 'company_promoter') ? selectedBranch?.name : undefined,
      branchCode: formRole === 'branch_user' ? selectedBranch?.code : undefined,
      companyName: formRole === 'company_promoter' ? formCompanyName.trim() : undefined,
      promoterName: formRole === 'company_promoter' ? (formPromoterName.trim() || formName.trim()) : undefined,
      permissions: formPermissions,
      notes: formNotes.trim() || undefined
    };

    if (editingUser) {
      const updatePayload: Partial<SystemUser> = cleanPass
        ? { ...basePayload, password: cleanPass }
        : basePayload;
      const res = await updateUser(editingUser.id, updatePayload);
      if (!res.success) {
        showToast(res.error || 'تعذر تحديث بيانات المستخدم في السحابة.');
        return;
      }
      showToast(`تم تحديث بيانات وصلاحيات "${basePayload.name}" ومزامنتها سحابياً ✓`);
    } else {
      const res = await addUser({
        ...basePayload,
        password: cleanPass
      });
      if (!res.success) {
        showToast(res.error || 'تعذر إنشاء الحساب في قاعدة البيانات.');
        return;
      }
      showToast(`تم إضافة المستخدم الجديد "${basePayload.name}" (${basePayload.employeeCode}) ومزامنته سحابياً ✓`);
    }

    setFormPassword('');
    setIsModalOpen(false);
  };

  const handleOpenGenerateBranches = () => {
    setBranchInitialPassword('');
    setShowBranchPassword(false);
    setIsGenerateBranchesModalOpen(true);
  };

  const handleConfirmGenerateBranches = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPass = branchInitialPassword.trim();
    if (cleanPass.length < 8) {
      showToast('يجب أن تكون كلمة المرور الأولية للفروع 8 أحرف على الأقل');
      return;
    }
    const res = await generateAllBranchAccounts(cleanPass);
    setBranchInitialPassword('');
    setIsGenerateBranchesModalOpen(false);
    if (!res.success) {
      showToast(res.error || 'تعذر توليد حسابات الفروع حالياً.');
    } else if (res.count > 0) {
      showToast(`تم توليد ومزامنة ${res.count} حساب فرع جديد على السحابة بنجاح ✓`);
    } else {
      showToast('جميع الفروع المسجلة لديها حسابات فعالة بالفعل ✓');
    }
  };

  const filteredUsers = users.filter(u => {
    const matchRole = roleFilter === 'all' || u.role === roleFilter;
    const matchStatus =
      statusFilter === 'all' ||
      (statusFilter === 'active' && u.isActive) ||
      (statusFilter === 'inactive' && !u.isActive);
    const q = searchQuery.trim().toLowerCase();
    const matchSearch =
      !q ||
      u.name.toLowerCase().includes(q) ||
      u.employeeCode.toLowerCase().includes(q) ||
      u.phone.toLowerCase().includes(q) ||
      (u.branchName && u.branchName.toLowerCase().includes(q)) ||
      (u.companyName && u.companyName.toLowerCase().includes(q));
    return matchRole && matchStatus && matchSearch;
  });

  const roleBadgeClass = (role: UserRole) => {
    switch (role) {
      case 'system_admin':
        return 'bg-rose-100 text-rose-900 border-rose-200';
      case 'senior_management':
        return 'bg-amber-100 text-amber-900 border-amber-200';
      case 'marketing_manager':
        return 'bg-purple-100 text-purple-900 border-purple-200';
      case 'admin_staff':
        return 'bg-sky-100 text-sky-900 border-sky-200';
      case 'branch_user':
        return 'bg-emerald-100 text-emerald-900 border-emerald-200';
      case 'company_promoter':
        return 'bg-orange-100 text-orange-900 border-orange-200';
    }
  };

  return (
    <div className="space-y-6">
      {toastMsg && (
        <div className="fixed bottom-5 left-5 z-50 bg-slate-900 text-white px-4 py-2.5 rounded-xl shadow-lg border border-orange-500/40 flex items-center gap-2 text-xs font-bold">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* رأس الصفحة وأزرار الإضافة */}
      <div className="bg-white rounded-2xl border border-orange-100 p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-orange-600 to-amber-600 text-white flex items-center justify-center shadow-sm">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-black text-slate-900">
                إدارة المستخدمين والصلاحيات وتشغيل الحسابات
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                إضافة مستخدمين جدد وتحديد الصلاحيات التفصيلية وإيقاف أو تشغيل الحسابات للأدوار الـ 6 في المنظومة
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleOpenGenerateBranches}
            className="px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 text-xs font-extrabold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Store className="w-4 h-4 text-emerald-600" />
            <span>توليد حسابات لكافة الفروع ({branches.length} فرع)</span>
          </button>

          <button
            type="button"
            onClick={() => handleOpenAddModal('admin_staff')}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-orange-600 to-amber-600 hover:from-orange-700 hover:to-amber-700 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-sm cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            <span>إضافة مستخدم جديد</span>
          </button>
        </div>
      </div>

      {/* بطاقات ملخص الأدوار الـ 6 */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        {(['system_admin', 'senior_management', 'marketing_manager', 'admin_staff', 'branch_user', 'company_promoter'] as UserRole[]).map(role => {
          const roleUsers = users.filter(u => u.role === role);
          const activeCount = roleUsers.filter(u => u.isActive).length;
          const isSelected = roleFilter === role;

          return (
            <div
              key={role}
              onClick={() => setRoleFilter(prev => (prev === role ? 'all' : role))}
              className={`bg-white rounded-2xl p-3.5 border transition-all cursor-pointer flex flex-col justify-between ${
                isSelected
                  ? 'border-orange-600 ring-2 ring-orange-500/20 shadow-sm'
                  : 'border-slate-200 hover:border-orange-300'
              }`}
            >
              <div>
                <span className={`inline-block text-[10px] font-extrabold px-2 py-0.5 rounded border ${roleBadgeClass(role)}`}>
                  {ROLE_LABELS_AR[role]}
                </span>
                <div className="mt-2 flex items-baseline justify-between">
                  <span className="text-2xl font-black text-slate-900 font-mono tabular-nums">
                    {roleUsers.length}
                  </span>
                  <span className="text-[11px] font-bold text-emerald-700">
                    {activeCount} نشط
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleOpenAddModal(role);
                }}
                className="mt-2.5 pt-2 border-t border-slate-100 text-[11px] font-bold text-orange-700 hover:text-orange-900 flex items-center justify-between"
              >
                <span>+ إضافة في هذا الدور</span>
              </button>
            </div>
          );
        })}
      </div>

      {/* شريط الفلترة والبحث */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => setRoleFilter('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
              roleFilter === 'all'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            جميع الأدوار ({users.length})
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
              statusFilter === 'all'
                ? 'bg-orange-600 text-white'
                : 'bg-orange-50 text-orange-900 hover:bg-orange-100'
            }`}
          >
            الكل
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('active')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
              statusFilter === 'active'
                ? 'bg-emerald-600 text-white'
                : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
            }`}
          >
            المفعّلين ({users.filter(u => u.isActive).length})
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('inactive')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
              statusFilter === 'inactive'
                ? 'bg-rose-600 text-white'
                : 'bg-rose-50 text-rose-800 hover:bg-rose-100'
            }`}
          >
            الموقوفين ({users.filter(u => !u.isActive).length})
          </button>
        </div>

        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-2.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="بحث بالاسم، الكود الوظيفي، الموبايل، الفرع..."
            className="w-full pr-9 pl-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-orange-500"
          />
        </div>
      </div>

      {/* جدول المستخدمين والصلاحيات */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="bg-slate-900 text-white font-bold">
              <tr>
                <th className="py-3.5 px-4">المستخدم والمسمى</th>
                <th className="py-3.5 px-4">الدور الوظيفي</th>
                <th className="py-3.5 px-4">بيانات الدخول (الكود / الموبايل)</th>
                <th className="py-3.5 px-4">الارتباط (الفرع / الشركة)</th>
                <th className="py-3.5 px-4">ملخص الصلاحيات النشطة</th>
                <th className="py-3.5 px-4">حالة الحساب</th>
                <th className="py-3.5 px-4 text-center">إجراءات التحكم</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredUsers.map((user) => {
                const activePermsCount = Object.values(user.permissions).filter(Boolean).length;
                const isSelf = currentUser?.id === user.id;

                return (
                  <tr
                    key={user.id}
                    className={`hover:bg-orange-50/40 transition-colors ${
                      !user.isActive ? 'bg-rose-50/30 opacity-75' : ''
                    }`}
                  >
                    <td className="py-3.5 px-4">
                      <div className="font-extrabold text-slate-900 text-sm flex items-center gap-1.5">
                        <span>{user.name}</span>
                        {isSelf && (
                          <span className="text-[10px] bg-orange-100 text-orange-800 px-1.5 py-0.5 rounded font-bold">
                            حسابك الحالي
                          </span>
                        )}
                      </div>
                      <div className="text-slate-500 text-[11px] mt-0.5">{user.jobTitle}</div>
                      {user.notes && (
                        <div className="text-[10px] text-slate-400 mt-0.5 line-clamp-1">{user.notes}</div>
                      )}
                    </td>

                    <td className="py-3.5 px-4">
                      <span className={`inline-block text-[11px] font-extrabold px-2.5 py-1 rounded-lg border ${roleBadgeClass(user.role)}`}>
                        {ROLE_LABELS_AR[user.role]}
                      </span>
                    </td>

                    <td className="py-3.5 px-4 font-mono">
                      <div className="flex flex-col gap-0.5">
                        <span>
                          الكود: <strong className="text-orange-700">{user.employeeCode}</strong>
                        </span>
                        <span>
                          الموبايل: <strong className="text-slate-800">{user.phone}</strong>
                        </span>
                        <span className="font-sans text-[11px] text-emerald-700 font-bold">
                          كلمة المرور: محمية ومشفرة
                        </span>
                      </div>
                    </td>

                    <td className="py-3.5 px-4">
                      {user.branchName && (
                        <div className="inline-flex items-center gap-1 text-emerald-900 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md font-bold text-[11px] mb-1">
                          <Store className="w-3 h-3 text-emerald-600" />
                          <span>{user.branchName}</span>
                        </div>
                      )}
                      {user.companyName && (
                        <div className="inline-flex items-center gap-1 text-amber-900 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-md font-bold text-[11px]">
                          <Briefcase className="w-3 h-3 text-amber-600" />
                          <span>{user.companyName}</span>
                        </div>
                      )}
                      {!user.branchName && !user.companyName && (
                        <span className="text-slate-400 text-[11px]">الإدارة المركزية (كافة الفروع)</span>
                      )}
                    </td>

                    <td className="py-3.5 px-4">
                      <div className="flex flex-wrap gap-1 max-w-xs">
                        {user.permissions.canManageUsers && (
                          <span className="text-[10px] bg-rose-50 text-rose-800 border border-rose-200 px-1.5 py-0.5 rounded font-bold">
                            إدارة المستخدمين
                          </span>
                        )}
                        {user.permissions.canFinalApprove && (
                          <span className="text-[10px] bg-amber-50 text-amber-900 border border-amber-200 px-1.5 py-0.5 rounded font-bold">
                            اعتماد نهائي
                          </span>
                        )}
                        {user.permissions.canPreliminaryApprove && (
                          <span className="text-[10px] bg-purple-50 text-purple-900 border border-purple-200 px-1.5 py-0.5 rounded font-bold">
                            موافقة مبدئية
                          </span>
                        )}
                        {user.permissions.canCreateEditBookings && (
                          <span className="text-[10px] bg-sky-50 text-sky-900 border border-sky-200 px-1.5 py-0.5 rounded font-bold">
                            إدخال الطلبات
                          </span>
                        )}
                        {user.permissions.canCheckInPromoter && (
                          <span className="text-[10px] bg-orange-50 text-orange-900 border border-orange-200 px-1.5 py-0.5 rounded font-bold">
                            إثبات حضور بروموتر
                          </span>
                        )}
                        <span className="text-[10px] bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded font-mono font-bold">
                          {activePermsCount} صلاحية
                        </span>
                      </div>
                    </td>

                    <td className="py-3.5 px-4">
                      <button
                        type="button"
                        onClick={async () => {
                          if (isSelf) {
                            showToast('لا يمكن إيقاف حساب مدير النظام الحالي أثناء جلسته');
                            return;
                          }
                          const res = await toggleUserActive(user.id);
                          if (!res.success) {
                            showToast(res.error || 'تعذر تغيير حالة الحساب.');
                            return;
                          }
                          showToast(
                            user.isActive
                              ? `تم إيقاف حساب "${user.name}" ومنعه من الدخول`
                              : `تم إعادة تشغيل وتفعيل حساب "${user.name}" بنجاح`
                          );
                        }}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-extrabold border transition-all cursor-pointer ${
                          user.isActive
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100'
                            : 'bg-rose-100 text-rose-900 border-rose-300 hover:bg-rose-200'
                        }`}
                      >
                        <Power className="w-3 h-3" />
                        <span>{user.isActive ? 'نشط (اضغط للإيقاف)' : 'موقوف (اضغط للتشغيل)'}</span>
                      </button>
                    </td>

                    <td className="py-3.5 px-4">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleOpenEditModal(user)}
                          className="px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-800 font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>الصلاحيات والتعديل</span>
                        </button>

                        {!isSelf && (
                          <>
                            {confirmDeleteUserId === user.id ? (
                              <div className="flex items-center gap-1 bg-rose-50 border border-rose-200 px-2 py-1 rounded-lg">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const res = await deleteUser(user.id);
                                    setConfirmDeleteUserId(null);
                                    showToast(
                                      res.success
                                        ? `تم حذف حساب "${user.name}" نهائياً`
                                        : (res.error || 'تعذر حذف الحساب.')
                                    );
                                  }}
                                  className="text-[10px] font-bold bg-rose-600 text-white px-2 py-0.5 rounded"
                                >
                                  تأكيد
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteUserId(null)}
                                  className="text-[10px] font-bold text-slate-600 px-1"
                                >
                                  إلغاء
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteUserId(user.id)}
                                className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                                title="حذف المستخدم"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* نافذة إضافة / تعديل مستخدم وتخصيص الصلاحيات */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-3xl w-full max-h-[90vh] overflow-y-auto p-6">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-orange-100 text-orange-700 flex items-center justify-center">
                  <SlidersHorizontal className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900">
                    {editingUser ? `تعديل حساب وصلاحيات: ${editingUser.name}` : 'إضافة مستخدم جديد وتحديد الصلاحيات'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    حدد الدور الوظيفي وبيانات الدخول والصلاحيات التفصيلية الممنوحة للحساب
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveUser} className="mt-5 space-y-5 text-xs">
              {/* اختيار الدور الوظيفي */}
              <div>
                <label className="block font-extrabold text-slate-800 mb-2">
                  1. اختر الدور الوظيفي الرئيسي (يضبط الصلاحيات القياسية تلقائياً):
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {(['system_admin', 'senior_management', 'marketing_manager', 'admin_staff', 'branch_user', 'company_promoter'] as UserRole[]).map(r => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => handleRoleChangeInForm(r)}
                      className={`p-2.5 rounded-xl border text-right font-bold transition-all cursor-pointer ${
                        formRole === r
                          ? 'bg-orange-600 text-white border-orange-600 shadow-xs'
                          : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-orange-50'
                      }`}
                    >
                      <div className="text-xs font-extrabold">{ROLE_LABELS_AR[r]}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* البيانات الأساسية والدخول */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50 p-4 rounded-2xl border border-slate-200">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">اسم المستخدم بالكامل *</label>
                  <input
                    type="text"
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="مثال: أ. كريم الشاذلي"
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl"
                    required
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">المسمى الوظيفي</label>
                  <input
                    type="text"
                    value={formJobTitle}
                    onChange={(e) => setFormJobTitle(e.target.value)}
                    placeholder="مثال: مدير إدارة التسويق"
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">الكود الوظيفي لتسجيل الدخول *</label>
                  <input
                    type="text"
                    value={formEmployeeCode}
                    onChange={(e) => setFormEmployeeCode(e.target.value)}
                    placeholder="مثال: ADM-001 أو TAY-001"
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-mono"
                    required
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">رقم الموبايل لتسجيل الدخول *</label>
                  <input
                    type="text"
                    value={formPhone}
                    onChange={(e) => setFormPhone(e.target.value)}
                    placeholder="01000000000"
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-mono"
                    required
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    {editingUser ? 'كلمة مرور جديدة (اتركه فارغاً للإبقاء على الحالية)' : 'كلمة المرور *'}
                  </label>
                  <div className="relative">
                    <input
                      type={showFormPassword ? 'text' : 'password'}
                      value={formPassword}
                      onChange={(e) => setFormPassword(e.target.value)}
                      placeholder={editingUser ? 'أدخل كلمة مرور جديدة فقط عند التغيير' : '6 أحرف أو أرقام على الأقل'}
                      className="w-full px-3 pl-9 py-2 bg-white border border-slate-300 rounded-xl font-mono"
                      required={!editingUser}
                      autoComplete="new-password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowFormPassword(prev => !prev)}
                      className="absolute left-2.5 top-2 text-slate-400 hover:text-slate-600 p-0.5"
                      title={showFormPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                    >
                      {showFormPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="flex items-center pt-5">
                  <label className="inline-flex items-center gap-2 cursor-pointer font-extrabold text-slate-800">
                    <input
                      type="checkbox"
                      checked={formIsActive}
                      onChange={(e) => setFormIsActive(e.target.checked)}
                      className="w-4 h-4 accent-emerald-600 rounded"
                    />
                    <span>الحساب نشط ومسموح له بتسجيل الدخول</span>
                  </label>
                </div>
              </div>

              {/* ربط الفرع أو الشركة في حال اختيار حساب فرع أو بروموتر */}
              {(formRole === 'branch_user' || formRole === 'company_promoter') && (
                <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-extrabold text-emerald-950 mb-1">
                      الفرع المربوط بهذا الحساب *
                    </label>
                    <select
                      value={formBranchId}
                      onChange={(e) => {
                        const bId = e.target.value;
                        setFormBranchId(bId);
                        const b = branches.find(br => br.id === bId);
                        if (b && formRole === 'branch_user' && !editingUser) {
                          setFormEmployeeCode(b.code);
                          setFormName(`مدير ${b.name}`);
                          setFormJobTitle(`مدير فرع (${b.code})`);
                        }
                      }}
                      className="w-full px-3 py-2 bg-white border border-emerald-300 rounded-xl font-bold"
                    >
                      {branches.map(b => (
                        <option key={b.id} value={b.id}>
                          {b.code} - {b.name} ({b.governorate})
                        </option>
                      ))}
                    </select>
                  </div>

                  {formRole === 'company_promoter' && (
                    <>
                      <div>
                        <label className="block font-extrabold text-emerald-950 mb-1">
                          اسم الشركة التابع لها البروموتر *
                        </label>
                        <input
                          type="text"
                          value={formCompanyName}
                          onChange={(e) => setFormCompanyName(e.target.value)}
                          placeholder="مثال: لوريال مصر / بايرسدورف"
                          className="w-full px-3 py-2 bg-white border border-emerald-300 rounded-xl"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block font-extrabold text-emerald-950 mb-1">
                          اسم البروموتر المسجل في الإيفينتات (لمطابقة إيفينتاته تلقائياً)
                        </label>
                        <input
                          type="text"
                          value={formPromoterName}
                          onChange={(e) => setFormPromoterName(e.target.value)}
                          placeholder="مثال: ندى طارق"
                          className="w-full px-3 py-2 bg-white border border-emerald-300 rounded-xl"
                        />
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* مصفوفة الصلاحيات التفصيلية */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="font-extrabold text-slate-900">
                    2. تخصيص الصلاحيات التفصيلية للحساب:
                  </label>
                  <button
                    type="button"
                    onClick={() => setFormPermissions(getDefaultPermissionsForRole(formRole))}
                    className="text-[11px] font-bold text-orange-700 hover:underline"
                  >
                    استعادة صلاحيات الدور الافتراضية
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {PERMISSION_LABELS.map((perm) => {
                    const isChecked = formPermissions[perm.key];
                    return (
                      <label
                        key={perm.key}
                        className={`p-3 rounded-xl border flex items-start gap-2.5 cursor-pointer transition-all ${
                          isChecked
                            ? 'bg-orange-50/70 border-orange-300'
                            : 'bg-white border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={(e) =>
                            setFormPermissions(prev => ({
                              ...prev,
                              [perm.key]: e.target.checked
                            }))
                          }
                          className="w-4 h-4 accent-orange-600 rounded mt-0.5 shrink-0"
                        />
                        <div>
                          <div className="font-extrabold text-slate-900">{perm.label}</div>
                          <div className="text-[11px] text-slate-500 mt-0.5">{perm.desc}</div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-orange-600 to-amber-600 hover:from-orange-700 hover:to-amber-700 text-white font-extrabold shadow-sm cursor-pointer"
                >
                  {editingUser ? 'حفظ التعديلات والصلاحيات' : 'إنشاء الحساب وتفعيله'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* نافذة تحديد كلمة المرور الأولية عند توليد حسابات الفروع */}
      {isGenerateBranchesModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-md w-full p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <Lock className="w-5 h-5 text-emerald-700" />
                <h3 className="text-sm font-black text-slate-900">
                  تعيين كلمة مرور مؤقتة لحسابات الفروع
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsGenerateBranchesModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleConfirmGenerateBranches} className="mt-4 space-y-4 text-xs">
              <p className="text-slate-600 leading-relaxed">
                سيتم إنشاء حسابات للفروع التي لا تملك حساباً بعد. أدخل كلمة مرور أولية قوية (8 أحرف على الأقل) ليتم تشفيرها وحفظها لكل فرع:
              </p>
              <div>
                <label className="block font-bold text-slate-700 mb-1">كلمة المرور الأولية *</label>
                <div className="relative">
                  <input
                    type={showBranchPassword ? 'text' : 'password'}
                    value={branchInitialPassword}
                    onChange={(e) => setBranchInitialPassword(e.target.value)}
                    placeholder="8 أحرف أو أرقام على الأقل"
                    className="w-full px-3 pl-9 py-2 bg-slate-50 border border-slate-300 rounded-xl font-mono"
                    required
                    minLength={8}
                    autoComplete="new-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowBranchPassword(prev => !prev)}
                    className="absolute left-2.5 top-2 text-slate-400 hover:text-slate-600 p-0.5"
                  >
                    {showBranchPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsGenerateBranchesModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold cursor-pointer"
                >
                  إنشاء حسابات الفروع
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
