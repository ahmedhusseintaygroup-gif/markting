import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useOptionalApp } from '../context/AppContext';
import { usePublicPortalData } from '../hooks/usePublicPortalData';
import {
  DEFAULT_AVAILABLE_CLASSES,
  defaultSpaceCategories,
  getSpacePriceForClassFromCategories
} from '../lib/spacePricing';
import {
  extractBranchCodeFromId,
  uploadImageToSupabase,
  submitExternalPortalBookingViaRpc,
  ExternalPortalBookingRpcInput
} from '../lib/supabase';
import { Branch, BranchSpaceSlot } from '../types';
import { PhotoRenderer } from './PhotoRenderer';
import {
  Building2,
  Store,
  Layers,
  Calendar,
  CheckCircle2,
  Upload,
  Sparkles,
  Search,
  Check,
  ShieldCheck,
  RefreshCw,
  Eye,
  Camera,
  Maximize2,
  X,
  MapPin,
  Ban,
  LayoutGrid,
  ListFilter,
  User,
  Phone,
  Mail,
  Plus,
  Trash2,
  Copy,
  Link2,
  ArrowLeft,
  ArrowRight,
  Award,
  Send
} from 'lucide-react';

// دالة مساعدة لإضافة أيام لتاريخ معين بصيغة YYYY-MM-DD
const addDaysToDateStr = (dateStr: string, days: number): string => {
  const d = new Date(dateStr || new Date().toISOString().split('T')[0]);
  if (isNaN(d.getTime())) return new Date().toISOString().split('T')[0];
  d.setDate(d.getDate() + days);
  return d.toISOString().split('T')[0];
};

// مطابقة نوع المساحة المختار في البوابة مع نوع المساحة المصورة بالفرع
const mapPortalSpaceToSlotType = (portalSpaceTitle: string): BranchSpaceSlot['slotType'] | null => {
  if (portalSpaceTitle.includes('واجهة زجاجية')) return 'واجهة زجاجية';
  if (portalSpaceTitle.includes('شاشة')) return 'شاشة ضوئية';
  if (portalSpaceTitle.includes('جندولا')) return 'رأس استاند جندولا';
  if (portalSpaceTitle.includes('مستوى النظر')) return 'رف مستوى النظر';
  if (portalSpaceTitle.includes('كاشير')) return 'استاند كاشير POS';
  return null;
};

// التحقق من تطابق نوع المساحة بين عقد الحجز ونوع المساحة المختارة
const isSameSpaceCategory = (bookingSpaceType: string, selectedPortalSpace: string): boolean => {
  if (!bookingSpaceType || !selectedPortalSpace) return false;
  if (bookingSpaceType === selectedPortalSpace) return true;
  const keywords = ['واجهة', 'شاشة', 'جندولا', 'مستوى النظر', 'كاشير', 'Indoor', 'Outdoor', 'إيفينت داخلي', 'خارجي'];
  for (const kw of keywords) {
    if (bookingSpaceType.includes(kw) && selectedPortalSpace.includes(kw)) {
      return true;
    }
  }
  return false;
};

// التحقق من تداخل فترتين زمنيتين (من تاريخ .. إلى تاريخ)
const isDateRangeOverlapping = (startA: string, endA: string, startB: string, endB: string): boolean => {
  if (!startA || !endA || !startB || !endB) return true;
  return startA <= endB && endA >= startB;
};

export interface CompanyPortalProps {
  isExternalStandalone?: boolean;
  onBackToAdmin?: () => void;
}

