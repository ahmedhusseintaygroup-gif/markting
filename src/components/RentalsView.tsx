import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { SpaceBooking, AdSpaceCategoryItem } from '../types';
import { BranchSpaceVisualizer } from './BranchSpaceVisualizer';
import { PhotoRenderer } from './PhotoRenderer';
import {
  todayInCairo,
  addDaysInCairo,
  addMonthsInCairo,
  diffDaysYmd,
  currentYearInCairo
} from '../lib/dateUtils';
import { isPendingMediaRef } from '../lib/offlineMediaQueue';
import { 
  Building2, 
  Plus, 
  Search, 
  Check, 
  X, 
  Trash2, 
  Layers,
  Store,
  Camera,
  Upload,
  RefreshCw,
  Edit3,
  FolderPlus,
  ImagePlus,
  ImageOff,
  Tag,
  Settings2,
  CheckCircle2,
  ShieldCheck,
  Link2,
  Copy,
  Calendar
} from 'lucide-react';

export const RentalsView: React.FC = () => {
  const { 
    bookings, 
    branches, 
    companies, 
    branchSlots,
    spaceCategories,
    addBooking, 
    updateBooking,
    updateBookingStatus, 
    preliminaryApproveBooking,
    finalApproveBooking,
    deleteBooking,
    addSpaceCategory,
    updateSpaceCategory,
    deleteSpaceCategory,
    addSpaceCategoryPhoto,
    deleteSpaceCategoryPhoto,
    selectedBranchId,
    setActiveTab,
    uploadPhoto,
    addCompany,
    currentUser,
    slicePagination,
    loadMoreSlice
  } = useApp();

  const isBranchUser = currentUser?.role === 'branch_user';
  const canEditRentals = Boolean(currentUser?.permissions.canCreateEditBookings || currentUser?.role === 'system_admin');
  const canPreliminaryApprove = Boolean(currentUser?.permissions.canPreliminaryApprove || currentUser?.role === 'system_admin');
  const canFinalApprove = Boolean(currentUser?.permissions.canFinalApprove || currentUser?.role === 'system_admin');

  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [filterYear, setFilterYear] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingBooking, setEditingBooking] = useState<SpaceBooking | null>(null);
  const [activeVisualizerBranch, setActiveVisualizerBranch] = useState<string | null>(null);
  const [openVisualizerWithCatManager, setOpenVisualizerWithCatManager] = useState<boolean>(false);
  const [isUploadingArtwork, setIsUploadingArtwork] = useState(false);

  // لوحة إدارة وتعديل أنواع الأماكن الإعلانية والكاتجري والصور في صفحة الواجهات مباشرة
  const [showCategoriesSection, setShowCategoriesSection] = useState<boolean>(true);
  const [isCatFormOpen, setIsCatFormOpen] = useState<boolean>(false);
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [catName, setCatName] = useState<string>('');
  const [catFullTitle, setCatFullTitle] = useState<string>('');
  const [catDimensions, setCatDimensions] = useState<string>('4.5م × 2.8م');
  const [catPrice, setCatPrice] = useState<number>(20000);
  const [catDescription, setCatDescription] = useState<string>('');
  const [catPhotoUrl, setCatPhotoUrl] = useState<string>('facade');
  const [catPhotosList, setCatPhotosList] = useState<string[]>([]);
  const [uploadingCatId, setUploadingCatId] = useState<string | null>(null);
  const [confirmDeleteCatId, setConfirmDeleteCatId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [copiedCompanyLink, setCopiedCompanyLink] = useState<boolean>(false);

  const handleCopyExternalCompanyLink = () => {
    const url = `${window.location.origin}${window.location.pathname}?portal=company`;
    navigator.clipboard.writeText(url);
    setCopiedCompanyLink(true);
    showNotice('تم نسخ اللينك الخارجي لتسجيل الشركات وحجز الواجهات بنجاح ✓');
    setTimeout(() => setCopiedCompanyLink(false), 3000);
  };

  // حقول نموذج الحجز الجديد / التعديل
  const [formBranchId, setFormBranchId] = useState(selectedBranchId || branches[0]?.id || '');
  const [formCompanyId, setFormCompanyId] = useState(companies[0]?.id || '');
  const [formCustomCompanyName, setFormCustomCompanyName] = useState('');
  const [formSpaceType, setFormSpaceType] = useState(
    spaceCategories[0]?.fullTitle || spaceCategories[0]?.name || 'واجهة زجاجية رئيسية كاملة'
  );
  const [formCustomSpaceCategory, setFormCustomSpaceCategory] = useState('');
  const [formStartDate, setFormStartDate] = useState(todayInCairo());
  const [formEndDate, setFormEndDate] = useState(() => addMonthsInCairo(todayInCairo(), 1));
  const [formPrice, setFormPrice] = useState(25000);
  const [formNotes, setFormNotes] = useState('');
  const [formArtworkUrl, setFormArtworkUrl] = useState<string>('');

  useEffect(() => {
    if (branches.length > 0 && !branches.some(b => b.id === formBranchId)) {
      setFormBranchId(branches[0].id);
    }
  }, [branches, formBranchId]);

  const showNotice = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 4000);
  };

  const scopedBookings = isBranchUser && currentUser?.branchId
    ? bookings.filter(b => b.branchId === currentUser.branchId)
    : bookings;

  const availableBookingYears = Array.from(
    new Set([
      2026,
      2027,
      2028,
      ...scopedBookings
        .map(b => Number((b.startDate || '').split('-')[0]))
        .filter(y => !isNaN(y) && y >= 2024 && y <= 2035)
    ])
  ).sort((a, b) => a - b);

  const filteredBookings = scopedBookings.filter((b) => {
    const matchStatus = filterStatus === 'all' || b.status === filterStatus;
    const startYr = (b.startDate || '').split('-')[0];
    const endYr = (b.endDate || '').split('-')[0];
    const matchYear = filterYear === 'all' || startYr === filterYear || endYr === filterYear;
    const matchSearch = 
      b.companyName.toLowerCase().includes(search.toLowerCase()) ||
      b.branchName.toLowerCase().includes(search.toLowerCase()) ||
      b.contractNumber.toLowerCase().includes(search.toLowerCase()) ||
      b.spaceType.toLowerCase().includes(search.toLowerCase());
    return matchStatus && matchYear && matchSearch;
  });

  // رفع صورة التصميم للعقد
  const handleArtworkUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setIsUploadingArtwork(true);
    try {
      const res = await uploadPhoto(file, 'artworks');
      setFormArtworkUrl(res.url);
      showNotice('تم رفع وإضافة الصورة بنجاح ✓');
    } finally {
      setIsUploadingArtwork(false);
    }
  };

  // رفع صورة لكاتجري (نوع مكان إعلاني)
  const handleCatPhotoUpload = async (targetCatId: string | 'form', e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setUploadingCatId(targetCatId);
    try {
      const res = await uploadPhoto(file, 'slots');
      if (targetCatId === 'form') {
        setCatPhotoUrl(res.url);
        setCatPhotosList(prev => [res.url, ...prev.filter(p => p !== res.url)]);
      } else {
        addSpaceCategoryPhoto(targetCatId, res.url);
      }
      showNotice('تم رفع وحفظ صورة الكاتجري في قاعدة البيانات بنجاح ✓');
    } finally {
      setUploadingCatId(null);
    }
  };

  const openAddCategoryForm = () => {
    setEditingCatId(null);
    setCatName('');
    setCatFullTitle('');
    setCatDimensions('4.0م × 2.5م');
    setCatPrice(18000);
    setCatDescription('');
    setCatPhotoUrl('facade');
    setCatPhotosList([]);
    setIsCatFormOpen(true);
    setShowCategoriesSection(true);
  };

  const openEditCategoryForm = (cat: AdSpaceCategoryItem) => {
    setEditingCatId(cat.id);
    setCatName(cat.name);
    setCatFullTitle(cat.fullTitle || cat.name);
    setCatDimensions(cat.defaultDimensions);
    setCatPrice(cat.defaultMonthlyPrice);
    setCatDescription(cat.description || '');
    setCatPhotoUrl(cat.defaultPhotoUrl || 'facade');
    const existingList = Array.isArray(cat.photos) ? [...cat.photos] : [];
    if (
      cat.defaultPhotoUrl &&
      (cat.defaultPhotoUrl.startsWith('http') || isPendingMediaRef(cat.defaultPhotoUrl)) &&
      !existingList.includes(cat.defaultPhotoUrl)
    ) {
      existingList.unshift(cat.defaultPhotoUrl);
    }
    setCatPhotosList(existingList);
    setIsCatFormOpen(true);
    setShowCategoriesSection(true);
  };

  const handleSaveCategory = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = catName.trim();
    if (!trimmed) return;

    if (editingCatId) {
      const oldCat = spaceCategories.find(c => c.id === editingCatId);
      updateSpaceCategory(
        editingCatId,
        {
          name: trimmed,
          fullTitle: catFullTitle.trim() || trimmed,
          defaultDimensions: catDimensions.trim() || '3.0م × 2.0م',
          defaultMonthlyPrice: Number(catPrice) || 15000,
          description: catDescription.trim(),
          defaultPhotoUrl: catPhotoUrl,
          photos: catPhotosList
        },
        oldCat?.name
      );
      showNotice(`تم حفظ تعديلات الكاتجري "${trimmed}" بنجاح ✓`);
    } else {
      addSpaceCategory({
        name: trimmed,
        fullTitle: catFullTitle.trim() || trimmed,
        defaultDimensions: catDimensions.trim() || '3.0م × 2.0م',
        defaultMonthlyPrice: Number(catPrice) || 15000,
        description: catDescription.trim(),
        defaultPhotoUrl: catPhotoUrl,
        photos: catPhotosList
      });
      showNotice(`تم إضافة الكاتجري الجديد "${trimmed}" بنجاح ✓`);
    }
    setIsCatFormOpen(false);
    setEditingCatId(null);
  };

  const applyFormBookingYear = (targetYear: number) => {
    const currentStartYr = Number((formStartDate || '').split('-')[0]) || currentYearInCairo();
    const sParts = (formStartDate || '').split('-');

    let nextStart =
      sParts.length === 3 ? `${targetYear}-${sParts[1]}-${sParts[2]}` : `${targetYear}-01-01`;
    if (targetYear > currentStartYr && sParts[1] === '12') {
      nextStart = `${targetYear}-01-01`;
    }

    // الحفاظ على مدة العقد الحالية عند تغيير السنة
    const diffDays =
      formStartDate && formEndDate && formEndDate >= formStartDate
        ? Math.max(1, diffDaysYmd(formStartDate, formEndDate))
        : 30;
    const nextEnd = addDaysInCairo(nextStart, diffDays);

    setFormStartDate(nextStart);
    setFormEndDate(nextEnd);
  };

  const applyFormQuickDuration = (months: number) => {
    const baseStart = formStartDate || `${currentYearInCairo()}-01-01`;
    if (months === 12) {
      const yr = Number(baseStart.split('-')[0]) || currentYearInCairo();
      setFormStartDate(`${yr}-01-01`);
      setFormEndDate(`${yr}-12-31`);
      return;
    }
    setFormEndDate(addMonthsInCairo(baseStart, months));
  };

  const openCreateBookingModal = () => {
    setEditingBooking(null);
    if (selectedBranchId) setFormBranchId(selectedBranchId);
    const firstCat = spaceCategories[0];
    setFormSpaceType(firstCat ? (firstCat.fullTitle || firstCat.name) : 'واجهة زجاجية رئيسية كاملة');
    setFormCustomSpaceCategory('');
    setFormPrice(firstCat ? firstCat.defaultMonthlyPrice : 25000);
    if (filterYear !== 'all') {
      setFormStartDate(`${filterYear}-01-01`);
      setFormEndDate(`${filterYear}-01-31`);
    }
    setFormNotes('');
    setFormArtworkUrl('');
    setFormCustomCompanyName('');
    setIsModalOpen(true);
  };

  const openEditBookingModal = (booking: SpaceBooking) => {
    setEditingBooking(booking);
    setFormBranchId(booking.branchId);
    setFormCompanyId(booking.companyId);
    setFormCustomCompanyName('');
    setFormSpaceType(booking.spaceType);
    setFormCustomSpaceCategory('');
    setFormStartDate(booking.startDate);
    setFormEndDate(booking.endDate);
    setFormPrice(booking.agreedPrice);
    setFormNotes(booking.notes || '');
    setFormArtworkUrl(booking.artworkUrl || '');
    setIsModalOpen(true);
  };

  const handleSaveBooking = (e: React.FormEvent) => {
    e.preventDefault();
    const branch = branches.find(b => b.id === formBranchId) || branches[0];
    let company =
      formCompanyId && formCompanyId !== '__new__'
        ? companies.find(c => c.id === formCompanyId)
        : undefined;
    if (!company) {
      const compName = formCustomCompanyName.trim() || 'شركة رعاية معتمدة';
      company = addCompany({
        name: compName,
        brandCategory: 'مستحضرات تجميل وعناية',
        contactPerson: 'مسؤول التعاقدات',
        phone: '01000000000',
        email: 'partner@taygroup.com',
        logoColor: 'emerald'
      });
    }

    if (!branch || !company) return;

    let finalSpaceType = formSpaceType;
    if (formSpaceType === '__new_cat__' && formCustomSpaceCategory.trim()) {
      finalSpaceType = formCustomSpaceCategory.trim();
      if (!spaceCategories.some(c => c.name === finalSpaceType || c.fullTitle === finalSpaceType)) {
        addSpaceCategory({
          name: finalSpaceType,
          fullTitle: finalSpaceType,
          defaultDimensions: '3.0م × 2.0م',
          defaultMonthlyPrice: Number(formPrice) || 15000,
          description: `نوع مساحة مخصص: ${finalSpaceType}`,
          defaultPhotoUrl: formArtworkUrl || 'facade',
          photos: formArtworkUrl ? [formArtworkUrl] : []
        });
      }
    }

    if (editingBooking) {
      updateBooking(editingBooking.id, {
        companyId: company.id,
        companyName: company.name,
        branchId: branch.id,
        branchName: branch.name,
        spaceType: finalSpaceType,
        startDate: formStartDate,
        endDate: formEndDate,
        agreedPrice: Number(formPrice),
        artworkUrl: formArtworkUrl || undefined,
        notes: formNotes
      });
      showNotice(`تم حفظ تعديلات العقد "${editingBooking.contractNumber}" بنجاح ✓`);
    } else {
      const initialStatus: SpaceBooking['status'] = canFinalApprove
        ? 'active'
        : canPreliminaryApprove
        ? 'preliminary_approved'
        : 'pending_approval';

      addBooking({
        companyId: company.id,
        companyName: company.name,
        branchId: branch.id,
        branchName: branch.name,
        spaceId: `sp-${Date.now().toString().slice(-4)}`,
        spaceType: finalSpaceType,
        startDate: formStartDate,
        endDate: formEndDate,
        agreedPrice: Number(formPrice),
        status: initialStatus,
        bookingSource: 'marketing_office',
        artworkUrl: formArtworkUrl || undefined,
        notes: formNotes,
        preliminaryApprovedBy: initialStatus === 'preliminary_approved' || initialStatus === 'active' ? currentUser?.name : undefined,
        preliminaryApprovedAt: initialStatus === 'preliminary_approved' || initialStatus === 'active' ? todayInCairo() : undefined,
        finalApprovedBy: initialStatus === 'active' ? currentUser?.name : undefined,
        finalApprovedAt: initialStatus === 'active' ? todayInCairo() : undefined
      });
      showNotice(
        initialStatus === 'pending_approval'
          ? 'تم تسجيل طلب العقد وإرساله للموافقة المبدئية من مدير التسويق ✓'
          : initialStatus === 'preliminary_approved'
          ? 'تم تسجيل العقد بالموافقة المبدئية ورفعه لاعتماد الإدارة العليا ✓'
          : 'تم إبرام واعتماد العقد الجديد بنجاح ✓'
      );
    }

    setIsModalOpen(false);
    setEditingBooking(null);
    setFormNotes('');
    setFormArtworkUrl('');
    setFormCustomCompanyName('');
    setFormCustomSpaceCategory('');
  };

  const getStatusBadge = (status: SpaceBooking['status']) => {
    switch (status) {
      case 'active':
        return <span className="text-[11px] font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded">معتمد نهائياً وساري</span>;
      case 'pending_approval':
        return <span className="text-[11px] font-bold text-amber-800 bg-amber-100 px-2 py-0.5 rounded">بانتظار موافقة مدير التسويق</span>;
      case 'preliminary_approved':
        return <span className="text-[11px] font-bold text-purple-800 bg-purple-100 border border-purple-200 px-2 py-0.5 rounded">موافقة مبدئية (لـلإدارة العليا)</span>;
      case 'confirmed':
        return <span className="text-[11px] font-bold text-blue-800 bg-blue-100 px-2 py-0.5 rounded">معتمد ومؤكد</span>;
      case 'completed':
        return <span className="text-[11px] font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded">منتهي</span>;
      case 'cancelled':
        return <span className="text-[11px] font-bold text-red-800 bg-red-100 px-2 py-0.5 rounded">ملغي</span>;
    }
  };

  if (isBranchUser) {
    const myBranchId = currentUser?.branchId || branches[0]?.id || '';
    const myBranch = branches.find(b => b.id === myBranchId);
    const mySlots = branchSlots.filter(s => s.branchId === myBranchId);

    return (
      <div className="space-y-6">
        <div className="bg-white rounded-2xl border border-emerald-200 p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <span className="text-[11px] font-extrabold bg-emerald-100 text-emerald-900 px-2.5 py-0.5 rounded-full">
              عرض مخصص للفرع فقط ({myBranch?.code || currentUser?.branchCode})
            </span>
            <h1 className="text-lg sm:text-xl font-black text-slate-900 mt-1">
              صور وأماكن الإيجارات والمساحات الإعلانية — {myBranch?.name || currentUser?.branchName}
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              استعراض صور الواجهات والأرفف وأماكن الإيجارات المعتمدة داخل الفرع فقط
            </p>
          </div>
          <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-2.5 text-center">
            <div className="text-[11px] text-emerald-800 font-bold">إجمالي أماكن الإيجارات المصورة بالفرع</div>
            <div className="text-xl font-black text-emerald-950 font-mono tabular-nums">{mySlots.length}</div>
          </div>
        </div>

        {mySlots.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-500">
            لا توجد مساحات مصورة مسجلة لهذا الفرع حالياً. أدناه يمكنك استعراض دليل أنواع الأماكن الإعلانية المعتمدة:
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {mySlots.map(slot => (
              <div key={slot.id} className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs flex flex-col justify-between">
                <div>
                  <div className="h-44 relative">
                    <PhotoRenderer
                      photoKey={slot.photoUrl}
                      title={slot.slotNumberOrName}
                      category={slot.slotType}
                      className="w-full h-44"
                    />
                    <span
                      className={`absolute top-2.5 right-2.5 text-[11px] font-extrabold px-2.5 py-0.5 rounded-full ${
                        slot.status === 'occupied'
                          ? 'bg-amber-500 text-slate-950'
                          : 'bg-emerald-600 text-white'
                      }`}
                    >
                      {slot.status === 'occupied' ? `مشغول (${slot.assignedCompanyName || 'شركة متعاقدة'})` : 'شاغر بالفرع'}
                    </span>
                  </div>
                  <div className="p-4 space-y-1.5 text-xs">
                    <div className="font-extrabold text-slate-900 text-sm">{slot.slotNumberOrName}</div>
                    <div className="text-slate-600">
                      نوع المكان: <strong>{slot.slotType}</strong> • الأبعاد: <strong className="font-mono">{slot.dimensions}</strong>
                    </div>
                    {slot.assignedStartDate && slot.assignedEndDate && (
                      <div className="text-[11px] font-mono text-orange-800 bg-orange-50 px-2 py-1 rounded">
                        فترة التسكين: من {slot.assignedStartDate} إلى {slot.assignedEndDate}
                      </div>
                    )}
                    {slot.notes && <p className="text-[11px] text-slate-500">{slot.notes}</p>}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* عرض صور وأنواع الأماكن الإعلانية المعتمدة للقراءة فقط */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <h2 className="text-sm font-black text-slate-900">
            دليل صور وأنواع الأماكن الإعلانية المعتمدة في صيدليات طاي جروب
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {spaceCategories.map(cat => (
              <div key={cat.id} className="bg-slate-50 rounded-xl border border-slate-200 p-3.5 space-y-2 text-xs">
                <div className="h-32 rounded-lg overflow-hidden">
                  <PhotoRenderer
                    photoKey={cat.defaultPhotoUrl}
                    title={cat.name}
                    category={cat.defaultDimensions}
                    className="w-full h-32"
                  />
                </div>
                <div className="font-extrabold text-slate-900">{cat.fullTitle || cat.name}</div>
                <div className="text-slate-500">الأبعاد القياسية: <strong className="font-mono">{cat.defaultDimensions}</strong></div>
                {cat.description && <p className="text-[11px] text-slate-600">{cat.description}</p>}
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      
      {/* رأس الصفحة والأزرار الأساسية */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-slate-200">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">
            إدارة الواجهات وأنواع الأماكن الإعلانية والأرفف
          </h1>
          <p className="text-xs text-slate-600 mt-0.5">
            تعديل أنواع الأماكن الإعلانية (الكاتجري) وإضافة ومسح الصور، ومتابعة العقود وتسكين المساحات عبر الـ 75 فرعاً
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setShowCategoriesSection(prev => !prev)}
            className={`flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-xl transition-colors border shadow-xs cursor-pointer ${
              showCategoriesSection
                ? 'bg-slate-900 text-white border-slate-900'
                : 'text-orange-950 bg-amber-50 hover:bg-amber-100 border-amber-200'
            }`}
          >
            <Tag className="w-4 h-4 text-orange-500" />
            <span>أنواع الأماكن الإعلانية والكاتجري ({spaceCategories.length})</span>
          </button>

          <button
            type="button"
            onClick={handleCopyExternalCompanyLink}
            className={`flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold rounded-xl transition-all border shadow-xs cursor-pointer ${
              copiedCompanyLink
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'bg-amber-100 hover:bg-amber-200 text-orange-950 border-amber-300'
            }`}
          >
            {copiedCompanyLink ? <Check className="w-4 h-4" /> : <Link2 className="w-4 h-4 text-orange-700" />}
            <span>{copiedCompanyLink ? 'تم نسخ اللينك الخارجي للشركات ✓' : 'نسخ اللينك الخارجي للشركات'}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('companies')}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-orange-950 bg-orange-50 hover:bg-orange-100 rounded-xl transition-colors border border-orange-200 shadow-xs cursor-pointer"
          >
            <Building2 className="w-4 h-4 text-orange-600" />
            <span>إدارة الشركات والرعاة ({companies.length})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setOpenVisualizerWithCatManager(false);
              setActiveVisualizerBranch(branches[0]?.id || '');
            }}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-orange-900 bg-orange-100/80 hover:bg-orange-200 rounded-xl transition-colors shadow-xs border border-orange-200 cursor-pointer"
          >
            <Camera className="w-4 h-4 text-orange-700" />
            <span>استوديو الأماكن المصورة بالفروع والتسكين</span>
          </button>

          <button
            type="button"
            onClick={openCreateBookingModal}
            className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-gradient-to-r from-orange-700 via-orange-600 to-amber-600 hover:from-orange-800 hover:to-amber-700 rounded-xl transition-all shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>إبرام عقد جديد</span>
          </button>
        </div>
      </div>

      {/* قسم إدارة وتعديل أنواع الأماكن الإعلانية (الكاتجري) وإضافة ومسح الصور */}
      {showCategoriesSection && (
        <div className="bg-white rounded-2xl border border-orange-200 shadow-xs p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-orange-100">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                <Settings2 className="w-4 h-4 text-orange-600" />
                <span>أنواع الأماكن الإعلانية (الكاتجري) وإدارة صورها</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                يمكنك التعديل على أي نوع مكان إعلاني، إضافة كاتجري جديد، أو مسح كاتجري، مع إضافة ومسح صور لكل نوع
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={openAddCategoryForm}
                className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-white bg-gradient-to-r from-orange-700 via-orange-600 to-amber-600 hover:from-orange-800 hover:to-amber-700 rounded-xl shadow-xs cursor-pointer"
              >
                <FolderPlus className="w-3.5 h-3.5" />
                <span>+ إضافة كاتجري / نوع إعلاني جديد</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setOpenVisualizerWithCatManager(true);
                  setActiveVisualizerBranch(branches[0]?.id || '');
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-orange-950 bg-orange-50 hover:bg-orange-100 border border-orange-200 rounded-xl cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5 text-orange-600" />
                <span>تعديل الأماكن المصورة بالفروع</span>
              </button>
            </div>
          </div>

          {/* نموذج إضافة أو تعديل الكاتجري */}
          {isCatFormOpen && (
            <form
              onSubmit={handleSaveCategory}
              className="bg-orange-50/50 border border-orange-200 rounded-xl p-4 space-y-3.5 text-xs"
            >
              <div className="flex items-center justify-between pb-2 border-b border-orange-200/70">
                <span className="font-extrabold text-orange-950 text-sm flex items-center gap-1.5">
                  {editingCatId ? (
                    <>
                      <Edit3 className="w-4 h-4 text-orange-600" />
                      <span>تعديل نوع المكان الإعلاني (الكاتجري)</span>
                    </>
                  ) : (
                    <>
                      <FolderPlus className="w-4 h-4 text-orange-600" />
                      <span>إضافة كاتجري / نوع مكان إعلاني جديد</span>
                    </>
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => setIsCatFormOpen(false)}
                  className="text-slate-400 hover:text-slate-700"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">اسم الكاتجري / نوع المكان *</label>
                  <input
                    type="text"
                    value={catName}
                    onChange={(e) => setCatName(e.target.value)}
                    placeholder="مثال: واجهة زجاجية، شاشة ديجيتال..."
                    className="w-full border border-orange-200 rounded-lg p-2 bg-white font-bold text-slate-900"
                    required
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">المسمى التفصيلي بالعقود</label>
                  <input
                    type="text"
                    value={catFullTitle}
                    onChange={(e) => setCatFullTitle(e.target.value)}
                    placeholder="مثال: واجهة زجاجية رئيسية كاملة"
                    className="w-full border border-orange-200 rounded-lg p-2 bg-white"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">الأبعاد القياسية</label>
                  <input
                    type="text"
                    value={catDimensions}
                    onChange={(e) => setCatDimensions(e.target.value)}
                    placeholder="4.5م × 2.8م"
                    className="w-full border border-orange-200 rounded-lg p-2 bg-white font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">السعر الشهري الافتراضي (ج.م)</label>
                  <input
                    type="number"
                    value={catPrice}
                    onChange={(e) => setCatPrice(Number(e.target.value))}
                    className="w-full border border-orange-200 rounded-lg p-2 bg-white font-mono font-bold text-orange-950"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 items-start">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">وصف ومواصفات المكان الإعلاني</label>
                  <textarea
                    value={catDescription}
                    onChange={(e) => setCatDescription(e.target.value)}
                    rows={3}
                    placeholder="تفاصيل الرؤية والإضاءة والموقع داخل أو خارج الصيدلية..."
                    className="w-full border border-orange-200 rounded-lg p-2 bg-white"
                  />
                </div>

                {/* إضافة ومسح صور للكاتجري */}
                <div className="bg-white border border-orange-200 rounded-xl p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-700">صور الكاتجري (إضافة أو مسح صور):</span>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="file"
                        accept="image/*"
                        id="rentals-cat-form-photo"
                        onChange={(e) => handleCatPhotoUpload('form', e)}
                        className="hidden"
                      />
                      <label
                        htmlFor="rentals-cat-form-photo"
                        className="cursor-pointer inline-flex items-center gap-1 px-2.5 py-1 bg-orange-600 hover:bg-orange-700 text-white rounded-lg text-[11px] font-bold"
                      >
                        {uploadingCatId === 'form' ? (
                          <RefreshCw className="w-3 h-3 animate-spin" />
                        ) : (
                          <ImagePlus className="w-3 h-3" />
                        )}
                        <span>+ إضافة صورة</span>
                      </label>

                      {catPhotoUrl !== 'none' && (
                        <button
                          type="button"
                          onClick={() => {
                            setCatPhotoUrl('none');
                            setCatPhotosList([]);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 rounded-lg text-[11px] font-bold"
                        >
                          <ImageOff className="w-3 h-3" />
                          <span>مسح الصور</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {catPhotosList.length > 0 && (
                    <div className="flex items-center gap-2 overflow-x-auto pt-1">
                      {catPhotosList.map((pUrl, idx) => (
                        <div key={idx} className="relative shrink-0">
                          <img
                            src={pUrl}
                            alt=""
                            onClick={() => setCatPhotoUrl(pUrl)}
                            className={`w-14 h-14 rounded-lg object-cover cursor-pointer border-2 ${
                              catPhotoUrl === pUrl ? 'border-orange-600' : 'border-slate-200'
                            }`}
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const next = catPhotosList.filter(p => p !== pUrl);
                              setCatPhotosList(next);
                              if (catPhotoUrl === pUrl) {
                                setCatPhotoUrl(next[0] || 'none');
                              }
                            }}
                            className="absolute -top-1.5 -left-1.5 bg-red-600 text-white rounded-full p-0.5 shadow"
                            title="مسح هذه الصورة"
                          >
                            <X className="w-2.5 h-2.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-orange-200/60">
                <button
                  type="button"
                  onClick={() => setIsCatFormOpen(false)}
                  className="px-3 py-1.5 text-xs font-bold text-slate-600 bg-white border border-slate-200 rounded-lg"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs font-bold text-white bg-gradient-to-r from-orange-700 via-orange-600 to-amber-600 hover:from-orange-800 hover:to-amber-700 rounded-lg shadow-xs cursor-pointer"
                >
                  {editingCatId ? 'حفظ تعديلات النوع / الكاتجري' : '+ حفظ الكاتجري الجديد'}
                </button>
              </div>
            </form>
          )}

          {/* شبكة بطاقات الكاتجري الحالية */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {spaceCategories.map((cat) => {
              const slotsCount = branchSlots.filter(s => s.slotType === cat.name).length;
              const catPhotos = Array.isArray(cat.photos) ? cat.photos : [];
              const hasPhoto = Boolean(cat.defaultPhotoUrl && cat.defaultPhotoUrl !== 'none');

              return (
                <div
                  key={cat.id}
                  className="bg-slate-50/70 rounded-xl border border-orange-100 hover:border-orange-300 p-3.5 flex flex-col justify-between gap-3 transition-all shadow-2xs"
                >
                  <div className="space-y-2.5">
                    {/* صورة الكاتجري مع أزرار إضافة صورة ومسح صورة */}
                    <div className="relative h-32 rounded-xl overflow-hidden">
                      <PhotoRenderer
                        photoKey={cat.defaultPhotoUrl}
                        title={cat.name}
                        category={`${cat.defaultMonthlyPrice.toLocaleString('ar-EG')} ج.م / شهر`}
                        className="w-full h-32"
                      />

                      <div className="absolute top-2 left-2 flex items-center gap-1.5">
                        <input
                          type="file"
                          accept="image/*"
                          id={`rentals-cat-photo-${cat.id}`}
                          onChange={(e) => handleCatPhotoUpload(cat.id, e)}
                          className="hidden"
                        />
                        <label
                          htmlFor={`rentals-cat-photo-${cat.id}`}
                          className="cursor-pointer bg-black/75 hover:bg-black/90 text-white px-2.5 py-1 rounded-lg text-[10px] font-bold flex items-center gap-1 shadow-xs"
                          title="إضافة أو تغيير صورة هذا الكاتجري"
                        >
                          {uploadingCatId === cat.id ? (
                            <RefreshCw className="w-3 h-3 animate-spin text-amber-400" />
                          ) : (
                            <ImagePlus className="w-3 h-3 text-orange-400" />
                          )}
                          <span>+ إضافة صورة</span>
                        </label>

                        {hasPhoto && (
                          <button
                            type="button"
                            onClick={() => {
                              deleteSpaceCategoryPhoto(cat.id);
                              showNotice(`تم مسح الصورة من كاتجري "${cat.name}" ✓`);
                            }}
                            className="bg-red-600/90 hover:bg-red-700 text-white px-2 py-1 rounded-lg text-[10px] font-bold flex items-center gap-1 shadow-xs"
                            title="مسح صورة هذا الكاتجري"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>مسح الصورة</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* شريط مصغرات الصور الإضافية للكاتجري */}
                    {catPhotos.length > 0 && (
                      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                        {catPhotos.map((pUrl, i) => (
                          <div key={i} className="relative shrink-0">
                            <img
                              src={pUrl}
                              alt=""
                              onClick={() => updateSpaceCategory(cat.id, { defaultPhotoUrl: pUrl })}
                              className={`w-10 h-10 rounded-lg object-cover cursor-pointer border-2 ${
                                cat.defaultPhotoUrl === pUrl ? 'border-orange-600' : 'border-slate-200'
                              }`}
                            />
                            <button
                              type="button"
                              onClick={() => deleteSpaceCategoryPhoto(cat.id, pUrl)}
                              className="absolute -top-1 -left-1 bg-red-600 text-white rounded-full p-0.5 shadow"
                              title="مسح هذه الصورة"
                            >
                              <X className="w-2.5 h-2.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-extrabold text-slate-900 text-xs">{cat.name}</h3>
                        <span className="text-[10px] font-bold bg-orange-100/80 text-orange-950 px-2 py-0.5 rounded-full">
                          {slotsCount} مكان بالفروع
                        </span>
                      </div>
                      {cat.fullTitle && cat.fullTitle !== cat.name && (
                        <p className="text-[11px] text-slate-600 font-semibold mt-0.5">{cat.fullTitle}</p>
                      )}
                      <div className="flex items-center justify-between text-[11px] text-slate-500 mt-1">
                        <span>الأبعاد: <strong className="font-mono text-slate-700">{cat.defaultDimensions}</strong></span>
                        <span className="font-mono font-bold text-emerald-700">
                          {cat.defaultMonthlyPrice.toLocaleString('ar-EG')} ج.م/شهر
                        </span>
                      </div>
                      {cat.classPrices && Object.keys(cat.classPrices).length > 0 && (
                        <div className="mt-1.5 pt-1.5 border-t border-orange-100 flex flex-wrap gap-1">
                          {Object.entries(cat.classPrices).map(([clsName, clsPrice]) => (
                            <span
                              key={clsName}
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-[10px] font-mono text-orange-950"
                            >
                              <strong className="text-orange-700">{clsName}:</strong>
                              <span>{Number(clsPrice).toLocaleString('ar-EG')} ج.م</span>
                            </span>
                          ))}
                        </div>
                      )}
                      {cat.description && (
                        <p className="text-[10px] text-slate-500 line-clamp-1 mt-1">{cat.description}</p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2.5 border-t border-orange-100 text-xs">
                    <button
                      type="button"
                      onClick={() => openEditCategoryForm(cat)}
                      className="flex items-center gap-1 px-2.5 py-1 bg-white hover:bg-orange-50 text-orange-950 border border-orange-200 rounded-lg font-bold text-[11px] transition-colors cursor-pointer"
                    >
                      <Edit3 className="w-3 h-3 text-orange-600" />
                      <span>تعديل النوع / السعر</span>
                    </button>

                    {confirmDeleteCatId === cat.id ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            deleteSpaceCategory(cat.id);
                            setConfirmDeleteCatId(null);
                            showNotice(`تم مسح الكاتجري "${cat.name}" ✓`);
                          }}
                          className="px-2 py-1 bg-red-600 text-white rounded font-bold text-[10px]"
                        >
                          تأكيد المسح
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteCatId(null)}
                          className="px-2 py-1 bg-slate-200 text-slate-700 rounded font-bold text-[10px]"
                        >
                          إلغاء
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteCatId(cat.id)}
                        className="flex items-center gap-1 px-2 py-1 text-red-600 hover:bg-red-50 rounded-lg font-bold text-[11px] transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>مسح الكاتجري</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* شريط البحث والفلترة للعقود (الحالة + سنة الحجز + البحث) */}
      <div className="bg-white p-3 rounded-lg border border-slate-200 space-y-2.5">
        <div className="flex flex-col md:flex-row items-center justify-between gap-3">
          {/* أزرار الحالات ودورة الاعتماد من مرحلتين */}
          <div className="flex items-center gap-1.5 overflow-x-auto w-full md:w-auto pb-1 md:pb-0 scrollbar-none">
            <span className="text-xs font-semibold text-slate-500 shrink-0 ml-1">الحالة:</span>
            {[
              { id: 'all', label: 'الكل' },
              { id: 'pending_approval', label: 'بانتظار موافقة التسويق' },
              { id: 'preliminary_approved', label: 'موافقة مبدئية (بانتظار الإدارة العليا)' },
              { id: 'active', label: 'المعتمدة والنشطة' },
              { id: 'completed', label: 'المنتهية' }
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setFilterStatus(tab.id)}
                className={`px-2.5 py-1 text-xs rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filterStatus === tab.id
                    ? 'bg-slate-900 text-white font-medium'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* حقل البحث */}
          <div className="relative w-full md:w-72">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="بحث برقم العقد، اسم الشركة، أو الفرع..."
              className="w-full pr-8 pl-3 py-1.5 text-xs bg-white border border-slate-200 rounded focus:outline-none focus:ring-1 focus:ring-emerald-600"
            />
          </div>
        </div>

        {/* شريط تحديد سنة الحجز / التعاقد (2026 / 2027 / 2028) */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="font-bold text-slate-700 flex items-center gap-1 ml-1">
              <Calendar className="w-3.5 h-3.5 text-orange-600" />
              <span>سنة الحجز:</span>
            </span>
            <button
              type="button"
              onClick={() => setFilterYear('all')}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                filterYear === 'all'
                  ? 'bg-orange-700 text-white shadow-2xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-orange-50'
              }`}
            >
              كل السنوات ({scopedBookings.length})
            </button>
            {availableBookingYears.map((yr) => {
              const yrStr = String(yr);
              const yrCount = scopedBookings.filter(
                (b) => (b.startDate || '').startsWith(yrStr) || (b.endDate || '').startsWith(yrStr)
              ).length;
              return (
                <button
                  key={yr}
                  type="button"
                  onClick={() => setFilterYear(yrStr)}
                  className={`px-3 py-1 rounded-lg text-xs font-mono font-extrabold transition-colors cursor-pointer flex items-center gap-1.5 ${
                    filterYear === yrStr
                      ? 'bg-emerald-700 text-white shadow-2xs'
                      : yr === 2027
                      ? 'bg-amber-50 text-amber-900 border border-amber-300 hover:bg-amber-100'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  <span>{yr}</span>
                  <span
                    className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                      filterYear === yrStr
                        ? 'bg-white/20 text-white'
                        : 'bg-white text-slate-700 border border-slate-200'
                    }`}
                  >
                    {yrCount}
                  </span>
                </button>
              );
            })}
          </div>

          {filterYear !== 'all' && (
            <span className="text-[11px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg">
              عرض حجوزات وعقود سنة {filterYear} ({filteredBookings.length} عقد)
            </span>
          )}
        </div>
      </div>

      {/* جدول الحجوزات والعقود */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-right border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <th className="py-3 px-4">رقم العقد</th>
                <th className="py-3 px-4">الشركة المستأجرة</th>
                <th className="py-3 px-4">الفرع والموقع</th>
                <th className="py-3 px-4">نوع المكان الإعلاني (الكاتجري)</th>
                <th className="py-3 px-4">المساحة المصورة (التسكين)</th>
                <th className="py-3 px-4">مدة الإيجار</th>
                <th className="py-3 px-4">القيمة التعاقدية</th>
                <th className="py-3 px-4">المصدر</th>
                <th className="py-3 px-4">الحالة</th>
                <th className="py-3 px-4 text-center">الإجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredBookings.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-8 text-center text-slate-400">
                    لا توجد عقود مطابقة لمعايير البحث الحالية
                  </td>
                </tr>
              ) : (
                filteredBookings.map((booking) => (
                  <tr key={booking.id} className="hover:bg-slate-50/70 transition-colors">
                    
                    <td className="py-3 px-4 font-mono font-bold text-slate-800 whitespace-nowrap">
                      {booking.contractNumber}
                    </td>

                    <td className="py-3 px-4">
                      <span className="font-semibold text-slate-900 block">{booking.companyName}</span>
                      {booking.notes && (
                        <span className="text-[11px] text-slate-500 block truncate max-w-[200px]">
                          {booking.notes}
                        </span>
                      )}
                    </td>

                    <td className="py-3 px-4 font-medium text-slate-700 whitespace-nowrap">
                      {booking.branchName}
                    </td>

                    <td className="py-3 px-4 text-slate-700">
                      <div className="flex items-center gap-1.5">
                        {booking.spaceType.includes('واجهة') ? (
                          <Store className="w-3.5 h-3.5 text-orange-600 shrink-0" />
                        ) : (
                          <Layers className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        )}
                        <span className="font-semibold">{booking.spaceType}</span>
                      </div>
                    </td>

                    <td className="py-3 px-4 whitespace-nowrap">
                      {(() => {
                        const assignedSlot = branchSlots.find(s => s.assignedBookingId === booking.id);
                        if (assignedSlot) {
                          return (
                            <button
                              onClick={() => {
                                setOpenVisualizerWithCatManager(false);
                                setActiveVisualizerBranch(booking.branchId);
                              }}
                              className="text-right group"
                              title="عرض وتعديل تسكين المساحة المصورة بالفرع"
                            >
                              <span className="text-[11px] font-bold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-2 py-0.5 rounded flex items-center gap-1 transition-colors">
                                <Camera className="w-3 h-3 text-emerald-600 shrink-0" />
                                <span className="truncate max-w-[120px]">{assignedSlot.slotNumberOrName}</span>
                              </span>
                            </button>
                          );
                        }
                        return (
                          <button
                            onClick={() => {
                              setOpenVisualizerWithCatManager(false);
                              setActiveVisualizerBranch(booking.branchId);
                            }}
                            className="text-[10px] text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 px-2 py-0.5 rounded font-bold flex items-center gap-1 transition-colors"
                            title="تسكين هذا العقد على صورة واجهة أو رف بالفرع"
                          >
                            <Camera className="w-3 h-3 text-blue-600 shrink-0" />
                            <span>تسكين على صورة</span>
                          </button>
                        );
                      })()}
                    </td>

                    <td className="py-3 px-4 font-mono text-slate-600 whitespace-nowrap">
                      {booking.startDate} إلى {booking.endDate}
                    </td>

                    <td className="py-3 px-4 font-mono font-bold text-emerald-800 tabular-nums whitespace-nowrap">
                      {booking.agreedPrice.toLocaleString('ar-EG')} ج.م
                    </td>

                    <td className="py-3 px-4 whitespace-nowrap">
                      {booking.bookingSource === 'company_portal' ? (
                        <span className="text-[10px] text-blue-800 bg-blue-50 px-2 py-0.5 rounded font-medium border border-blue-200">
                          بوابة الشركات
                        </span>
                      ) : (
                        <span className="text-[10px] text-slate-700 bg-slate-100 px-2 py-0.5 rounded font-medium">
                          إدارة التسويق
                        </span>
                      )}
                    </td>

                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="space-y-1">
                        {getStatusBadge(booking.status)}
                        {booking.preliminaryApprovedBy && (
                          <div className="text-[10px] text-purple-800 font-semibold">
                            مبدئي: {booking.preliminaryApprovedBy}
                          </div>
                        )}
                        {booking.finalApprovedBy && (
                          <div className="text-[10px] text-emerald-800 font-bold">
                            نهائي: {booking.finalApprovedBy}
                          </div>
                        )}
                      </div>
                    </td>

                    <td className="py-3 px-4 text-center whitespace-nowrap">
                      <div className="flex items-center justify-center gap-1.5 flex-wrap">
                        {/* المرحلة الأولى: موافقة مبدئية من مدير إدارة التسويق */}
                        {booking.status === 'pending_approval' && canPreliminaryApprove && (
                          <button
                            onClick={() => {
                              preliminaryApproveBooking(booking.id);
                              showNotice(`تمت الموافقة المبدئية على العقد (${booking.contractNumber}) ورفعه لاعتماد الإدارة العليا ✓`);
                            }}
                            className="px-2.5 py-1 text-[11px] font-extrabold text-purple-900 bg-purple-100 hover:bg-purple-200 border border-purple-300 rounded-lg flex items-center gap-1 cursor-pointer"
                            title="الموافقة المبدئية ورفع الاتفاقية للإدارة العليا"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>موافقة مبدئية (مدير التسويق)</span>
                          </button>
                        )}

                        {/* المرحلة الثانية: الاعتماد النهائي من الإدارة العليا */}
                        {(booking.status === 'preliminary_approved' || booking.status === 'pending_approval' || booking.status === 'confirmed') && canFinalApprove && (
                          <button
                            onClick={() => {
                              finalApproveBooking(booking.id);
                              showNotice(`تم الاعتماد النهائي للعقد (${booking.contractNumber}) من الإدارة العليا وتفعيله ✓`);
                            }}
                            className="px-2.5 py-1 text-[11px] font-extrabold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg flex items-center gap-1 shadow-2xs cursor-pointer"
                            title="الاعتماد النهائي من الإدارة العليا"
                          >
                            <ShieldCheck className="w-3.5 h-3.5" />
                            <span>اعتماد نهائي (الإدارة العليا)</span>
                          </button>
                        )}

                        {canEditRentals && (
                          <>
                            <button
                              onClick={() => openEditBookingModal(booking)}
                              className="p-1 text-orange-700 hover:bg-orange-50 rounded transition-colors cursor-pointer"
                              title="تعديل نوع المكان الإعلاني أو بيانات وصورة العقد"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>

                            <button
                              onClick={() => deleteBooking(booking.id)}
                              className="p-1 text-slate-400 hover:text-red-600 rounded transition-colors cursor-pointer"
                              title="حذف السجل"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>

                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {slicePagination.bookings?.hasMore && (
          <div className="p-3 bg-slate-50 border-t border-slate-200 flex justify-center">
            <button
              type="button"
              disabled={slicePagination.bookings.loading}
              onClick={() => loadMoreSlice('bookings')}
              className="px-5 py-2 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 disabled:opacity-50 text-xs font-bold text-slate-700 shadow-2xs cursor-pointer"
            >
              {slicePagination.bookings.loading ? 'جاري التحميل...' : 'تحميل المزيد من العقود'}
            </button>
          </div>
        )}
      </div>

      {/* نافذة إضافة أو تعديل عقد / حجز مساحة إعلانية */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 max-w-lg w-full p-5 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900">
                {editingBooking ? `تعديل العقد (${editingBooking.contractNumber}) ونوع المكان الإعلاني` : 'إبرام عقد حجز مساحة إعلانية جديدة'}
              </h3>
              <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveBooking} className="mt-4 space-y-3.5 text-xs">
              
              {/* اختيار الفرع */}
              <div>
                <label className="font-semibold text-slate-700 block mb-1">الفرع المطلوب (من شبكة الـ 75):</label>
                <select
                  value={formBranchId}
                  onChange={(e) => setFormBranchId(e.target.value)}
                  className="w-full border border-slate-300 rounded p-2 bg-white focus:outline-none focus:ring-1 focus:ring-emerald-600"
                  required
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.code} - {b.name} ({b.governorate})
                    </option>
                  ))}
                </select>
              </div>

              {/* اختيار الشركة المستأجرة */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-semibold text-slate-700 block">الشركة المستأجرة / المعلن:</label>
                  <button
                    type="button"
                    onClick={() => {
                      setIsModalOpen(false);
                      setActiveTab('companies');
                    }}
                    className="text-[11px] font-bold text-orange-700 hover:text-orange-900 flex items-center gap-1 hover:underline"
                  >
                    <Plus className="w-3 h-3" />
                    <span>إضافة أو تعديل الشركات</span>
                  </button>
                </div>
                {companies.length > 0 ? (
                  <div className="space-y-2">
                    <select
                      value={formCompanyId || '__new__'}
                      onChange={(e) => setFormCompanyId(e.target.value)}
                      className="w-full border border-slate-300 rounded-lg p-2 bg-white focus:outline-none focus:ring-1 focus:ring-orange-500 font-semibold text-slate-900"
                      required
                    >
                      {companies.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                      <option value="__new__">+ إدخال اسم شركة جديدة مباشرة...</option>
                    </select>
                    {(!formCompanyId || formCompanyId === '__new__') && (
                      <input
                        type="text"
                        value={formCustomCompanyName}
                        onChange={(e) => setFormCustomCompanyName(e.target.value)}
                        placeholder="أدخل اسم الشركة المستأجرة الجديدة..."
                        className="w-full border border-orange-300 rounded-lg p-2 bg-orange-50/40 focus:outline-none focus:ring-1 focus:ring-orange-500 font-semibold text-slate-900"
                        required
                      />
                    )}
                  </div>
                ) : (
                  <input
                    type="text"
                    value={formCustomCompanyName}
                    onChange={(e) => setFormCustomCompanyName(e.target.value)}
                    placeholder="أدخل اسم الشركة المستأجرة..."
                    className="w-full border border-slate-300 rounded-lg p-2 bg-white focus:outline-none focus:ring-1 focus:ring-orange-500 font-semibold text-slate-900"
                    required
                  />
                )}
              </div>

              {/* نوع المساحة (ديناميكي من الكاتجري مع إمكانية إضافة كاتجري جديد) */}
              <div>
                <label className="font-semibold text-slate-700 block mb-1">نوع المساحة الإعلانية (الكاتجري):</label>
                <select
                  value={formSpaceType}
                  onChange={(e) => {
                    const val = e.target.value;
                    setFormSpaceType(val);
                    const matchedCat = spaceCategories.find(
                      c => c.fullTitle === val || c.name === val
                    );
                    if (matchedCat) {
                      setFormPrice(matchedCat.defaultMonthlyPrice);
                    }
                  }}
                  className="w-full border border-slate-300 rounded p-2 bg-white focus:outline-none focus:ring-1 focus:ring-emerald-600 font-bold text-slate-900"
                >
                  {spaceCategories.map((cat) => (
                    <option key={cat.id} value={cat.fullTitle || cat.name}>
                      {cat.fullTitle || cat.name} ({cat.defaultMonthlyPrice.toLocaleString('ar-EG')} ج.م)
                    </option>
                  ))}
                  {editingBooking &&
                    !spaceCategories.some(
                      c => (c.fullTitle || c.name) === editingBooking.spaceType
                    ) && (
                      <option value={editingBooking.spaceType}>{editingBooking.spaceType}</option>
                    )}
                  <option value="__new_cat__">+ إضافة كاتجري / نوع مساحة إعلانية جديد...</option>
                </select>

                {formSpaceType === '__new_cat__' && (
                  <input
                    type="text"
                    value={formCustomSpaceCategory}
                    onChange={(e) => setFormCustomSpaceCategory(e.target.value)}
                    placeholder="اكتب اسم نوع المكان الإعلاني / الكاتجري الجديد..."
                    className="mt-2 w-full border border-orange-300 rounded-lg p-2 bg-orange-50/40 font-bold text-slate-900"
                    required
                  />
                )}
              </div>

              {/* تحديد سنة الحجز والتواريخ */}
              <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="font-extrabold text-amber-950 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-orange-600" />
                    <span>سنة الحجز / التعاقد:</span>
                  </label>
                  <div className="flex flex-wrap items-center gap-1">
                    {[2026, 2027, 2028, 2029, 2030].map((yr) => {
                      const activeYr = Number((formStartDate || '').split('-')[0]) || 2026;
                      return (
                        <button
                          key={yr}
                          type="button"
                          onClick={() => applyFormBookingYear(yr)}
                          className={`px-2.5 py-1 rounded-lg font-mono font-extrabold text-[11px] transition-colors cursor-pointer ${
                            activeYr === yr
                              ? 'bg-orange-700 text-white shadow-2xs'
                              : 'bg-white text-slate-800 border border-amber-300 hover:bg-amber-100'
                          }`}
                        >
                          {yr}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">تاريخ البدء:</label>
                    <input
                      type="date"
                      value={formStartDate}
                      onChange={(e) => {
                        setFormStartDate(e.target.value);
                        if (formEndDate < e.target.value) setFormEndDate(e.target.value);
                      }}
                      className="w-full border border-slate-300 bg-white rounded-lg p-1.5 focus:outline-none font-mono font-bold"
                      required
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">تاريخ الانتهاء:</label>
                    <input
                      type="date"
                      value={formEndDate}
                      min={formStartDate}
                      onChange={(e) => setFormEndDate(e.target.value)}
                      className="w-full border border-slate-300 bg-white rounded-lg p-1.5 focus:outline-none font-mono font-bold"
                      required
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="text-[10px] font-bold text-slate-600">اختيار سريع للمدة:</span>
                  {[
                    { label: 'شهر', m: 1 },
                    { label: '3 أشهر', m: 3 },
                    { label: '6 أشهر', m: 6 },
                    { label: `سنة كاملة (${(formStartDate || '2027').split('-')[0]})`, m: 12 }
                  ].map((opt) => (
                    <button
                      key={opt.m}
                      type="button"
                      onClick={() => applyFormQuickDuration(opt.m)}
                      className="px-2 py-0.5 rounded bg-white border border-amber-300 hover:bg-amber-100 text-amber-950 font-bold text-[10px] cursor-pointer"
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* القيمة المالية */}
              <div>
                <label className="font-semibold text-slate-700 block mb-1">القيمة الإجمالية المتفق عليها (ج.م):</label>
                <input
                  type="number"
                  value={formPrice}
                  onChange={(e) => setFormPrice(Number(e.target.value))}
                  className="w-full border border-slate-300 rounded p-2 font-mono font-bold text-emerald-800 focus:outline-none focus:ring-1 focus:ring-emerald-600"
                  required
                />
              </div>

              {/* إرفاق أو مسح صورة التصميم الإعلاني */}
              <div>
                <label className="font-semibold text-slate-700 block mb-1">صورة التصميم الإعلاني أو العقد (إضافة أو مسح):</label>
                <div className="border border-slate-200 rounded p-2.5 bg-slate-50 text-center space-y-2">
                  <div className="flex items-center justify-center gap-2">
                    <input
                      type="file"
                      accept="image/*"
                      id="rental-artwork-upload"
                      onChange={handleArtworkUpload}
                      className="hidden"
                    />
                    <label htmlFor="rental-artwork-upload" className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1 bg-white border border-slate-300 hover:bg-slate-100 rounded font-bold text-slate-700">
                      {isUploadingArtwork ? (
                        <>
                          <RefreshCw className="w-3.5 h-3.5 text-emerald-600 animate-spin" />
                          <span>جاري رفع الصورة...</span>
                        </>
                      ) : (
                        <>
                          <Upload className="w-3.5 h-3.5 text-emerald-700" />
                          <span>{formArtworkUrl ? 'تغيير الصورة المرفقة' : '+ إضافة / رفع صورة'}</span>
                        </>
                      )}
                    </label>

                    {formArtworkUrl && (
                      <button
                        type="button"
                        onClick={() => setFormArtworkUrl('')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 rounded font-bold"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>مسح الصورة</span>
                      </button>
                    )}
                  </div>

                  {formArtworkUrl && (
                    <div className="pt-1">
                      <img src={formArtworkUrl} alt="معاينة التصميم" className="h-20 w-auto mx-auto rounded object-cover border border-emerald-300" />
                    </div>
                  )}
                </div>
              </div>

              {/* ملاحظات */}
              <div>
                <label className="font-semibold text-slate-700 block mb-1">ملاحظات العقد والتصميم:</label>
                <textarea
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="مواصفات المواد الإعلانية أو تفاصيل خاصة بالحملة..."
                  rows={2}
                  className="w-full border border-slate-300 rounded p-2 focus:outline-none focus:ring-1 focus:ring-emerald-600"
                />
              </div>

              {/* الأزرار */}
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={isUploadingArtwork}
                  className="px-4 py-1.5 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 rounded shadow-xs cursor-pointer"
                >
                  {isUploadingArtwork ? 'انتظر رفع الصورة...' : editingBooking ? 'حفظ تعديلات العقد' : 'تأكيد وحفظ العقد'}
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

      {/* نافذة استوديو تصوير وتسكين المساحات */}
      {activeVisualizerBranch && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
          <div className="bg-slate-50 rounded-xl shadow-2xl border border-slate-300 max-w-6xl w-full max-h-[92vh] overflow-y-auto p-4 sm:p-6">
            <BranchSpaceVisualizer 
              branchId={activeVisualizerBranch} 
              initialOpenCategoryManager={openVisualizerWithCatManager}
              onClose={() => setActiveVisualizerBranch(null)} 
            />
          </div>
        </div>
      )}

      {toastMsg && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-slate-950 text-white px-5 py-3 rounded-2xl shadow-2xl border border-orange-500/40 flex items-center gap-3 text-xs font-bold">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

    </div>
  );
};
