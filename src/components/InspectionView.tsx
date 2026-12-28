import React, { useState, useEffect, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { PhotoRenderer } from './PhotoRenderer';
import { todayInCairo } from '../lib/dateUtils';
import { isPendingMediaRef } from '../lib/offlineMediaQueue';
import { 
  ShieldCheck, 
  CheckCircle2, 
  AlertTriangle, 
  Camera, 
  Plus, 
  X, 
  FileText,
  Wrench,
  Scale,
  Pill,
  Edit3,
  Trash2,
  RotateCcw,
  Save,
  Check,
  Search,
  RefreshCw,
  BookOpen,
  Settings2,
  ClipboardCheck,
  Info
} from 'lucide-react';
import { 
  InspectionCategoryKey, 
  InspectionChecklistItem, 
  InspectionTemplateItem, 
  PharmacyInspection 
} from '../types';

export interface CategoryMeta {
  key: 'tools' | 'eda_regulations' | 'dispensing_instructions';
  title: string;
  shortTitle: string;
  subtitle: string;
  badgeBg: string;
  badgeText: string;
  borderAccent: string;
  headerBg: string;
  icon: React.FC<{ className?: string }>;
}

export const INSPECTION_CATEGORIES: CategoryMeta[] = [
  {
    key: 'tools',
    title: 'الأدوات والتجهيزات الصيدلية',
    shortTitle: 'الأدوات والتجهيزات',
    subtitle: 'ثلاجات حفظ الأدوية، التيرمومترات الرقمية، الميزان الحساس، طفايات الحريق، والتهوية',
    badgeBg: 'bg-sky-50 border-sky-200',
    badgeText: 'text-sky-800',
    borderAccent: 'border-r-4 border-r-sky-600',
    headerBg: 'bg-sky-950 text-white',
    icon: Wrench
  },
  {
    key: 'eda_regulations',
    title: 'اشتراطات هيئة الدواء المصرية',
    shortTitle: 'اشتراطات هيئة الدواء',
    subtitle: 'التراخيص الرسمية، تواجد المدير الصيدلي، فصل منتهي الصلاحية، الفواتير الضريبية، والنظافة',
    badgeBg: 'bg-teal-50 border-teal-200',
    badgeText: 'text-teal-800',
    borderAccent: 'border-r-4 border-r-teal-600',
    headerBg: 'bg-teal-950 text-white',
    icon: Scale
  },
  {
    key: 'dispensing_instructions',
    title: 'تعليمات وضوابط صرف بعض الأدوية',
    shortTitle: 'تعليمات صرف الأدوية',
    subtitle: 'ضوابط صرف أدوية الجدول والمؤثرات، المضادات الحيوية، الحقن، التداخلات الدوائية، ومنشورات السحب',
    badgeBg: 'bg-amber-50 border-amber-200',
    badgeText: 'text-amber-900',
    borderAccent: 'border-r-4 border-r-amber-600',
    headerBg: 'bg-amber-950 text-white',
    icon: Pill
  }
];

export const normalizeCategoryKey = (
  cat: InspectionCategoryKey
): 'tools' | 'eda_regulations' | 'dispensing_instructions' => {
  if (cat === 'tools' || cat === 'cold_chain') return 'tools';
  if (cat === 'dispensing_instructions' || cat === 'narcotics_register') return 'dispensing_instructions';
  return 'eda_regulations';
};

export const getCategoryMeta = (cat: InspectionCategoryKey): CategoryMeta => {
  const normalized = normalizeCategoryKey(cat);
  return INSPECTION_CATEGORIES.find(c => c.key === normalized) || INSPECTION_CATEGORIES[1];
};

export const InspectionView: React.FC = () => {
  const { 
    inspections: rawInspections, 
    inspectionTemplates,
    branches, 
    currentUser,
    addInspection, 
    updateInspection,
    deleteInspection,
    addInspectionTemplateItem,
    updateInspectionTemplateItem,
    deleteInspectionTemplateItem,
    resetInspectionTemplatesToDefault,
    selectedBranchId,
    uploadPhoto,
    slicePagination,
    loadMoreSlice
  } = useApp();

  const isBranchUser = currentUser?.role === 'branch_user';
  const canManageInspections = Boolean(
    (currentUser?.permissions.canManageInspections || currentUser?.role === 'system_admin') && !isBranchUser
  );
  // يحق لحساب الفرع إجراء وعمل التفتيش الصيدلي الخاص بفرعه عبر نظام المهام المسجل للفرع
  const canPerformInspection = Boolean(canManageInspections || isBranchUser);

  const inspectableBranches = useMemo(() => {
    if (isBranchUser && currentUser?.branchId) {
      return branches.filter(b => b.id === currentUser.branchId);
    }
    return branches;
  }, [branches, isBranchUser, currentUser]);

  // تقييد سجلات وقرارات التفتيش الصيدلي لحساب الفرع فقط
  const inspections = useMemo(() => {
    if (isBranchUser && currentUser?.branchId) {
      return rawInspections.filter(i => i.branchId === currentUser.branchId);
    }
    return rawInspections;
  }, [rawInspections, isBranchUser, currentUser]);

  const [activeTab, setActiveTab] = useState<'records' | 'manage_items' | 'new_audit'>('records');
  const [selectedInspection, setSelectedInspection] = useState<PharmacyInspection | null>(null);
  const [editingInspectionId, setEditingInspectionId] = useState<string | null>(null);
  const [uploadingItemId, setUploadingItemId] = useState<string | null>(null);

  // فلتر الأقسام داخل شاشة إدارة البنود أو شاشة التفتيش
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<'all' | 'tools' | 'eda_regulations' | 'dispensing_instructions'>('all');
  const [templateSearchQuery, setTemplateSearchQuery] = useState<string>('');

  // حالة إضافة بند جديد في دليل البنود المعيارية
  const [newTemplateCategory, setNewTemplateCategory] = useState<'tools' | 'eda_regulations' | 'dispensing_instructions'>('tools');
  const [newTemplateDesc, setNewTemplateDesc] = useState<string>('');
  const [newTemplateGuidance, setNewTemplateGuidance] = useState<string>('');
  const [newTemplateReference, setNewTemplateReference] = useState<string>('');
  const [newTemplateMandatory, setNewTemplateMandatory] = useState<boolean>(true);
  const [showAddTemplateForm, setShowAddTemplateForm] = useState<boolean>(false);

  // حالة تعديل بند معياري قائم
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null);
  const [editTemplateData, setEditTemplateData] = useState<{
    category: 'tools' | 'eda_regulations' | 'dispensing_instructions';
    itemDescription: string;
    guidanceNotes: string;
    referenceStandard: string;
    isMandatory: boolean;
  }>({
    category: 'tools',
    itemDescription: '',
    guidanceNotes: '',
    referenceStandard: '',
    isMandatory: true
  });

  // تأكيد استعادة الافتراضي بدون window.confirm
  const [confirmResetTemplates, setConfirmResetTemplates] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(prev => (prev === msg ? null : prev));
    }, 3500);
  };

  // حقول إجراء تفتيش جديد أو تعديل تفتيش قائم
  const [auditBranchId, setAuditBranchId] = useState<string>(selectedBranchId || branches[0]?.id || '');
  const [auditorName, setAuditorName] = useState<string>(currentUser?.name || '');
  const [inspectionType, setInspectionType] = useState<PharmacyInspection['inspectionType']>('دوري شهري');
  const [summaryNotes, setSummaryNotes] = useState<string>('');

  // حالة إضافة بند سريع داخل استمارة التفتيش الجارية
  const [showInlineAddModal, setShowInlineAddModal] = useState<boolean>(false);
  const [inlineItemCategory, setInlineItemCategory] = useState<'tools' | 'eda_regulations' | 'dispensing_instructions'>('tools');
  const [inlineItemDesc, setInlineItemDesc] = useState<string>('');
  const [inlineItemGuidance, setInlineItemGuidance] = useState<string>('');
  const [inlineItemReference, setInlineItemReference] = useState<string>('');
  const [inlineItemMandatory, setInlineItemMandatory] = useState<boolean>(true);
  const [saveInlineToMasterTemplate, setSaveInlineToMasterTemplate] = useState<boolean>(true);

  // حالة تعديل نص بند داخل استمارة التفتيش الجارية
  const [editingAuditItemId, setEditingAuditItemId] = useState<string | null>(null);
  const [editingAuditItemDraft, setEditingAuditItemDraft] = useState<{
    category: 'tools' | 'eda_regulations' | 'dispensing_instructions';
    itemDescription: string;
    guidanceNotes: string;
    referenceStandard: string;
    isMandatory: boolean;
  }>({
    category: 'tools',
    itemDescription: '',
    guidanceNotes: '',
    referenceStandard: '',
    isMandatory: true
  });

  useEffect(() => {
    if (branches.length > 0 && !branches.some(b => b.id === auditBranchId)) {
      setAuditBranchId(branches[0].id);
    }
  }, [branches, auditBranchId]);

  const buildChecklistFromTemplates = (templates: InspectionTemplateItem[]): InspectionChecklistItem[] => {
    return templates.map((tmpl, index) => {
      const catMeta = getCategoryMeta(tmpl.category);
      return {
        id: `audit-item-${Date.now()}-${index}`,
        category: catMeta.key,
        categoryTitle: catMeta.title,
        itemDescription: tmpl.itemDescription,
        isCompliant: true,
        isMandatory: tmpl.isMandatory,
        guidanceNotes: tmpl.guidanceNotes,
        referenceStandard: tmpl.referenceStandard,
        notes: ''
      };
    });
  };

  // قائمة بنود التدقيق الحالية للتفتيش الجاري
  const [auditItems, setAuditItems] = useState<InspectionChecklistItem[]>(() => 
    buildChecklistFromTemplates(inspectionTemplates)
  );

  // بدء تفتيش جديد من القوالب المحدثة (قائمة المهام المسجلة للفرع)
  const startNewAuditVisit = () => {
    setEditingInspectionId(null);
    setAuditBranchId(
      (isBranchUser && currentUser?.branchId)
        ? currentUser.branchId
        : (selectedBranchId || branches[0]?.id || '')
    );
    setAuditorName(
      isBranchUser && currentUser?.name
        ? `${currentUser.name} (${currentUser.branchName || currentUser.branchCode || 'حساب الفرع'})`
        : (currentUser?.name || '')
    );
    setInspectionType('دوري شهري');
    setSummaryNotes('');
    setAuditItems(buildChecklistFromTemplates(inspectionTemplates));
    setSelectedCategoryFilter('all');
    setActiveTab('new_audit');
  };

  // الفتح التلقائي لقائمة مهام التفتيش الصيدلي المسجلة للفرع عند الضغط على الزر من صفحة الفرع
  useEffect(() => {
    try {
      const requestedBranchTask = sessionStorage.getItem('tay_start_branch_inspection_task');
      if (requestedBranchTask) {
        sessionStorage.removeItem('tay_start_branch_inspection_task');
        setEditingInspectionId(null);
        setAuditBranchId(
          isBranchUser && currentUser?.branchId ? currentUser.branchId : requestedBranchTask
        );
        setAuditorName(
          isBranchUser && currentUser?.name
            ? `${currentUser.name} (${currentUser.branchName || currentUser.branchCode || 'حساب الفرع'})`
            : (currentUser?.name || '')
        );
        setInspectionType('دوري شهري');
        setSummaryNotes('');
        setAuditItems(buildChecklistFromTemplates(inspectionTemplates));
        setSelectedCategoryFilter('all');
        setActiveTab('new_audit');
      }
    } catch {
      // ignore storage errors
    }
  }, [isBranchUser, currentUser, inspectionTemplates]);

  // فتح سجل تفتيش سابق للتعديل الكامل
  const startEditingExistingInspection = (insp: PharmacyInspection) => {
    setSelectedInspection(null);
    setEditingInspectionId(insp.id);
    setAuditBranchId(insp.branchId);
    setAuditorName(insp.auditorName);
    setInspectionType(insp.inspectionType);
    setSummaryNotes(insp.summaryNotes);
    setAuditItems(
      insp.items.map(item => {
        const meta = getCategoryMeta(item.category);
        return {
          ...item,
          category: meta.key,
          categoryTitle: meta.title
        };
      })
    );
    setSelectedCategoryFilter('all');
    setActiveTab('new_audit');
  };

  // حساب النسبة المئوية للمطابقة في الوقت الحقيقي
  const compliantCount = auditItems.filter(i => i.isCompliant).length;
  const currentScore = Math.round((compliantCount / (auditItems.length || 1)) * 100);

  // إحصائيات الأقسام الثلاثة في استمارة التفتيش الحالية
  const auditStatsByCategory = useMemo(() => {
    return INSPECTION_CATEGORIES.map(cat => {
      const catItems = auditItems.filter(i => normalizeCategoryKey(i.category) === cat.key);
      const catCompliant = catItems.filter(i => i.isCompliant).length;
      const pct = catItems.length > 0 ? Math.round((catCompliant / catItems.length) * 100) : 100;
      return {
        ...cat,
        total: catItems.length,
        compliant: catCompliant,
        percentage: pct
      };
    });
  }, [auditItems]);

  const filteredAuditItems = useMemo(() => {
    if (selectedCategoryFilter === 'all') return auditItems;
    return auditItems.filter(i => normalizeCategoryKey(i.category) === selectedCategoryFilter);
  }, [auditItems, selectedCategoryFilter]);

  const filteredTemplates = useMemo(() => {
    return inspectionTemplates.filter(item => {
      const catKey = normalizeCategoryKey(item.category);
      const matchesCat = selectedCategoryFilter === 'all' || catKey === selectedCategoryFilter;
      const q = templateSearchQuery.trim().toLowerCase();
      const matchesQuery =
        !q ||
        item.itemDescription.toLowerCase().includes(q) ||
        (item.guidanceNotes && item.guidanceNotes.toLowerCase().includes(q)) ||
        (item.referenceStandard && item.referenceStandard.toLowerCase().includes(q));
      return matchesCat && matchesQuery;
    });
  }, [inspectionTemplates, selectedCategoryFilter, templateSearchQuery]);

  const toggleItemCompliance = (itemId: string) => {
    setAuditItems(prev => prev.map(item => {
      if (item.id !== itemId) return item;
      return {
        ...item,
        isCompliant: !item.isCompliant
      };
    }));
  };

  const setItemComplianceState = (itemId: string, isCompliant: boolean) => {
    setAuditItems(prev => prev.map(item => item.id === itemId ? { ...item, isCompliant } : item));
  };

  const updateItemNotes = (itemId: string, notes: string) => {
    setAuditItems(prev => prev.map(item => item.id === itemId ? { ...item, notes } : item));
  };

  const deleteItemFromAudit = (itemId: string) => {
    setAuditItems(prev => prev.filter(item => item.id !== itemId));
    showToast('تم حذف البند من استمارة التفتيش الحالية');
  };

  const openEditAuditItem = (item: InspectionChecklistItem) => {
    setEditingAuditItemId(item.id);
    setEditingAuditItemDraft({
      category: normalizeCategoryKey(item.category),
      itemDescription: item.itemDescription,
      guidanceNotes: item.guidanceNotes || '',
      referenceStandard: item.referenceStandard || '',
      isMandatory: item.isMandatory
    });
  };

  const saveEditAuditItem = (itemId: string) => {
    if (!editingAuditItemDraft.itemDescription.trim()) return;
    const catMeta = getCategoryMeta(editingAuditItemDraft.category);
    setAuditItems(prev => prev.map(item => {
      if (item.id !== itemId) return item;
      return {
        ...item,
        category: catMeta.key,
        categoryTitle: catMeta.title,
        itemDescription: editingAuditItemDraft.itemDescription.trim(),
        guidanceNotes: editingAuditItemDraft.guidanceNotes.trim() || undefined,
        referenceStandard: editingAuditItemDraft.referenceStandard.trim() || undefined,
        isMandatory: editingAuditItemDraft.isMandatory
      };
    }));
    setEditingAuditItemId(null);
    showToast('تم تحديث بيانات البند بنجاح');
  };

  const handleAddInlineItemToAudit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inlineItemDesc.trim()) return;

    const catMeta = getCategoryMeta(inlineItemCategory);
    const newAuditItem: InspectionChecklistItem = {
      id: `custom-audit-${Date.now()}`,
      category: catMeta.key,
      categoryTitle: catMeta.title,
      itemDescription: inlineItemDesc.trim(),
      guidanceNotes: inlineItemGuidance.trim() || undefined,
      referenceStandard: inlineItemReference.trim() || undefined,
      isMandatory: inlineItemMandatory,
      isCompliant: true,
      notes: ''
    };

    setAuditItems(prev => [...prev, newAuditItem]);

    if (saveInlineToMasterTemplate) {
      addInspectionTemplateItem({
        category: catMeta.key,
        categoryTitle: catMeta.title,
        itemDescription: inlineItemDesc.trim(),
        guidanceNotes: inlineItemGuidance.trim() || undefined,
        referenceStandard: inlineItemReference.trim() || undefined,
        isMandatory: inlineItemMandatory
      });
    }

    setInlineItemDesc('');
    setInlineItemGuidance('');
    setInlineItemReference('');
    setShowInlineAddModal(false);
    showToast(
      saveInlineToMasterTemplate
        ? `تمت إضافة البند في قسم "${catMeta.shortTitle}" وحفظه في الدليل الدائم`
        : `تمت إضافة البند إلى استمارة الزيارة الحالية`
    );
  };

  // دوال إدارة البنود المعيارية الدائمة
  const handleAddMasterTemplate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTemplateDesc.trim()) return;
    const catMeta = getCategoryMeta(newTemplateCategory);
    const created = addInspectionTemplateItem({
      category: catMeta.key,
      categoryTitle: catMeta.title,
      itemDescription: newTemplateDesc.trim(),
      guidanceNotes: newTemplateGuidance.trim() || undefined,
      referenceStandard: newTemplateReference.trim() || undefined,
      isMandatory: newTemplateMandatory
    });

    // إضافة البند تلقائياً لاستمارة التفتيش النشطة إذا لم نكن في وضع تعديل سجل قديم
    if (!editingInspectionId) {
      setAuditItems(prev => [
        ...prev,
        {
          id: `audit-item-${created.id}`,
          category: catMeta.key,
          categoryTitle: catMeta.title,
          itemDescription: created.itemDescription,
          guidanceNotes: created.guidanceNotes,
          referenceStandard: created.referenceStandard,
          isMandatory: created.isMandatory,
          isCompliant: true,
          notes: ''
        }
      ]);
    }

    setNewTemplateDesc('');
    setNewTemplateGuidance('');
    setNewTemplateReference('');
    setShowAddTemplateForm(false);
    showToast(`تمت إضافة بند جديد إلى قسم "${catMeta.title}" بنجاح`);
  };

  const startEditMasterTemplate = (tmpl: InspectionTemplateItem) => {
    setEditingTemplateId(tmpl.id);
    setEditTemplateData({
      category: normalizeCategoryKey(tmpl.category),
      itemDescription: tmpl.itemDescription,
      guidanceNotes: tmpl.guidanceNotes || '',
      referenceStandard: tmpl.referenceStandard || '',
      isMandatory: tmpl.isMandatory
    });
  };

  const saveEditMasterTemplate = (id: string) => {
    if (!editTemplateData.itemDescription.trim()) return;
    const catMeta = getCategoryMeta(editTemplateData.category);
    updateInspectionTemplateItem(id, {
      category: catMeta.key,
      categoryTitle: catMeta.title,
      itemDescription: editTemplateData.itemDescription.trim(),
      guidanceNotes: editTemplateData.guidanceNotes.trim() || undefined,
      referenceStandard: editTemplateData.referenceStandard.trim() || undefined,
      isMandatory: editTemplateData.isMandatory
    });
    setEditingTemplateId(null);
    showToast('تم حفظ التعديلات على البند المعياري بنجاح');
  };

  const handleDeleteMasterTemplate = (id: string) => {
    deleteInspectionTemplateItem(id);
    showToast('تم حذف البند من قائمة بنود التفتيش المعيارية');
  };

  const handlePhotoUpload = async (itemId: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setUploadingItemId(itemId);
    try {
      const res = await uploadPhoto(file, 'inspections');
      setAuditItems(prev => prev.map(item => 
        item.id === itemId ? { ...item, photoUrl: res.url } : item
      ));
      showToast(
        res.isCloudStorage
          ? 'تم رفع وإرفاق صورة التوثيق بالبند في سحابة Supabase بنجاح ✓'
          : 'تم إرفاق صورة التوثيق بالبند بنجاح'
      );
    } finally {
      setUploadingItemId(null);
    }
  };

  const handleSaveAudit = (e: React.FormEvent) => {
    e.preventDefault();
    const branch = branches.find(b => b.id === auditBranchId) || branches[0];
    if (!branch) return;

    const status: PharmacyInspection['status'] = 
      currentScore >= 90 ? 'compliant' : currentScore >= 70 ? 'minor_remarks' : 'critical_warning';

    if (editingInspectionId) {
      updateInspection(editingInspectionId, {
        branchId: branch.id,
        branchName: branch.name,
        branchCode: branch.code,
        auditorName,
        inspectionType,
        totalItems: auditItems.length,
        compliantItems: compliantCount,
        scorePercentage: currentScore,
        status,
        summaryNotes: summaryNotes || `تم تحديث تقرير زيارة التفتيش الصيدلي بنسبة مطابقة ${currentScore}%.`,
        items: auditItems
      });
      showToast('تم حفظ التعديلات على تقرير التفتيش الصيدلي بنجاح');
    } else {
      addInspection({
        branchId: branch.id,
        branchName: branch.name,
        branchCode: branch.code,
        auditorName,
        inspectionDate: todayInCairo(),
        inspectionType,
        totalItems: auditItems.length,
        compliantItems: compliantCount,
        scorePercentage: currentScore,
        status,
        summaryNotes: summaryNotes || `تم تنفيذ زيارة التفتيش الصيدلي بنسبة مطابقة ${currentScore}% عبر الأقسام الثلاثة.`,
        items: auditItems
      });
      showToast('تم اعتماد وحفظ تقرير التفتيش الصيدلي الجديد بنجاح');
    }

    setEditingInspectionId(null);
    setActiveTab('records');
    setSummaryNotes('');
    setAuditItems(buildChecklistFromTemplates(inspectionTemplates));
  };

  return (
    <div className="space-y-6">
      {/* إشعار عائم */}
      {toastMessage && (
        <div className="fixed bottom-5 left-5 z-50 bg-slate-900 text-white px-4 py-2.5 rounded-lg shadow-lg border border-teal-500/40 flex items-center gap-2 text-xs font-bold animate-in fade-in slide-in-from-bottom-2">
          <CheckCircle2 className="w-4 h-4 text-teal-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* رأس الصفحة وأزرار التبديل بين السجلات وإدارة البنود والتفتيش الجديد */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-3 border-b border-slate-200">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight flex flex-wrap items-center gap-2">
            <ShieldCheck className="w-6 h-6 text-teal-700" />
            <span>منظومة التفتيش الصيدلي وضبط الجودة والاشتراطات</span>
            <span className="text-xs bg-teal-50 text-teal-800 border border-teal-200 px-2.5 py-0.5 rounded font-mono font-bold">
              3 أقسام رقابية معتمدة
            </span>
          </h1>
          <p className="text-xs text-slate-600 mt-1">
            تنقسم بنود التفتيش إلى: (1) الأدوات والتجهيزات الصيدلية · (2) اشتراطات هيئة الدواء المصرية · (3) تعليمات وضوابط صرف بعض الأدوية — مع إمكانية الإضافة والتعديل الكامل
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setActiveTab('records')}
            className={`flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg transition-colors ${
              activeTab === 'records'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <ClipboardCheck className="w-3.5 h-3.5" />
            <span>سجلات الزيارات ({inspections.length})</span>
          </button>

          <button
            onClick={() => {
              setSelectedCategoryFilter('all');
              setActiveTab('manage_items');
            }}
            className={`flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg transition-colors ${
              activeTab === 'manage_items'
                ? 'bg-indigo-700 text-white shadow-xs'
                : 'bg-indigo-50 border border-indigo-200 text-indigo-900 hover:bg-indigo-100'
            }`}
          >
            <Settings2 className="w-3.5 h-3.5" />
            <span>
              {canManageInspections
                ? `إدارة وتعديل بنود التفتيش (${inspectionTemplates.length} بند)`
                : `مراجعة أدوات التفتيش الصيدلي (${inspectionTemplates.length} بند)`}
            </span>
          </button>

          {canPerformInspection && (
            <button
              onClick={startNewAuditVisit}
              className={`flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-lg transition-colors shadow-xs cursor-pointer ${
                activeTab === 'new_audit' && !editingInspectionId
                  ? 'bg-teal-800 text-white'
                  : 'bg-teal-600 hover:bg-teal-700 text-white'
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isBranchUser ? 'عمل التفتيش الصيدلي للفرع' : 'بدء زيارة تفتيش ميدانية جديدة'}</span>
            </button>
          )}
        </div>
      </div>

      {isBranchUser && (
        <div className="bg-teal-950 text-white rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 border border-teal-800 shadow-xs">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="bg-teal-500/20 text-teal-300 border border-teal-400/30 text-[11px] font-bold px-2.5 py-0.5 rounded-full">
                نظام مهام التفتيش الصيدلي المسجل للفرع ({currentUser?.branchCode})
              </span>
              <span className="font-mono text-xs text-teal-200">
                {inspectionTemplates.length} مهمة فحص إلزامية وتنظيمية مسجلة
              </span>
            </div>
            <h2 className="text-base font-extrabold text-white">
              مهام التفتيش الصيدلي ومراجعة القرارات الخاصة بـ {currentUser?.branchName}
            </h2>
            <p className="text-xs text-teal-100/85">
              قم بتنفيذ مهام الفحص المسجلة لفرعك وتحديد المطابقة وإرفاق صور التوثيق (دون تعديل أو حذف البنود المعيارية المعتمدة من الإدارة).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <span className="bg-white/10 border border-white/15 text-teal-100 px-3 py-1.5 rounded-xl font-mono text-xs font-bold">
              تقارير الفرع المنجزة: {inspections.length}
            </span>
            {activeTab !== 'new_audit' && (
              <button
                type="button"
                onClick={startNewAuditVisit}
                className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 shadow-xs cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>بدء تنفيذ مهام التفتيش الصيدلي للفرع الآن</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* بطاقات الأقسام الثلاثة المعتمدة للتفتيش الصيدلي */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {INSPECTION_CATEGORIES.map((cat) => {
          const IconComponent = cat.icon;
          const countInTemplates = inspectionTemplates.filter(
            t => normalizeCategoryKey(t.category) === cat.key
          ).length;
          const mandatoryCount = inspectionTemplates.filter(
            t => normalizeCategoryKey(t.category) === cat.key && t.isMandatory
          ).length;
          const isSelected = selectedCategoryFilter === cat.key;

          return (
            <div
              key={cat.key}
              onClick={() => {
                setSelectedCategoryFilter(prev => (prev === cat.key ? 'all' : cat.key));
              }}
              className={`bg-white rounded-lg border p-4 cursor-pointer transition-all ${cat.borderAccent} ${
                isSelected
                  ? 'border-slate-900 ring-2 ring-slate-900/10 shadow-sm'
                  : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className={`p-2 rounded-lg border ${cat.badgeBg} ${cat.badgeText}`}>
                    <IconComponent className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">{cat.title}</h3>
                    <span className="text-[11px] text-slate-500 font-mono">
                      إجمالي {countInTemplates} بنود ({mandatoryCount} إلزامي)
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedCategoryFilter(cat.key);
                    setNewTemplateCategory(cat.key);
                    setActiveTab('manage_items');
                  }}
                  className="text-[11px] font-bold text-indigo-700 hover:text-indigo-900 bg-indigo-50 hover:bg-indigo-100 px-2 py-1 rounded flex items-center gap-1 shrink-0"
                >
                  <Edit3 className="w-3 h-3" />
                  <span>{canManageInspections ? 'تعديل / إضافة' : 'استعراض الأدوات'}</span>
                </button>
              </div>
              <p className="text-xs text-slate-600 mt-2.5 leading-relaxed">
                {cat.subtitle}
              </p>
            </div>
          );
        })}
      </div>

      {/* ==================== التبويب الأول: سجلات الزيارات ==================== */}
      {activeTab === 'records' && (
        <div className="space-y-4">
          {inspections.length === 0 ? (
            <div className="bg-white border border-dashed border-teal-300 rounded-xl p-10 text-center">
              <ShieldCheck className="w-12 h-12 text-teal-600 mx-auto mb-3" />
              <h3 className="text-sm font-bold text-slate-800">لا توجد زيارات أو تقارير تفتيش مسجلة حالياً</h3>
              <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                تم مسح البيانات التجريبية بنجاح مع الاحتفاظ بكافة بنود واشتراطات هيئة الدواء والأدوات وتعليمات الصرف. يمكنك بدء أول زيارة تفتيش ميدانية الآن.
              </p>
              <button
                onClick={startNewAuditVisit}
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-teal-700 hover:bg-teal-800 rounded-lg shadow-xs"
              >
                <Plus className="w-4 h-4" />
                <span>بدء زيارة تفتيش صيدلي جديدة</span>
              </button>
            </div>
          ) : (
            <>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {inspections.map((insp) => {
              const toolsCount = insp.items.filter(i => normalizeCategoryKey(i.category) === 'tools').length;
              const edaCount = insp.items.filter(i => normalizeCategoryKey(i.category) === 'eda_regulations').length;
              const dispensingCount = insp.items.filter(i => normalizeCategoryKey(i.category) === 'dispensing_instructions').length;

              return (
                <div
                  key={insp.id}
                  onClick={() => setSelectedInspection(insp)}
                  className="bg-white border border-slate-200 hover:border-slate-300 rounded-lg p-4 cursor-pointer transition-all hover:shadow-xs flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="font-mono text-xs font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded">
                        {insp.branchCode}
                      </span>
                      <span className={`text-[11px] font-bold px-2 py-0.5 rounded font-mono ${
                        insp.scorePercentage >= 90
                          ? 'bg-emerald-100 text-emerald-800'
                          : insp.scorePercentage >= 75
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-red-100 text-red-800'
                      }`}>
                        مطابقة %{insp.scorePercentage}
                      </span>
                    </div>

                    <h3 className="text-sm font-bold text-slate-900 line-clamp-1">{insp.branchName}</h3>
                    <p className="text-xs text-slate-500 mt-1">
                      {insp.inspectionType} · {insp.inspectionDate}
                    </p>
                    <p className="text-xs text-slate-600 mt-2 line-clamp-2 bg-slate-50 p-2 rounded border border-slate-100">
                      {insp.summaryNotes}
                    </p>

                    {/* توزيع البنود على الأقسام الثلاثة */}
                    <div className="mt-3 grid grid-cols-3 gap-1.5 text-[10px]">
                      <div className="bg-sky-50 text-sky-900 border border-sky-200/70 rounded px-2 py-1 text-center font-semibold">
                        أدوات ({toolsCount})
                      </div>
                      <div className="bg-teal-50 text-teal-900 border border-teal-200/70 rounded px-2 py-1 text-center font-semibold">
                        هيئة الدواء ({edaCount})
                      </div>
                      <div className="bg-amber-50 text-amber-900 border border-amber-200/70 rounded px-2 py-1 text-center font-semibold">
                        تعليمات صرف ({dispensingCount})
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                    <span className="truncate max-w-[140px] text-[11px]">{insp.auditorName}</span>
                    <div className="flex items-center gap-2">
                      {canManageInspections && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            startEditingExistingInspection(insp);
                          }}
                          className="text-indigo-700 hover:text-indigo-900 font-bold text-[11px] bg-indigo-50 px-2 py-0.5 rounded flex items-center gap-1"
                        >
                          <Edit3 className="w-3 h-3" />
                          <span>تعديل</span>
                        </button>
                      )}
                      <span className="text-teal-700 font-bold text-[11px]">مراجعة القرار والتفاصيل ←</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          {slicePagination.inspections?.hasMore && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                disabled={slicePagination.inspections.loading}
                onClick={() => loadMoreSlice('inspections')}
                className="px-5 py-2 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-50 text-xs font-bold text-slate-700 shadow-2xs cursor-pointer"
              >
                {slicePagination.inspections.loading ? 'جاري التحميل...' : 'تحميل المزيد من تقارير التفتيش'}
              </button>
            </div>
          )}
            </>
          )}

          {/* نافذة تفاصيل سجل تفتيش سابق مقسمة حسب الأقسام الثلاثة */}
          {selectedInspection && (
            <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
              <div className="bg-white rounded-lg shadow-xl border border-slate-200 max-w-3xl w-full max-h-[88vh] overflow-y-auto p-5">
                <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span className="font-mono text-xs font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded">
                        {selectedInspection.branchCode}
                      </span>
                      <span className="text-xs font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded font-mono">
                        نسبة المطابقة %{selectedInspection.scorePercentage}
                      </span>
                      <span className="text-xs text-slate-500">
                        ({selectedInspection.compliantItems} من {selectedInspection.totalItems} بند مستوفى)
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-slate-900">{selectedInspection.branchName}</h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      المفتش: {selectedInspection.auditorName} · التاريخ: {selectedInspection.inspectionDate} · النوع: {selectedInspection.inspectionType}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {canManageInspections && (
                      <button
                        type="button"
                        onClick={() => startEditingExistingInspection(selectedInspection)}
                        className="px-3 py-1.5 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg flex items-center gap-1.5"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>تعديل البنود والتقرير</span>
                      </button>
                    )}
                    <button
                      onClick={() => setSelectedInspection(null)}
                      className="text-slate-400 hover:text-slate-700 p-1"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                </div>

                <div className="mt-4 space-y-4">
                  <p className="text-xs text-slate-700 bg-slate-50 p-3 rounded border border-slate-200">
                    <strong>ملخص وتوصيات المفتش: </strong> {selectedInspection.summaryNotes}
                  </p>

                  {/* عرض البنود مقسمة تحت الأقسام الثلاثة */}
                  {INSPECTION_CATEGORIES.map(cat => {
                    const CatIcon = cat.icon;
                    const sectionItems = selectedInspection.items.filter(
                      i => normalizeCategoryKey(i.category) === cat.key
                    );
                    if (sectionItems.length === 0) return null;
                    const compliantInSec = sectionItems.filter(i => i.isCompliant).length;

                    return (
                      <div key={cat.key} className="border border-slate-200 rounded-lg overflow-hidden">
                        <div className={`px-3.5 py-2 flex items-center justify-between text-xs font-bold ${cat.badgeBg} ${cat.badgeText} border-b border-slate-200`}>
                          <div className="flex items-center gap-2">
                            <CatIcon className="w-4 h-4" />
                            <span>{cat.title}</span>
                          </div>
                          <span className="font-mono text-[11px]">
                            مستوفى {compliantInSec} / {sectionItems.length}
                          </span>
                        </div>
                        <div className="divide-y divide-slate-100">
                          {sectionItems.map((item) => (
                            <div
                              key={item.id}
                              className={`p-3 text-xs flex items-start justify-between gap-3 ${
                                item.isCompliant ? 'bg-white' : 'bg-red-50/50'
                              }`}
                            >
                              <div className="space-y-1 flex-1">
                                <div className="flex items-center gap-2">
                                  <span className="font-bold text-slate-900">{item.itemDescription}</span>
                                  {item.isMandatory && (
                                    <span className="text-[10px] font-bold text-red-700 bg-red-50 border border-red-200 px-1.5 py-0.2 rounded">
                                      إلزامي
                                    </span>
                                  )}
                                </div>
                                {item.guidanceNotes && (
                                  <span className="text-[11px] text-slate-500 block">
                                    الضوابط: {item.guidanceNotes}
                                  </span>
                                )}
                                {item.notes && (
                                  <span className="text-[11px] font-semibold text-amber-900 bg-amber-50 px-2 py-1 rounded inline-block mt-1">
                                    ملاحظة المفتش: {item.notes}
                                  </span>
                                )}
                                {item.photoUrl && (item.photoUrl.startsWith('http') || isPendingMediaRef(item.photoUrl)) && (
                                  <div className="pt-1">
                                    <PhotoRenderer
                                      photoKey={item.photoUrl}
                                      title={item.itemDescription}
                                      uploadFolder="inspections"
                                      enableEditor={false}
                                      className="h-16 w-24 rounded border border-slate-300"
                                    />
                                  </div>
                                )}
                              </div>

                              <span className={`text-[11px] font-bold px-2.5 py-1 rounded shrink-0 ${
                                item.isCompliant ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'
                              }`}>
                                {item.isCompliant ? 'مطابق ✓' : 'غير مطابق ✗'}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="mt-4 pt-3 border-t border-slate-200 flex items-center justify-between">
                  {canManageInspections ? (
                    <button
                      type="button"
                      onClick={() => {
                        deleteInspection(selectedInspection.id);
                        setSelectedInspection(null);
                        showToast('تم حذف سجل التفتيش');
                      }}
                      className="px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-50 rounded flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>حذف السجل</span>
                    </button>
                  ) : (
                    <span className="text-[11px] font-semibold text-slate-500">
                      نسخة رسمية للاطلاع ومراجعة قرار التفتيش الصيدلي للفرع
                    </span>
                  )}
                  <button
                    onClick={() => setSelectedInspection(null)}
                    className="px-4 py-1.5 text-xs font-bold text-slate-700 bg-slate-100 rounded hover:bg-slate-200"
                  >
                    إغلاق
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================== التبويب الثاني: إدارة وتعديل بنود التفتيش الصيدلي ==================== */}
      {activeTab === 'manage_items' && (
        <div className="space-y-5">
          {/* شريط الأدوات والفلترة والإضافة */}
          <div className="bg-white p-4 rounded-lg border border-slate-200 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Settings2 className="w-5 h-5 text-indigo-600" />
                  <span>إدارة وتخصيص بنود التفتيش الصيدلي المعيارية</span>
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  يمكنك إضافة بنود جديدة أو تعديل نصوص وتصنيفات البنود الحالية في الأقسام الثلاثة (الأدوات، اشتراطات هيئة الدواء، تعليمات صرف الأدوية)
                </p>
              </div>

              {canManageInspections && (
                <div className="flex flex-wrap items-center gap-2">
                  {!confirmResetTemplates ? (
                    <button
                      type="button"
                      onClick={() => setConfirmResetTemplates(true)}
                      className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg flex items-center gap-1.5"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>استعادة البنود القياسية الافتراضية</span>
                    </button>
                  ) : (
                    <div className="flex items-center gap-1.5 bg-amber-50 border border-amber-300 px-2.5 py-1 rounded-lg">
                      <span className="text-[11px] font-bold text-amber-900">تأكيد استعادة الافتراضي؟</span>
                      <button
                        type="button"
                        onClick={() => {
                          resetInspectionTemplatesToDefault();
                          setConfirmResetTemplates(false);
                          showToast('تمت استعادة القائمة القياسية الافتراضية لبنود التفتيش (20 بند)');
                        }}
                        className="px-2 py-0.5 bg-amber-700 text-white text-[11px] font-bold rounded"
                      >
                        نعم
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmResetTemplates(false)}
                        className="px-2 py-0.5 bg-white text-slate-700 text-[11px] font-semibold rounded border border-slate-300"
                      >
                        إلغاء
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => setShowAddTemplateForm(prev => !prev)}
                    className="px-4 py-1.5 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg flex items-center gap-1.5 shadow-xs"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{showAddTemplateForm ? 'إغلاق نموذج الإضافة' : 'إضافة بند تفتيش جديد'}</span>
                  </button>
                </div>
              )}
            </div>

            {/* نموذج إضافة بند جديد */}
            {showAddTemplateForm && (
              <form
                onSubmit={handleAddMasterTemplate}
                className="bg-indigo-50/60 border border-indigo-200 rounded-lg p-4 space-y-3 text-xs"
              >
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-indigo-950 text-sm flex items-center gap-1.5">
                    <Plus className="w-4 h-4 text-indigo-700" />
                    <span>إضافة بند تفتيش صيدلي جديد</span>
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowAddTemplateForm(false)}
                    className="text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">القسم الرقابي للبند *</label>
                    <select
                      value={newTemplateCategory}
                      onChange={(e) => setNewTemplateCategory(e.target.value as any)}
                      className="w-full border border-slate-300 rounded-md p-2 bg-white font-semibold"
                    >
                      <option value="tools">1. الأدوات والتجهيزات الصيدلية</option>
                      <option value="eda_regulations">2. اشتراطات هيئة الدواء المصرية</option>
                      <option value="dispensing_instructions">3. تعليمات وضوابط صرف بعض الأدوية</option>
                    </select>
                  </div>

                  <div className="md:col-span-2">
                    <label className="font-bold text-slate-700 block mb-1">وصف ونص بند التفتيش *</label>
                    <input
                      type="text"
                      value={newTemplateDesc}
                      onChange={(e) => setNewTemplateDesc(e.target.value)}
                      placeholder="مثال: معايرة التيرمومتر الرقمي للثلاجة، أو عدم صرف أدوية الجدول إلا بروشتة معتمدة..."
                      className="w-full border border-slate-300 rounded-md p-2 bg-white"
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">إرشادات الفحص والضوابط (اختياري)</label>
                    <input
                      type="text"
                      value={newTemplateGuidance}
                      onChange={(e) => setNewTemplateGuidance(e.target.value)}
                      placeholder="طريقة التحقق الميداني أو الحدود المسموحة..."
                      className="w-full border border-slate-300 rounded-md p-2 bg-white"
                    />
                  </div>

                  <div>
                    <label className="font-bold text-slate-700 block mb-1">المرجع القانوني / المعيار (اختياري)</label>
                    <input
                      type="text"
                      value={newTemplateReference}
                      onChange={(e) => setNewTemplateReference(e.target.value)}
                      placeholder="مثال: لائحة هيئة الدواء المصرية / قانون مزاولة المهنة"
                      className="w-full border border-slate-300 rounded-md p-2 bg-white"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2">
                    <label className="flex items-center gap-2 cursor-pointer select-none font-bold text-slate-800 bg-white px-3 py-2 rounded-md border border-slate-300">
                      <input
                        type="checkbox"
                        checked={newTemplateMandatory}
                        onChange={(e) => setNewTemplateMandatory(e.target.checked)}
                        className="rounded text-indigo-600"
                      />
                      <span>بند إلزامي قانوناً</span>
                    </label>

                    <button
                      type="submit"
                      className="px-4 py-2 bg-indigo-700 hover:bg-indigo-800 text-white font-bold rounded-md flex items-center gap-1.5 shadow-xs"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>حفظ وإضافة البند</span>
                    </button>
                  </div>
                </div>
              </form>
            )}

            {/* أزرار تصفية الأقسام الثلاثة وشريط البحث */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedCategoryFilter('all')}
                  className={`px-3 py-1.5 rounded-md text-xs font-bold transition-colors ${
                    selectedCategoryFilter === 'all'
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  جميع الأقسام ({inspectionTemplates.length})
                </button>
                {INSPECTION_CATEGORIES.map(cat => {
                  const count = inspectionTemplates.filter(t => normalizeCategoryKey(t.category) === cat.key).length;
                  return (
                    <button
                      key={cat.key}
                      type="button"
                      onClick={() => setSelectedCategoryFilter(cat.key)}
                      className={`px-3 py-1.5 rounded-md text-xs font-bold transition-colors ${
                        selectedCategoryFilter === cat.key
                          ? 'bg-indigo-700 text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {cat.shortTitle} ({count})
                    </button>
                  );
                })}
              </div>

              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={templateSearchQuery}
                  onChange={(e) => setTemplateSearchQuery(e.target.value)}
                  placeholder="بحث في بنود التفتيش..."
                  className="w-full border border-slate-300 rounded-md pr-8 pl-3 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-indigo-600"
                />
              </div>
            </div>
          </div>

          {/* عرض قوائم البنود مقسمة حسب الأقسام الثلاثة مع التعديل المباشر */}
          <div className="space-y-6">
            {INSPECTION_CATEGORIES.filter(
              cat => selectedCategoryFilter === 'all' || cat.key === selectedCategoryFilter
            ).map(cat => {
              const CatIcon = cat.icon;
              const catItems = filteredTemplates.filter(t => normalizeCategoryKey(t.category) === cat.key);

              return (
                <div key={cat.key} className="bg-white rounded-lg border border-slate-200 overflow-hidden shadow-2xs">
                  <div className={`px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${cat.headerBg}`}>
                    <div className="flex items-center gap-2.5">
                      <CatIcon className="w-5 h-5 text-white/90" />
                      <div>
                        <h3 className="text-sm font-bold text-white">{cat.title}</h3>
                        <p className="text-[11px] text-white/75">{cat.subtitle}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 self-end sm:self-auto">
                      <span className="text-xs font-mono bg-white/15 px-2.5 py-1 rounded text-white font-semibold">
                        {catItems.length} بنود
                      </span>
                      {canManageInspections && (
                        <button
                          type="button"
                          onClick={() => {
                            setNewTemplateCategory(cat.key);
                            setShowAddTemplateForm(true);
                          }}
                          className="px-2.5 py-1 bg-white text-slate-900 hover:bg-slate-100 rounded text-xs font-bold flex items-center gap-1"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>إضافة بند لهذا القسم</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {catItems.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-500">
                      لا توجد بنود مطابقة في هذا القسم حالياً. يمكنك إضافة بند جديد من الزر أعلاه.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-200">
                      {catItems.map((tmpl, idx) => {
                        const isEditing = editingTemplateId === tmpl.id;

                        return (
                          <div key={tmpl.id} className="p-4 hover:bg-slate-50/70 transition-colors text-xs">
                            {isEditing ? (
                              <div className="bg-indigo-50/70 border border-indigo-200 rounded-lg p-3.5 space-y-3">
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                                  <div>
                                    <label className="font-bold text-slate-700 block mb-1">القسم:</label>
                                    <select
                                      value={editTemplateData.category}
                                      onChange={(e) =>
                                        setEditTemplateData(prev => ({
                                          ...prev,
                                          category: e.target.value as any
                                        }))
                                      }
                                      className="w-full border border-slate-300 rounded p-1.5 bg-white font-semibold"
                                    >
                                      <option value="tools">الأدوات والتجهيزات الصيدلية</option>
                                      <option value="eda_regulations">اشتراطات هيئة الدواء المصرية</option>
                                      <option value="dispensing_instructions">تعليمات وضوابط صرف بعض الأدوية</option>
                                    </select>
                                  </div>
                                  <div className="md:col-span-2">
                                    <label className="font-bold text-slate-700 block mb-1">وصف البند:</label>
                                    <input
                                      type="text"
                                      value={editTemplateData.itemDescription}
                                      onChange={(e) =>
                                        setEditTemplateData(prev => ({
                                          ...prev,
                                          itemDescription: e.target.value
                                        }))
                                      }
                                      className="w-full border border-slate-300 rounded p-1.5 bg-white font-bold"
                                    />
                                  </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
                                  <div>
                                    <label className="font-bold text-slate-700 block mb-1">إرشادات الفحص والضوابط:</label>
                                    <input
                                      type="text"
                                      value={editTemplateData.guidanceNotes}
                                      onChange={(e) =>
                                        setEditTemplateData(prev => ({
                                          ...prev,
                                          guidanceNotes: e.target.value
                                        }))
                                      }
                                      className="w-full border border-slate-300 rounded p-1.5 bg-white"
                                    />
                                  </div>
                                  <div>
                                    <label className="font-bold text-slate-700 block mb-1">المرجع القانوني / المعيار:</label>
                                    <input
                                      type="text"
                                      value={editTemplateData.referenceStandard}
                                      onChange={(e) =>
                                        setEditTemplateData(prev => ({
                                          ...prev,
                                          referenceStandard: e.target.value
                                        }))
                                      }
                                      className="w-full border border-slate-300 rounded p-1.5 bg-white"
                                    />
                                  </div>
                                  <div className="flex items-center justify-between gap-2">
                                    <label className="flex items-center gap-1.5 cursor-pointer font-bold text-slate-800">
                                      <input
                                        type="checkbox"
                                        checked={editTemplateData.isMandatory}
                                        onChange={(e) =>
                                          setEditTemplateData(prev => ({
                                            ...prev,
                                            isMandatory: e.target.checked
                                          }))
                                        }
                                      />
                                      <span>إلزامي قانوناً</span>
                                    </label>
                                    <div className="flex items-center gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() => setEditingTemplateId(null)}
                                        className="px-2.5 py-1 bg-white border border-slate-300 rounded text-slate-700 font-semibold"
                                      >
                                        إلغاء
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => saveEditMasterTemplate(tmpl.id)}
                                        className="px-3 py-1 bg-indigo-700 text-white rounded font-bold flex items-center gap-1"
                                      >
                                        <Check className="w-3.5 h-3.5" />
                                        <span>حفظ التعديل</span>
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            ) : (
                              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                                <div className="flex items-start gap-3">
                                  <span className="w-6 h-6 rounded-full bg-slate-100 text-slate-700 font-mono text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                                    {idx + 1}
                                  </span>
                                  <div className="space-y-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <p className="font-bold text-slate-900 text-sm">{tmpl.itemDescription}</p>
                                      {tmpl.isMandatory ? (
                                        <span className="text-[10px] font-bold text-red-700 bg-red-50 border border-red-200 px-2 py-0.5 rounded">
                                          إلزامي قانوناً
                                        </span>
                                      ) : (
                                        <span className="text-[10px] font-semibold text-slate-600 bg-slate-100 px-2 py-0.5 rounded">
                                          تنظيمي / تكميلي
                                        </span>
                                      )}
                                      {tmpl.referenceStandard && (
                                        <span className="text-[10px] font-semibold text-teal-800 bg-teal-50 border border-teal-200 px-2 py-0.5 rounded">
                                          {tmpl.referenceStandard}
                                        </span>
                                      )}
                                    </div>
                                    {tmpl.guidanceNotes && (
                                      <p className="text-xs text-slate-600 flex items-center gap-1.5">
                                        <Info className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                        <span>{tmpl.guidanceNotes}</span>
                                      </p>
                                    )}
                                  </div>
                                </div>

                                {canManageInspections && (
                                  <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                                    <button
                                      type="button"
                                      onClick={() => startEditMasterTemplate(tmpl)}
                                      className="px-2.5 py-1 text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded font-bold flex items-center gap-1 transition-colors"
                                    >
                                      <Edit3 className="w-3.5 h-3.5" />
                                      <span>تعديل</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteMasterTemplate(tmpl.id)}
                                      className="px-2.5 py-1 text-red-700 bg-red-50 hover:bg-red-100 rounded font-bold flex items-center gap-1 transition-colors"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                      <span>حذف</span>
                                    </button>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ==================== التبويب الثالث: إجراء تفتيش جديد أو تعديل تفتيش قائم ==================== */}
      {activeTab === 'new_audit' && (
        <form onSubmit={handleSaveAudit} className="space-y-6">
          {editingInspectionId && (
            <div className="bg-indigo-950 text-white px-4 py-3 rounded-lg flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <Edit3 className="w-4 h-4 text-indigo-300" />
                <span className="font-bold">وضع تعديل تقرير تفتيش محفوظ:</span>
                <span>يمكنك تعديل حالات المطابقة، أو تعديل نصوص البنود، أو إضافة وحذف بنود ثم حفظ التحديثات.</span>
              </div>
              <button
                type="button"
                onClick={startNewAuditVisit}
                className="px-2.5 py-1 bg-white/10 hover:bg-white/20 rounded text-white font-semibold"
              >
                التبديل لإنشاء زيارة جديدة
              </button>
            </div>
          )}

          {/* بيانات الزيارة والمؤشر الحي للنسبة */}
          <div className="bg-white p-4 rounded-lg border border-slate-200 grid grid-cols-1 md:grid-cols-4 gap-4 text-xs items-center">
            <div>
              <label className="font-semibold text-slate-700 block mb-1">الفرع محل التفتيش:</label>
              <select
                value={isBranchUser && currentUser?.branchId ? currentUser.branchId : auditBranchId}
                onChange={(e) => setAuditBranchId(e.target.value)}
                disabled={isBranchUser}
                className="w-full border border-slate-300 rounded p-2 bg-white focus:outline-none focus:ring-1 focus:ring-teal-600 font-semibold disabled:bg-slate-100"
              >
                {inspectableBranches.map((b) => (
                  <option key={b.id} value={b.id}>{b.code} - {b.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="font-semibold text-slate-700 block mb-1">المفتش الصيدلي المسؤول:</label>
              <input
                type="text"
                value={auditorName}
                onChange={(e) => setAuditorName(e.target.value)}
                className="w-full border border-slate-300 rounded p-2 focus:outline-none focus:ring-1 focus:ring-teal-600"
                required
              />
            </div>

            <div>
              <label className="font-semibold text-slate-700 block mb-1">نوع التفتيش:</label>
              <select
                value={inspectionType}
                onChange={(e) => setInspectionType(e.target.value as any)}
                className="w-full border border-slate-300 rounded p-2 bg-white"
              >
                <option value="دوري شهري">دوري شهري شامل</option>
                <option value="تفتيش مفاجئ">تفتيش مفاجئ ميداني</option>
                <option value="جاهزية التفتيش الصيدلي">جاهزية التفتيش الصيدلي الحكومي</option>
                <option value="متابعة ملاحظات">متابعة ملاحظات سابقة</option>
              </select>
            </div>

            {/* العداد الذكي للنسبة المئوية الحية للمطابقة */}
            <div className="bg-slate-900 text-white p-3 rounded-lg text-center flex flex-col justify-center">
              <span className="text-[11px] text-teal-300 block">نسبة المطابقة اللحظية</span>
              <div className="text-2xl font-extrabold font-mono text-white tabular-nums">
                %{currentScore}
              </div>
              <span className="text-[10px] text-slate-400 mt-0.5">
                ({compliantCount} من {auditItems.length} بنود مستوفاة)
              </span>
            </div>
          </div>

          {/* شريط الأقسام الثلاثة داخل استمارة التفتيش + زر إضافة بند سريع */}
          <div className="bg-white p-3.5 rounded-lg border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedCategoryFilter('all')}
                className={`px-3 py-1.5 rounded-md text-xs font-bold transition-colors ${
                  selectedCategoryFilter === 'all'
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                كافة الأقسام ({compliantCount}/{auditItems.length})
              </button>
              {auditStatsByCategory.map(stat => (
                <button
                  key={stat.key}
                  type="button"
                  onClick={() => setSelectedCategoryFilter(stat.key)}
                  className={`px-3 py-1.5 rounded-md text-xs font-bold transition-colors flex items-center gap-1.5 ${
                    selectedCategoryFilter === stat.key
                      ? 'bg-teal-700 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  <span>{stat.shortTitle}</span>
                  <span className="font-mono text-[11px] opacity-85">
                    ({stat.compliant}/{stat.total})
                  </span>
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 self-end sm:self-auto">
              {canManageInspections ? (
                <button
                  type="button"
                  onClick={() => setShowInlineAddModal(true)}
                  className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-md text-xs font-bold flex items-center gap-1.5 shadow-2xs"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>إضافة بند جديد للتفتيش</span>
                </button>
              ) : (
                <span className="text-[11px] font-bold text-teal-800 bg-teal-50 border border-teal-200 px-3 py-1.5 rounded-lg">
                  قائمة مهام الفحص المعتمدة للفرع (للتنفيذ والتوثيق فقط)
                </span>
              )}
            </div>
          </div>

          {/* نافذة / نموذج إضافة بند سريع أثناء الزيارة */}
          {showInlineAddModal && (
            <div className="bg-indigo-50/70 border border-indigo-200 rounded-lg p-4 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <h4 className="font-bold text-indigo-950 text-sm flex items-center gap-1.5">
                  <Plus className="w-4 h-4 text-indigo-700" />
                  <span>إضافة بند فحص جديد للاستمارة</span>
                </h4>
                <button
                  type="button"
                  onClick={() => setShowInlineAddModal(false)}
                  className="text-slate-400 hover:text-slate-600"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">القسم:</label>
                  <select
                    value={inlineItemCategory}
                    onChange={(e) => setInlineItemCategory(e.target.value as any)}
                    className="w-full border border-slate-300 rounded p-2 bg-white font-semibold"
                  >
                    <option value="tools">1. الأدوات والتجهيزات الصيدلية</option>
                    <option value="eda_regulations">2. اشتراطات هيئة الدواء المصرية</option>
                    <option value="dispensing_instructions">3. تعليمات وضوابط صرف بعض الأدوية</option>
                  </select>
                </div>
                <div className="md:col-span-2">
                  <label className="font-bold text-slate-700 block mb-1">وصف البند:</label>
                  <input
                    type="text"
                    value={inlineItemDesc}
                    onChange={(e) => setInlineItemDesc(e.target.value)}
                    placeholder="اكتب نص بند التفتيش أو الاشتراط..."
                    className="w-full border border-slate-300 rounded p-2 bg-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">إرشادات الفحص والضوابط (اختياري):</label>
                  <input
                    type="text"
                    value={inlineItemGuidance}
                    onChange={(e) => setInlineItemGuidance(e.target.value)}
                    placeholder="ضوابط التحقق من البند..."
                    className="w-full border border-slate-300 rounded p-2 bg-white"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">المرجع الرقابي (اختياري):</label>
                  <input
                    type="text"
                    value={inlineItemReference}
                    onChange={(e) => setInlineItemReference(e.target.value)}
                    placeholder="مثال: تعليمات هيئة الدواء المصرية"
                    className="w-full border border-slate-300 rounded p-2 bg-white"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap items-center gap-4">
                  <label className="flex items-center gap-1.5 cursor-pointer font-bold text-slate-800">
                    <input
                      type="checkbox"
                      checked={inlineItemMandatory}
                      onChange={(e) => setInlineItemMandatory(e.target.checked)}
                    />
                    <span>بند إلزامي قانوناً</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer font-semibold text-indigo-900">
                    <input
                      type="checkbox"
                      checked={saveInlineToMasterTemplate}
                      onChange={(e) => setSaveInlineToMasterTemplate(e.target.checked)}
                    />
                    <span>حفظ هذا البند أيضاً في القالب الدائم للزيارات القادمة</span>
                  </label>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowInlineAddModal(false)}
                    className="px-3 py-1.5 bg-white border border-slate-300 rounded text-slate-700 font-semibold"
                  >
                    إلغاء
                  </button>
                  <button
                    type="button"
                    onClick={handleAddInlineItemToAudit}
                    className="px-4 py-1.5 bg-indigo-700 hover:bg-indigo-800 text-white rounded font-bold flex items-center gap-1"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>إضافة للاستمارة</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* قائمة بنود التدقيق التفاعلية مقسمة حسب الأقسام الثلاثة */}
          <div className="space-y-6">
            {INSPECTION_CATEGORIES.filter(
              cat => selectedCategoryFilter === 'all' || cat.key === selectedCategoryFilter
            ).map(cat => {
              const CatIcon = cat.icon;
              const sectionItems = filteredAuditItems.filter(
                i => normalizeCategoryKey(i.category) === cat.key
              );
              const compliantInSec = sectionItems.filter(i => i.isCompliant).length;

              return (
                <div key={cat.key} className="space-y-3">
                  <div className={`px-4 py-2.5 rounded-lg flex items-center justify-between ${cat.headerBg}`}>
                    <div className="flex items-center gap-2">
                      <CatIcon className="w-4 h-4 text-white" />
                      <h3 className="text-sm font-bold">{cat.title}</h3>
                    </div>
                    <span className="text-xs font-mono bg-white/15 px-2.5 py-0.5 rounded font-semibold">
                      مستوفى {compliantInSec} من {sectionItems.length}
                    </span>
                  </div>

                  {sectionItems.length === 0 ? (
                    <div className="bg-white border border-slate-200 rounded-lg p-4 text-center text-xs text-slate-500">
                      لا توجد بنود في هذا القسم. اضغط على "إضافة بند جديد للتفتيش" لإضافة بند.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {sectionItems.map((item, index) => {
                        const isEditingThisAuditItem = editingAuditItemId === item.id;

                        return (
                          <div
                            key={item.id}
                            className={`p-3.5 rounded-lg border text-xs transition-all bg-white ${
                              item.isCompliant ? 'border-slate-200' : 'border-red-300 bg-red-50/20'
                            }`}
                          >
                            {isEditingThisAuditItem ? (
                              <div className="bg-slate-50 p-3 rounded border border-slate-300 space-y-2.5 mb-2">
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                                  <div>
                                    <label className="font-bold text-slate-700 block mb-1">القسم:</label>
                                    <select
                                      value={editingAuditItemDraft.category}
                                      onChange={(e) =>
                                        setEditingAuditItemDraft(prev => ({
                                          ...prev,
                                          category: e.target.value as any
                                        }))
                                      }
                                      className="w-full border border-slate-300 rounded p-1.5 bg-white font-semibold"
                                    >
                                      <option value="tools">الأدوات والتجهيزات الصيدلية</option>
                                      <option value="eda_regulations">اشتراطات هيئة الدواء المصرية</option>
                                      <option value="dispensing_instructions">تعليمات وضوابط صرف بعض الأدوية</option>
                                    </select>
                                  </div>
                                  <div className="md:col-span-2">
                                    <label className="font-bold text-slate-700 block mb-1">نص البند:</label>
                                    <input
                                      type="text"
                                      value={editingAuditItemDraft.itemDescription}
                                      onChange={(e) =>
                                        setEditingAuditItemDraft(prev => ({
                                          ...prev,
                                          itemDescription: e.target.value
                                        }))
                                      }
                                      className="w-full border border-slate-300 rounded p-1.5 bg-white font-bold"
                                    />
                                  </div>
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                                  <input
                                    type="text"
                                    value={editingAuditItemDraft.guidanceNotes}
                                    onChange={(e) =>
                                      setEditingAuditItemDraft(prev => ({
                                        ...prev,
                                        guidanceNotes: e.target.value
                                      }))
                                    }
                                    placeholder="إرشادات الفحص والضوابط..."
                                    className="border border-slate-300 rounded p-1.5 bg-white"
                                  />
                                  <div className="flex items-center justify-between gap-2">
                                    <label className="flex items-center gap-1.5 font-bold text-slate-700">
                                      <input
                                        type="checkbox"
                                        checked={editingAuditItemDraft.isMandatory}
                                        onChange={(e) =>
                                          setEditingAuditItemDraft(prev => ({
                                            ...prev,
                                            isMandatory: e.target.checked
                                          }))
                                        }
                                      />
                                      <span>إلزامي قانوناً</span>
                                    </label>
                                    <div className="flex items-center gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() => setEditingAuditItemId(null)}
                                        className="px-2.5 py-1 bg-white border border-slate-300 rounded text-slate-600"
                                      >
                                        إلغاء
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => saveEditAuditItem(item.id)}
                                        className="px-3 py-1 bg-teal-700 text-white rounded font-bold"
                                      >
                                        حفظ البند
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            ) : (
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                <div className="flex items-start gap-2.5 flex-1">
                                  <span className="w-5 h-5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-mono font-bold flex items-center justify-center shrink-0 mt-0.5">
                                    {index + 1}
                                  </span>
                                  <div className="space-y-1">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${cat.badgeBg} ${cat.badgeText}`}>
                                        {cat.shortTitle}
                                      </span>
                                      {item.isMandatory && (
                                        <span className="text-[10px] font-bold text-red-700 bg-red-50 border border-red-200 px-1.5 py-0.5 rounded">
                                          إلزامي قانوناً
                                        </span>
                                      )}
                                      {item.referenceStandard && (
                                        <span className="text-[10px] text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                                          {item.referenceStandard}
                                        </span>
                                      )}
                                    </div>
                                    <p className="font-bold text-slate-900 leading-snug text-sm">{item.itemDescription}</p>
                                    {item.guidanceNotes && (
                                      <p className="text-[11px] text-slate-500">
                                        الضوابط: {item.guidanceNotes}
                                      </p>
                                    )}
                                  </div>
                                </div>

                                {/* أزرار مطابق / غير مطابق + تعديل وحذف البند */}
                                <div className="flex flex-wrap items-center gap-1.5 shrink-0 self-end sm:self-auto">
                                  <button
                                    type="button"
                                    onClick={() => setItemComplianceState(item.id, true)}
                                    className={`px-3 py-1.5 rounded-md font-bold transition-all text-xs flex items-center gap-1 ${
                                      item.isCompliant
                                        ? 'bg-emerald-700 text-white shadow-xs'
                                        : 'bg-white border border-slate-300 text-slate-600 hover:bg-slate-50'
                                    }`}
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    <span>مطابق</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => setItemComplianceState(item.id, false)}
                                    className={`px-3 py-1.5 rounded-md font-bold transition-all text-xs flex items-center gap-1 ${
                                      !item.isCompliant
                                        ? 'bg-red-700 text-white shadow-xs'
                                        : 'bg-white border border-slate-300 text-slate-600 hover:bg-slate-50'
                                    }`}
                                  >
                                    <AlertTriangle className="w-3.5 h-3.5" />
                                    <span>غير مطابق</span>
                                  </button>

                                  {canManageInspections && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => openEditAuditItem(item)}
                                        title="تعديل نص أو قسم البند"
                                        className="p-1.5 text-slate-500 hover:text-indigo-700 hover:bg-indigo-50 rounded border border-transparent hover:border-indigo-200"
                                      >
                                        <Edit3 className="w-3.5 h-3.5" />
                                      </button>

                                      <button
                                        type="button"
                                        onClick={() => deleteItemFromAudit(item.id)}
                                        title="حذف البند من هذه الزيارة"
                                        className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded border border-transparent hover:border-red-200"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </>
                                  )}
                                </div>
                              </div>
                            )}

                            {/* حقل تدوين الملاحظة وإرفاق الصورة للبند */}
                            <div className="mt-2.5 pt-2 border-t border-slate-100 flex flex-col sm:flex-row items-center gap-2">
                              <input
                                type="text"
                                value={item.notes || ''}
                                onChange={(e) => updateItemNotes(item.id, e.target.value)}
                                placeholder="ملاحظات المفتش حول هذا البند (مثل: قراءة درجات الحرارة، رقم التشغيلة، الإجراء التصحيحي)..."
                                className="w-full sm:flex-1 border border-slate-200 rounded px-2.5 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-teal-600"
                              />

                              <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
                                {item.photoUrl && (item.photoUrl.startsWith('http') || isPendingMediaRef(item.photoUrl)) && (
                                  <PhotoRenderer
                                    photoKey={item.photoUrl}
                                    title={item.itemDescription}
                                    uploadFolder="inspections"
                                    enableEditor={false}
                                    className="h-8 w-10 rounded border border-teal-400"
                                  />
                                )}
                                <input
                                  type="file"
                                  accept="image/*"
                                  id={`photo-${item.id}`}
                                  onChange={(e) => handlePhotoUpload(item.id, e)}
                                  className="hidden"
                                />
                                <label
                                  htmlFor={`photo-${item.id}`}
                                  className="cursor-pointer px-2.5 py-1 text-slate-700 bg-slate-100 hover:bg-slate-200 rounded text-[11px] font-semibold flex items-center gap-1"
                                >
                                  {uploadingItemId === item.id ? (
                                    <>
                                      <RefreshCw className="w-3.5 h-3.5 text-teal-600 animate-spin" />
                                      <span>جاري الرفع...</span>
                                    </>
                                  ) : (
                                    <>
                                      <Camera className="w-3.5 h-3.5 text-slate-500" />
                                      <span>{item.photoUrl ? 'تم إرفاق صورة ✓' : 'إرفاق صورة توثيق'}</span>
                                    </>
                                  )}
                                </label>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* التقرير الإجمالي للمفتش */}
          <div className="bg-white p-4 rounded-lg border border-slate-200 text-xs">
            <label className="font-semibold text-slate-700 block mb-1">
              الخلاصة والتوصيات الإدارية لمدير الفرع:
            </label>
            <textarea
              value={summaryNotes}
              onChange={(e) => setSummaryNotes(e.target.value)}
              placeholder="الملخص العام لحالة الفرع في الأقسام الثلاثة (الأدوات، اشتراطات هيئة الدواء، تعليمات الصرف)، والإجراءات التصحيحية المطلوبة..."
              rows={2}
              className="w-full border border-slate-300 rounded p-2 focus:outline-none focus:ring-1 focus:ring-teal-600"
            />
          </div>

          {/* زر الاعتماد والحفظ النهائي */}
          <div className="flex items-center justify-between p-4 bg-slate-50 border border-slate-200 rounded-lg">
            <div>
              <span className="text-xs text-slate-600">
                النتيجة الإجمالية المحسوبة: <strong className="font-mono text-emerald-800 text-sm">%{currentScore}</strong> ({compliantCount} من {auditItems.length} بند مستوفى)
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setEditingInspectionId(null);
                  setActiveTab('records');
                }}
                className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-200 rounded"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={Boolean(uploadingItemId)}
                className="px-5 py-2 text-xs font-bold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-lg transition-colors shadow-xs"
              >
                {uploadingItemId
                  ? 'انتظر اكتمال رفع الصورة...'
                  : editingInspectionId
                  ? 'حفظ التعديلات على تقرير التفتيش'
                  : 'حفظ واعتماد تقرير التفتيش الصيدلي'}
              </button>
            </div>
          </div>
        </form>
      )}
    </div>
  );
};