export const CompanyPortal: React.FC<CompanyPortalProps> = ({
  isExternalStandalone = false,
  onBackToAdmin
}) => {
  const appCtx = useOptionalApp();
  const useStandaloneData = isExternalStandalone || !appCtx;
  const publicData = usePublicPortalData(useStandaloneData);

  const branches = useStandaloneData ? publicData.branches : appCtx!.branches;
  const companies = useStandaloneData ? [] : appCtx!.companies;
  const bookings = useStandaloneData ? [] : appCtx!.bookings;
  const branchSlots = useStandaloneData ? [] : appCtx!.branchSlots;
  const spaceCategories = useStandaloneData ? defaultSpaceCategories : appCtx!.spaceCategories;
  const availableClasses = useStandaloneData ? DEFAULT_AVAILABLE_CLASSES : appCtx!.availableClasses;
  const currentUser = useStandaloneData ? null : appCtx!.currentUser;
  const uploadPhoto = appCtx ? appCtx.uploadPhoto : uploadImageToSupabase;

  const getSpacePriceForClass = useCallback(
    (spaceNameOrId: string, classTier?: string): number => {
      if (!useStandaloneData && appCtx) {
        return appCtx.getSpacePriceForClass(spaceNameOrId, classTier);
      }
      return getSpacePriceForClassFromCategories(spaceNameOrId, classTier, defaultSpaceCategories);
    },
    [useStandaloneData, appCtx]
  );

  // الصفحة الحالية: الصفحة 1 (تسجيل بيانات الشركة) | الصفحة 2 (اختيار الفروع والكلاسات وتحديد الواجهات والأماكن وإرسال)
  const [activePage, setActivePage] = useState<1 | 2>(1);

  // حالة نسخ اللينك الخارجي
  const [copiedExternalLink, setCopiedExternalLink] = useState<boolean>(false);
  const [page1Error, setPage1Error] = useState<string | null>(null);

  // ============================================================================
  // بيانات الصفحة الأولى: تسجيل بيانات الشركة
  // ============================================================================
  const [companyName, setCompanyName] = useState<string>('');
  const [brandCategory, setBrandCategory] = useState<string>('مستحضرات تجميل وعناية');
  const [contactPerson, setContactPerson] = useState<string>('');
  const [phone, setPhone] = useState<string>('');
  // قائمة الإيميلات المعتمدة للشركة (يمكن إضافة إيميل واحد أو عدة إيميلات معتمدة)
  const [approvedEmails, setApprovedEmails] = useState<string[]>(['']);
  const [newEmailDraft, setNewEmailDraft] = useState<string>('');

  // ============================================================================
  // بيانات الصفحة الثانية: اختيار الفروع والكلاسات وتحديد الواجهات والأماكن المراد إيجارها
  // ============================================================================
  const todayStr = useMemo(() => new Date().toISOString().split('T')[0], []);
  const [startDate, setStartDate] = useState<string>(todayStr);
  const [endDate, setEndDate] = useState<string>(() => addDaysToDateStr(todayStr, 30));

  // أنواع الواجهات والأماكن المراد إيجارها (يمكن اختيار نوع واحد أو عدة أنواع من الواجهات والأماكن)
  const [selectedSpaceTitles, setSelectedSpaceTitles] = useState<string[]>(() => {
    const first = spaceCategories[0]?.fullTitle || spaceCategories[0]?.name || 'واجهة زجاجية رئيسية كاملة';
    return [first];
  });
  const [indoorOfferTitle, setIndoorOfferTitle] = useState<string>('خصم 25% + هدايا فورية وعينات مجانية للعملاء');
  const [indoorDiscountPct, setIndoorDiscountPct] = useState<number>(25);

  // فلترة واختيار الكلاسات (Classes) والفروع
  const [selectedClassFilter, setSelectedClassFilter] = useState<string>('all');
  const [branchFilterGov, setBranchFilterGov] = useState<string>('all');
  const [branchSearch, setBranchSearch] = useState<string>('');
  const [selectedBranchIds, setSelectedBranchIds] = useState<string[]>([]);
  const [selectedSlotByBranch, setSelectedSlotByBranch] = useState<Record<string, string>>({});

  // وضع عرض الفروع أو معرض الأماكن الشاغرة بالصور
  const [viewMode, setViewMode] = useState<'branches' | 'vacant_gallery'>('branches');
  const [vacantGalleryTypeFilter, setVacantGalleryTypeFilter] = useState<string>('all');
  const [inspectingBranchId, setInspectingBranchId] = useState<string | null>(null);
  const [lightboxPhoto, setLightboxPhoto] = useState<{
    url: string;
    title: string;
    category?: string;
    branchName?: string;
    dimensions?: string;
    price?: number;
  } | null>(null);

  // مرفقات وملاحظات الحملة
  const [campaignNotes, setCampaignNotes] = useState<string>('');
  const [uploadedArtwork, setUploadedArtwork] = useState<string | null>(null);
  const [isUploadingArtwork, setIsUploadingArtwork] = useState<boolean>(false);
  const [isSubmittingRequest, setIsSubmittingRequest] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // نتيجة الإرسال النهائي
  const [submittedReceipt, setSubmittedReceipt] = useState<{
    requestNumber: string;
    companyName: string;
    contactPerson: string;
    phone: string;
    approvedEmails: string[];
    selectedSpaceTitles: string[];
    selectedBranches: Array<{ id: string; code: string; name: string; classTier: string; governorate: string }>;
    startDate: string;
    endDate: string;
    durationDays: number;
    totalEstimatedValue: number;
    contractsCreatedCount: number;
  } | null>(null);

  // رابط البوابة الخارجية المخصص لإرساله للشركات
  const externalCompanyPortalUrl = useMemo(() => {
    if (typeof window === 'undefined') return '?portal=company';
    return `${window.location.origin}${window.location.pathname}?portal=company`;
  }, []);

  const handleCopyExternalPortalLink = () => {
    navigator.clipboard.writeText(externalCompanyPortalUrl);
    setCopiedExternalLink(true);
    setTimeout(() => setCopiedExternalLink(false), 3000);
  };

  // قائمة خيارات الواجهات والأماكن الإعلانية من الكاتجري المعتمد
  const spaceOptions = useMemo(() => {
    const dynamicFromCats = spaceCategories.map(cat => ({
      id: cat.id,
      title: cat.fullTitle || cat.name,
      shortName: cat.name,
      slotType: cat.name as BranchSpaceSlot['slotType'],
      rate: cat.defaultMonthlyPrice,
      classPrices: cat.classPrices || {},
      dimensions: cat.defaultDimensions,
      unit: `شهرياً لكل فرع (${cat.defaultDimensions})`,
      description: cat.description || `مساحة إعلانية من فئة (${cat.name}) بأبعاد قياسية ${cat.defaultDimensions}`,
      photoUrl: cat.defaultPhotoUrl || 'facade',
      icon:
        cat.name.includes('واجهة') || cat.name.includes('شاشة') ? (
          <Store className="w-5 h-5 text-orange-600" />
        ) : (
          <Layers className="w-5 h-5 text-emerald-600" />
        )
    }));

    return [
      ...dynamicFromCats,
      {
        id: 'indoor_event',
        title: 'إيفينت داخلي بالفرع مع عروض وحملة ترويجية (Indoor Promotional Event)',
        shortName: 'إيفينت داخلي Indoor',
        slotType: undefined,
        rate: 6500,
        dimensions: 'صالة الفرع الداخلية',
        unit: 'للحملة لكل فرع (يُحجز ابتداءً من يوم 22 بالشهر السابق)',
        description: 'فعالية داخلية داخل صالة الصيدلية تشمل عروض وخصومات وحملات ترويجية للشركة.',
        photoUrl: 'promoter',
        icon: <Sparkles className="w-5 h-5 text-emerald-600" />
      },
      {
        id: 'promoter_booth',
        title: 'قافلة وجناح ترويجي خارجي أمام الفرع (Outdoor Promoter Booth)',
        shortName: 'بوث خارجي Outdoor',
        slotType: undefined,
        rate: 5000,
        dimensions: 'واجهة خارجية أمام الفرع',
        unit: 'يومياً لكل فرع',
        description: 'مساحة خارجية مجهزة لخيمة طبية وجهاز فحص الشعر أو البشرة أو السكر وتوزيع العينات خارج الفرع.',
        photoUrl: 'promoter',
        icon: <Calendar className="w-5 h-5 text-teal-600" />
      }
    ];
  }, [spaceCategories]);

  // نوع المساحة الرئيسي النشط للمقارنة
  const primarySpaceType = useMemo(() => {
    return selectedSpaceTitles[0] || spaceOptions[0]?.title || 'واجهة زجاجية رئيسية كاملة';
  }, [selectedSpaceTitles, spaceOptions]);

  // التبديل لاختيار نوع واجهة / مكان واحد أو أكثر
  const toggleSpaceTypeSelection = (spaceTitle: string) => {
    setSelectedSpaceTitles(prev => {
      if (prev.includes(spaceTitle)) {
        if (prev.length === 1) return prev; // الاحتفاظ بنوع واحد على الأقل
        return prev.filter(t => t !== spaceTitle);
      }
      return [...prev, spaceTitle];
    });
  };

  // التحكم في الإيميلات المعتمدة في الصفحة الأولى
  const handleEmailChange = (index: number, value: string) => {
    setApprovedEmails(prev => prev.map((em, idx) => (idx === index ? value : em)));
  };

  const handleAddApprovedEmailField = () => {
    if (newEmailDraft.trim()) {
      setApprovedEmails(prev => {
        const cleaned = prev.filter(e => e.trim() !== '');
        return [...cleaned, newEmailDraft.trim()];
      });
      setNewEmailDraft('');
    } else {
      setApprovedEmails(prev => [...prev, '']);
    }
  };

  const handleRemoveApprovedEmailField = (index: number) => {
    setApprovedEmails(prev => {
      if (prev.length <= 1) return [''];
      return prev.filter((_, idx) => idx !== index);
    });
  };

  // ملء تلقائي في حال اختارت الشركة اسمها من الشركات المسجلة سابقاً
  const handleSelectExistingCompany = (compId: string) => {
    const found = companies.find(c => c.id === compId);
    if (!found) return;
    setCompanyName(found.name);
    setBrandCategory(found.brandCategory || 'مستحضرات تجميل وعناية');
    setContactPerson(found.contactPerson || '');
    setPhone(found.phone || '');
    const emailsList =
      found.approvedEmails && found.approvedEmails.length > 0
        ? found.approvedEmails
        : found.email
        ? found.email
            .split(/[,;|]+/)
            .map(s => s.trim())
            .filter(Boolean)
        : [''];
    setApprovedEmails(emailsList.length > 0 ? emailsList : ['']);
    setPage1Error(null);
  };

  // الانتقال من الصفحة الأولى (بيانات الشركة) إلى الصفحة الثانية (اختيار الفروع والكلاسات والواجهات)
  const handleProceedToPage2 = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = companyName.trim();
    const cleanContact = contactPerson.trim();
    const cleanPhone = phone.trim();
    const validEmails = [
      ...approvedEmails.map(em => em.trim()).filter(Boolean),
      ...(newEmailDraft.trim() ? [newEmailDraft.trim()] : [])
    ];

    if (!cleanName) {
      setPage1Error('يرجى إدخال اسم الشركة');
      return;
    }
    if (!cleanContact) {
      setPage1Error('يرجى إدخال اسم المسئول');
      return;
    }
    if (!cleanPhone) {
      setPage1Error('يرجى إدخال رقم التليفون');
      return;
    }
    if (validEmails.length === 0) {
      setPage1Error('يرجى إدخال بريد إلكتروني معتمد واحد على الأقل');
      return;
    }

    setApprovedEmails(Array.from(new Set(validEmails)));
    setNewEmailDraft('');
    setPage1Error(null);
    setActivePage(2);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // التأكد من أن تاريخ النهاية لا يسبق تاريخ البداية
  const handleStartDateChange = (newStart: string) => {
    setStartDate(newStart);
    if (endDate < newStart) {
      setEndDate(addDaysToDateStr(newStart, 30));
    }
  };

  const handleEndDateChange = (newEnd: string) => {
    if (newEnd < startDate) {
      setEndDate(startDate);
    } else {
      setEndDate(newEnd);
    }
  };

  const applyPortalBookingYear = (targetYear: number) => {
    const currentStartYr = Number((startDate || '').split('-')[0]) || new Date().getFullYear();
    const sParts = (startDate || '').split('-');
    let nextStart =
      sParts.length === 3 ? `${targetYear}-${sParts[1]}-${sParts[2]}` : `${targetYear}-01-01`;
    if (targetYear > currentStartYr && sParts[1] === '12') {
      nextStart = `${targetYear}-01-01`;
    }
    const oldS = new Date(startDate);
    const oldE = new Date(endDate);
    const diffDays =
      !isNaN(oldS.getTime()) && !isNaN(oldE.getTime()) && oldE >= oldS
        ? Math.max(1, Math.round((oldE.getTime() - oldS.getTime()) / (1000 * 60 * 60 * 24)))
        : 30;
    const nextEnd = addDaysToDateStr(nextStart, diffDays);
    setStartDate(nextStart);
    setEndDate(nextEnd);
  };

  const applyQuickDurationDays = (days: number) => {
    setEndDate(addDaysToDateStr(startDate, days));
  };

  // حساب عدد الأيام والأشهر المكافئة بين تاريخ البداية وتاريخ النهاية
  const durationDays = useMemo(() => {
    const s = new Date(startDate);
    const e = new Date(endDate);
    if (isNaN(s.getTime()) || isNaN(e.getTime())) return 30;
    const diffMs = e.getTime() - s.getTime();
    const days = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
    return Math.max(1, days);
  }, [startDate, endDate]);

  const durationMonthsEquivalent = useMemo(() => {
    return Math.max(0.1, Number((durationDays / 30).toFixed(2)));
  }, [durationDays]);

  // توليد أو جلب المساحات المصورة الخاصة بكل فرع
  const getSlotsForBranch = (branch: Branch): BranchSpaceSlot[] => {
    const branchCode = branch.code.toUpperCase();
    const existing = branchSlots.filter(s => {
      if (s.branchId === branch.id) return true;
      const slotBranchCode = extractBranchCodeFromId(s.branchId);
      return slotBranchCode ? slotBranchCode.toUpperCase() === branchCode : false;
    });

    if (existing.length > 0) {
      return existing;
    }

    return [
      {
        id: `default-${branch.id}-facade`,
        branchId: branch.id,
        slotType: 'واجهة زجاجية',
        slotNumberOrName: `واجهة ${branch.name} الرئيسية`,
        photoUrl: 'facade',
        dimensions: '4.5م × 2.8م',
        monthlyPrice: getSpacePriceForClass('واجهة زجاجية', branch.classTier),
        status: 'vacant',
        lastUpdated: todayStr,
        notes: `واجهة زجاجية رئيسية مباشرة على الشارع لفرع ${branch.name}`
      },
      {
        id: `default-${branch.id}-gondola`,
        branchId: branch.id,
        slotType: 'رأس استاند جندولا',
        slotNumberOrName: 'رأس استاند جندولا المدخل الرئيسي',
        photoUrl: 'shelf',
        dimensions: '1.2م × 1.9م',
        monthlyPrice: getSpacePriceForClass('رأس استاند جندولا', branch.classTier),
        status: 'vacant',
        lastUpdated: todayStr,
        notes: 'موقع استراتيجي أمام مدخل العملاء مباشرة'
      },
      {
        id: `default-${branch.id}-eye`,
        branchId: branch.id,
        slotType: 'رف مستوى النظر',
        slotNumberOrName: 'رف كوزمتكس وعناية مستوى النظر',
        photoUrl: 'shelf',
        dimensions: '1.0م × 0.4م',
        monthlyPrice: getSpacePriceForClass('رف مستوى النظر', branch.classTier),
        status: 'vacant',
        lastUpdated: todayStr,
        notes: 'ممر العناية بالبشرة والشعر ومستحضرات التجميل'
      },
      {
        id: `default-${branch.id}-pos`,
        branchId: branch.id,
        slotType: 'استاند كاشير POS',
        slotNumberOrName: 'استاند كاشير الدفع السريع',
        photoUrl: 'shelf',
        dimensions: '0.6م × 0.8م',
        monthlyPrice: getSpacePriceForClass('استاند كاشير POS', branch.classTier),
        status: 'vacant',
        lastUpdated: todayStr,
        notes: 'بجوار كاونتر الصيدلي ونقطة الدفع الرئيسية'
      }
    ];
  };

  // التحقق مما إذا كانت المساحة المصورة شاغرة فعلياً في الفترة المحددة
  const isSlotVacantInPeriod = (slot: BranchSpaceSlot, branch: Branch): boolean => {
    if (slot.status === 'occupied') {
      if (slot.assignedStartDate && slot.assignedEndDate) {
        if (isDateRangeOverlapping(startDate, endDate, slot.assignedStartDate, slot.assignedEndDate)) {
          return false;
        }
      } else {
        return false;
      }
    }

    const branchCode = branch.code.toUpperCase();

    if (useStandaloneData) {
      const hasPublicBookedSlot = publicData.spaceBusyRanges.some(r => {
        const bCode = extractBranchCodeFromId(r.branchId);
        const sameBranch =
          r.branchId === branch.id ||
          (bCode && bCode.toUpperCase() === branchCode);
        if (!sameBranch) return false;
        const overlaps = isDateRangeOverlapping(startDate, endDate, r.startDate, r.endDate);
        if (!overlaps) return false;
        if (r.spaceId && r.spaceId === slot.id) return true;
        const mappedType = mapPortalSpaceToSlotType(r.spaceType);
        return mappedType === slot.slotType;
      });
      return !hasPublicBookedSlot;
    }

    const hasApprovedBookingForSlot = bookings.some(b => {
      const isApproved = b.status === 'active' || b.status === 'confirmed';
      if (!isApproved) return false;

      const bCode = extractBranchCodeFromId(b.branchId);
      const sameBranch =
        b.branchId === branch.id ||
        b.branchName === branch.name ||
        (bCode && bCode.toUpperCase() === branchCode);
      if (!sameBranch) return false;

      const overlaps = isDateRangeOverlapping(startDate, endDate, b.startDate, b.endDate);
      if (!overlaps) return false;

      if (b.spaceId === slot.id) return true;
      const mappedBookingSlotType = mapPortalSpaceToSlotType(b.spaceType);
      return mappedBookingSlotType === slot.slotType;
    });

    return !hasApprovedBookingForSlot;
  };

  // التحقق مما إذا كان الفرع قد تم اعتماد عقده في الفترة المختارة
  const isBranchContractApproved = (branch: Branch): boolean => {
    const branchCode = branch.code.toUpperCase();

    if (useStandaloneData) {
      const hasPublicSpaceBooking = publicData.spaceBusyRanges.some(r => {
        const bCode = extractBranchCodeFromId(r.branchId);
        const sameBranch =
          r.branchId === branch.id ||
          (bCode && bCode.toUpperCase() === branchCode);
        if (!sameBranch) return false;
        const overlaps = isDateRangeOverlapping(startDate, endDate, r.startDate, r.endDate);
        if (!overlaps) return false;
        return isSameSpaceCategory(r.spaceType, primarySpaceType);
      });
      if (hasPublicSpaceBooking) return true;

      const targetSlotType = mapPortalSpaceToSlotType(primarySpaceType);
      if (targetSlotType) {
        const branchAllSlots = getSlotsForBranch(branch).filter(s => s.slotType === targetSlotType);
        if (branchAllSlots.length > 0) {
          const vacantMatchingSlots = branchAllSlots.filter(s => isSlotVacantInPeriod(s, branch));
          if (vacantMatchingSlots.length === 0) return true;
        }
      }
      return false;
    }

    const hasApprovedBooking = bookings.some(b => {
      const isApproved = b.status === 'active' || b.status === 'confirmed';
      if (!isApproved) return false;

      const bCode = extractBranchCodeFromId(b.branchId);
      const sameBranch =
        b.branchId === branch.id ||
        b.branchName === branch.name ||
        (bCode && bCode.toUpperCase() === branchCode);
      if (!sameBranch) return false;

      const overlaps = isDateRangeOverlapping(startDate, endDate, b.startDate, b.endDate);
      if (!overlaps) return false;

      return isSameSpaceCategory(b.spaceType, primarySpaceType);
    });

    if (hasApprovedBooking) return true;

    const targetSlotType = mapPortalSpaceToSlotType(primarySpaceType);
    if (targetSlotType) {
      const branchAllSlots = getSlotsForBranch(branch).filter(s => s.slotType === targetSlotType);
      if (branchAllSlots.length > 0) {
        const vacantMatchingSlots = branchAllSlots.filter(s => isSlotVacantInPeriod(s, branch));
        if (vacantMatchingSlots.length === 0) {
          return true;
        }
      }
    }

    return false;
  };

  // الفروع التي تم اعتماد عقودها ويتم إخفاؤها تلقائياً
  const approvedContractBranches = useMemo(() => {
    return branches.filter(b => isBranchContractApproved(b));
  }, [branches, bookings, branchSlots, primarySpaceType, startDate, endDate, useStandaloneData, publicData.spaceBusyRanges]);

  // الفروع المتاحة والشاغرة فقط
  const uncontractedBranches = useMemo(() => {
    const approvedIds = new Set(approvedContractBranches.map(b => b.id));
    return branches.filter(b => !approvedIds.has(b.id));
  }, [branches, approvedContractBranches]);

  // قائمة الكلاسات المتاحة مع عدد الفروع الشاغرة في كل كلاس
  const classOptionsWithCounts = useMemo(() => {
    const baseClasses =
      availableClasses && availableClasses.length > 0
        ? availableClasses
        : ['Class A+', 'Class A', 'Class B', 'Class C'];
    const allClassNames = Array.from(
      new Set([...baseClasses, ...uncontractedBranches.map(b => b.classTier).filter(Boolean)])
    );
    return allClassNames.map(cls => ({
      className: cls,
      totalVacant: uncontractedBranches.filter(b => b.classTier === cls).length,
      selectedInClass: uncontractedBranches.filter(
        b => b.classTier === cls && selectedBranchIds.includes(b.id)
      ).length
    }));
  }, [availableClasses, uncontractedBranches, selectedBranchIds]);

  // فلترة الفروع الشاغرة حسب الكلاس والمحافظة والبحث
  const availableBranches = useMemo(() => {
    return uncontractedBranches.filter(b => {
      const matchClass = selectedClassFilter === 'all' || b.classTier === selectedClassFilter;
      const matchGov = branchFilterGov === 'all' || b.governorate === branchFilterGov;
      const q = branchSearch.toLowerCase().trim();
      const matchSearch =
        !q ||
        b.name.toLowerCase().includes(q) ||
        b.code.toLowerCase().includes(q) ||
        b.district.toLowerCase().includes(q) ||
        b.classTier.toLowerCase().includes(q);
      return matchClass && matchGov && matchSearch;
    });
  }, [uncontractedBranches, selectedClassFilter, branchFilterGov, branchSearch]);

  // تحديث الفروع المختارة تلقائياً لاستبعاد أي فرع تم اعتماد عقده
  useEffect(() => {
    const validAvailableIds = new Set(uncontractedBranches.map(b => b.id));
    setSelectedBranchIds(prev => prev.filter(id => validAvailableIds.has(id)));
  }, [uncontractedBranches]);

  // تجميع كافة الأماكن الشاغرة وصورها عبر الفروع المتاحة
  const allVacantSpacesWithBranch = useMemo(() => {
    const list: Array<{ branch: Branch; slot: BranchSpaceSlot }> = [];
    for (const branch of availableBranches) {
      const slots = getSlotsForBranch(branch);
      for (const slot of slots) {
        if (isSlotVacantInPeriod(slot, branch)) {
          if (vacantGalleryTypeFilter === 'all' || slot.slotType === vacantGalleryTypeFilter) {
            list.push({ branch, slot });
          }
        }
      }
    }
    return list;
  }, [availableBranches, branchSlots, bookings, startDate, endDate, vacantGalleryTypeFilter, useStandaloneData, publicData.spaceBusyRanges]);

  const toggleBranch = (branchId: string) => {
    setSelectedBranchIds(prev =>
      prev.includes(branchId) ? prev.filter(id => id !== branchId) : [...prev, branchId]
    );
  };

  const selectAllFilteredBranches = () => {
    const filteredIds = availableBranches.map(b => b.id);
    setSelectedBranchIds(prev => Array.from(new Set([...prev, ...filteredIds])));
  };

  const toggleAllBranchesInClass = (className: string) => {
    const classBranchIds = uncontractedBranches
      .filter(b => b.classTier === className)
      .map(b => b.id);
    if (classBranchIds.length === 0) return;

    const allSelected = classBranchIds.every(id => selectedBranchIds.includes(id));
    if (allSelected) {
      setSelectedBranchIds(prev => prev.filter(id => !classBranchIds.includes(id)));
    } else {
      setSelectedBranchIds(prev => Array.from(new Set([...prev, ...classBranchIds])));
    }
  };

  const clearSelectedBranches = () => {
    setSelectedBranchIds([]);
    setSelectedSlotByBranch({});
  };

  // اختيار مكان شاغر محدد من المعرض المصور ليتم حجزه
  const selectVacantSlotForBooking = (branch: Branch, slot: BranchSpaceSlot) => {
    const matchingOption = spaceOptions.find(opt => opt.slotType === slot.slotType);
    if (matchingOption && !selectedSpaceTitles.includes(matchingOption.title)) {
      setSelectedSpaceTitles(prev => [...prev, matchingOption.title]);
    }

    setSelectedSlotByBranch(prev => ({
      ...prev,
      [branch.id]: slot.id
    }));

    setSelectedBranchIds(prev => (prev.includes(branch.id) ? prev : [...prev, branch.id]));
  };

  // الحساب المالي التقديري لجميع الواجهات/الأماكن المختارة عبر الفروع المختارة
  const combinedMonthlyRatePerBranch = useMemo(() => {
    let sum = 0;
    for (const title of selectedSpaceTitles) {
      const opt = spaceOptions.find(o => o.title === title);
      sum += opt ? opt.rate : 15000;
    }
    return sum || 25000;
  }, [selectedSpaceTitles, spaceOptions]);

  const rawTotal = useMemo(() => {
    let total = 0;
    for (const bId of selectedBranchIds) {
      const branch = branches.find(b => b.id === bId);
      const branchClass = branch?.classTier || 'Class A';
      for (const title of selectedSpaceTitles) {
        const opt = spaceOptions.find(o => o.title === title);
        const rate = opt?.slotType
          ? getSpacePriceForClass(opt.slotType, branchClass)
          : opt
          ? opt.rate
          : 15000;
        const isDaily = title.includes('Outdoor');
        if (isDaily) {
          total += rate * durationDays;
        } else {
          total += Math.round(rate * durationMonthsEquivalent);
        }
      }
    }
    return total;
  }, [selectedSpaceTitles, spaceOptions, selectedBranchIds, branches, getSpacePriceForClass, durationDays, durationMonthsEquivalent]);

  const discountPercent = selectedBranchIds.length >= 10 ? 15 : selectedBranchIds.length >= 5 ? 10 : 0;
  const discountAmount = Math.round((rawTotal * discountPercent) / 100);
  const finalPrice = rawTotal - discountAmount;

  const handleArtworkUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setIsUploadingArtwork(true);
    try {
      const res = await uploadPhoto(file, 'artworks');
      setUploadedArtwork(res.url);
    } finally {
      setIsUploadingArtwork(false);
    }
  };

  // إرسال طلب الإيجار والتعاقد النهائي (حفظ بيانات الشركة والإيميلات المعتمدة + تسجيل حجوزات الفروع والواجهات)
  const handleSubmitRentalRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingRequest || selectedBranchIds.length === 0 || selectedSpaceTitles.length === 0) return;
    setSubmitError(null);

    const cleanEmails = approvedEmails.map(em => em.trim()).filter(Boolean);
    const primaryEmail = cleanEmails[0] || 'partner@taygroup.com';
    const normalizedCompanyName = (companyName || 'شركة شريكة متعاقدة').trim();
    const bookedYearStr = (startDate || '').split('-')[0] || String(new Date().getFullYear());
    const generatedReqNumber = `TAY-REQ-${bookedYearStr}-${Math.floor(100000 + Math.random() * 900000)}`;

    const selectedBranchesDetails: Array<{
      id: string;
      code: string;
      name: string;
      classTier: string;
      governorate: string;
    }> = [];

    const rpcItems: ExternalPortalBookingRpcInput['items'] = [];

    selectedBranchIds.forEach((bId, bIdx) => {
      const b = branches.find(branch => branch.id === bId);
      if (!b) return;

      selectedBranchesDetails.push({
        id: b.id,
        code: b.code,
        name: b.name,
        classTier: b.classTier,
        governorate: b.governorate
      });

      selectedSpaceTitles.forEach((spaceTitle, sIdx) => {
        const opt = spaceOptions.find(o => o.title === spaceTitle);
        const spaceBaseRate = opt?.slotType
          ? getSpacePriceForClass(opt.slotType, b.classTier)
          : opt
          ? opt.rate
          : 15000;
        const isDaily = spaceTitle.includes('Outdoor');
        const singleRaw = isDaily
          ? spaceBaseRate * durationDays
          : Math.round(spaceBaseRate * durationMonthsEquivalent);
        const singleAgreedPrice = Math.round(singleRaw * (1 - discountPercent / 100));

        const chosenSlotId =
          selectedSlotByBranch[b.id] || `sp-portal-${Date.now()}-${bIdx}-${sIdx}`;

        rpcItems.push({
          branchId: b.id,
          branchName: b.name,
          branchClass: b.classTier,
          spaceId: chosenSlotId,
          spaceType: spaceTitle,
          agreedPrice: singleAgreedPrice,
          includeIndoorEvent: spaceTitle.includes('Indoor'),
          includeOutdoorEvent: spaceTitle.includes('Outdoor')
        });
      });
    });

    // المسار المعزول للزوار الخارجيين (?portal=) بدون AppProvider عبر دالة RPC المعتمدة
    if (useStandaloneData || !appCtx) {
      setIsSubmittingRequest(true);
      try {
        const rpcRes = await submitExternalPortalBookingViaRpc({
          requestNumber: generatedReqNumber,
          companyName: normalizedCompanyName,
          brandCategory: brandCategory || 'مستحضرات تجميل وعناية',
          contactPerson: contactPerson.trim() || 'مسؤول التعاقدات',
          phone: phone.trim(),
          approvedEmails: cleanEmails,
          startDate,
          endDate,
          artworkUrl: uploadedArtwork || undefined,
          notes: campaignNotes.trim() || undefined,
          discountPercent,
          indoorOfferTitle,
          indoorDiscountPct: Number(indoorDiscountPct),
          items: rpcItems
        });

        if (!rpcRes.success) {
          setSubmitError(
            rpcRes.error ||
              'عذراً، تعذر إرسال طلب إيجار المساحات في الوقت الحالي. يرجى المحاولة مرة أخرى بعد لحظات.'
          );
          return;
        }

        setSubmittedReceipt({
          requestNumber: rpcRes.requestNumber || generatedReqNumber,
          companyName: normalizedCompanyName,
          contactPerson: contactPerson.trim(),
          phone: phone.trim(),
          approvedEmails: cleanEmails,
          selectedSpaceTitles,
          selectedBranches: selectedBranchesDetails,
          startDate,
          endDate,
          durationDays,
          totalEstimatedValue: finalPrice,
          contractsCreatedCount: rpcItems.length
        });
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } finally {
        setIsSubmittingRequest(false);
      }
      return;
    }

    // المسار الإداري الداخلي داخل لوحة الإدارة (مع AppProvider)
    const { addCompany, updateCompany, addBooking, addEvent } = appCtx;
    let companyRecord = companies.find(
      c => c.name.trim().toLowerCase() === normalizedCompanyName.toLowerCase()
    );

    if (!companyRecord) {
      companyRecord = addCompany({
        name: normalizedCompanyName,
        brandCategory: brandCategory || 'شريك معلن عبر البوابة',
        contactPerson: contactPerson.trim() || 'مسؤول التعاقدات',
        phone: phone.trim() || '01000000000',
        email: primaryEmail,
        approvedEmails: cleanEmails,
        logoColor: 'orange',
        notes: `الإيميلات المعتمدة: ${cleanEmails.join(' , ')}`
      });
    } else {
      updateCompany(companyRecord.id, {
        contactPerson: contactPerson.trim() || companyRecord.contactPerson,
        phone: phone.trim() || companyRecord.phone,
        email: primaryEmail,
        approvedEmails: cleanEmails,
        notes: `الإيميلات المعتمدة: ${cleanEmails.join(' , ')}`
      });
    }

    rpcItems.forEach((item, idx) => {
      addBooking({
        companyId: companyRecord!.id,
        companyName: companyRecord!.name,
        branchId: item.branchId,
        branchName: item.branchName,
        spaceId: item.spaceId,
        spaceType: item.spaceType,
        startDate,
        endDate,
        agreedPrice: item.agreedPrice,
        status: 'pending_approval',
        bookingSource: 'company_portal',
        notes: `حجز عبر البوابة الداخلية | الكلاس: ${item.branchClass} | المسئول: ${contactPerson} (${phone}) | الإيميلات المعتمدة: ${cleanEmails.join(', ')}${campaignNotes ? ` | ملاحظات: ${campaignNotes}` : ''}`,
        artworkUrl: uploadedArtwork || undefined
      });

      if (item.includeIndoorEvent || item.includeOutdoorEvent) {
        const isIndoor = item.includeIndoorEvent;
        const targetMonth = Number((startDate || '2026-11-01').split('-')[1]) || 11;
        addEvent({
          title: `${isIndoor ? 'إيفينت Indoor ترويجي' : 'حملة خارجية Outdoor'} - ${companyRecord!.name}`,
          scope: isIndoor ? 'internal_branch' : 'outdoor_campaign',
          eventType: isIndoor ? 'indoor_campaign' : 'outdoor_convoy',
          branchId: item.branchId,
          branchName: item.branchName,
          companyId: companyRecord!.id,
          companyName: companyRecord!.name,
          startDate,
          endDate,
          promoterCount: 2,
          targetSalesRevenue: 95000,
          actualSalesRevenue: 0,
          status: 'scheduled',
          bookingSubmittedDate: todayStr,
          targetMonth,
          isBookedFromDay22Rule: true,
          promotionalOfferTitle: isIndoor ? indoorOfferTitle : undefined,
          discountPercentage: isIndoor ? Number(indoorDiscountPct) : undefined,
          campaignType: isIndoor ? 'حجز شركة عبر اللينك الخارجي' : 'قافلة خارجية',
          notes: `المسئول: ${contactPerson} (${phone}) | الإيميلات المعتمدة: ${cleanEmails.join(', ')}`,
          promoters: [
            {
              id: `p-portal-${Date.now()}-${idx}`,
              name: contactPerson || 'بروموتر الشركة المعتمد',
              phone: phone || '01000000000',
              status: 'scheduled',
              salesAchieved: 0
            }
          ]
        });
      }
    });

    setSubmittedReceipt({
      requestNumber: generatedReqNumber,
      companyName: companyRecord.name,
      contactPerson: contactPerson.trim(),
      phone: phone.trim(),
      approvedEmails: cleanEmails,
      selectedSpaceTitles,
      selectedBranches: selectedBranchesDetails,
      startDate,
      endDate,
      durationDays,
      totalEstimatedValue: finalPrice,
      contractsCreatedCount: rpcItems.length
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // الفرع المفتوح في نافذة معاينة الأماكن الشاغرة وصورها
  const inspectingBranch = useMemo(
    () => (inspectingBranchId ? branches.find(b => b.id === inspectingBranchId) || null : null),
    [inspectingBranchId, branches]
  );

  const inspectingBranchVacantSlots = useMemo(() => {
    if (!inspectingBranch) return [];
    return getSlotsForBranch(inspectingBranch).filter(s => isSlotVacantInPeriod(s, inspectingBranch));
  }, [inspectingBranch, branchSlots, bookings, startDate, endDate, useStandaloneData, publicData.spaceBusyRanges]);

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* شريط مشاركة ونسخ اللينك الخارجي لإرساله إلى الشركات (يظهر لموظفي ومديري النظام أو أعلى البوابة) */}
      {(!isExternalStandalone || currentUser) && (
        <div className="bg-gradient-to-r from-orange-950 via-slate-900 to-slate-900 text-white rounded-2xl p-4 border border-orange-500/40 shadow-md flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-orange-500/20 border border-orange-400/40 text-amber-300 flex items-center justify-center shrink-0">
              <Link2 className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-extrabold text-amber-300">
                  اللينك الخارجي المباشر لإرساله إلى الشركات
                </span>
                <span className="text-[10px] bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 px-2 py-0.5 rounded-full font-bold">
                  يعمل بدون تسجيل دخول
                </span>
              </div>
              <p className="text-[11px] text-slate-300 mt-0.5">
                أرسل هذا الرابط للشركات لتسجيل بيانات الشركة والإيميلات المعتمدة في الصفحة الأولى، ثم اختيار الفروع والكلاسات وتحديد الواجهات والأماكن المراد إيجارها في الصفحة الثانية:
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="bg-black/40 border border-slate-700 rounded-xl px-3 py-1.5 font-mono text-[11px] text-amber-200 max-w-xs sm:max-w-md truncate select-all">
              {externalCompanyPortalUrl}
            </div>

            <button
              type="button"
              onClick={handleCopyExternalPortalLink}
              className={`px-4 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition-all cursor-pointer shadow-sm ${
                copiedExternalLink
                  ? 'bg-emerald-600 text-white'
                  : 'bg-gradient-to-r from-orange-600 to-amber-600 hover:from-orange-500 hover:to-amber-500 text-white'
              }`}
            >
              {copiedExternalLink ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>تم نسخ اللينك الخارجي ✓</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" />
                  <span>نسخ اللينك لإرساله للشركات</span>
                </>
              )}
            </button>

            {isExternalStandalone && onBackToAdmin && currentUser && (
              <button
                type="button"
                onClick={onBackToAdmin}
                className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold cursor-pointer"
              >
                العودة للوحة الإدارة
              </button>
            )}
          </div>
        </div>
      )}

      {/* رأس بوابة الشركات */}
      <div className="bg-gradient-to-r from-[#241206] via-[#1b0d04] to-[#120702] rounded-2xl p-6 text-white shadow-xl border border-orange-900/40 relative overflow-hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5 relative z-10">
          <div className="flex items-start sm:items-center gap-4">
            <div className="bg-white p-2 rounded-xl shadow-lg border border-orange-200 shrink-0">
              <img
                src="/assets/aistudio/Picture1_1deccf98.png"
                alt="طاي جروب - د/ أسامة الطيبي"
                className="h-14 w-auto max-w-[70px] object-contain"
              />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-1.5">
                <span className="bg-orange-600/30 text-orange-200 text-xs font-semibold px-2.5 py-0.5 rounded border border-orange-500/40">
                  بوابة تسجيل الشركات وحجز الواجهات والمساحات الإعلانية
                </span>
                <span className="text-xs text-orange-200/80">· مجموعة صيدليات طاي جروب (د/ أسامة الطيبي)</span>
              </div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
                {activePage === 1
                  ? 'الصفحة الأولى: تسجيل بيانات الشركة والإيميلات المعتمدة'
                  : 'الصفحة الثانية: اختيار الفروع والكلاسات وتحديد الواجهات والأماكن للإيجار'}
              </h1>
              <p className="text-xs sm:text-sm text-orange-200/80 mt-1 max-w-2xl leading-relaxed">
                {activePage === 1
                  ? 'يرجى استكمال البيانات الرسمية للشركة، اسم المسئول، رقم التليفون، والإيميلات المعتمدة للمراسلات والعقود للانتقال لصفحة اختيار الفروع والكلاسات والواجهات.'
                  : 'اختر كلاس الفروع (Class A+, Class A, Class B, Class C)، وحدد الفروع ونوع الواجهات أو الأماكن الإعلانية المراد إيجارها ثم اضغط إرسال.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <div className="bg-orange-950/60 backdrop-blur-sm px-4 py-3 rounded-xl border border-orange-800/40 text-center">
              <span className="text-[11px] text-orange-200 block">الفروع الشاغرة للحجز</span>
              <span className="text-2xl font-extrabold font-mono text-amber-400 tabular-nums">
                {uncontractedBranches.length} فرعاً
              </span>
              <span className="text-[10px] text-emerald-300 block mt-0.5 font-bold">
                موزعة على {classOptionsWithCounts.length} كلاسات معتمدة
              </span>
            </div>
          </div>
        </div>

        {/* مؤشر الصفحتين (الصفحة الأولى -> الصفحة الثانية) */}
        {!submittedReceipt && (
          <div className="mt-6 pt-5 border-t border-white/10 grid grid-cols-1 sm:grid-cols-2 gap-3 relative z-10">
            <button
              type="button"
              onClick={() => setActivePage(1)}
              className={`p-3.5 rounded-xl border text-right transition-all flex items-center gap-3 cursor-pointer ${
                activePage === 1
                  ? 'bg-gradient-to-l from-orange-600 to-amber-600 border-amber-300 text-white shadow-lg'
                  : 'bg-white/5 border-white/15 text-orange-100 hover:bg-white/10'
              }`}
            >
              <div
                className={`w-9 h-9 rounded-xl font-mono font-extrabold text-sm flex items-center justify-center shrink-0 ${
                  activePage === 1
                    ? 'bg-white text-orange-900'
                    : companyName && contactPerson && phone
                    ? 'bg-emerald-500 text-white'
                    : 'bg-white/10 text-white'
                }`}
              >
                {companyName && contactPerson && phone && activePage === 2 ? (
                  <Check className="w-5 h-5" />
                ) : (
                  '1'
                )}
              </div>
              <div className="min-w-0 flex-1">
                <span className="text-[11px] font-bold opacity-85 block">الصفحة الأولى</span>
                <strong className="text-xs sm:text-sm font-extrabold block truncate">
                  تسجيل بيانات الشركة والإيميلات المعتمدة
                </strong>
                {companyName && (
                  <span className="text-[11px] text-amber-200 block truncate mt-0.5">
                    ✓ {companyName} ({contactPerson || 'المسئول'})
                  </span>
                )}
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                if (!companyName.trim() || !contactPerson.trim() || !phone.trim()) {
                  setPage1Error('يرجى استكمال بيانات الشركة في الصفحة الأولى قبل الانتقال للصفحة الثانية');
                  setActivePage(1);
                  return;
                }
                setActivePage(2);
              }}
              className={`p-3.5 rounded-xl border text-right transition-all flex items-center gap-3 cursor-pointer ${
                activePage === 2
                  ? 'bg-gradient-to-l from-orange-600 to-amber-600 border-amber-300 text-white shadow-lg'
                  : 'bg-white/5 border-white/15 text-orange-100 hover:bg-white/10'
              }`}
            >
              <div
                className={`w-9 h-9 rounded-xl font-mono font-extrabold text-sm flex items-center justify-center shrink-0 ${
                  activePage === 2 ? 'bg-white text-orange-900' : 'bg-white/10 text-white'
                }`}
              >
                2
              </div>
              <div className="min-w-0 flex-1">
                <span className="text-[11px] font-bold opacity-85 block">الصفحة التالية</span>
                <strong className="text-xs sm:text-sm font-extrabold block truncate">
                  اختيار الفروع والكلاسات وتحديد الواجهات والأماكن وإرسال
                </strong>
                <span className="text-[11px] text-amber-200 block truncate mt-0.5">
                  {selectedBranchIds.length} فرع محدد · {selectedSpaceTitles.length} نوع مساحة/واجهة
                </span>
              </div>
            </button>
          </div>
        )}
      </div>

      {/* ============================================================================ */}
      {/* شاشة تأكيد استلام الطلب بعد الإرسال */}
      {/* ============================================================================ */}
      {submittedReceipt ? (
        <div className="bg-white border border-emerald-200 rounded-2xl p-6 sm:p-8 space-y-6 shadow-md">
          <div className="text-center space-y-2">
            <div className="w-16 h-16 bg-emerald-100 text-emerald-700 rounded-2xl flex items-center justify-center mx-auto shadow-xs">
              <CheckCircle2 className="w-9 h-9" />
            </div>
            <span className="inline-block bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-extrabold px-3 py-1 rounded-full">
              تم تسجيل بيانات الشركة وإرسال طلب الإيجار بنجاح
            </span>
            <h2 className="text-xl font-extrabold text-slate-900">
              إيصال استلام طلب حجز وإيجار المساحات الإعلانية
            </h2>
            <p className="text-xs text-slate-600 max-w-xl mx-auto">
              تم حفظ بيانات شركة <strong>{submittedReceipt.companyName}</strong> والإيميلات المعتمدة، وإرسال طلب إيجار الواجهات والأماكن المختارة إلى إدارة التسويق والإدارة العليا للاعتماد.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            {/* تفاصيل الشركة المسجلة في الصفحة الأولى */}
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-2.5">
              <h3 className="font-extrabold text-slate-900 text-sm flex items-center gap-2 pb-2 border-b border-slate-200">
                <Building2 className="w-4 h-4 text-orange-600" />
                <span>1. بيانات الشركة المسجلة</span>
              </h3>
              <div className="flex justify-between">
                <span className="text-slate-500">رقم الطلب المرجعي:</span>
                <strong className="font-mono text-orange-800 font-extrabold">
                  {submittedReceipt.requestNumber}
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">اسم الشركة:</span>
                <strong className="text-slate-900">{submittedReceipt.companyName}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">اسم المسئول:</span>
                <strong className="text-slate-900">{submittedReceipt.contactPerson}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">رقم التليفون:</span>
                <strong className="font-mono text-slate-900">{submittedReceipt.phone}</strong>
              </div>
              <div className="pt-1 border-t border-slate-200/70">
                <span className="text-slate-500 block mb-1">الإيميلات المعتمدة المسجلة:</span>
                <div className="flex flex-wrap gap-1.5">
                  {submittedReceipt.approvedEmails.map((em, i) => (
                    <span
                      key={i}
                      className="px-2.5 py-1 rounded-lg bg-white border border-orange-200 text-orange-950 font-mono text-[11px] font-bold"
                    >
                      {em}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* تفاصيل الواجهات والفروع والكلاسات المختارة في الصفحة الثانية */}
            <div className="bg-orange-50/50 border border-orange-200 rounded-2xl p-4 space-y-2.5">
              <h3 className="font-extrabold text-slate-900 text-sm flex items-center gap-2 pb-2 border-b border-orange-200">
                <Store className="w-4 h-4 text-orange-600" />
                <span>2. الواجهات والأماكن والفروع المختارة للإيجار</span>
              </h3>
              <div>
                <span className="text-slate-500 block mb-1">الواجهات والأماكن المطلوب إيجارها:</span>
                <div className="flex flex-wrap gap-1.5">
                  {submittedReceipt.selectedSpaceTitles.map((sp, i) => (
                    <span
                      key={i}
                      className="px-2.5 py-1 rounded-lg bg-orange-600 text-white text-[11px] font-bold"
                    >
                      {sp}
                    </span>
                  ))}
                </div>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">فترة الإيجار المطلوبة:</span>
                <strong className="font-mono text-slate-900">
                  من {submittedReceipt.startDate} إلى {submittedReceipt.endDate} ({submittedReceipt.durationDays} يوم)
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">إجمالي الفروع المختارة:</span>
                <strong className="font-mono text-slate-900">
                  {submittedReceipt.selectedBranches.length} فرع ({submittedReceipt.contractsCreatedCount} طلب مساحة)
                </strong>
              </div>
              <div className="flex justify-between pt-2 border-t border-orange-200">
                <span className="text-slate-700 font-bold">القيمة الإيجارية التقديرية:</span>
                <strong className="font-mono text-emerald-800 font-extrabold text-base">
                  {submittedReceipt.totalEstimatedValue.toLocaleString('ar-EG')} ج.م
                </strong>
              </div>
            </div>
          </div>

          {/* قائمة الفروع والكلاسات المحددة في الطلب */}
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-2 text-xs">
            <h4 className="font-extrabold text-slate-800">
              بيان الفروع والكلاسات التي تم إرسال طلب الإيجار لها ({submittedReceipt.selectedBranches.length} فرع):
            </h4>
            <div className="flex flex-wrap gap-2 max-h-40 overflow-y-auto">
              {submittedReceipt.selectedBranches.map(b => (
                <span
                  key={b.id}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-800 font-bold"
                >
                  <span className="font-mono text-orange-700">{b.code}</span>
                  <span>{b.name}</span>
                  <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 font-mono text-[10px]">
                    {b.classTier}
                  </span>
                </span>
              ))}
            </div>
          </div>

          <div className="flex justify-center pt-2">
            <button
              type="button"
              onClick={() => {
                setSubmittedReceipt(null);
                setActivePage(1);
              }}
              className="px-6 py-3 text-xs font-extrabold text-white bg-slate-900 hover:bg-slate-800 rounded-xl transition-colors cursor-pointer shadow-sm"
            >
              تسجيل طلب حجز وإيجار جديد
            </button>
          </div>
        </div>
      ) : activePage === 1 ? (
        /* ============================================================================ */
        /* الصفحة الأولى: تسجيل بيانات الشركة (اسم الشركة، اسم المسئول، التليفون، الإيميلات المعتمدة) */
        /* ============================================================================ */
        <form
          onSubmit={handleProceedToPage2}
          className="bg-white rounded-2xl border border-orange-200/80 shadow-sm overflow-hidden"
        >
          <div className="p-5 sm:p-6 bg-gradient-to-l from-orange-50 via-amber-50/40 to-white border-b border-orange-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-orange-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                <Building2 className="w-6 h-6" />
              </div>
              <div>
                <span className="text-[11px] font-extrabold text-orange-700 bg-orange-100 px-2.5 py-0.5 rounded-md">
                  الخطوة 1 من 2 · الصفحة الأولى
                </span>
                <h2 className="text-base sm:text-lg font-extrabold text-slate-900 mt-1">
                  تسجيل بيانات الشركة والمسئول والإيميلات المعتمدة
                </h2>
                <p className="text-xs text-slate-500">
                  أدخل بيانات الشركة الرسمية المعتمدة للمراسلات والتعاقدات ثم انتقل للصفحة التالية لاختيار الفروع والكلاسات والواجهات
                </p>
              </div>
            </div>

            {/* اختيار سريع في حال كانت الشركة مسجلة مسبقاً */}
            {companies.length > 0 && (
              <div className="text-xs">
                <label className="text-[11px] font-bold text-slate-600 block mb-1">
                  شركة مسجلة مسبقاً؟ (تعبئة سريعة اختيارية):
                </label>
                <select
                  defaultValue=""
                  onChange={e => handleSelectExistingCompany(e.target.value)}
                  className="border border-orange-200 bg-white rounded-xl px-3 py-2 text-xs font-bold text-slate-800 focus:outline-none focus:border-orange-500"
                >
                  <option value="">-- اختر شركة لتعبئة بياناتها أو اكتب شركة جديدة --</option>
                  {companies.map(c => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.contactPerson})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="p-5 sm:p-6 space-y-6">
            {page1Error && (
              <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-bold flex items-center gap-2">
                <Ban className="w-4 h-4 text-red-600 shrink-0" />
                <span>{page1Error}</span>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
              {/* 1. اسم الشركة */}
              <div>
                <label className="font-extrabold text-slate-800 block mb-1.5 flex items-center gap-1.5">
                  <Building2 className="w-4 h-4 text-orange-600" />
                  <span>اسم الشركة أو الوكالة الإعلانية *</span>
                </label>
                <input
                  type="text"
                  value={companyName}
                  onChange={e => {
                    setCompanyName(e.target.value);
                    if (page1Error) setPage1Error(null);
                  }}
                  placeholder="مثال: شركة إيفا فارما / لوريال / سانوفي..."
                  className="w-full border border-slate-300 focus:border-orange-600 rounded-xl px-3.5 py-2.5 text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500/20"
                  required
                />
              </div>

              {/* تصنيف نشاط الشركة */}
              <div>
                <label className="font-extrabold text-slate-800 block mb-1.5 flex items-center gap-1.5">
                  <Layers className="w-4 h-4 text-orange-600" />
                  <span>قطاع / تصنيف الشركة</span>
                </label>
                <select
                  value={brandCategory}
                  onChange={e => setBrandCategory(e.target.value)}
                  className="w-full border border-slate-300 focus:border-orange-600 rounded-xl px-3.5 py-2.5 text-sm font-bold text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-orange-500/20"
                >
                  <option value="مستحضرات تجميل وعناية">مستحضرات تجميل وعناية بالبشرة والشعر</option>
                  <option value="أدوية علاجية ومكملات">أدوية علاجية ومكملات غذائية</option>
                  <option value="رعاية الأم والطفل">مستلزمات ورعاية الأم والطفل</option>
                  <option value="أجهزة طبية وتشخيصية">أجهزة طبية وتشخيصية</option>
                  <option value="وكالة دعاية وإعلان">وكالة دعاية وإعلان وتسويق</option>
                </select>
              </div>

              {/* 2. اسم المسئول */}
              <div>
                <label className="font-extrabold text-slate-800 block mb-1.5 flex items-center gap-1.5">
                  <User className="w-4 h-4 text-orange-600" />
                  <span>اسم المسئول (مسئول التعاقدات / التسويق) *</span>
                </label>
                <input
                  type="text"
                  value={contactPerson}
                  onChange={e => {
                    setContactPerson(e.target.value);
                    if (page1Error) setPage1Error(null);
                  }}
                  placeholder="الاسم الثلاثي للمسئول المفوض بالتعاقد"
                  className="w-full border border-slate-300 focus:border-orange-600 rounded-xl px-3.5 py-2.5 text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500/20"
                  required
                />
              </div>

              {/* 3. رقم التليفون */}
              <div>
                <label className="font-extrabold text-slate-800 block mb-1.5 flex items-center gap-1.5">
                  <Phone className="w-4 h-4 text-orange-600" />
                  <span>رقم التليفون / الموبايل المعتمد للتواصل *</span>
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={e => {
                    setPhone(e.target.value);
                    if (page1Error) setPage1Error(null);
                  }}
                  placeholder="010XXXXXXXX"
                  className="w-full border border-slate-300 focus:border-orange-600 rounded-xl px-3.5 py-2.5 text-sm font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500/20"
                  required
                />
              </div>
            </div>

            {/* 4. الإيميلات المعتمدة للشركة (إمكانية إضافة إيميل واحد أو عدة إيميلات معتمدة) */}
            <div className="p-4 sm:p-5 rounded-2xl bg-orange-50/60 border border-orange-200/80 space-y-3.5 text-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <label className="font-extrabold text-slate-900 text-sm flex items-center gap-1.5">
                    <Mail className="w-4 h-4 text-orange-600" />
                    <span>الإيميلات المعتمدة للشركة (Approved Corporate Emails) *</span>
                  </label>
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    أدخل البريد الإلكتروني الرسمي المعتمد للشركة، ويمكنك إضافة أكثر من إيميل معتمد (مثل إيميل مدير التسويق، المشتريات، والحسابات)
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleAddApprovedEmailField}
                  className="px-3.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs flex items-center gap-1.5 self-start sm:self-auto cursor-pointer shadow-xs"
                >
                  <Plus className="w-4 h-4" />
                  <span>إضافة إيميل معتمد آخر</span>
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {approvedEmails.map((em, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-bold bg-orange-100 text-orange-800 px-1.5 py-0.5 rounded">
                        {idx === 0 ? 'رئيسي' : `إيميل ${idx + 1}`}
                      </span>
                      <input
                        type="email"
                        value={em}
                        onChange={e => {
                          handleEmailChange(idx, e.target.value);
                          if (page1Error) setPage1Error(null);
                        }}
                        placeholder={
                          idx === 0
                            ? 'marketing@company.com (الإيميل المعتمد الرئيسي)'
                            : 'contracts@company.com (إيميل معتمد إضافي)'
                        }
                        className="w-full border border-orange-300 bg-white focus:border-orange-600 rounded-xl pr-16 pl-3 py-2.5 text-xs font-mono font-bold text-slate-900 focus:outline-none"
                        required={idx === 0}
                      />
                    </div>
                    {approvedEmails.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveApprovedEmailField(idx)}
                        className="p-2.5 rounded-xl bg-white border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
                        title="حذف هذا الإيميل"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* زر الانتقال إلى الصفحة التالية */}
            <div className="pt-2 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-slate-500 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>
                  بمجرد الانتقال للصفحة التالية يمكنك اختيار الكلاسات والفروع وتحديد الواجهات والأماكن المراد إيجارها
                </span>
              </div>

              <button
                type="submit"
                className="px-6 py-3.5 rounded-xl bg-gradient-to-r from-orange-700 via-orange-600 to-amber-600 hover:from-orange-800 hover:to-amber-700 text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg shadow-orange-950/20 cursor-pointer transition-all"
              >
                <span>التالي: اختيار الفروع والكلاسات وتحديد الواجهات والأماكن</span>
                <ArrowLeft className="w-4 h-4" />
              </button>
            </div>
          </div>
        </form>
      ) : (
        /* ============================================================================ */
        /* الصفحة الثانية: اختيار الفروع والكلاسات لتحديد الواجهات والأماكن المراد إيجارها وإرسال */
        /* ============================================================================ */
        <form onSubmit={handleSubmitRentalRequest} className="space-y-6">
          {/* شريط ملخص بيانات الشركة المسجلة في الصفحة الأولى مع زر تعديل */}
          <div className="bg-white rounded-2xl border border-emerald-200 p-4 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0 font-bold">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-bold text-emerald-700">بيانات الشركة المسجلة:</span>
                  <strong className="text-sm font-extrabold text-slate-900">{companyName}</strong>
                  <span className="text-slate-400">|</span>
                  <span className="text-slate-700 font-semibold">المسئول: {contactPerson}</span>
                  <span className="text-slate-400">|</span>
                  <span className="font-mono font-bold text-slate-800">{phone}</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 mt-1">
                  <span className="text-[11px] text-slate-500">الإيميلات المعتمدة:</span>
                  {approvedEmails
                    .filter(e => e.trim())
                    .map((em, idx) => (
                      <span
                        key={idx}
                        className="px-2 py-0.5 rounded bg-orange-50 border border-orange-200 text-orange-900 font-mono text-[10px] font-bold"
                      >
                        {em}
                      </span>
                    ))}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setActivePage(1)}
              className="px-3.5 py-2 rounded-xl border border-slate-300 hover:bg-slate-100 text-slate-700 font-bold text-xs flex items-center gap-1.5 self-start md:self-auto cursor-pointer"
            >
              <ArrowRight className="w-3.5 h-3.5" />
              <span>تعديل بيانات الشركة (الصفحة الأولى)</span>
            </button>
          </div>

          {/* القسم (أ): تحديد الواجهات والأماكن المراد إيجارها */}
          <div className="bg-white rounded-2xl border border-orange-200/80 p-5 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-orange-100 text-orange-700 flex items-center justify-center shrink-0">
                  <Store className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
                    1. تحديد الواجهات والأماكن الإعلانية المراد إيجارها
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    يمكنك اختيار نوع واحد أو أكثر من الواجهات والأماكن الإعلانية المتاحة ليتم حجزها في الفروع المختارة
                  </p>
                </div>
              </div>

              <span className="text-xs font-extrabold text-orange-800 bg-orange-50 border border-orange-200 px-3 py-1 rounded-xl self-start sm:self-auto">
                تم تحديد ({selectedSpaceTitles.length}) نوع واجهة / مكان
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {spaceOptions.map(opt => {
                const isSelected = selectedSpaceTitles.includes(opt.title);
                return (
                  <div
                    key={opt.id}
                    onClick={() => toggleSpaceTypeSelection(opt.title)}
                    className={`p-3.5 rounded-xl border text-right cursor-pointer transition-all flex flex-col justify-between ${
                      isSelected
                        ? 'border-orange-600 bg-orange-50/60 ring-2 ring-orange-500/30 shadow-xs'
                        : 'border-slate-200 bg-white hover:border-orange-300'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <div className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => {}}
                            className="rounded text-orange-600 focus:ring-0 w-4 h-4"
                          />
                          <span className="text-xs font-extrabold text-slate-900">
                            {opt.shortName}
                          </span>
                        </div>
                        <span className="font-mono font-extrabold text-emerald-800 text-xs">
                          {opt.rate.toLocaleString('ar-EG')} ج.م
                        </span>
                      </div>
                      <p className="text-[11px] font-bold text-slate-700">{opt.title}</p>
                      <p className="text-[11px] text-slate-500 mt-1 line-clamp-2">{opt.description}</p>
                      {opt.slotType && (
                        <div className="mt-2 pt-1.5 border-t border-slate-100/80 flex flex-wrap gap-1">
                          {(['Class A+', 'Class A', 'Class B', 'Class C'] as const).map(cls => {
                            const clsPrice = getSpacePriceForClass(opt.slotType!, cls);
                            return (
                              <span
                                key={cls}
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200/70 text-[10px] font-mono text-orange-950"
                              >
                                <strong className="text-orange-700">{cls}:</strong>
                                <span>{clsPrice.toLocaleString('ar-EG')}</span>
                              </span>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px]">
                      <span className="text-slate-500 font-mono">الأبعاد: {opt.dimensions}</span>
                      <span className={`font-bold ${isSelected ? 'text-orange-700' : 'text-slate-400'}`}>
                        {isSelected ? '✓ محدد للإيجار' : 'انقر للتحديد'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* القسم (ب): اختيار الكلاسات (Classes) والفروع (Branches) وتحديد الفترة */}
          <div className="bg-white rounded-2xl border border-orange-200/80 p-5 shadow-xs space-y-5">
            {/* شريط تحديد سنة الحجز وفترة الإيجار */}
            <div className="space-y-3 pb-4 border-b border-slate-100">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
                    <Calendar className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900">
                      2. تحديد سنة وفترة الإيجار واختيار الكلاسات والفروع
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      اختر سنة الحجز (مثل 2026 أو 2027) وتاريخ بداية ونهاية الحملة، ثم اختر الكلاسات والفروع المطلوبة
                    </p>
                  </div>
                </div>

                {/* اختيار سريع لسنة الحجز */}
                <div className="flex flex-wrap items-center gap-1.5 bg-amber-50/90 border border-amber-300 rounded-xl px-3 py-2">
                  <span className="text-xs font-extrabold text-amber-950 ml-1">سنة الحجز:</span>
                  {[2026, 2027, 2028, 2029, 2030].map(yr => {
                    const activeYr = Number((startDate || '').split('-')[0]) || 2026;
                    return (
                      <button
                        key={yr}
                        type="button"
                        onClick={() => applyPortalBookingYear(yr)}
                        className={`px-3 py-1 rounded-lg font-mono font-extrabold text-xs transition-all cursor-pointer ${
                          activeYr === yr
                            ? 'bg-orange-700 text-white shadow-xs'
                            : 'bg-white text-slate-800 border border-amber-300 hover:bg-amber-100'
                        }`}
                      >
                        {yr}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
                <div>
                  <label className="text-[11px] font-bold text-slate-700 block mb-1">من تاريخ:</label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={e => handleStartDateChange(e.target.value)}
                    className="w-full border border-orange-200 rounded-xl px-3 py-1.5 text-xs font-mono font-bold text-slate-900 bg-orange-50/30"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-700 block mb-1">إلى تاريخ:</label>
                  <input
                    type="date"
                    value={endDate}
                    min={startDate}
                    onChange={e => handleEndDateChange(e.target.value)}
                    className="w-full border border-orange-200 rounded-xl px-3 py-1.5 text-xs font-mono font-bold text-slate-900 bg-orange-50/30"
                  />
                </div>
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-1.5 text-center">
                  <span className="text-[10px] text-emerald-700 font-semibold block">مدة الإيجار</span>
                  <span className="font-mono font-extrabold text-xs text-emerald-950">
                    {durationDays} يوماً ({durationMonthsEquivalent} شهر)
                  </span>
                </div>
              </div>
            </div>

            {/* اختيار الكلاسات (Classes) مع إمكانية فلترة الكلاس أو تحديد كل فروع الكلاس بنقرة واحدة */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                  <Award className="w-4 h-4 text-orange-600" />
                  <span>اختر الكلاس (Class Tier) لعرض أو تحديد فروعه:</span>
                </label>
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <span className="text-[11px] text-slate-500">مدة سريعة:</span>
                  {[
                    { label: 'شهر', days: 30 },
                    { label: '3 أشهر', days: 90 },
                    { label: '6 أشهر', days: 180 },
                    { label: 'سنة', days: 365 }
                  ].map(p => (
                    <button
                      key={p.days}
                      type="button"
                      onClick={() => applyQuickDurationDays(p.days)}
                      className={`px-2 py-0.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                        durationDays === p.days
                          ? 'bg-orange-600 text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-orange-50'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 text-xs">
                {/* بطاقة كل الكلاسات */}
                <div
                  onClick={() => setSelectedClassFilter('all')}
                  className={`p-3 rounded-xl border cursor-pointer transition-all flex flex-col justify-between ${
                    selectedClassFilter === 'all'
                      ? 'border-orange-600 bg-orange-50/70 ring-2 ring-orange-500/20'
                      : 'border-slate-200 bg-slate-50/60 hover:border-orange-300'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-extrabold text-slate-900">كل الكلاسات</span>
                    <span className="font-mono text-[11px] font-bold bg-orange-100 text-orange-900 px-2 py-0.5 rounded-full">
                      {uncontractedBranches.length} فرع
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-500 mt-1.5 block">
                    عرض جميع الفروع المتاحة في كافة الكلاسات
                  </span>
                </div>

                {/* بطاقات الكلاسات (Class A+, Class A, Class B, Class C...) */}
                {classOptionsWithCounts.map(cls => {
                  const isActiveFilter = selectedClassFilter === cls.className;
                  const allInClassSelected =
                    cls.totalVacant > 0 && cls.selectedInClass === cls.totalVacant;

                  return (
                    <div
                      key={cls.className}
                      onClick={() => setSelectedClassFilter(cls.className)}
                      className={`p-3 rounded-xl border cursor-pointer transition-all flex flex-col justify-between gap-2 ${
                        isActiveFilter
                          ? 'border-orange-600 bg-orange-50/70 ring-2 ring-orange-500/20'
                          : 'border-slate-200 bg-white hover:border-orange-300'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between">
                          <span className="font-mono font-extrabold text-slate-900 text-xs">
                            {cls.className}
                          </span>
                          <span className="font-mono text-[10px] font-bold bg-slate-100 text-slate-700 px-2 py-0.5 rounded-full">
                            {cls.totalVacant} فرع
                          </span>
                        </div>
                        {cls.selectedInClass > 0 && (
                          <span className="text-[10px] font-bold text-emerald-700 block mt-0.5">
                            ✓ محدد {cls.selectedInClass} من {cls.totalVacant}
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={e => {
                          e.stopPropagation();
                          toggleAllBranchesInClass(cls.className);
                        }}
                        className={`w-full py-1 px-2 rounded-lg text-[10px] font-extrabold transition-colors cursor-pointer ${
                          allInClassSelected
                            ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                            : 'bg-orange-100 text-orange-900 hover:bg-orange-200'
                        }`}
                      >
                        {allInClassSelected
                          ? `✓ تم تحديد كل ${cls.className}`
                          : `+ تحديد فروع ${cls.className}`}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* شريط التبديل بين قائمة الفروع ومعرض صور الأماكن الشاغرة + البحث والمحافظة */}
            <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-3 text-xs">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex items-center gap-1.5 bg-white p-1 rounded-xl border border-slate-200">
                  <button
                    type="button"
                    onClick={() => setViewMode('branches')}
                    className={`px-3.5 py-2 rounded-lg font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                      viewMode === 'branches'
                        ? 'bg-orange-600 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <ListFilter className="w-4 h-4" />
                    <span>قائمة الفروع والكلاسات ({availableBranches.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('vacant_gallery')}
                    className={`px-3.5 py-2 rounded-lg font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                      viewMode === 'vacant_gallery'
                        ? 'bg-orange-600 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <LayoutGrid className="w-4 h-4" />
                    <span>معرض صور الواجهات والأماكن الشاغرة ({allVacantSpacesWithBranch.length})</span>
                  </button>
                </div>

                {/* بحث وفلترة المحافظة */}
                <div className="flex flex-wrap items-center gap-2 flex-1 md:justify-end">
                  <div className="relative flex-1 sm:flex-initial sm:w-56">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={branchSearch}
                      onChange={e => setBranchSearch(e.target.value)}
                      placeholder="ابحث باسم الفرع أو الكود أو المنطقة..."
                      className="w-full border border-slate-300 bg-white rounded-lg pr-8 pl-2.5 py-1.5 text-xs focus:outline-none focus:border-orange-500"
                    />
                  </div>

                  <select
                    value={branchFilterGov}
                    onChange={e => setBranchFilterGov(e.target.value)}
                    className="border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white font-semibold text-slate-700"
                  >
                    <option value="all">كل المحافظات ({uncontractedBranches.length} فرع)</option>
                    <option value="الإسكندرية">
                      الإسكندرية ({uncontractedBranches.filter(b => b.governorate === 'الإسكندرية').length})
                    </option>
                    <option value="القناة">
                      القناة وبورسعيد ({uncontractedBranches.filter(b => b.governorate === 'القناة').length})
                    </option>
                    <option value="الدلتا">
                      الدلتا والبحيرة والغربية ({uncontractedBranches.filter(b => b.governorate === 'الدلتا').length})
                    </option>
                    <option value="الجيزة">
                      الجيزة وأكتوبر ({uncontractedBranches.filter(b => b.governorate === 'الجيزة').length})
                    </option>
                    <option value="القاهرة">
                      القاهرة الكبرى ({uncontractedBranches.filter(b => b.governorate === 'القاهرة').length})
                    </option>
                  </select>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-2">
                {viewMode === 'vacant_gallery' ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-bold text-slate-600 ml-1">تصفية الصور حسب نوع المكان:</span>
                    {[
                      { id: 'all', label: 'كل الواجهات والأماكن' },
                      ...spaceCategories.map(cat => ({ id: cat.name, label: cat.name }))
                    ].map(tab => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setVacantGalleryTypeFilter(tab.id)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                          vacantGalleryTypeFilter === tab.id
                            ? 'bg-orange-600 text-white'
                            : 'bg-white border border-slate-200 text-slate-700 hover:bg-orange-50'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="text-[11px] text-slate-600 font-semibold">
                    الفلتر النشط:{' '}
                    <strong className="text-orange-800">
                      {selectedClassFilter === 'all' ? 'جميع الكلاسات' : selectedClassFilter}
                    </strong>{' '}
                    · تم تحديد{' '}
                    <strong className="text-emerald-700 font-mono">{selectedBranchIds.length}</strong> فرع للإيجار
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={selectAllFilteredBranches}
                    className="px-3 py-1 text-slate-800 bg-white border border-slate-300 hover:bg-orange-50 rounded-lg font-bold cursor-pointer"
                  >
                    تحديد كل الفروع المعروضة ({availableBranches.length})
                  </button>
                  <button
                    type="button"
                    onClick={clearSelectedBranches}
                    className="px-2.5 py-1 text-slate-500 hover:text-red-600 rounded-lg cursor-pointer font-semibold"
                  >
                    إلغاء التحديد
                  </button>
                </div>
              </div>
            </div>

            {/* العرض الأول: بطاقات الفروع والكلاسات */}
            {viewMode === 'branches' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 max-h-[480px] overflow-y-auto p-1">
                {availableBranches.map(branch => {
                  const isChecked = selectedBranchIds.includes(branch.id);
                  const branchVacantSlots = getSlotsForBranch(branch).filter(s =>
                    isSlotVacantInPeriod(s, branch)
                  );
                  const chosenSlotId = selectedSlotByBranch[branch.id];
                  const chosenSlot = branchVacantSlots.find(s => s.id === chosenSlotId);

                  return (
                    <div
                      key={branch.id}
                      onClick={() => toggleBranch(branch.id)}
                      className={`p-3.5 rounded-xl border text-xs cursor-pointer transition-all flex flex-col justify-between gap-2.5 ${
                        isChecked
                          ? 'border-emerald-600 bg-emerald-50/50 ring-2 ring-emerald-500/20 shadow-xs'
                          : 'border-slate-200 bg-white hover:border-orange-300'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => {}}
                          className="mt-1 rounded text-emerald-600 focus:ring-0 w-4 h-4"
                        />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-mono font-bold text-orange-900 bg-orange-50 border border-orange-200/60 px-1.5 py-0.5 rounded text-[10px]">
                              {branch.code}
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-950 font-mono font-extrabold text-[10px]">
                              {branch.classTier}
                            </span>
                          </div>
                          <span className="font-extrabold text-slate-900 block truncate mt-1 text-xs">
                            {branch.name}
                          </span>
                          <span className="text-[11px] text-slate-500 block truncate">
                            {branch.governorate} · {branch.district}
                          </span>
                        </div>
                      </div>

                      {chosenSlot && (
                        <div className="bg-emerald-100/80 border border-emerald-300 text-emerald-950 px-2.5 py-1 rounded-lg text-[10px] font-bold flex items-center justify-between">
                          <span className="truncate">✓ مكان مخصص: {chosenSlot.slotNumberOrName}</span>
                        </div>
                      )}

                      <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                        <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                          {branchVacantSlots.length} واجهات/أماكن متاحة
                        </span>

                        <button
                          type="button"
                          onClick={e => {
                            e.stopPropagation();
                            setInspectingBranchId(branch.id);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-orange-50 hover:bg-orange-100 text-orange-800 border border-orange-200 font-bold text-[11px] flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          <Camera className="w-3.5 h-3.5 text-orange-600" />
                          <span>معاينة صور الواجهات</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* العرض الثاني: معرض صور الواجهات والأماكن الشاغرة */}
            {viewMode === 'vacant_gallery' && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 max-h-[540px] overflow-y-auto p-1">
                {allVacantSpacesWithBranch.map(({ branch, slot }) => {
                  const isBranchSelected = selectedBranchIds.includes(branch.id);
                  const isSlotSpecificallyChosen = selectedSlotByBranch[branch.id] === slot.id;

                  return (
                    <div
                      key={`${branch.id}-${slot.id}`}
                      className={`bg-white rounded-2xl border overflow-hidden shadow-xs flex flex-col justify-between transition-all ${
                        isSlotSpecificallyChosen || isBranchSelected
                          ? 'border-emerald-600 ring-2 ring-emerald-500/30'
                          : 'border-orange-100 hover:border-orange-300'
                      }`}
                    >
                      <div>
                        <div className="relative group overflow-hidden">
                          <div
                            onClick={() =>
                              setLightboxPhoto({
                                url: slot.photoUrl,
                                title: slot.slotNumberOrName,
                                category: slot.slotType,
                                branchName: `${branch.code} - ${branch.name} (${branch.classTier})`,
                                dimensions: slot.dimensions,
                                price: slot.monthlyPrice
                              })
                            }
                            className="cursor-zoom-in"
                          >
                            <PhotoRenderer
                              photoKey={slot.photoUrl}
                              title={slot.slotNumberOrName}
                              category={slot.slotType}
                              className="w-full h-44 transition-transform duration-300 group-hover:scale-102"
                            />
                          </div>

                          <div className="absolute top-2 right-2 z-10 flex items-center gap-1">
                            <span className="bg-emerald-600/95 text-white text-[10px] font-bold px-2.5 py-0.5 rounded-full shadow-xs">
                              متاح للإيجار
                            </span>
                            <span className="bg-amber-400 text-slate-950 font-mono text-[10px] font-extrabold px-2 py-0.5 rounded-full shadow-xs">
                              {branch.classTier}
                            </span>
                          </div>

                          <div className="absolute top-2 left-2 z-10">
                            <span className="bg-black/75 text-amber-300 font-mono text-[10px] font-bold px-2 py-0.5 rounded">
                              {branch.code}
                            </span>
                          </div>
                        </div>

                        <div className="p-3.5 space-y-2 text-xs">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <h4 className="font-extrabold text-slate-900 text-xs line-clamp-1">
                                {slot.slotNumberOrName}
                              </h4>
                              <p className="text-[11px] text-orange-800 font-bold mt-0.5">
                                {branch.name} ({branch.governorate} · {branch.classTier})
                              </p>
                            </div>
                            <span className="font-mono font-extrabold text-emerald-800 text-xs shrink-0">
                              {slot.monthlyPrice.toLocaleString('ar-EG')} ج.م/شهر
                            </span>
                          </div>

                          <div className="flex items-center justify-between text-[11px] text-slate-500 bg-slate-50 px-2.5 py-1.5 rounded-lg border border-slate-100">
                            <span>النوع: {slot.slotType}</span>
                            <span>الأبعاد: {slot.dimensions}</span>
                          </div>
                        </div>
                      </div>

                      <div className="p-3 pt-0">
                        <button
                          type="button"
                          onClick={() => selectVacantSlotForBooking(branch, slot)}
                          className={`w-full py-2 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                            isSlotSpecificallyChosen || isBranchSelected
                              ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                              : 'bg-orange-600 hover:bg-orange-700 text-white'
                          }`}
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>
                            {isSlotSpecificallyChosen
                              ? '✓ تم تحديد هذه الواجهة/المكان للإيجار'
                              : isBranchSelected
                              ? '✓ الفرع محدد - تخصيص هذا المكان'
                              : 'تحديد وإيجار هذا المكان'}
                          </span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* القسم (ج): مرفقات الحملة وملخص الإرسال النهائي */}
          <div className="bg-white rounded-2xl border border-orange-200/80 p-5 shadow-xs space-y-4">
            <h3 className="text-sm font-extrabold text-slate-900">
              3. مرفقات التصميم وملاحظات التعاقد (اختياري) وإرسال الطلب:
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="font-bold text-slate-700 block mb-1.5">
                  إرفاق تصميم الإعلان أو شعار الشركة (اختياري):
                </label>
                <div className="border-2 border-dashed border-slate-200 rounded-xl p-3.5 text-center hover:bg-slate-50 transition-colors">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleArtworkUpload}
                    className="hidden"
                    id="company-artwork-upload"
                  />
                  <label htmlFor="company-artwork-upload" className="cursor-pointer flex flex-col items-center">
                    {isUploadingArtwork ? (
                      <>
                        <RefreshCw className="w-5 h-5 text-orange-600 mb-1 animate-spin" />
                        <span className="font-bold text-orange-700">جاري رفع التصميم...</span>
                      </>
                    ) : (
                      <>
                        <Upload className="w-5 h-5 text-slate-400 mb-1" />
                        <span className="font-bold text-orange-700">انقر لرفع صورة التصميم أو البانر</span>
                      </>
                    )}
                  </label>
                  {uploadedArtwork && (
                    <div className="mt-2 flex items-center justify-center gap-2 text-emerald-700 font-bold">
                      <Check className="w-4 h-4" />
                      <span>تم إرفاق التصميم بنجاح</span>
                    </div>
                  )}
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1.5">
                  ملاحظات إضافية حول الواجهات أو الأماكن المطلوبة:
                </label>
                <textarea
                  value={campaignNotes}
                  onChange={e => setCampaignNotes(e.target.value)}
                  placeholder="أي تفاصيل أو اشتراطات خاصة بالواجهات أو الأرفف المراد إيجارها..."
                  rows={3}
                  className="w-full border border-slate-300 rounded-xl p-2.5 focus:outline-none focus:border-orange-500"
                />
              </div>
            </div>

            {submitError && (
              <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-bold flex items-center gap-2">
                <Ban className="w-4 h-4 text-red-600 shrink-0" />
                <span>{submitError}</span>
              </div>
            )}

            {/* شريط الملخص النهائي وزر الإرسال */}
            <div className="bg-slate-900 text-white p-4 sm:p-5 rounded-2xl flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-xs">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-amber-300 font-extrabold">ملخص طلب الإيجار:</span>
                  <span className="bg-white/10 px-2.5 py-0.5 rounded-lg font-bold">
                    الشركة: {companyName}
                  </span>
                  <span className="bg-white/10 px-2.5 py-0.5 rounded-lg font-bold">
                    {selectedBranchIds.length} فرع محدد
                  </span>
                  <span className="bg-white/10 px-2.5 py-0.5 rounded-lg font-bold">
                    {selectedSpaceTitles.length} نوع واجهة/مكان
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <span className="text-slate-300">القيمة التقديرية لإيجار المساحات المختارة:</span>
                  <strong className="font-mono font-extrabold text-lg text-emerald-400 tabular-nums">
                    {finalPrice.toLocaleString('ar-EG')} ج.م
                  </strong>
                  {discountPercent > 0 && (
                    <span className="bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded text-[10px] font-bold">
                      شامل خصم عدد الفروع {discountPercent}%
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setActivePage(1)}
                  className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold cursor-pointer"
                >
                  السابق (بيانات الشركة)
                </button>
                <button
                  type="submit"
                  disabled={selectedBranchIds.length === 0 || isUploadingArtwork || isSubmittingRequest}
                  className="px-6 py-3 rounded-xl font-extrabold text-sm text-slate-950 bg-gradient-to-r from-amber-400 via-amber-300 to-emerald-400 hover:from-amber-300 hover:to-emerald-300 disabled:opacity-50 transition-all shadow-lg flex items-center gap-2 cursor-pointer"
                >
                  {isSubmittingRequest ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>جاري إرسال الطلب...</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      <span>
                        {selectedBranchIds.length === 0
                          ? 'اختر فرعاً واحداً على الأقل للإرسال'
                          : 'إرسال طلب الإيجار والتعاقد الآن'}
                      </span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </form>
      )}

      {/* نافذة معاينة الأماكن الشاغرة وصورها لفرع محدد */}
      {inspectingBranch && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-orange-200 max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="p-4 sm:p-5 bg-gradient-to-r from-[#241206] via-[#1b0d04] to-[#120702] text-white flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <span className="bg-orange-500/30 border border-orange-400/40 text-amber-200 font-mono text-xs font-bold px-2 py-0.5 rounded">
                    {inspectingBranch.code}
                  </span>
                  <span className="bg-amber-400 text-slate-950 font-mono text-xs font-extrabold px-2 py-0.5 rounded">
                    {inspectingBranch.classTier}
                  </span>
                  <span className="text-xs text-orange-200">
                    {inspectingBranch.governorate} · {inspectingBranch.district}
                  </span>
                </div>
                <h3 className="text-base sm:text-lg font-extrabold mt-1">
                  الواجهات والأماكن الشاغرة وصورها — {inspectingBranch.name}
                </h3>
                <p className="text-[11px] text-orange-200/80 flex items-center gap-1 mt-0.5">
                  <MapPin className="w-3.5 h-3.5 text-orange-400" />
                  <span>
                    {inspectingBranch.address} · متاحة للإيجار من {startDate} إلى {endDate}
                  </span>
                </p>
              </div>

              <button
                type="button"
                onClick={() => setInspectingBranchId(null)}
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              {inspectingBranchVacantSlots.length === 0 ? (
                <div className="p-8 text-center text-slate-500 text-xs">
                  لا توجد أماكن شاغرة في هذا الفرع خلال الفترة المحددة.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {inspectingBranchVacantSlots.map(slot => {
                    const isChosen = selectedSlotByBranch[inspectingBranch.id] === slot.id;
                    return (
                      <div
                        key={slot.id}
                        className={`rounded-2xl border overflow-hidden flex flex-col justify-between ${
                          isChosen
                            ? 'border-emerald-600 ring-2 ring-emerald-500/30 bg-emerald-50/20'
                            : 'border-slate-200 bg-white'
                        }`}
                      >
                        <div>
                          <div className="relative group">
                            <PhotoRenderer
                              photoKey={slot.photoUrl}
                              title={slot.slotNumberOrName}
                              category={slot.slotType}
                              className="w-full h-48"
                            />
                            <span className="absolute top-2 right-2 bg-emerald-600 text-white text-[10px] font-bold px-2.5 py-0.5 rounded-full">
                              مكان شاغر
                            </span>
                          </div>

                          <div className="p-3.5 space-y-1.5 text-xs">
                            <div className="flex items-center justify-between">
                              <strong className="text-slate-900 font-bold">{slot.slotNumberOrName}</strong>
                              <span className="font-mono font-extrabold text-emerald-800">
                                {slot.monthlyPrice.toLocaleString('ar-EG')} ج.م / شهر
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500">
                              النوع: {slot.slotType} · الأبعاد: {slot.dimensions}
                            </p>
                            {slot.notes && <p className="text-[11px] text-slate-600">{slot.notes}</p>}
                          </div>
                        </div>

                        <div className="p-3.5 pt-0">
                          <button
                            type="button"
                            onClick={() => {
                              selectVacantSlotForBooking(inspectingBranch, slot);
                              setInspectingBranchId(null);
                            }}
                            className="w-full py-2 rounded-xl bg-gradient-to-r from-orange-600 to-amber-600 hover:from-orange-700 hover:to-amber-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            <span>تحديد وإيجار هذه الواجهة / المكان</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="p-4 border-t border-slate-100 bg-slate-50 flex items-center justify-between text-xs">
              <span className="text-slate-600">
                إجمالي الأماكن الشاغرة في هذا الفرع: <strong>{inspectingBranchVacantSlots.length} مساحات</strong>
              </span>
              <button
                type="button"
                onClick={() => setInspectingBranchId(null)}
                className="px-4 py-1.5 rounded-xl bg-slate-900 text-white font-bold cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* نافذة تكبير الصورة (Lightbox) */}
      {lightboxPhoto && (
        <div
          onClick={() => setLightboxPhoto(null)}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={e => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-3xl w-full overflow-hidden shadow-2xl border border-orange-200"
          >
            <div className="p-4 bg-slate-900 text-white flex items-center justify-between">
              <div>
                <h4 className="font-bold text-sm">{lightboxPhoto.title}</h4>
                <p className="text-xs text-orange-300 mt-0.5">
                  {lightboxPhoto.branchName} · {lightboxPhoto.category} · الأبعاد: {lightboxPhoto.dimensions}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLightboxPhoto(null)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 bg-slate-950">
              <PhotoRenderer
                photoKey={lightboxPhoto.url}
                title={lightboxPhoto.title}
                category={lightboxPhoto.category}
                className="w-full h-[380px] sm:h-[440px] rounded-xl"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
