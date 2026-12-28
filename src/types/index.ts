export type Governorate = 
  | 'القاهرة'
  | 'الجيزة'
  | 'الإسكندرية'
  | 'الدلتا'
  | 'القناة'
  | 'البحر الأحمر'
  | 'الصعيد';

export type BranchClass = 'Class A+' | 'Class A' | 'Class B' | 'Class C' | string;

export interface Branch {
  id: string;
  code: string;
  name: string;
  governorate: Governorate;
  district: string;
  address: string;
  classTier: BranchClass;
  facadeType: 'واجهة زجاجية عريضة' | 'واجهة ركنية مزدوجة' | 'واجهة رئيسية كلاسيك';
  totalShelves: number;
  digitalScreens: number;
  managerName: string;
  phone: string;
  footfallRating: number; // 1-5
  hasOutdoorSpace: boolean;
  licenseNumber?: string;
  glnCode?: string;
  pharmacistInCharge?: string;
  branchEmail?: string;
  ownerEmail?: string;
  edaManagerEmail?: string;
  status?: 'active' | 'under_renovation' | 'closed' | string;
  latitude?: number;
  longitude?: number;
  locationUrl?: string;
  categoryCounts?: Record<string, number>; // عدد المساحات المتاحة بالفرع لكل نوع/كاتجري مضاف
}

export type SpaceCategory = 
  | 'facade_window'      // واجهة زجاجية رئيسية
  | 'facade_lightbox'    // شاشة ضوئية على الواجهة
  | 'shelf_eye_level'    // رف مستوى النظر
  | 'shelf_gondola'      // رأس استاند جندولا
  | 'pos_counter'        // استاند كاشير
  | 'outdoor_booth';     // مساحة بروموتر خارجية

export interface AdSpace {
  id: string;
  branchId: string;
  category: SpaceCategory;
  categoryNameAr: string;
  codeName: string;
  dimensions: string;
  monthlyRate: number;
  status: 'available' | 'booked' | 'maintenance';
}

export type CompanyBrandCategory = 
  | 'مستحضرات تجميل وعناية' 
  | 'أدوية علاجية ومكملات' 
  | 'رعاية الأم والطفل' 
  | 'أجهزة طبية وتشخيصية'
  | string;

export interface PartnerCompany {
  id: string;
  name: string;
  brandCategory: CompanyBrandCategory;
  contactPerson: string;
  phone: string;
  email: string;
  approvedEmails?: string[];
  activeContracts: number;
  logoColor: string;
  notes?: string;
}

export interface SpaceBooking {
  id: string;
  contractNumber: string;
  companyId: string;
  companyName: string;
  branchId: string;
  branchName: string;
  spaceId: string;
  spaceType: string;
  startDate: string;
  endDate: string;
  agreedPrice: number;
  status: 'pending_approval' | 'preliminary_approved' | 'confirmed' | 'active' | 'completed' | 'cancelled';
  bookingSource: 'company_portal' | 'marketing_office';
  artworkUrl?: string;
  livePhotoProofUrl?: string;
  notes?: string;
  createdAt: string;
  preliminaryApprovedBy?: string;
  preliminaryApprovedAt?: string;
  finalApprovedBy?: string;
  finalApprovedAt?: string;
}

export type WeekDay = 
  | 'السبت'
  | 'الأحد'
  | 'الإثنين'
  | 'الثلاثاء'
  | 'الأربعاء'
  | 'الخميس'
  | 'الجمعة';

export interface PromoterMonthlyEvaluation {
  month: number; // 1 to 12
  scheduledDays: number;
  attendedDays: number;
  attendanceCommitment: number; // 0-100%
  salesStyleScore: number; // 0-100%
  salesStyleRating: 'ممتاز' | 'جيد جداً' | 'جيد' | 'يحتاج تطوير';
  salesStyleNotes: string;
  targetSales: number;
  actualSales: number;
  evaluationStatus: 'evaluated' | 'in_progress' | 'pending';
}

