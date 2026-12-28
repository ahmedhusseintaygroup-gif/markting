import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { PartnerCompany, CompanyBrandCategory } from '../types';
import { 
  Building2, 
  Plus, 
  Search, 
  Filter, 
  Edit3, 
  Trash2, 
  Phone, 
  Mail, 
  User, 
  FileText, 
  Check, 
  X, 
  ExternalLink, 
  Tag, 
  Sparkles,
  Flame,
  AlertTriangle,
  Save,
  CheckCircle2,
  Layers,
  Link2,
  Copy
} from 'lucide-react';

export const CompaniesView: React.FC = () => {
  const { 
    companies, 
    bookings, 
    events, 
    addCompany, 
    updateCompany, 
    deleteCompany, 
    setActiveTab 
  } = useApp();

  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [companyToEdit, setCompanyToEdit] = useState<PartnerCompany | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [copiedPortalLink, setCopiedPortalLink] = useState<boolean>(false);

  const handleCopyExternalCompanyLink = () => {
    const url = `${window.location.origin}${window.location.pathname}?portal=company`;
    navigator.clipboard.writeText(url);
    setCopiedPortalLink(true);
    showToast('تم نسخ اللينك الخارجي لإرساله إلى الشركات (تسجيل البيانات + حجز الواجهات) ✓');
    setTimeout(() => setCopiedPortalLink(false), 3000);
  };

  // استمارة الشركة
  const [formData, setFormData] = useState({
    name: '',
    brandCategory: 'مستحضرات تجميل وعناية' as CompanyBrandCategory,
    customCategoryInput: '',
    contactPerson: '',
    phone: '',
    email: '',
    logoColor: 'orange',
    notes: ''
  });

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // فئات الشركات الشائعة
  const categories = [
    'مستحضرات تجميل وعناية',
    'أدوية علاجية ومكملات',
    'رعاية الأم والطفل',
    'أجهزة طبية وتشخيصية'
  ];

  // حساب العقود النشطة لكل شركة بدقة من الحجوزات الفعلية
  const getCompanyStats = (companyId: string) => {
    const activeBookings = bookings.filter(
      b => b.companyId === companyId && (b.status === 'active' || b.status === 'confirmed')
    );
    const companyEvents = events.filter(
      e => e.companyId === companyId && (e.status === 'live_in_progress' || e.status === 'scheduled')
    );
    const totalRevenue = activeBookings.reduce((sum, b) => sum + b.agreedPrice, 0);

    return {
      activeContractsCount: activeBookings.length,
      activeEventsCount: companyEvents.length,
      totalRevenue
    };
  };

  const filteredCompanies = companies.filter((company) => {
    const matchCategory = selectedCategory === 'all' || company.brandCategory === selectedCategory;
    const matchSearch = 
      company.name.toLowerCase().includes(search.toLowerCase()) ||
      company.contactPerson.toLowerCase().includes(search.toLowerCase()) ||
      company.phone.includes(search) ||
      company.email.toLowerCase().includes(search.toLowerCase()) ||
      (company.notes && company.notes.toLowerCase().includes(search.toLowerCase()));
    return matchCategory && matchSearch;
  });

  const handleOpenAddCompany = () => {
    setFormData({
      name: '',
      brandCategory: 'مستحضرات تجميل وعناية',
      customCategoryInput: '',
      contactPerson: '',
      phone: '',
      email: '',
      logoColor: 'orange',
      notes: ''
    });
    setIsEditMode(false);
    setCompanyToEdit(null);
    setIsModalOpen(true);
  };

  const handleOpenEditCompany = (company: PartnerCompany) => {
    setCompanyToEdit(company);
    setFormData({
      name: company.name,
      brandCategory: company.brandCategory,
      customCategoryInput: '',
      contactPerson: company.contactPerson,
      phone: company.phone,
      email: company.email,
      logoColor: company.logoColor || 'orange',
      notes: company.notes || ''
    });
    setIsEditMode(true);
    setIsModalOpen(true);
  };

  const handleSaveCompany = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      showToast('يرجى إدخال اسم الشركة');
      return;
    }

    let finalCategory = formData.brandCategory;
    if (formData.customCategoryInput.trim()) {
      finalCategory = formData.customCategoryInput.trim();
    }

    const payload = {
      name: formData.name.trim(),
      brandCategory: finalCategory,
      contactPerson: formData.contactPerson.trim() || 'مسؤول التعاقدات',
      phone: formData.phone.trim() || '01000000000',
      email: formData.email.trim() || 'contact@company.com',
      logoColor: formData.logoColor,
      notes: formData.notes.trim()
    };

    if (isEditMode && companyToEdit) {
      updateCompany(companyToEdit.id, payload);
      showToast(`تم تحديث بيانات الشركة (${payload.name}) بنجاح`);
    } else {
      const created = addCompany(payload);
      showToast(`تمت إضافة شركة جديدة (${created.name}) بنجاح`);
    }

    setIsModalOpen(false);
  };

  const handleDeleteCompany = (companyId: string, _companyName: string) => {
    deleteCompany(companyId);
    setConfirmDeleteId(null);
  };

  // إحصائيات عامة
  const totalCompaniesCount = companies.length;
  const companiesWithActiveContracts = companies.filter(c => {
    const stats = getCompanyStats(c.id);
    return stats.activeContractsCount > 0;
  }).length;
  const cosmeticsCount = companies.filter(c => c.brandCategory.includes('تجميل')).length;
  const pharmaCount = companies.filter(c => c.brandCategory.includes('أدوية')).length;

  const getColorClasses = (color: string) => {
    switch (color) {
      case 'orange':
        return {
          bg: 'bg-orange-50',
          border: 'border-orange-200',
          text: 'text-orange-950',
          badge: 'bg-orange-600 text-white',
          glow: 'from-orange-600 to-amber-600'
        };
      case 'purple':
        return {
          bg: 'bg-purple-50',
          border: 'border-purple-200',
          text: 'text-purple-950',
          badge: 'bg-purple-600 text-white',
          glow: 'from-purple-600 to-indigo-600'
        };
      case 'blue':
        return {
          bg: 'bg-blue-50',
          border: 'border-blue-200',
          text: 'text-blue-950',
          badge: 'bg-blue-600 text-white',
          glow: 'from-blue-600 to-cyan-600'
        };
      case 'emerald':
        return {
          bg: 'bg-emerald-50',
          border: 'border-emerald-200',
          text: 'text-emerald-950',
          badge: 'bg-emerald-600 text-white',
          glow: 'from-emerald-600 to-teal-600'
        };
      default:
        return {
          bg: 'bg-amber-50',
          border: 'border-amber-200',
          text: 'text-amber-950',
          badge: 'bg-amber-600 text-white',
          glow: 'from-amber-600 to-orange-600'
        };
    }
  };

  return (
    <div className="space-y-6">
      
      {/* رأس الصفحة والإجراءات */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-2 border-b border-orange-100">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
              <Building2 className="w-6 h-6 text-orange-600" />
              <span>دليل وإدارة الشركات الشريكة والرعاة</span>
            </h1>
            <span className="text-xs bg-orange-100 text-orange-900 px-2.5 py-0.5 rounded-full font-mono font-bold">
              {companies.length} شركة مسجلة
            </span>
          </div>
          <p className="text-xs text-slate-600 mt-1">
            إدارة بيانات شركات الأدوية ومستحضرات التجميل، أرقام التواصل والمسؤولين، ومتابعة تعاقداتها عبر الـ 75 فرعاً
          </p>
        </div>

        {/* أزرار الإجراءات السريعة */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={handleOpenAddCompany}
            className="flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-gradient-to-r from-orange-700 via-orange-600 to-amber-600 hover:from-orange-800 hover:to-amber-700 rounded-xl transition-all shadow-md shadow-orange-950/20"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة شركة جديدة</span>
          </button>

          <button
            onClick={() => setActiveTab('rentals')}
            className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-orange-950 bg-orange-50 hover:bg-orange-100 rounded-xl transition-colors border border-orange-200"
          >
            <Layers className="w-3.5 h-3.5 text-orange-600" />
            <span>عقود المساحات</span>
          </button>

          <button
            onClick={handleCopyExternalCompanyLink}
            className={`flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold rounded-xl transition-all border cursor-pointer ${
              copiedPortalLink
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'text-orange-950 bg-amber-100 hover:bg-amber-200 border-amber-300'
            }`}
          >
            {copiedPortalLink ? <Check className="w-3.5 h-3.5" /> : <Link2 className="w-3.5 h-3.5 text-orange-700" />}
            <span>{copiedPortalLink ? 'تم نسخ اللينك الخارجي للشركات ✓' : 'نسخ اللينك الخارجي للشركات'}</span>
          </button>

          <button
            onClick={() => setActiveTab('company_portal')}
            className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-slate-700 bg-white hover:bg-slate-50 rounded-xl transition-colors border border-slate-200 cursor-pointer"
          >
            <ExternalLink className="w-3.5 h-3.5 text-slate-500" />
            <span>بوابة حجز الشركات</span>
          </button>
        </div>
      </div>

      {/* بطاقات الإحصائيات السريعة */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white p-4 rounded-xl border border-orange-100 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-[11px] text-slate-500 font-bold block">إجمالي الشركات</span>
            <span className="text-2xl font-extrabold text-slate-900 font-mono mt-0.5 block">{totalCompaniesCount}</span>
            <span className="text-[10px] text-slate-400">شريك تجاري مسجل</span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-orange-50 text-orange-700 flex items-center justify-center border border-orange-100">
            <Building2 className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-orange-100 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-[11px] text-slate-500 font-bold block">شركات بعقود نشطة</span>
            <span className="text-2xl font-extrabold text-orange-800 font-mono mt-0.5 block">{companiesWithActiveContracts}</span>
            <span className="text-[10px] text-orange-600 font-medium">حملات سارية بالفروع</span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-orange-100 text-orange-800 flex items-center justify-center border border-orange-200">
            <Flame className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-orange-100 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-[11px] text-slate-500 font-bold block">مستحضرات التجميل</span>
            <span className="text-2xl font-extrabold text-purple-700 font-mono mt-0.5 block">{cosmeticsCount}</span>
            <span className="text-[10px] text-slate-400">أجنحة وجندولات كوزمتكس</span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-700 flex items-center justify-center border border-purple-100">
            <Sparkles className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-orange-100 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-[11px] text-slate-500 font-bold block">الأدوية والمكملات</span>
            <span className="text-2xl font-extrabold text-emerald-700 font-mono mt-0.5 block">{pharmaCount}</span>
            <span className="text-[10px] text-slate-400">مساحات رفوف وكاشير</span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center border border-emerald-100">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* شريط البحث والفلترة */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 bg-white p-3 rounded-xl border border-orange-100 shadow-xs">
        
        {/* فئات النشاط التجاري */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0 scrollbar-none">
          <span className="text-xs font-semibold text-slate-500 shrink-0 flex items-center gap-1 ml-1">
            <Filter className="w-3.5 h-3.5 text-orange-500" />
            <span>النشاط:</span>
          </span>
          <button
            onClick={() => setSelectedCategory('all')}
            className={`px-3 py-1 text-xs rounded-xl transition-all whitespace-nowrap font-bold ${
              selectedCategory === 'all'
                ? 'bg-gradient-to-r from-orange-700 via-orange-600 to-amber-600 text-white shadow-xs'
                : 'bg-orange-50/70 text-slate-700 hover:bg-orange-100 hover:text-orange-950 border border-orange-100'
            }`}
          >
            الكل ({companies.length})
          </button>
          {categories.map((cat) => {
            const count = companies.filter(c => c.brandCategory === cat).length;
            return (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1 text-xs rounded-xl transition-all whitespace-nowrap font-bold ${
                  selectedCategory === cat
                    ? 'bg-gradient-to-r from-orange-700 via-orange-600 to-amber-600 text-white shadow-xs'
                    : 'bg-orange-50/70 text-slate-700 hover:bg-orange-100 hover:text-orange-950 border border-orange-100'
                }`}
              >
                {cat} ({count})
              </button>
            );
          })}
        </div>

        {/* حقل البحث السريع */}
        <div className="relative w-full md:w-80 shrink-0">
          <Search className="w-4 h-4 text-orange-500 absolute right-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث: اسم الشركة، المسؤول، الهاتف، البريد..."
            className="w-full pr-9 pl-3 py-1.5 text-xs bg-white border border-orange-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
          />
          {search && (
            <button 
              onClick={() => setSearch('')}
              className="absolute left-2.5 top-2 text-slate-400 hover:text-slate-600"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* شبكة بطاقات الشركات الشريكة */}
      {filteredCompanies.length === 0 ? (
        <div className="bg-white rounded-2xl border border-orange-100 p-12 text-center text-xs space-y-3">
          <Building2 className="w-10 h-10 text-orange-300 mx-auto" />
          <h3 className="font-bold text-slate-800 text-sm">لا توجد شركات مطابقة لمعايير البحث</h3>
          <p className="text-slate-500 max-w-sm mx-auto">
            يمكنك مسح معايير الفلترة أو الضغط على زر إضافة شركة جديدة لتسجيل شريك تجاري جديد بالمنظومة
          </p>
          <button
            onClick={handleOpenAddCompany}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-orange-600 text-white rounded-xl font-bold hover:bg-orange-700 transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة شركة جديدة الآن</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredCompanies.map((company) => {
            const stats = getCompanyStats(company.id);
            const color = getColorClasses(company.logoColor || 'orange');

            return (
              <div
                key={company.id}
                className="bg-white border border-orange-100 hover:border-orange-300 rounded-2xl p-5 transition-all hover:shadow-md flex flex-col justify-between group relative"
              >
                <div>
                  {/* رأس بطاقة الشركة */}
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div className="flex items-center gap-3">
                      <div className={`w-11 h-11 rounded-xl bg-gradient-to-br ${color.glow} text-white flex items-center justify-center font-extrabold text-lg shadow-sm shrink-0`}>
                        {company.name.charAt(0)}
                      </div>
                      <div className="min-w-0">
                        <h2 className="font-extrabold text-sm text-slate-900 group-hover:text-orange-800 transition-colors line-clamp-1">
                          {company.name}
                        </h2>
                        <span className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-full mt-1 ${color.bg} ${color.text} border ${color.border}`}>
                          {company.brandCategory}
                        </span>
                      </div>
                    </div>

                    {/* أزرار الإجراءات (تعديل وحذف) */}
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => handleOpenEditCompany(company)}
                        className="p-1.5 text-slate-400 hover:text-orange-700 hover:bg-orange-50 rounded-lg transition-colors border border-transparent hover:border-orange-200"
                        title="تعديل بيانات الشركة"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>

                      <button
                        onClick={() => setConfirmDeleteId(company.id)}
                        className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors border border-transparent hover:border-red-200"
                        title="حذف الشركة"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* بيانات الاتصال والمسؤول */}
                  <div className="space-y-1.5 bg-orange-50/40 p-3 rounded-xl border border-orange-100/70 text-xs text-slate-700">
                    <div className="flex items-center gap-2">
                      <User className="w-3.5 h-3.5 text-orange-600 shrink-0" />
                      <span className="font-semibold truncate">{company.contactPerson}</span>
                    </div>

                    <div className="flex items-center gap-2">
                      <Phone className="w-3.5 h-3.5 text-orange-600 shrink-0" />
                      <a 
                        href={`tel:${company.phone}`} 
                        className="font-mono text-slate-800 hover:text-orange-700 hover:underline"
                        dir="ltr"
                      >
                        {company.phone}
                      </a>
                    </div>

                    <div className="flex items-start gap-2">
                      <Mail className="w-3.5 h-3.5 text-orange-600 shrink-0 mt-0.5" />
                      <div className="flex flex-wrap gap-1 min-w-0">
                        {(company.approvedEmails && company.approvedEmails.length > 0
                          ? company.approvedEmails
                          : [company.email]
                        )
                          .filter(Boolean)
                          .map((em, idx) => (
                            <a
                              key={idx}
                              href={`mailto:${em}`}
                              className="truncate text-slate-700 hover:text-orange-700 hover:underline bg-white px-1.5 py-0.5 rounded border border-orange-200/70 font-mono text-[11px]"
                              dir="ltr"
                            >
                              {em}
                            </a>
                          ))}
                      </div>
                    </div>

                    {company.notes && (
                      <p className="text-[11px] text-slate-500 pt-1 border-t border-orange-100 line-clamp-2">
                        {company.notes}
                      </p>
                    )}
                  </div>

                  {/* حالة التعاقدات والإيرادات */}
                  <div className="mt-3 grid grid-cols-2 gap-2 text-center text-xs">
                    <div className="bg-slate-50 p-2 rounded-lg border border-slate-100">
                      <span className="text-slate-400 block text-[10px]">عقود مساحات نشطة</span>
                      <span className="font-mono font-bold text-orange-950 text-sm">
                        {stats.activeContractsCount} عقود
                      </span>
                    </div>
                    <div className="bg-slate-50 p-2 rounded-lg border border-slate-100">
                      <span className="text-slate-400 block text-[10px]">إجمالي قيمة التعاقدات</span>
                      <span className="font-mono font-bold text-slate-900 text-sm">
                        {stats.totalRevenue > 0 ? `${(stats.totalRevenue / 1000).toLocaleString('ar-EG')} ألف` : '0'} ج.م
                      </span>
                    </div>
                  </div>
                </div>

                {/* زر الإجراء السريع: إدارة العقود */}
                <div className="mt-4 pt-3 border-t border-orange-100/60 flex items-center justify-between text-xs">
                  <span className="text-[11px] text-slate-500 flex items-center gap-1 font-mono">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block"></span>
                    <span>معتمد بالمنظومة</span>
                  </span>

                  <button
                    onClick={() => setActiveTab('rentals')}
                    className="font-bold text-orange-800 hover:text-orange-950 flex items-center gap-1 hover:underline text-[11px]"
                  >
                    <span>عرض عقود الشركة</span>
                    <span>←</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* نافذة إضافة أو تعديل الشركة (Add/Edit Company Modal) */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-orange-200 max-w-lg w-full max-h-[92vh] overflow-y-auto">
            
            {/* رأس النموذج */}
            <div className="p-4 sm:p-5 border-b border-orange-100 bg-gradient-to-r from-orange-50 via-amber-50 to-orange-50/50 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-orange-600 to-amber-600 text-white flex items-center justify-center shadow-xs">
                  {isEditMode ? <Edit3 className="w-5 h-5" /> : <Plus className="w-5 h-5" />}
                </div>
                <div>
                  <h2 className="text-base font-extrabold text-slate-900">
                    {isEditMode ? `تعديل بيانات الشركة: ${companyToEdit?.name}` : 'إضافة شركة شريكة جديدة'}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {isEditMode 
                      ? 'تحديث بيانات الشركة، ممثل التعاقدات، وأرقام التواصل' 
                      : 'تسجيل شركة جديدة لتسكينها على مساحات الفروع والايفينتات'}
                  </p>
                </div>
              </div>

              <button
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 p-1.5 rounded-lg hover:bg-slate-100 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* نموذج الإدخال */}
            <form onSubmit={handleSaveCompany} className="p-4 sm:p-6 space-y-4 text-xs">
              
              {/* اسم الشركة وتصنيفها */}
              <div className="space-y-3">
                <div>
                  <label className="block text-slate-800 font-bold mb-1">اسم الشركة التجاري الكامل *</label>
                  <input
                    type="text"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="مثال: إيفا فارما للرعاية الصحية، لوريال مصر..."
                    className="w-full border border-orange-200 rounded-xl p-2.5 font-bold bg-white focus:outline-none focus:ring-2 focus:ring-orange-500 text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-slate-800 font-bold mb-1">تصنيف النشاط والمنتجات *</label>
                  <select
                    value={formData.brandCategory}
                    onChange={(e) => setFormData({ ...formData, brandCategory: e.target.value as any })}
                    className="w-full border border-orange-200 rounded-xl p-2.5 font-bold bg-white focus:outline-none focus:ring-2 focus:ring-orange-500 text-slate-900"
                  >
                    {categories.map(cat => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                    <option value="custom">+ تصنيف مخصص آخر...</option>
                  </select>
                </div>

                {formData.brandCategory === 'custom' && (
                  <div>
                    <label className="block text-orange-950 font-bold mb-1">اكتب التصنيف المخصص *</label>
                    <input
                      type="text"
                      required
                      value={formData.customCategoryInput}
                      onChange={(e) => setFormData({ ...formData, customCategoryInput: e.target.value })}
                      placeholder="مثال: منتجات عضوية وطبيعية"
                      className="w-full border border-orange-300 rounded-xl p-2 bg-white focus:outline-none focus:ring-2 focus:ring-orange-500 text-slate-900"
                    />
                  </div>
                )}
              </div>

              {/* بيانات التواصل */}
              <div className="bg-orange-50/40 p-4 rounded-xl border border-orange-100 space-y-3">
                <h4 className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-orange-600" />
                  <span>بيانات ممثل التعاقدات والتواصل</span>
                </h4>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">اسم مسؤول التواصل والمنصب</label>
                  <input
                    type="text"
                    value={formData.contactPerson}
                    onChange={(e) => setFormData({ ...formData, contactPerson: e.target.value })}
                    placeholder="مثال: أ. حسام فؤاد - مدير التعاقدات التجارية"
                    className="w-full border border-orange-200 rounded-lg p-2 bg-white focus:outline-none focus:ring-2 focus:ring-orange-500 text-slate-900"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">رقم الهاتف *</label>
                    <input
                      type="text"
                      value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                      placeholder="01001234567"
                      dir="ltr"
                      className="w-full border border-orange-200 rounded-lg p-2 bg-white focus:outline-none focus:ring-2 focus:ring-orange-500 text-slate-900 font-mono text-right"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">البريد الإلكتروني</label>
                    <input
                      type="email"
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      placeholder="commercial@company.com"
                      dir="ltr"
                      className="w-full border border-orange-200 rounded-lg p-2 bg-white focus:outline-none focus:ring-2 focus:ring-orange-500 text-slate-900 font-mono text-right"
                    />
                  </div>
                </div>
              </div>

              {/* لون الشعار وملاحظات إضافية */}
              <div className="space-y-3">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1.5">لون التمييز البصري للشعار</label>
                  <div className="flex items-center gap-3">
                    {[
                      { id: 'orange', label: 'برتقالي', color: 'bg-orange-500' },
                      { id: 'purple', label: 'بنفسجي', color: 'bg-purple-600' },
                      { id: 'blue', label: 'أزرق', color: 'bg-blue-600' },
                      { id: 'emerald', label: 'أخضر', color: 'bg-emerald-600' },
                      { id: 'amber', label: 'ذهبي', color: 'bg-amber-500' },
                    ].map(c => (
                      <label key={c.id} className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="radio"
                          name="logoColor"
                          value={c.id}
                          checked={formData.logoColor === c.id}
                          onChange={(e) => setFormData({ ...formData, logoColor: e.target.value })}
                          className="sr-only"
                        />
                        <span className={`w-6 h-6 rounded-full ${c.color} flex items-center justify-center text-white ring-2 ${
                          formData.logoColor === c.id ? 'ring-offset-2 ring-orange-600' : 'ring-transparent'
                        }`}>
                          {formData.logoColor === c.id && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                        </span>
                      </label>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">ملاحظات وقائمة البراندات التابعة</label>
                  <textarea
                    rows={2}
                    value={formData.notes}
                    onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                    placeholder="مثال: تضم منتجات العناية بالبشرة، واقي الشمس، وسيروم الهيالورونيك..."
                    className="w-full border border-orange-200 rounded-xl p-2.5 bg-white focus:outline-none focus:ring-2 focus:ring-orange-500 text-slate-900"
                  />
                </div>
              </div>

              {/* أزرار الحفظ والإلغاء */}
              <div className="pt-3 border-t border-orange-100 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 hover:text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors"
                >
                  إلغاء
                </button>
                
                <button
                  type="submit"
                  className="flex items-center gap-2 px-5 py-2.5 text-xs font-bold text-white bg-gradient-to-r from-orange-700 via-orange-600 to-amber-600 hover:from-orange-800 hover:to-amber-700 rounded-xl transition-all shadow-md shadow-orange-950/20"
                >
                  <Save className="w-4 h-4" />
                  <span>{isEditMode ? 'حفظ تعديلات الشركة' : 'تأكيد إضافة الشركة'}</span>
                </button>
              </div>

            </form>

          </div>
        </div>
      )}

      {/* نافذة تأكيد حذف الشركة (Delete Confirmation Modal) */}
      {confirmDeleteId && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-red-200 max-w-sm w-full p-5 text-xs text-center space-y-3">
            <div className="w-12 h-12 rounded-full bg-red-100 text-red-600 flex items-center justify-center mx-auto">
              <Trash2 className="w-6 h-6" />
            </div>
            <h3 className="font-extrabold text-sm text-slate-900">تأكيد حذف الشركة</h3>
            {(() => {
              const comp = companies.find(c => c.id === confirmDeleteId);
              const stats = comp ? getCompanyStats(comp.id) : null;
              return (
                <div className="space-y-2">
                  <p className="text-slate-600">
                    هل أنت متأكد من حذف شركة <strong className="text-slate-900">({comp?.name})</strong> نهائياً من سجل الرعاة والشركاء؟
                  </p>
                  {stats && stats.activeContractsCount > 0 && (
                    <div className="p-2.5 bg-amber-50 rounded-lg border border-amber-200 text-amber-900 text-[11px] font-bold flex items-center gap-1.5 text-right">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>تنبيه: يوجد {stats.activeContractsCount} عقود سارية مسجلة باسم هذه الشركة!</span>
                    </div>
                  )}
                </div>
              );
            })()}
            <div className="flex items-center justify-center gap-2 pt-2">
              <button
                onClick={() => setConfirmDeleteId(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl transition-colors"
              >
                إلغاء التراجع
              </button>
              <button
                onClick={() => {
                  const comp = companies.find(c => c.id === confirmDeleteId);
                  if (comp) {
                    handleDeleteCompany(comp.id, comp.name);
                  }
                }}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl transition-colors shadow-xs"
              >
                نعم، حذف الشركة
              </button>
            </div>
          </div>
        </div>
      )}

      {/* شريط الإشعار العائم عند الحفظ أو الحذف */}
      {toastMessage && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-slate-950 text-white px-5 py-3 rounded-2xl shadow-2xl border border-orange-500/40 flex items-center gap-3 text-xs animate-bounce font-bold">
          <span className="w-6 h-6 rounded-full bg-emerald-500 text-slate-950 flex items-center justify-center shrink-0">
            <Check className="w-3.5 h-3.5 stroke-[3]" />
          </span>
          <span>{toastMessage}</span>
        </div>
      )}

    </div>
  );
};
