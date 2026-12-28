import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { Branch, Governorate, BranchClass } from '../types';
import { BranchSpaceVisualizer } from './BranchSpaceVisualizer';
import { PhotoRenderer } from './PhotoRenderer';
import { isPendingMediaRef } from '../lib/offlineMediaQueue';
import { 
  Store, 
  Search, 
  Filter, 
  MapPin, 
  Phone, 
  User, 
  Layers, 
  Tv, 
  Calendar, 
  ShieldCheck, 
  Building2,
  X,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  Camera,
  FileText,
  Sparkles,
  Flame,
  Plus,
  Edit3,
  Trash2,
  Save,
  Tag,
  SlidersHorizontal,
  Check,
  Database,
  Cloud,
  RefreshCw,
  UploadCloud,
  Globe,
  Compass,
  Navigation,
  Key,
  Copy,
  Activity,
  Wifi,
  CheckCircle,
  AlertTriangle,
  Play,
  ShieldAlert,
  Mail
} from 'lucide-react';
import { getSupabaseConfig, setSupabaseAnonKey, testSupabaseConnection, validateSupabaseKeyType } from '../lib/supabase';

export const BranchesView: React.FC = () => {
  const { 
    branches: rawBranches, 
    bookings, 
    branchSlots, 
    spaceCategories,
    fieldReports,
    inspections,
    inspectionTemplates,
    events,
    permanentPromoters,
    currentUser,
    setActiveTab, 
    setSelectedBranchId, 
    selectedBranchId,
    addBranch,
    updateBranch,
    deleteBranch,
    availableClasses,
    addClassTier,
    getSpacePriceForClass,
    updateClassSpacePrices,
    updateAllClassSpacePrices,
    addSpaceCategory,
    updateSpaceCategory,
    deleteSpaceCategory,
    addBranchSlot,
    updateBranchSlot,
    deleteBranchSlot,
    uploadPhoto,
    updateBranchSlotPhoto,
    initializeBranchSlots,
    addFieldReport,
    supabaseStatus,
    supabaseMessage,
    isSyncingToCloud,
    reloadBranchesFromCloud,
    syncBranchesToSupabase,
    syncAllToSupabase,
    initSupabaseBranchesWithSeed,
    configureSupabaseAnonKey
  } = useApp();

  const isBranchUser = currentUser?.role === 'branch_user';
  const canManageBranches = Boolean(
    (currentUser?.permissions.canManageBranches || currentUser?.role === 'system_admin') && !isBranchUser
  );

  // تقييد الفروع لحساب الفرع لعرض بيانات وصور ومساحات فرعه فقط
  const branches = React.useMemo(() => {
    if (isBranchUser && currentUser?.branchId) {
      return rawBranches.filter(b => b.id === currentUser.branchId);
    }
    return rawBranches;
  }, [rawBranches, isBranchUser, currentUser]);

  // دالة حساب أعداد كل أنواع المساحات المتاحة بالفرع حسب الكاتجري المضافة
  const getBranchCategoryCounts = React.useCallback(
    (branch?: Branch | null, fallbackShelves = 20, fallbackScreens = 0, fallbackOutdoor = true): Record<string, number> => {
      const counts: Record<string, number> = {};
      const slotsForBranch = branch ? branchSlots.filter(s => s.branchId === branch.id) : [];

      spaceCategories.forEach(cat => {
        const slotsOfThisCat = slotsForBranch.filter(s => s.slotType === cat.name).length;
        if (branch?.categoryCounts && branch.categoryCounts[cat.name] !== undefined) {
          counts[cat.name] = Math.max(Number(branch.categoryCounts[cat.name]) || 0, slotsOfThisCat);
        } else if (slotsOfThisCat > 0) {
          counts[cat.name] = slotsOfThisCat;
        } else {
          const shelves = branch ? branch.totalShelves : fallbackShelves;
          const screens = branch ? branch.digitalScreens : fallbackScreens;
          const outdoor = branch ? branch.hasOutdoorSpace : fallbackOutdoor;
          if (cat.name.includes('واجهة')) {
            counts[cat.name] = 1;
          } else if (cat.name.includes('شاشة')) {
            counts[cat.name] = Number(screens) || 0;
          } else if (cat.name.includes('جندولا')) {
            counts[cat.name] = 2;
          } else if (cat.name.includes('رف')) {
            counts[cat.name] = Math.max(1, Math.round((Number(shelves) || 20) / 10));
          } else if (cat.name.includes('كاشير') || cat.name.toLowerCase().includes('pos')) {
            counts[cat.name] = 1;
          } else if (cat.name.includes('خارجية')) {
            counts[cat.name] = outdoor ? 1 : 0;
          } else {
            counts[cat.name] = 1;
          }
        }
      });

      // تضمين أي كاتجري مسجل في مساحات الفرع أو في categoryCounts
      if (branch?.categoryCounts) {
        Object.entries(branch.categoryCounts).forEach(([k, v]) => {
          if (counts[k] === undefined) counts[k] = Number(v) || 0;
        });
      }
      slotsForBranch.forEach(s => {
        if (s.slotType && counts[s.slotType] === undefined) {
          counts[s.slotType] = slotsForBranch.filter(x => x.slotType === s.slotType).length;
        }
      });

      return counts;
    },
    [spaceCategories, branchSlots]
  );

  // حالة نموذج رفع الصور فقط لمستخدم الفرع
  const [selectedUploadSlotId, setSelectedUploadSlotId] = useState<string>('general_branch');
  const [photoUploadCaption, setPhotoUploadCaption] = useState<string>('');
  const [selectedPhotoFile, setSelectedPhotoFile] = useState<File | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const [isUploadingBranchPhoto, setIsUploadingBranchPhoto] = useState<boolean>(false);

  const [viewMode, setViewMode] = useState<'directory' | 'slots_visualizer'>('directory');
  const [visualizerBranchId, setVisualizerBranchId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [selectedGov, setSelectedGov] = useState<string>('all');
  const [selectedClass, setSelectedClass] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [activeBranchModal, setActiveBranchModal] = useState<Branch | null>(null);

  // حالة Supabase السحابية
  const [showSupabaseModal, setShowSupabaseModal] = useState(false);
  const [anonKeyInput, setAnonKeyInput] = useState(() => getSupabaseConfig().key);
  const [isTestingKey, setIsTestingKey] = useState(false);
  const [isInitializingSeed, setIsInitializingSeed] = useState(false);
  const [testKeyResult, setTestKeyResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [copiedMigrationSql, setCopiedMigrationSql] = useState(false);

  // حالة إدارة وتعديل وإضافة الفروع
  const [isBranchFormOpen, setIsBranchFormOpen] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [branchToEdit, setBranchToEdit] = useState<Branch | null>(null);
  const [showClassManagerModal, setShowClassManagerModal] = useState(false);
  const [newClassInput, setNewClassInput] = useState('');
  const [activeClassPricingTab, setActiveClassPricingTab] = useState<string>('ALL_MATRIX');
  const [classPricingDraft, setClassPricingDraft] = useState<Record<string, Record<string, number>>>({});
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // مزامنة مسودة قائمة أسعار الأماكن حسب الكلاس عند فتح نافذة إدارة الكلاسات أو تغير الكاتجري/الكلاسات
  React.useEffect(() => {
    const nextMatrix: Record<string, Record<string, number>> = {};
    spaceCategories.forEach(cat => {
      nextMatrix[cat.id] = {};
      availableClasses.forEach(cls => {
        nextMatrix[cat.id][cls] = getSpacePriceForClass(cat.name, cls);
      });
    });
    setClassPricingDraft(nextMatrix);
  }, [spaceCategories, availableClasses, showClassManagerModal]);

  const handleDraftClassPriceChange = (categoryId: string, className: string, priceVal: number) => {
    setClassPricingDraft(prev => ({
      ...prev,
      [categoryId]: {
        ...(prev[categoryId] || {}),
        [className]: Math.max(0, Number(priceVal) || 0)
      }
    }));
  };

  const handleGeneralizeSingleClassPrices = (targetClass: string) => {
    const pricesByCatId: Record<string, number> = {};
    spaceCategories.forEach(cat => {
      pricesByCatId[cat.id] =
        classPricingDraft[cat.id]?.[targetClass] ?? getSpacePriceForClass(cat.name, targetClass);
    });
    const res = updateClassSpacePrices(targetClass, pricesByCatId, true);
    showToast(
      `تم حفظ وتعميم أسعار الأماكن والواجهات والاستاندات لكلاس (${targetClass}) على جميع فروع الكلاس (${res.updatedBranchesCount} فرعاً) بنجاح ✓`
    );
  };

  const handleGeneralizeAllClassPrices = () => {
    const res = updateAllClassSpacePrices(classPricingDraft, true);
    showToast(
      `تم حفظ وتعميم قائمة أسعار جميع الكلاسات على كافة فروع المنظومة (${res.updatedBranchesCount} فرعاً) بنجاح ✓`
    );
  };

  // حالة الإضافة والتعديل السريع للكاتجري والمساحات داخل بيانات الفرع
  const [showInlineAddCategory, setShowInlineAddCategory] = useState(false);
  const [inlineCatName, setInlineCatName] = useState('');
  const [inlineCatFullTitle, setInlineCatFullTitle] = useState('');
  const [inlineCatDimensions, setInlineCatDimensions] = useState('3.0م × 2.0م');
  const [inlineCatPrice, setInlineCatPrice] = useState(15000);
  const [inlineCatInitialCount, setInlineCatInitialCount] = useState(1);

  const [editingInlineCategoryId, setEditingInlineCategoryId] = useState<string | null>(null);
  const [confirmDeleteCategoryId, setConfirmDeleteCategoryId] = useState<string | null>(null);
  const [editCatName, setEditCatName] = useState('');
  const [editCatFullTitle, setEditCatFullTitle] = useState('');
  const [editCatDimensions, setEditCatDimensions] = useState('');
  const [editCatPrice, setEditCatPrice] = useState(15000);

  // حالة إضافة أو تعديل مساحة تفصيلية للفرع داخل بيانات الفرع
  const [showInlineAddSlot, setShowInlineAddSlot] = useState(false);
  const [inlineSlotType, setInlineSlotType] = useState('');
  const [inlineSlotName, setInlineSlotName] = useState('');
  const [inlineSlotDimensions, setInlineSlotDimensions] = useState('2.0م × 1.5م');
  const [inlineSlotPrice, setInlineSlotPrice] = useState(15000);

  const [editingInlineSlotId, setEditingInlineSlotId] = useState<string | null>(null);
  const [editInlineSlotType, setEditInlineSlotType] = useState('');
  const [editInlineSlotName, setEditInlineSlotName] = useState('');
  const [editInlineSlotDimensions, setEditInlineSlotDimensions] = useState('');
  const [editInlineSlotPrice, setEditInlineSlotPrice] = useState(15000);

  // نموذج بيانات الفرع
  const [formData, setFormData] = useState({
    code: '',
    name: '',
    governorate: 'القاهرة' as Governorate,
    district: '',
    address: '',
    classTier: 'Class A' as BranchClass,
    customClassInput: '',
    facadeType: 'واجهة زجاجية عريضة' as 'واجهة زجاجية عريضة' | 'واجهة ركنية مزدوجة' | 'واجهة رئيسية كلاسيك',
    totalShelves: 20,
    digitalScreens: 0,
    managerName: '',
    phone: '',
    footfallRating: 5,
    hasOutdoorSpace: true,
    licenseNumber: '',
    glnCode: '',
    pharmacistInCharge: '',
    branchEmail: '',
    ownerEmail: '',
    edaManagerEmail: '',
    status: 'active' as 'active' | 'under_renovation' | 'closed' | string,
    latitude: '' as string | number,
    longitude: '' as string | number,
    locationUrl: '',
    categoryCounts: {} as Record<string, number>
  });

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 3500);
  };

  const handleDeleteSpaceCategory = (catId: string, catName: string) => {
    deleteSpaceCategory(catId);
    setConfirmDeleteCategoryId(null);
    if (editingInlineCategoryId === catId) {
      setEditingInlineCategoryId(null);
    }
    setFormData(prev => {
      if (!prev.categoryCounts || prev.categoryCounts[catName] === undefined) return prev;
      const nextCounts = { ...prev.categoryCounts };
      delete nextCounts[catName];
      return {
        ...prev,
        categoryCounts: nextCounts
      };
    });
    showToast(`تم مسح كاتجري المساحة الإعلانية "${catName}" بنجاح ✓`);
  };

  // تحديث عدد نوع مساحة معين داخل نموذج بيانات الفرع مع مزامنة الشاشات والمساحة الخارجية
  const handleFormCategoryCountChange = (catName: string, rawCount: number) => {
    const safeCount = Math.max(0, Math.min(200, Math.round(Number(rawCount) || 0)));
    setFormData(prev => {
      const nextCounts = {
        ...prev.categoryCounts,
        [catName]: safeCount
      };
      const nextScreens = catName.includes('شاشة') ? safeCount : prev.digitalScreens;
      const nextOutdoor = catName.includes('خارجية') ? safeCount > 0 : prev.hasOutdoorSpace;
      return {
        ...prev,
        categoryCounts: nextCounts,
        digitalScreens: nextScreens,
        hasOutdoorSpace: nextOutdoor
      };
    });
  };

  // تحديث مباشر لعدد مساحة حسب الكاتجري من داخل نافذة تفاصيل الفرع
  const handleQuickBranchCategoryCountUpdate = (branch: Branch, catName: string, newCount: number) => {
    const safeCount = Math.max(0, Math.min(200, Math.round(Number(newCount) || 0)));
    const currentCounts = getBranchCategoryCounts(branch);
    const nextCounts: Record<string, number> = {
      ...currentCounts,
      [catName]: safeCount
    };
    const nextScreens = catName.includes('شاشة') ? safeCount : branch.digitalScreens;
    const nextOutdoor = catName.includes('خارجية') ? safeCount > 0 : branch.hasOutdoorSpace;

    const updatedPayload: Partial<Branch> = {
      categoryCounts: nextCounts,
      digitalScreens: nextScreens,
      hasOutdoorSpace: nextOutdoor
    };
    updateBranch(branch.id, updatedPayload);
    if (activeBranchModal && activeBranchModal.id === branch.id) {
      setActiveBranchModal({
        ...activeBranchModal,
        ...updatedPayload
      });
    }

    // مزامنة المساحات المسجلة للفرع مع العدد الجديد
    const existingSlotsOfCat = branchSlots.filter(s => s.branchId === branch.id && s.slotType === catName);
    const catMeta = spaceCategories.find(c => c.name === catName);
    if (safeCount > existingSlotsOfCat.length) {
      const toCreate = safeCount - existingSlotsOfCat.length;
      for (let i = 0; i < toCreate; i++) {
        const idxNum = existingSlotsOfCat.length + i + 1;
        addBranchSlot({
          branchId: branch.id,
          slotType: catName,
          slotNumberOrName: `${catName} (${idxNum}) - ${branch.name}`,
          photoUrl: catMeta?.defaultPhotoUrl || (catName.includes('واجهة') || catName.includes('شاشة') ? 'facade' : catName.includes('خارجية') ? 'promoter' : 'shelf'),
          dimensions: catMeta?.defaultDimensions || '2.0م × 1.5م',
          monthlyPrice: catMeta?.defaultMonthlyPrice || 15000,
          status: 'vacant',
          notes: `مساحة ${catName} متاحة في ${branch.name}`
        });
      }
    } else if (safeCount < existingSlotsOfCat.length) {
      const vacantSlots = existingSlotsOfCat.filter(s => s.status === 'vacant');
      const toRemove = existingSlotsOfCat.length - safeCount;
      vacantSlots.slice(-toRemove).forEach(s => deleteBranchSlot(s.id));
    }

    showToast(`تم تحديث عدد (${catName}) في ${branch.name} إلى ${safeCount} مساحة ✓`);
  };

  // إضافة نوع مساحة (كاتجري) جديد مباشرة من داخل بيانات الفرع
  const handleSaveInlineCategory = (targetBranch?: Branch | null) => {
    const trimmedName = inlineCatName.trim();
    if (!trimmedName) {
      showToast('يرجى كتابة اسم نوع المساحة / الكاتجري الجديد');
      return;
    }
    const createdCat = addSpaceCategory({
      name: trimmedName,
      fullTitle: inlineCatFullTitle.trim() || trimmedName,
      defaultDimensions: inlineCatDimensions.trim() || '2.5م × 1.5م',
      defaultMonthlyPrice: Number(inlineCatPrice) || 15000,
      description: `نوع مساحة إعلانية (${trimmedName}) مضاف من بيانات الفرع`,
      defaultPhotoUrl: trimmedName.includes('واجهة') || trimmedName.includes('شاشة') ? 'facade' : trimmedName.includes('خارجية') ? 'promoter' : 'shelf',
      photos: []
    });

    const initCount = Math.max(0, Number(inlineCatInitialCount) || 1);
    setFormData(prev => ({
      ...prev,
      categoryCounts: {
        ...prev.categoryCounts,
        [createdCat.name]: initCount
      }
    }));

    if (targetBranch) {
      handleQuickBranchCategoryCountUpdate(targetBranch, createdCat.name, initCount);
    }

    setInlineCatName('');
    setInlineCatFullTitle('');
    setInlineCatDimensions('3.0م × 2.0م');
    setInlineCatPrice(15000);
    setInlineCatInitialCount(1);
    setShowInlineAddCategory(false);
    showToast(`تمت إضافة نوع المساحة الجديد "${createdCat.name}" وتفعيله بالفرع ✓`);
  };

  // بدء تعديل كاتجري قائم من داخل بيانات الفرع
  const handleStartEditInlineCategory = (catId: string) => {
    const target = spaceCategories.find(c => c.id === catId);
    if (!target) return;
    setEditingInlineCategoryId(target.id);
    setEditCatName(target.name);
    setEditCatFullTitle(target.fullTitle || target.name);
    setEditCatDimensions(target.defaultDimensions);
    setEditCatPrice(target.defaultMonthlyPrice);
  };

  // حفظ تعديل كاتجري قائم من داخل بيانات الفرع
  const handleSaveEditInlineCategory = (catId: string) => {
    const target = spaceCategories.find(c => c.id === catId);
    if (!target || !editCatName.trim()) return;
    const oldName = target.name;
    const newName = editCatName.trim();

    updateSpaceCategory(
      catId,
      {
        name: newName,
        fullTitle: editCatFullTitle.trim() || newName,
        defaultDimensions: editCatDimensions.trim() || target.defaultDimensions,
        defaultMonthlyPrice: Number(editCatPrice) || target.defaultMonthlyPrice
      },
      oldName
    );

    if (oldName !== newName) {
      setFormData(prev => {
        const nextCounts = { ...prev.categoryCounts };
        if (nextCounts[oldName] !== undefined) {
          nextCounts[newName] = nextCounts[oldName];
          delete nextCounts[oldName];
        }
        return { ...prev, categoryCounts: nextCounts };
      });
    }

    setEditingInlineCategoryId(null);
    showToast(`تم حفظ تعديلات الكاتجري "${newName}" بنجاح ✓`);
  };

  // إضافة مساحة تفصيلية للفرع مباشرة من داخل بيانات الفرع
  const handleAddInlineBranchSlot = (targetBranchId: string, targetBranchName: string) => {
    const chosenCatName = inlineSlotType || spaceCategories[0]?.name || 'واجهة زجاجية';
    const catMeta = spaceCategories.find(c => c.name === chosenCatName);
    const slotTitle = inlineSlotName.trim() || `${chosenCatName} - ${targetBranchName}`;

    addBranchSlot({
      branchId: targetBranchId,
      slotType: chosenCatName,
      slotNumberOrName: slotTitle,
      photoUrl: catMeta?.defaultPhotoUrl || (chosenCatName.includes('واجهة') ? 'facade' : 'shelf'),
      dimensions: inlineSlotDimensions.trim() || catMeta?.defaultDimensions || '2.0م × 1.5م',
      monthlyPrice: Number(inlineSlotPrice) || catMeta?.defaultMonthlyPrice || 15000,
      status: 'vacant',
      notes: `مساحة مضافة من بيانات الفرع (${chosenCatName})`
    });

    setFormData(prev => ({
      ...prev,
      categoryCounts: {
        ...prev.categoryCounts,
        [chosenCatName]: (Number(prev.categoryCounts[chosenCatName]) || 0) + 1
      }
    }));

    setInlineSlotName('');
    setShowInlineAddSlot(false);
    showToast(`تمت إضافة المساحة "${slotTitle}" (${chosenCatName}) للفرع ✓`);
  };

  // حفظ تعديل مساحة تفصيلية للفرع من داخل بيانات الفرع
  const handleSaveEditInlineSlot = (slotId: string) => {
    if (!editInlineSlotName.trim()) return;
    updateBranchSlot(slotId, {
      slotType: editInlineSlotType,
      slotNumberOrName: editInlineSlotName.trim(),
      dimensions: editInlineSlotDimensions.trim(),
      monthlyPrice: Number(editInlineSlotPrice) || 15000
    });
    setEditingInlineSlotId(null);
    showToast(`تم تحديث بيانات المساحة "${editInlineSlotName.trim()}" بنجاح ✓`);
  };

  const handleOpenAddBranch = () => {
    const nums = branches
      .map(b => parseInt(b.code.replace(/\D/g, ''), 10))
      .filter(n => !isNaN(n));
    const nextNum = nums.length > 0 ? Math.max(...nums) + 1 : branches.length + 1;
    const nextCode = `TAY-${String(nextNum).padStart(3, '0')}`;
    const defaultCounts = getBranchCategoryCounts(null, 20, 0, true);

    setFormData({
      code: nextCode,
      name: '',
      governorate: 'القاهرة',
      district: '',
      address: '',
      classTier: availableClasses[0] || 'Class A',
      customClassInput: '',
      facadeType: 'واجهة زجاجية عريضة',
      totalShelves: 20,
      digitalScreens: 0,
      managerName: '',
      phone: '',
      footfallRating: 5,
      hasOutdoorSpace: true,
      licenseNumber: '',
      glnCode: `6221388${String(nextNum).padStart(6, '0')}`,
      pharmacistInCharge: '',
      branchEmail: '',
      ownerEmail: '',
      edaManagerEmail: '',
      status: 'active',
      latitude: '',
      longitude: '',
      locationUrl: '',
      categoryCounts: defaultCounts
    });
    setShowInlineAddCategory(false);
    setEditingInlineCategoryId(null);
    setShowInlineAddSlot(false);
    setEditingInlineSlotId(null);
    setIsEditMode(false);
    setBranchToEdit(null);
    setIsBranchFormOpen(true);
  };

  const handleOpenEditBranch = (branch: Branch) => {
    if (branch.classTier && !availableClasses.includes(branch.classTier)) {
      addClassTier(branch.classTier);
    }
    const existingCounts = getBranchCategoryCounts(
      branch,
      branch.totalShelves,
      branch.digitalScreens,
      branch.hasOutdoorSpace
    );
    setBranchToEdit(branch);
    setFormData({
      code: branch.code,
      name: branch.name,
      governorate: branch.governorate,
      district: branch.district,
      address: branch.address,
      classTier: branch.classTier,
      customClassInput: '',
      facadeType: branch.facadeType,
      totalShelves: branch.totalShelves,
      digitalScreens: branch.digitalScreens,
      managerName: branch.managerName,
      phone: branch.phone,
      footfallRating: branch.footfallRating,
      hasOutdoorSpace: branch.hasOutdoorSpace,
      licenseNumber: branch.licenseNumber || '',
      glnCode: branch.glnCode || '',
      pharmacistInCharge: branch.pharmacistInCharge || '',
      branchEmail: branch.branchEmail || '',
      ownerEmail: branch.ownerEmail || '',
      edaManagerEmail: branch.edaManagerEmail || '',
      status: branch.status || 'active',
      latitude: branch.latitude !== undefined ? String(branch.latitude) : '',
      longitude: branch.longitude !== undefined ? String(branch.longitude) : '',
      locationUrl: branch.locationUrl || '',
      categoryCounts: existingCounts
    });
    setShowInlineAddCategory(false);
    setEditingInlineCategoryId(null);
    setShowInlineAddSlot(false);
    setEditingInlineSlotId(null);
    setIsEditMode(true);
    setIsBranchFormOpen(true);
  };

  const handleQuickClassChange = (branch: Branch, newClass: string) => {
    if (!newClass || newClass === branch.classTier) return;
    if (newClass === '__add_new__') {
      setShowClassManagerModal(true);
      return;
    }
    updateBranch(branch.id, { classTier: newClass });
    if (activeBranchModal && activeBranchModal.id === branch.id) {
      setActiveBranchModal({ ...activeBranchModal, classTier: newClass });
    }
    showToast(`تم تغيير كلاس "${branch.name}" إلى (${newClass}) وحفظه في قاعدة البيانات ✓`);
  };

  const handleSaveBranch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim() || !formData.code.trim() || !formData.address.trim()) {
      showToast('يرجى ملء اسم الفرع وكود الفرع والعنوان');
      return;
    }

    let finalClass = formData.classTier;
    if (formData.classTier === 'custom') {
      if (formData.customClassInput.trim()) {
        finalClass = formData.customClassInput.trim();
        addClassTier(finalClass);
      } else {
        finalClass = availableClasses[0] || 'Class A';
      }
    }

    const cleanedCounts: Record<string, number> = {};
    spaceCategories.forEach(cat => {
      cleanedCounts[cat.name] = Math.max(0, Number(formData.categoryCounts[cat.name]) || 0);
    });
    Object.entries(formData.categoryCounts).forEach(([k, v]) => {
      if (cleanedCounts[k] === undefined) {
        cleanedCounts[k] = Math.max(0, Number(v) || 0);
      }
    });

    const screenCat = spaceCategories.find(c => c.name.includes('شاشة'));
    const outdoorCat = spaceCategories.find(c => c.name.includes('خارجية'));
    const resolvedScreens = screenCat && cleanedCounts[screenCat.name] !== undefined
      ? cleanedCounts[screenCat.name]
      : (Number(formData.digitalScreens) || 0);
    const resolvedOutdoor = outdoorCat && cleanedCounts[outdoorCat.name] !== undefined
      ? cleanedCounts[outdoorCat.name] > 0
      : Boolean(formData.hasOutdoorSpace);

    const payload = {
      code: formData.code.trim(),
      name: formData.name.trim(),
      governorate: formData.governorate,
      district: formData.district.trim() || formData.governorate,
      address: formData.address.trim(),
      classTier: finalClass,
      facadeType: formData.facadeType,
      totalShelves: Number(formData.totalShelves) || 20,
      digitalScreens: resolvedScreens,
      managerName: formData.managerName.trim() || 'مدير الفرع',
      phone: formData.phone.trim() || '01000000000',
      footfallRating: Number(formData.footfallRating) || 4,
      hasOutdoorSpace: resolvedOutdoor,
      licenseNumber: formData.licenseNumber.trim(),
      glnCode: formData.glnCode.trim(),
      pharmacistInCharge: formData.pharmacistInCharge.trim(),
      branchEmail: formData.branchEmail.trim(),
      ownerEmail: formData.ownerEmail.trim(),
      edaManagerEmail: formData.edaManagerEmail.trim(),
      status: formData.status,
      latitude: formData.latitude !== '' ? Number(formData.latitude) : undefined,
      longitude: formData.longitude !== '' ? Number(formData.longitude) : undefined,
      locationUrl: formData.locationUrl.trim() || (formData.latitude && formData.longitude ? `https://maps.google.com/?q=${formData.latitude},${formData.longitude}` : undefined),
      categoryCounts: cleanedCounts
    };

    const syncSlotsForBranch = (targetBranchId: string, branchName: string) => {
      spaceCategories.forEach(cat => {
        const desiredCount = cleanedCounts[cat.name] || 0;
        const currentCatSlots = branchSlots.filter(s => s.branchId === targetBranchId && s.slotType === cat.name);
        if (desiredCount > currentCatSlots.length) {
          const toAdd = desiredCount - currentCatSlots.length;
          for (let i = 0; i < toAdd; i++) {
            const idx = currentCatSlots.length + i + 1;
            addBranchSlot({
              branchId: targetBranchId,
              slotType: cat.name,
              slotNumberOrName: `${cat.name} (${idx}) - ${branchName}`,
              photoUrl: cat.defaultPhotoUrl || (cat.name.includes('واجهة') || cat.name.includes('شاشة') ? 'facade' : cat.name.includes('خارجية') ? 'promoter' : 'shelf'),
              dimensions: cat.defaultDimensions || '2.0م × 1.5م',
              monthlyPrice: getSpacePriceForClass(cat.name, finalClass),
              status: 'vacant',
              notes: `مساحة ${cat.name} مسجلة في بيانات ${branchName} (${finalClass})`
            });
          }
        } else if (desiredCount < currentCatSlots.length) {
          const vacantToDelete = currentCatSlots.filter(s => s.status === 'vacant');
          const diff = currentCatSlots.length - desiredCount;
          vacantToDelete.slice(-diff).forEach(s => deleteBranchSlot(s.id));
        }
      });
    };

    if (isEditMode && branchToEdit) {
      updateBranch(branchToEdit.id, payload);
      syncSlotsForBranch(branchToEdit.id, payload.name);
      if (activeBranchModal && activeBranchModal.id === branchToEdit.id) {
        setActiveBranchModal({
          ...activeBranchModal,
          ...payload
        });
      }
      showToast(`تم تحديث بيانات الفرع ومساحاته الإعلانية (${payload.name}) وحفظها ✓`);
    } else {
      const created = addBranch(payload);
      syncSlotsForBranch(created.id, payload.name);
      showToast(`تمت إضافة فرع جديد (${created.name} - ${created.code}) وتجهيز مساحاته سحابياً ✓`);
    }

    setIsBranchFormOpen(false);
  };

  const handleDeleteBranch = async (branchId: string, branchName: string) => {
    const res = await deleteBranch(branchId);
    if (!res.success) {
      setConfirmDeleteId(null);
      showToast(`تعذر حذف الفرع (${branchName}): ${res.error || 'خطأ غير معروف'}`);
      return;
    }
    if (activeBranchModal && activeBranchModal.id === branchId) {
      setActiveBranchModal(null);
    }
    setConfirmDeleteId(null);
    showToast(`تم حذف الفرع (${branchName}) نهائياً بنجاح ✓`);
  };

  const handleAddNewClass = () => {
    const trimmed = newClassInput.trim();
    if (!trimmed) return;
    addClassTier(trimmed);
    setSelectedClass(trimmed);
    setNewClassInput('');
    setShowClassManagerModal(false);
    showToast(`تمت إضافة كلاس التصنيف الجديد (${trimmed}) بنجاح`);
  };

  const handleSaveAndTestAnonKey = async () => {
    setIsTestingKey(true);
    setTestKeyResult(null);
    try {
      const cleanKey = anonKeyInput.trim().replace(/^["']|["']$/g, '');
      if (!cleanKey) {
        setTestKeyResult({ ok: false, message: 'يرجى إدخال مفتاح Supabase Anon Key أولاً' });
        return;
      }

      if (cleanKey.startsWith('postgres') || cleanKey.startsWith('http') || cleanKey.includes('supabase.co')) {
        setTestKeyResult({
          ok: false,
          message: 'تنبيه: القيمة المدخلة تبدو كرابط أو عنوان قاعدة بيانات بدلاً من مفتاح API. المطلوب هو Publishable Key (sb_publishable_...) أو Anon Key (eyJ...).'
        });
        return;
      }

      const keyCheck = validateSupabaseKeyType(cleanKey);
      if (keyCheck.isSecretKey) {
        setTestKeyResult({
          ok: false,
          message: keyCheck.warning || 'تنبيه أمان: لقد قمت بإدخال مفتاح secret سري! تمنع خوادم Supabase استخدام المفاتيح السرية في المتصفح. تم ضبط واستخدام مفتاح Publishable Key العام بدلاً منه لحماية أمان بياناتك.'
        });
        return;
      }

      setSupabaseAnonKey(cleanKey);
      await configureSupabaseAnonKey(cleanKey);
      const res = await testSupabaseConnection();
      setTestKeyResult(res);
      if (res.ok) {
        showToast('تم الاتصال بقاعدة بيانات Supabase بنجاح!');
      }
    } catch (err: any) {
      setTestKeyResult({ ok: false, message: err.message || 'فشل الاتصال' });
    } finally {
      setIsTestingKey(false);
    }
  };

  const handleCopyMigrationScript = () => {
    const sql = `-- ==============================================================================
-- Schema: فروع صيدليات طاي جروب (Tay Group Branches)
-- Supabase Project Ref: rpispqlijsfroruxidsd
-- URL: https://rpispqlijsfroruxidsd.supabase.co
-- الأعمدة الأساسية المطلوبة: (id, name, location, status, manager_name)
-- ==============================================================================

-- 1. تفعيل ملحق pgcrypto للمعرفات الفريدة UUID
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 2. إنشاء جدول الفروع الأساسي بالأعمدة الخمسة المطلوبة إن لم يكن موجوداً
CREATE TABLE IF NOT EXISTS public.branches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(256) NOT NULL,
    location TEXT,
    status VARCHAR(32) DEFAULT 'active',
    manager_name VARCHAR(128)
);

-- 3. إضافة وتأكيد وجود كافة الأعمدة التكميلية لتطبيق طاي جروب
ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS code VARCHAR(64);
ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS name VARCHAR(256);
ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS location TEXT;
ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS status VARCHAR(32) DEFAULT 'active';
ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS manager_name VARCHAR(128);
ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS governorate VARCHAR(64) DEFAULT 'القاهرة';
ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS district VARCHAR(128) DEFAULT '';
ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS address TEXT DEFAULT '';
ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS class_tier VARCHAR(32) DEFAULT 'Class A';
ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS facade_type VARCHAR(64) DEFAULT 'واجهة زجاجية عريضة';
ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS total_shelves INT DEFAULT 30;
ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS digital_screens INT DEFAULT 0;
ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS phone VARCHAR(32);
ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS footfall_rating INT DEFAULT 3;
ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS has_outdoor_space BOOLEAN DEFAULT FALSE;
ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS license_number VARCHAR(64);
ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS gln_code VARCHAR(32);
ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS pharmacist_in_charge VARCHAR(128);
ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION;
ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION;
ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS location_url TEXT;
ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();
ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

-- 4. إزالة أي قيد فحص مقيد على class_tier لتمكين كافة التصنيفات
ALTER TABLE public.branches DROP CONSTRAINT IF EXISTS branches_class_tier_check;

-- 5. إعداد الفهرس الفريد على كود الفرع code
CREATE UNIQUE INDEX IF NOT EXISTS branches_code_unique_idx ON public.branches (code);

-- 6. إعداد سياسات أمان مستوى الصفوف (Row Level Security - RLS)
ALTER TABLE public.branches ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public read on branches" ON public.branches;
CREATE POLICY "Allow public read on branches" ON public.branches FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Allow public insert on branches" ON public.branches;
CREATE POLICY "Allow public insert on branches" ON public.branches FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public update on branches" ON public.branches;
CREATE POLICY "Allow public update on branches" ON public.branches FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public delete on branches" ON public.branches;
CREATE POLICY "Allow public delete on branches" ON public.branches FOR DELETE TO anon, authenticated USING (true);

GRANT ALL ON TABLE public.branches TO anon, authenticated, service_role;

-- 7. إنشاء دالة التهيئة الشاملة في Supabase (Self-Contained & Resilient)
CREATE OR REPLACE FUNCTION public.init_branches_table()
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    inserted_count INT := 0;
BEGIN
    CREATE EXTENSION IF NOT EXISTS "pgcrypto";

    CREATE TABLE IF NOT EXISTS public.branches (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        name VARCHAR(256) NOT NULL,
        location TEXT,
        status VARCHAR(32) DEFAULT 'active',
        manager_name VARCHAR(128)
    );

    ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS code VARCHAR(64);
    ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS name VARCHAR(256);
    ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS location TEXT;
    ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS status VARCHAR(32) DEFAULT 'active';
    ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS manager_name VARCHAR(128);
    ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS governorate VARCHAR(64) DEFAULT 'القاهرة';
    ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS district VARCHAR(128) DEFAULT '';
    ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS address TEXT DEFAULT '';
    ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS class_tier VARCHAR(32) DEFAULT 'Class A';
    ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS facade_type VARCHAR(64) DEFAULT 'واجهة زجاجية عريضة';
    ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS total_shelves INT DEFAULT 30;
    ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS digital_screens INT DEFAULT 0;
    ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS phone VARCHAR(32);
    ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS footfall_rating INT DEFAULT 3;
    ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS has_outdoor_space BOOLEAN DEFAULT FALSE;
    ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS license_number VARCHAR(64);
    ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS gln_code VARCHAR(32);
    ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS pharmacist_in_charge VARCHAR(128);
    ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION;
    ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION;
    ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS location_url TEXT;
    ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();
    ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

    -- إزالة قيد الفحص القديم على class_tier إن وجد
    ALTER TABLE public.branches DROP CONSTRAINT IF EXISTS branches_class_tier_check;

    CREATE UNIQUE INDEX IF NOT EXISTS branches_code_unique_idx ON public.branches (code);

    NOTIFY pgrst, 'reload schema';

    RETURN json_build_object(
        'status', 'success',
        'message', 'تمت تهيئة هيكل جدول فروع طاي جروب الرسمي بنجاح',
        'rows_affected', inserted_count
    );
EXCEPTION WHEN OTHERS THEN
    RETURN json_build_object(
        'status', 'error',
        'message', SQLERRM,
        'detail', SQLSTATE
    );
END;
$$;

-- 7. منح الصلاحية لاستدعاء دالة تهيئة الجدول
GRANT EXECUTE ON FUNCTION public.init_branches_table() TO anon, authenticated, service_role;`;

    navigator.clipboard.writeText(sql);
    setCopiedMigrationSql(true);
    setTimeout(() => setCopiedMigrationSql(false), 2500);
    showToast('تم نسخ كود هيكل جدول الفروع الرسمي SQL بنجاح');
  };

  const handleInitSeedData = async () => {
    const config = getSupabaseConfig();
    if (!config.isConfigured) {
      setShowSupabaseModal(true);
      showToast('يرجى إدخال مفتاح Supabase Anon Key أولاً لتمكين التهيئة');
      return;
    }

    setIsInitializingSeed(true);
    try {
      const res = await initSupabaseBranchesWithSeed();
      if (res.success) {
        showToast(res.message);
      } else {
        showToast(`تنبيه: ${res.message}`);
      }
    } catch (err: any) {
      showToast(`فشلت التهيئة: ${err?.message || 'خطأ غير معروف'}`);
    } finally {
      setIsInitializingSeed(false);
    }
  };

  const handleSyncToCloud = async () => {
    const config = getSupabaseConfig();
    if (!config.isConfigured) {
      setShowSupabaseModal(true);
      showToast('يرجى إدخال مفتاح Supabase Anon Key أولاً لتمكين المزامنة');
      return;
    }
    const res = await syncAllToSupabase();
    if (res.success) {
      showToast(res.message);
    } else {
      showToast(`تنبيه: ${res.message || 'تعذر الرفع'}`);
    }
  };

  const handleReloadFromCloud = async () => {
    const config = getSupabaseConfig();
    if (!config.isConfigured) {
      setShowSupabaseModal(true);
      showToast('يرجى إدخال مفتاح Supabase Anon Key أولاً للتحميل من السحابة');
      return;
    }
    await reloadBranchesFromCloud();
    showToast('تم تحديث بيانات الفروع من Supabase');
  };

  // حساب التوزيع الجغرافي الفعلي لفروع طاي الـ 75
  const governorates = [
    { id: 'all', label: `جميع الفروع (${branches.length})` },
    { id: 'الإسكندرية', label: `الإسكندرية (${branches.filter(b => b.governorate === 'الإسكندرية').length})` },
    { id: 'القناة', label: `القناة وبورسعيد (${branches.filter(b => b.governorate === 'القناة').length})` },
    { id: 'الدلتا', label: `الدلتا والبحيرة (${branches.filter(b => b.governorate === 'الدلتا').length})` },
    { id: 'الجيزة', label: `الجيزة وأكتوبر (${branches.filter(b => b.governorate === 'الجيزة').length})` },
    { id: 'القاهرة', label: `القاهرة الكبرى (${branches.filter(b => b.governorate === 'القاهرة').length})` },
  ];

  const filteredBranches = branches.filter((branch) => {
    const matchGov = selectedGov === 'all' || branch.governorate === selectedGov;
    const matchClass = selectedClass === 'all' || branch.classTier === selectedClass;
    const matchStatus = selectedStatus === 'all' || (branch.status || 'active') === selectedStatus;
    const matchSearch = 
      branch.name.toLowerCase().includes(search.toLowerCase()) ||
      branch.code.toLowerCase().includes(search.toLowerCase()) ||
      branch.district.toLowerCase().includes(search.toLowerCase()) ||
      branch.address.toLowerCase().includes(search.toLowerCase()) ||
      (branch.licenseNumber && branch.licenseNumber.includes(search)) ||
      (branch.glnCode && branch.glnCode.includes(search)) ||
      (branch.branchEmail && branch.branchEmail.toLowerCase().includes(search.toLowerCase())) ||
      (branch.ownerEmail && branch.ownerEmail.toLowerCase().includes(search.toLowerCase())) ||
      (branch.edaManagerEmail && branch.edaManagerEmail.toLowerCase().includes(search.toLowerCase())) ||
      branch.managerName.toLowerCase().includes(search.toLowerCase());
    return matchGov && matchClass && matchStatus && matchSearch;
  });

  // حساب الحجوزات الخاصة بهذا الفرع
  const getBranchBookings = (branchId: string) => {
    return bookings.filter(b => b.branchId === branchId && (b.status === 'active' || b.status === 'confirmed'));
  };

  const myBranch = branches[0] || null;
  const myBranchSlots = React.useMemo(
    () => (myBranch ? branchSlots.filter(s => s.branchId === myBranch.id) : []),
    [branchSlots, myBranch]
  );
  const myBranchReports = React.useMemo(
    () =>
      myBranch
        ? fieldReports.filter(
            r => r.branchId === myBranch.id && r.photoUrl && (r.photoUrl.startsWith('http') || isPendingMediaRef(r.photoUrl))
          )
        : [],
    [fieldReports, myBranch]
  );
  const myBranchInspections = React.useMemo(
    () => (myBranch ? inspections.filter(i => i.branchId === myBranch.id) : []),
    [inspections, myBranch]
  );
  const myBranchIndoorEvents = React.useMemo(
    () =>
      myBranch
        ? events.filter(
            e =>
              e.scope === 'internal_branch' &&
              (e.branchId === myBranch.id || (e.branchIds && e.branchIds.includes(myBranch.id)))
          )
        : [],
    [events, myBranch]
  );
  const myBranchPromoters = React.useMemo(
    () => (myBranch ? permanentPromoters.filter(p => p.branchId === myBranch.id) : []),
    [permanentPromoters, myBranch]
  );

  // تهيئة مساحات الفرع تلقائياً لحساب الفرع إن لم تكن مهيأة لتمكينه من رفع الصور عليها
  React.useEffect(() => {
    if (isBranchUser && myBranch && myBranchSlots.length === 0) {
      initializeBranchSlots(myBranch.id);
    }
  }, [isBranchUser, myBranch, myBranchSlots.length, initializeBranchSlots]);

  const handleSelectBranchPhotoFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelectedPhotoFile(file);
    const objectUrl = URL.createObjectURL(file);
    setPhotoPreviewUrl(prev => {
      if (prev && prev.startsWith('blob:')) {
        try { URL.revokeObjectURL(prev); } catch { /* ignore */ }
      }
      return objectUrl;
    });
  };

  const handleBranchPhotoFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!myBranch || !selectedPhotoFile) {
      showToast('يرجى اختيار صورة أولاً لرفعها للفرع');
      return;
    }

    setIsUploadingBranchPhoto(true);
    try {
      const uploaded = await uploadPhoto(selectedPhotoFile, 'slots');
      const targetSlot = myBranchSlots.find(s => s.id === selectedUploadSlotId);

      if (targetSlot) {
        updateBranchSlotPhoto(targetSlot.id, uploaded.url);
      }

      addFieldReport({
        branchId: myBranch.id,
        branchName: myBranch.name,
        title: targetSlot
          ? `صورة مساحة: ${targetSlot.slotNumberOrName} (${targetSlot.slotType})`
          : `صورة ميدانية للفرع (${myBranch.code})`,
        category: targetSlot && targetSlot.slotType.includes('رف') ? 'تجهيز أرفف' : 'تركيب واجهة',
        assignedStaff: currentUser?.name || myBranch.pharmacistInCharge || myBranch.managerName,
        photoUrl: uploaded.url,
        status: 'verified',
        notes:
          photoUploadCaption.trim() ||
          (targetSlot
            ? `توثيق فوتوغرافي للمساحة الإعلانية (${targetSlot.slotNumberOrName}) بفرع ${myBranch.name}`
            : `توثيق فوتوغرافي للفرع والواجهات الداخلية والخارجية - ${myBranch.name}`)
      });

      setSelectedPhotoFile(null);
      setPhotoPreviewUrl(null);
      setPhotoUploadCaption('');
      showToast(
        uploaded.isCloudStorage
          ? 'تم رفع وحفظ الصورة للفرع ومزامنتها سحابياً بنجاح ✓'
          : 'تم رفع وحفظ الصورة للفرع بنجاح ✓'
      );
    } finally {
      setIsUploadingBranchPhoto(false);
    }
  };

  const handleLaunchBranchInspectionTasks = (branchToInspect: Branch) => {
    try {
      sessionStorage.setItem('tay_start_branch_inspection_task', branchToInspect.id);
    } catch {
      // ignore storage errors
    }
    setSelectedBranchId(branchToInspect.id);
    setActiveTab('inspection');
  };

  return (
    <div className="space-y-6">
      
      {/* التبديل بين بيانات الفرع ونموذج رفع الصور واستوديو المساحات */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-2.5 rounded-2xl border border-orange-100 shadow-xs">
        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => setViewMode('directory')}
            className={`flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer ${
              viewMode === 'directory'
                ? 'bg-gradient-to-r from-orange-700 via-orange-600 to-amber-600 text-white shadow-sm'
                : 'text-slate-600 hover:bg-orange-50 hover:text-orange-950'
            }`}
          >
            <Store className="w-4 h-4" />
            <span>
              {isBranchUser
                ? `ملف الفرع ونموذج رفع الصور والتفتيش (${myBranch?.code || currentUser?.branchCode || ''})`
                : 'دليل شبكة الفروع الرسمية (75 فرعاً)'}
            </span>
          </button>

          <button
            onClick={() => {
              setViewMode('slots_visualizer');
              if (!visualizerBranchId && branches[0]) {
                setVisualizerBranchId(branches[0].id);
              }
            }}
            className={`flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer ${
              viewMode === 'slots_visualizer'
                ? 'bg-gradient-to-r from-orange-700 via-orange-600 to-amber-600 text-white shadow-sm'
                : 'text-orange-950 bg-orange-50/70 hover:bg-orange-100 border border-orange-200'
            }`}
          >
            <Camera className="w-4 h-4 text-orange-500" />
            <span>
              {isBranchUser
                ? 'إضافة صور للمساحات الإعلانية بالفرع فقط'
                : 'استوديو تصوير الواجهات والأرفف وتسكين العقود'}
            </span>
          </button>

          {isBranchUser && myBranch && (
            <button
              onClick={() => handleLaunchBranchInspectionTasks(myBranch)}
              className="flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl bg-teal-700 hover:bg-teal-800 text-white transition-all shadow-xs cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>إجراء التفتيش الصيدلي (نظام المهام المسجل للفرع)</span>
            </button>
          )}
        </div>

        <span className="text-xs text-orange-950/80 font-bold px-2 flex items-center gap-1">
          <Flame className="w-3.5 h-3.5 text-orange-500" />
          <span>
            {isBranchUser
              ? `حساب الفرع (${currentUser?.branchCode}): عرض البيانات فقط · رفع الصور · التفتيش الصيدلي · مواعيد الإيفينتات والبروموتر`
              : 'سجلات التراخيص والكود المكاني GLN الرسمية'}
          </span>
        </span>
      </div>

      {viewMode === 'slots_visualizer' ? (
        <BranchSpaceVisualizer 
          branchId={visualizerBranchId || selectedBranchId || undefined} 
          onClose={() => setViewMode('directory')}
        />
      ) : isBranchUser && myBranch ? (
        <div className="space-y-6">
          {/* 1. بطاقة البيانات التعريفية للفرع — قراءة فقط بدون أي أزرار تعديل */}
          <div className="bg-white rounded-2xl border border-orange-200/80 shadow-xs overflow-hidden">
            <div className="p-4 sm:p-5 bg-gradient-to-l from-orange-950 via-slate-900 to-slate-950 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <span className="font-mono text-xs font-extrabold bg-orange-500/20 text-orange-200 px-2.5 py-0.5 rounded border border-orange-400/30">
                    {myBranch.code}
                  </span>
                  <span className="text-xs font-bold bg-amber-500/20 text-amber-300 border border-amber-400/30 px-2.5 py-0.5 rounded">
                    {myBranch.classTier}
                  </span>
                  <span className="text-xs text-slate-300">
                    {myBranch.governorate} · {myBranch.district}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>بيانات معتمدة (للاطلاع فقط بدون تعديل)</span>
                  </span>
                </div>
                <h1 className="text-lg sm:text-xl font-extrabold text-white">{myBranch.name}</h1>
                <p className="text-xs text-slate-300 mt-0.5 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-orange-400 shrink-0" />
                  <span>{myBranch.address}</span>
                </p>
              </div>

              {(myBranch.locationUrl || (myBranch.latitude && myBranch.longitude)) && (
                <a
                  href={myBranch.locationUrl || `https://maps.google.com/?q=${myBranch.latitude},${myBranch.longitude}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold border border-white/15 shrink-0 self-start sm:self-center"
                >
                  <Navigation className="w-3.5 h-3.5 text-orange-300" />
                  <span>موقع الفرع على الخريطة</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>

            <div className="p-4 sm:p-5 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs bg-slate-50/70">
              <div className="bg-white p-3 rounded-xl border border-slate-200/80">
                <span className="text-slate-400 block text-[10px]">رقم الترخيص الصيدلي</span>
                <strong className="font-mono text-slate-900 text-xs mt-0.5 block">
                  #{myBranch.licenseNumber || 'ساري'}
                </strong>
              </div>
              <div className="bg-white p-3 rounded-xl border border-slate-200/80">
                <span className="text-slate-400 block text-[10px]">الكود المكاني GLN</span>
                <strong className="font-mono text-slate-900 text-xs mt-0.5 block">
                  {myBranch.glnCode || '6221388000000'}
                </strong>
              </div>
              <div className="bg-white p-3 rounded-xl border border-slate-200/80">
                <span className="text-slate-400 block text-[10px]">الصيدلي المسؤول / المدير</span>
                <strong className="text-slate-900 text-xs mt-0.5 block truncate">
                  {myBranch.pharmacistInCharge || myBranch.managerName}
                </strong>
              </div>
              <div className="bg-white p-3 rounded-xl border border-slate-200/80">
                <span className="text-slate-400 block text-[10px]">هاتف التواصل</span>
                <strong className="font-mono text-slate-900 text-xs mt-0.5 block" dir="ltr">
                  {myBranch.phone}
                </strong>
              </div>
              <div className="bg-white p-3 rounded-xl border border-slate-200/80">
                <span className="text-slate-400 block text-[10px]">إجمالي الأرفف والشاشات</span>
                <strong className="font-mono text-slate-900 text-xs mt-0.5 block">
                  {myBranch.totalShelves} رف · {myBranch.digitalScreens} شاشة
                </strong>
              </div>
              <div className="bg-white p-3 rounded-xl border border-slate-200/80">
                <span className="text-slate-400 block text-[10px]">نوع الواجهة</span>
                <strong className="text-slate-900 text-xs mt-0.5 block truncate">
                  {myBranch.facadeType}
                </strong>
              </div>
            </div>
          </div>

          {/* 2. الشبكة الرئيسية: نموذج رفع الصور فقط + نظام مهام التفتيش الصيدلي المسجل للفرع */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* نموذج رفع صور للفرع والمساحات فقط (7 أعمدة) */}
            <div className="lg:col-span-7 bg-white rounded-2xl border border-orange-200 shadow-xs p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-orange-100">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-xl bg-orange-100 text-orange-700 flex items-center justify-center shrink-0">
                    <Camera className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-extrabold text-slate-900">
                      نموذج رفع صور الفرع والمساحات الإعلانية فقط
                    </h2>
                    <p className="text-xs text-slate-500">
                      متاح لحساب الفرع رفع صور الواجهات والأرفف والمساحات فقط دون تعديل البيانات التعريفية للفرع
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setVisualizerBranchId(myBranch.id);
                    setSelectedBranchId(myBranch.id);
                    setViewMode('slots_visualizer');
                  }}
                  className="px-3 py-1.5 rounded-xl bg-orange-50 hover:bg-orange-100 text-orange-900 border border-orange-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Layers className="w-3.5 h-3.5 text-orange-600" />
                  <span>عرض كل المساحات ({myBranchSlots.length})</span>
                </button>
              </div>

              <form onSubmit={handleBranchPhotoFormSubmit} className="space-y-4 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      اختر المكان / المساحة الإعلانية بالفرع:
                    </label>
                    <select
                      value={selectedUploadSlotId}
                      onChange={(e) => setSelectedUploadSlotId(e.target.value)}
                      className="w-full border border-slate-300 rounded-xl p-2.5 bg-white font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
                    >
                      <option value="general_branch">صورة عامة لواجهة / داخل الفرع ({myBranch.code})</option>
                      {myBranchSlots.map((slot) => (
                        <option key={slot.id} value={slot.id}>
                          {slot.slotNumberOrName} — ({slot.slotType})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      ملاحظة أو بيان الصورة المرفوعة (اختياري):
                    </label>
                    <input
                      type="text"
                      value={photoUploadCaption}
                      onChange={(e) => setPhotoUploadCaption(e.target.value)}
                      placeholder="مثال: صورة حديثة لواجهة الفرع أو ستاند العرض بعد الترتيب..."
                      className="w-full border border-slate-300 rounded-xl p-2.5 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
                    />
                  </div>
                </div>

                <div className="border-2 border-dashed border-orange-200 bg-orange-50/40 rounded-2xl p-4 flex flex-col sm:flex-row items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    {photoPreviewUrl ? (
                      <img
                        src={photoPreviewUrl}
                        alt="معاينة الصورة"
                        className="w-20 h-16 object-cover rounded-xl border border-orange-300 shadow-xs shrink-0"
                      />
                    ) : (
                      <div className="w-16 h-14 rounded-xl bg-white border border-orange-200 flex items-center justify-center text-orange-400 shrink-0">
                        <Camera className="w-6 h-6" />
                      </div>
                    )}
                    <div>
                      <span className="font-bold text-slate-900 block">
                        {selectedPhotoFile ? selectedPhotoFile.name : 'اختر صورة واضحة للفرع أو المساحة الإعلانية'}
                      </span>
                      <span className="text-[11px] text-slate-500 block mt-0.5">
                        يتم حفظ الصورة وربطها مباشرة بملف الفرع ({myBranch.code}) في النظام والسحابة
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <label className="cursor-pointer px-3.5 py-2 rounded-xl bg-white hover:bg-orange-50 text-orange-900 border border-orange-300 font-bold text-xs shadow-2xs transition-colors">
                      <span>اختيار صورة</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleSelectBranchPhotoFile}
                        className="hidden"
                      />
                    </label>

                    <button
                      type="submit"
                      disabled={!selectedPhotoFile || isUploadingBranchPhoto}
                      className="px-4 py-2 rounded-xl bg-gradient-to-r from-orange-700 to-amber-600 hover:from-orange-800 hover:to-amber-700 disabled:opacity-50 text-white font-extrabold text-xs flex items-center gap-1.5 shadow-sm cursor-pointer"
                    >
                      {isUploadingBranchPhoto ? (
                        <>
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          <span>جاري الرفع...</span>
                        </>
                      ) : (
                        <>
                          <UploadCloud className="w-4 h-4" />
                          <span>رفع وحفظ الصورة للفرع</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </form>

              {/* معرض الصور المرفوعة للفرع والمساحات (للاطلاع فقط بدون حذف أو تعديل بيانات) */}
              <div className="pt-3 border-t border-slate-100 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-800">
                    الصور والمساحات الموثقة بفرع {myBranch.name}:
                  </span>
                  <span className="text-[11px] font-mono text-slate-500">
                    {myBranchSlots.filter(s => Boolean(s.photoUrl)).length} مساحة مصورة · {myBranchReports.length} صورة ميدانية
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-60 overflow-y-auto pr-0.5">
                  {myBranchSlots.map((slot) => (
                    <div
                      key={slot.id}
                      className="p-2 rounded-xl border border-slate-200 bg-slate-50/70 flex items-center gap-2 text-xs"
                    >
                      <PhotoRenderer
                        photoKey={slot.photoUrl}
                        title={slot.slotNumberOrName}
                        category={slot.slotType}
                        className="w-12 h-11 rounded-lg shrink-0"
                        onSaveEditedPhoto={(editedUrl) => {
                          updateBranchSlotPhoto(slot.id, editedUrl);
                          setToastMessage(`تم حفظ التعديلات والرسومات التوضيحية على صورة "${slot.slotNumberOrName}" بنجاح`);
                        }}
                      />
                      <div className="min-w-0 flex-1">
                        <span className="font-bold text-slate-900 block truncate text-[11px]">
                          {slot.slotNumberOrName}
                        </span>
                        <span className="text-[10px] text-slate-500 block truncate">{slot.slotType}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* نظام مهام التفتيش الصيدلي المسجل للفرع + متابعة مواعيد الإيفينتات والبروموتر (5 أعمدة) */}
            <div className="lg:col-span-5 space-y-6">
              {/* بطاقة ربط زر إجراء التفتيش الصيدلي بنظام المهام المسجل للفرع */}
              <div className="bg-white rounded-2xl border border-teal-200 shadow-xs p-5 space-y-4">
                <div className="flex items-start justify-between gap-3 pb-3 border-b border-teal-100">
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-xl bg-teal-100 text-teal-800 flex items-center justify-center shrink-0">
                      <ShieldCheck className="w-5 h-5" />
                    </div>
                    <div>
                      <span className="text-[10px] font-bold bg-teal-50 text-teal-800 border border-teal-200 px-2 py-0.5 rounded">
                        مرتبط بنظام المهام المسجل للفرع
                      </span>
                      <h2 className="text-base font-extrabold text-slate-900 mt-0.5">
                        مهام التفتيش الصيدلي المسجلة للفرع
                      </h2>
                    </div>
                  </div>
                  <span className="font-mono text-xs font-extrabold text-teal-900 bg-teal-50 border border-teal-200 px-2.5 py-1 rounded-lg">
                    {inspectionTemplates.length} مهمة فحص
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center text-xs">
                  <div className="p-2.5 rounded-xl bg-sky-50 border border-sky-200/80">
                    <span className="text-[10px] text-sky-800 font-semibold block">الأدوات والتجهيزات</span>
                    <strong className="font-mono text-sm font-extrabold text-sky-950">
                      {inspectionTemplates.filter(t => t.category === 'tools').length} مهام
                    </strong>
                  </div>
                  <div className="p-2.5 rounded-xl bg-teal-50 border border-teal-200/80">
                    <span className="text-[10px] text-teal-800 font-semibold block">اشتراطات هيئة الدواء</span>
                    <strong className="font-mono text-sm font-extrabold text-teal-950">
                      {inspectionTemplates.filter(t => t.category === 'eda_regulations').length} مهام
                    </strong>
                  </div>
                  <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200/80">
                    <span className="text-[10px] text-amber-900 font-semibold block">تعليمات الصرف</span>
                    <strong className="font-mono text-sm font-extrabold text-amber-950">
                      {inspectionTemplates.filter(t => t.category === 'dispensing_instructions').length} مهام
                    </strong>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs flex items-center justify-between">
                  <div>
                    <span className="text-slate-500 block text-[11px]">آخر تقييم تفتيش مسجل للفرع:</span>
                    <strong className="text-slate-900 font-bold">
                      {myBranchInspections[0]
                        ? `بتاريخ ${myBranchInspections[0].inspectionDate} (${myBranchInspections[0].inspectionType})`
                        : 'لم يتم تسجيل زيارة بعد — المهمة جاهزة للتنفيذ'}
                    </strong>
                  </div>
                  {myBranchInspections[0] && (
                    <span className="font-mono font-extrabold text-xs px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800">
                      %{myBranchInspections[0].scorePercentage}
                    </span>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => handleLaunchBranchInspectionTasks(myBranch)}
                    className="w-full sm:flex-1 py-2.5 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-extrabold flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>إجراء التفتيش الصيدلي للفرع (فتح قائمة المهام)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedBranchId(myBranch.id);
                      setActiveTab('inspection');
                    }}
                    className="w-full sm:w-auto py-2.5 px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
                  >
                    سجل القرارات ({myBranchInspections.length})
                  </button>
                </div>
              </div>

              {/* بطاقة متابعة مواعيد الإيفينتات داخل الفرع والبروموتر فقط */}
              <div className="bg-white rounded-2xl border border-emerald-200 shadow-xs p-5 space-y-3.5">
                <div className="flex items-center justify-between pb-2.5 border-b border-emerald-100">
                  <div className="flex items-center gap-2">
                    <Calendar className="w-5 h-5 text-emerald-700" />
                    <div>
                      <h3 className="text-sm font-extrabold text-slate-900">
                        مواعيد الإيفينتات داخل الفرع والبروموتر فقط
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        متابعة جدول فعاليات الفرع الداخلية ومواعيد حضور البروموترز
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 px-2.5 py-0.5 rounded-lg">
                    {myBranchIndoorEvents.length} إيفينت · {myBranchPromoters.length} بروموتر
                  </span>
                </div>

                <div className="space-y-1.5 text-xs">
                  {myBranchIndoorEvents.slice(0, 2).map((ev) => (
                    <div
                      key={ev.id}
                      className="p-2.5 rounded-xl bg-emerald-50/50 border border-emerald-100 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <span className="font-bold text-slate-900 block truncate">{ev.title}</span>
                        <span className="text-[11px] text-slate-500">
                          {ev.companyName} · <strong className="font-mono text-emerald-800">{ev.startDate} ← {ev.endDate}</strong>
                        </span>
                      </div>
                      <span className="text-[10px] font-bold bg-white border border-emerald-200 text-emerald-800 px-2 py-0.5 rounded shrink-0">
                        {ev.promoters.length} بروموتر
                      </span>
                    </div>
                  ))}
                  {myBranchIndoorEvents.length === 0 && (
                    <p className="text-xs text-slate-500 bg-slate-50 p-3 rounded-xl text-center">
                      لا توجد إيفينتات داخلية مسجلة حالياً بهذا الفرع
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setActiveTab('events')}
                  className="w-full py-2.5 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-extrabold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Calendar className="w-4 h-4" />
                  <span>متابعة جدول مواعيد الإيفينتات والبروموتر داخل الفرع ←</span>
                </button>
              </div>
            </div>
          </div>

          {toastMessage && (
            <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-slate-950 text-white px-5 py-3 rounded-2xl shadow-2xl border border-orange-500/40 flex items-center gap-3 text-xs font-bold">
              <span className="w-6 h-6 rounded-full bg-emerald-500 text-slate-950 flex items-center justify-center shrink-0">
                <Check className="w-3.5 h-3.5 stroke-[3]" />
              </span>
              <span>{toastMessage}</span>
            </div>
          )}
        </div>
      ) : (
        <>
          {/* شريط المزامنة السحابية وقاعدة بيانات Supabase المباشرة */}
          <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 text-white p-3.5 sm:p-4 rounded-2xl border border-slate-700/60 shadow-md">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500/20 to-teal-500/20 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
                  <Database className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-extrabold text-sm text-white">قاعدة بيانات Supabase السحابية</span>
                    <span className="font-mono text-[11px] bg-slate-800 text-slate-300 px-2 py-0.5 rounded border border-slate-700">
                      مشروع: rpispqlijsfroruxidsd
                    </span>

                    {supabaseStatus === 'connected' && (
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                        <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                        <span>متصل سحابياً (Live Cloud)</span>
                      </span>
                    )}

                    {supabaseStatus === 'checking' && (
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30">
                        <RefreshCw className="w-3 h-3 animate-spin" />
                        <span>جاري فحص الاتصال...</span>
                      </span>
                    )}

                    {(supabaseStatus === 'unconfigured' || supabaseStatus === 'error') && (
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-200 border border-amber-500/30">
                        <Wifi className="w-3 h-3 text-amber-400" />
                        <span>الوضع المحلي التلقائي النشط</span>
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-300 mt-0.5">
                    {supabaseMessage}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <button
                  onClick={handleSyncToCloud}
                  disabled={isSyncingToCloud}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-xl transition-all shadow-xs cursor-pointer"
                  title="مزامنة كافة الجداول الـ 9 والصور إلى قاعدة بيانات Supabase"
                >
                  {isSyncingToCloud ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <UploadCloud className="w-3.5 h-3.5" />}
                  <span>{isSyncingToCloud ? 'جاري رفع الجداول الـ 9...' : 'مزامنة كافة الجداول والصور (9 جداول)'}</span>
                </button>

                <button
                  onClick={handleReloadFromCloud}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl transition-all border border-slate-700 cursor-pointer"
                  title="تحديث واستدعاء الفروع الحقيقية من Supabase"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-slate-400" />
                  <span>تحديث من السحابة</span>
                </button>
              </div>

            </div>

            {/* تنبيه إذا تم إدخال مفتاح سري محظور بالمتصفح */}
            {getSupabaseConfig().isSecretKey && (
              <div className="mt-3 pt-3 border-t border-rose-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-rose-500/15 -mx-1 px-3 py-2 rounded-xl border border-rose-500/30 text-xs text-rose-200">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>تنبيه أمان: تم إدخال مفتاح <strong>service_role سري</strong> محظور بالمتصفح. يرجى استبداله بمفتاح <strong>anon public</strong> العام.</span>
                </div>
                <button
                  onClick={() => setShowSupabaseModal(true)}
                  className="px-3 py-1 bg-rose-500 hover:bg-rose-400 text-white font-extrabold rounded-lg transition-colors whitespace-nowrap text-[11px] cursor-pointer self-start sm:self-auto shadow-xs"
                >
                  استبدال المفتاح الآن ←
                </button>
              </div>
            )}

            {/* تنبيه سريع إذا لم يتم إدخال المفتاح بعد */}
            {!getSupabaseConfig().isConfigured && !getSupabaseConfig().isSecretKey && (
              <div className="mt-3 pt-3 border-t border-slate-700/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-amber-500/10 -mx-1 px-3 py-2 rounded-xl border border-amber-500/20 text-xs text-amber-200">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>خطوة واحدة لتفعيل المزامنة: يرجى إدخال مفتاح <strong>Anon Public Key</strong> لمشروعك السحابي (rpispqlijsfroruxidsd).</span>
                </div>
                <button
                  onClick={() => setShowSupabaseModal(true)}
                  className="px-3 py-1 bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold rounded-lg transition-colors whitespace-nowrap text-[11px] cursor-pointer self-start sm:self-auto shadow-xs"
                >
                  تهيئة المفتاح الآن ←
                </button>
              </div>
            )}
          </div>

          {/* العنوان وأدوات البحث والإضافة */}
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-2 border-b border-orange-100">
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
                  <span>شبكة فروع صيدليات طاي جروب</span>
                  <span className="text-xs bg-orange-100 text-orange-900 px-2.5 py-0.5 rounded-full font-mono font-bold">
                    {branches.length} فرعاً مسجلاً
                  </span>
                </h1>
                {filteredBranches.length !== branches.length && (
                  <span className="text-xs bg-slate-100 text-slate-700 px-2 py-0.5 rounded font-mono font-semibold">
                    {filteredBranches.length} مطابق
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-600 mt-0.5">
                تصفح وتعديل بيانات الفروع والكلاسات، وإضافة فروع جديدة للمنظومة مع تهيئة مساحاتها التعاقدية فوراً
              </p>
            </div>

            {/* الإجراءات: إضافة فرع + بحث سريع */}
            <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto">
              {canManageBranches && (
                <>
                  <button
                    onClick={handleOpenAddBranch}
                    className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-gradient-to-r from-orange-700 via-orange-600 to-amber-600 hover:from-orange-800 hover:to-amber-700 rounded-xl transition-all shadow-md shadow-orange-950/20 shrink-0 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>إضافة فرع جديد</span>
                  </button>

                  <button
                    onClick={() => setShowClassManagerModal(true)}
                    className="flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-orange-950 bg-orange-50 hover:bg-orange-100 rounded-xl transition-colors border border-orange-200 shrink-0 cursor-pointer"
                    title="إدارة كلاسات وتصنيفات الفروع"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5 text-orange-600" />
                    <span>إدارة الكلاسات</span>
                  </button>
                </>
              )}

              {/* حقل البحث السريع */}
              <div className="relative flex-1 md:w-72">
                <Search className="w-4 h-4 text-orange-500 absolute right-3 top-2.5" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="بحث: اسم الفرع، الكود، الترخيص، GLN..."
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
          </div>

          {/* أشرطة الفلترة المتعددة */}
          <div className="space-y-2.5 bg-white p-3 rounded-xl border border-orange-100 shadow-xs">
            
            <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-3">
              {/* فلترة المحافظات كأزرار تحكم */}
              <div className="flex items-center gap-1.5 overflow-x-auto w-full pb-1 lg:pb-0 scrollbar-none">
                <span className="text-xs font-semibold text-slate-500 shrink-0 flex items-center gap-1 ml-1">
                  <Filter className="w-3.5 h-3.5 text-orange-500" />
                  <span>المحافظة:</span>
                </span>
                {governorates.map((gov) => (
                  <button
                    key={gov.id}
                    onClick={() => setSelectedGov(gov.id)}
                    className={`px-3 py-1 text-xs rounded-xl transition-all whitespace-nowrap ${
                      selectedGov === gov.id
                        ? 'bg-gradient-to-r from-orange-700 via-orange-600 to-amber-600 text-white font-bold shadow-xs'
                        : 'bg-orange-50/70 text-slate-700 hover:bg-orange-100 hover:text-orange-950 border border-orange-100'
                    }`}
                  >
                    {gov.label}
                  </button>
                ))}
              </div>

              {/* تصنيف الفئة / الكلاس للفرع ديناميكياً */}
              <div className="flex items-center gap-1 shrink-0 text-xs overflow-x-auto max-w-full pb-1 lg:pb-0">
                <span className="text-slate-500 font-semibold ml-1 shrink-0">الكلاس:</span>
                <button
                  onClick={() => setSelectedClass('all')}
                  className={`px-2.5 py-1 rounded-lg transition-colors font-semibold shrink-0 ${
                    selectedClass === 'all'
                      ? 'bg-orange-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-orange-50 hover:text-orange-900'
                  }`}
                >
                  الكل ({branches.length})
                </button>
                {availableClasses.map((tier) => {
                  const count = branches.filter(b => b.classTier === tier).length;
                  return (
                    <button
                      key={tier}
                      onClick={() => setSelectedClass(tier)}
                      className={`px-2.5 py-1 rounded-lg transition-colors font-semibold shrink-0 ${
                        selectedClass === tier
                          ? 'bg-orange-600 text-white shadow-xs'
                          : 'bg-slate-100 text-slate-600 hover:bg-orange-50 hover:text-orange-900'
                      }`}
                    >
                      {tier} ({count})
                    </button>
                  );
                })}
                 {canManageBranches && (
                  <button
                    onClick={() => setShowClassManagerModal(true)}
                    title="إضافة كلاس جديد"
                    className="p-1 px-2 text-xs font-bold text-orange-700 bg-orange-50 hover:bg-orange-100 rounded-lg border border-orange-200 shrink-0 flex items-center gap-0.5"
                  >
                    <Plus className="w-3 h-3" />
                    <span>كلاس</span>
                  </button>
                )}
              </div>
            </div>

            {/* فلترة حالة التشغيل الميدانية */}
            <div className="flex items-center gap-1.5 overflow-x-auto w-full pt-2 border-t border-orange-100/60 scrollbar-none">
              <span className="text-xs font-semibold text-slate-500 shrink-0 flex items-center gap-1 ml-1">
                <Activity className="w-3.5 h-3.5 text-orange-500" />
                <span>حالة التشغيل:</span>
              </span>
              <button
                onClick={() => setSelectedStatus('all')}
                className={`px-3 py-1 text-xs rounded-xl transition-all whitespace-nowrap font-semibold ${
                  selectedStatus === 'all'
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                كافة الحالات ({branches.length})
              </button>
              <button
                onClick={() => setSelectedStatus('active')}
                className={`px-3 py-1 text-xs rounded-xl transition-all whitespace-nowrap font-semibold flex items-center gap-1.5 ${
                  selectedStatus === 'active'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border border-emerald-200'
                }`}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                <span>نشط بالخدمة ({branches.filter(b => !b.status || b.status === 'active').length})</span>
              </button>
              <button
                onClick={() => setSelectedStatus('under_renovation')}
                className={`px-3 py-1 text-xs rounded-xl transition-all whitespace-nowrap font-semibold flex items-center gap-1.5 ${
                  selectedStatus === 'under_renovation'
                    ? 'bg-amber-600 text-white shadow-xs'
                    : 'bg-amber-50 text-amber-800 hover:bg-amber-100 border border-amber-200'
                }`}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
                <span>تحت التجهيز والافتتاح ({branches.filter(b => b.status === 'under_renovation').length})</span>
              </button>
              <button
                onClick={() => setSelectedStatus('closed')}
                className={`px-3 py-1 text-xs rounded-xl transition-all whitespace-nowrap font-semibold flex items-center gap-1.5 ${
                  selectedStatus === 'closed'
                    ? 'bg-rose-600 text-white shadow-xs'
                    : 'bg-rose-50 text-rose-800 hover:bg-rose-100 border border-rose-200'
                }`}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span>
                <span>مغلق مؤقتاً ({branches.filter(b => b.status === 'closed').length})</span>
              </button>
            </div>

          </div>

          {/* شبكة بطاقات الفروع */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredBranches.map((branch) => {
              const activeBookings = getBranchBookings(branch.id);
              const hasBookings = activeBookings.length > 0;
              const slots = branchSlots.filter(s => s.branchId === branch.id);
              const occupiedSlots = slots.filter(s => s.status === 'occupied').length;

              return (
                <div
                  key={branch.id}
                  onClick={() => setActiveBranchModal(branch)}
                  className="bg-white border border-orange-100 hover:border-orange-300 rounded-xl p-4 transition-all hover:shadow-md cursor-pointer flex flex-col justify-between group relative"
                >
                  <div>
                    {/* رأس البطاقة مع زر التعديل وحالة التشغيل */}
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-mono text-xs font-extrabold text-orange-950 bg-orange-50 px-2 py-0.5 rounded border border-orange-200">
                          {branch.code}
                        </span>
                        {canManageBranches ? (
                          <select
                            value={branch.classTier}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) => {
                              e.stopPropagation();
                              handleQuickClassChange(branch, e.target.value);
                            }}
                            title="تغيير كلاس الفرع وحفظه مباشرة في قاعدة البيانات"
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded cursor-pointer focus:outline-none focus:ring-2 focus:ring-orange-400 ${
                              branch.classTier === 'Class A+'
                                ? 'bg-amber-500 text-white font-extrabold shadow-2xs'
                                : branch.classTier === 'Class A'
                                ? 'bg-amber-100 text-amber-900 border border-amber-200 font-bold'
                                : branch.classTier === 'Class B'
                                ? 'bg-orange-50 text-orange-800 border border-orange-200'
                                : 'bg-slate-100 text-slate-700 border border-slate-200'
                            }`}
                          >
                            {availableClasses.map(cls => (
                              <option key={cls} value={cls} className="bg-white text-slate-900 font-bold">
                                {cls}
                              </option>
                            ))}
                            <option value="__add_new__" className="bg-orange-50 text-orange-900 font-bold">
                              + إضافة كلاس جديد...
                            </option>
                          </select>
                        ) : (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-200">
                            {branch.classTier}
                          </span>
                        )}

                        {/* حالة التشغيل */}
                        {(!branch.status || branch.status === 'active') && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                            <span>نشط</span>
                          </span>
                        )}
                        {branch.status === 'under_renovation' && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
                            <span>تجهيز</span>
                          </span>
                        )}
                        {branch.status === 'closed' && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200">
                            <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span>
                            <span>مغلق</span>
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1">
                        <span className="text-[11px] text-slate-500 font-medium">
                          {branch.governorate} · {branch.district}
                        </span>
                        {canManageBranches && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenEditBranch(branch);
                            }}
                            className="p-1 text-slate-400 hover:text-orange-700 hover:bg-orange-50 rounded transition-colors"
                            title="تعديل بيانات الفرع والكلاس"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* اسم الفرع الحقيقي */}
                    <h3 className="text-sm font-bold text-slate-900 group-hover:text-orange-800 transition-colors line-clamp-1">
                      {branch.name}
                    </h3>

                    {/* العنوان الحقيقي من الملف */}
                    <p className="text-xs text-slate-500 mt-1 flex items-start gap-1 line-clamp-2">
                      <MapPin className="w-3.5 h-3.5 text-orange-500 shrink-0 mt-0.5" />
                      <span>{branch.address}</span>
                    </p>

                    {/* الموقع الجغرافي وخريطة جوجل */}
                    {(branch.locationUrl || (branch.latitude && branch.longitude)) && (
                      <div className="flex items-center gap-2 mt-1.5">
                        <a
                          href={branch.locationUrl || `https://maps.google.com/?q=${branch.latitude},${branch.longitude}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1 text-[10px] font-bold text-orange-800 hover:text-orange-950 bg-orange-50 hover:bg-orange-100 px-2 py-0.5 rounded border border-orange-200 transition-colors"
                          title="فتح الموقع الجغرافي على خرائط Google"
                        >
                          <Navigation className="w-3 h-3 text-orange-600" />
                          <span>خريطة الموقع</span>
                          <ExternalLink className="w-2.5 h-2.5" />
                        </a>
                        {branch.latitude && branch.longitude && (
                          <span className="text-[10px] text-slate-400 font-mono" dir="ltr">
                            {branch.latitude.toFixed(3)}, {branch.longitude.toFixed(3)}
                          </span>
                        )}
                      </div>
                    )}

                    {/* أرقام الترخيص و GLN الرسمية */}
                    <div className="flex items-center gap-2 text-[10px] text-slate-600 font-mono mt-2 bg-orange-50/50 p-1.5 rounded border border-orange-100">
                      {branch.licenseNumber && (
                        <span>ترخيص: <strong className="text-orange-950 font-bold">#{branch.licenseNumber}</strong></span>
                      )}
                      {branch.licenseNumber && branch.glnCode && <span>·</span>}
                      {branch.glnCode && (
                        <span>GLN: <strong className="text-slate-800">{branch.glnCode}</strong></span>
                      )}
                    </div>

                    {/* البريد الإلكتروني للفرع وصاحب الصيدلية ومدير الصيدلية لدى هيئة الدواء */}
                    {(branch.branchEmail || branch.ownerEmail || branch.edaManagerEmail) && (
                      <div className="mt-2 p-2 rounded-lg bg-slate-50 border border-slate-200/80 space-y-1 text-[10px]">
                        {branch.branchEmail && (
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-slate-500 flex items-center gap-1 shrink-0">
                              <Mail className="w-3 h-3 text-orange-500" />
                              <span>ميل الفرع:</span>
                            </span>
                            <span className="font-mono text-slate-800 font-semibold truncate" dir="ltr">
                              {branch.branchEmail}
                            </span>
                          </div>
                        )}
                        {branch.ownerEmail && (
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-slate-500 flex items-center gap-1 shrink-0">
                              <Mail className="w-3 h-3 text-amber-600" />
                              <span>ميل صاحب الصيدلية:</span>
                            </span>
                            <span className="font-mono text-slate-800 font-semibold truncate" dir="ltr">
                              {branch.ownerEmail}
                            </span>
                          </div>
                        )}
                        {branch.edaManagerEmail && (
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-slate-500 flex items-center gap-1 shrink-0">
                              <Mail className="w-3 h-3 text-emerald-600" />
                              <span>ميل المدير بالهيئة:</span>
                            </span>
                            <span className="font-mono text-slate-800 font-semibold truncate" dir="ltr">
                              {branch.edaManagerEmail}
                            </span>
                          </div>
                        )}
                      </div>
                    )}

                    {/* مواصفات المساحات الإعلانية وأنواع المساحات المتاحة حسب الكاتجري */}
                    <div className="mt-2.5 pt-2 border-t border-orange-100/50 space-y-2">
                      <div className="grid grid-cols-3 gap-2 text-center text-xs">
                        <div className="bg-slate-50 p-1 rounded">
                          <span className="text-slate-400 block text-[10px]">الأرفف</span>
                          <span className="font-mono font-bold text-slate-800 tabular-nums">
                            {branch.totalShelves}
                          </span>
                        </div>
                        <div className="bg-slate-50 p-1 rounded">
                          <span className="text-slate-400 block text-[10px]">شاشات</span>
                          <span className="font-mono font-bold text-slate-800 tabular-nums">
                            {branch.digitalScreens}
                          </span>
                        </div>
                        <div className="bg-slate-50 p-1 rounded">
                          <span className="text-slate-400 block text-[10px]">الكثافة</span>
                          <span className="font-mono font-bold text-amber-500 tabular-nums">
                            {'★'.repeat(branch.footfallRating)}
                          </span>
                        </div>
                      </div>

                      {/* عرض كل أنواع المساحات المتاحة بالفرع حسب الكاتجري المضافة */}
                      {(() => {
                        const catCounts = getBranchCategoryCounts(branch);
                        return (
                          <div className="bg-amber-50/50 border border-amber-200/70 rounded-lg p-2 space-y-1.5">
                            <div className="flex items-center justify-between text-[10px]">
                              <span className="font-bold text-amber-950 flex items-center gap-1">
                                <Layers className="w-3 h-3 text-amber-600" />
                                <span>أنواع المساحات حسب الكاتجري ({spaceCategories.length}):</span>
                              </span>
                              {canManageBranches && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleOpenEditBranch(branch);
                                  }}
                                  className="text-[10px] font-bold text-orange-700 hover:text-orange-900 underline cursor-pointer"
                                >
                                  + إضافة / تعديل
                                </button>
                              )}
                            </div>
                            <div className="flex flex-wrap gap-1">
                              {spaceCategories.map(cat => {
                                const count = catCounts[cat.name] ?? 0;
                                return (
                                  <span
                                    key={cat.id}
                                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold border ${
                                      count > 0
                                        ? 'bg-white text-slate-800 border-amber-200 shadow-2xs'
                                        : 'bg-slate-100/70 text-slate-400 border-slate-200'
                                    }`}
                                  >
                                    <span>{cat.name}:</span>
                                    <strong className={`font-mono ${count > 0 ? 'text-orange-700' : 'text-slate-400'}`}>
                                      {count}
                                    </strong>
                                  </span>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })()}
                    </div>

                    {/* حالة التسكين والمساحات المصورة */}
                    <div className="mt-2.5 flex items-center justify-between text-xs">
                      {slots.length > 0 ? (
                        <span className="text-[11px] font-bold text-orange-950 bg-orange-50 border border-orange-200 px-2 py-0.5 rounded flex items-center gap-1">
                          <Camera className="w-3 h-3 text-orange-600" />
                          <span>{slots.length} مساحات مصورة ({occupiedSlots} مسكّن)</span>
                        </span>
                      ) : (
                        <span className="text-[11px] text-slate-400 flex items-center gap-1">
                          <Camera className="w-3 h-3 text-slate-300" />
                          <span>جاهز للتصوير والتسكين</span>
                        </span>
                      )}

                      {hasBookings ? (
                        <span className="text-orange-800 font-bold text-[11px] flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3 text-orange-600" />
                          <span>{activeBookings.length} عقود نشطة</span>
                        </span>
                      ) : (
                        <span className="text-slate-400 text-[11px]">متاح للحجز</span>
                      )}
                    </div>
                  </div>

                  {/* زر الإجراء السريع: تصوير الواجهات والأرفف وتسكين العقود */}
                  <div className="mt-3 pt-2.5 border-t border-orange-100/50 flex flex-col gap-2">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setVisualizerBranchId(branch.id);
                        setSelectedBranchId(branch.id);
                        setViewMode('slots_visualizer');
                      }}
                      className="w-full flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-bold text-white bg-gradient-to-r from-orange-700 via-orange-600 to-amber-600 hover:from-orange-800 hover:via-orange-700 hover:to-amber-700 rounded-lg transition-all shadow-xs"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>
                        {isBranchUser
                          ? 'إضافة صور للفرع والمساحات فقط'
                          : 'تصوير الواجهات والأرفف وتسكين العقود'}
                      </span>
                    </button>

                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span className="truncate max-w-[140px]">
                        {branch.pharmacistInCharge || branch.managerName}
                      </span>
                      <span className="text-orange-800 font-bold group-hover:underline">
                        تفاصيل الفرع والمساحات ←
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* نافذة تفاصيل الفرع ومساحاته الإعلانية (Branch Detail Modal) */}
          {activeBranchModal && (
            <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
              <div className="bg-white rounded-lg shadow-xl border border-slate-200 max-w-2xl w-full max-h-[90vh] overflow-y-auto">
                
                {/* رأس النافذة */}
                <div className="p-4 border-b border-orange-100 flex items-start justify-between bg-orange-50/60">
                  <div>
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                      <span className="font-mono text-xs font-bold text-orange-950 bg-orange-100 px-2 py-0.5 rounded border border-orange-200">
                        {activeBranchModal.code}
                      </span>
                      {canManageBranches ? (
                        <select
                          value={activeBranchModal.classTier}
                          onChange={(e) => handleQuickClassChange(activeBranchModal, e.target.value)}
                          title="تغيير كلاس الفرع مباشرة"
                          className="text-xs bg-amber-100 text-amber-900 border border-amber-300 px-2 py-0.5 rounded font-bold cursor-pointer focus:outline-none focus:ring-2 focus:ring-orange-500"
                        >
                          {availableClasses.map(cls => (
                            <option key={cls} value={cls} className="bg-white text-slate-900 font-bold">
                              {cls}
                            </option>
                          ))}
                          <option value="__add_new__" className="bg-orange-50 text-orange-900 font-bold">
                            + إضافة كلاس جديد...
                          </option>
                        </select>
                      ) : (
                        <span className="text-xs bg-amber-100 text-amber-900 border border-amber-300 px-2 py-0.5 rounded font-bold">
                          {activeBranchModal.classTier}
                        </span>
                      )}
                      <span className="text-xs text-slate-500 font-medium">
                        {activeBranchModal.governorate} · {activeBranchModal.district}
                      </span>

                      {(!activeBranchModal.status || activeBranchModal.status === 'active') && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                          <span>نشط بالخدمة</span>
                        </span>
                      )}
                      {activeBranchModal.status === 'under_renovation' && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200">
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
                          <span>تحت التجهيز والافتتاح</span>
                        </span>
                      )}
                      {activeBranchModal.status === 'closed' && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-200">
                          <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span>
                          <span>مغلق مؤقتاً</span>
                        </span>
                      )}
                    </div>
                    <h2 className="text-base font-bold text-slate-900">{activeBranchModal.name}</h2>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {canManageBranches && (
                      <>
                        <button
                          onClick={() => handleOpenEditBranch(activeBranchModal)}
                          className="flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-orange-950 bg-white hover:bg-orange-100 rounded-lg transition-colors border border-orange-200 shadow-xs cursor-pointer"
                          title="تعديل بيانات الفرع والكلاس"
                        >
                          <Edit3 className="w-3.5 h-3.5 text-orange-600" />
                          <span>تعديل الفرع</span>
                        </button>

                        <button
                          onClick={() => setConfirmDeleteId(activeBranchModal.id)}
                          className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors border border-transparent hover:border-red-200 cursor-pointer"
                          title="حذف الفرع"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    )}

                    <button
                      onClick={() => setActiveBranchModal(null)}
                      className="text-slate-400 hover:text-slate-700 p-1.5 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
                      title="إغلاق النافذة"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                </div>

                {/* تفاصيل الفرع الميدانية */}
                <div className="p-4 space-y-4">
                  
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs bg-slate-50 p-3 rounded-lg border border-slate-100">
                    <div>
                      <span className="text-slate-400 block text-[11px]">العنوان الرسمي الدقيق</span>
                      <span className="font-semibold text-slate-800">{activeBranchModal.address}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[11px]">رقم الترخيص الصيدلي</span>
                      <span className="font-mono font-bold text-slate-900">#{activeBranchModal.licenseNumber || 'ساري'}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[11px]">الكود المكاني GLN</span>
                      <span className="font-mono font-bold text-slate-900">{activeBranchModal.glnCode || '6221388000000'}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[11px]">الصيدلي المسؤول</span>
                      <span className="font-semibold text-slate-800">{activeBranchModal.pharmacistInCharge || activeBranchModal.managerName}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[11px]">رقم التواصل</span>
                      <span className="font-mono font-semibold text-slate-800" dir="ltr">{activeBranchModal.phone}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[11px]">نوع الواجهة</span>
                      <span className="font-semibold text-slate-800">{activeBranchModal.facadeType}</span>
                    </div>
                    <div className="col-span-2 sm:col-span-3 pt-2 border-t border-slate-200/60 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div className="bg-white p-2 rounded border border-slate-200/80">
                        <span className="text-slate-400 text-[10px] flex items-center gap-1 mb-0.5">
                          <Mail className="w-3 h-3 text-orange-500" />
                          <span>ميل الفرع</span>
                        </span>
                        {activeBranchModal.branchEmail ? (
                          <a
                            href={`mailto:${activeBranchModal.branchEmail}`}
                            className="font-mono text-[11px] font-bold text-orange-800 hover:underline block truncate"
                            dir="ltr"
                          >
                            {activeBranchModal.branchEmail}
                          </a>
                        ) : (
                          <span className="text-[11px] text-slate-400">غير مسجل</span>
                        )}
                      </div>

                      <div className="bg-white p-2 rounded border border-slate-200/80">
                        <span className="text-slate-400 text-[10px] flex items-center gap-1 mb-0.5">
                          <Mail className="w-3 h-3 text-amber-600" />
                          <span>ميل صاحب الصيدلية</span>
                        </span>
                        {activeBranchModal.ownerEmail ? (
                          <a
                            href={`mailto:${activeBranchModal.ownerEmail}`}
                            className="font-mono text-[11px] font-bold text-amber-900 hover:underline block truncate"
                            dir="ltr"
                          >
                            {activeBranchModal.ownerEmail}
                          </a>
                        ) : (
                          <span className="text-[11px] text-slate-400">غير مسجل</span>
                        )}
                      </div>

                      <div className="bg-white p-2 rounded border border-slate-200/80">
                        <span className="text-slate-400 text-[10px] flex items-center gap-1 mb-0.5">
                          <Mail className="w-3 h-3 text-emerald-600" />
                          <span>ميل مدير الصيدلية لدى هيئة الدواء</span>
                        </span>
                        {activeBranchModal.edaManagerEmail ? (
                          <a
                            href={`mailto:${activeBranchModal.edaManagerEmail}`}
                            className="font-mono text-[11px] font-bold text-emerald-800 hover:underline block truncate"
                            dir="ltr"
                          >
                            {activeBranchModal.edaManagerEmail}
                          </a>
                        ) : (
                          <span className="text-[11px] text-slate-400">غير مسجل</span>
                        )}
                      </div>
                    </div>

                    <div className="col-span-2 sm:col-span-3 pt-2 border-t border-slate-200/60 flex items-center justify-between">
                      <div>
                        <span className="text-slate-400 block text-[11px]">الموقع الجغرافي والإحداثيات</span>
                        {activeBranchModal.latitude && activeBranchModal.longitude ? (
                          <span className="font-mono text-slate-700" dir="ltr">
                            {activeBranchModal.latitude}, {activeBranchModal.longitude}
                          </span>
                        ) : (
                          <span className="text-slate-500">العنوان الميداني المعتمد</span>
                        )}
                      </div>
                      {(activeBranchModal.locationUrl || (activeBranchModal.latitude && activeBranchModal.longitude)) && (
                        <a
                          href={activeBranchModal.locationUrl || `https://maps.google.com/?q=${activeBranchModal.latitude},${activeBranchModal.longitude}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs font-bold text-white bg-orange-600 hover:bg-orange-700 px-3 py-1.5 rounded-lg transition-colors shadow-xs"
                        >
                          <Navigation className="w-3.5 h-3.5" />
                          <span>فتح الموقع في خرائط Google</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  </div>

                  {/* قسم كل أنواع المساحات المتاحة بالفرع حسب الكاتجري المضافة مع إمكانية الإضافة والتعديل */}
                  <div className="bg-amber-50/40 border border-amber-200 rounded-xl p-3.5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                          <Layers className="w-4 h-4 text-amber-600" />
                          <span>كل أنواع المساحات المتاحة بالفرع (حسب الكاتجري المضافة)</span>
                        </h3>
                        <p className="text-[11px] text-slate-500">
                          إجمالي الأرفف: <strong className="font-mono text-slate-800">{activeBranchModal.totalShelves}</strong> · الشاشات الرقمية: <strong className="font-mono text-slate-800">{activeBranchModal.digitalScreens}</strong> · كثافة الإقبال: <strong className="text-amber-600">{'★'.repeat(activeBranchModal.footfallRating)}</strong>
                        </p>
                      </div>
                      {canManageBranches && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setShowInlineAddCategory(prev => !prev)}
                            className="px-2.5 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-[11px] font-bold flex items-center gap-1 shadow-2xs cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>إضافة كاتجري / نوع مساحة</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenEditBranch(activeBranchModal)}
                            className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-orange-50 text-orange-900 border border-orange-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5 text-orange-600" />
                            <span>تعديل شامل</span>
                          </button>
                        </div>
                      )}
                    </div>

                    {/* نموذج إضافة كاتجري جديد سريع داخل نافذة تفاصيل الفرع */}
                    {canManageBranches && showInlineAddCategory && (
                      <div className="p-3 rounded-xl bg-white border border-orange-200 space-y-2.5 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-orange-950">إضافة نوع مساحة (كاتجري) جديد وتحديد المتاح بالفرع:</span>
                          <button
                            type="button"
                            onClick={() => setShowInlineAddCategory(false)}
                            className="text-slate-400 hover:text-slate-700"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                          <div>
                            <label className="block text-[10px] font-bold text-slate-600 mb-0.5">اسم الكاتجري *</label>
                            <input
                              type="text"
                              value={inlineCatName}
                              onChange={(e) => setInlineCatName(e.target.value)}
                              placeholder="مثال: استاند تجميل مضيء"
                              className="w-full border border-slate-300 rounded-lg p-1.5 text-xs font-bold bg-white"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-slate-600 mb-0.5">الأبعاد الافتراضية</label>
                            <input
                              type="text"
                              value={inlineCatDimensions}
                              onChange={(e) => setInlineCatDimensions(e.target.value)}
                              placeholder="2.0م × 1.2م"
                              className="w-full border border-slate-300 rounded-lg p-1.5 text-xs bg-white"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-slate-600 mb-0.5">السعر الشهري (ج.م)</label>
                            <input
                              type="number"
                              min="0"
                              value={inlineCatPrice}
                              onChange={(e) => setInlineCatPrice(Number(e.target.value))}
                              className="w-full border border-slate-300 rounded-lg p-1.5 text-xs font-mono font-bold bg-white"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-slate-600 mb-0.5">العدد المتاح بهذا الفرع</label>
                            <input
                              type="number"
                              min="0"
                              max="200"
                              value={inlineCatInitialCount}
                              onChange={(e) => setInlineCatInitialCount(Number(e.target.value))}
                              className="w-full border border-slate-300 rounded-lg p-1.5 text-xs font-mono font-bold text-center bg-white"
                            />
                          </div>
                        </div>
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => handleSaveInlineCategory(activeBranchModal)}
                            className="px-3 py-1.5 bg-orange-600 hover:bg-orange-700 text-white rounded-lg font-bold text-xs flex items-center gap-1 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>حفظ الكاتجري وتفعيله بالفرع</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {/* جدول / بطاقات كل الكاتجري المضافة مع العدد المتاح والتعديل المباشر */}
                    {(() => {
                      const modalCatCounts = getBranchCategoryCounts(activeBranchModal);
                      return (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {spaceCategories.map((cat) => {
                            const count = modalCatCounts[cat.name] ?? 0;
                            const isEditingCat = editingInlineCategoryId === cat.id;

                            return (
                              <div
                                key={cat.id}
                                className={`p-2.5 rounded-xl border transition-all ${
                                  count > 0
                                    ? 'bg-white border-amber-200 shadow-2xs'
                                    : 'bg-slate-50 border-slate-200 opacity-80'
                                }`}
                              >
                                {isEditingCat ? (
                                  <div className="space-y-2 text-xs">
                                    <div className="grid grid-cols-2 gap-1.5">
                                      <input
                                        type="text"
                                        value={editCatName}
                                        onChange={(e) => setEditCatName(e.target.value)}
                                        placeholder="اسم الكاتجري"
                                        className="border border-orange-300 rounded p-1 text-xs font-bold bg-white"
                                      />
                                      <input
                                        type="text"
                                        value={editCatDimensions}
                                        onChange={(e) => setEditCatDimensions(e.target.value)}
                                        placeholder="الأبعاد"
                                        className="border border-orange-300 rounded p-1 text-xs bg-white"
                                      />
                                    </div>
                                    <div className="flex items-center justify-between gap-2">
                                      <input
                                        type="number"
                                        value={editCatPrice}
                                        onChange={(e) => setEditCatPrice(Number(e.target.value))}
                                        placeholder="السعر الشهري"
                                        className="border border-orange-300 rounded p-1 text-xs font-mono font-bold bg-white w-28"
                                      />
                                      <div className="flex items-center gap-1">
                                        <button
                                          type="button"
                                          onClick={() => handleSaveEditInlineCategory(cat.id)}
                                          className="px-2 py-1 bg-emerald-600 text-white rounded text-[10px] font-bold"
                                        >
                                          حفظ
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setEditingInlineCategoryId(null)}
                                          className="px-2 py-1 bg-slate-200 text-slate-700 rounded text-[10px] font-bold"
                                        >
                                          إلغاء
                                        </button>
                                      </div>
                                    </div>
                                  </div>
                                ) : (
                                  <div className="flex items-center justify-between gap-2">
                                    <div className="min-w-0 flex-1">
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        <span className="font-bold text-slate-900 text-xs truncate">{cat.name}</span>
                                        {canManageBranches && (
                                          <>
                                            <button
                                              type="button"
                                              onClick={() => handleStartEditInlineCategory(cat.id)}
                                              className="p-0.5 text-slate-400 hover:text-orange-700 rounded cursor-pointer"
                                              title="تعديل اسم أو أبعاد أو سعر الكاتجري"
                                            >
                                              <Edit3 className="w-3 h-3" />
                                            </button>
                                            {confirmDeleteCategoryId === `modal-${cat.id}` ? (
                                              <span className="inline-flex items-center gap-1">
                                                <button
                                                  type="button"
                                                  onClick={() => handleDeleteSpaceCategory(cat.id, cat.name)}
                                                  className="px-1.5 py-0.5 bg-red-600 hover:bg-red-700 text-white rounded text-[10px] font-bold cursor-pointer"
                                                >
                                                  تأكيد المسح
                                                </button>
                                                <button
                                                  type="button"
                                                  onClick={() => setConfirmDeleteCategoryId(null)}
                                                  className="px-1.5 py-0.5 bg-slate-200 text-slate-700 rounded text-[10px] font-bold cursor-pointer"
                                                >
                                                  إلغاء
                                                </button>
                                              </span>
                                            ) : (
                                              <button
                                                type="button"
                                                onClick={() => setConfirmDeleteCategoryId(`modal-${cat.id}`)}
                                                className="p-0.5 text-slate-400 hover:text-red-600 rounded cursor-pointer"
                                                title="مسح كاتجري المساحة الإعلانية"
                                              >
                                                <Trash2 className="w-3 h-3" />
                                              </button>
                                            )}
                                          </>
                                        )}
                                      </div>
                                      <span className="text-[10px] text-slate-500 block">
                                        {cat.defaultDimensions} · <strong className="font-mono text-emerald-700">{cat.defaultMonthlyPrice.toLocaleString('ar-EG')} ج.م</strong>
                                      </span>
                                    </div>

                                    {canManageBranches ? (
                                      <div className="flex items-center gap-1 shrink-0">
                                        <button
                                          type="button"
                                          onClick={() => handleQuickBranchCategoryCountUpdate(activeBranchModal, cat.name, Math.max(0, count - 1))}
                                          className="w-6 h-6 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold flex items-center justify-center cursor-pointer"
                                        >
                                          -
                                        </button>
                                        <input
                                          type="number"
                                          min="0"
                                          max="200"
                                          value={count}
                                          onChange={(e) => handleQuickBranchCategoryCountUpdate(activeBranchModal, cat.name, Number(e.target.value))}
                                          className="w-12 text-center font-mono font-bold text-xs border border-amber-300 rounded-lg py-0.5 bg-white text-slate-900"
                                        />
                                        <button
                                          type="button"
                                          onClick={() => handleQuickBranchCategoryCountUpdate(activeBranchModal, cat.name, count + 1)}
                                          className="w-6 h-6 rounded-lg bg-orange-100 hover:bg-orange-200 text-orange-900 font-bold flex items-center justify-center cursor-pointer"
                                        >
                                          +
                                        </button>
                                      </div>
                                    ) : (
                                      <span className={`px-2 py-0.5 rounded-lg font-mono text-xs font-bold ${count > 0 ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-slate-100 text-slate-500'}`}>
                                        {count} متاح
                                      </span>
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      );
                    })()}
                  </div>

                  {/* المساحات المصورة بالفرع */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <h3 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                        <Camera className="w-4 h-4 text-emerald-600" />
                        <span>المساحات المصورة المسجلة بهذا الفرع</span>
                      </h3>
                      <button
                        onClick={() => {
                          const branch = activeBranchModal;
                          setActiveBranchModal(null);
                          setVisualizerBranchId(branch.id);
                          setSelectedBranchId(branch.id);
                          setViewMode('slots_visualizer');
                        }}
                        className="text-xs font-bold text-emerald-700 hover:text-emerald-800 flex items-center gap-1"
                      >
                        <span>فتح استوديو التصوير والتسكين</span>
                        <span>←</span>
                      </button>
                    </div>

                    {(() => {
                      const slots = branchSlots.filter(s => s.branchId === activeBranchModal.id);
                      if (slots.length === 0) {
                        return (
                          <div className="bg-slate-50 border border-slate-200 rounded p-4 text-center text-xs text-slate-500">
                            لا توجد مساحات مصورة مسجلة بعد لهذا الفرع. يمكنك فتح استوديو التصوير لتوثيق الواجهات والأرفف وتسكين العقود.
                          </div>
                        );
                      }
                      return (
                        <div className="grid grid-cols-2 gap-3">
                          {slots.map(s => (
                            <div key={s.id} className="border border-slate-200 rounded-lg p-2.5 bg-slate-50 flex items-center gap-2.5 text-xs">
                              <PhotoRenderer
                                photoKey={s.photoUrl}
                                title={s.slotNumberOrName}
                                category={s.slotType}
                                className="w-14 h-12 rounded shrink-0"
                                onSaveEditedPhoto={(editedUrl) => {
                                  updateBranchSlotPhoto(s.id, editedUrl);
                                  setToastMessage(`تم حفظ التعديلات والرسومات التوضيحية على صورة "${s.slotNumberOrName}" بنجاح`);
                                }}
                              />
                              <div className="flex-1 min-w-0">
                                <span className="font-bold text-slate-900 block truncate">{s.slotNumberOrName}</span>
                                <span className="text-[10px] text-slate-500 block">{s.slotType} · {s.dimensions}</span>
                                <div className="flex items-center justify-between mt-1">
                                  <span className="font-mono text-[11px] font-bold text-emerald-800">
                                    {s.monthlyPrice.toLocaleString('ar-EG')} ج.م
                                  </span>
                                  {s.status === 'occupied' ? (
                                    <span className="text-[10px] bg-emerald-100 text-emerald-800 px-1.5 py-0.2 rounded font-bold">
                                      مسكّن
                                    </span>
                                  ) : (
                                    <span className="text-[10px] bg-amber-100 text-amber-800 px-1.5 py-0.2 rounded font-bold">
                                      شاغر
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      );
                    })()}
                  </div>

                  {/* الحجوزات النشطة في الفرع */}
                  <div>
                    <h3 className="text-xs font-bold text-slate-900 mb-2">الحجوزات والتعاقدات السارية بالفرع</h3>
                    {getBranchBookings(activeBranchModal.id).length === 0 ? (
                      <p className="text-xs text-slate-400 bg-slate-50 p-3 rounded text-center">
                        لا توجد حجوزات نشطة حالياً، كافة مساحات هذا الفرع متاحة للتعاقد
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {getBranchBookings(activeBranchModal.id).map(b => (
                          <div key={b.id} className="p-3 bg-emerald-50/50 border border-emerald-100 rounded-md flex items-center justify-between text-xs">
                            <div>
                              <span className="font-bold text-slate-900 block">{b.companyName}</span>
                              <span className="text-[11px] text-slate-500">{b.spaceType} ({b.startDate} إلى {b.endDate})</span>
                            </div>
                            <span className="font-mono font-bold text-emerald-800">
                              {b.agreedPrice.toLocaleString('ar-EG')} ج.م
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* زر فتح استوديو التصوير والتسكين */}
                  <div className="pt-2 border-t border-orange-100">
                    <button
                      onClick={() => {
                        const branch = activeBranchModal;
                        setActiveBranchModal(null);
                        setVisualizerBranchId(branch.id);
                        setSelectedBranchId(branch.id);
                        setViewMode('slots_visualizer');
                      }}
                      className="w-full flex items-center justify-center gap-2 py-2 text-xs font-bold text-white bg-gradient-to-r from-orange-700 via-orange-600 to-amber-600 hover:from-orange-800 hover:via-orange-700 hover:to-amber-700 rounded-lg shadow-xs transition-all"
                    >
                      <Camera className="w-4 h-4" />
                      <span>فتح استوديو تصوير الواجهات والأرفف وتسكين العقود لهذا الفرع</span>
                    </button>
                  </div>

                </div>

              </div>
            </div>
          )}

          {/* نافذة إضافة أو تعديل بيانات الفرع والكلاس (Add/Edit Branch Modal) */}
          {isBranchFormOpen && (
            <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
              <div className="bg-white rounded-2xl shadow-2xl border border-orange-200 max-w-2xl w-full max-h-[92vh] overflow-y-auto">
                
                {/* رأس نموذج الفرع */}
                <div className="p-4 sm:p-5 border-b border-orange-100 bg-gradient-to-r from-orange-50 via-amber-50 to-orange-50/50 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-orange-600 to-amber-600 text-white flex items-center justify-center shadow-xs">
                      {isEditMode ? <Edit3 className="w-5 h-5" /> : <Plus className="w-5 h-5" />}
                    </div>
                    <div>
                      <h2 className="text-base font-extrabold text-slate-900">
                        {isEditMode ? `تعديل بيانات الفرع: ${branchToEdit?.name}` : 'إضافة فرع جديد لمجموعة طاي'}
                      </h2>
                      <p className="text-xs text-slate-500">
                        {isEditMode 
                          ? 'تحديث بيانات الموقع، الكلاس، التراخيص، ومواصفات المساحات' 
                          : 'إضافة فرع جديد إلى الشبكة وتهيئة مساحاته الإعلانية فوراً'}
                      </p>
                    </div>
                  </div>

                  <button
                    onClick={() => setIsBranchFormOpen(false)}
                    className="text-slate-400 hover:text-slate-700 p-1.5 rounded-lg hover:bg-slate-100 transition-colors"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* استمارة الإدخال */}
                <form onSubmit={handleSaveBranch} className="p-4 sm:p-6 space-y-4 text-xs">
                  
                  {/* القسم 1: الكود والاسم والكلاس */}
                  <div className="bg-orange-50/40 p-4 rounded-xl border border-orange-100 space-y-3">
                    <h3 className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                      <Tag className="w-3.5 h-3.5 text-orange-600" />
                      <span>الهوية والتصنيف (الكلاس)</span>
                    </h3>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-slate-700 font-bold mb-1">كود الفرع *</label>
                        <input
                          type="text"
                          required
                          value={formData.code}
                          onChange={(e) => setFormData({ ...formData, code: e.target.value })}
                          placeholder="مثال: TAY-076"
                          className="w-full border border-orange-200 rounded-lg p-2 font-mono font-bold bg-white focus:outline-none focus:ring-2 focus:ring-orange-500 text-slate-900"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block text-slate-700 font-bold mb-1">اسم الفرع الرسمي *</label>
                        <input
                          type="text"
                          required
                          value={formData.name}
                          onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                          placeholder="مثال: فرع سموحة - جرين بلازا"
                          className="w-full border border-orange-200 rounded-lg p-2 font-bold bg-white focus:outline-none focus:ring-2 focus:ring-orange-500 text-slate-900"
                        />
                      </div>
                    </div>

                    {/* تصنيف الكلاس واختياره أو كتابة كلاس جديد */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <div>
                        <label className="block text-slate-700 font-bold mb-1">كلاس الفرع (Class Tier) *</label>
                        <select
                          value={formData.classTier}
                          onChange={(e) =>
                            setFormData({
                              ...formData,
                              classTier: e.target.value,
                              customClassInput: e.target.value === 'custom' ? formData.customClassInput : ''
                            })
                          }
                          className="w-full border border-orange-200 rounded-lg p-2 font-bold bg-white focus:outline-none focus:ring-2 focus:ring-orange-500 text-slate-900"
                        >
                          {availableClasses.map(c => (
                            <option key={c} value={c}>{c}</option>
                          ))}
                          <option value="custom">+ كتابة كلاس مخصص جديد...</option>
                        </select>
                      </div>

                      {formData.classTier === 'custom' && (
                        <div>
                          <label className="block text-orange-900 font-bold mb-1">اسم الكلاس الجديد المخصص *</label>
                          <input
                            type="text"
                            required
                            value={formData.customClassInput}
                            onChange={(e) => setFormData({ ...formData, customClassInput: e.target.value })}
                            placeholder="مثال: Class VIP أو Class Tourist"
                            className="w-full border border-orange-300 rounded-lg p-2 font-bold bg-white focus:outline-none focus:ring-2 focus:ring-orange-500 text-slate-900"
                          />
                        </div>
                      )}

                      <div className={formData.classTier === 'custom' ? 'sm:col-span-2' : ''}>
                        <label className="block text-slate-700 font-bold mb-1">نوع الواجهة الخارجية</label>
                        <select
                          value={formData.facadeType}
                          onChange={(e) => setFormData({ ...formData, facadeType: e.target.value as any })}
                          className="w-full border border-orange-200 rounded-lg p-2 bg-white focus:outline-none focus:ring-2 focus:ring-orange-500 text-slate-900"
                        >
                          <option value="واجهة زجاجية عريضة">واجهة زجاجية عريضة</option>
                          <option value="واجهة ركنية مزدوجة">واجهة ركنية مزدوجة</option>
                          <option value="واجهة رئيسية كلاسيك">واجهة رئيسية كلاسيك</option>
                        </select>
                      </div>
                    </div>
                  </div>

                  {/* القسم 2: الموقع الجغرافي وحالة التشغيل والعنوان */}
                  <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-orange-500" />
                        <span>الموقع الجغرافي وحالة التشغيل الميدانية</span>
                      </h3>
                      <span className="text-[10px] text-slate-500 font-mono">حقول متزامنة مع Supabase</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-slate-700 font-bold mb-1">المحافظة *</label>
                        <select
                          value={formData.governorate}
                          onChange={(e) => setFormData({ ...formData, governorate: e.target.value as Governorate })}
                          className="w-full border border-slate-300 rounded-lg p-2 bg-white focus:outline-none focus:ring-2 focus:ring-orange-500 text-slate-900 font-bold"
                        >
                          <option value="القاهرة">القاهرة</option>
                          <option value="الجيزة">الجيزة</option>
                          <option value="الإسكندرية">الإسكندرية</option>
                          <option value="الدلتا">الدلتا والبحيرة</option>
                          <option value="القناة">القناة وبورسعيد</option>
                          <option value="البحر الأحمر">البحر الأحمر</option>
                          <option value="الصعيد">الصعيد</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-slate-700 font-bold mb-1">الحي / المنطقة *</label>
                        <input
                          type="text"
                          required
                          value={formData.district}
                          onChange={(e) => setFormData({ ...formData, district: e.target.value })}
                          placeholder="مثال: سموحة، النزهة، الدقي..."
                          className="w-full border border-slate-300 rounded-lg p-2 bg-white focus:outline-none focus:ring-2 focus:ring-orange-500 text-slate-900"
                        />
                      </div>

                      <div>
                        <label className="block text-slate-700 font-bold mb-1">حالة التشغيل *</label>
                        <select
                          value={formData.status}
                          onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                          className="w-full border border-slate-300 rounded-lg p-2 bg-white focus:outline-none focus:ring-2 focus:ring-orange-500 text-slate-900 font-bold"
                        >
                          <option value="active">🟢 نشط بالخدمة</option>
                          <option value="under_renovation">🟡 تحت التجهيز والافتتاح</option>
                          <option value="closed">🔴 مغلق مؤقتاً للصيانة</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-slate-700 font-bold mb-1">العنوان التفصيلي الدقيق *</label>
                      <input
                        type="text"
                        required
                        value={formData.address}
                        onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                        placeholder="الشارع، رقم العقار، أقرب علامة مميزة..."
                        className="w-full border border-slate-300 rounded-lg p-2 bg-white focus:outline-none focus:ring-2 focus:ring-orange-500 text-slate-900"
                      />
                    </div>

                    {/* إحداثيات الموقع ورابط الخريطة */}
                    <div className="pt-2 border-t border-slate-200/70 grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-slate-600 font-medium mb-1">خط العرض (Latitude)</label>
                        <input
                          type="number"
                          step="any"
                          value={formData.latitude}
                          onChange={(e) => setFormData({ ...formData, latitude: e.target.value })}
                          placeholder="مثال: 31.1442"
                          dir="ltr"
                          className="w-full border border-slate-300 rounded-lg p-2 bg-white font-mono text-left"
                        />
                      </div>
                      <div>
                        <label className="block text-slate-600 font-medium mb-1">خط الطول (Longitude)</label>
                        <input
                          type="number"
                          step="any"
                          value={formData.longitude}
                          onChange={(e) => setFormData({ ...formData, longitude: e.target.value })}
                          placeholder="مثال: 29.8054"
                          dir="ltr"
                          className="w-full border border-slate-300 rounded-lg p-2 bg-white font-mono text-left"
                        />
                      </div>
                      <div>
                        <label className="block text-slate-600 font-medium mb-1">رابط خرائط Google</label>
                        <input
                          type="url"
                          value={formData.locationUrl}
                          onChange={(e) => setFormData({ ...formData, locationUrl: e.target.value })}
                          placeholder="https://maps.google.com/..."
                          dir="ltr"
                          className="w-full border border-slate-300 rounded-lg p-2 bg-white text-left text-xs"
                        />
                      </div>
                    </div>
                  </div>

                  {/* القسم 3: التراخيص والبيانات التنظيمية */}
                  <div className="bg-orange-50/40 p-4 rounded-xl border border-orange-100 space-y-3">
                    <h3 className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-orange-600" />
                      <span>التراخيص والكود المكاني GLN ومسؤول الفرع</span>
                    </h3>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-slate-700 font-bold mb-1">رقم الترخيص الصيدلي</label>
                        <input
                          type="text"
                          value={formData.licenseNumber}
                          onChange={(e) => setFormData({ ...formData, licenseNumber: e.target.value })}
                          placeholder="مثال: 1420/2021"
                          className="w-full border border-orange-200 rounded-lg p-2 font-mono bg-white focus:outline-none focus:ring-2 focus:ring-orange-500 text-slate-900"
                        />
                      </div>

                      <div>
                        <label className="block text-slate-700 font-bold mb-1">الكود المكاني الرقمي GLN</label>
                        <input
                          type="text"
                          value={formData.glnCode}
                          onChange={(e) => setFormData({ ...formData, glnCode: e.target.value })}
                          placeholder="مثال: 6221388000076"
                          className="w-full border border-orange-200 rounded-lg p-2 font-mono bg-white focus:outline-none focus:ring-2 focus:ring-orange-500 text-slate-900"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-slate-700 font-bold mb-1">الصيدلي المدير المسؤول</label>
                        <input
                          type="text"
                          value={formData.pharmacistInCharge}
                          onChange={(e) => setFormData({ ...formData, pharmacistInCharge: e.target.value })}
                          placeholder="د/ أحمد فاروق"
                          className="w-full border border-orange-200 rounded-lg p-2 bg-white focus:outline-none focus:ring-2 focus:ring-orange-500 text-slate-900"
                        />
                      </div>

                      <div>
                        <label className="block text-slate-700 font-bold mb-1">مدير الفرع / التشغيل</label>
                        <input
                          type="text"
                          value={formData.managerName}
                          onChange={(e) => setFormData({ ...formData, managerName: e.target.value })}
                          placeholder="د/ محمد سمير"
                          className="w-full border border-orange-200 rounded-lg p-2 bg-white focus:outline-none focus:ring-2 focus:ring-orange-500 text-slate-900"
                        />
                      </div>

                      <div>
                        <label className="block text-slate-700 font-bold mb-1">رقم الهاتف والتواصل</label>
                        <input
                          type="text"
                          value={formData.phone}
                          onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                          placeholder="01012345678"
                          dir="ltr"
                          className="w-full border border-orange-200 rounded-lg p-2 bg-white focus:outline-none focus:ring-2 focus:ring-orange-500 text-slate-900 font-mono text-right"
                        />
                      </div>
                    </div>

                    {/* البريد الإلكتروني للفرع وصاحب الصيدلية ومدير الصيدلية لدى هيئة الدواء */}
                    <div className="pt-2 border-t border-orange-200/60 grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-slate-700 font-bold mb-1 flex items-center gap-1">
                          <Mail className="w-3.5 h-3.5 text-orange-600" />
                          <span>ميل الفرع</span>
                        </label>
                        <input
                          type="email"
                          value={formData.branchEmail}
                          onChange={(e) => setFormData({ ...formData, branchEmail: e.target.value })}
                          placeholder="branch@taypharmacies.com"
                          dir="ltr"
                          className="w-full border border-orange-200 rounded-lg p-2 bg-white focus:outline-none focus:ring-2 focus:ring-orange-500 text-slate-900 font-mono text-left"
                        />
                      </div>

                      <div>
                        <label className="block text-slate-700 font-bold mb-1 flex items-center gap-1">
                          <Mail className="w-3.5 h-3.5 text-amber-600" />
                          <span>ميل صاحب الصيدلية</span>
                        </label>
                        <input
                          type="email"
                          value={formData.ownerEmail}
                          onChange={(e) => setFormData({ ...formData, ownerEmail: e.target.value })}
                          placeholder="owner@taypharmacies.com"
                          dir="ltr"
                          className="w-full border border-orange-200 rounded-lg p-2 bg-white focus:outline-none focus:ring-2 focus:ring-orange-500 text-slate-900 font-mono text-left"
                        />
                      </div>

                      <div>
                        <label className="block text-slate-700 font-bold mb-1 flex items-center gap-1">
                          <Mail className="w-3.5 h-3.5 text-emerald-600" />
                          <span>ميل مدير الصيدلية لدى هيئة الدواء</span>
                        </label>
                        <input
                          type="email"
                          value={formData.edaManagerEmail}
                          onChange={(e) => setFormData({ ...formData, edaManagerEmail: e.target.value })}
                          placeholder="eda.manager@taypharmacies.com"
                          dir="ltr"
                          className="w-full border border-orange-200 rounded-lg p-2 bg-white focus:outline-none focus:ring-2 focus:ring-orange-500 text-slate-900 font-mono text-left"
                        />
                      </div>
                    </div>
                  </div>

                  {/* القسم 4: المساحات الإعلانية المتاحة حسب الكاتجري ومعدل الإقبال */}
                  <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                          <Layers className="w-4 h-4 text-amber-600" />
                          <span>المساحات الإعلانية ومعدل الإقبال (كل أنواع المساحات حسب الكاتجري المضافة)</span>
                        </h3>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          تحديد أعداد كل نوع مساحة متاحة في هذا الفرع حسب الكاتجري المضافة مع إمكانية إضافة أو تعديل أي كاتجري أو مساحة
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowInlineAddCategory(prev => !prev)}
                        className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-orange-600 to-amber-600 hover:from-orange-700 hover:to-amber-700 text-white text-[11px] font-bold flex items-center gap-1.5 shadow-xs cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>+ إضافة نوع مساحة (كاتجري جديد)</span>
                      </button>
                    </div>

                    {/* المؤشرات العامة للفرع: الأرفف والشاشات وكثافة الإقبال والمساحة الخارجية */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div>
                        <label className="block text-slate-700 font-bold mb-1">إجمالي الأرفف</label>
                        <input
                          type="number"
                          min="1"
                          max="200"
                          value={formData.totalShelves}
                          onChange={(e) => setFormData({ ...formData, totalShelves: Number(e.target.value) })}
                          className="w-full border border-slate-300 rounded-lg p-2 bg-white font-mono font-bold text-center"
                        />
                      </div>

                      <div>
                        <label className="block text-slate-700 font-bold mb-1">الشاشات الرقمية</label>
                        <input
                          type="number"
                          min="0"
                          max="50"
                          value={formData.digitalScreens}
                          onChange={(e) => {
                            const val = Math.max(0, Number(e.target.value) || 0);
                            const screenCat = spaceCategories.find(c => c.name.includes('شاشة'));
                            setFormData(prev => ({
                              ...prev,
                              digitalScreens: val,
                              categoryCounts: screenCat
                                ? { ...prev.categoryCounts, [screenCat.name]: val }
                                : prev.categoryCounts
                            }));
                          }}
                          className="w-full border border-slate-300 rounded-lg p-2 bg-white font-mono font-bold text-center"
                        />
                      </div>

                      <div>
                        <label className="block text-slate-700 font-bold mb-1">كثافة الإقبال (1-5)</label>
                        <select
                          value={formData.footfallRating}
                          onChange={(e) => setFormData({ ...formData, footfallRating: Number(e.target.value) })}
                          className="w-full border border-slate-300 rounded-lg p-2 bg-white font-bold text-center"
                        >
                          <option value="5">★★★★★ (استثنائي)</option>
                          <option value="4">★★★★☆ (مرتفع جداً)</option>
                          <option value="3">★★★☆☆ (متوسط نشط)</option>
                          <option value="2">★★☆☆☆ (ناشئ)</option>
                          <option value="1">★☆☆☆☆ (هادئ)</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-slate-700 font-bold mb-1">مساحة خارجية للبروموتر</label>
                        <select
                          value={formData.hasOutdoorSpace ? 'yes' : 'no'}
                          onChange={(e) => {
                            const isYes = e.target.value === 'yes';
                            const outdoorCat = spaceCategories.find(c => c.name.includes('خارجية'));
                            setFormData(prev => ({
                              ...prev,
                              hasOutdoorSpace: isYes,
                              categoryCounts: outdoorCat
                                ? {
                                    ...prev.categoryCounts,
                                    [outdoorCat.name]: isYes ? Math.max(1, prev.categoryCounts[outdoorCat.name] || 1) : 0
                                  }
                                : prev.categoryCounts
                            }));
                          }}
                          className="w-full border border-slate-300 rounded-lg p-2 bg-white font-bold text-center"
                        >
                          <option value="yes">نعم (متاحة)</option>
                          <option value="no">لا (داخلية فقط)</option>
                        </select>
                      </div>
                    </div>

                    {/* نافذة مصغرة لإضافة كاتجري جديد مباشرة من داخل بيانات الفرع */}
                    {showInlineAddCategory && (
                      <div className="p-3.5 rounded-xl bg-amber-50/90 border border-amber-300 space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="font-extrabold text-amber-950 flex items-center gap-1.5">
                            <Plus className="w-4 h-4 text-orange-600" />
                            <span>إضافة نوع مساحة إعلانية جديد (كاتجري) إلى النظام والفرع</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => setShowInlineAddCategory(false)}
                            className="text-slate-400 hover:text-slate-700"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                          <div>
                            <label className="block text-[11px] font-bold text-slate-700 mb-1">اسم نوع المساحة (الكاتجري) *</label>
                            <input
                              type="text"
                              value={inlineCatName}
                              onChange={(e) => setInlineCatName(e.target.value)}
                              placeholder="مثال: استاند تجميل مضيء"
                              className="w-full border border-amber-300 rounded-lg p-2 bg-white font-bold text-slate-900"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-slate-700 mb-1">المسمى التفصيلي في العقود</label>
                            <input
                              type="text"
                              value={inlineCatFullTitle}
                              onChange={(e) => setInlineCatFullTitle(e.target.value)}
                              placeholder="مثال: استاند تجميل مضيء كامل"
                              className="w-full border border-amber-300 rounded-lg p-2 bg-white text-slate-900"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-slate-700 mb-1">الأبعاد الافتراضية</label>
                            <input
                              type="text"
                              value={inlineCatDimensions}
                              onChange={(e) => setInlineCatDimensions(e.target.value)}
                              placeholder="مثال: 2.0م × 1.5م"
                              className="w-full border border-amber-300 rounded-lg p-2 bg-white text-slate-900"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-slate-700 mb-1">قيمة الإيجار الشهري (ج.م)</label>
                            <input
                              type="number"
                              min="0"
                              value={inlineCatPrice}
                              onChange={(e) => setInlineCatPrice(Number(e.target.value))}
                              className="w-full border border-amber-300 rounded-lg p-2 bg-white font-mono font-bold text-slate-900"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-slate-700 mb-1">العدد المتاح بالفرع</label>
                            <input
                              type="number"
                              min="0"
                              max="200"
                              value={inlineCatInitialCount}
                              onChange={(e) => setInlineCatInitialCount(Number(e.target.value))}
                              className="w-full border border-amber-300 rounded-lg p-2 bg-white font-mono font-bold text-center text-slate-900"
                            />
                          </div>
                        </div>

                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setShowInlineAddCategory(false)}
                            className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 font-bold"
                          >
                            إلغاء
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSaveInlineCategory(null)}
                            className="px-4 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white font-bold flex items-center gap-1.5 shadow-xs cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>إضافة الكاتجري واعتماده للفرع</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {/* قائمة كل أنواع المساحات المتاحة حسب الكاتجري المضافة مع إمكانية التعديل وتحديد العدد بالفرع */}
                    <div className="pt-2 border-t border-slate-200/80 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="font-extrabold text-slate-800 text-xs flex items-center gap-1.5">
                          <Tag className="w-3.5 h-3.5 text-orange-600" />
                          <span>أنواع المساحات المتاحة بالفرع حسب الكاتجري المضافة ({spaceCategories.length} أنواع):</span>
                        </span>
                        <span className="text-[11px] font-mono font-bold text-orange-800 bg-orange-50 px-2.5 py-0.5 rounded-full border border-orange-200">
                          إجمالي المساحات المفعّلة بالفرع:{' '}
                          {spaceCategories.reduce((sum, c) => sum + (Number(formData.categoryCounts[c.name]) || 0), 0)} مساحة
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {spaceCategories.map((cat) => {
                          const count = formData.categoryCounts[cat.name] ?? 0;
                          const isEditingThisCat = editingInlineCategoryId === cat.id;

                          return (
                            <div
                              key={cat.id}
                              className={`p-3 rounded-xl border transition-all ${
                                count > 0
                                  ? 'bg-white border-orange-200 shadow-2xs'
                                  : 'bg-slate-100/70 border-slate-200'
                              }`}
                            >
                              {isEditingThisCat ? (
                                <div className="space-y-2">
                                  <div className="flex items-center justify-between">
                                    <span className="text-[11px] font-extrabold text-orange-900">تعديل بيانات الكاتجري:</span>
                                    <button
                                      type="button"
                                      onClick={() => setEditingInlineCategoryId(null)}
                                      className="text-slate-400 hover:text-slate-700"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                  <div className="grid grid-cols-2 gap-2">
                                    <div>
                                      <label className="block text-[10px] text-slate-600 font-bold mb-0.5">اسم الكاتجري</label>
                                      <input
                                        type="text"
                                        value={editCatName}
                                        onChange={(e) => setEditCatName(e.target.value)}
                                        className="w-full border border-orange-300 rounded-lg p-1.5 text-xs font-bold bg-white"
                                      />
                                    </div>
                                    <div>
                                      <label className="block text-[10px] text-slate-600 font-bold mb-0.5">الأبعاد</label>
                                      <input
                                        type="text"
                                        value={editCatDimensions}
                                        onChange={(e) => setEditCatDimensions(e.target.value)}
                                        className="w-full border border-orange-300 rounded-lg p-1.5 text-xs bg-white"
                                      />
                                    </div>
                                  </div>
                                  <div className="grid grid-cols-2 gap-2 items-end">
                                    <div>
                                      <label className="block text-[10px] text-slate-600 font-bold mb-0.5">الإيجار الشهري (ج.م)</label>
                                      <input
                                        type="number"
                                        min="0"
                                        value={editCatPrice}
                                        onChange={(e) => setEditCatPrice(Number(e.target.value))}
                                        className="w-full border border-orange-300 rounded-lg p-1.5 text-xs font-mono font-bold bg-white"
                                      />
                                    </div>
                                    <div className="flex items-center justify-end gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() => handleSaveEditInlineCategory(cat.id)}
                                        className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center gap-1"
                                      >
                                        <Check className="w-3.5 h-3.5" />
                                        <span>حفظ</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteSpaceCategory(cat.id, cat.name)}
                                        className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg border border-rose-200 cursor-pointer"
                                        title="مسح كاتجري المساحة الإعلانية"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              ) : (
                                <div className="flex items-center justify-between gap-2">
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      <span className="font-extrabold text-slate-900 text-xs truncate">
                                        {cat.name}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => handleStartEditInlineCategory(cat.id)}
                                        className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-bold text-orange-700 hover:text-orange-900 bg-orange-50 hover:bg-orange-100 rounded border border-orange-200 transition-colors cursor-pointer"
                                        title="تعديل بيانات الكاتجري (الاسم، الأبعاد، السعر)"
                                      >
                                        <Edit3 className="w-2.5 h-2.5" />
                                        <span>تعديل</span>
                                      </button>
                                      {confirmDeleteCategoryId === `form-${cat.id}` ? (
                                        <span className="inline-flex items-center gap-1">
                                          <button
                                            type="button"
                                            onClick={() => handleDeleteSpaceCategory(cat.id, cat.name)}
                                            className="px-1.5 py-0.5 bg-red-600 hover:bg-red-700 text-white rounded text-[10px] font-bold cursor-pointer"
                                          >
                                            تأكيد المسح
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => setConfirmDeleteCategoryId(null)}
                                            className="px-1.5 py-0.5 bg-slate-200 text-slate-700 rounded text-[10px] font-bold cursor-pointer"
                                          >
                                            إلغاء
                                          </button>
                                        </span>
                                      ) : (
                                        <button
                                          type="button"
                                          onClick={() => setConfirmDeleteCategoryId(`form-${cat.id}`)}
                                          className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-bold text-red-600 hover:text-red-800 bg-red-50 hover:bg-red-100 rounded border border-red-200 transition-colors cursor-pointer"
                                          title="مسح كاتجري المساحة الإعلانية"
                                        >
                                          <Trash2 className="w-2.5 h-2.5" />
                                          <span>مسح</span>
                                        </button>
                                      )}
                                    </div>
                                    <div className="flex items-center gap-2 mt-1 text-[11px] text-slate-500 flex-wrap">
                                      <span>الأبعاد: <strong className="text-slate-700">{cat.defaultDimensions}</strong></span>
                                      <span>·</span>
                                      <span className="font-mono font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                                        سعر {formData.classTier === '__CUSTOM__' ? formData.customClassInput || 'الكلاس' : formData.classTier}:{' '}
                                        {getSpacePriceForClass(
                                          cat.name,
                                          formData.classTier === '__CUSTOM__' ? formData.customClassInput : formData.classTier
                                        ).toLocaleString('ar-EG')}{' '}
                                        ج.م
                                      </span>
                                    </div>
                                  </div>

                                  {/* التحكم في العدد المتاح بالفرع لهذا الكاتجري */}
                                  <div className="flex flex-col items-end gap-1 shrink-0">
                                    <span className="text-[10px] font-bold text-slate-500">العدد المتاح بالفرع</span>
                                    <div className="flex items-center gap-1">
                                      <button
                                        type="button"
                                        onClick={() => handleFormCategoryCountChange(cat.name, count - 1)}
                                        className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-extrabold flex items-center justify-center border border-slate-300 cursor-pointer"
                                      >
                                        -
                                      </button>
                                      <input
                                        type="number"
                                        min="0"
                                        max="200"
                                        value={count}
                                        onChange={(e) => handleFormCategoryCountChange(cat.name, Number(e.target.value))}
                                        className={`w-14 text-center font-mono font-extrabold text-xs rounded-lg py-1 border ${
                                          count > 0
                                            ? 'bg-orange-50/50 border-orange-300 text-orange-950'
                                            : 'bg-white border-slate-300 text-slate-400'
                                        }`}
                                      />
                                      <button
                                        type="button"
                                        onClick={() => handleFormCategoryCountChange(cat.name, count + 1)}
                                        className="w-7 h-7 rounded-lg bg-orange-100 hover:bg-orange-200 text-orange-900 font-extrabold flex items-center justify-center border border-orange-300 cursor-pointer"
                                      >
                                        +
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* في وضع تعديل الفرع: عرض وإضافة وتعديل المساحات المسجلة تفصيلياً داخل الفرع */}
                    {isEditMode && branchToEdit && (
                      <div className="pt-3 border-t border-slate-200/80 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-extrabold text-slate-800 text-xs flex items-center gap-1.5">
                            <Store className="w-3.5 h-3.5 text-emerald-600" />
                            <span>
                              المساحات المسجلة تفصيلياً بفرع {branchToEdit.name} (تعديل أو إضافة مساحة مخصصة):
                            </span>
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setInlineSlotType(spaceCategories[0]?.name || 'واجهة زجاجية');
                              setInlineSlotDimensions(spaceCategories[0]?.defaultDimensions || '2.0م × 1.5م');
                              setInlineSlotPrice(spaceCategories[0]?.defaultMonthlyPrice || 15000);
                              setShowInlineAddSlot(prev => !prev);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                            <span>+ إضافة مساحة تفصيلية للفرع</span>
                          </button>
                        </div>

                        {showInlineAddSlot && (
                          <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-2.5">
                            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                              <div>
                                <label className="block text-[10px] font-bold text-slate-700 mb-0.5">نوع المساحة (الكاتجري)</label>
                                <select
                                  value={inlineSlotType}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setInlineSlotType(val);
                                    const found = spaceCategories.find(c => c.name === val);
                                    if (found) {
                                      setInlineSlotDimensions(found.defaultDimensions);
                                      setInlineSlotPrice(found.defaultMonthlyPrice);
                                    }
                                  }}
                                  className="w-full border border-emerald-300 rounded-lg p-1.5 text-xs font-bold bg-white"
                                >
                                  {spaceCategories.map(c => (
                                    <option key={c.id} value={c.name}>{c.name}</option>
                                  ))}
                                </select>
                              </div>
                              <div>
                                <label className="block text-[10px] font-bold text-slate-700 mb-0.5">اسم / رقم المساحة بالفرع</label>
                                <input
                                  type="text"
                                  value={inlineSlotName}
                                  onChange={(e) => setInlineSlotName(e.target.value)}
                                  placeholder="مثال: واجهة يمين المدخل"
                                  className="w-full border border-emerald-300 rounded-lg p-1.5 text-xs font-bold bg-white"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] font-bold text-slate-700 mb-0.5">الأبعاد</label>
                                <input
                                  type="text"
                                  value={inlineSlotDimensions}
                                  onChange={(e) => setInlineSlotDimensions(e.target.value)}
                                  className="w-full border border-emerald-300 rounded-lg p-1.5 text-xs bg-white"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] font-bold text-slate-700 mb-0.5">الإيجار الشهري (ج.م)</label>
                                <input
                                  type="number"
                                  min="0"
                                  value={inlineSlotPrice}
                                  onChange={(e) => setInlineSlotPrice(Number(e.target.value))}
                                  className="w-full border border-emerald-300 rounded-lg p-1.5 text-xs font-mono font-bold bg-white"
                                />
                              </div>
                            </div>
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setShowInlineAddSlot(false)}
                                className="px-2.5 py-1 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-600"
                              >
                                إلغاء
                              </button>
                              <button
                                type="button"
                                onClick={() => handleAddInlineBranchSlot(branchToEdit.id, formData.name || branchToEdit.name)}
                                className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center gap-1"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>حفظ المساحة للفرع</span>
                              </button>
                            </div>
                          </div>
                        )}

                        {(() => {
                          const slotsOfBranch = branchSlots.filter(s => s.branchId === branchToEdit.id);
                          if (slotsOfBranch.length === 0) {
                            return (
                              <p className="text-[11px] text-slate-500 bg-white border border-slate-200 rounded-lg p-2.5 text-center">
                                سيتم توليد المساحات التفصيلية للفرع تلقائياً حسب الأعداد المحددة أعلاه فور الضغط على زر الحفظ، أو يمكنك إضافة مساحة مخصصة الآن.
                              </p>
                            );
                          }
                          return (
                            <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                              {slotsOfBranch.map(slot => {
                                const isEditingThisSlot = editingInlineSlotId === slot.id;
                                return (
                                  <div
                                    key={slot.id}
                                    className="p-2 rounded-lg bg-white border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs"
                                  >
                                    {isEditingThisSlot ? (
                                      <div className="w-full grid grid-cols-1 sm:grid-cols-5 gap-2 items-center">
                                        <select
                                          value={editInlineSlotType}
                                          onChange={(e) => setEditInlineSlotType(e.target.value)}
                                          className="border border-orange-300 rounded p-1 text-xs font-bold bg-white"
                                        >
                                          {spaceCategories.map(c => (
                                            <option key={c.id} value={c.name}>{c.name}</option>
                                          ))}
                                        </select>
                                        <input
                                          type="text"
                                          value={editInlineSlotName}
                                          onChange={(e) => setEditInlineSlotName(e.target.value)}
                                          className="border border-orange-300 rounded p-1 text-xs font-bold bg-white sm:col-span-2"
                                        />
                                        <input
                                          type="text"
                                          value={editInlineSlotDimensions}
                                          onChange={(e) => setEditInlineSlotDimensions(e.target.value)}
                                          className="border border-orange-300 rounded p-1 text-xs bg-white"
                                        />
                                        <div className="flex items-center gap-1">
                                          <input
                                            type="number"
                                            value={editInlineSlotPrice}
                                            onChange={(e) => setEditInlineSlotPrice(Number(e.target.value))}
                                            className="border border-orange-300 rounded p-1 text-xs font-mono font-bold bg-white w-20"
                                          />
                                          <button
                                            type="button"
                                            onClick={() => handleSaveEditInlineSlot(slot.id)}
                                            className="px-2 py-1 bg-emerald-600 text-white rounded text-[10px] font-bold"
                                          >
                                            حفظ
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => setEditingInlineSlotId(null)}
                                            className="px-1.5 py-1 bg-slate-200 text-slate-700 rounded text-[10px] font-bold"
                                          >
                                            ×
                                          </button>
                                        </div>
                                      </div>
                                    ) : (
                                      <>
                                        <div className="flex items-center gap-2 min-w-0">
                                          <span className="px-2 py-0.5 rounded bg-orange-50 text-orange-900 border border-orange-200 font-bold text-[10px] shrink-0">
                                            {slot.slotType}
                                          </span>
                                          <span className="font-bold text-slate-900 truncate">{slot.slotNumberOrName}</span>
                                          <span className="text-[11px] text-slate-500">({slot.dimensions})</span>
                                        </div>
                                        <div className="flex items-center gap-2 shrink-0">
                                          <span className="font-mono font-bold text-emerald-700 text-[11px]">
                                            {slot.monthlyPrice.toLocaleString('ar-EG')} ج.م
                                          </span>
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setEditingInlineSlotId(slot.id);
                                              setEditInlineSlotType(slot.slotType);
                                              setEditInlineSlotName(slot.slotNumberOrName);
                                              setEditInlineSlotDimensions(slot.dimensions);
                                              setEditInlineSlotPrice(slot.monthlyPrice);
                                            }}
                                            className="px-2 py-0.5 rounded bg-slate-100 hover:bg-orange-50 text-slate-700 hover:text-orange-800 text-[10px] font-bold flex items-center gap-1"
                                          >
                                            <Edit3 className="w-2.5 h-2.5" />
                                            <span>تعديل</span>
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => {
                                              deleteBranchSlot(slot.id);
                                              showToast(`تم حذف المساحة "${slot.slotNumberOrName}"`);
                                            }}
                                            className="p-1 text-slate-400 hover:text-rose-600 rounded"
                                            title="حذف المساحة"
                                          >
                                            <Trash2 className="w-3 h-3" />
                                          </button>
                                        </div>
                                      </>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          );
                        })()}
                      </div>
                    )}
                  </div>

                  {/* أزرار الحفظ والإلغاء */}
                  <div className="pt-3 border-t border-orange-100 flex items-center justify-end gap-2.5">
                    <button
                      type="button"
                      onClick={() => setIsBranchFormOpen(false)}
                      className="px-4 py-2 text-xs font-bold text-slate-600 hover:text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors"
                    >
                      إلغاء
                    </button>
                    
                    <button
                      type="submit"
                      className="flex items-center gap-2 px-5 py-2.5 text-xs font-bold text-white bg-gradient-to-r from-orange-700 via-orange-600 to-amber-600 hover:from-orange-800 hover:to-amber-700 rounded-xl transition-all shadow-md shadow-orange-950/20"
                    >
                      <Save className="w-4 h-4" />
                      <span>{isEditMode ? 'حفظ تعديلات الفرع والكلاس' : 'تأكيد إضافة الفرع للشبكة'}</span>
                    </button>
                  </div>

                </form>

              </div>
            </div>
          )}

          {/* نافذة إدارة الكلاسات وقائمة أسعار كل مكان حسب الكلاس (تعمم على كل فروع الكلاس) */}
          {showClassManagerModal && (
            <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
              <div className="bg-white rounded-2xl shadow-2xl border border-orange-200 max-w-5xl w-full max-h-[92vh] flex flex-col overflow-hidden text-xs">
                {/* رأس النافذة */}
                <div className="p-4 sm:p-5 bg-gradient-to-r from-[#241206] via-[#1b0d04] to-[#120702] text-white flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-orange-500/20 border border-orange-400/40 text-amber-300 flex items-center justify-center shrink-0">
                      <SlidersHorizontal className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-extrabold text-sm sm:text-base text-white">
                          إدارة الكلاسات وقائمة أسعار الأماكن والواجهات والاستاندات حسب الكلاس
                        </h3>
                        <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[10px] font-bold">
                          تُعمم تلقائياً على كل فروع الكلاس
                        </span>
                      </div>
                      <p className="text-[11px] text-orange-200/80 mt-0.5">
                        حدد سعر كل مكان إعلاني (واجهات زجاجية، شاشات، استاندات جندولا، أرفف مستوى النظر، كاشير...) لكل كلاس ليتم تعميمه على جميع فروع الكلاس
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => setShowClassManagerModal(false)}
                    className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* محتوى النافذة القابل للتمرير */}
                <div className="p-4 sm:p-5 overflow-y-auto space-y-5 flex-1">
                  {/* القسم الأول: الكلاسات المسجلة وإضافة كلاس جديد */}
                  <div className="bg-orange-50/50 rounded-2xl border border-orange-200/80 p-4 space-y-3">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                      <div>
                        <span className="font-extrabold text-slate-900 text-xs sm:text-sm block">
                          1. الكلاسات المعتمدة بالمنظومة ({availableClasses.length} كلاسات):
                        </span>
                        <span className="text-[11px] text-slate-500">
                          انقر على أي كلاس لعرض وتعديل قائمة أسعار الواجهات والاستاندات الخاصة به أو أضف كلاساً جديداً
                        </span>
                      </div>

                      {/* إضافة كلاس جديد */}
                      <div className="flex items-center gap-2 w-full md:w-auto">
                        <input
                          type="text"
                          value={newClassInput}
                          onChange={(e) => setNewClassInput(e.target.value)}
                          placeholder="إضافة كلاس جديد (مثلاً: Class VIP)..."
                          className="flex-1 md:w-60 border border-orange-300 rounded-xl px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-orange-500 text-slate-900 font-bold"
                        />
                        <button
                          type="button"
                          onClick={handleAddNewClass}
                          className="px-3.5 py-2 bg-gradient-to-r from-orange-700 to-amber-600 text-white font-bold rounded-xl hover:from-orange-800 hover:to-amber-700 transition-all shrink-0 flex items-center gap-1 cursor-pointer shadow-xs"
                        >
                          <Plus className="w-4 h-4" />
                          <span>إضافة كلاس</span>
                        </button>
                      </div>
                    </div>

                    {/* أزرار التبديل بين الكلاسات وجدول المقارنة الشامل */}
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setActiveClassPricingTab('ALL_MATRIX')}
                        className={`px-3.5 py-2 rounded-xl font-extrabold text-xs flex items-center gap-1.5 transition-all cursor-pointer border ${
                          activeClassPricingTab === 'ALL_MATRIX'
                            ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                            : 'bg-white text-slate-700 border-slate-200 hover:border-orange-300'
                        }`}
                      >
                        <Layers className="w-3.5 h-3.5 text-amber-400" />
                        <span>جدول أسعار جميع الكلاسات معاً</span>
                      </button>

                      {availableClasses.map((cls) => {
                        const count = branches.filter(b => b.classTier === cls).length;
                        const isSelectedTab = activeClassPricingTab === cls;
                        return (
                          <button
                            key={cls}
                            type="button"
                            onClick={() => setActiveClassPricingTab(cls)}
                            className={`px-3.5 py-2 rounded-xl font-extrabold text-xs flex items-center gap-2 transition-all cursor-pointer border ${
                              isSelectedTab
                                ? 'bg-gradient-to-r from-orange-700 to-amber-600 text-white border-orange-700 shadow-sm'
                                : 'bg-white text-slate-800 border-orange-200 hover:bg-orange-50'
                            }`}
                          >
                            <span className="font-mono">{cls}</span>
                            <span
                              className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono ${
                                isSelectedTab
                                  ? 'bg-white/20 text-white'
                                  : 'bg-orange-100 text-orange-900'
                              }`}
                            >
                              {count} فرع
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* القسم الثاني: قائمة أسعار كل مكان حسب الكلاس (الواجهات، الاستاندات، الأرفف...) */}
                  {activeClassPricingTab === 'ALL_MATRIX' ? (
                    <div className="space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <h4 className="font-extrabold text-slate-900 text-sm flex items-center gap-1.5">
                            <Store className="w-4 h-4 text-orange-600" />
                            <span>
                              2. جدول قائمة أسعار الأماكن الإعلانية (الواجهات والاستاندات والأرفف) حسب كل كلاس
                            </span>
                          </h4>
                          <p className="text-[11px] text-slate-500">
                            عدّل السعر الشهري (ج.م) لأي مكان تحت الكلاس المطلوب ثم اضغط «حفظ وتعميم الأسعار» ليتم تطبيقه فوراً على كل فروع الكلاس
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={handleGeneralizeAllClassPrices}
                          className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-extrabold text-xs flex items-center gap-1.5 shadow-md cursor-pointer shrink-0 self-start sm:self-auto"
                        >
                          <Check className="w-4 h-4" />
                          <span>حفظ وتعميم كافة الأسعار على جميع فروع الكلاسات ({branches.length} فرعاً)</span>
                        </button>
                      </div>

                      <div className="overflow-x-auto rounded-2xl border border-slate-200 shadow-xs">
                        <table className="w-full text-right border-collapse">
                          <thead>
                            <tr className="bg-slate-900 text-white text-[11px]">
                              <th className="p-3 font-extrabold border-l border-slate-700 min-w-[190px]">
                                نوع المكان / الواجهة / الاستاند
                              </th>
                              <th className="p-3 font-extrabold border-l border-slate-700 min-w-[100px]">
                                الأبعاد القياسية
                              </th>
                              {availableClasses.map((cls) => {
                                const bCount = branches.filter(b => b.classTier === cls).length;
                                return (
                                  <th
                                    key={cls}
                                    className="p-3 font-extrabold border-l border-slate-700 min-w-[145px] text-center"
                                  >
                                    <div className="font-mono text-amber-300 text-xs">{cls}</div>
                                    <div className="text-[10px] text-slate-300 font-normal mt-0.5">
                                      يُعمم على ({bCount}) فرع
                                    </div>
                                  </th>
                                );
                              })}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200 bg-white">
                            {spaceCategories.map((cat) => (
                              <tr key={cat.id} className="hover:bg-orange-50/30 transition-colors">
                                <td className="p-3 border-l border-slate-100">
                                  <div className="flex items-center justify-between gap-2">
                                    <div>
                                      <div className="font-extrabold text-slate-900 text-xs">{cat.name}</div>
                                      {cat.fullTitle && cat.fullTitle !== cat.name && (
                                        <div className="text-[10px] text-slate-500 mt-0.5">{cat.fullTitle}</div>
                                      )}
                                    </div>
                                    {confirmDeleteCategoryId === `matrix-${cat.id}` ? (
                                      <div className="flex items-center gap-1 shrink-0">
                                        <button
                                          type="button"
                                          onClick={() => handleDeleteSpaceCategory(cat.id, cat.name)}
                                          className="px-2 py-0.5 bg-red-600 hover:bg-red-700 text-white rounded text-[10px] font-bold cursor-pointer"
                                        >
                                          تأكيد
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setConfirmDeleteCategoryId(null)}
                                          className="px-1.5 py-0.5 bg-slate-200 text-slate-700 rounded text-[10px] font-bold cursor-pointer"
                                        >
                                          إلغاء
                                        </button>
                                      </div>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteCategoryId(`matrix-${cat.id}`)}
                                        className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer shrink-0"
                                        title={`مسح الكاتجري "${cat.name}"`}
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                </td>
                                <td className="p-3 border-l border-slate-100 font-mono text-[11px] text-slate-600 font-bold">
                                  {cat.defaultDimensions}
                                </td>
                                {availableClasses.map((cls) => {
                                  const draftPrice =
                                    classPricingDraft[cat.id]?.[cls] ?? getSpacePriceForClass(cat.name, cls);
                                  return (
                                    <td key={cls} className="p-2.5 border-l border-slate-100 text-center">
                                      <div className="relative flex items-center">
                                        <input
                                          type="number"
                                          min="0"
                                          step="500"
                                          value={draftPrice}
                                          onChange={(e) =>
                                            handleDraftClassPriceChange(cat.id, cls, Number(e.target.value))
                                          }
                                          className="w-full border border-orange-200 focus:border-orange-600 rounded-xl px-2.5 py-1.5 text-center font-mono font-extrabold text-xs text-emerald-900 bg-emerald-50/40 focus:bg-white focus:outline-none"
                                        />
                                        <span className="text-[10px] text-slate-400 mr-1 shrink-0">ج.م</span>
                                      </div>
                                    </td>
                                  );
                                })}
                              </tr>
                            ))}
                          </tbody>
                          <tfoot>
                            <tr className="bg-slate-50 border-t border-slate-200">
                              <td colSpan={2} className="p-3 font-extrabold text-slate-700 text-xs">
                                تعميم سريع لكل كلاس منفرداً:
                              </td>
                              {availableClasses.map((cls) => {
                                const bCount = branches.filter(b => b.classTier === cls).length;
                                return (
                                  <td key={cls} className="p-2.5 text-center border-l border-slate-100">
                                    <button
                                      type="button"
                                      onClick={() => handleGeneralizeSingleClassPrices(cls)}
                                      className="w-full py-1.5 px-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold text-[11px] transition-colors cursor-pointer shadow-xs"
                                    >
                                      تعميم على {cls} ({bCount} فرع)
                                    </button>
                                  </td>
                                );
                              })}
                            </tr>
                          </tfoot>
                        </table>
                      </div>
                    </div>
                  ) : (
                    /* عرض وتعديل قائمة أسعار كلاس واحد محدد مع التعميم على كافة فروع الكلاس */
                    (() => {
                      const targetClass = activeClassPricingTab;
                      const classBranches = branches.filter(b => b.classTier === targetClass);
                      return (
                        <div className="space-y-4">
                          <div className="p-4 rounded-2xl bg-gradient-to-l from-orange-100/80 via-amber-50/60 to-white border border-orange-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="px-2.5 py-0.5 rounded-lg bg-orange-700 text-white font-mono font-extrabold text-xs">
                                  {targetClass}
                                </span>
                                <h4 className="font-extrabold text-slate-900 text-sm">
                                  قائمة أسعار الأماكن والواجهات والاستاندات الخاصة بكلاس ({targetClass})
                                </h4>
                              </div>
                              <p className="text-[11px] text-slate-600 mt-1">
                                عند تعديل وحفظ هذه القائمة يتم تعميم الأسعار تلقائياً على جميع فروع{' '}
                                <strong className="font-mono text-orange-900">{targetClass}</strong> والبالغ عددها{' '}
                                <strong className="font-mono text-emerald-800">{classBranches.length} فرعاً</strong>.
                              </p>
                            </div>

                            <button
                              type="button"
                              onClick={() => handleGeneralizeSingleClassPrices(targetClass)}
                              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-extrabold text-xs flex items-center gap-1.5 shadow-md cursor-pointer shrink-0 self-start sm:self-auto"
                            >
                              <Check className="w-4 h-4" />
                              <span>
                                حفظ وتعميم أسعار ({targetClass}) على كل فروع الكلاس ({classBranches.length} فرعاً)
                              </span>
                            </button>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                            {spaceCategories.map((cat) => {
                              const currentVal =
                                classPricingDraft[cat.id]?.[targetClass] ??
                                getSpacePriceForClass(cat.name, targetClass);
                              return (
                                <div
                                  key={cat.id}
                                  className="p-4 rounded-2xl border border-orange-200/80 bg-white shadow-xs flex flex-col justify-between gap-3"
                                >
                                  <div>
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="font-extrabold text-slate-900 text-xs sm:text-sm">
                                        {cat.name}
                                      </span>
                                      <div className="flex items-center gap-1.5">
                                        <span className="text-[10px] font-mono bg-slate-100 text-slate-700 px-2 py-0.5 rounded font-bold">
                                          {cat.defaultDimensions}
                                        </span>
                                        {confirmDeleteCategoryId === `cls-${cat.id}` ? (
                                          <div className="flex items-center gap-1">
                                            <button
                                              type="button"
                                              onClick={() => handleDeleteSpaceCategory(cat.id, cat.name)}
                                              className="px-1.5 py-0.5 bg-red-600 hover:bg-red-700 text-white rounded text-[10px] font-bold cursor-pointer"
                                            >
                                              تأكيد
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() => setConfirmDeleteCategoryId(null)}
                                              className="px-1.5 py-0.5 bg-slate-200 text-slate-700 rounded text-[10px] font-bold cursor-pointer"
                                            >
                                              إلغاء
                                            </button>
                                          </div>
                                        ) : (
                                          <button
                                            type="button"
                                            onClick={() => setConfirmDeleteCategoryId(`cls-${cat.id}`)}
                                            className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                                            title={`مسح الكاتجري "${cat.name}"`}
                                          >
                                            <Trash2 className="w-3.5 h-3.5" />
                                          </button>
                                        )}
                                      </div>
                                    </div>
                                    {cat.fullTitle && (
                                      <p className="text-[11px] text-slate-500 mt-1">{cat.fullTitle}</p>
                                    )}
                                  </div>

                                  <div className="pt-2 border-t border-slate-100">
                                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                                      سعر الإيجار الشهري في فروع ({targetClass}):
                                    </label>
                                    <div className="flex items-center gap-2">
                                      <input
                                        type="number"
                                        min="0"
                                        step="500"
                                        value={currentVal}
                                        onChange={(e) =>
                                          handleDraftClassPriceChange(
                                            cat.id,
                                            targetClass,
                                            Number(e.target.value)
                                          )
                                        }
                                        className="flex-1 border border-orange-300 focus:border-orange-600 rounded-xl px-3 py-2 font-mono font-extrabold text-sm text-emerald-900 bg-emerald-50/40 focus:bg-white focus:outline-none"
                                      />
                                      <span className="font-bold text-slate-600 text-xs">ج.م / شهر</span>
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })()
                  )}
                </div>

                {/* تذييل النافذة */}
                <div className="p-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <span className="text-[11px] text-slate-500">
                    ملاحظة: الأسعار المعممة لكل كلاس تطبق تلقائياً في بيانات الفروع، عقود الإيجارات، واللينك الخارجي المرسل للشركات.
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowClassManagerModal(false)}
                      className="px-4 py-2 text-xs font-bold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-xl cursor-pointer"
                    >
                      إغلاق
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        handleGeneralizeAllClassPrices();
                        setShowClassManagerModal(false);
                      }}
                      className="px-5 py-2 text-xs font-extrabold text-white bg-gradient-to-r from-orange-700 to-amber-600 hover:from-orange-800 hover:to-amber-700 rounded-xl shadow-sm cursor-pointer flex items-center gap-1.5"
                    >
                      <Save className="w-4 h-4" />
                      <span>حفظ وتعميم كافة أسعار الكلاسات وإغلاق</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* نافذة إعدادات وتوصيل Supabase المباشرة (Supabase Connection & SQL Modal) */}
          {showSupabaseModal && (
            <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
              <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-xl w-full p-5 text-xs space-y-4 max-h-[92vh] overflow-y-auto">
                
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-600 to-teal-700 text-white flex items-center justify-center shadow-xs">
                      <Database className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="font-extrabold text-sm text-slate-900">إعدادات قاعدة بيانات Supabase (مشروع rpispqlijsfroruxidsd)</h3>
                      <p className="text-[11px] text-slate-500">الربط المباشر بجدول الفروع branches وعرض البيانات الحقيقية</p>
                    </div>
                  </div>
                  <button onClick={() => setShowSupabaseModal(false)} className="text-slate-400 hover:text-slate-700 p-1 cursor-pointer">
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* تنبيه إرشادي إذا لم يتم إدخال المفتاح */}
                {!getSupabaseConfig().isConfigured && (
                  <div className="bg-amber-50 border border-amber-300 p-3.5 rounded-xl flex items-start gap-2.5 text-amber-950">
                    <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <p className="font-bold text-xs">تنبيه: Supabase غير مهيأ بعد (بانتظار المفتاح العام Anon Key)</p>
                      <p className="text-[11px] text-amber-900 leading-relaxed">
                        مشروعك محدد وهو <code className="font-mono font-bold bg-amber-100 px-1 py-0.5 rounded text-amber-950">rpispqlijsfroruxidsd</code>. حتى تتمكن من رفع وتحديث بيانات الـ 75 فرعاً سحابياً، تحتاج لإدخال مفتاح <strong>anon public</strong> أدناه.
                      </p>
                    </div>
                  </div>
                )}

                {/* تفاصيل المشروع */}
                <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between text-[11px] flex-wrap gap-1">
                    <span className="text-slate-500 font-semibold">رابط المشروع السحابي (Project URL):</span>
                    <span className="font-mono font-bold text-slate-900 text-left" dir="ltr">https://rpispqlijsfroruxidsd.supabase.co</span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] flex-wrap gap-1">
                    <span className="text-slate-500 font-semibold">حالة الاتصال الحالية:</span>
                    <span className={`font-bold px-2 py-0.5 rounded text-[11px] ${
                      supabaseStatus === 'connected' 
                        ? 'bg-emerald-100 text-emerald-800 border border-emerald-300' 
                        : 'bg-amber-100 text-amber-800 border border-amber-300'
                    }`}>
                      {supabaseStatus === 'connected' ? 'متصل بنجاح بالسحابة' : 'الوضع المحلي الاحتياطي'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 pt-1.5 border-t border-slate-200/60 leading-relaxed">
                    {supabaseMessage}
                  </p>
                </div>

                {/* زر الانتقال المباشر للوحة تحكم Supabase */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 bg-slate-900 text-white rounded-xl">
                  <div>
                    <span className="font-bold text-xs block text-emerald-300">كيف أحصل على المفتاح الصحيح؟</span>
                    <span className="text-[11px] text-slate-300 block">من Project Settings ← API ← Project API keys ← انسخ 'anon public'</span>
                  </div>
                  <a
                    href="https://supabase.com/dashboard/project/rpispqlijsfroruxidsd/settings/api"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-lg text-xs transition-colors shrink-0 self-start sm:self-auto"
                  >
                    <span>فتح صفحة API Keys في Supabase</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>

                {/* شرح الفارق بين المفتاح العام والمفتاح السري لتجنب خطأ Forbidden use of secret API key */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                  <div className="bg-emerald-50 border border-emerald-300 p-2.5 rounded-xl">
                    <div className="font-bold text-emerald-900 flex items-center gap-1.5 mb-1">
                      <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>المفتاح المطلوب (صحيح):</span>
                    </div>
                    <p className="text-emerald-800 leading-relaxed">
                      انسخ مفتاح <strong>anon public</strong> (يحمل وسم <span className="bg-emerald-200 text-emerald-950 font-bold px-1 rounded">public</span> الأخضر). هذا هو المفتاح المخصص لمتصفحات الويب.
                    </p>
                  </div>

                  <div className="bg-rose-50 border border-rose-300 p-2.5 rounded-xl">
                    <div className="font-bold text-rose-900 flex items-center gap-1.5 mb-1">
                      <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
                      <span>تجنب هذا المفتاح (محظور بالمتصفح):</span>
                    </div>
                    <p className="text-rose-800 leading-relaxed">
                      لا تنسخ مفتاح <strong>service_role secret</strong> (يحمل وسم <span className="bg-rose-200 text-rose-950 font-bold px-1 rounded">secret</span>). تمنع منصة Supabase تشغيله في المتصفحات لأمان قاعدة البيانات.
                    </p>
                  </div>
                </div>

                {/* حقل إدخال Anon Key */}
                <div className="space-y-2">
                  <label className="font-bold text-slate-900 block">
                    الصق مفتاح Supabase Anon Key (Public Key) هنا:
                  </label>
                  <div className="space-y-1.5">
                    <input
                      type="password"
                      value={anonKeyInput}
                      onChange={(e) => setAnonKeyInput(e.target.value)}
                      placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
                      dir="ltr"
                      className="w-full border border-slate-300 rounded-xl p-2.5 font-mono text-xs bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 text-slate-900"
                    />
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      يبدأ المفتاح العام عادة بـ <code className="font-mono bg-slate-100 px-1 py-0.5 rounded text-slate-800 font-bold">eyJhbGciOi...</code> ويتم تخزينه محلياً بأمان.
                    </p>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between pt-1 gap-2">
                    <button
                      onClick={handleSaveAndTestAnonKey}
                      disabled={isTestingKey}
                      className="flex items-center justify-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl transition-all shadow-xs disabled:opacity-50 cursor-pointer"
                    >
                      {isTestingKey ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle className="w-3.5 h-3.5" />}
                      <span>{isTestingKey ? 'جاري فحص الاتصال...' : 'حفظ واختبار الاتصال'}</span>
                    </button>

                    {testKeyResult && (
                      <div className={`p-2 rounded-xl text-xs font-bold flex items-start gap-1.5 ${
                        testKeyResult.ok 
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' 
                          : 'bg-rose-50 text-rose-800 border border-rose-200'
                      }`}>
                        {testKeyResult.ok ? (
                          <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        ) : (
                          <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                        )}
                        <span className="leading-relaxed">{testKeyResult.message}</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* كود إنشاء وتحديث هيكل جدول الفروع الرسمي SQL */}
                <div className="pt-3 border-t border-slate-200 space-y-3">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <label className="font-bold text-slate-900 text-xs block">
                      كود هيكل جدول الفروع الرسمي في Supabase SQL Editor:
                    </label>
                    <div className="flex items-center gap-2">
                      <a
                        href="https://supabase.com/dashboard/project/rpispqlijsfroruxidsd/sql/new"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1 text-[11px] font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 px-2.5 py-1 rounded-lg transition-colors"
                      >
                        <span>فتح SQL Editor</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                      <button
                        onClick={handleCopyMigrationScript}
                        className="flex items-center gap-1 text-[11px] font-bold text-white bg-slate-900 hover:bg-slate-800 px-3 py-1 rounded-lg transition-colors cursor-pointer shadow-xs"
                      >
                        {copiedMigrationSql ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedMigrationSql ? 'تم النسخ بنجاح!' : 'نسخ كود SQL الكامل'}</span>
                      </button>
                    </div>
                  </div>

                  <div className="bg-slate-900 text-slate-200 p-3 rounded-xl font-mono text-[10px] leading-relaxed overflow-x-auto max-h-36">
                    <pre>{`-- تفعيل الامتداد وإنشاء جدول branches الرسمي لفروع طاي جروب (75 فرعاً)
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE TABLE IF NOT EXISTS public.branches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(64) UNIQUE,
    name VARCHAR(256) NOT NULL,
    location TEXT,
    address TEXT DEFAULT '',
    governorate VARCHAR(64) DEFAULT 'القاهرة',
    district VARCHAR(128) DEFAULT '',
    status VARCHAR(32) DEFAULT 'active',
    manager_name VARCHAR(128),
    class_tier VARCHAR(32) DEFAULT 'Class A',
    phone VARCHAR(32),
    latitude DOUBLE PRECISION,
    longitude DOUBLE PRECISION
);`}</pre>
                  </div>
                </div>

                <div className="flex justify-between items-center pt-3 border-t border-slate-100 flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <button
                      onClick={handleSyncToCloud}
                      disabled={isSyncingToCloud}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-orange-600 hover:bg-orange-500 disabled:opacity-50 text-white font-bold rounded-lg transition-colors cursor-pointer text-xs"
                    >
                      <UploadCloud className="w-3.5 h-3.5" />
                      <span>مزامنة الـ {branches.length} فرعاً الآن</span>
                    </button>
                  </div>

                  <button
                    onClick={() => setShowSupabaseModal(false)}
                    className="px-4 py-1.5 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                  >
                    إغلاق
                  </button>
                </div>

              </div>
            </div>
          )}

          {/* نافذة تأكيد حذف الفرع (Delete Confirmation Modal) */}
          {confirmDeleteId && (
            <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
              <div className="bg-white rounded-2xl shadow-2xl border border-red-200 max-w-sm w-full p-5 text-xs text-center space-y-3">
                <div className="w-12 h-12 rounded-full bg-red-100 text-red-600 flex items-center justify-center mx-auto">
                  <Trash2 className="w-6 h-6" />
                </div>
                <h3 className="font-extrabold text-sm text-slate-900">تأكيد حذف الفرع</h3>
                <p className="text-slate-600">
                  هل أنت متأكد من حذف هذا الفرع من شبكة الفروع؟ سيتم إلغاء تسجيله من الدليل واستوديو المساحات.
                </p>
                <div className="flex items-center justify-center gap-2 pt-2">
                  <button
                    onClick={() => setConfirmDeleteId(null)}
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl transition-colors"
                  >
                    إلغاء التراجع
                  </button>
                  <button
                    onClick={() => {
                      const branch = branches.find(b => b.id === confirmDeleteId);
                      if (branch) {
                        handleDeleteBranch(branch.id, branch.name);
                      }
                    }}
                    className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl transition-colors shadow-xs"
                  >
                    نعم، حذف الفرع
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* شريط الإشعار العائم عند الحفظ أو الإضافة (Toast) */}
          {toastMessage && (
            <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-slate-950 text-white px-5 py-3 rounded-2xl shadow-2xl border border-orange-500/40 flex items-center gap-3 text-xs animate-bounce font-bold">
              <span className="w-6 h-6 rounded-full bg-emerald-500 text-slate-950 flex items-center justify-center shrink-0">
                <Check className="w-3.5 h-3.5 stroke-[3]" />
              </span>
              <span>{toastMessage}</span>
            </div>
          )}

        </>
      )}

    </div>
  );
};