export interface PermanentPromoterSchedule {
  id: string;
  year: number;
  companyId: string;
  companyName: string;
  branchId: string;
  branchName: string;
  promoterName: string;
  promoterPhone: string;
  productLine: string;
  assignedDays: WeekDay[];
  shiftHours: string;
  monthlyTargetSales: number;
  status: 'active' | 'paused' | 'ended';
  lastAnnualUpdate: string;
  notes?: string;
  monthlyEvaluations: Record<number, PromoterMonthlyEvaluation>;
}

export interface OutdoorEventExpense {
  id: string;
  type: 'بدلات' | 'إيجار بوث' | 'انتقالات' | 'تجهيزات ودعاية' | 'أخرى' | string;
  statement: string; // البيان
  amount: number;    // المبلغ
}

export interface OutdoorEventOtherRevenue {
  id: string;
  statement: string; // البيان
  amount: number;    // المبلغ
}

export interface OutdoorEventItem {
  id: string;
  name: string;            // اسم الصنف الموجود
  quantityOrNotes?: string; // الكمية أو الوصف
}

export interface MarketingEvent {
  id: string;
  title: string;
  scope: 'internal_branch' | 'outdoor_campaign';
  eventType?: 'indoor_campaign' | 'permanent_promoter' | 'outdoor_convoy';
  branchId: string;
  branchName: string;
  branchIds?: string[];
  branchNames?: string[];
  companyId: string;
  companyName: string;
  startDate: string;
  endDate: string;
  promoterCount: number;
  targetSalesRevenue: number;
  actualSalesRevenue: number;
  status: 'scheduled' | 'live_in_progress' | 'completed' | 'postponed';
  notes: string;
  promoters: EventPromoter[];
  // حقول خاصة بإيفينتات Indoor التي تُحجز ابتداءً من يوم 22 من الشهر السابق وتتضمن عروض وحملات ترويجية
  bookingSubmittedDate?: string;
  targetMonth?: number; // 1 to 12
  isBookedFromDay22Rule?: boolean;
  promotionalOfferTitle?: string;
  discountPercentage?: number;
  campaignType?: string;
  // حقول خاصة بالإيفينتات الخارجية (Outdoor): فرع البيع، المصاريف، الإيرادات الأخرى، الأصناف الموجودة، ونسبة إجمالي الربح
  sellingBranchType?: 'main' | 'event' | 'branch';
  sellingBranchId?: string;
  sellingBranchName?: string;
  expenses?: OutdoorEventExpense[];
  otherRevenues?: OutdoorEventOtherRevenue[];
  availableItems?: OutdoorEventItem[];
  availableItemsSummary?: string;
  grossProfitPercentage?: number;
  // رقم الطلب المرجعي ومتابعة حالة الرد للطلبات الواردة من اللينك الخارجي
  requestNumber?: string;
  requesterName?: string;
  requesterPhone?: string;
  requesterEmail?: string;
  // دورة الاعتماد المكونة من مرحلتين (مدير التسويق ثم الإدارة العليا) والرد الرسمي على الطلب
  approvalStatus?: 'pending_approval' | 'preliminary_approved' | 'approved' | 'rejected';
  preliminaryApprovedBy?: string;
  preliminaryApprovedAt?: string;
  finalApprovedBy?: string;
  finalApprovedAt?: string;
  adminResponseNote?: string;
  adminRespondedBy?: string;
  adminRespondedAt?: string;
  auditLog?: EventAuditLogEntry[];
}

export interface EventAuditLogEntry {
  id: string;
  action: 'created' | 'preliminary_approved' | 'approved' | 'rejected' | 'replied' | 'status_changed' | 'updated';
  actorName: string;
  actorRole?: string;
  fromStatus?: string;
  toStatus?: string;
  note?: string;
  timestamp: string;
}

