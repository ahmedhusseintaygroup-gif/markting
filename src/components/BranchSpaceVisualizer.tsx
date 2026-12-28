import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { BranchSpaceSlot, AdSpaceCategoryItem } from '../types';
import { PhotoRenderer } from './PhotoRenderer';
import { PhotoEditorModal } from './PhotoEditorModal';
import { extractBranchCodeFromId } from '../lib/supabase';
import { 
  Camera, 
  Upload, 
  CheckCircle2, 
  Layers, 
  Store, 
  Building2, 
  Plus, 
  X, 
  Calendar, 
  DollarSign, 
  Link, 
  Unlink, 
  Check, 
  AlertCircle,
  Clock,
  Sparkles,
  Maximize2,
  MapPin,
  ShieldCheck,
  FileText,
  User,
  Phone,
  Trash2,
  RefreshCw,
  Edit3,
  FolderPlus,
  ImagePlus,
  ImageOff,
  Settings2,
  Tag
} from 'lucide-react';

interface BranchSpaceVisualizerProps {
  branchId?: string;
  onClose?: () => void;
  initialOpenCategoryManager?: boolean;
}

export const BranchSpaceVisualizer: React.FC<BranchSpaceVisualizerProps> = ({ 
  branchId: initialBranchId,
  onClose,
  initialOpenCategoryManager = false
}) => {
  const { 
    branches, 
    branchSlots, 
    spaceCategories,
    bookings, 
    companies,
    addCompany,
    addBooking,
    addBranchSlot, 
    updateBranchSlot,
    updateBranchSlotPhoto, 
    deleteBranchSlotPhoto,
    assignContractToSlot, 
    unassignContractFromSlot,
    deleteBranchSlot,
    initializeBranchSlots,
    addSpaceCategory,
    updateSpaceCategory,
    deleteSpaceCategory,
    addSpaceCategoryPhoto,
    deleteSpaceCategoryPhoto,
    uploadPhoto,
    syncAllToSupabase,
    isSyncingToCloud,
    currentUser
  } = useApp();

  const isBranchUser = currentUser?.role === 'branch_user';
  const canManageSpaces = !isBranchUser;

  const [selectedBranchId, setSelectedBranchId] = useState<string>(
    (isBranchUser && currentUser?.branchId) ? currentUser.branchId : (initialBranchId || branches[0]?.id || '')
  );
  const [uploadingSlotId, setUploadingSlotId] = useState<string | null>(null);
  const [uploadStatusMsg, setUploadStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    if (branches.length === 0) return;
    const exists = branches.some(b => b.id === selectedBranchId);
    if (!exists) {
      const code = extractBranchCodeFromId(selectedBranchId);
      const byCode = code ? branches.find(b => b.code.toUpperCase() === code.toUpperCase()) : null;
      setSelectedBranchId(byCode ? byCode.id : branches[0].id);
    }
  }, [branches, selectedBranchId]);

  useEffect(() => {
    if (initialBranchId && branches.length > 0) {
      const exists = branches.some(b => b.id === initialBranchId);
      if (exists) {
        setSelectedBranchId(initialBranchId);
      } else {
        const code = extractBranchCodeFromId(initialBranchId);
        const byCode = code ? branches.find(b => b.code.toUpperCase() === code.toUpperCase()) : null;
        if (byCode) setSelectedBranchId(byCode.id);
      }
    }
  }, [initialBranchId, branches]);

  const [activeSlotTypeFilter, setActiveSlotTypeFilter] = useState<string>('all');
  const [assigningSlot, setAssigningSlot] = useState<BranchSpaceSlot | null>(null);
  const [assignmentMode, setAssignmentMode] = useState<'existing' | 'new'>('existing');
  const [selectedBookingId, setSelectedBookingId] = useState<string>('');
  const [isAddSlotModalOpen, setIsAddSlotModalOpen] = useState(false);
  const [editingSlot, setEditingSlot] = useState<BranchSpaceSlot | null>(null);
  const [isCategoryManagerOpen, setIsCategoryManagerOpen] = useState<boolean>(initialOpenCategoryManager);
  const [lightboxPhoto, setLightboxPhoto] = useState<{
    url: string;
    title: string;
    category?: string;
    slotId?: string;
    gallery?: string[];
  } | null>(null);

  // حقول إضافة مساحة جديدة مصورة بالفرع
  const [newSlotType, setNewSlotType] = useState<string>(spaceCategories[0]?.name || 'واجهة زجاجية');
  const [newSlotCustomCategory, setNewSlotCustomCategory] = useState<string>('');
  const [newSlotName, setNewSlotName] = useState('');
  const [newSlotDimensions, setNewSlotDimensions] = useState('4.5م × 2.8م');
  const [newSlotPrice, setNewSlotPrice] = useState(25000);
  const [newSlotPhoto, setNewSlotPhoto] = useState<string>('facade');
  const [newSlotPhotosList, setNewSlotPhotosList] = useState<string[]>([]);
  const [newSlotNotes, setNewSlotNotes] = useState('');

  // حقول تعديل مساحة إعلانية قائمة بالفرع
  const [editSlotType, setEditSlotType] = useState<string>('');
  const [editSlotCustomCategory, setEditSlotCustomCategory] = useState<string>('');
  const [editSlotName, setEditSlotName] = useState<string>('');
  const [editSlotDimensions, setEditSlotDimensions] = useState<string>('');
  const [editSlotPrice, setEditSlotPrice] = useState<number>(15000);
  const [editSlotNotes, setEditSlotNotes] = useState<string>('');
  const [editSlotPhotoUrl, setEditSlotPhotoUrl] = useState<string>('facade');
  const [editSlotPhotos, setEditSlotPhotos] = useState<string[]>([]);

  // حقول إدارة وتعديل الكاتجري (أنواع الأماكن الإعلانية)
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [catFormName, setCatFormName] = useState<string>('');
  const [catFormFullTitle, setCatFormFullTitle] = useState<string>('');
  const [catFormDimensions, setCatFormDimensions] = useState<string>('3.0م × 2.0م');
  const [catFormPrice, setCatFormPrice] = useState<number>(15000);
  const [catFormDescription, setCatFormDescription] = useState<string>('');
  const [catFormPhotoUrl, setCatFormPhotoUrl] = useState<string>('facade');
  const [catFormPhotos, setCatFormPhotos] = useState<string[]>([]);
  const [confirmDeleteCatId, setConfirmDeleteCatId] = useState<string | null>(null);

  // حقول التسكين الفوري الجديد
  const [instantCompanyId, setInstantCompanyId] = useState(companies[0]?.id || '__new__');
  const [instantCustomCompanyName, setInstantCustomCompanyName] = useState('');
  const [instantStartDate, setInstantStartDate] = useState(new Date().toISOString().split('T')[0]);
  const [instantEndDate, setInstantEndDate] = useState(() => {
    const d = new Date();
    d.setMonth(d.getMonth() + 1);
    return d.toISOString().split('T')[0];
  });
  const [instantPrice, setInstantPrice] = useState(25000);
  const [instantNotes, setInstantNotes] = useState('');

  const currentBranch = branches.find(b => b.id === selectedBranchId) || branches[0];

  // تصفية المساحات المصورة الخاصة بهذا الفرع
  const allSlotsForCurrentBranch = branchSlots.filter(
    s => s.branchId === currentBranch?.id || s.branchId === selectedBranchId
  );

  const currentBranchSlots = allSlotsForCurrentBranch.filter(s => {
    const matchType = activeSlotTypeFilter === 'all' || s.slotType === activeSlotTypeFilter;
    return matchType;
  });

  // كافة أنواع الأماكن الإعلانية المتاحة (من الكاتجري + أي نوع مسجل في المساحات)
  const availableCategoryNames = Array.from(
    new Set([
      ...spaceCategories.map(c => c.name),
      ...allSlotsForCurrentBranch.map(s => s.slotType)
    ])
  ).filter(Boolean);

  // العقود التابعة لهذا الفرع أو المتاحة للتسكين
  const availableBookingsForBranch = bookings.filter(b => 
    (b.branchId === currentBranch?.id || b.branchId === selectedBranchId || b.status === 'active' || b.status === 'confirmed')
  );

  const showToast = (msg: string) => {
    setUploadStatusMsg(msg);
    setTimeout(() => setUploadStatusMsg(null), 4000);
  };

  // رفع صورة مباشرة إلى Supabase Storage لمساحة محددة
  const handleSlotPhotoUpload = async (slotId: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingSlotId(slotId);
    try {
      const res = await uploadPhoto(file, 'slots');
      updateBranchSlotPhoto(slotId, res.url);
      showToast(
        res.isCloudStorage
          ? 'تم رفع وإضافة الصورة مباشرة إلى سحابة Supabase Storage وتحديث المساحة بنجاح!'
          : 'تم ضغط وحفظ الصورة الحية للمساحة بنجاح!'
      );
    } finally {
      setUploadingSlotId(null);
    }
  };

  // مسح صورة من مساحة إعلانية بالفرع
  const handleDeleteSlotPhoto = (slotId: string, photoToRemove?: string) => {
    deleteBranchSlotPhoto(slotId, photoToRemove);
    showToast('تم مسح الصورة من المكان الإعلاني بنجاح ✓');
  };

  // رفع صورة للمساحة الجديدة المراد إضافتها
  const handleNewSlotPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingSlotId('new-slot');
    try {
      const res = await uploadPhoto(file, 'slots');
      setNewSlotPhoto(res.url);
      setNewSlotPhotosList(prev => [res.url, ...prev.filter(p => p !== res.url)]);
      showToast('تم رفع وتجهيز صورة المكان الإعلاني الجديد بنجاح!');
    } finally {
      setUploadingSlotId(null);
    }
  };

  // رفع صورة داخل نافذة تعديل المكان الإعلاني
  const handleEditSlotPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingSlotId('edit-slot');
    try {
      const res = await uploadPhoto(file, 'slots');
      setEditSlotPhotoUrl(res.url);
      setEditSlotPhotos(prev => [res.url, ...prev.filter(p => p !== res.url)]);
      showToast('تم رفع وإضافة الصورة للمكان الإعلاني بنجاح!');
    } finally {
      setUploadingSlotId(null);
    }
  };

  // رفع صورة للكاتجري (في نموذج الإضافة/التعديل أو مباشرة لبطاقة كاتجري)
  const handleCategoryPhotoUpload = async (targetCategoryId: string | 'form', e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingSlotId(`cat-${targetCategoryId}`);
    try {
      const res = await uploadPhoto(file, 'slots');
      if (targetCategoryId === 'form') {
        setCatFormPhotoUrl(res.url);
        setCatFormPhotos(prev => [res.url, ...prev.filter(p => p !== res.url)]);
      } else {
        addSpaceCategoryPhoto(targetCategoryId, res.url);
      }
      showToast('تم رفع وحفظ صورة الكاتجري في قاعدة البيانات بنجاح!');
    } finally {
      setUploadingSlotId(null);
    }
  };

  // فتح نافذة تعديل مساحة إعلانية بالفرع
  const openEditSlotModal = (slot: BranchSpaceSlot) => {
    setEditingSlot(slot);
    setEditSlotType(slot.slotType);
    setEditSlotCustomCategory('');
    setEditSlotName(slot.slotNumberOrName);
    setEditSlotDimensions(slot.dimensions);
    setEditSlotPrice(slot.monthlyPrice);
    setEditSlotNotes(slot.notes || '');
    setEditSlotPhotoUrl(slot.photoUrl || 'none');
    const existingList = Array.isArray(slot.photos) ? [...slot.photos] : [];
    if (
      slot.photoUrl &&
      (slot.photoUrl.startsWith('http') || slot.photoUrl.startsWith('data:image')) &&
      !existingList.includes(slot.photoUrl)
    ) {
      existingList.unshift(slot.photoUrl);
    }
    setEditSlotPhotos(existingList);
  };

  const handleSaveEditSlot = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSlot) return;

    let finalType = editSlotType;
    if (editSlotType === '__new_cat__' && editSlotCustomCategory.trim()) {
      finalType = editSlotCustomCategory.trim();
      if (!spaceCategories.some(c => c.name === finalType)) {
        addSpaceCategory({
          name: finalType,
          fullTitle: finalType,
          defaultDimensions: editSlotDimensions || '3.0م × 2.0م',
          defaultMonthlyPrice: Number(editSlotPrice) || 15000,
          description: `كاتجري مخصص: ${finalType}`,
          defaultPhotoUrl: editSlotPhotoUrl || 'facade',
          photos: editSlotPhotos
        });
      }
    }

    updateBranchSlot(editingSlot.id, {
      slotType: finalType,
      slotNumberOrName: editSlotName.trim() || editingSlot.slotNumberOrName,
      dimensions: editSlotDimensions.trim() || editingSlot.dimensions,
      monthlyPrice: Number(editSlotPrice) || editingSlot.monthlyPrice,
      notes: editSlotNotes,
      photoUrl: editSlotPhotoUrl,
      photos: editSlotPhotos
    });

    showToast(`تم حفظ تعديلات المكان الإعلاني "${editSlotName}" ونوعه وصوره بنجاح!`);
    setEditingSlot(null);
  };

  // بدء تعديل كاتجري موجود
  const startEditingCategory = (cat: AdSpaceCategoryItem) => {
    setEditingCategoryId(cat.id);
    setCatFormName(cat.name);
    setCatFormFullTitle(cat.fullTitle || cat.name);
    setCatFormDimensions(cat.defaultDimensions);
    setCatFormPrice(cat.defaultMonthlyPrice);
    setCatFormDescription(cat.description || '');
    setCatFormPhotoUrl(cat.defaultPhotoUrl || 'facade');
    const list = Array.isArray(cat.photos) ? [...cat.photos] : [];
    if (
      cat.defaultPhotoUrl &&
      (cat.defaultPhotoUrl.startsWith('http') || cat.defaultPhotoUrl.startsWith('data:image')) &&
      !list.includes(cat.defaultPhotoUrl)
    ) {
      list.unshift(cat.defaultPhotoUrl);
    }
    setCatFormPhotos(list);
  };

  const resetCategoryForm = () => {
    setEditingCategoryId(null);
    setCatFormName('');
    setCatFormFullTitle('');
    setCatFormDimensions('3.0م × 2.0م');
    setCatFormPrice(15000);
    setCatFormDescription('');
    setCatFormPhotoUrl('facade');
    setCatFormPhotos([]);
  };

  const handleSaveCategoryForm = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = catFormName.trim();
    if (!trimmedName) return;

    if (editingCategoryId) {
      const oldCat = spaceCategories.find(c => c.id === editingCategoryId);
      updateSpaceCategory(
        editingCategoryId,
        {
          name: trimmedName,
          fullTitle: catFormFullTitle.trim() || trimmedName,
          defaultDimensions: catFormDimensions.trim() || '3.0م × 2.0م',
          defaultMonthlyPrice: Number(catFormPrice) || 15000,
          description: catFormDescription.trim(),
          defaultPhotoUrl: catFormPhotoUrl,
          photos: catFormPhotos
        },
        oldCat?.name
      );
      if (oldCat && activeSlotTypeFilter === oldCat.name) {
        setActiveSlotTypeFilter(trimmedName);
      }
      showToast(`تم تعديل وحفظ الكاتجري "${trimmedName}" بنجاح ✓`);
    } else {
      addSpaceCategory({
        name: trimmedName,
        fullTitle: catFormFullTitle.trim() || trimmedName,
        defaultDimensions: catFormDimensions.trim() || '3.0م × 2.0م',
        defaultMonthlyPrice: Number(catFormPrice) || 15000,
        description: catFormDescription.trim(),
        defaultPhotoUrl: catFormPhotoUrl,
        photos: catFormPhotos
      });
      showToast(`تم إضافة الكاتجري الجديد "${trimmedName}" بنجاح ✓`);
    }
    resetCategoryForm();
  };

  const handleConfirmAssignment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!assigningSlot || !currentBranch) return;

    if (assignmentMode === 'existing') {
      if (!selectedBookingId) return;
      assignContractToSlot(assigningSlot.id, selectedBookingId);
      showToast('تم تسكين العقد وحفظه في قاعدة بيانات Supabase بنجاح!');
    } else {
      let company = companies.find(c => c.id === instantCompanyId);
      if (!company || instantCompanyId === '__new__') {
        const compName = instantCustomCompanyName.trim() || 'شركة رعاية معتمدة';
        company = addCompany({
          name: compName,
          brandCategory: 'مستحضرات تجميل وعناية',
          contactPerson: 'مسؤول التعاقدات',
          phone: '01000000000',
          email: 'partner@taygroup.com',
          logoColor: 'orange'
        });
      }

      const createdBooking = addBooking({
        companyId: company.id,
        companyName: company.name,
        branchId: currentBranch.id,
        branchName: currentBranch.name,
        spaceId: assigningSlot.id,
        spaceType: assigningSlot.slotType,
        startDate: instantStartDate,
        endDate: instantEndDate,
        agreedPrice: Number(instantPrice),
        status: 'active',
        bookingSource: 'marketing_office',
        notes: instantNotes || `تسكين فوري على ${assigningSlot.slotNumberOrName}`
      });

      assignContractToSlot(assigningSlot.id, createdBooking);
      showToast(`تم إنشاء العقد وتسكينه للشركة "${company.name}" وحفظه في Supabase!`);
    }

    setAssigningSlot(null);
    setSelectedBookingId('');
    setInstantCustomCompanyName('');
    setInstantNotes('');
  };

  const openAddSlotModal = () => {
    const firstCat = spaceCategories[0];
    setNewSlotType(firstCat ? firstCat.name : 'واجهة زجاجية');
    setNewSlotCustomCategory('');
    setNewSlotName('');
    setNewSlotDimensions(firstCat ? firstCat.defaultDimensions : '4.5م × 2.8م');
    setNewSlotPrice(firstCat ? firstCat.defaultMonthlyPrice : 25000);
    setNewSlotPhoto(firstCat ? firstCat.defaultPhotoUrl : 'facade');
    setNewSlotPhotosList([]);
    setNewSlotNotes('');
    setIsAddSlotModalOpen(true);
  };

  const handleCreateNewSlot = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSlotName || uploadingSlotId === 'new-slot') return;

    let finalCategory = newSlotType;
    if (newSlotType === '__new_cat__' && newSlotCustomCategory.trim()) {
      finalCategory = newSlotCustomCategory.trim();
      if (!spaceCategories.some(c => c.name === finalCategory)) {
        addSpaceCategory({
          name: finalCategory,
          fullTitle: finalCategory,
          defaultDimensions: newSlotDimensions || '3.0م × 2.0م',
          defaultMonthlyPrice: Number(newSlotPrice) || 15000,
          description: `كاتجري مخصص: ${finalCategory}`,
          defaultPhotoUrl: newSlotPhoto || 'facade',
          photos: newSlotPhotosList
        });
      }
    }

    addBranchSlot({
      branchId: selectedBranchId,
      slotType: finalCategory,
      slotNumberOrName: newSlotName,
      photoUrl: newSlotPhoto,
      photos: newSlotPhotosList.length > 0 ? newSlotPhotosList : undefined,
      dimensions: newSlotDimensions,
      monthlyPrice: Number(newSlotPrice),
      status: 'vacant',
      notes: newSlotNotes
    });

    showToast(`تم حفظ المساحة "${newSlotName}" (${finalCategory}) وصورتها في قاعدة بيانات Supabase بنجاح!`);
    setIsAddSlotModalOpen(false);
    setNewSlotName('');
    setNewSlotNotes('');
    setNewSlotPhoto('facade');
    setNewSlotPhotosList([]);
  };

  // إحصائيات الفرع الحالي
  const totalSlotsCount = currentBranchSlots.length;
  const occupiedSlotsCount = currentBranchSlots.filter(s => s.status === 'occupied').length;
  const vacantSlotsCount = totalSlotsCount - occupiedSlotsCount;
  const totalAllocatedRevenue = currentBranchSlots
    .filter(s => s.status === 'occupied')
    .reduce((sum, s) => sum + s.monthlyPrice, 0);

  if (!currentBranch) return null;

  return (
    <div className="space-y-5">
      
      {/* رأس استوديو تصوير وتسكين المساحات */}
      <div className="bg-white p-5 rounded-2xl border border-orange-100 shadow-sm space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="bg-orange-50/80 p-2 rounded-xl border border-orange-200/80 shadow-xs shrink-0 hidden sm:flex items-center justify-center">
              <img 
                src="/assets/aistudio/Picture1_1deccf98.png" 
                alt="طاي جروب - د/ أسامة الطيبي" 
                className="h-12 w-auto max-w-[56px] object-contain"
              />
            </div>
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="bg-orange-50 text-orange-950 border border-orange-200 text-[11px] font-extrabold px-2.5 py-0.5 rounded-full flex items-center gap-1 shadow-xs">
                  <Camera className="w-3.5 h-3.5 text-orange-600" />
                  <span>إدارة الواجهات وأنواع الأماكن الإعلانية والصور</span>
                </span>
                <span className="text-xs text-orange-900 font-mono font-bold bg-orange-50 px-2 py-0.5 rounded">
                  {currentBranch.code}
                </span>
              </div>
              <h2 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
                <span>{currentBranch.name}</span>
                <span className="text-xs font-bold px-2 py-0.5 rounded bg-amber-50 text-amber-900 border border-amber-200">
                  {currentBranch.governorate} · {currentBranch.district}
                </span>
              </h2>
              <p className="text-xs text-slate-600 mt-1 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-orange-500 shrink-0" />
                <span>{currentBranch.address}</span>
              </p>
            </div>
          </div>

          {/* اختيار الفرع السريع وأزرار إضافة مساحة وإدارة الكاتجري */}
          <div className="flex flex-wrap items-stretch sm:items-center gap-2">
            {canManageSpaces && (
              <>
                <div className="text-xs w-full sm:w-auto">
                  <label className="text-[11px] font-bold text-slate-700 block mb-1">
                    التبديل بين الفروع الـ 75:
                  </label>
                  <select
                    value={selectedBranchId}
                    onChange={(e) => setSelectedBranchId(e.target.value)}
                    className="border border-orange-200 rounded-xl px-3 py-1.5 font-bold text-slate-900 bg-orange-50/30 focus:outline-none focus:ring-2 focus:ring-orange-500 w-full sm:w-[250px]"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.code} - {b.name} ({b.governorate})
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() => setIsCategoryManagerOpen(prev => !prev)}
                  className={`self-end sm:self-auto mt-auto flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl transition-all border shadow-xs cursor-pointer ${
                    isCategoryManagerOpen
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-amber-50 text-orange-950 border-orange-200 hover:bg-orange-100'
                  }`}
                >
                  <Settings2 className="w-4 h-4 text-orange-600" />
                  <span>إدارة وتعديل الكاتجري والأنواع ({spaceCategories.length})</span>
                </button>

                <button
                  type="button"
                  onClick={openAddSlotModal}
                  className="self-end sm:self-auto mt-auto flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-gradient-to-r from-orange-700 via-orange-600 to-amber-600 hover:from-orange-800 hover:via-orange-700 hover:to-amber-700 rounded-xl transition-all shadow-sm cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>+ إضافة وتصوير مكان إعلاني</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={async () => {
                const res = await syncAllToSupabase();
                showToast(res.message);
              }}
              disabled={isSyncingToCloud}
              className="self-end sm:self-auto mt-auto flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 rounded-xl transition-all shadow-sm cursor-pointer"
              title="حفظ ومزامنة الصور المضافة إلى قاعدة بيانات Supabase"
            >
              {isSyncingToCloud ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
              <span>{isSyncingToCloud ? 'جاري الحفظ...' : 'حفظ الصور المضافة'}</span>
            </button>

            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="text-slate-400 hover:text-slate-700 p-1 self-start sm:self-center"
                title="إغلاق"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>

        {/* تفاصيل الفرع الرسمية والتراخيص */}
        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-y-2 gap-x-6 text-xs text-slate-600">
          <div className="flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>رقم الترخيص الصيدلي:</span>
            <strong className="font-mono text-slate-900 font-bold">
              #{currentBranch.licenseNumber || 'ساري معتمد'}
            </strong>
          </div>

          <div className="flex items-center gap-1.5">
            <FileText className="w-4 h-4 text-blue-600" />
            <span>الكود المكاني (GLN):</span>
            <strong className="font-mono text-slate-900 font-bold">
              {currentBranch.glnCode || '6221388000000'}
            </strong>
          </div>

          <div className="flex items-center gap-1.5">
            <User className="w-4 h-4 text-slate-400" />
            <span>الصيدلي المسؤول:</span>
            <span className="font-semibold text-slate-800">
              {currentBranch.pharmacistInCharge || currentBranch.managerName}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <Phone className="w-4 h-4 text-slate-400" />
            <span>الهاتف:</span>
            <span className="font-mono text-slate-700" dir="ltr">
              {currentBranch.phone}
            </span>
          </div>
        </div>
      </div>

      {/* لوحة إدارة وتعديل أنواع الأماكن الإعلانية (الكاتجري) وإضافة ومسح صورها */}
      {isCategoryManagerOpen && (
        <div className="bg-white rounded-2xl border-2 border-orange-200 shadow-md p-5 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-orange-100">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                <Tag className="w-4 h-4 text-orange-600" />
                <span>إدارة وتعديل أنواع الأماكن الإعلانية (الكاتجري) وصورها</span>
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                يمكنك إضافة كاتجري إعلاني جديد، تعديل اسم وسعر وأبعاد أي نوع مكان إعلاني، أو إضافة ومسح صور الكاتجري
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsCategoryManagerOpen(false)}
              className="text-xs font-bold text-slate-500 hover:text-slate-800 flex items-center gap-1 self-end sm:self-auto"
            >
              <X className="w-4 h-4" />
              <span>إغلاق لوحة الكاتجري</span>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* نموذج إضافة أو تعديل كاتجري */}
            <form
              onSubmit={handleSaveCategoryForm}
              className="lg:col-span-5 bg-orange-50/50 border border-orange-200 rounded-xl p-4 space-y-3 text-xs self-start"
            >
              <div className="flex items-center justify-between pb-2 border-b border-orange-200/70">
                <span className="font-extrabold text-orange-950 text-xs flex items-center gap-1.5">
                  {editingCategoryId ? (
                    <>
                      <Edit3 className="w-3.5 h-3.5 text-orange-600" />
                      <span>تعديل الكاتجري / نوع المكان الإعلاني</span>
                    </>
                  ) : (
                    <>
                      <FolderPlus className="w-3.5 h-3.5 text-orange-600" />
                      <span>+ إضافة كاتجري (نوع مكان إعلاني جديد)</span>
                    </>
                  )}
                </span>
                {editingCategoryId && (
                  <button
                    type="button"
                    onClick={resetCategoryForm}
                    className="text-[11px] font-bold text-orange-700 hover:underline"
                  >
                    + تبديل لإضافة كاتجري جديد
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">اسم الكاتجري / النوع المختصر *</label>
                  <input
                    type="text"
                    value={catFormName}
                    onChange={(e) => setCatFormName(e.target.value)}
                    placeholder="مثال: شاشة ديجيتال، واجهة زجاجية..."
                    className="w-full border border-orange-200 rounded-lg p-2 bg-white font-bold text-slate-900 focus:outline-none focus:ring-1 focus:ring-orange-500"
                    required
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">المسمى التفصيلي بالعقود</label>
                  <input
                    type="text"
                    value={catFormFullTitle}
                    onChange={(e) => setCatFormFullTitle(e.target.value)}
                    placeholder="مثال: شاشة عرض ديجيتال رئيسية بالمدخل"
                    className="w-full border border-orange-200 rounded-lg p-2 bg-white text-slate-800 focus:outline-none focus:ring-1 focus:ring-orange-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">الأبعاد الافتراضية</label>
                  <input
                    type="text"
                    value={catFormDimensions}
                    onChange={(e) => setCatFormDimensions(e.target.value)}
                    placeholder="مثال: 4.5م × 2.8م"
                    className="w-full border border-orange-200 rounded-lg p-2 bg-white font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">السعر الشهري الافتراضي (ج.م)</label>
                  <input
                    type="number"
                    value={catFormPrice}
                    onChange={(e) => setCatFormPrice(Number(e.target.value))}
                    className="w-full border border-orange-200 rounded-lg p-2 bg-white font-mono font-bold text-orange-950"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">وصف ومواصفات هذا النوع الإعلاني</label>
                <input
                  type="text"
                  value={catFormDescription}
                  onChange={(e) => setCatFormDescription(e.target.value)}
                  placeholder="وصف مختصر يظهر للشركات وفريق التسويق..."
                  className="w-full border border-orange-200 rounded-lg p-2 bg-white"
                />
              </div>

              {/* إدارة صور الكاتجري داخل النموذج */}
              <div className="bg-white border border-orange-200 rounded-xl p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="font-bold text-slate-700">صور الكاتجري (إضافة أو مسح صور):</label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="file"
                      accept="image/*"
                      id="cat-form-photo-upload"
                      onChange={(e) => handleCategoryPhotoUpload('form', e)}
                      className="hidden"
                    />
                    <label
                      htmlFor="cat-form-photo-upload"
                      className="cursor-pointer inline-flex items-center gap-1 px-2.5 py-1 bg-orange-600 hover:bg-orange-700 text-white rounded-lg text-[11px] font-bold"
                    >
                      {uploadingSlotId === 'cat-form' ? (
                        <RefreshCw className="w-3 h-3 animate-spin" />
                      ) : (
                        <ImagePlus className="w-3 h-3" />
                      )}
                      <span>+ إضافة صورة</span>
                    </label>
                    {catFormPhotoUrl !== 'none' && (
                      <button
                        type="button"
                        onClick={() => {
                          setCatFormPhotoUrl('none');
                          setCatFormPhotos([]);
                        }}
                        className="inline-flex items-center gap-1 px-2 py-1 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 rounded-lg text-[11px] font-bold"
                      >
                        <ImageOff className="w-3 h-3" />
                        <span>مسح الصور</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* معاينة مصغرة للصورة المختارة ومعرض صور الكاتجري */}
                <div className="h-28">
                  <PhotoRenderer
                    photoKey={catFormPhotoUrl}
                    title={catFormName || 'معاينة الكاتجري'}
                    category={catFormName || 'كاتجري إعلاني'}
                    className="w-full h-28"
                    galleryPhotos={catFormPhotos}
                    onSaveEditedPhoto={(editedUrl) => {
                      setCatFormPhotoUrl(editedUrl);
                      setCatFormPhotos(prev => [editedUrl, ...prev.filter(p => p !== editedUrl)]);
                      showToast('تم حفظ الرسم والتعديل على صورة الكاتجري ✓');
                    }}
                  />
                </div>

                {catFormPhotos.length > 0 && (
                  <div className="flex items-center gap-2 overflow-x-auto pt-1">
                    {catFormPhotos.map((pUrl, idx) => (
                      <div key={idx} className="relative group shrink-0">
                        <img
                          src={pUrl}
                          alt=""
                          onClick={() => setCatFormPhotoUrl(pUrl)}
                          className={`w-12 h-12 rounded-lg object-cover cursor-pointer border-2 ${
                            catFormPhotoUrl === pUrl ? 'border-orange-600' : 'border-slate-200'
                          }`}
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const next = catFormPhotos.filter(p => p !== pUrl);
                            setCatFormPhotos(next);
                            if (catFormPhotoUrl === pUrl) {
                              setCatFormPhotoUrl(next[0] || 'none');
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

              <div className="flex items-center justify-end gap-2 pt-1">
                {editingCategoryId && (
                  <button
                    type="button"
                    onClick={resetCategoryForm}
                    className="px-3 py-1.5 text-xs font-bold text-slate-600 bg-white border border-slate-200 rounded-lg"
                  >
                    إلغاء التعديل
                  </button>
                )}
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-bold text-white bg-gradient-to-r from-orange-700 via-orange-600 to-amber-600 hover:from-orange-800 hover:to-amber-700 rounded-xl shadow-xs cursor-pointer"
                >
                  {editingCategoryId ? 'حفظ تعديلات الكاتجري' : '+ حفظ وإضافة الكاتجري الجديد'}
                </button>
              </div>
            </form>

            {/* قائمة بطاقات الكاتجري الحالية مع أزرار التعديل وإضافة/مسح الصور ومسح الكاتجري */}
            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[520px] overflow-y-auto pr-1">
              {spaceCategories.map((cat) => {
                const slotsInThisCat = branchSlots.filter(s => s.slotType === cat.name).length;
                const catPhotos = Array.isArray(cat.photos) ? cat.photos : [];

                return (
                  <div
                    key={cat.id}
                    className={`rounded-xl border p-3 flex flex-col justify-between gap-2.5 bg-white transition-all ${
                      editingCategoryId === cat.id
                        ? 'border-orange-500 ring-2 ring-orange-200'
                        : 'border-slate-200 hover:border-orange-200'
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="relative h-28 rounded-lg overflow-hidden group">
                        <PhotoRenderer
                          photoKey={cat.defaultPhotoUrl}
                          title={cat.name}
                          category={`${cat.defaultMonthlyPrice.toLocaleString('ar-EG')} ج.م/شهر`}
                          className="w-full h-28"
                          galleryPhotos={catPhotos}
                          onSaveEditedPhoto={(editedUrl) => {
                            addSpaceCategoryPhoto(cat.id, editedUrl);
                            showToast(`تم حفظ الرسم والتعديل على صورة الكاتجري "${cat.name}" ✓`);
                          }}
                        />
                        <div className="absolute top-1.5 left-1.5 flex items-center gap-1">
                          <input
                            type="file"
                            accept="image/*"
                            id={`cat-quick-photo-${cat.id}`}
                            onChange={(e) => handleCategoryPhotoUpload(cat.id, e)}
                            className="hidden"
                          />
                          <label
                            htmlFor={`cat-quick-photo-${cat.id}`}
                            className="cursor-pointer bg-black/75 hover:bg-black/90 text-white px-2 py-1 rounded text-[10px] font-bold flex items-center gap-1"
                            title="إضافة أو تغيير صورة هذا الكاتجري"
                          >
                            {uploadingSlotId === `cat-${cat.id}` ? (
                              <RefreshCw className="w-3 h-3 animate-spin text-amber-400" />
                            ) : (
                              <ImagePlus className="w-3 h-3 text-orange-400" />
                            )}
                            <span>+ صورة</span>
                          </label>

                          {cat.defaultPhotoUrl && cat.defaultPhotoUrl !== 'none' && (
                            <button
                              type="button"
                              onClick={() => deleteSpaceCategoryPhoto(cat.id)}
                              className="bg-red-600/90 hover:bg-red-700 text-white px-2 py-1 rounded text-[10px] font-bold flex items-center gap-0.5"
                              title="مسح صورة هذا الكاتجري"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>مسح الصورة</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {/* صور إضافية للكاتجري إن وجدت */}
                      {catPhotos.length > 0 && (
                        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                          {catPhotos.map((pUrl, i) => (
                            <div key={i} className="relative shrink-0">
                              <img
                                src={pUrl}
                                alt=""
                                onClick={() => updateSpaceCategory(cat.id, { defaultPhotoUrl: pUrl })}
                                className={`w-9 h-9 rounded object-cover cursor-pointer border ${
                                  cat.defaultPhotoUrl === pUrl ? 'border-orange-600 ring-1 ring-orange-500' : 'border-slate-200'
                                }`}
                              />
                              <button
                                type="button"
                                onClick={() => deleteSpaceCategoryPhoto(cat.id, pUrl)}
                                className="absolute -top-1 -left-1 bg-red-600 text-white rounded-full p-0.5"
                                title="مسح هذه الصورة"
                              >
                                <X className="w-2 h-2" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}

                      <div>
                        <div className="flex items-center justify-between gap-1">
                          <h4 className="font-extrabold text-slate-900 text-xs">{cat.name}</h4>
                          <span className="text-[10px] font-bold bg-orange-50 text-orange-900 border border-orange-200 px-2 py-0.5 rounded-full">
                            {slotsInThisCat} مكان مسجل
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          الأبعاد: <strong className="font-mono text-slate-700">{cat.defaultDimensions}</strong> · السعر:{' '}
                          <strong className="font-mono text-emerald-700">{cat.defaultMonthlyPrice.toLocaleString('ar-EG')} ج.م</strong>
                        </p>
                        {cat.description && (
                          <p className="text-[10px] text-slate-500 line-clamp-1 mt-0.5">{cat.description}</p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-[11px]">
                      <button
                        type="button"
                        onClick={() => startEditingCategory(cat)}
                        className="flex items-center gap-1 px-2.5 py-1 bg-orange-50 hover:bg-orange-100 text-orange-900 border border-orange-200 rounded-lg font-bold transition-colors"
                      >
                        <Edit3 className="w-3 h-3 text-orange-600" />
                        <span>تعديل النوع</span>
                      </button>

                      {confirmDeleteCatId === cat.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              deleteSpaceCategory(cat.id);
                              setConfirmDeleteCatId(null);
                              if (activeSlotTypeFilter === cat.name) setActiveSlotTypeFilter('all');
                            }}
                            className="px-2 py-1 bg-red-600 text-white rounded font-bold text-[10px]"
                          >
                            تأكيد المسح
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteCatId(null)}
                            className="px-2 py-1 bg-slate-100 text-slate-600 rounded font-bold text-[10px]"
                          >
                            إلغاء
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteCatId(cat.id)}
                          className="flex items-center gap-1 px-2 py-1 text-red-600 hover:bg-red-50 rounded-lg font-bold transition-colors"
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
        </div>
      )}

      {/* ملخص إشغال المساحات المصورة بالفرع */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-white p-4 rounded-xl border border-orange-100 text-xs shadow-xs">
        <div>
          <span className="text-slate-500 text-[11px] block">المساحات المصورة المسجلة</span>
          <span className="font-mono font-extrabold text-slate-900 text-base tabular-nums">
            {totalSlotsCount} مساحات
          </span>
        </div>
        <div>
          <span className="text-slate-500 text-[11px] block">مسكّن عليها عقود نشطة</span>
          <span className="font-mono font-extrabold text-orange-900 text-base tabular-nums flex items-center gap-1">
            <CheckCircle2 className="w-4 h-4 text-orange-600" />
            <span>{occupiedSlotsCount} مساحات</span>
          </span>
        </div>
        <div>
          <span className="text-slate-500 text-[11px] block">مساحات شاغرة للتسكين</span>
          <span className="font-mono font-extrabold text-amber-700 text-base tabular-nums">
            {vacantSlotsCount} مساحات شاغرة
          </span>
        </div>
        <div>
          <span className="text-slate-500 text-[11px] block">إجمالي إيراد التسكين الشهري</span>
          <span className="font-mono font-extrabold text-orange-950 text-base tabular-nums">
            {totalAllocatedRevenue.toLocaleString('ar-EG')} ج.م
          </span>
        </div>
      </div>

      {/* شريط فلترة أنواع الأماكن الإعلانية (ديناميكي من الكاتجري) مع زر إضافة/تعديل الكاتجري */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-white p-2.5 rounded-xl border border-orange-100 text-xs">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
          <span className="font-bold text-slate-700 ml-1 shrink-0">الكاتجري / نوع المكان:</span>
          <button
            type="button"
            onClick={() => setActiveSlotTypeFilter('all')}
            className={`px-3 py-1.5 rounded-lg transition-all whitespace-nowrap text-xs font-bold ${
              activeSlotTypeFilter === 'all'
                ? 'bg-gradient-to-r from-orange-700 via-orange-600 to-amber-600 text-white shadow-xs'
                : 'bg-orange-50/70 text-slate-700 hover:bg-orange-100 hover:text-orange-950 border border-orange-100'
            }`}
          >
            كافة الأماكن ({allSlotsForCurrentBranch.length})
          </button>

          {availableCategoryNames.map((catName) => {
            const count = allSlotsForCurrentBranch.filter(s => s.slotType === catName).length;
            return (
              <button
                key={catName}
                type="button"
                onClick={() => setActiveSlotTypeFilter(catName)}
                className={`px-3 py-1.5 rounded-lg transition-all whitespace-nowrap text-xs font-bold flex items-center gap-1.5 ${
                  activeSlotTypeFilter === catName
                    ? 'bg-gradient-to-r from-orange-700 via-orange-600 to-amber-600 text-white shadow-xs'
                    : 'bg-orange-50/70 text-slate-700 hover:bg-orange-100 hover:text-orange-950 border border-orange-100'
                }`}
              >
                <span>{catName}</span>
                <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                  activeSlotTypeFilter === catName ? 'bg-white/25 text-white' : 'bg-white text-orange-900'
                }`}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {canManageSpaces && (
          <button
            type="button"
            onClick={() => setIsCategoryManagerOpen(true)}
            className="px-3 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-orange-950 border border-amber-200 font-bold text-[11px] flex items-center gap-1 shrink-0"
          >
            <FolderPlus className="w-3.5 h-3.5 text-orange-600" />
            <span>+ إضافة / تعديل أو مسح كاتجري وصور</span>
          </button>
        )}
      </div>

      {/* شبكة المساحات المصورة للفرع وإمكانية التعديل وإضافة/مسح الصور والتسكين */}
      {currentBranchSlots.length === 0 ? (
        <div className="bg-white border border-orange-100 rounded-2xl p-10 text-center space-y-4 shadow-xs">
          <div className="w-14 h-14 bg-orange-50 border border-orange-200 rounded-full flex items-center justify-center mx-auto text-orange-600">
            <Camera className="w-7 h-7" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900">
              لا توجد مساحات مصورة مسجلة {activeSlotTypeFilter !== 'all' ? `من نوع (${activeSlotTypeFilter})` : `لفرع (${currentBranch.name})`} حتى الآن
            </h3>
            <p className="text-xs text-slate-600 max-w-md mx-auto mt-1">
              يمكنك تجهيز وتصوير الأماكن الإعلانية الميدانية أو تعديل أنواعها وتسكين عقود الشركات عليها فورياً
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => initializeBranchSlots(currentBranch.id)}
              className="px-4 py-2.5 text-xs font-bold text-white bg-gradient-to-r from-orange-700 via-orange-600 to-amber-600 hover:from-orange-800 hover:via-orange-700 hover:to-amber-700 rounded-xl shadow-xs flex items-center gap-2"
            >
              <Sparkles className="w-4 h-4 text-amber-300" />
              <span>تجهيز المساحات الافتراضية للفرع للتصوير والتسكين (4 مساحات)</span>
            </button>
            <button
              type="button"
              onClick={openAddSlotModal}
              className="px-4 py-2.5 text-xs font-bold text-slate-700 bg-orange-50 hover:bg-orange-100 border border-orange-200 rounded-xl flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4 text-orange-600" />
              <span>إضافة وتصوير مساحة مخصصة</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {currentBranchSlots.map((slot) => {
            const isOccupied = slot.status === 'occupied';
            const slotGallery = Array.isArray(slot.photos) ? slot.photos : [];
            const hasActivePhoto = Boolean(slot.photoUrl && slot.photoUrl !== 'none');

            return (
              <div
                key={slot.id}
                className={`bg-white rounded-2xl border overflow-hidden shadow-xs flex flex-col justify-between transition-all hover:shadow-md ${
                  isOccupied ? 'border-orange-300 ring-2 ring-orange-100' : 'border-orange-100 hover:border-orange-200'
                }`}
              >
                <div>
                  {/* حاوية الصورة مع أزرار إضافة صورة / مسح الصورة / التكبير والتعديل والرسم */}
                  <div className="relative group overflow-hidden">
                    <div>
                      <PhotoRenderer
                        photoKey={slot.photoUrl}
                        title={slot.slotNumberOrName}
                        category={slot.slotType}
                        className="w-full h-48 transition-transform duration-300 group-hover:scale-102"
                        galleryPhotos={slotGallery}
                        onSaveEditedPhoto={(editedUrl) => {
                          updateBranchSlotPhoto(slot.id, editedUrl);
                          showToast(`تم حفظ الرسم والتعديلات على صورة "${slot.slotNumberOrName}" بنجاح ✓`);
                        }}
                      />
                    </div>

                    {/* أزرار إضافة/رفع صورة ومسح الصورة فوق الكارت */}
                    <div className="absolute top-2 left-2 z-10 flex items-center gap-1.5">
                      <input
                        type="file"
                        accept="image/*"
                        id={`upload-slot-${slot.id}`}
                        onChange={(e) => handleSlotPhotoUpload(slot.id, e)}
                        className="hidden"
                      />
                      <label
                        htmlFor={`upload-slot-${slot.id}`}
                        className="cursor-pointer bg-black/75 hover:bg-black/90 backdrop-blur-sm text-white px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-all shadow-xs"
                        title="إضافة أو تحديث صورة المكان الإعلاني"
                      >
                        {uploadingSlotId === slot.id ? (
                          <>
                            <RefreshCw className="w-3.5 h-3.5 text-amber-400 animate-spin" />
                            <span>جاري الرفع...</span>
                          </>
                        ) : (
                          <>
                            <ImagePlus className="w-3.5 h-3.5 text-orange-400" />
                            <span>+ إضافة صورة</span>
                          </>
                        )}
                      </label>

                      {canManageSpaces && hasActivePhoto && (
                        <button
                          type="button"
                          onClick={() => handleDeleteSlotPhoto(slot.id, slot.photoUrl)}
                          className="bg-red-600/90 hover:bg-red-700 backdrop-blur-sm text-white px-2 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-all shadow-xs"
                          title="مسح الصورة الحالية من هذا المكان الإعلاني"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>مسح الصورة</span>
                        </button>
                      )}
                    </div>

                    {/* شارة حالة التسكين فوق الصورة */}
                    <div className="absolute top-2 right-2 z-10">
                      {isOccupied ? (
                        <span className="bg-orange-700/95 backdrop-blur-sm text-white text-[11px] font-bold px-2.5 py-0.5 rounded-full shadow-sm flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>مسكّن عليه عقد</span>
                        </span>
                      ) : (
                        <span className="bg-amber-500/95 backdrop-blur-sm text-white text-[11px] font-bold px-2.5 py-0.5 rounded-full shadow-sm">
                          شاغر للتسكين
                        </span>
                      )}
                    </div>
                  </div>

                  {/* شريط الصور المصغرة للمكان الإعلاني (مع إمكانية التبديل أو المسح) */}
                  {slotGallery.length > 0 && (
                    <div className="px-4 pt-2.5 flex items-center gap-2 overflow-x-auto scrollbar-none">
                      {slotGallery.map((imgUrl, idx) => (
                        <div key={idx} className="relative shrink-0 group/thumb">
                          <img
                            src={imgUrl}
                            alt=""
                            onClick={() => updateBranchSlot(slot.id, { photoUrl: imgUrl })}
                            className={`w-11 h-11 rounded-lg object-cover cursor-pointer border-2 transition-all ${
                              slot.photoUrl === imgUrl ? 'border-orange-600 shadow-xs' : 'border-slate-200 opacity-80 hover:opacity-100'
                            }`}
                          />
                          {canManageSpaces && (
                            <button
                              type="button"
                              onClick={() => handleDeleteSlotPhoto(slot.id, imgUrl)}
                              className="absolute -top-1 -left-1 bg-red-600 text-white rounded-full p-0.5 shadow"
                              title="مسح هذه الصورة"
                            >
                              <X className="w-2.5 h-2.5" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* بيانات المساحة والموقع في الفرع */}
                  <div className="p-4 space-y-2.5 text-xs">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-900 text-sm line-clamp-1">
                          {slot.slotNumberOrName}
                        </span>
                        <span className="font-mono text-orange-950 font-extrabold tabular-nums shrink-0">
                          {slot.monthlyPrice.toLocaleString('ar-EG')} ج.م / شهر
                        </span>
                      </div>
                      <div className="flex items-center justify-between mt-1">
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-orange-900 bg-orange-50 border border-orange-200 px-2 py-0.5 rounded-md">
                          <Tag className="w-3 h-3 text-orange-600" />
                          <span>{slot.slotType}</span>
                        </span>
                        <span className="text-[11px] text-slate-500 font-mono">
                          الأبعاد: {slot.dimensions}
                        </span>
                      </div>
                    </div>

                    {/* تفاصيل العقد المسكّن على هذه المساحة */}
                    {isOccupied ? (
                      <div className="bg-orange-50/70 border border-orange-200 rounded-xl p-3 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-bold text-orange-950 flex items-center gap-1">
                            <Sparkles className="w-3 h-3 text-orange-500" />
                            <span>العقد المسكّن على هذه الصورة:</span>
                          </span>
                          <span className="font-mono text-[10px] font-extrabold text-orange-950 bg-orange-200/80 px-2 py-0.5 rounded">
                            {slot.assignedContractNumber}
                          </span>
                        </div>
                        <h4 className="font-bold text-slate-900 text-xs">
                          {slot.assignedCompanyName}
                        </h4>
                        <div className="flex items-center justify-between text-[10px] text-slate-600 font-mono pt-1 border-t border-orange-100">
                          <span>سريان العقد:</span>
                          <span>{slot.assignedStartDate} إلى {slot.assignedEndDate}</span>
                        </div>
                      </div>
                    ) : (
                      <div className="bg-orange-50/30 border border-orange-100 rounded-xl p-2.5 text-center text-[11px] text-slate-600">
                        {slot.notes || 'هذه المساحة المصورة متاحة وجاهزة لتسكين حملة إعلانية جديدة'}
                      </div>
                    )}
                  </div>
                </div>

                {/* أزرار الإجراءات: للإدارة (تعديل المكان/النوع، مسح المكان، والتسكين) وللفرع (إضافة صورة فقط) */}
                {canManageSpaces ? (
                  <div className="p-3 bg-orange-50/40 border-t border-orange-100 flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditSlotModal(slot)}
                        className="flex items-center gap-1 px-2.5 py-1.5 text-orange-950 bg-white hover:bg-orange-100 border border-orange-200 rounded-lg font-bold text-[11px] transition-colors shadow-2xs"
                        title="تعديل نوع المكان الإعلاني أو اسمه أو السعر أو الصور"
                      >
                        <Edit3 className="w-3.5 h-3.5 text-orange-600" />
                        <span>تعديل المكان / النوع</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => deleteBranchSlot(slot.id)}
                        className="text-slate-400 hover:text-red-600 p-1.5 bg-white border border-slate-200 hover:border-red-200 rounded-lg transition-colors"
                        title="حذف هذا المكان الإعلاني بالكامل"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {isOccupied ? (
                        <button
                          type="button"
                          onClick={() => unassignContractFromSlot(slot.id)}
                          className="flex items-center gap-1 px-3 py-1.5 text-slate-700 bg-white border border-orange-200 hover:bg-orange-50 hover:text-orange-800 rounded-lg transition-colors text-[11px] font-bold"
                          title="إلغاء تسكين العقد وتحويل المساحة لشاغرة"
                        >
                          <Unlink className="w-3 h-3" />
                          <span>فك التسكين</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setAssigningSlot(slot);
                            setInstantPrice(slot.monthlyPrice);
                            if (availableBookingsForBranch.length > 0) {
                              setSelectedBookingId(availableBookingsForBranch[0].id);
                              setAssignmentMode('existing');
                            } else {
                              setAssignmentMode('new');
                            }
                          }}
                          className="flex items-center gap-1 px-3.5 py-1.5 text-white bg-gradient-to-r from-orange-700 via-orange-600 to-amber-600 hover:from-orange-800 hover:via-orange-700 hover:to-amber-700 rounded-lg transition-all text-[11px] font-bold shadow-xs"
                        >
                          <Link className="w-3.5 h-3.5" />
                          <span>تسكين عقد هنا</span>
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="p-3 bg-orange-50/40 border-t border-orange-100 flex items-center justify-between gap-2 text-xs">
                    <span className="text-[11px] text-slate-500 font-semibold">
                      صلاحية الفرع: إضافة صور فقط
                    </span>
                    <label
                      htmlFor={`upload-slot-${slot.id}`}
                      className="cursor-pointer inline-flex items-center gap-1.5 px-3.5 py-1.5 text-white bg-gradient-to-r from-orange-700 via-orange-600 to-amber-600 hover:from-orange-800 hover:to-amber-700 rounded-lg text-[11px] font-bold shadow-xs"
                    >
                      <ImagePlus className="w-3.5 h-3.5" />
                      <span>+ إضافة صورة للمكان</span>
                    </label>
                  </div>
                )}

              </div>
            );
          })}
        </div>
      )}

      {/* نافذة تعديل المكان الإعلاني ونوعه وصوره */}
      {editingSlot && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-orange-200 max-w-lg w-full p-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-orange-100">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                  <Edit3 className="w-4 h-4 text-orange-600" />
                  <span>تعديل المكان الإعلاني ونوعه (الكاتجري) والصور</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {currentBranch.code} - {currentBranch.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingSlot(null)}
                className="text-slate-400 hover:text-slate-700 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEditSlot} className="mt-4 space-y-3.5 text-xs">
              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  نوع المكان الإعلاني (الكاتجري):
                </label>
                <select
                  value={editSlotType}
                  onChange={(e) => {
                    const val = e.target.value;
                    setEditSlotType(val);
                    const foundCat = spaceCategories.find(c => c.name === val);
                    if (foundCat) {
                      setEditSlotDimensions(foundCat.defaultDimensions);
                      setEditSlotPrice(foundCat.defaultMonthlyPrice);
                    }
                  }}
                  className="w-full border border-orange-200 rounded-lg p-2 bg-white font-bold text-slate-900"
                >
                  {availableCategoryNames.map((catName) => (
                    <option key={catName} value={catName}>
                      {catName}
                    </option>
                  ))}
                  <option value="__new_cat__">+ إضافة كاتجري / نوع مكان إعلاني جديد...</option>
                </select>

                {editSlotType === '__new_cat__' && (
                  <input
                    type="text"
                    value={editSlotCustomCategory}
                    onChange={(e) => setEditSlotCustomCategory(e.target.value)}
                    placeholder="اكتب اسم الكاتجري / نوع المكان الإعلاني الجديد..."
                    className="mt-2 w-full border border-orange-300 rounded-lg p-2 bg-orange-50/40 font-bold text-slate-900"
                    required
                  />
                )}
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">اسم / كود المكان الإعلاني بالفرع:</label>
                <input
                  type="text"
                  value={editSlotName}
                  onChange={(e) => setEditSlotName(e.target.value)}
                  className="w-full border border-orange-200 rounded-lg p-2 font-semibold text-slate-900"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">الأبعاد والمواصفات:</label>
                  <input
                    type="text"
                    value={editSlotDimensions}
                    onChange={(e) => setEditSlotDimensions(e.target.value)}
                    className="w-full border border-orange-200 rounded-lg p-2 font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">السعر الشهري (ج.م):</label>
                  <input
                    type="number"
                    value={editSlotPrice}
                    onChange={(e) => setEditSlotPrice(Number(e.target.value))}
                    className="w-full border border-orange-200 rounded-lg p-2 font-mono font-bold text-orange-950"
                    required
                  />
                </div>
              </div>

              {/* إدارة صور المكان الإعلاني (إضافة ومسح صور) */}
              <div className="bg-orange-50/40 border border-orange-200 rounded-xl p-3 space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="font-bold text-slate-800">صور المكان الإعلاني:</label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="file"
                      accept="image/*"
                      id="edit-slot-photo-input"
                      onChange={handleEditSlotPhotoUpload}
                      className="hidden"
                    />
                    <label
                      htmlFor="edit-slot-photo-input"
                      className="cursor-pointer inline-flex items-center gap-1 px-3 py-1 bg-orange-600 hover:bg-orange-700 text-white rounded-lg text-[11px] font-bold"
                    >
                      {uploadingSlotId === 'edit-slot' ? (
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <ImagePlus className="w-3.5 h-3.5" />
                      )}
                      <span>+ إضافة / رفع صورة</span>
                    </label>

                    {editSlotPhotoUrl !== 'none' && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditSlotPhotoUrl('none');
                          setEditSlotPhotos([]);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 bg-red-600 hover:bg-red-700 text-white rounded-lg text-[11px] font-bold"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>مسح كل الصور</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="h-36">
                  <PhotoRenderer
                    photoKey={editSlotPhotoUrl}
                    title={editSlotName}
                    category={editSlotType === '__new_cat__' ? editSlotCustomCategory : editSlotType}
                    className="w-full h-36"
                    galleryPhotos={editSlotPhotos}
                    onSaveEditedPhoto={(editedUrl) => {
                      setEditSlotPhotoUrl(editedUrl);
                      setEditSlotPhotos(prev => [editedUrl, ...prev.filter(p => p !== editedUrl)]);
                      showToast('تم حفظ الرسم والتعديل على صورة المكان ✓');
                    }}
                  />
                </div>

                {editSlotPhotos.length > 0 && (
                  <div>
                    <span className="text-[11px] font-bold text-slate-600 block mb-1">
                      الصور المرفوعة لهذا المكان (اضغط على الصورة لاعتمادها كصورة رئيسية أو اضغط × لمسحها):
                    </span>
                    <div className="flex items-center gap-2 overflow-x-auto pb-1">
                      {editSlotPhotos.map((pUrl, idx) => (
                        <div key={idx} className="relative shrink-0">
                          <img
                            src={pUrl}
                            alt=""
                            onClick={() => setEditSlotPhotoUrl(pUrl)}
                            className={`w-14 h-14 rounded-lg object-cover cursor-pointer border-2 ${
                              editSlotPhotoUrl === pUrl ? 'border-orange-600' : 'border-slate-200'
                            }`}
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const next = editSlotPhotos.filter(p => p !== pUrl);
                              setEditSlotPhotos(next);
                              if (editSlotPhotoUrl === pUrl) {
                                setEditSlotPhotoUrl(next[0] || 'none');
                              }
                            }}
                            className="absolute -top-1.5 -left-1.5 bg-red-600 text-white rounded-full p-0.5 shadow"
                            title="مسح هذه الصورة"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">ملاحظات وموقع المكان داخل الفرع:</label>
                <textarea
                  value={editSlotNotes}
                  onChange={(e) => setEditSlotNotes(e.target.value)}
                  rows={2}
                  className="w-full border border-orange-200 rounded-lg p-2"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-orange-100">
                <button
                  type="button"
                  onClick={() => setEditingSlot(null)}
                  className="px-3 py-1.5 text-xs text-slate-600 hover:bg-orange-50 rounded-lg"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-bold text-white bg-gradient-to-r from-orange-700 via-orange-600 to-amber-600 hover:from-orange-800 hover:to-amber-700 rounded-xl shadow-xs cursor-pointer"
                >
                  حفظ التعديلات في قاعدة البيانات
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* نافذة تسكين عقد على المساحة المصورة */}
      {assigningSlot && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-orange-100 max-w-lg w-full p-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-orange-100">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                  <Camera className="w-4 h-4 text-orange-600" />
                  <span>تسكين عقد على مساحة مصورة</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {assigningSlot.slotNumberOrName} · {currentBranch.name}
                </p>
              </div>
              <button onClick={() => setAssigningSlot(null)} className="text-slate-400 hover:text-slate-700 p-1">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-3 p-3 bg-orange-50/50 rounded-xl border border-orange-100 flex items-center gap-3 text-xs">
              <PhotoRenderer
                photoKey={assigningSlot.photoUrl}
                title={assigningSlot.slotNumberOrName}
                category={assigningSlot.slotType}
                className="w-16 h-14 rounded-lg shrink-0"
              />
              <div className="space-y-0.5 flex-1">
                <span className="font-bold text-slate-900 block">{assigningSlot.slotNumberOrName}</span>
                <span className="text-[11px] text-slate-500 block">
                  النوع: {assigningSlot.slotType} · الأبعاد: {assigningSlot.dimensions}
                </span>
                <span className="font-mono text-orange-950 font-extrabold block text-xs">
                  القيمة القياسية: {assigningSlot.monthlyPrice.toLocaleString('ar-EG')} ج.م / شهر
                </span>
              </div>
            </div>

            <div className="mt-4 flex items-center gap-2 border-b border-orange-100 pb-2">
              <button
                type="button"
                onClick={() => setAssignmentMode('existing')}
                className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all ${
                  assignmentMode === 'existing'
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-orange-50'
                }`}
              >
                تسكين من العقود المسجلة ({availableBookingsForBranch.length})
              </button>

              <button
                type="button"
                onClick={() => setAssignmentMode('new')}
                className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all ${
                  assignmentMode === 'new'
                    ? 'bg-gradient-to-r from-orange-700 via-orange-600 to-amber-600 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-orange-50'
                }`}
              >
                + إنشاء عقد فوري وتسكينه مباشرة
              </button>
            </div>

            <form onSubmit={handleConfirmAssignment} className="mt-4 space-y-4 text-xs">
              {assignmentMode === 'existing' ? (
                <div>
                  {availableBookingsForBranch.length === 0 ? (
                    <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg text-center space-y-2">
                      <p className="text-amber-800 font-semibold text-xs">
                        لا توجد عقود مسجلة غير مسكنة لهذا الفرع حالياً
                      </p>
                      <button
                        type="button"
                        onClick={() => setAssignmentMode('new')}
                        className="px-3 py-1.5 bg-emerald-700 text-white rounded font-bold text-xs"
                      >
                        إنشاء عقد جديد وتسكينه مباشرة
                      </button>
                    </div>
                  ) : (
                    <div>
                      <label className="font-semibold text-slate-700 block mb-1">
                        اختر العقد أو الحملة المراد تسكينها على هذا المكان:
                      </label>
                      <select
                        value={selectedBookingId}
                        onChange={(e) => setSelectedBookingId(e.target.value)}
                        className="w-full border border-orange-200 rounded-lg p-2 bg-white focus:outline-none focus:ring-2 focus:ring-orange-500 font-medium"
                        required
                      >
                        {availableBookingsForBranch.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.contractNumber} - {b.companyName} ({b.spaceType})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">الشركة المستأجرة / الراعية:</label>
                    {companies.length > 0 ? (
                      <div className="space-y-2">
                        <select
                          value={instantCompanyId}
                          onChange={(e) => setInstantCompanyId(e.target.value)}
                          className="w-full border border-orange-200 rounded-lg p-2 bg-white"
                          required
                        >
                          {companies.map(c => (
                            <option key={c.id} value={c.id}>{c.name} ({c.brandCategory})</option>
                          ))}
                          <option value="__new__">+ إدخال شركة جديدة غير مدرجة بالقائمة...</option>
                        </select>
                        {instantCompanyId === '__new__' && (
                          <input
                            type="text"
                            value={instantCustomCompanyName}
                            onChange={(e) => setInstantCustomCompanyName(e.target.value)}
                            placeholder="اكتب اسم الشركة الراعية الجديدة..."
                            className="w-full border border-orange-200 rounded-lg p-2 bg-white"
                            required
                          />
                        )}
                      </div>
                    ) : (
                      <input
                        type="text"
                        value={instantCustomCompanyName}
                        onChange={(e) => setInstantCustomCompanyName(e.target.value)}
                        placeholder="اكتب اسم الشركة المستأجرة / الراعية..."
                        className="w-full border border-orange-200 rounded-lg p-2 bg-white"
                        required
                      />
                    )}
                  </div>

                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 bg-orange-50/70 border border-orange-200 rounded-lg px-2.5 py-2">
                      <span className="font-bold text-orange-950 text-[11px]">سنة الحجز:</span>
                      <div className="flex flex-wrap items-center gap-1">
                        {[2026, 2027, 2028, 2029].map(yr => {
                          const currentStartYr = Number((instantStartDate || '').split('-')[0]) || 2026;
                          const isActive = currentStartYr === yr;
                          return (
                            <button
                              key={yr}
                              type="button"
                              onClick={() => {
                                const shiftDate = (dStr: string, fallbackMonthDay: string) => {
                                  const parts = (dStr || '').split('-');
                                  if (parts.length === 3) {
                                    return `${yr}-${parts[1]}-${parts[2]}`;
                                  }
                                  return `${yr}-${fallbackMonthDay}`;
                                };
                                const nextStart =
                                  yr > currentStartYr && instantStartDate.endsWith('-12-24')
                                    ? `${yr}-01-01`
                                    : shiftDate(instantStartDate, '01-01');
                                const startObj = new Date(nextStart);
                                const endObj = new Date(startObj);
                                endObj.setMonth(endObj.getMonth() + 1);
                                setInstantStartDate(nextStart);
                                setInstantEndDate(
                                  !isNaN(endObj.getTime())
                                    ? endObj.toISOString().split('T')[0]
                                    : `${yr}-01-31`
                                );
                              }}
                              className={`px-2.5 py-1 rounded-md font-mono font-extrabold text-[11px] transition-colors cursor-pointer ${
                                isActive
                                  ? 'bg-orange-700 text-white shadow-2xs'
                                  : 'bg-white text-orange-950 border border-orange-200 hover:bg-orange-100'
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
                          value={instantStartDate}
                          onChange={(e) => setInstantStartDate(e.target.value)}
                          className="w-full border border-orange-200 rounded-lg p-2 font-mono"
                          required
                        />
                      </div>
                      <div>
                        <label className="font-semibold text-slate-700 block mb-1">تاريخ الانتهاء:</label>
                        <input
                          type="date"
                          value={instantEndDate}
                          min={instantStartDate}
                          onChange={(e) => setInstantEndDate(e.target.value)}
                          className="w-full border border-orange-200 rounded-lg p-2 font-mono"
                          required
                        />
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">القيمة الإيجارية المتفق عليها (ج.م):</label>
                    <input
                      type="number"
                      value={instantPrice}
                      onChange={(e) => setInstantPrice(Number(e.target.value))}
                      className="w-full border border-orange-200 rounded-lg p-2 font-mono font-bold text-orange-950"
                      required
                    />
                  </div>

                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">ملاحظات العقد والمنتجات المعروضة:</label>
                    <input
                      type="text"
                      value={instantNotes}
                      onChange={(e) => setInstantNotes(e.target.value)}
                      placeholder="مثال: حملة كريمات واقي الشمس مع تركيب إضاءة ليد..."
                      className="w-full border border-orange-200 rounded-lg p-2"
                    />
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-orange-100">
                <button
                  type="button"
                  onClick={() => setAssigningSlot(null)}
                  className="px-3 py-1.5 text-xs text-slate-600 hover:bg-orange-50 rounded-lg"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={assignmentMode === 'existing' && availableBookingsForBranch.length === 0}
                  className="px-4 py-2 text-xs font-bold text-white bg-gradient-to-r from-orange-700 via-orange-600 to-amber-600 hover:from-orange-800 hover:via-orange-700 hover:to-amber-700 disabled:opacity-50 rounded-xl shadow-xs transition-all"
                >
                  تأكيد تسكين العقد على الصورة الحية
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* نافذة إضافة وتصوير مساحة جديدة بالفرع */}
      {isAddSlotModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-orange-100 max-w-lg w-full p-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-orange-100">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                  <Camera className="w-4 h-4 text-orange-600" />
                  <span>إضافة وتصوير مكان إعلاني جديد بالفرع</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">{currentBranch.code} - {currentBranch.name}</p>
              </div>
              <button onClick={() => setIsAddSlotModalOpen(false)} className="text-slate-400 hover:text-slate-700 p-1">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateNewSlot} className="mt-4 space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">نوع المساحة (الكاتجري):</label>
                  <select
                    value={newSlotType}
                    onChange={(e) => {
                      const val = e.target.value;
                      setNewSlotType(val);
                      const hasUploadedRealPhoto =
                        newSlotPhoto.startsWith('http') || newSlotPhoto.startsWith('data:image');
                      const foundCat = spaceCategories.find(c => c.name === val);
                      if (foundCat) {
                        setNewSlotDimensions(foundCat.defaultDimensions);
                        setNewSlotPrice(foundCat.defaultMonthlyPrice);
                        if (!hasUploadedRealPhoto) setNewSlotPhoto(foundCat.defaultPhotoUrl || 'facade');
                      }
                    }}
                    className="w-full border border-orange-200 rounded-lg p-2 bg-white font-bold text-slate-900"
                  >
                    {availableCategoryNames.map((catName) => (
                      <option key={catName} value={catName}>
                        {catName}
                      </option>
                    ))}
                    <option value="__new_cat__">+ إضافة كاتجري جديد...</option>
                  </select>
                  {newSlotType === '__new_cat__' && (
                    <input
                      type="text"
                      value={newSlotCustomCategory}
                      onChange={(e) => setNewSlotCustomCategory(e.target.value)}
                      placeholder="اسم الكاتجري الجديد..."
                      className="mt-2 w-full border border-orange-300 rounded-lg p-2 bg-orange-50/40 font-bold"
                      required
                    />
                  )}
                </div>

                <div>
                  <label className="font-semibold text-slate-700 block mb-1">اسم / كود المساحة بالفرع:</label>
                  <input
                    type="text"
                    value={newSlotName}
                    onChange={(e) => setNewSlotName(e.target.value)}
                    placeholder="مثال: رف كوزمتكس C3 أو واجهة المدخل"
                    className="w-full border border-orange-200 rounded-lg p-2"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">الأبعاد والمواصفات:</label>
                  <input
                    type="text"
                    value={newSlotDimensions}
                    onChange={(e) => setNewSlotDimensions(e.target.value)}
                    className="w-full border border-orange-200 rounded-lg p-2"
                    required
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">القيمة الإيجارية الشهرية (ج.م):</label>
                  <input
                    type="number"
                    value={newSlotPrice}
                    onChange={(e) => setNewSlotPrice(Number(e.target.value))}
                    className="w-full border border-orange-200 rounded-lg p-2 font-mono font-bold text-orange-950"
                    required
                  />
                </div>
              </div>

              {/* التقاط أو رفع الصورة الحية للمساحة أو مسحها */}
              <div>
                <label className="font-semibold text-slate-700 block mb-1">الصورة الحية للمكان الإعلاني بالفرع:</label>
                <div className="border border-orange-200 rounded-xl p-4 bg-orange-50/40 text-center space-y-2.5">
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <input
                      type="file"
                      accept="image/*"
                      id="new-slot-photo-input"
                      onChange={handleNewSlotPhotoUpload}
                      className="hidden"
                    />
                    <label htmlFor="new-slot-photo-input" className="cursor-pointer inline-flex items-center justify-center gap-2 px-4 py-2 bg-gradient-to-r from-orange-700 via-orange-600 to-amber-600 hover:from-orange-800 hover:to-amber-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs">
                      {uploadingSlotId === 'new-slot' ? (
                        <>
                          <RefreshCw className="w-4 h-4 animate-spin" />
                          <span>جاري رفع الصورة إلى Supabase...</span>
                        </>
                      ) : (
                        <>
                          <Camera className="w-4 h-4" />
                          <span>+ إضافة / التقاط صورة للمكان</span>
                        </>
                      )}
                    </label>

                    {newSlotPhoto !== 'none' && (
                      <button
                        type="button"
                        onClick={() => {
                          setNewSlotPhoto('none');
                          setNewSlotPhotosList([]);
                        }}
                        className="inline-flex items-center gap-1 px-3 py-2 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 rounded-xl text-xs font-bold"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>مسح الصورة</span>
                      </button>
                    )}
                  </div>

                  {newSlotPhotosList.length > 0 && (
                    <div className="flex items-center justify-center gap-2 pt-2 overflow-x-auto">
                      {newSlotPhotosList.map((pUrl, idx) => (
                        <div key={idx} className="relative shrink-0">
                          <img
                            src={pUrl}
                            alt="معاينة الصورة المرفوعة"
                            onClick={() => setNewSlotPhoto(pUrl)}
                            className={`h-20 w-20 rounded-lg object-cover border-2 cursor-pointer ${
                              newSlotPhoto === pUrl ? 'border-orange-600' : 'border-slate-300'
                            }`}
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const next = newSlotPhotosList.filter(p => p !== pUrl);
                              setNewSlotPhotosList(next);
                              if (newSlotPhoto === pUrl) {
                                setNewSlotPhoto(next[0] || 'none');
                              }
                            }}
                            className="absolute -top-1.5 -left-1.5 bg-red-600 text-white rounded-full p-0.5 shadow"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">ملاحظات وموقع الرف داخل الفرع:</label>
                <textarea
                  value={newSlotNotes}
                  onChange={(e) => setNewSlotNotes(e.target.value)}
                  placeholder="الممر الأوسط بجوار مستحضرات الأطفال أو أمام الكاشير..."
                  rows={2}
                  className="w-full border border-orange-200 rounded-lg p-2"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-orange-100">
                <button
                  type="button"
                  onClick={() => setIsAddSlotModalOpen(false)}
                  className="px-3 py-1.5 text-xs text-slate-600 hover:bg-orange-50 rounded-lg"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={uploadingSlotId === 'new-slot'}
                  className="px-4 py-2 text-xs font-bold text-white bg-gradient-to-r from-orange-700 via-orange-600 to-amber-600 hover:from-orange-800 hover:via-orange-700 hover:to-amber-700 disabled:opacity-50 rounded-xl shadow-xs transition-all cursor-pointer"
                >
                  {uploadingSlotId === 'new-slot' ? 'جاري رفع الصورة أولاً...' : 'حفظ وتوثيق المساحة بالفرع'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* نافذة تكبير الصورة (Lightbox Preview) */}
      {lightboxPhoto && (
        <PhotoEditorModal
          isOpen={true}
          photoUrl={lightboxPhoto.url}
          title={lightboxPhoto.title}
          category={lightboxPhoto.category}
          galleryPhotos={lightboxPhoto.gallery}
          initialMode="view"
          onClose={() => setLightboxPhoto(null)}
          onSave={(editedUrl) => {
            if (lightboxPhoto.slotId) {
              updateBranchSlotPhoto(lightboxPhoto.slotId, editedUrl);
              showToast(`تم حفظ التعديلات والرسومات على "${lightboxPhoto.title}" ✓`);
            }
          }}
        />
      )}

      {uploadStatusMsg && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-slate-950 text-white px-5 py-3 rounded-2xl shadow-2xl border border-orange-500/40 flex items-center gap-3 text-xs font-bold">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{uploadStatusMsg}</span>
        </div>
      )}

    </div>
  );
};