export interface EventPromoter {
  id: string;
  name: string;
  phone: string;
  checkInTime?: string;
  checkOutTime?: string;
  status: 'present' | 'scheduled' | 'absent';
  salesAchieved: number;
  notes?: string;
  lastAttendanceDate?: string;
}


export type InspectionCategory = 
  | 'tools'                     // أدوات وتجهيزات صيدلية
  | 'eda_regulations'          // اشتراطات هيئة الدواء المصرية
  | 'dispensing_instructions'   // تعليمات وضوابط صرف بعض الأدوية
  | 'essential_tools'          // توافق رجعي للأدوات
  | 'storage_and_cold_chain'  // توافق رجعي
  | 'regulatory_registers'     // توافق رجعي
  | 'hygiene_and_organization';// توافق رجعي

export type InspectionCategoryKey = InspectionCategory | string;

export interface InspectionTemplateItem {
  id: string;
  category: 'tools' | 'eda_regulations' | 'dispensing_instructions';
  categoryTitle: string;
  itemDescription: string;
  isMandatory: boolean;
  guidanceNotes?: string;
  referenceStandard?: string;
  displayOrder?: number;
}

export interface InspectionChecklistItem {
  id: string;
  category: InspectionCategory;
  categoryTitle: string;
  itemDescription: string;
  isCompliant: boolean;
  isMandatory: boolean;
  notes?: string;
  photoUrl?: string;
  guidanceNotes?: string;
  referenceStandard?: string;
}

export interface PharmacyInspection {
  id: string;
  branchId: string;
  branchName: string;
  branchCode: string;
  auditorName: string;
  inspectionDate: string;
  inspectionType: 'دوري شهري' | 'تفتيش مفاجئ' | 'جاهزية التفتيش الصيدلي' | 'متابعة ملاحظات';
  totalItems: number;
  compliantItems: number;
  scorePercentage: number;
  status: 'compliant' | 'minor_remarks' | 'critical_warning';
  summaryNotes: string;
  items: InspectionChecklistItem[];
}

export interface FieldTaskReport {
  id: string;
  branchId: string;
  branchName: string;
  title: string;
  category: 'تركيب واجهة' | 'تجهيز أرفف' | 'تغطية فعالية' | 'توثيق تفتيش صيدلي' | 'متابعة بروموتر';
  assignedStaff: string;
  timestamp: string;
  photoUrl: string;
  status: 'pending' | 'verified' | 'rejected';
  notes: string;
  companyName?: string;
}

export interface AdSpaceCategoryItem {
  id: string;
  name: string; // اسم الكاتجري / نوع المكان الإعلاني
  fullTitle?: string; // الاسم التفصيلي في العقود
  defaultDimensions: string;
  defaultMonthlyPrice: number;
  classPrices?: Record<string, number>; // أسعار إيجار هذا المكان حسب الكلاس (مثال: { 'Class A+': 30000, 'Class A': 25000, 'Class B': 18000, 'Class C': 13000 })
  description?: string;
  defaultPhotoUrl: string; // الصورة الرئيسية للكاتجري أو كود التصميم ('facade' | 'shelf' | 'promoter' | 'none' | URL)
  photos?: string[]; // صور إضافية للكاتجري
}

export interface BranchSpaceSlot {
  id: string;
  branchId: string;
  slotType: 'واجهة زجاجية' | 'شاشة ضوئية' | 'رف مستوى النظر' | 'رأس استاند جندولا' | 'استاند كاشير POS' | 'مساحة خارجية' | string;
  slotNumberOrName: string; // اسم أو كود المساحة المصورة في الفرع
  photoUrl: string; // الصورة الحية للواجهة أو الرف ('none' في حال مسح الصورة)
  photos?: string[]; // معرض صور المكان الإعلاني
  dimensions: string;
  monthlyPrice: number;
  assignedBookingId?: string; // معرف العقد المسكّن
  assignedCompanyName?: string;
  assignedContractNumber?: string;
  assignedStartDate?: string;
  assignedEndDate?: string;
  assignedArtworkUrl?: string;
  status: 'vacant' | 'occupied';
  lastUpdated: string;
  notes?: string;
}

// ============================================================================
// منظومة المستخدمين والصلاحيات متعددة الأدوار (RBAC)
// ============================================================================

export type UserRole =
  | 'system_admin'       // مدير النظام (كل الصلاحيات + إدارة المستخدمين وتفعيلهم/إيقافهم)
  | 'senior_management'  // الإدارة العليا (الاطلاع على كل الخطط والإيفينتات والإيجارات والتنفيذ + الاعتماد النهائي)
  | 'marketing_manager'  // مدير إدارة التسويق (متابعة العمل + الموافقة المبدئية على الاتفاقيات لاعتمادها من الإدارة العليا)
  | 'admin_staff'        // موظفو الإدارة (متابعة الطلبات وإدخال البيانات)
  | 'branch_user'        // الفروع (معرفة إيفينتات الفرع + مراجعة أدوات وقرارات التفتيش الصيدلي + صور وأماكن الإيجارات فقط)
  | 'company_promoter';  // أفراد البروموتر للشركات (تسجيل الدخول + إثبات الحضور + تسجيل الملاحظات والمبيعات)

export interface UserPermissions {
  canManageUsers: boolean;        // إضافة مستخدمين جدد وتحديد الصلاحيات وإيقاف وتشغيل المستخدمين
  canViewOverview: boolean;       // الاطلاع على لوحة القيادة والخطط العامة
  canViewAllBranches: boolean;    // الاطلاع على جميع الفروع الـ 75 (إذا false يرى فرعه المحدد فقط)
  canManageBranches: boolean;     // إضافة وتعديل بيانات الفروع
  canViewRentals: boolean;        // الاطلاع على خطط وصور وأماكن الإيجارات
  canCreateEditBookings: boolean; // متابعة الطلبات وإدخال وتعديل العقود والاتفاقيات
  canPreliminaryApprove: boolean; // الموافقة المبدئية على الاتفاقيات (مدير إدارة التسويق)
  canFinalApprove: boolean;       // الاعتماد النهائي للاتفاقيات والخطط (الإدارة العليا / مدير النظام)
  canViewEvents: boolean;         // الاطلاع على الإيفينتات والخطط السنوية
  canManageEvents: boolean;       // إدخال وتعديل الإيفينتات وجداول البروموترز
  canViewInspections: boolean;    // مراجعة أدوات التفتيش الصيدلي وقراراته
  canManageInspections: boolean;  // إجراء وتعديل التفتيش الصيدلي وقوالبه
  canCheckInPromoter: boolean;    // تسجيل الدخول وإثبات الحضور وتسجيل الملاحظات للبروموتر
}

export interface SystemUser {
  id: string;
  employeeCode: string; // الكود الوظيفي لتسجيل الدخول (مثال: ADM-001 أو TAY-001)
  phone: string;        // رقم الموبايل لتسجيل الدخول
  password: string;     // كلمة المرور
  name: string;         // اسم المستخدم
  role: UserRole;
  jobTitle: string;     // المسمى الوظيفي
  isActive: boolean;    // حالة الحساب (نشط / موقوف)
  branchId?: string;    // مرتبط بفرع محدد (لحسابات الفروع)
  branchName?: string;
  branchCode?: string;
  companyId?: string;   // مرتبط بشركة محددة (لحسابات البروموتر)
  companyName?: string;
  promoterName?: string;
  permissions: UserPermissions;
  createdAt: string;
  lastLoginAt?: string;
  notes?: string;
}

export interface PromoterAttendanceEntry {
  id: string;
  userId: string;
  promoterName: string;
  promoterPhone: string;
  companyName: string;
  branchId: string;
  branchName: string;
  eventId?: string;
  eventTitle?: string;
  date: string;
  checkInTime: string;
  checkOutTime?: string;
  status: 'present' | 'checked_out';
  salesAchieved: number;
  notes: string;
}
