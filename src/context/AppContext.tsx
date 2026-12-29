import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import { 
  Branch, 
  PartnerCompany, 
  SpaceBooking, 
  MarketingEvent, 
  PermanentPromoterSchedule,
  PromoterMonthlyEvaluation,
  PharmacyInspection, 
  FieldTaskReport,
  BranchSpaceSlot,
  InspectionTemplateItem,
  AdSpaceCategoryItem,
  UserRole,
  UserPermissions,
  SystemUser,
  PromoterAttendanceEntry,
  EventAuditLogEntry
} from '../types';
import { 
  mockBranches, 
  defaultInspectionTemplates
} from '../data/mockData';
import {
  buildDefaultClassPrices,
  defaultSpaceCategories,
  normalizeSpaceCategoryItem,
  getSpacePriceForClassFromCategories
} from '../lib/spacePricing';
import {
  getSupabaseConfig,
  testSupabaseConnection,
  fetchBranchesFromSupabase,
  fetchBootstrapLookupsFromSupabase,
  fetchPaginatedSliceFromSupabase,
  DataSliceKey,
  SlicePaginationInfo,
  DEFAULT_SLICE_PAGE_SIZE,
  insertBranchToSupabase,
  updateBranchInSupabase,
  deleteBranchFromSupabase,
  bulkUploadBranchesToSupabase,
  setSupabaseAnonKey,
  initBranchesViaSupabase,
  uploadImageToSupabase,
  flushOfflineMediaQueueToSupabase,
  upsertCompanyDetailedToSupabase,
  upsertCompanyToSupabase,
  deleteCompanyDetailedFromSupabase,
  upsertBranchSlotToSupabase,
  bulkUpsertBranchSlotsToSupabase,
  deleteBranchSlotDetailedFromSupabase,
  upsertBookingToSupabase,
  bulkUpsertBookingsToSupabase,
  deleteBookingDetailedFromSupabase,
  upsertEventDetailedToSupabase,
  deleteEventDetailedFromSupabase,
  fetchEventsFromSupabase,
  subscribeToEventsRealtime,
  upsertInspectionToSupabase,
  deleteInspectionDetailedFromSupabase,
  upsertFieldReportToSupabase,
  upsertSpaceCategoryToSupabase,
  bulkUpsertSpaceCategoriesToSupabase,
  deleteSpaceCategoryFromSupabase,
  upsertInspectionTemplateToSupabase,
  bulkUpsertInspectionTemplatesToSupabase,
  deleteInspectionTemplateFromSupabase,
  upsertAvailableClassesSettingToSupabase,
  upsertPermanentPromoterToSupabase,
  deletePermanentPromoterFromSupabase,
  upsertPromoterAttendanceToSupabase,
  nextSequenceCodeViaRpc,
  syncAllEntitiesToSupabase,
  clearTransactionalDataFromSupabase,
  extractBranchCodeFromId,
  generateEntityUuid,
  toDeterministicUuid,
  getAuthenticatedSessionReady,
  checkInitialAdminExistsViaSupabase,
  bootstrapFirstAdminViaSupabase,
  loginWithSupabaseAuth,
  restoreSupabaseAuthSession,
  logoutFromSupabaseAuth,
  fetchAppUsersFromSupabase,
  adminUpsertAppUserViaRpc,
  adminToggleAppUserActiveViaRpc,
  adminDeleteAppUserViaRpc,
  adminGenerateBranchAccountsViaRpc
} from '../lib/supabase';
import { todayInCairo, nowTimeInCairo, currentYearInCairo } from '../lib/dateUtils';
import {
  isPendingMediaRef,
  sanitizeMediaUrlForDb,
  sanitizeMediaListForDb,
  subscribeOfflineMediaFlushed
} from '../lib/offlineMediaQueue';

export type AppTab = 
  | 'overview'
  | 'branches'
  | 'rentals'
  | 'events'
  | 'companies'
  | 'company_portal'
  | 'inspection'
  | 'live_feed'
  | 'schema'
  | 'users'
  | 'promoter_portal';

export const getDefaultPermissionsForRole = (role: UserRole): UserPermissions => {
  switch (role) {
    case 'system_admin':
      return {
        canManageUsers: true,
        canViewOverview: true,
        canViewAllBranches: true,
        canManageBranches: true,
        canViewRentals: true,
        canCreateEditBookings: true,
        canPreliminaryApprove: true,
        canFinalApprove: true,
        canViewEvents: true,
        canManageEvents: true,
        canViewInspections: true,
        canManageInspections: true,
        canCheckInPromoter: true
      };
    case 'senior_management':
      return {
        canManageUsers: false,
        canViewOverview: true,
        canViewAllBranches: true,
        canManageBranches: false,
        canViewRentals: true,
        canCreateEditBookings: false,
        canPreliminaryApprove: true,
        canFinalApprove: true,
        canViewEvents: true,
        canManageEvents: false,
        canViewInspections: true,
        canManageInspections: false,
        canCheckInPromoter: false
      };
    case 'marketing_manager':
      return {
        canManageUsers: false,
        canViewOverview: true,
        canViewAllBranches: true,
        canManageBranches: true,
        canViewRentals: true,
        canCreateEditBookings: true,
        canPreliminaryApprove: true,
        canFinalApprove: false,
        canViewEvents: true,
        canManageEvents: true,
        canViewInspections: true,
        canManageInspections: false,
        canCheckInPromoter: true
      };
    case 'admin_staff':
      return {
        canManageUsers: false,
        canViewOverview: true,
        canViewAllBranches: true,
        canManageBranches: false,
        canViewRentals: true,
        canCreateEditBookings: true,
        canPreliminaryApprove: false,
        canFinalApprove: false,
        canViewEvents: true,
        canManageEvents: true,
        canViewInspections: true,
        canManageInspections: true,
        canCheckInPromoter: false
      };
    case 'branch_user':
      return {
        canManageUsers: false,
        canViewOverview: false,
        canViewAllBranches: false,
        canManageBranches: false,
        canViewRentals: true,
        canCreateEditBookings: false,
        canPreliminaryApprove: false,
        canFinalApprove: false,
        canViewEvents: true,
        canManageEvents: false,
        canViewInspections: true,
        canManageInspections: false,
        canCheckInPromoter: false
      };
    case 'company_promoter':
      return {
        canManageUsers: false,
        canViewOverview: false,
        canViewAllBranches: false,
        canManageBranches: false,
        canViewRentals: false,
        canCreateEditBookings: false,
        canPreliminaryApprove: false,
        canFinalApprove: false,
        canViewEvents: false,
        canManageEvents: false,
        canViewInspections: false,
        canManageInspections: false,
        canCheckInPromoter: true
      };
  }
};

export const ROLE_LABELS_AR: Record<UserRole, string> = {
  system_admin: 'مدير النظام',
  senior_management: 'الإدارة العليا',
  marketing_manager: 'مدير إدارة التسويق',
  admin_staff: 'موظف بالإدارة',
  branch_user: 'حساب فرع صيدلية',
  company_promoter: 'بروموتر شركة شريكة'
};

interface AppContextType {
  branches: Branch[];
  companies: PartnerCompany[];
  bookings: SpaceBooking[];
  events: MarketingEvent[];
  permanentPromoters: PermanentPromoterSchedule[];
  inspections: PharmacyInspection[];
  inspectionTemplates: InspectionTemplateItem[];
  fieldReports: FieldTaskReport[];
  branchSlots: BranchSpaceSlot[];
  spaceCategories: AdSpaceCategoryItem[];
  // منظومة المستخدمين والصلاحيات والبروموتر عبر Supabase Auth
  users: SystemUser[];
  currentUser: SystemUser | null;
  authChecking: boolean;
  bootstrapStatus: 'checking' | 'needs_initial_admin' | 'ready' | 'error';
  bootstrapError: string | null;
  refreshBootstrapStatus: () => Promise<void>;
  bootstrapFirstAdmin: (payload: {
    name: string;
    employeeCode: string;
    phone: string;
    password: string;
  }) => Promise<{ success: boolean; error?: string }>;
  promoterAttendanceLogs: PromoterAttendanceEntry[];
  login: (identifier: string, password: string) => Promise<{ success: boolean; error?: string; user?: SystemUser }>;
  logout: () => Promise<void>;
  addUser: (userData: Omit<SystemUser, 'id' | 'createdAt'>) => Promise<{ success: boolean; user?: SystemUser; error?: string }>;
  updateUser: (id: string, updated: Partial<SystemUser>) => Promise<{ success: boolean; error?: string }>;
  toggleUserActive: (id: string) => Promise<{ success: boolean; error?: string }>;
  deleteUser: (id: string) => Promise<{ success: boolean; error?: string }>;
  generateAllBranchAccounts: (initialPassword: string) => Promise<{ success: boolean; count: number; error?: string }>;
  preliminaryApproveBooking: (id: string) => void;
  finalApproveBooking: (id: string) => void;
  preliminaryApproveEvent: (id: string) => void;
  finalApproveEvent: (id: string) => void;
  respondToEventRequest: (
    ids: string | string[],
    payload: {
      approvalStatus: NonNullable<MarketingEvent['approvalStatus']>;
      adminResponseNote: string;
      eventStatus?: MarketingEvent['status'];
      noteOnlyIds?: string[];
    }
  ) => void;
  recordPromoterCheckIn: (payload: {
    branchId: string;
    branchName: string;
    eventId?: string;
    eventTitle?: string;
    companyName: string;
    promoterName: string;
    promoterPhone: string;
    salesAchieved: number;
    notes: string;
  }) => PromoterAttendanceEntry;
  recordPromoterCheckOut: (attendanceId: string, salesAchieved: number, notes: string) => void;
  activeTab: AppTab;
  setActiveTab: (tab: AppTab) => void;
  selectedBranchId: string | null;
  setSelectedBranchId: (id: string | null) => void;
  addBranch: (branch: Omit<Branch, 'id'>) => Branch;
  updateBranch: (id: string, updatedBranch: Partial<Branch>) => void;
  deleteBranch: (id: string) => Promise<{ success: boolean; error?: string }>;
  availableClasses: string[];
  addClassTier: (newClass: string) => void;
  getSpacePriceForClass: (spaceNameOrId: string, classTier?: string) => number;
  updateClassSpacePrices: (
    classTier: string,
    pricesByCategoryId: Record<string, number>,
    generalizeToClassBranches?: boolean
  ) => { updatedBranchesCount: number; updatedSlotsCount: number };
  updateAllClassSpacePrices: (
    matrixByCategoryId: Record<string, Record<string, number>>,
    generalizeToAllBranches?: boolean
  ) => { updatedBranchesCount: number; updatedSlotsCount: number };
  addSpaceCategory: (cat: Omit<AdSpaceCategoryItem, 'id'>) => AdSpaceCategoryItem;
  updateSpaceCategory: (id: string, updated: Partial<AdSpaceCategoryItem>, oldName?: string) => void;
  deleteSpaceCategory: (id: string) => void;
  addSpaceCategoryPhoto: (categoryId: string, photoUrl: string) => void;
  deleteSpaceCategoryPhoto: (categoryId: string, photoUrlToRemove?: string) => void;
  addCompany: (company: Omit<PartnerCompany, 'id' | 'activeContracts'>) => PartnerCompany;
  addCompanyAsync: (
    company: Omit<PartnerCompany, 'id' | 'activeContracts'>
  ) => Promise<{ company: PartnerCompany; success: boolean; error?: string }>;
  updateCompany: (id: string, updatedCompany: Partial<PartnerCompany>) => void;
  deleteCompany: (id: string) => void;
  addBooking: (booking: Omit<SpaceBooking, 'id' | 'contractNumber' | 'createdAt'>) => SpaceBooking;
  updateBooking: (id: string, updatedBooking: Partial<SpaceBooking>) => void;
  updateBookingStatus: (id: string, status: SpaceBooking['status']) => void;
  deleteBooking: (id: string) => void;
  addEvent: (event: Omit<MarketingEvent, 'id'>) => MarketingEvent;
  addEventAsync: (
    event: Omit<MarketingEvent, 'id'>
  ) => Promise<{ event: MarketingEvent; success: boolean; error?: string }>;
  updateEvent: (id: string, updatedEvent: Partial<MarketingEvent>) => void;
  resubmitRejectedEventAsync: (
    eventId: string,
    payload: {
      branchId: string;
      branchName: string;
      startDate?: string;
      endDate?: string;
      customerNote?: string;
    }
  ) => Promise<{ event?: MarketingEvent; success: boolean; error?: string }>;
  deleteEvent: (id: string) => void;
  updateEventStatus: (id: string, status: MarketingEvent['status']) => void;
  updatePromoterStatus: (
    eventId: string, 
    promoterId: string, 
    status: 'present' | 'scheduled' | 'absent', 
    salesAchieved?: number,
    notes?: string
  ) => void;
  addPermanentPromoter: (schedule: Omit<PermanentPromoterSchedule, 'id'>) => PermanentPromoterSchedule;
  updatePermanentPromoter: (id: string, updated: Partial<PermanentPromoterSchedule>) => void;
  deletePermanentPromoter: (id: string) => void;
  updatePromoterMonthlyEvaluation: (
    scheduleId: string,
    month: number,
    evaluation: Partial<PromoterMonthlyEvaluation>
  ) => void;
  addInspection: (inspection: Omit<PharmacyInspection, 'id'>) => PharmacyInspection;
  updateInspection: (id: string, updatedInspection: Partial<PharmacyInspection>) => void;
  deleteInspection: (id: string) => void;
  addInspectionTemplateItem: (item: Omit<InspectionTemplateItem, 'id'>) => InspectionTemplateItem;
  updateInspectionTemplateItem: (id: string, updated: Partial<InspectionTemplateItem>) => void;
  deleteInspectionTemplateItem: (id: string) => void;
  resetInspectionTemplatesToDefault: () => void;
  addFieldReport: (report: Omit<FieldTaskReport, 'id' | 'timestamp'>) => FieldTaskReport;
  addBranchSlot: (slot: Omit<BranchSpaceSlot, 'id' | 'lastUpdated'>) => BranchSpaceSlot;
  updateBranchSlot: (slotId: string, updated: Partial<BranchSpaceSlot>) => void;
  updateBranchSlotPhoto: (slotId: string, photoUrl: string) => void;
  deleteBranchSlotPhoto: (slotId: string, photoUrlToRemove?: string) => void;
  assignContractToSlot: (slotId: string, bookingOrId: string | SpaceBooking) => void;
  unassignContractFromSlot: (slotId: string) => void;
  deleteBranchSlot: (slotId: string) => void;
  initializeBranchSlots: (branchId: string) => void;
  uploadPhoto: (
    file: File,
    folder?: 'slots' | 'reports' | 'inspections' | 'artworks' | 'general'
  ) => Promise<{ url: string; isCloudStorage: boolean; error?: string }>;
  supabaseStatus: 'idle' | 'checking' | 'connected' | 'unconfigured' | 'error';
  supabaseMessage: string;
  isSyncingToCloud: boolean;
  eventsRealtimeStatus: 'connecting' | 'live' | 'offline' | 'error';
  lastEventsSyncAt: string | null;
  eventsActionAlert: { type: 'error' | 'success'; message: string; id: number } | null;
  clearEventsActionAlert: () => void;
  refreshEventsFromCloud: () => Promise<boolean>;
  reloadBranchesFromCloud: () => Promise<void>;
  syncBranchesToSupabase: () => Promise<{ success: boolean; count: number; error?: string }>;
  syncAllToSupabase: () => Promise<{ success: boolean; message: string }>;
  initSupabaseBranchesWithSeed: () => Promise<{ success: boolean; message: string; count?: number }>;
  configureSupabaseAnonKey: (key: string) => Promise<boolean>;
  clearAllDemoData: (includeBranches?: boolean) => Promise<{ success: boolean; cloudCleared: boolean; message: string }>;
  slicePagination: Record<DataSliceKey, SlicePaginationInfo>;
  ensureTabDataLoaded: (tab: AppTab) => Promise<void>;
  loadMoreSlice: (slice: DataSliceKey) => Promise<boolean>;
  stats: {
    totalBranches: number;
    activeContracts: number;
    pendingBookings: number;
    pendingEvents: number;
    activeEvents: number;
    complianceAverage: number;
    totalRevenue: number;
  };
}

const AppContext = createContext<AppContextType | undefined>(undefined);

/**
 * مطابقة معرف الفرع القديم (مثل br-001) مع معرف الفرع السحابي (UUID) بناءً على كود الفرع TAY-XXX أو اسم الفرع
 */
const matchBranchIdToCloud = (
  branchId: string,
  targetBranches: Branch[],
  branchNameHint?: string,
  branchCodeHint?: string
): string => {
  if (!branchId || branchId === 'MAIN' || branchId === 'EVENT' || targetBranches.length === 0) return branchId;
  if (targetBranches.some(b => b.id === branchId)) return branchId;

  const code = branchCodeHint || extractBranchCodeFromId(branchId);
  if (code) {
    const byCode = targetBranches.find(b => b.code.toUpperCase() === code.toUpperCase());
    if (byCode) return byCode.id;
  }

  if (branchNameHint) {
    const byName = targetBranches.find(b => b.name === branchNameHint || b.name.includes(branchNameHint));
    if (byName) return byName.id;
  }

  return branchId;
};

/**
 * دمج السجلات السحابية مع السجلات المحلية دون تكرار (تغلب النسخة الأحدث أو السحابية)
 */
const mergeById = <T extends { id: string }>(cloudItems: T[], localItems: T[], prefixDigit: string): T[] => {
  const map = new Map<string, T>();
  for (const item of localItems) {
    const normId = toDeterministicUuid(item.id, prefixDigit);
    map.set(normId, { ...item, id: normId });
  }
  for (const item of cloudItems) {
    const normId = toDeterministicUuid(item.id, prefixDigit);
    map.set(normId, { ...item, id: normId });
  }
  return Array.from(map.values());
};

const LEGACY_LOCAL_ENTITY_KEYS = [
  'tay_group_v2_users',
  'tay_group_v2_current_user',
  'tay_group_v2_branches',
  'tay_group_v2_classes',
  'tay_group_v2_companies',
  'tay_group_v2_bookings',
  'tay_group_v2_events',
  'tay_group_v2_permanent_promoters',
  'tay_group_v2_inspections',
  'tay_group_v2_inspection_templates',
  'tay_group_v2_reports',
  'tay_group_v2_branch_slots',
  'tay_group_v2_space_categories',
  'tay_group_v2_promoter_attendance',
  'tay_recent_event_requests_v1',
  'tay_group_v4_demo_data_cleared'
];

const createInitialSlicePagination = (): Record<DataSliceKey, SlicePaginationInfo> => ({
  branchSlots: { loaded: false, loading: false, page: 0, pageSize: 400, hasMore: false, totalCount: null },
  bookings: { loaded: false, loading: false, page: 0, pageSize: DEFAULT_SLICE_PAGE_SIZE, hasMore: false, totalCount: null },
  events: { loaded: false, loading: false, page: 0, pageSize: DEFAULT_SLICE_PAGE_SIZE, hasMore: false, totalCount: null },
  inspections: { loaded: false, loading: false, page: 0, pageSize: DEFAULT_SLICE_PAGE_SIZE, hasMore: false, totalCount: null },
  fieldReports: { loaded: false, loading: false, page: 0, pageSize: DEFAULT_SLICE_PAGE_SIZE, hasMore: false, totalCount: null },
  permanentPromoters: { loaded: false, loading: false, page: 0, pageSize: DEFAULT_SLICE_PAGE_SIZE, hasMore: false, totalCount: null },
  promoterAttendance: { loaded: false, loading: false, page: 0, pageSize: DEFAULT_SLICE_PAGE_SIZE, hasMore: false, totalCount: null }
});

const TAB_REQUIRED_SLICES: Record<AppTab, DataSliceKey[]> = {
  overview: ['branchSlots', 'bookings', 'events', 'inspections', 'fieldReports'],
  branches: ['branchSlots'],
  rentals: ['branchSlots', 'bookings'],
  events: ['events', 'permanentPromoters', 'promoterAttendance'],
  companies: ['bookings', 'events'],
  company_portal: ['branchSlots', 'bookings', 'events'],
  inspection: ['inspections'],
  live_feed: ['fieldReports', 'branchSlots'],
  promoter_portal: ['events', 'permanentPromoters', 'promoterAttendance'],
  users: [],
  schema: []
};

const filterSlicesForUserRole = (
  role: SystemUser['role'] | undefined,
  slices: DataSliceKey[]
): DataSliceKey[] => {
  if (role === 'company_promoter') {
    // RLS returns only the promoter's own company events or events listing their phone
    return slices.filter(s => s === 'events' || s === 'permanentPromoters' || s === 'promoterAttendance');
  }
  return slices;
};

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  if (typeof window !== 'undefined') {
    LEGACY_LOCAL_ENTITY_KEYS.forEach(key => {
      try {
        localStorage.removeItem(key);
      } catch {
        // ignore storage errors
      }
    });
  }

  const [branches, setBranches] = useState<Branch[]>(mockBranches);

  const [availableClasses, setAvailableClasses] = useState<string[]>(() => {
    const set = new Set<string>(['Class A+', 'Class A', 'Class B', 'Class C']);
    mockBranches.forEach(b => { if (b.classTier) set.add(b.classTier); });
    return Array.from(set);
  });

  const [companies, setCompanies] = useState<PartnerCompany[]>([]);
  const [bookings, setBookings] = useState<SpaceBooking[]>([]);
  const [events, setEvents] = useState<MarketingEvent[]>([]);
  const [permanentPromoters, setPermanentPromoters] = useState<PermanentPromoterSchedule[]>([]);
  const [inspections, setInspections] = useState<PharmacyInspection[]>([]);
  const [inspectionTemplates, setInspectionTemplates] = useState<InspectionTemplateItem[]>(defaultInspectionTemplates);
  const [fieldReports, setFieldReports] = useState<FieldTaskReport[]>([]);
  const [branchSlots, setBranchSlots] = useState<BranchSpaceSlot[]>([]);
  const [spaceCategories, setSpaceCategories] = useState<AdSpaceCategoryItem[]>(defaultSpaceCategories);

  const [users, setUsers] = useState<SystemUser[]>([]);
  const [currentUser, setCurrentUser] = useState<SystemUser | null>(null);
  const [authChecking, setAuthChecking] = useState<boolean>(true);
  const [bootstrapStatus, setBootstrapStatus] = useState<'checking' | 'needs_initial_admin' | 'ready' | 'error'>('checking');
  const [bootstrapError, setBootstrapError] = useState<string | null>(null);

  const [promoterAttendanceLogs, setPromoterAttendanceLogs] = useState<PromoterAttendanceEntry[]>([]);

  const [activeTab, setActiveTab] = useState<AppTab>('overview');
  const [selectedBranchId, setSelectedBranchId] = useState<string | null>(null);

  const [supabaseStatus, setSupabaseStatus] = useState<'idle' | 'checking' | 'connected' | 'unconfigured' | 'error'>('checking');
  const [supabaseMessage, setSupabaseMessage] = useState<string>('جاري فحص الاتصال بقاعدة بيانات Supabase...');
  const [isSyncingToCloud, setIsSyncingToCloud] = useState<boolean>(false);
  const [eventsRealtimeStatus, setEventsRealtimeStatus] = useState<'connecting' | 'live' | 'offline' | 'error'>('connecting');
  const [lastEventsSyncAt, setLastEventsSyncAt] = useState<string | null>(null);
  const [eventsActionAlert, setEventsActionAlert] = useState<{ type: 'error' | 'success'; message: string; id: number } | null>(null);
  const [slicePagination, setSlicePagination] = useState<Record<DataSliceKey, SlicePaginationInfo>>(createInitialSlicePagination);

  const branchesRef = useRef<Branch[]>(branches);
  const companiesRef = useRef<PartnerCompany[]>(companies);
  const branchSlotsRef = useRef<BranchSpaceSlot[]>(branchSlots);
  const bookingsRef = useRef<SpaceBooking[]>(bookings);
  const eventsRef = useRef<MarketingEvent[]>(events);
  const permanentPromotersRef = useRef<PermanentPromoterSchedule[]>(permanentPromoters);
  const inspectionsRef = useRef<PharmacyInspection[]>(inspections);
  const inspectionTemplatesRef = useRef<InspectionTemplateItem[]>(inspectionTemplates);
  const availableClassesRef = useRef<string[]>(availableClasses);
  const spaceCategoriesRef = useRef<AdSpaceCategoryItem[]>(spaceCategories);
  const usersRef = useRef<SystemUser[]>(users);
  const promoterAttendanceLogsRef = useRef<PromoterAttendanceEntry[]>(promoterAttendanceLogs);
  const currentUserRef = useRef<SystemUser | null>(currentUser);
  const activeTabRef = useRef<AppTab>(activeTab);
  const slicePaginationRef = useRef<Record<DataSliceKey, SlicePaginationInfo>>(slicePagination);

  const pendingEventMutationIdsRef = useRef<Set<string>>(new Set());
  const pendingDeletedEventIdsRef = useRef<Set<string>>(new Set());
  const recentlySavedEventsRef = useRef<Map<string, { event: MarketingEvent; expiresAt: number }>>(new Map());
  const recentlyDeletedEventsRef = useRef<Map<string, number>>(new Map());

  const pendingDeletedCompanyIdsRef = useRef<Set<string>>(new Set());
  const recentlyDeletedCompaniesRef = useRef<Map<string, number>>(new Map());
  const pendingDeletedBookingIdsRef = useRef<Set<string>>(new Set());
  const recentlyDeletedBookingsRef = useRef<Map<string, number>>(new Map());
  const pendingDeletedSlotIdsRef = useRef<Set<string>>(new Set());
  const recentlyDeletedSlotsRef = useRef<Map<string, number>>(new Map());
  const pendingDeletedInspectionIdsRef = useRef<Set<string>>(new Set());
  const recentlyDeletedInspectionsRef = useRef<Map<string, number>>(new Map());
  const recentlyDeletedPromoterIdsRef = useRef<Map<string, number>>(new Map());

  const DELETE_GRACE_MS = 60_000;

  const isIdProtectedDeleted = (
    id: string,
    pendingSet: Set<string> | null,
    recentMap: Map<string, number>
  ): boolean => {
    const now = Date.now();
    recentMap.forEach((expiresAt, key) => {
      if (expiresAt <= now) recentMap.delete(key);
    });
    return (pendingSet ? pendingSet.has(id) : false) || recentMap.has(id);
  };

  const eventsSyncSeqRef = useRef<number>(0);
  const realtimeRefreshTimerRef = useRef<number | null>(null);

  const clearEventsActionAlert = useCallback(() => setEventsActionAlert(null), []);
  const notifyEventsAction = useCallback((type: 'error' | 'success', message: string) => {
    setEventsActionAlert({ type, message, id: Date.now() + Math.floor(Math.random() * 1000) });
  }, []);

  const mergeCloudEventsSafely = (
    cloudEvents: MarketingEvent[],
    localPrev: MarketingEvent[]
  ): MarketingEvent[] => {
    const now = Date.now();
    const deletedIds = pendingDeletedEventIdsRef.current;
    const mutatingIds = pendingEventMutationIdsRef.current;

    recentlyDeletedEventsRef.current.forEach((expiresAt, id) => {
      if (expiresAt <= now) recentlyDeletedEventsRef.current.delete(id);
    });
    recentlySavedEventsRef.current.forEach((entry, id) => {
      if (entry.expiresAt <= now) recentlySavedEventsRef.current.delete(id);
    });

    const isProtectedDeleted = (id: string) =>
      deletedIds.has(id) || recentlyDeletedEventsRef.current.has(id);

    const byId = new Map<string, MarketingEvent>();
    cloudEvents.forEach(ev => {
      if (!isProtectedDeleted(ev.id)) {
        byId.set(ev.id, ev);
      }
    });

    localPrev.forEach(localEv => {
      if (mutatingIds.has(localEv.id) && !isProtectedDeleted(localEv.id)) {
        byId.set(localEv.id, localEv);
      }
    });

    recentlySavedEventsRef.current.forEach((entry, id) => {
      if (!isProtectedDeleted(id)) {
        byId.set(id, entry.event);
      }
    });

    return Array.from(byId.values());
  };

  useEffect(() => { branchesRef.current = branches; }, [branches]);
  useEffect(() => { companiesRef.current = companies; }, [companies]);
  useEffect(() => { branchSlotsRef.current = branchSlots; }, [branchSlots]);
  useEffect(() => { bookingsRef.current = bookings; }, [bookings]);
  useEffect(() => { eventsRef.current = events; }, [events]);
  useEffect(() => { permanentPromotersRef.current = permanentPromoters; }, [permanentPromoters]);
  useEffect(() => { inspectionsRef.current = inspections; }, [inspections]);
  useEffect(() => { inspectionTemplatesRef.current = inspectionTemplates; }, [inspectionTemplates]);
  useEffect(() => { availableClassesRef.current = availableClasses; }, [availableClasses]);
  useEffect(() => { spaceCategoriesRef.current = spaceCategories; }, [spaceCategories]);
  useEffect(() => { usersRef.current = users; }, [users]);
  useEffect(() => { promoterAttendanceLogsRef.current = promoterAttendanceLogs; }, [promoterAttendanceLogs]);
  useEffect(() => { currentUserRef.current = currentUser; }, [currentUser]);
  useEffect(() => { activeTabRef.current = activeTab; }, [activeTab]);
  useEffect(() => { slicePaginationRef.current = slicePagination; }, [slicePagination]);

  // استبدال روابط الصور المعلقة فور رفعها تلقائياً عند عودة الاتصال
  useEffect(() => {
    const unsubscribe = subscribeOfflineMediaFlushed((pendingRef, cloudUrl) => {
      setBranchSlots(prev => {
        let changed = false;
        const next = prev.map(slot => {
          const hasMain = slot.photoUrl === pendingRef;
          const hasArt = slot.assignedArtworkUrl === pendingRef;
          const hasGallery = Array.isArray(slot.photos) && slot.photos.includes(pendingRef);
          if (!hasMain && !hasArt && !hasGallery) return slot;
          changed = true;
          return {
            ...slot,
            photoUrl: hasMain ? cloudUrl : slot.photoUrl,
            assignedArtworkUrl: hasArt ? cloudUrl : slot.assignedArtworkUrl,
            photos: hasGallery ? slot.photos!.map(p => (p === pendingRef ? cloudUrl : p)) : slot.photos
          };
        });
        if (changed) branchSlotsRef.current = next;
        return changed ? next : prev;
      });

      setFieldReports(prev =>
        prev.map(rep => (rep.photoUrl === pendingRef ? { ...rep, photoUrl: cloudUrl } : rep))
      );

      setSpaceCategories(prev => {
        let changed = false;
        const next = prev.map(cat => {
          const hasMain = cat.defaultPhotoUrl === pendingRef;
          const hasGallery = Array.isArray(cat.photos) && cat.photos.includes(pendingRef);
          if (!hasMain && !hasGallery) return cat;
          changed = true;
          return {
            ...cat,
            defaultPhotoUrl: hasMain ? cloudUrl : cat.defaultPhotoUrl,
            photos: hasGallery ? cat.photos!.map(p => (p === pendingRef ? cloudUrl : p)) : cat.photos
          };
        });
        if (changed) spaceCategoriesRef.current = next;
        return changed ? next : prev;
      });

      setInspections(prev =>
        prev.map(insp => ({
          ...insp,
          items: (insp.items || []).map(item =>
            item.photoUrl === pendingRef ? { ...item, photoUrl: cloudUrl } : item
          )
        }))
      );

      setBookings(prev =>
        prev.map(bk => (bk.artworkUrl === pendingRef ? { ...bk, artworkUrl: cloudUrl } : bk))
      );
    });

    const handleOnlineFlush = () => {
      flushOfflineMediaQueueToSupabase().then(res => {
        if (res.uploaded > 0) {
          setSupabaseMessage(`تمت مزامنة ورفع ${res.uploaded} صورة معلقة تلقائياً بعد عودة الإنترنت ✓`);
        }
      });
    };

    window.addEventListener('online', handleOnlineFlush);
    return () => {
      unsubscribe();
      window.removeEventListener('online', handleOnlineFlush);
    };
  }, []);

  const reconcileEntitiesWithBranches = (targetBranches: Branch[]) => {
    if (!targetBranches || targetBranches.length === 0) return;

    setBranchSlots(prev => prev.map(slot => {
      const resolvedId = matchBranchIdToCloud(slot.branchId, targetBranches);
      return resolvedId !== slot.branchId ? { ...slot, branchId: resolvedId } : slot;
    }));

    setBookings(prev => prev.map(bk => {
      const resolvedId = matchBranchIdToCloud(bk.branchId, targetBranches, bk.branchName);
      return resolvedId !== bk.branchId ? { ...bk, branchId: resolvedId } : bk;
    }));

    setEvents(prev => prev.map(ev => {
      if (
        ev.sellingBranchType === 'main' ||
        ev.sellingBranchType === 'event' ||
        ev.branchId === 'MAIN' ||
        ev.branchId === 'EVENT'
      ) {
        return ev;
      }
      const resolvedId = matchBranchIdToCloud(ev.branchId, targetBranches, ev.branchName);
      const nextBranchIds = Array.isArray(ev.branchIds)
        ? ev.branchIds.map((bid, idx) => matchBranchIdToCloud(bid, targetBranches, ev.branchNames?.[idx]))
        : ev.branchIds;
      const branchIdsChanged =
        Array.isArray(nextBranchIds) &&
        Array.isArray(ev.branchIds) &&
        nextBranchIds.some((bid, idx) => bid !== ev.branchIds![idx]);
      return resolvedId !== ev.branchId || branchIdsChanged
        ? { ...ev, branchId: resolvedId, branchIds: nextBranchIds }
        : ev;
    }));

    setPermanentPromoters(prev => prev.map(pp => {
      const resolvedId = matchBranchIdToCloud(pp.branchId, targetBranches, pp.branchName);
      return resolvedId !== pp.branchId ? { ...pp, branchId: resolvedId } : pp;
    }));

    setInspections(prev => prev.map(insp => {
      const resolvedId = matchBranchIdToCloud(insp.branchId, targetBranches, insp.branchName, insp.branchCode);
      return resolvedId !== insp.branchId ? { ...insp, branchId: resolvedId } : insp;
    }));

    setFieldReports(prev => prev.map(rep => {
      const resolvedId = matchBranchIdToCloud(rep.branchId, targetBranches, rep.branchName);
      return resolvedId !== rep.branchId ? { ...rep, branchId: resolvedId } : rep;
    }));

    setUsers(prev => prev.map(u => {
      if (!u.branchId && !u.branchCode) return u;
      const resolvedId = matchBranchIdToCloud(u.branchId || u.branchCode || '', targetBranches, u.branchName, u.branchCode);
      const matchedBranch = targetBranches.find(b => b.id === resolvedId);
      if (matchedBranch) {
        return {
          ...u,
          branchId: matchedBranch.id,
          branchName: matchedBranch.name,
          branchCode: matchedBranch.code
        };
      }
      return u;
    }));

    setSelectedBranchId(prev => {
      if (!prev) return null;
      return matchBranchIdToCloud(prev, targetBranches);
    });
  };

  useEffect(() => {
    if (branches.length > 0) {
      reconcileEntitiesWithBranches(branches);
    }
  }, [branches]);

  const applyPostLoginRoute = useCallback((sessionUser: SystemUser, preserveCurrentTab = false) => {
    if (sessionUser.role === 'branch_user') {
      if (sessionUser.branchId) {
        setSelectedBranchId(sessionUser.branchId);
      }
      if (!preserveCurrentTab) {
        setActiveTab('events');
      }
    } else if (sessionUser.role === 'company_promoter') {
      if (sessionUser.branchId) {
        setSelectedBranchId(sessionUser.branchId);
      }
      setActiveTab('promoter_portal');
    } else if (!preserveCurrentTab) {
      setActiveTab('overview');
    }
  }, []);

  const refreshBootstrapStatus = useCallback(async () => {
    setBootstrapStatus('checking');
    setBootstrapError(null);
    const res = await checkInitialAdminExistsViaSupabase();
    if (!res.ok) {
      setBootstrapStatus('error');
      setBootstrapError(res.error || 'تعذر التحقق من جاهزية المنظومة حالياً.');
      return;
    }
    setBootstrapStatus(res.adminExists ? 'ready' : 'needs_initial_admin');
  }, []);

  const fetchAndApplySlice = useCallback(async (
    slice: DataSliceKey,
    page: number,
    append: boolean,
    targetUser: SystemUser | null,
    activeBranches: Branch[],
    activeCompanies: PartnerCompany[]
  ): Promise<boolean> => {
    const allowedSlices = filterSlicesForUserRole(targetUser?.role, [slice]);
    if (allowedSlices.length === 0) {
      setSlicePagination(prev => ({
        ...prev,
        [slice]: { ...prev[slice], loaded: true, loading: false, hasMore: false }
      }));
      return true;
    }

    const defaultPageSize = slice === 'branchSlots' ? 400 : DEFAULT_SLICE_PAGE_SIZE;
    setSlicePagination(prev => {
      const next = {
        ...prev,
        [slice]: { ...prev[slice], loading: true }
      };
      slicePaginationRef.current = next;
      return next;
    });

    const res = await fetchPaginatedSliceFromSupabase(slice, activeBranches, activeCompanies, {
      role: targetUser?.role,
      branchId: targetUser?.branchId,
      promoterName: targetUser?.promoterName || targetUser?.name,
      page,
      pageSize: defaultPageSize
    });

    setSlicePagination(prev => {
      const next = {
        ...prev,
        [slice]: {
          loaded: !res.error,
          loading: false,
          page: res.page,
          pageSize: res.pageSize,
          hasMore: res.hasMore,
          totalCount: res.totalCount
        }
      };
      slicePaginationRef.current = next;
      return next;
    });

    if (res.error) return false;

    const mergeAppendById = <T extends { id: string }>(existing: T[], incoming: T[], deletedCheck?: (id: string) => boolean): T[] => {
      const filteredIncoming = deletedCheck ? incoming.filter(item => !deletedCheck(item.id)) : incoming;
      if (!append) return filteredIncoming;
      const map = new Map<string, T>();
      existing.forEach(item => map.set(item.id, item));
      filteredIncoming.forEach(item => map.set(item.id, item));
      return Array.from(map.values());
    };

    if (slice === 'branchSlots') {
      const next = mergeAppendById(
        branchSlotsRef.current,
        res.items as BranchSpaceSlot[],
        id => isIdProtectedDeleted(id, pendingDeletedSlotIdsRef.current, recentlyDeletedSlotsRef.current)
      );
      branchSlotsRef.current = next;
      setBranchSlots(next);
    } else if (slice === 'bookings') {
      const next = mergeAppendById(
        bookingsRef.current,
        res.items as SpaceBooking[],
        id => isIdProtectedDeleted(id, pendingDeletedBookingIdsRef.current, recentlyDeletedBookingsRef.current)
      );
      bookingsRef.current = next;
      setBookings(next);
    } else if (slice === 'events') {
      setEvents(prev => {
        const merged = mergeCloudEventsSafely(res.items as MarketingEvent[], prev);
        if (!append) {
          eventsRef.current = merged;
          return merged;
        }
        const byId = new Map<string, MarketingEvent>();
        prev.forEach(e => byId.set(e.id, e));
        merged.forEach(e => byId.set(e.id, e));
        const next = Array.from(byId.values());
        eventsRef.current = next;
        return next;
      });
      setLastEventsSyncAt(nowTimeInCairo(true));
    } else if (slice === 'inspections') {
      const next = mergeAppendById(
        inspectionsRef.current,
        res.items as PharmacyInspection[],
        id => isIdProtectedDeleted(id, pendingDeletedInspectionIdsRef.current, recentlyDeletedInspectionsRef.current)
      );
      inspectionsRef.current = next;
      setInspections(next);
    } else if (slice === 'fieldReports') {
      const incoming = res.items as FieldTaskReport[];
      setFieldReports(prev => (append ? mergeAppendById(prev, incoming) : incoming));
    } else if (slice === 'permanentPromoters') {
      const next = mergeAppendById(
        permanentPromotersRef.current,
        res.items as PermanentPromoterSchedule[],
        id => isIdProtectedDeleted(id, null, recentlyDeletedPromoterIdsRef.current)
      );
      permanentPromotersRef.current = next;
      setPermanentPromoters(next);
    } else if (slice === 'promoterAttendance') {
      const incoming = res.items as PromoterAttendanceEntry[];
      setPromoterAttendanceLogs(prev => {
        const next = append ? mergeAppendById(prev, incoming) : incoming;
        promoterAttendanceLogsRef.current = next;
        return next;
      });
    }

    return true;
  }, []);

  /**
   * تحميل البيانات الأساسية + الشرائح المخصصة فقط لدور المستخدم والشاشة النشطة مع Pagination
   */
  const loadFromSupabase = useCallback(async (userOverride?: SystemUser | null, tabOverride?: AppTab) => {
    const config = getSupabaseConfig();
    if (!config.isConfigured) {
      setSupabaseStatus('unconfigured');
      setSupabaseMessage('إعدادات الاتصال السحابي غير مكتملة.');
      return;
    }

    const sessionReady = await getAuthenticatedSessionReady();
    if (!sessionReady) {
      setSupabaseStatus('idle');
      setSupabaseMessage('بانتظار تسجيل الدخول لتحميل بيانات المنظومة.');
      return;
    }

    setSupabaseStatus('checking');
    setSupabaseMessage('جاري جلب البيانات المصرح بها للشاشة الحالية...');

    const testRes = await testSupabaseConnection();
    if (!testRes.ok) {
      setSupabaseStatus('error');
      setSupabaseMessage(testRes.message);
      return;
    }

    const activeAuthUser = userOverride !== undefined ? userOverride : currentUserRef.current;
    const targetTab = tabOverride || activeTabRef.current;

    const resetPag = createInitialSlicePagination();
    slicePaginationRef.current = resetPag;
    setSlicePagination(resetPag);

    // 1. تفريغ طابور الصور المعلقة في الخلفية أولاً إذا كان الإنترنت متصلاً
    flushOfflineMediaQueueToSupabase().catch(() => {});

    // 2. جلب الجداول المرجعية الخفيفة (الفروع، الشركات، فئات المساحات، قوالب التفتيش، الكلاسات)
    const lookups = await fetchBootstrapLookupsFromSupabase(undefined, activeAuthUser?.role);

    const activeBranches =
      lookups?.branches && lookups.branches.length > 0 ? lookups.branches : branchesRef.current;
    if (lookups?.branches && lookups.branches.length > 0) {
      branchesRef.current = lookups.branches;
      setBranches(lookups.branches);
    }

    const classesSet = new Set<string>(['Class A+', 'Class A', 'Class B', 'Class C']);
    availableClassesRef.current.forEach(c => { if (c && c.trim()) classesSet.add(c.trim()); });
    if (lookups?.availableClasses) {
      lookups.availableClasses.forEach(c => { if (c && c.trim()) classesSet.add(c.trim()); });
    }
    activeBranches.forEach(b => { if (b.classTier && b.classTier.trim()) classesSet.add(b.classTier.trim()); });
    const nextClasses = Array.from(classesSet);
    availableClassesRef.current = nextClasses;
    setAvailableClasses(nextClasses);

    if (lookups?.spaceCategories && lookups.spaceCategories.length > 0) {
      const normalizedCats = lookups.spaceCategories.map(normalizeSpaceCategoryItem);
      spaceCategoriesRef.current = normalizedCats;
      setSpaceCategories(normalizedCats);
    }

    if (lookups?.inspectionTemplates && lookups.inspectionTemplates.length > 0) {
      inspectionTemplatesRef.current = lookups.inspectionTemplates;
      setInspectionTemplates(lookups.inspectionTemplates);
    }

    let activeCompanies = companiesRef.current;
    if (lookups) {
      const filteredCompanies = lookups.companies.filter(
        c => !isIdProtectedDeleted(c.id, pendingDeletedCompanyIdsRef.current, recentlyDeletedCompaniesRef.current)
      );
      companiesRef.current = filteredCompanies;
      activeCompanies = filteredCompanies;
      setCompanies(filteredCompanies);
    }

    // 3. تحميل الشرائح الخاصة بالشاشة الحالية ودور المستخدم فقط (Page 0)
    const rawSlices = TAB_REQUIRED_SLICES[targetTab] || ['events'];
    const scopedSlices = filterSlicesForUserRole(activeAuthUser?.role, rawSlices);
    await Promise.all(
      scopedSlices.map(slice =>
        fetchAndApplySlice(slice, 0, false, activeAuthUser, activeBranches, activeCompanies)
      )
    );

    // 4. جلب قائمة المستخدمين فقط للحسابات المخولة بإدارة المستخدمين
    if (activeAuthUser && (activeAuthUser.role === 'system_admin' || activeAuthUser.permissions.canManageUsers)) {
      const cloudUsers = await fetchAppUsersFromSupabase();
      if (cloudUsers) {
        usersRef.current = cloudUsers;
        setUsers(cloudUsers);
      }
    } else if (activeAuthUser) {
      usersRef.current = [activeAuthUser];
      setUsers([activeAuthUser]);
    }

    reconcileEntitiesWithBranches(activeBranches);
    setSupabaseStatus('connected');
    setSupabaseMessage(
      `متصل سحابياً بـ Supabase بنجاح (${activeBranches.length} فرع نشط — تحميل مخصص للصلاحيات ✓)`
    );
  }, [fetchAndApplySlice]);

  const ensureTabDataLoaded = useCallback(async (tab: AppTab) => {
    const authUser = currentUserRef.current;
    if (!authUser) return;
    if (!getSupabaseConfig().isConfigured) return;

    const slices = filterSlicesForUserRole(authUser.role, TAB_REQUIRED_SLICES[tab] || []);
    const toLoad = slices.filter(slice => {
      const info = slicePaginationRef.current[slice];
      return info && !info.loaded && !info.loading;
    });
    if (toLoad.length === 0) return;

    await Promise.all(
      toLoad.map(slice =>
        fetchAndApplySlice(slice, 0, false, authUser, branchesRef.current, companiesRef.current)
      )
    );
  }, [fetchAndApplySlice]);

  const loadMoreSlice = useCallback(async (slice: DataSliceKey): Promise<boolean> => {
    const authUser = currentUserRef.current;
    if (!authUser) return false;
    const info = slicePaginationRef.current[slice];
    if (!info || info.loading || !info.hasMore) return false;
    return await fetchAndApplySlice(
      slice,
      info.page + 1,
      true,
      authUser,
      branchesRef.current,
      companiesRef.current
    );
  }, [fetchAndApplySlice]);

  useEffect(() => {
    if (!currentUser) return;
    ensureTabDataLoaded(activeTab);
  }, [activeTab, currentUser?.id, ensureTabDataLoaded]);

  /**
   * جلب لحظي خفيف لجدول الفعاليات والبروموترات والشركات فقط مع احترام عزل الفرع ودور البروموتر
   */
  const refreshEventsFromCloud = useCallback(async (): Promise<boolean> => {
    const activeUser = currentUserRef.current;
    if (activeUser?.role === 'company_promoter') {
      return false;
    }

    const config = getSupabaseConfig();
    if (!config.isConfigured) {
      setEventsRealtimeStatus('offline');
      return false;
    }

    const sessionReady = await getAuthenticatedSessionReady();
    if (!sessionReady) {
      setEventsRealtimeStatus('offline');
      return false;
    }

    const reqSeq = ++eventsSyncSeqRef.current;
    const scopedBranchId = activeUser?.role === 'branch_user' ? activeUser.branchId : undefined;
    const res = await fetchEventsFromSupabase(branchesRef.current, { branchId: scopedBranchId });
    if (!res || reqSeq !== eventsSyncSeqRef.current) {
      return false;
    }

    setCompanies(prev => {
      const cloudMap = new Map<string, PartnerCompany>();
      res.companies.forEach(c => {
        if (!isIdProtectedDeleted(c.id, pendingDeletedCompanyIdsRef.current, recentlyDeletedCompaniesRef.current)) {
          cloudMap.set(c.id, c);
        }
      });
      prev.forEach(c => {
        if (
          !cloudMap.has(c.id) &&
          pendingEventMutationIdsRef.current.size > 0 &&
          !isIdProtectedDeleted(c.id, pendingDeletedCompanyIdsRef.current, recentlyDeletedCompaniesRef.current)
        ) {
          cloudMap.set(c.id, c);
        }
      });
      const next = Array.from(cloudMap.values());
      companiesRef.current = next;
      return next;
    });

    setEvents(prev => {
      const next = mergeCloudEventsSafely(res.events, prev);
      eventsRef.current = next;
      return next;
    });

    setLastEventsSyncAt(nowTimeInCairo(true));
    return true;
  }, []);

  // استعادة جلسة Supabase Auth عند فتح التطبيق + التحقق السحابي من وجود مدير النظام
  useEffect(() => {
    let mounted = true;
    const initAuth = async () => {
      setAuthChecking(true);
      try {
        const restored = await restoreSupabaseAuthSession();
        if (!mounted) return;

        if (restored.authenticated && restored.user) {
          const initialTab: AppTab =
            restored.user.role === 'branch_user'
              ? 'events'
              : restored.user.role === 'company_promoter'
              ? 'promoter_portal'
              : activeTabRef.current;
          setCurrentUser(restored.user);
          currentUserRef.current = restored.user;
          setBootstrapStatus('ready');
          setBootstrapError(null);
          applyPostLoginRoute(restored.user, true);
          await loadFromSupabase(restored.user, initialTab);
        } else {
          setCurrentUser(null);
          usersRef.current = [];
          setUsers([]);
          await refreshBootstrapStatus();
        }
      } finally {
        if (mounted) {
          setAuthChecking(false);
        }
      }
    };
    initAuth();
    return () => {
      mounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // الاستماع اللحظي عبر WebSocket (Supabase Realtime) فقط بعد تسجيل الدخول المعتمد (باستثناء البروموتر)
  useEffect(() => {
    if (!currentUser || currentUser.role === 'company_promoter') {
      setEventsRealtimeStatus('offline');
      return;
    }

    const config = getSupabaseConfig();
    if (!config.isConfigured) {
      setEventsRealtimeStatus('offline');
      return;
    }

    setEventsRealtimeStatus('connecting');

    const scheduleRefresh = () => {
      if (realtimeRefreshTimerRef.current !== null) {
        window.clearTimeout(realtimeRefreshTimerRef.current);
      }
      realtimeRefreshTimerRef.current = window.setTimeout(() => {
        realtimeRefreshTimerRef.current = null;
        refreshEventsFromCloud();
      }, 280);
    };

    const unsubscribe = subscribeToEventsRealtime(
      () => {
        scheduleRefresh();
      },
      status => {
        if (status === 'SUBSCRIBED') {
          setEventsRealtimeStatus('live');
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          setEventsRealtimeStatus('error');
        } else {
          setEventsRealtimeStatus('offline');
        }
      }
    );

    const handleOnlineOrVisible = () => {
      if (document.visibilityState === 'visible') {
        scheduleRefresh();
      }
    };

    window.addEventListener('online', handleOnlineOrVisible);
    document.addEventListener('visibilitychange', handleOnlineOrVisible);

    return () => {
      if (realtimeRefreshTimerRef.current !== null) {
        window.clearTimeout(realtimeRefreshTimerRef.current);
        realtimeRefreshTimerRef.current = null;
      }
      window.removeEventListener('online', handleOnlineOrVisible);
      document.removeEventListener('visibilitychange', handleOnlineOrVisible);
      unsubscribe();
    };
  }, [currentUser?.id, refreshEventsFromCloud]);

  const reloadBranchesFromCloud = async () => {
    await loadFromSupabase();
  };

  const syncBranchesToSupabase = async () => {
    setIsSyncingToCloud(true);
    try {
      const config = getSupabaseConfig();
      if (!config.isConfigured) {
        setSupabaseStatus('unconfigured');
        const msg = 'الخدمة غير متاحة حالياً. يرجى المحاولة بعد لحظات.';
        setSupabaseMessage(msg);
        return { success: false, count: 0, error: msg };
      }

      const res = await bulkUploadBranchesToSupabase(branches);
      if (res.success) {
        setSupabaseStatus('connected');
        setSupabaseMessage(`تم تحديث ومزامنة بيانات ${res.count} فرع بنجاح.`);
      } else {
        setSupabaseMessage(res.error || 'تعذر تحديث البيانات حالياً. يرجى المحاولة مرة أخرى.');
      }
      return res;
    } finally {
      setIsSyncingToCloud(false);
    }
  };

  const syncAllToSupabase = async (): Promise<{ success: boolean; message: string }> => {
    setIsSyncingToCloud(true);
    try {
      const res = await syncAllEntitiesToSupabase({
        branches,
        companies,
        branchSlots,
        bookings,
        events,
        permanentPromoters,
        inspections,
        fieldReports,
        inspectionTemplates,
        availableClasses,
        spaceCategories,
        promoterAttendanceLogs
      });
      if (res.success) {
        setSupabaseStatus('connected');
      }
      setSupabaseMessage(res.message);
      return { success: res.success, message: res.message };
    } finally {
      setIsSyncingToCloud(false);
    }
  };

  const initSupabaseBranchesWithSeed = async () => {
    setIsSyncingToCloud(true);
    try {
      const res = await initBranchesViaSupabase();
      if (res.success) {
        await loadFromSupabase();
      }
      return res;
    } finally {
      setIsSyncingToCloud(false);
    }
  };

  const configureSupabaseAnonKey = async (key: string): Promise<boolean> => {
    setSupabaseAnonKey(key);
    await loadFromSupabase();
    return getSupabaseConfig().isConfigured;
  };

  const uploadPhoto = async (
    file: File,
    folder: 'slots' | 'reports' | 'inspections' | 'artworks' | 'general' = 'general'
  ) => {
    const res = await uploadImageToSupabase(file, folder);
    if (res.isCloudStorage) {
      setSupabaseStatus('connected');
      setSupabaseMessage('تم رفع الصورة مباشرة إلى سحابة Supabase Storage (tay-media) وحفظ الرابط بنجاح ✓');
    }
    return res;
  };

  // مزامنة الجلسة الحالية عند تحديث قائمة المستخدمين من السحابة
  useEffect(() => {
    if (!currentUser) return;
    const updatedCurrent = users.find(u => u.id === currentUser.id);
    if (updatedCurrent) {
      if (!updatedCurrent.isActive) {
        logoutFromSupabaseAuth();
        setCurrentUser(null);
      } else {
        const normalizedUser: SystemUser =
          updatedCurrent.role === 'company_promoter'
            ? {
                ...updatedCurrent,
                password: '',
                permissions: {
                  ...updatedCurrent.permissions,
                  canViewEvents: false
                }
              }
            : { ...updatedCurrent, password: '' };
        setCurrentUser(normalizedUser);
        if (normalizedUser.role === 'company_promoter') {
          setActiveTab('promoter_portal');
        }
      }
    }
  }, [users, currentUser?.id]);

  // دوال تسجيل الدخول وإدارة المستخدمين عبر Supabase Auth + جدول app_users السحابي
  const bootstrapFirstAdmin = async (payload: {
    name: string;
    employeeCode: string;
    phone: string;
    password: string;
  }): Promise<{ success: boolean; error?: string }> => {
    const res = await bootstrapFirstAdminViaSupabase(payload);
    if (!res.success || !res.user) {
      await refreshBootstrapStatus();
      return { success: false, error: res.error || 'تعذر إنشاء حساب مدير النظام الأول.' };
    }
    usersRef.current = [res.user];
    setUsers([res.user]);
    currentUserRef.current = res.user;
    setCurrentUser(res.user);
    setBootstrapStatus('ready');
    setBootstrapError(null);
    setActiveTab('overview');
    await loadFromSupabase(res.user, 'overview');
    return { success: true };
  };

  const login = async (
    identifier: string,
    password: string
  ): Promise<{ success: boolean; error?: string; user?: SystemUser }> => {
    const res = await loginWithSupabaseAuth(identifier, password);
    if (!res.success || !res.user) {
      return { success: false, error: res.error || 'بيانات الدخول غير صحيحة' };
    }

    const sessionUser = res.user;
    const nextTab: AppTab =
      sessionUser.role === 'branch_user'
        ? 'events'
        : sessionUser.role === 'company_promoter'
        ? 'promoter_portal'
        : 'overview';
    currentUserRef.current = sessionUser;
    setCurrentUser(sessionUser);
    setBootstrapStatus('ready');
    setBootstrapError(null);
    applyPostLoginRoute(sessionUser, false);
    await loadFromSupabase(sessionUser, nextTab);

    return { success: true, user: sessionUser };
  };

  const logout = async () => {
    await logoutFromSupabaseAuth();
    currentUserRef.current = null;
    setCurrentUser(null);
    usersRef.current = [];
    setUsers([]);
    setCompanies([]);
    setBookings([]);
    setEvents([]);
    setPermanentPromoters([]);
    setInspections([]);
    setFieldReports([]);
    setBranchSlots([]);
    setPromoterAttendanceLogs([]);
    const resetPag = createInitialSlicePagination();
    slicePaginationRef.current = resetPag;
    setSlicePagination(resetPag);
    await refreshBootstrapStatus();
  };

  const addUser = async (
    userData: Omit<SystemUser, 'id' | 'createdAt'>
  ): Promise<{ success: boolean; user?: SystemUser; error?: string }> => {
    const res = await adminUpsertAppUserViaRpc({
      employeeCode: userData.employeeCode,
      phone: userData.phone,
      password: userData.password,
      name: userData.name,
      role: userData.role,
      jobTitle: userData.jobTitle,
      isActive: userData.isActive,
      branchId: userData.branchId,
      branchName: userData.branchName,
      branchCode: userData.branchCode,
      companyName: userData.companyName,
      promoterName: userData.promoterName,
      permissions: userData.permissions,
      notes: userData.notes
    });

    if (!res.success || !res.user) {
      notifyEventsAction('error', res.error || 'تعذر إنشاء الحساب في قاعدة البيانات.');
      return { success: false, error: res.error };
    }

    const nextUsers = [res.user, ...usersRef.current.filter(u => u.id !== res.user!.id)];
    usersRef.current = nextUsers;
    setUsers(nextUsers);
    return { success: true, user: res.user };
  };

  const updateUser = async (
    id: string,
    updated: Partial<SystemUser>
  ): Promise<{ success: boolean; error?: string }> => {
    const existing = usersRef.current.find(u => u.id === id);
    if (!existing) return { success: false, error: 'تعذر العثور على المستخدم.' };

    const merged = { ...existing, ...updated };
    const res = await adminUpsertAppUserViaRpc({
      id: existing.id,
      employeeCode: merged.employeeCode,
      phone: merged.phone,
      password: typeof updated.password === 'string' && updated.password.trim() ? updated.password.trim() : undefined,
      name: merged.name,
      role: merged.role,
      jobTitle: merged.jobTitle,
      isActive: merged.isActive,
      branchId: merged.branchId,
      branchName: merged.branchName,
      branchCode: merged.branchCode,
      companyName: merged.companyName,
      promoterName: merged.promoterName,
      permissions: merged.permissions,
      notes: merged.notes
    });

    if (!res.success || !res.user) {
      notifyEventsAction('error', res.error || 'تعذر تحديث بيانات المستخدم.');
      return { success: false, error: res.error };
    }

    const nextUsers = usersRef.current.map(u => (u.id === id ? res.user! : u));
    usersRef.current = nextUsers;
    setUsers(nextUsers);
    return { success: true };
  };

  const toggleUserActive = async (id: string): Promise<{ success: boolean; error?: string }> => {
    const res = await adminToggleAppUserActiveViaRpc(id);
    if (!res.success || res.isActive === undefined) {
      notifyEventsAction('error', res.error || 'تعذر تحديث حالة الحساب حالياً.');
      return { success: false, error: res.error };
    }
    const nextUsers = usersRef.current.map(u => (u.id === id ? { ...u, isActive: res.isActive! } : u));
    usersRef.current = nextUsers;
    setUsers(nextUsers);
    return { success: true };
  };

  const deleteUser = async (id: string): Promise<{ success: boolean; error?: string }> => {
    const target = usersRef.current.find(u => u.id === id);
    const res = await adminDeleteAppUserViaRpc(id);
    if (!res.success) {
      notifyEventsAction('error', res.error || 'تعذر حذف الحساب من السحابة.');
      return { success: false, error: res.error };
    }
    const nextUsers = usersRef.current.filter(u => u.id !== id);
    usersRef.current = nextUsers;
    setUsers(nextUsers);
    notifyEventsAction('success', `تم حذف المستخدم "${target?.name || ''}" نهائياً بنجاح ✓`);
    return { success: true };
  };

  const generateAllBranchAccounts = async (
    initialPassword: string
  ): Promise<{ success: boolean; count: number; error?: string }> => {
    const cleanPass = initialPassword.trim();
    if (cleanPass.length < 8) {
      return { success: false, count: 0, error: 'يجب أن لا تقل كلمة المرور عن 8 أحرف.' };
    }

    // التأكد من وجود الفروع في السحابة قبل توليد الحسابات لها
    await bulkUploadBranchesToSupabase(branchesRef.current);
    const res = await adminGenerateBranchAccountsViaRpc(cleanPass);
    if (!res.success) {
      notifyEventsAction('error', res.error || 'تعذر توليد حسابات الفروع.');
      return res;
    }

    const refreshed = await fetchAppUsersFromSupabase();
    if (refreshed) {
      usersRef.current = refreshed;
      setUsers(refreshed);
    }
    return res;
  };

  const addClassTier = (newClass: string) => {
    const trimmed = newClass.trim();
    if (trimmed && !availableClasses.includes(trimmed)) {
      const nextClasses = [...availableClasses, trimmed];
      setAvailableClasses(nextClasses);
      const nextCats = spaceCategories.map(cat => ({
        ...cat,
        classPrices: {
          ...(cat.classPrices || buildDefaultClassPrices(cat.defaultMonthlyPrice)),
          [trimmed]: cat.classPrices?.[trimmed] ?? cat.defaultMonthlyPrice
        }
      }));
      setSpaceCategories(nextCats);
      Promise.all([
        upsertAvailableClassesSettingToSupabase(nextClasses),
        bulkUpsertSpaceCategoriesToSupabase(nextCats)
      ]).then(([clsOk, catOk]) => {
        if (clsOk || catOk) {
          setSupabaseStatus('connected');
          setSupabaseMessage(`تم حفظ الكلاس الجديد "${trimmed}" وتجهيز قائمة أسعاره في قاعدة بيانات Supabase بنجاح ✓`);
        }
      });
    }
  };

  /**
   * الحصول على سعر المكان الإعلاني (الواجهة / الاستاند / الرف) حسب كلاس الفرع
   */
  const getSpacePriceForClass = (
    spaceNameOrId: string,
    classTier?: string,
    categoriesSource: AdSpaceCategoryItem[] = spaceCategories
  ): number => getSpacePriceForClassFromCategories(spaceNameOrId, classTier, categoriesSource);

  /**
   * تعميم أسعار الكلاسات على كافة المساحات والأماكن المصورة في جميع فروع الكلاس (Bulk Upsert)
   */
  const applyClassPricesToBranchSlots = (
    targetClasses: string[],
    updatedCategories: AdSpaceCategoryItem[],
    targetBranchesList: Branch[] = branches
  ): { updatedBranchesCount: number; updatedSlotsCount: number } => {
    const targetClassSet = new Set(targetClasses);
    const affectedBranches = targetBranchesList.filter(b => targetClassSet.has(b.classTier));
    if (affectedBranches.length === 0) {
      return { updatedBranchesCount: 0, updatedSlotsCount: 0 };
    }

    const branchById = new Map<string, Branch>();
    const branchByCode = new Map<string, Branch>();
    affectedBranches.forEach(b => {
      branchById.set(b.id, b);
      branchByCode.set(b.code.toUpperCase(), b);
    });

    const today = todayInCairo();
    let updatedSlotsCount = 0;
    const branchesWithExistingSlots = new Set<string>();
    const changedSlots: BranchSpaceSlot[] = [];

    const nextSlots = branchSlots.map(slot => {
      let slotBranch = branchById.get(slot.branchId);
      if (!slotBranch) {
        const extractedCode = extractBranchCodeFromId(slot.branchId);
        if (extractedCode) {
          slotBranch = branchByCode.get(extractedCode.toUpperCase());
        }
      }
      if (!slotBranch) return slot;

      branchesWithExistingSlots.add(slotBranch.id);
      const newPrice = getSpacePriceForClass(slot.slotType, slotBranch.classTier, updatedCategories);
      if (slot.monthlyPrice !== newPrice) {
        updatedSlotsCount++;
        const updatedSlot: BranchSpaceSlot = {
          ...slot,
          monthlyPrice: newPrice,
          lastUpdated: today
        };
        changedSlots.push(updatedSlot);
        return updatedSlot;
      }
      return slot;
    });

    // للفروع التي تنتمي للكلاس ولم تُنشأ لها مساحات مصورة بعد، ننشئ مساحاتها القياسية بالأسعار المعممة للكلاس
    const newlyGeneratedSlots: BranchSpaceSlot[] = [];
    affectedBranches.forEach(branch => {
      if (!branchesWithExistingSlots.has(branch.id)) {
        updatedCategories.slice(0, 4).forEach((cat, idx) => {
          const catPrice = getSpacePriceForClass(cat.name, branch.classTier, updatedCategories);
          const slotObj: BranchSpaceSlot = {
            id: toDeterministicUuid(`slot-${branch.code.toLowerCase()}-${branch.id}-${cat.id || idx}`, '2'),
            branchId: branch.id,
            slotType: cat.name,
            slotNumberOrName: `${cat.name} — ${branch.name}`,
            photoUrl: cat.defaultPhotoUrl || (cat.name.includes('واجهة') ? 'facade' : 'shelf'),
            dimensions: cat.defaultDimensions,
            monthlyPrice: catPrice,
            status: 'vacant',
            lastUpdated: today,
            notes: `تم تعميم تسعيرة (${branch.classTier}) تلقائياً لفرع ${branch.name}`
          };
          newlyGeneratedSlots.push(slotObj);
          updatedSlotsCount++;
        });
      }
    });

    const combinedSlots = [...nextSlots, ...newlyGeneratedSlots];
    setBranchSlots(combinedSlots);
    const allSlotsToPersist = [...changedSlots, ...newlyGeneratedSlots];
    if (allSlotsToPersist.length > 0) {
      bulkUpsertBranchSlotsToSupabase(allSlotsToPersist, targetBranchesList);
    }

    return {
      updatedBranchesCount: affectedBranches.length,
      updatedSlotsCount
    };
  };

  /**
   * تحديث أسعار الأماكن (الواجهات والاستاندات والأرفف) لكلاس معين وتعميمها على كل فروع هذا الكلاس
   */
  const updateClassSpacePrices = (
    classTier: string,
    pricesByCategoryId: Record<string, number>,
    generalizeToClassBranches: boolean = true
  ): { updatedBranchesCount: number; updatedSlotsCount: number } => {
    const nextCats = spaceCategories.map(cat => {
      const nextPrice =
        pricesByCategoryId[cat.id] !== undefined
          ? Number(pricesByCategoryId[cat.id])
          : pricesByCategoryId[cat.name] !== undefined
          ? Number(pricesByCategoryId[cat.name])
          : cat.classPrices?.[classTier] ?? cat.defaultMonthlyPrice;

      const updatedClassPrices = {
        ...(cat.classPrices || buildDefaultClassPrices(cat.defaultMonthlyPrice)),
        [classTier]: nextPrice
      };

      return {
        ...cat,
        defaultMonthlyPrice: classTier === 'Class A' ? nextPrice : cat.defaultMonthlyPrice,
        classPrices: updatedClassPrices
      };
    });

    setSpaceCategories(nextCats);

    let result = { updatedBranchesCount: 0, updatedSlotsCount: 0 };
    if (generalizeToClassBranches) {
      result = applyClassPricesToBranchSlots([classTier], nextCats, branches);
    }

    bulkUpsertSpaceCategoriesToSupabase(nextCats).then(ok => {
      if (ok) {
        setSupabaseStatus('connected');
        setSupabaseMessage(
          `تم حفظ وتعميم قائمة أسعار (${classTier}) على ${result.updatedBranchesCount} فرع في قاعدة بيانات Supabase بنجاح ✓`
        );
      }
    });

    return result;
  };

  /**
   * تحديث مصفوفة أسعار جميع الكلاسات لكل الأماكن الإعلانية وتعميمها على كافة الفروع
   */
  const updateAllClassSpacePrices = (
    matrixByCategoryId: Record<string, Record<string, number>>,
    generalizeToAllBranches: boolean = true
  ): { updatedBranchesCount: number; updatedSlotsCount: number } => {
    const nextCats = spaceCategories.map(cat => {
      const catMatrix = matrixByCategoryId[cat.id] || {};
      const mergedClassPrices = {
        ...(cat.classPrices || buildDefaultClassPrices(cat.defaultMonthlyPrice)),
        ...catMatrix
      };
      return {
        ...cat,
        defaultMonthlyPrice:
          typeof mergedClassPrices['Class A'] === 'number'
            ? mergedClassPrices['Class A']
            : cat.defaultMonthlyPrice,
        classPrices: mergedClassPrices
      };
    });

    setSpaceCategories(nextCats);

    let result = { updatedBranchesCount: 0, updatedSlotsCount: 0 };
    if (generalizeToAllBranches) {
      result = applyClassPricesToBranchSlots(availableClasses, nextCats, branches);
    }

    bulkUpsertSpaceCategoriesToSupabase(nextCats).then(ok => {
      if (ok) {
        setSupabaseStatus('connected');
        setSupabaseMessage(
          `تم تعميم قائمة أسعار كافة الكلاسات على ${result.updatedBranchesCount} فرع (${result.updatedSlotsCount} مكان إعلاني) في Supabase ✓`
        );
      }
    });

    return result;
  };

  const addSpaceCategory = (catData: Omit<AdSpaceCategoryItem, 'id'>): AdSpaceCategoryItem => {
    const newId = `cat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const defaultClassMap = buildDefaultClassPrices(catData.defaultMonthlyPrice || 15000);
    availableClasses.forEach(cls => {
      if (defaultClassMap[cls] === undefined) {
        defaultClassMap[cls] = catData.defaultMonthlyPrice || 15000;
      }
    });
    const newCat: AdSpaceCategoryItem = {
      ...catData,
      id: newId,
      fullTitle: catData.fullTitle || catData.name,
      defaultPhotoUrl: sanitizeMediaUrlForDb(catData.defaultPhotoUrl, 'facade') || 'facade',
      classPrices: {
        ...defaultClassMap,
        ...(catData.classPrices || {})
      },
      photos: sanitizeMediaListForDb(catData.photos || [])
    };
    const nextCats = [...spaceCategories, newCat];
    setSpaceCategories(nextCats);
    upsertSpaceCategoryToSupabase(newCat, nextCats.length - 1).then(ok => {
      if (ok) {
        setSupabaseStatus('connected');
        setSupabaseMessage(`تم إضافة وحفظ الكاتجري الإعلاني "${newCat.name}" في Supabase بنجاح ✓`);
      }
    });
    return newCat;
  };

  const updateSpaceCategory = (id: string, updated: Partial<AdSpaceCategoryItem>, oldName?: string) => {
    const targetCat = spaceCategories.find(c => c.id === id);
    const prevName = oldName || targetCat?.name;
    const prevFullTitle = targetCat?.fullTitle;
    const catIdx = Math.max(0, spaceCategories.findIndex(c => c.id === id));

    let updatedCatObj: AdSpaceCategoryItem | null = null;
    const nextCats = spaceCategories.map(c => {
      if (c.id !== id) return c;
      const merged = { ...c, ...updated };
      if (updated.name && (!updated.fullTitle || c.fullTitle === c.name)) {
        merged.fullTitle = updated.fullTitle || updated.name;
      }
      updatedCatObj = merged;
      return merged;
    });
    setSpaceCategories(nextCats);

    // إذا تم تعديل اسم الكاتجري، يتم تحديث نوع المساحة في جميع الأماكن والعقود المرتبطة به تلقائياً
    if (updated.name && prevName && updated.name.trim() !== prevName.trim()) {
      const newName = updated.name.trim();
      const today = todayInCairo();
      const changedSlots: BranchSpaceSlot[] = [];
      setBranchSlots(prev => prev.map(slot => {
        if (slot.slotType === prevName) {
          const updatedSlot = {
            ...slot,
            slotType: newName,
            lastUpdated: today
          };
          changedSlots.push(updatedSlot);
          return updatedSlot;
        }
        return slot;
      }));
      if (changedSlots.length > 0) {
        bulkUpsertBranchSlotsToSupabase(changedSlots, branches);
      }

      const changedBookings: SpaceBooking[] = [];
      setBookings(prev => prev.map(bk => {
        if (bk.spaceType === prevName || (prevFullTitle && bk.spaceType === prevFullTitle)) {
          const updatedBk = { ...bk, spaceType: updated.fullTitle || newName };
          changedBookings.push(updatedBk);
          return updatedBk;
        }
        return bk;
      }));
      if (changedBookings.length > 0) {
        bulkUpsertBookingsToSupabase(changedBookings, branches, companies);
      }
    }

    if (updatedCatObj) {
      upsertSpaceCategoryToSupabase(updatedCatObj, catIdx).then(ok => {
        if (ok) {
          setSupabaseStatus('connected');
          setSupabaseMessage(`تم تحديث الكاتجري الإعلاني "${updated.name || targetCat?.name || ''}" في Supabase بنجاح ✓`);
        }
      });
    }
  };

  const deleteSpaceCategory = (id: string) => {
    const previousCats = spaceCategoriesRef.current;
    const previousBranches = branchesRef.current;
    const previousSlots = branchSlotsRef.current;

    const targetCat = previousCats.find(c => c.id === id);
    if (!targetCat) return;

    const nextCats = previousCats.filter(c => c.id !== id);
    spaceCategoriesRef.current = nextCats;
    setSpaceCategories(nextCats);

    let nextBranches = previousBranches;
    const changedBranches: Branch[] = [];
    const catNameToDelete = targetCat.name;
    const vacantSlotIdsToDelete: string[] = [];

    if (catNameToDelete) {
      nextBranches = previousBranches.map(b => {
        if (!b.categoryCounts || b.categoryCounts[catNameToDelete] === undefined) return b;
        const cleanedCounts = { ...b.categoryCounts };
        delete cleanedCounts[catNameToDelete];
        const nextB = {
          ...b,
          categoryCounts: cleanedCounts
        };
        changedBranches.push(nextB);
        return nextB;
      });
      branchesRef.current = nextBranches;
      setBranches(nextBranches);

      // إزالة المساحات الشاغرة المرتبطة بهذا الكاتجري المحذوف (مع الإبقاء على أي مساحة مشغولة بعقد نشط)
      previousSlots.forEach(s => {
        if (s.slotType === catNameToDelete && s.status !== 'occupied') {
          vacantSlotIdsToDelete.push(s.id);
        }
      });

      if (vacantSlotIdsToDelete.length > 0) {
        const deleteSet = new Set(vacantSlotIdsToDelete);
        vacantSlotIdsToDelete.forEach(slotId => {
          pendingDeletedSlotIdsRef.current.add(slotId);
          recentlyDeletedSlotsRef.current.set(slotId, Date.now() + DELETE_GRACE_MS);
        });
        const nextSlots = previousSlots.filter(s => !deleteSet.has(s.id));
        branchSlotsRef.current = nextSlots;
        setBranchSlots(nextSlots);
        Promise.all(vacantSlotIdsToDelete.map(slotId => deleteBranchSlotDetailedFromSupabase(slotId))).then(results => {
          vacantSlotIdsToDelete.forEach((slotId, idx) => {
            pendingDeletedSlotIdsRef.current.delete(slotId);
            if (!results[idx]?.success) {
              recentlyDeletedSlotsRef.current.delete(slotId);
            }
          });
        });
      }
    }

    Promise.all([
      deleteSpaceCategoryFromSupabase(id),
      changedBranches.length > 0 ? bulkUploadBranchesToSupabase(changedBranches).then(r => r.success) : Promise.resolve(true)
    ]).then(([catDeleted]) => {
      if (catDeleted) {
        setSupabaseStatus('connected');
        setSupabaseMessage(`تم مسح الكاتجري "${targetCat.name}" وتحديث قاعدة بيانات Supabase ✓`);
        notifyEventsAction('success', `تم مسح الكاتجري "${targetCat.name}" بنجاح ✓`);
      } else {
        spaceCategoriesRef.current = previousCats;
        setSpaceCategories(previousCats);
        branchesRef.current = previousBranches;
        setBranches(previousBranches);
        notifyEventsAction('error', `تعذر مسح الكاتجري "${targetCat.name}" من السحابة. يرجى المحاولة مرة أخرى.`);
      }
    });
  };

  const addSpaceCategoryPhoto = (categoryId: string, photoUrl: string) => {
    const safeUrl = sanitizeMediaUrlForDb(photoUrl, '');
    if (!safeUrl) return;
    const catIdx = Math.max(0, spaceCategories.findIndex(c => c.id === categoryId));
    let updatedCatObj: AdSpaceCategoryItem | null = null;
    const nextCats = spaceCategories.map(c => {
      if (c.id !== categoryId) return c;
      const existingPhotos = sanitizeMediaListForDb(Array.isArray(c.photos) ? c.photos : []);
      const updatedPhotos = existingPhotos.includes(safeUrl) ? existingPhotos : [safeUrl, ...existingPhotos];
      updatedCatObj = {
        ...c,
        defaultPhotoUrl: safeUrl,
        photos: updatedPhotos
      };
      return updatedCatObj;
    });
    setSpaceCategories(nextCats);
    if (updatedCatObj) {
      upsertSpaceCategoryToSupabase(updatedCatObj, catIdx).then(ok => {
        if (ok) {
          setSupabaseStatus('connected');
          setSupabaseMessage('تم إضافة وحفظ صورة الكاتجري في قاعدة بيانات Supabase ✓');
        }
      });
    }
  };

  const deleteSpaceCategoryPhoto = (categoryId: string, photoUrlToRemove?: string) => {
    const previousCats = spaceCategoriesRef.current;
    const catIdx = Math.max(0, previousCats.findIndex(c => c.id === categoryId));
    let updatedCatObj: AdSpaceCategoryItem | null = null;
    const nextCats = previousCats.map(c => {
      if (c.id !== categoryId) return c;
      const existingPhotos = Array.isArray(c.photos) ? c.photos : [];
      if (photoUrlToRemove) {
        const remaining = existingPhotos.filter(p => p !== photoUrlToRemove);
        const nextDefault = c.defaultPhotoUrl === photoUrlToRemove
          ? (remaining[0] || 'none')
          : c.defaultPhotoUrl;
        updatedCatObj = {
          ...c,
          defaultPhotoUrl: nextDefault,
          photos: remaining
        };
        return updatedCatObj;
      }
      updatedCatObj = {
        ...c,
        defaultPhotoUrl: 'none',
        photos: []
      };
      return updatedCatObj;
    });
    spaceCategoriesRef.current = nextCats;
    setSpaceCategories(nextCats);
    if (updatedCatObj) {
      upsertSpaceCategoryToSupabase(updatedCatObj, catIdx).then(ok => {
        if (ok) {
          setSupabaseStatus('connected');
          setSupabaseMessage('تم مسح الصورة من الكاتجري وتحديث Supabase ✓');
          notifyEventsAction('success', 'تم مسح صورة الكاتجري بنجاح ✓');
        } else {
          spaceCategoriesRef.current = previousCats;
          setSpaceCategories(previousCats);
          notifyEventsAction('error', 'تعذر مسح صورة الكاتجري من السحابة. يرجى المحاولة مرة أخرى.');
        }
      });
    }
  };

  const addCompany = (companyData: Omit<PartnerCompany, 'id' | 'activeContracts'>): PartnerCompany => {
    const newId = toDeterministicUuid(generateEntityUuid(), '1');
    const newCompany: PartnerCompany = {
      ...companyData,
      id: newId,
      activeContracts: 0
    };
    const nextCompanies = [newCompany, ...companiesRef.current];
    companiesRef.current = nextCompanies;
    setCompanies(nextCompanies);
    upsertCompanyDetailedToSupabase(newCompany).then(res => {
      if (res.success) {
        setSupabaseStatus('connected');
        setSupabaseMessage(`تم حفظ الشركة "${newCompany.name}" في قاعدة بيانات Supabase بنجاح ✓`);
      }
    });
    return newCompany;
  };

  const addCompanyAsync = async (
    companyData: Omit<PartnerCompany, 'id' | 'activeContracts'>
  ): Promise<{ company: PartnerCompany; success: boolean; error?: string }> => {
    const newId = toDeterministicUuid(generateEntityUuid(), '1');
    const newCompany: PartnerCompany = {
      ...companyData,
      id: newId,
      activeContracts: 0
    };
    const res = await upsertCompanyDetailedToSupabase(newCompany);
    if (res.success) {
      const nextCompanies = [newCompany, ...companiesRef.current.filter(c => c.id !== newId)];
      companiesRef.current = nextCompanies;
      setCompanies(nextCompanies);
      setSupabaseStatus('connected');
      setSupabaseMessage(`تم حفظ الشركة "${newCompany.name}" في قاعدة بيانات Supabase بنجاح ✓`);
      return { company: newCompany, success: true };
    }
      return {
      company: newCompany,
      success: false,
      error: res.error || 'تعذر تسجيل بيانات الشركة حالياً. يرجى المحاولة مرة أخرى.'
    };
  };

  const updateCompany = (id: string, updatedData: Partial<PartnerCompany>) => {
    const existing = companies.find(c => c.id === id);
    if (existing) {
      const updated = { ...existing, ...updatedData };
      setCompanies(prev => prev.map(c => (c.id === id ? updated : c)));
      upsertCompanyToSupabase(updated).then(ok => {
        if (ok) {
          setSupabaseStatus('connected');
          setSupabaseMessage(`تم تحديث بيانات الشركة "${updated.name}" في Supabase بنجاح ✓`);
        }
      });
    } else {
      setCompanies(prev => prev.map(c => (c.id === id ? { ...c, ...updatedData } : c)));
    }

    if (updatedData.name) {
      setBookings(prev => prev.map(b => b.companyId === id ? { ...b, companyName: updatedData.name! } : b));
      setEvents(prev => prev.map(e => e.companyId === id ? { ...e, companyName: updatedData.name! } : e));
    }
  };

  const deleteCompany = (id: string) => {
    const previous = companiesRef.current.find(c => c.id === id);
    if (!previous) return;

    pendingDeletedCompanyIdsRef.current.add(id);
    const nextCompanies = companiesRef.current.filter(c => c.id !== id);
    companiesRef.current = nextCompanies;
    setCompanies(nextCompanies);

    deleteCompanyDetailedFromSupabase(id).then(res => {
      pendingDeletedCompanyIdsRef.current.delete(id);
      if (res.success) {
        recentlyDeletedCompaniesRef.current.set(id, Date.now() + DELETE_GRACE_MS);
        setSupabaseStatus('connected');
        setSupabaseMessage(`تم حذف الشركة "${previous.name}" نهائياً ✓`);
        notifyEventsAction('success', `تم حذف الشركة "${previous.name}" بنجاح ✓`);
      } else {
        recentlyDeletedCompaniesRef.current.delete(id);
        const restored = [previous, ...companiesRef.current.filter(c => c.id !== id)];
        companiesRef.current = restored;
        setCompanies(restored);
        const errMsg = res.error || 'تعذر حذف الشركة حالياً. يرجى المحاولة مرة أخرى.';
        setSupabaseMessage(errMsg);
        notifyEventsAction('error', errMsg);
      }
    });
  };

  const addBranch = (newBranchData: Omit<Branch, 'id'>): Branch => {
    const newId = generateEntityUuid();
    const fullBranch: Branch = {
      ...newBranchData,
      id: newId,
      status: newBranchData.status || 'active'
    };

    const updatedBranchesList = [fullBranch, ...branches];
    setBranches(updatedBranchesList);

    const isNewClassTier = Boolean(newBranchData.classTier && !availableClasses.includes(newBranchData.classTier));
    const nextClasses = isNewClassTier ? [...availableClasses, newBranchData.classTier] : availableClasses;
    if (isNewClassTier) {
      setAvailableClasses(nextClasses);
    }

    const today = todayInCairo();
    const cleanCode = fullBranch.code.toLowerCase().replace(/[^a-z0-9]/g, '');
    const newSlots: BranchSpaceSlot[] = [
      {
        id: toDeterministicUuid(`slot-${cleanCode}-${newId}-facade`, '2'),
        branchId: newId,
        slotType: 'واجهة زجاجية',
        slotNumberOrName: `واجهة زجاجية رئيسية - ${fullBranch.name}`,
        photoUrl: 'facade',
        dimensions: '6.0م × 2.8م',
        monthlyPrice: getSpacePriceForClass('واجهة زجاجية', fullBranch.classTier),
        status: 'vacant',
        lastUpdated: today,
        notes: `واجهة زجاجية رئيسية على الشارع لفرع ${fullBranch.name}`
      },
      {
        id: toDeterministicUuid(`slot-${cleanCode}-${newId}-gondola`, '2'),
        branchId: newId,
        slotType: 'رأس استاند جندولا',
        slotNumberOrName: `رأس استاند جندولا المدخل الرئيسي - ${fullBranch.name}`,
        photoUrl: 'shelf',
        dimensions: '1.2م × 1.9م',
        monthlyPrice: getSpacePriceForClass('رأس استاند جندولا', fullBranch.classTier),
        status: 'vacant',
        lastUpdated: today,
        notes: 'مساحة عرض مميزة أمام باب الدخول'
      },
      {
        id: toDeterministicUuid(`slot-${cleanCode}-${newId}-eye`, '2'),
        branchId: newId,
        slotType: 'رف مستوى النظر',
        slotNumberOrName: `رف كوزمتكس مميز مستوى النظر - ${fullBranch.name}`,
        photoUrl: 'shelf',
        dimensions: '1.0م × 0.4م',
        monthlyPrice: getSpacePriceForClass('رف مستوى النظر', fullBranch.classTier),
        status: 'vacant',
        lastUpdated: today,
        notes: 'ممر العناية الشخصية ومستحضرات التجميل'
      }
    ];
    setBranchSlots(prev => [...prev, ...newSlots]);

    const newReport: FieldTaskReport = {
      id: toDeterministicUuid(generateEntityUuid(), '7'),
      branchId: newId,
      branchName: fullBranch.name,
      title: `تدشين وتجهيز مساحات فرع ${fullBranch.name}`,
      category: 'تجهيز أرفف',
      assignedStaff: fullBranch.managerName || 'مدير الفرع',
      photoUrl: 'facade',
      status: 'verified',
      timestamp: 'الآن',
      notes: `تم تدشين وإضافة فرع جديد (${fullBranch.name} - ${fullBranch.code}) بنجاح إلى شبكة فروع طاي جروب`
    };
    setFieldReports(prev => [newReport, ...prev]);

    insertBranchToSupabase(fullBranch).then(async res => {
      const finalBranchId = (res.success && res.id) ? res.id : newId;
      const cloudBranch: Branch = { ...fullBranch, id: finalBranchId };
      setBranches(prev => prev.map(b => b.id === newId ? cloudBranch : b));
      const cloudBranchList = [cloudBranch, ...branches];
      const cloudSlots = newSlots.map(s => ({ ...s, branchId: finalBranchId }));
      await bulkUpsertBranchSlotsToSupabase(cloudSlots, cloudBranchList);
      await upsertFieldReportToSupabase({ ...newReport, branchId: finalBranchId }, cloudBranchList);
      if (isNewClassTier) {
        await upsertAvailableClassesSettingToSupabase(nextClasses);
      }
      setSupabaseStatus('connected');
      setSupabaseMessage(`تم حفظ الفرع "${fullBranch.name}" ومساحاته في Supabase بنجاح ✓`);
    });

    return fullBranch;
  };

  const updateBranch = (id: string, updatedData: Partial<Branch>) => {
    const existingBranch = branches.find(b => b.id === id || (updatedData.code && b.code === updatedData.code));
    const originalCode = existingBranch?.code;
    const mergedBranch: Branch = existingBranch
      ? { ...existingBranch, ...updatedData, id: existingBranch.id }
      : ({ ...updatedData, id } as Branch);

    const nextBranches = branches.map(b => (b.id === id ? mergedBranch : b));
    setBranches(nextBranches);

    const isNewClassTier = Boolean(updatedData.classTier && !availableClasses.includes(updatedData.classTier));
    const nextClasses = isNewClassTier && updatedData.classTier
      ? [...availableClasses, updatedData.classTier]
      : availableClasses;
    if (isNewClassTier) {
      setAvailableClasses(nextClasses);
    }

    // إذا تم تغيير كلاس الفرع، نحدّث أسعار المساحات الإعلانية لهذا الفرع دفعة واحدة (Bulk)
    const changedSlots: BranchSpaceSlot[] = [];
    if (updatedData.classTier && existingBranch && updatedData.classTier !== existingBranch.classTier) {
      const today = todayInCairo();
      setBranchSlots(prev =>
        prev.map(slot => {
          const isSameBranch =
            slot.branchId === mergedBranch.id ||
            extractBranchCodeFromId(slot.branchId)?.toUpperCase() === mergedBranch.code.toUpperCase();
          if (!isSameBranch) return slot;
          const nextPrice = getSpacePriceForClass(slot.slotType, mergedBranch.classTier, spaceCategories);
          const updatedSlot = { ...slot, monthlyPrice: nextPrice, lastUpdated: today };
          changedSlots.push(updatedSlot);
          return updatedSlot;
        })
      );
      if (changedSlots.length > 0) {
        bulkUpsertBranchSlotsToSupabase(changedSlots, nextBranches);
      }
    }

    if (updatedData.name) {
      setBookings(prev => prev.map(b => b.branchId === id ? { ...b, branchName: updatedData.name! } : b));
      setEvents(prev => prev.map(e => e.branchId === id ? { ...e, branchName: updatedData.name! } : e));
      setPermanentPromoters(prev => prev.map(pp => pp.branchId === id ? { ...pp, branchName: updatedData.name! } : pp));
      setInspections(prev => prev.map(i => i.branchId === id ? { ...i, branchName: updatedData.name! } : i));
      setFieldReports(prev => prev.map(r => r.branchId === id ? { ...r, branchName: updatedData.name! } : r));
    }
    if (updatedData.code) {
      setInspections(prev => prev.map(i => i.branchId === id ? { ...i, branchCode: updatedData.code! } : i));
    }

    updateBranchInSupabase(id, mergedBranch, originalCode).then(res => {
      if (res.success) {
        const finalId = res.id || id;
        const syncedBranches = nextBranches.map(b => (b.id === id ? { ...mergedBranch, id: finalId } : b));
        if (finalId !== id) {
          setBranches(syncedBranches);
        }
        if (isNewClassTier) {
          upsertAvailableClassesSettingToSupabase(nextClasses);
        }
        setSupabaseStatus('connected');
        setSupabaseMessage(`تم حفظ تعديلات الفرع "${mergedBranch.name}" (${mergedBranch.classTier}) في Supabase بنجاح ✓`);
      } else {
        setSupabaseMessage(res.error || 'تعذر حفظ تعديلات الفرع حالياً. يرجى المحاولة مرة أخرى.');
      }
    });
  };

  const deleteBranch = async (id: string): Promise<{ success: boolean; error?: string }> => {
    const previousBranches = branchesRef.current;
    const branchToDelete = previousBranches.find(b => b.id === id);
    const nextBranches = previousBranches.filter(b => b.id !== id);

    // الحذف السحابي أولاً مع تنظيف جميع السجلات التابعة بعمليات جماعية في الجداول الحقيقية
    if (getSupabaseConfig().isConfigured) {
      const cloudRes = await deleteBranchFromSupabase(id, branchToDelete?.code);
      if (!cloudRes.success) {
        const errMsg = cloudRes.error || 'تعذر حذف الفرع حالياً. يرجى المحاولة مرة أخرى.';
        setSupabaseMessage(`تعذر حذف الفرع "${branchToDelete?.name || ''}": ${errMsg}`);
        notifyEventsAction('error', errMsg);
        return { success: false, error: errMsg };
      }
    }

    const graceUntil = Date.now() + DELETE_GRACE_MS;
    const nextSlots = branchSlotsRef.current.filter(s => {
      if (s.branchId === id) {
        recentlyDeletedSlotsRef.current.set(s.id, graceUntil);
        return false;
      }
      return true;
    });
    const nextBookings = bookingsRef.current.filter(bk => {
      if (bk.branchId === id) {
        recentlyDeletedBookingsRef.current.set(bk.id, graceUntil);
        return false;
      }
      return true;
    });
    const nextEvents = eventsRef.current.filter(ev => {
      if (ev.branchId === id) {
        recentlyDeletedEventsRef.current.set(ev.id, graceUntil);
        return false;
      }
      return true;
    });
    const nextPromoters = permanentPromotersRef.current.filter(pp => {
      if (pp.branchId === id) {
        recentlyDeletedPromoterIdsRef.current.set(pp.id, graceUntil);
        return false;
      }
      return true;
    });
    const nextInspections = inspectionsRef.current.filter(insp => {
      if (insp.branchId === id) {
        recentlyDeletedInspectionsRef.current.set(insp.id, graceUntil);
        return false;
      }
      return true;
    });

    branchesRef.current = nextBranches;
    branchSlotsRef.current = nextSlots;
    bookingsRef.current = nextBookings;
    eventsRef.current = nextEvents;
    permanentPromotersRef.current = nextPromoters;
    inspectionsRef.current = nextInspections;

    setBranches(nextBranches);
    setBranchSlots(nextSlots);
    setBookings(nextBookings);
    setEvents(nextEvents);
    setPermanentPromoters(nextPromoters);
    setInspections(nextInspections);
    setFieldReports(prev => prev.filter(rep => rep.branchId !== id));

    if (selectedBranchId === id) {
      setSelectedBranchId(null);
    }

    setSupabaseStatus('connected');
    setSupabaseMessage(`تم حذف الفرع "${branchToDelete?.name || id}" نهائياً من قاعدة البيانات ✓`);
    notifyEventsAction('success', `تم حذف الفرع "${branchToDelete?.name || id}" نهائياً بنجاح ✓`);

    return { success: true };
  };

  const addBooking = (newBooking: Omit<SpaceBooking, 'id' | 'contractNumber' | 'createdAt'>): SpaceBooking => {
    const id = toDeterministicUuid(generateEntityUuid(), '3');
    const bookingYearMatch = (newBooking.startDate || '').match(/^(\d{4})-/);
    const bookingYear = bookingYearMatch ? bookingYearMatch[1] : String(currentYearInCairo());
    const fallbackContractNumber = `TAY-REQ-${bookingYear}-${Math.floor(100 + Math.random() * 900)}`;
    const resolvedBranchId = matchBranchIdToCloud(newBooking.branchId, branches, newBooking.branchName);
    const safeArtworkUrl = sanitizeMediaUrlForDb(newBooking.artworkUrl, '') || undefined;
    const fullBooking: SpaceBooking = {
      ...newBooking,
      artworkUrl: safeArtworkUrl,
      branchId: resolvedBranchId,
      id,
      contractNumber: fallbackContractNumber,
      createdAt: todayInCairo()
    };
    setBookings(prev => [fullBooking, ...prev]);
    (async () => {
      const seqCode = await nextSequenceCodeViaRpc('contract');
      const finalContractNumber = seqCode || fallbackContractNumber;
      const finalBooking: SpaceBooking =
        finalContractNumber !== fallbackContractNumber
          ? { ...fullBooking, contractNumber: finalContractNumber }
          : fullBooking;
      if (finalContractNumber !== fallbackContractNumber) {
        setBookings(prev => prev.map(b => (b.id === id ? finalBooking : b)));
      }
      const ok = await upsertBookingToSupabase(finalBooking, branches, companies);
      if (ok) {
        setSupabaseStatus('connected');
        setSupabaseMessage(`تم حفظ العقد "${finalContractNumber}" في قاعدة بيانات Supabase بنجاح ✓`);
      }
    })();

    const newReport: FieldTaskReport = {
      id: toDeterministicUuid(generateEntityUuid(), '7'),
      branchId: resolvedBranchId,
      branchName: newBooking.branchName,
      title: `طلب حجز جديد: ${newBooking.spaceType} لشركة ${newBooking.companyName}`,
      category: newBooking.spaceType.includes('واجهة') ? 'تركيب واجهة' : 'تجهيز أرفف',
      assignedStaff: 'إدارة التسويق المركزية',
      timestamp: 'الآن - حجز إلكتروني',
      photoUrl: safeArtworkUrl || (newBooking.spaceType.includes('واجهة') ? 'facade' : 'shelf'),
      status: 'pending',
      notes: `بقيمة ${newBooking.agreedPrice.toLocaleString('ar-EG')} ج.م - المدة من ${newBooking.startDate} إلى ${newBooking.endDate}`,
      companyName: newBooking.companyName
    };
    setFieldReports(prev => [newReport, ...prev]);
    upsertFieldReportToSupabase(newReport, branches);

    return fullBooking;
  };

  const updateBooking = (id: string, updatedBooking: Partial<SpaceBooking>) => {
    const existing = bookings.find(b => b.id === id);
    if (existing) {
      const updated = { ...existing, ...updatedBooking };
      setBookings(prev => prev.map(b => (b.id === id ? updated : b)));
      upsertBookingToSupabase(updated, branches, companies).then(ok => {
        if (ok) {
          setSupabaseStatus('connected');
          setSupabaseMessage(`تم حفظ تعديلات العقد "${updated.contractNumber}" في Supabase ✓`);
        }
      });
    } else {
      setBookings(prev => prev.map(b => (b.id === id ? { ...b, ...updatedBooking } : b)));
    }
  };

  const updateBookingStatus = (id: string, status: SpaceBooking['status']) => {
    const existing = bookings.find(b => b.id === id);
    if (existing) {
      const updated = { ...existing, status };
      setBookings(prev => prev.map(b => (b.id === id ? updated : b)));
      upsertBookingToSupabase(updated, branches, companies).then(ok => {
        if (ok) {
          setSupabaseStatus('connected');
          setSupabaseMessage(`تم تحديث حالة العقد "${updated.contractNumber}" في Supabase ✓`);
        }
      });
    } else {
      setBookings(prev => prev.map(b => (b.id === id ? { ...b, status } : b)));
    }
  };

  const preliminaryApproveBooking = (id: string) => {
    const existing = bookings.find(b => b.id === id);
    if (!existing) return;
    const approverName = currentUser?.name || 'مدير إدارة التسويق';
    const nowDate = todayInCairo();
    const updated: SpaceBooking = {
      ...existing,
      status: 'preliminary_approved',
      preliminaryApprovedBy: approverName,
      preliminaryApprovedAt: nowDate
    };
    setBookings(prev => prev.map(b => (b.id === id ? updated : b)));
    upsertBookingToSupabase(updated, branches, companies).then(ok => {
      if (ok) {
        setSupabaseStatus('connected');
        setSupabaseMessage(`تم تسجيل الموافقة المبدئية على العقد "${updated.contractNumber}" ورفعه للإدارة العليا ✓`);
      }
    });
  };

  const finalApproveBooking = (id: string) => {
    const existing = bookings.find(b => b.id === id);
    if (!existing) return;
    const approverName = currentUser?.name || 'الإدارة العليا';
    const nowDate = todayInCairo();
    const updated: SpaceBooking = {
      ...existing,
      status: 'active',
      preliminaryApprovedBy: existing.preliminaryApprovedBy || 'مدير إدارة التسويق',
      preliminaryApprovedAt: existing.preliminaryApprovedAt || nowDate,
      finalApprovedBy: approverName,
      finalApprovedAt: nowDate
    };
    setBookings(prev => prev.map(b => (b.id === id ? updated : b)));
    upsertBookingToSupabase(updated, branches, companies).then(ok => {
      if (ok) {
        setSupabaseStatus('connected');
        setSupabaseMessage(`تم الاعتماد النهائي للعقد "${updated.contractNumber}" من الإدارة العليا وتفعيله رسمياً ✓`);
      }
    });
  };

  const deleteBooking = (id: string) => {
    const previous = bookingsRef.current.find(b => b.id === id);
    if (!previous) return;

    pendingDeletedBookingIdsRef.current.add(id);
    const nextBookings = bookingsRef.current.filter(b => b.id !== id);
    bookingsRef.current = nextBookings;
    setBookings(nextBookings);

    deleteBookingDetailedFromSupabase(id).then(res => {
      pendingDeletedBookingIdsRef.current.delete(id);
      if (res.success) {
        recentlyDeletedBookingsRef.current.set(id, Date.now() + DELETE_GRACE_MS);
        setSupabaseStatus('connected');
        setSupabaseMessage(`تم حذف الحجز "${previous.contractNumber}" نهائياً ✓`);
        notifyEventsAction('success', `تم حذف الحجز "${previous.contractNumber}" بنجاح ✓`);
      } else {
        recentlyDeletedBookingsRef.current.delete(id);
        const restored = [previous, ...bookingsRef.current.filter(b => b.id !== id)];
        bookingsRef.current = restored;
        setBookings(restored);
        const errMsg = res.error || 'تعذر حذف الحجز حالياً. يرجى المحاولة مرة أخرى.';
        setSupabaseMessage(errMsg);
        notifyEventsAction('error', errMsg);
      }
    });
  };

  const buildNewEventRecord = (newEvent: Omit<MarketingEvent, 'id'>): {
    fullEvent: MarketingEvent;
    activeBranches: Branch[];
    activeCompanies: PartnerCompany[];
  } => {
    const id = toDeterministicUuid(generateEntityUuid(), '4');
    const activeBranches = branchesRef.current;
    const activeCompanies = companiesRef.current;
    const isSpecialSelling =
      newEvent.sellingBranchType === 'main' ||
      newEvent.sellingBranchType === 'event' ||
      newEvent.branchId === 'MAIN' ||
      newEvent.branchId === 'EVENT';
    const resolvedBranchId = isSpecialSelling
      ? (newEvent.sellingBranchId || newEvent.branchId)
      : matchBranchIdToCloud(newEvent.branchId, activeBranches, newEvent.branchName);
    const safeStartDate = newEvent.startDate || todayInCairo();
    const safeEndDate = newEvent.endDate && newEvent.endDate >= safeStartDate ? newEvent.endDate : safeStartDate;
    const parsedMonth = newEvent.targetMonth || (safeStartDate ? Number(safeStartDate.split('-')[1]) : 10);
    const defaultPrefix = newEvent.scope === 'internal_branch' ? 'TAY-IN' : 'TAY-OUT';
    const eventYearMatch = safeStartDate.match(/^(\d{4})-/);
    const eventYear = eventYearMatch ? eventYearMatch[1] : String(currentYearInCairo());
    const generatedReqNum =
      newEvent.requestNumber ||
      `${defaultPrefix}-${eventYear}-${Math.floor(100000 + Math.random() * 900000)}`;
    const createdAtTs = new Date().toISOString();
    const initialAuditEntry: EventAuditLogEntry = {
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      action: 'created',
      actorName: currentUser?.name || newEvent.requesterName || newEvent.companyName || 'رابط الحجز الخارجي',
      actorRole: currentUser ? ROLE_LABELS_AR[currentUser.role] : 'شركة حاجزة (رابط خارجي)',
      toStatus: newEvent.approvalStatus || 'pending_approval',
      note: newEvent.requestNumber ? `تم إنشاء الطلب برقم مرجعي ${newEvent.requestNumber}` : 'تم تسجيل الفعالية',
      timestamp: createdAtTs
    };
    const fullEvent: MarketingEvent = {
      ...newEvent,
      startDate: safeStartDate,
      endDate: safeEndDate,
      branchId: resolvedBranchId,
      targetMonth: parsedMonth,
      requestNumber: generatedReqNum,
      approvalStatus: newEvent.approvalStatus || 'pending_approval',
      auditLog: [...(newEvent.auditLog || []), initialAuditEntry],
      id
    };
    return { fullEvent, activeBranches, activeCompanies };
  };

  const addEvent = (newEvent: Omit<MarketingEvent, 'id'>): MarketingEvent => {
    const { fullEvent, activeBranches, activeCompanies } = buildNewEventRecord(newEvent);
    const id = fullEvent.id;

    pendingEventMutationIdsRef.current.add(id);
    const nextEvents = [fullEvent, ...eventsRef.current];
    eventsRef.current = nextEvents;
    setEvents(nextEvents);

    (async () => {
      let eventToSave = fullEvent;
      if (!newEvent.requestNumber) {
        const seqCode = await nextSequenceCodeViaRpc(
          fullEvent.scope === 'internal_branch' ? 'event_indoor' : 'event_outdoor'
        );
        if (seqCode) {
          eventToSave = { ...fullEvent, requestNumber: seqCode };
          const patched = eventsRef.current.map(e => (e.id === id ? eventToSave : e));
          eventsRef.current = patched;
          setEvents(patched);
        }
      }
      const res = await upsertEventDetailedToSupabase(eventToSave, activeBranches, activeCompanies);
      pendingEventMutationIdsRef.current.delete(id);
      if (res.success) {
        setSupabaseStatus('connected');
        setSupabaseMessage(`تم حفظ الفعالية "${eventToSave.title}" في قاعدة بيانات Supabase بنجاح ✓`);
        setLastEventsSyncAt(nowTimeInCairo(true));
      } else {
        setSupabaseMessage(res.error || 'تعذر حفظ بيانات الفعالية حالياً. يرجى المحاولة مرة أخرى.');
      }
    })();
    return fullEvent;
  };

  const addEventAsync = async (
    newEvent: Omit<MarketingEvent, 'id'>
  ): Promise<{ event: MarketingEvent; success: boolean; error?: string }> => {
    const seqCode = !newEvent.requestNumber
      ? await nextSequenceCodeViaRpc(newEvent.scope === 'internal_branch' ? 'event_indoor' : 'event_outdoor')
      : null;
    const { fullEvent, activeBranches, activeCompanies } = buildNewEventRecord(
      seqCode ? { ...newEvent, requestNumber: seqCode } : newEvent
    );
    const id = fullEvent.id;

    pendingEventMutationIdsRef.current.add(id);
    const res = await upsertEventDetailedToSupabase(fullEvent, activeBranches, activeCompanies);
    pendingEventMutationIdsRef.current.delete(id);

    if (res.success) {
      const nextEvents = [fullEvent, ...eventsRef.current.filter(e => e.id !== id)];
      eventsRef.current = nextEvents;
      setEvents(nextEvents);
      setSupabaseStatus('connected');
      setSupabaseMessage(`تم حفظ الفعالية "${fullEvent.title}" في قاعدة بيانات Supabase بنجاح ✓`);
      setLastEventsSyncAt(nowTimeInCairo(true));
      return { event: fullEvent, success: true };
    }

    const friendlyErr = res.error || 'تعذر إرسال طلب الحجز حالياً. يرجى المحاولة مرة أخرى.';
    setSupabaseMessage(friendlyErr);
    return {
      event: fullEvent,
      success: false,
      error: friendlyErr
    };
  };

  const updateEvent = (id: string, updatedData: Partial<MarketingEvent>) => {
    const existing = eventsRef.current.find(e => e.id === id);
    if (!existing) return;

    const activeBranches = branchesRef.current;
    const activeCompanies = companiesRef.current;
    const nextScope = updatedData.scope || existing.scope;
    const nextSellingType =
      updatedData.sellingBranchType !== undefined ? updatedData.sellingBranchType : existing.sellingBranchType;
    const rawNextBranchId = updatedData.branchId !== undefined ? updatedData.branchId : existing.branchId;
    const rawNextBranchName = updatedData.branchName !== undefined ? updatedData.branchName : existing.branchName;
    const isSpecialSelling =
      nextScope === 'outdoor_campaign' &&
      (nextSellingType === 'main' ||
        nextSellingType === 'event' ||
        rawNextBranchId === 'MAIN' ||
        rawNextBranchId === 'EVENT');
    const resolvedBranchId = isSpecialSelling
      ? rawNextBranchId
      : matchBranchIdToCloud(rawNextBranchId, activeBranches, rawNextBranchName);

    const nextStartDate = updatedData.startDate || existing.startDate;
    const rawEndDate = updatedData.endDate || existing.endDate || nextStartDate;
    const nextEndDate = rawEndDate >= nextStartDate ? rawEndDate : nextStartDate;
    const derivedMonth =
      updatedData.targetMonth || (nextStartDate ? Number(nextStartDate.split('-')[1]) : existing.targetMonth);

    const updated: MarketingEvent = {
      ...existing,
      ...updatedData,
      branchId: resolvedBranchId,
      startDate: nextStartDate,
      endDate: nextEndDate,
      targetMonth: derivedMonth
    };

    pendingEventMutationIdsRef.current.add(id);
    eventsSyncSeqRef.current += 1;
    const nextEvents = eventsRef.current.map(e => (e.id === id ? updated : e));
    eventsRef.current = nextEvents;
    setEvents(nextEvents);

    upsertEventDetailedToSupabase(updated, activeBranches, activeCompanies).then(res => {
      pendingEventMutationIdsRef.current.delete(id);
      if (res.success) {
        recentlySavedEventsRef.current.set(id, { event: updated, expiresAt: Date.now() + 6000 });
        setSupabaseStatus('connected');
        setSupabaseMessage(`تم تحديث بيانات الفعالية "${updated.title}" بنجاح ✓`);
        notifyEventsAction('success', `تم حفظ التعديل على "${updated.title}" بنجاح ✓`);
        setLastEventsSyncAt(nowTimeInCairo(true));
      } else {
        recentlySavedEventsRef.current.delete(id);
        const rolledBack = eventsRef.current.map(e => (e.id === id ? existing : e));
        eventsRef.current = rolledBack;
        setEvents(rolledBack);
        const errMsg = res.error || 'تعذر حفظ التعديلات حالياً. يرجى التأكد من اتصال الإنترنت والمحاولة مرة أخرى.';
        setSupabaseMessage(errMsg);
        notifyEventsAction('error', errMsg);
      }
    });
  };

  const resubmitRejectedEventAsync = async (
    eventId: string,
    payload: {
      branchId: string;
      branchName: string;
      startDate?: string;
      endDate?: string;
      customerNote?: string;
    }
  ): Promise<{ event?: MarketingEvent; success: boolean; error?: string }> => {
    const existing = eventsRef.current.find(e => e.id === eventId);
    if (!existing) {
      return { success: false, error: 'تعذر العثور على الطلب المحدد. يرجى تحديث الصفحة والمحاولة مرة أخرى.' };
    }
    if (existing.approvalStatus !== 'rejected') {
      return { success: false, error: 'لا يمكن تعديل الفرع إلا للطلبات المرفوضة فقط.' };
    }

    const activeBranches = branchesRef.current;
    const activeCompanies = companiesRef.current;
    const resolvedBranchId = matchBranchIdToCloud(payload.branchId, activeBranches, payload.branchName);
    const nextStartDate = payload.startDate || existing.startDate;
    const rawEndDate = payload.endDate || existing.endDate || nextStartDate;
    const nextEndDate = rawEndDate >= nextStartDate ? rawEndDate : nextStartDate;
    const derivedMonth = nextStartDate ? Number(nextStartDate.split('-')[1]) || existing.targetMonth : existing.targetMonth;

    const oldBranchName = existing.branchName;
    const cleanNewBranchName = payload.branchName.trim() || oldBranchName;
    const nextTitle = existing.title.includes(`(${oldBranchName})`)
      ? existing.title.replace(`(${oldBranchName})`, `(${cleanNewBranchName})`)
      : existing.title;

    const trimmedCustomerNote = (payload.customerNote || '').trim();
    const auditNote = [
      `تم تغيير الفرع من "${oldBranchName}" (${existing.startDate} ← ${existing.endDate}) إلى "${cleanNewBranchName}" (${nextStartDate} ← ${nextEndDate}) وإعادة إرسال الطلب للمراجعة.`,
      trimmedCustomerNote ? `ملاحظة صاحب الطلب: ${trimmedCustomerNote}` : ''
    ]
      .filter(Boolean)
      .join(' | ');

    const nextNotes = trimmedCustomerNote
      ? `${existing.notes ? `${existing.notes}\n` : ''}[تعديل فرع من صاحب الطلب إلى: ${cleanNewBranchName} — ${trimmedCustomerNote}]`
      : existing.notes;

    const prevAudit = Array.isArray(existing.auditLog) ? existing.auditLog : [];
    const newEntry: EventAuditLogEntry = {
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      action: 'updated',
      actorName: existing.requesterName || existing.companyName || 'صاحب الطلب',
      actorRole: 'صاحب الطلب (رابط المتابعة)',
      fromStatus: 'rejected',
      toStatus: 'pending_approval',
      note: auditNote,
      timestamp: new Date().toISOString()
    };
    const nextAudit: EventAuditLogEntry[] = [...prevAudit, newEntry].slice(-40);

    const updated: MarketingEvent = {
      ...existing,
      title: nextTitle,
      branchId: resolvedBranchId,
      branchName: cleanNewBranchName,
      branchIds: [resolvedBranchId],
      branchNames: [cleanNewBranchName],
      startDate: nextStartDate,
      endDate: nextEndDate,
      targetMonth: derivedMonth,
      status: 'scheduled',
      approvalStatus: 'pending_approval',
      preliminaryApprovedBy: undefined,
      preliminaryApprovedAt: undefined,
      finalApprovedBy: undefined,
      finalApprovedAt: undefined,
      adminResponseNote: undefined,
      adminRespondedBy: undefined,
      adminRespondedAt: undefined,
      notes: nextNotes,
      auditLog: nextAudit
    };

    pendingEventMutationIdsRef.current.add(eventId);
    try {
      eventsSyncSeqRef.current += 1;
      const res = await upsertEventDetailedToSupabase(updated, activeBranches, activeCompanies);
      if (res.success) {
        recentlySavedEventsRef.current.set(eventId, { event: updated, expiresAt: Date.now() + 6000 });
        const nextEvents = eventsRef.current.map(e => (e.id === eventId ? updated : e));
        eventsRef.current = nextEvents;
        setEvents(nextEvents);
        setSupabaseStatus('connected');
        setLastEventsSyncAt(nowTimeInCairo(true));
        return { event: updated, success: true };
      }
      return {
        success: false,
        error: res.error || 'تعذر حفظ تعديل الفرع وإعادة إرسال الطلب حالياً. يرجى المحاولة مرة أخرى.'
      };
    } finally {
      pendingEventMutationIdsRef.current.delete(eventId);
    }
  };

  const deleteEvent = (id: string) => {
    const previous = eventsRef.current.find(e => e.id === id) || events.find(e => e.id === id);
    if (!previous) return;

    pendingDeletedEventIdsRef.current.add(id);
    pendingEventMutationIdsRef.current.add(id);
    eventsSyncSeqRef.current += 1;
    recentlySavedEventsRef.current.delete(id);
    const nextEvents = eventsRef.current.filter(e => e.id !== id);
    eventsRef.current = nextEvents;
    setEvents(nextEvents);

    deleteEventDetailedFromSupabase(id).then(res => {
      pendingEventMutationIdsRef.current.delete(id);
      if (res.success) {
        pendingDeletedEventIdsRef.current.delete(id);
        recentlyDeletedEventsRef.current.set(id, Date.now() + DELETE_GRACE_MS);
        setSupabaseStatus('connected');
        setSupabaseMessage(`تم حذف الفعالية "${previous.title}" نهائياً ✓`);
        notifyEventsAction('success', `تم حذف "${previous.title}" نهائياً بنجاح ✓`);
        setLastEventsSyncAt(nowTimeInCairo(true));
      } else {
        pendingDeletedEventIdsRef.current.delete(id);
        recentlyDeletedEventsRef.current.delete(id);
        const restored = [previous, ...eventsRef.current.filter(e => e.id !== id)];
        eventsRef.current = restored;
        setEvents(restored);
        const errMsg = res.error || 'تعذر حذف الفعالية حالياً. يرجى المحاولة مرة أخرى.';
        setSupabaseMessage(errMsg);
        notifyEventsAction('error', errMsg);
      }
    });
  };

  const appendEventAudit = (
    existing: MarketingEvent,
    entry: Omit<EventAuditLogEntry, 'id' | 'timestamp'>
  ): EventAuditLogEntry[] => {
    const prev = Array.isArray(existing.auditLog) ? existing.auditLog : [];
    return [
      ...prev,
      {
        ...entry,
        id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: new Date().toISOString()
      }
    ].slice(-40);
  };

  const updateEventStatus = (id: string, status: MarketingEvent['status']) => {
    const existing = eventsRef.current.find(e => e.id === id);
    if (!existing) return;
    const updated: MarketingEvent = {
      ...existing,
      status,
      auditLog: appendEventAudit(existing, {
        action: 'status_changed',
        actorName: currentUser?.name || 'إدارة التسويق',
        actorRole: currentUser ? ROLE_LABELS_AR[currentUser.role] : undefined,
        fromStatus: existing.status,
        toStatus: status,
        note: `تم تغيير حالة التنفيذ إلى: ${status}`
      })
    };

    pendingEventMutationIdsRef.current.add(id);
    eventsSyncSeqRef.current += 1;
    const nextEvents = eventsRef.current.map(e => (e.id === id ? updated : e));
    eventsRef.current = nextEvents;
    setEvents(nextEvents);

    upsertEventDetailedToSupabase(updated, branchesRef.current, companiesRef.current).then(res => {
      pendingEventMutationIdsRef.current.delete(id);
      if (!res.success) {
        recentlySavedEventsRef.current.delete(id);
        const rolledBack = eventsRef.current.map(e => (e.id === id ? existing : e));
        eventsRef.current = rolledBack;
        setEvents(rolledBack);
        const errMsg = res.error || 'تعذر تحديث الحالة حالياً. يرجى المحاولة مرة أخرى.';
        setSupabaseMessage(errMsg);
        notifyEventsAction('error', errMsg);
      } else {
        recentlySavedEventsRef.current.set(id, { event: updated, expiresAt: Date.now() + 6000 });
      }
    });
  };

  const preliminaryApproveEvent = (id: string) => {
    const existing = eventsRef.current.find(e => e.id === id);
    if (!existing) return;
    const approverName = currentUser?.name || 'مدير إدارة التسويق';
    const nowDate = todayInCairo();
    const updated: MarketingEvent = {
      ...existing,
      approvalStatus: 'preliminary_approved',
      preliminaryApprovedBy: approverName,
      preliminaryApprovedAt: nowDate,
      auditLog: appendEventAudit(existing, {
        action: 'preliminary_approved',
        actorName: approverName,
        actorRole: currentUser ? ROLE_LABELS_AR[currentUser.role] : undefined,
        fromStatus: existing.approvalStatus || 'pending_approval',
        toStatus: 'preliminary_approved',
        note: 'موافقة مبدئية على الفعالية'
      })
    };

    pendingEventMutationIdsRef.current.add(id);
    eventsSyncSeqRef.current += 1;
    const nextEvents = eventsRef.current.map(e => (e.id === id ? updated : e));
    eventsRef.current = nextEvents;
    setEvents(nextEvents);

    upsertEventDetailedToSupabase(updated, branchesRef.current, companiesRef.current).then(res => {
      pendingEventMutationIdsRef.current.delete(id);
      if (!res.success) {
        recentlySavedEventsRef.current.delete(id);
        const rolledBack = eventsRef.current.map(e => (e.id === id ? existing : e));
        eventsRef.current = rolledBack;
        setEvents(rolledBack);
        const errMsg = res.error || 'تعذر حفظ الموافقة المبدئية حالياً. يرجى المحاولة مرة أخرى.';
        setSupabaseMessage(errMsg);
        notifyEventsAction('error', errMsg);
      } else {
        recentlySavedEventsRef.current.set(id, { event: updated, expiresAt: Date.now() + 6000 });
        setSupabaseMessage(`تم حفظ الموافقة المبدئية للفعالية "${updated.title}" ✓`);
        notifyEventsAction('success', `تم حفظ الموافقة المبدئية للفعالية "${updated.title}" ✓`);
      }
    });
  };

  const finalApproveEvent = (id: string) => {
    const existing = eventsRef.current.find(e => e.id === id);
    if (!existing) return;
    const approverName = currentUser?.name || 'الإدارة العليا';
    const nowDate = todayInCairo();
    const updated: MarketingEvent = {
      ...existing,
      approvalStatus: 'approved',
      preliminaryApprovedBy: existing.preliminaryApprovedBy || 'مدير إدارة التسويق',
      preliminaryApprovedAt: existing.preliminaryApprovedAt || nowDate,
      finalApprovedBy: approverName,
      finalApprovedAt: nowDate,
      auditLog: appendEventAudit(existing, {
        action: 'approved',
        actorName: approverName,
        actorRole: currentUser ? ROLE_LABELS_AR[currentUser.role] : undefined,
        fromStatus: existing.approvalStatus || 'pending_approval',
        toStatus: 'approved',
        note: 'اعتماد وموافقة نهائية على الفعالية'
      })
    };

    pendingEventMutationIdsRef.current.add(id);
    eventsSyncSeqRef.current += 1;
    const nextEvents = eventsRef.current.map(e => (e.id === id ? updated : e));
    eventsRef.current = nextEvents;
    setEvents(nextEvents);

    upsertEventDetailedToSupabase(updated, branchesRef.current, companiesRef.current).then(res => {
      pendingEventMutationIdsRef.current.delete(id);
      if (!res.success) {
        recentlySavedEventsRef.current.delete(id);
        const rolledBack = eventsRef.current.map(e => (e.id === id ? existing : e));
        eventsRef.current = rolledBack;
        setEvents(rolledBack);
        const errMsg = res.error || 'تعذر حفظ الاعتماد النهائي حالياً. يرجى المحاولة مرة أخرى.';
        setSupabaseMessage(errMsg);
        notifyEventsAction('error', errMsg);
      } else {
        recentlySavedEventsRef.current.set(id, { event: updated, expiresAt: Date.now() + 6000 });
        setSupabaseMessage(`تم الاعتماد النهائي للفعالية "${updated.title}" ✓`);
        notifyEventsAction('success', `تم الاعتماد النهائي للفعالية "${updated.title}" ✓`);
      }
    });
  };

  const respondToEventRequest = (
    ids: string | string[],
    payload: {
      approvalStatus: NonNullable<MarketingEvent['approvalStatus']>;
      adminResponseNote: string;
      eventStatus?: MarketingEvent['status'];
      noteOnlyIds?: string[];
    }
  ) => {
    const idList = Array.isArray(ids) ? ids : [ids];
    const noteOnlyList = Array.isArray(payload.noteOnlyIds) ? payload.noteOnlyIds : [];
    const trimmedNote = payload.adminResponseNote.trim();
    if (idList.length === 0 && (!trimmedNote || noteOnlyList.length === 0)) return;
    const idSet = new Set(idList);
    const noteOnlySet = new Set(noteOnlyList.filter(nid => !idSet.has(nid)));
    const responderName = currentUser?.name || 'إدارة التسويق - طاي جروب';
    const nowDate = todayInCairo();
    const nowTime = nowTimeInCairo(false);
    const respondedTimestamp = `${nowDate} (${nowTime})`;

    // حساب القائمة المحدثة مباشرة خارج setEvents لتجنب أخطاء React StrictMode/Batching
    const previousById = new Map<string, MarketingEvent>();
    const updatedEventsList: MarketingEvent[] = [];
    const nextEvents = eventsRef.current.map(ev => {
      if (noteOnlySet.has(ev.id) && trimmedNote) {
        previousById.set(ev.id, ev);
        const nextNoteOnly: MarketingEvent = {
          ...ev,
          adminResponseNote: trimmedNote,
          adminRespondedBy: responderName,
          adminRespondedAt: respondedTimestamp,
          auditLog: appendEventAudit(ev, {
            action: 'replied',
            actorName: responderName,
            actorRole: currentUser ? ROLE_LABELS_AR[currentUser.role] : undefined,
            fromStatus: ev.approvalStatus || 'pending_approval',
            toStatus: ev.approvalStatus || 'pending_approval',
            note: trimmedNote
          })
        };
        updatedEventsList.push(nextNoteOnly);
        return nextNoteOnly;
      }

      if (!idSet.has(ev.id)) return ev;
      previousById.set(ev.id, ev);
      const auditAction: EventAuditLogEntry['action'] =
        payload.approvalStatus === 'approved'
          ? 'approved'
          : payload.approvalStatus === 'preliminary_approved'
          ? 'preliminary_approved'
          : payload.approvalStatus === 'rejected'
          ? 'rejected'
          : 'replied';
      const next: MarketingEvent = {
        ...ev,
        approvalStatus: payload.approvalStatus,
        adminResponseNote: trimmedNote,
        adminRespondedBy: responderName,
        adminRespondedAt: respondedTimestamp,
        status:
          payload.eventStatus ||
          (payload.approvalStatus === 'rejected' ? 'postponed' : ev.status),
        preliminaryApprovedBy:
          payload.approvalStatus === 'preliminary_approved'
            ? responderName
            : payload.approvalStatus === 'approved'
            ? ev.preliminaryApprovedBy || responderName
            : ev.preliminaryApprovedBy,
        preliminaryApprovedAt:
          payload.approvalStatus === 'preliminary_approved'
            ? nowDate
            : payload.approvalStatus === 'approved'
            ? ev.preliminaryApprovedAt || nowDate
            : ev.preliminaryApprovedAt,
        finalApprovedBy:
          payload.approvalStatus === 'approved' ? responderName : ev.finalApprovedBy,
        finalApprovedAt:
          payload.approvalStatus === 'approved' ? nowDate : ev.finalApprovedAt,
        auditLog: appendEventAudit(ev, {
          action: auditAction,
          actorName: responderName,
          actorRole: currentUser ? ROLE_LABELS_AR[currentUser.role] : undefined,
          fromStatus: ev.approvalStatus || 'pending_approval',
          toStatus: payload.approvalStatus,
          note: trimmedNote
        })
      };
      updatedEventsList.push(next);
      return next;
    });

    if (updatedEventsList.length === 0) return;

    updatedEventsList.forEach(ev => pendingEventMutationIdsRef.current.add(ev.id));
    eventsSyncSeqRef.current += 1;
    eventsRef.current = nextEvents;
    setEvents(nextEvents);

    Promise.all(
      updatedEventsList.map(uEv =>
        upsertEventDetailedToSupabase(uEv, branchesRef.current, companiesRef.current).then(res => ({
          id: uEv.id,
          updatedEv: uEv,
          res
        }))
      )
    ).then(results => {
      const failedIds = new Set<string>();
      let firstError = '';
      results.forEach(({ id, updatedEv, res }) => {
        pendingEventMutationIdsRef.current.delete(id);
        if (!res.success) {
          recentlySavedEventsRef.current.delete(id);
          failedIds.add(id);
          if (!firstError && res.error) firstError = res.error;
        } else {
          recentlySavedEventsRef.current.set(id, { event: updatedEv, expiresAt: Date.now() + 6000 });
        }
      });

      if (failedIds.size > 0) {
        const rolledBack = eventsRef.current.map(ev => {
          if (failedIds.has(ev.id)) {
            return previousById.get(ev.id) || ev;
          }
          return ev;
        });
        eventsRef.current = rolledBack;
        setEvents(rolledBack);
        const errMsg = firstError || 'تعذر حفظ الرد حالياً لبعض الفعاليات. يرجى المحاولة مرة أخرى.';
        setSupabaseMessage(errMsg);
        notifyEventsAction('error', errMsg);
      } else {
        setSupabaseStatus('connected');
        setSupabaseMessage(`تم حفظ رد الإدارة على (${updatedEventsList.length}) فعاليات بنجاح ✓`);
        notifyEventsAction('success', `تم حفظ التحديث على (${updatedEventsList.length}) فعالية بنجاح ✓`);
        setLastEventsSyncAt(nowTimeInCairo(true));
      }
    });
  };

  const updatePromoterStatus = (
    eventId: string, 
    promoterId: string, 
    status: 'present' | 'scheduled' | 'absent',
    salesAchieved?: number,
    notes?: string
  ) => {
    const existing = eventsRef.current.find(e => e.id === eventId);
    if (!existing) return;
    const nowTime = nowTimeInCairo(false);
    const todayDate = todayInCairo();
    const updatedPromoters = existing.promoters.map(p => {
      if (p.id !== promoterId) return p;
      return {
        ...p,
        status,
        salesAchieved: salesAchieved !== undefined ? salesAchieved : p.salesAchieved,
        notes: notes !== undefined ? notes : p.notes,
        checkInTime: status === 'present' && !p.checkInTime ? nowTime : p.checkInTime,
        lastAttendanceDate: status === 'present' ? todayDate : p.lastAttendanceDate
      };
    });
    const newTotalActual = updatedPromoters.reduce((sum, p) => sum + (p.salesAchieved || 0), 0);
    const updatedEvent: MarketingEvent = {
      ...existing,
      actualSalesRevenue: newTotalActual,
      promoters: updatedPromoters
    };

    pendingEventMutationIdsRef.current.add(eventId);
    const nextEvents = eventsRef.current.map(e => (e.id === eventId ? updatedEvent : e));
    eventsRef.current = nextEvents;
    setEvents(nextEvents);

    upsertEventDetailedToSupabase(updatedEvent, branchesRef.current, companiesRef.current).then(res => {
      pendingEventMutationIdsRef.current.delete(eventId);
      if (!res.success) {
        const rolledBack = eventsRef.current.map(e => (e.id === eventId ? existing : e));
        eventsRef.current = rolledBack;
        setEvents(rolledBack);
        setSupabaseMessage(res.error || 'تعذر حفظ الحالة حالياً. يرجى المحاولة مرة أخرى.');
      }
    });
  };

  const recordPromoterCheckIn = (payload: {
    branchId: string;
    branchName: string;
    eventId?: string;
    eventTitle?: string;
    companyName: string;
    promoterName: string;
    promoterPhone: string;
    salesAchieved: number;
    notes: string;
  }): PromoterAttendanceEntry => {
    const dateStr = todayInCairo();
    const timeStr = nowTimeInCairo(false);

    const newEntry: PromoterAttendanceEntry = {
      id: toDeterministicUuid(generateEntityUuid(), 'e'),
      userId: currentUser?.id || 'promoter',
      promoterName: payload.promoterName,
      promoterPhone: payload.promoterPhone,
      companyName: payload.companyName,
      branchId: payload.branchId,
      branchName: payload.branchName,
      eventId: payload.eventId,
      eventTitle: payload.eventTitle,
      date: dateStr,
      checkInTime: timeStr,
      status: 'present',
      salesAchieved: Number(payload.salesAchieved) || 0,
      notes: payload.notes
    };

    const nextLogs = [newEntry, ...promoterAttendanceLogs];
    setPromoterAttendanceLogs(nextLogs);

    if (payload.eventId) {
      const targetEv = events.find(e => e.id === payload.eventId);
      if (targetEv) {
        const existingPromoter = targetEv.promoters.find(
          p => p.name.trim() === payload.promoterName.trim() || (payload.promoterPhone && p.phone === payload.promoterPhone)
        );
        let nextPromoters = [...targetEv.promoters];
        if (existingPromoter) {
          nextPromoters = nextPromoters.map(p =>
            p.id === existingPromoter.id
              ? {
                  ...p,
                  status: 'present',
                  checkInTime: timeStr,
                  salesAchieved: payload.salesAchieved > 0 ? payload.salesAchieved : p.salesAchieved,
                  notes: payload.notes || p.notes,
                  lastAttendanceDate: dateStr
                }
              : p
          );
        } else {
          nextPromoters.push({
            id: `p-${Date.now()}`,
            name: payload.promoterName,
            phone: payload.promoterPhone,
            checkInTime: timeStr,
            status: 'present',
            salesAchieved: Number(payload.salesAchieved) || 0,
            notes: payload.notes,
            lastAttendanceDate: dateStr
          });
        }
        const totalSales = nextPromoters.reduce((sum, p) => sum + (p.salesAchieved || 0), 0);
        const updatedEvent: MarketingEvent = {
          ...targetEv,
          promoters: nextPromoters,
          actualSalesRevenue: totalSales > 0 ? totalSales : targetEv.actualSalesRevenue
        };
        pendingEventMutationIdsRef.current.add(targetEv.id);
        const nextEvents = eventsRef.current.map(e => (e.id === targetEv.id ? updatedEvent : e));
        eventsRef.current = nextEvents;
        setEvents(nextEvents);
        upsertEventDetailedToSupabase(updatedEvent, branchesRef.current, companiesRef.current).then(res => {
          pendingEventMutationIdsRef.current.delete(targetEv.id);
          if (!res.success) {
            setSupabaseMessage(res.error || 'تعذر حفظ تسجيل الحضور حالياً. يرجى المحاولة مرة أخرى.');
          }
        });
      }
    }

    if (currentUser?.role !== 'company_promoter') {
      addFieldReport({
        branchId: payload.branchId,
        branchName: payload.branchName,
        title: `إثبات حضور بروموتر: ${payload.promoterName} (${payload.companyName})`,
        category: 'متابعة بروموتر',
        assignedStaff: payload.promoterName,
        photoUrl: 'promoter',
        status: 'verified',
        companyName: payload.companyName,
        notes: `تم تسجيل الحضور الساعة ${timeStr}${payload.eventTitle ? ` في إيفينت (${payload.eventTitle})` : ''}${payload.notes ? ` - ملاحظات: ${payload.notes}` : ''}`
      });
    }

    upsertPromoterAttendanceToSupabase(newEntry, branches);

    return newEntry;
  };

  const recordPromoterCheckOut = (attendanceId: string, salesAchieved: number, notes: string) => {
    const timeStr = nowTimeInCairo(false);
    const targetLog = promoterAttendanceLogs.find(l => l.id === attendanceId);
    let updatedLog: PromoterAttendanceEntry | null = null;
    const nextLogs = promoterAttendanceLogs.map(l => {
      if (l.id !== attendanceId) return l;
      updatedLog = {
        ...l,
        checkOutTime: timeStr,
        status: 'checked_out' as const,
        salesAchieved: Number(salesAchieved) || l.salesAchieved,
        notes: notes || l.notes
      };
      return updatedLog;
    });
    setPromoterAttendanceLogs(nextLogs);

    if (targetLog?.eventId) {
      const targetEv = events.find(e => e.id === targetLog.eventId);
      if (targetEv) {
        const nextPromoters = targetEv.promoters.map(p =>
          p.name.trim() === targetLog.promoterName.trim()
            ? {
                ...p,
                checkOutTime: timeStr,
                salesAchieved: Number(salesAchieved) || p.salesAchieved,
                notes: notes || p.notes
              }
            : p
        );
        const totalSales = nextPromoters.reduce((sum, p) => sum + (p.salesAchieved || 0), 0);
        const updatedEvent: MarketingEvent = {
          ...targetEv,
          promoters: nextPromoters,
          actualSalesRevenue: totalSales > 0 ? totalSales : targetEv.actualSalesRevenue
        };
        pendingEventMutationIdsRef.current.add(targetEv.id);
        const nextEvents = eventsRef.current.map(e => (e.id === targetEv.id ? updatedEvent : e));
        eventsRef.current = nextEvents;
        setEvents(nextEvents);
        upsertEventDetailedToSupabase(updatedEvent, branchesRef.current, companiesRef.current).then(res => {
          pendingEventMutationIdsRef.current.delete(targetEv.id);
          if (!res.success) {
            setSupabaseMessage(res.error || 'تعذر حفظ تسجيل الانصراف حالياً. يرجى المحاولة مرة أخرى.');
          }
        });
      }
    }

    if (updatedLog) {
      upsertPromoterAttendanceToSupabase(updatedLog, branches);
    }
  };

  const addPermanentPromoter = (scheduleData: Omit<PermanentPromoterSchedule, 'id'>): PermanentPromoterSchedule => {
    const id = toDeterministicUuid(generateEntityUuid(), '9');
    const resolvedBranchId = matchBranchIdToCloud(scheduleData.branchId, branches, scheduleData.branchName);
    const newSchedule: PermanentPromoterSchedule = {
      ...scheduleData,
      branchId: resolvedBranchId,
      id
    };
    const nextList = [newSchedule, ...permanentPromoters];
    setPermanentPromoters(nextList);
    upsertPermanentPromoterToSupabase(newSchedule, branches).then(ok => {
      if (ok) {
        setSupabaseStatus('connected');
        setSupabaseMessage(`تم حفظ جدول البروموتر الدائم "${newSchedule.promoterName}" في Supabase ✓`);
      }
    });
    return newSchedule;
  };

  const updatePermanentPromoter = (id: string, updated: Partial<PermanentPromoterSchedule>) => {
    const today = todayInCairo();
    let updatedItem: PermanentPromoterSchedule | null = null;
    const nextList = permanentPromoters.map(pp => {
      if (pp.id !== id) return pp;
      updatedItem = {
        ...pp,
        ...updated,
        lastAnnualUpdate: today
      };
      return updatedItem;
    });
    setPermanentPromoters(nextList);
    if (updatedItem) {
      upsertPermanentPromoterToSupabase(updatedItem, branches);
    }
  };

  const deletePermanentPromoter = (id: string) => {
    const previousList = permanentPromotersRef.current;
    const target = previousList.find(pp => pp.id === id);
    if (!target) return;

    recentlyDeletedPromoterIdsRef.current.set(id, Date.now() + DELETE_GRACE_MS);
    const nextList = previousList.filter(pp => pp.id !== id);
    permanentPromotersRef.current = nextList;
    setPermanentPromoters(nextList);

    deletePermanentPromoterFromSupabase(id).then(ok => {
      if (ok) {
        setSupabaseStatus('connected');
        notifyEventsAction('success', `تم حذف البروموتر الدائم "${target.promoterName}" بنجاح ✓`);
      } else {
        recentlyDeletedPromoterIdsRef.current.delete(id);
        const restored = [target, ...permanentPromotersRef.current.filter(pp => pp.id !== id)];
        permanentPromotersRef.current = restored;
        setPermanentPromoters(restored);
        notifyEventsAction('error', 'تعذر حذف البروموتر الدائم من السحابة. يرجى المحاولة مرة أخرى.');
      }
    });
  };

  const updatePromoterMonthlyEvaluation = (
    scheduleId: string,
    month: number,
    evaluationUpdate: Partial<PromoterMonthlyEvaluation>
  ) => {
    let updatedItem: PermanentPromoterSchedule | null = null;
    const nextList = permanentPromoters.map(pp => {
      if (pp.id !== scheduleId) return pp;
      const existingEval: PromoterMonthlyEvaluation = pp.monthlyEvaluations[month] || {
        month,
        scheduledDays: pp.assignedDays.length * 4,
        attendedDays: pp.assignedDays.length * 4,
        attendanceCommitment: 95,
        salesStyleScore: 90,
        salesStyleRating: 'ممتاز',
        salesStyleNotes: '',
        targetSales: pp.monthlyTargetSales,
        actualSales: 0,
        evaluationStatus: 'in_progress'
      };
      const mergedEval: PromoterMonthlyEvaluation = {
        ...existingEval,
        ...evaluationUpdate
      };
      if (evaluationUpdate.salesStyleScore !== undefined && !evaluationUpdate.salesStyleRating) {
        const s = mergedEval.salesStyleScore;
        mergedEval.salesStyleRating = s >= 92 ? 'ممتاز' : s >= 82 ? 'جيد جداً' : s >= 70 ? 'جيد' : 'يحتاج تطوير';
      }
      if (
        (evaluationUpdate.attendedDays !== undefined || evaluationUpdate.scheduledDays !== undefined) &&
        evaluationUpdate.attendanceCommitment === undefined
      ) {
        mergedEval.attendanceCommitment = mergedEval.scheduledDays > 0
          ? Math.min(100, Math.round((mergedEval.attendedDays / mergedEval.scheduledDays) * 100))
          : 0;
      }
      updatedItem = {
        ...pp,
        monthlyEvaluations: {
          ...pp.monthlyEvaluations,
          [month]: mergedEval
        }
      };
      return updatedItem;
    });
    setPermanentPromoters(nextList);
    if (updatedItem) {
      upsertPermanentPromoterToSupabase(updatedItem, branches).then(ok => {
        if (ok) {
          setSupabaseStatus('connected');
          setSupabaseMessage('تم حفظ التقييم الشهري للبروموتر الدائم في Supabase بنجاح ✓');
        }
      });
    }
  };

  const addInspection = (newInsp: Omit<PharmacyInspection, 'id'>): PharmacyInspection => {
    const id = toDeterministicUuid(generateEntityUuid(), '6');
    const resolvedBranchId = matchBranchIdToCloud(newInsp.branchId, branches, newInsp.branchName, newInsp.branchCode);
    const fullInsp: PharmacyInspection = { ...newInsp, branchId: resolvedBranchId, id };
    setInspections(prev => [fullInsp, ...prev]);
    upsertInspectionToSupabase(fullInsp, branches).then(ok => {
      if (ok) {
        setSupabaseStatus('connected');
        setSupabaseMessage(`تم حفظ تقرير التفتيش الصيدلي لفرع "${newInsp.branchName}" في Supabase ✓`);
      }
    });

    const firstAttachedPhoto = newInsp.items.find(i => i.photoUrl)?.photoUrl || 'cold_chain';

    const newReport: FieldTaskReport = {
      id: toDeterministicUuid(generateEntityUuid(), '7'),
      branchId: resolvedBranchId,
      branchName: newInsp.branchName,
      title: `تقرير تفتيش صيدلي جديد (${newInsp.inspectionType}) - نسبة المطابقة ${newInsp.scorePercentage}%`,
      category: 'توثيق تفتيش صيدلي',
      assignedStaff: newInsp.auditorName,
      timestamp: 'اليوم - زيارة رسمية',
      photoUrl: firstAttachedPhoto,
      status: 'verified',
      notes: newInsp.summaryNotes
    };
    setFieldReports(prev => [newReport, ...prev]);
    upsertFieldReportToSupabase(newReport, branches);

    return fullInsp;
  };

  const updateInspection = (id: string, updatedData: Partial<PharmacyInspection>) => {
    const existing = inspections.find(i => i.id === id);
    if (existing) {
      const updated = { ...existing, ...updatedData };
      setInspections(prev => prev.map(insp => (insp.id === id ? updated : insp)));
      upsertInspectionToSupabase(updated, branches).then(ok => {
        if (ok) {
          setSupabaseStatus('connected');
          setSupabaseMessage('تم تحديث سجل التفتيش الصيدلي في قاعدة بيانات Supabase بنجاح ✓');
        }
      });
    }
  };

  const deleteInspection = (id: string) => {
    const previous = inspectionsRef.current.find(insp => insp.id === id);
    if (!previous) return;

    pendingDeletedInspectionIdsRef.current.add(id);
    const nextList = inspectionsRef.current.filter(insp => insp.id !== id);
    inspectionsRef.current = nextList;
    setInspections(nextList);

    deleteInspectionDetailedFromSupabase(id).then(res => {
      pendingDeletedInspectionIdsRef.current.delete(id);
      if (res.success) {
        recentlyDeletedInspectionsRef.current.set(id, Date.now() + DELETE_GRACE_MS);
        setSupabaseStatus('connected');
        notifyEventsAction('success', 'تم حذف تقرير التفتيش بنجاح ✓');
      } else {
        recentlyDeletedInspectionsRef.current.delete(id);
        const restored = [previous, ...inspectionsRef.current.filter(i => i.id !== id)];
        inspectionsRef.current = restored;
        setInspections(restored);
        notifyEventsAction('error', res.error || 'تعذر حذف تقرير التفتيش حالياً.');
      }
    });
  };

  const addInspectionTemplateItem = (itemData: Omit<InspectionTemplateItem, 'id'>): InspectionTemplateItem => {
    const newId = `tmpl-custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const newItem: InspectionTemplateItem = {
      ...itemData,
      id: newId,
      displayOrder: itemData.displayOrder ?? inspectionTemplatesRef.current.length
    };
    const nextTemplates = [...inspectionTemplatesRef.current, newItem];
    inspectionTemplatesRef.current = nextTemplates;
    setInspectionTemplates(nextTemplates);
    upsertInspectionTemplateToSupabase(newItem, nextTemplates.length - 1);
    return newItem;
  };

  const updateInspectionTemplateItem = (id: string, updated: Partial<InspectionTemplateItem>) => {
    const idx = Math.max(0, inspectionTemplatesRef.current.findIndex(item => item.id === id));
    let updatedItem: InspectionTemplateItem | null = null;
    const nextTemplates = inspectionTemplatesRef.current.map(item => {
      if (item.id !== id) return item;
      updatedItem = { ...item, ...updated };
      return updatedItem;
    });
    inspectionTemplatesRef.current = nextTemplates;
    setInspectionTemplates(nextTemplates);
    if (updatedItem) {
      upsertInspectionTemplateToSupabase(updatedItem, idx);
    }
  };

  const deleteInspectionTemplateItem = (id: string) => {
    const previousTemplates = inspectionTemplatesRef.current;
    const nextTemplates = previousTemplates.filter(item => item.id !== id);
    inspectionTemplatesRef.current = nextTemplates;
    setInspectionTemplates(nextTemplates);
    deleteInspectionTemplateFromSupabase(id).then(ok => {
      if (ok) {
        notifyEventsAction('success', 'تم حذف بند التفتيش بنجاح ✓');
      } else {
        inspectionTemplatesRef.current = previousTemplates;
        setInspectionTemplates(previousTemplates);
        notifyEventsAction('error', 'تعذر حذف بند التفتيش من السحابة. يرجى المحاولة مرة أخرى.');
      }
    });
  };

  const resetInspectionTemplatesToDefault = () => {
    inspectionTemplatesRef.current = defaultInspectionTemplates;
    setInspectionTemplates(defaultInspectionTemplates);
    bulkUpsertInspectionTemplatesToSupabase(defaultInspectionTemplates);
  };

  const addFieldReport = (report: Omit<FieldTaskReport, 'id' | 'timestamp'>): FieldTaskReport => {
    const id = toDeterministicUuid(generateEntityUuid(), '7');
    const resolvedBranchId = matchBranchIdToCloud(report.branchId, branches, report.branchName);
    const fullReport: FieldTaskReport = {
      ...report,
      photoUrl: sanitizeMediaUrlForDb(report.photoUrl, 'facade') || 'facade',
      branchId: resolvedBranchId,
      id,
      timestamp: 'الآن - تحديث حي'
    };
    setFieldReports(prev => [fullReport, ...prev]);
    upsertFieldReportToSupabase(fullReport, branches).then(ok => {
      if (ok) {
        setSupabaseStatus('connected');
        setSupabaseMessage(`تم حفظ التوثيق الميداني "${fullReport.title}" في Supabase بنجاح ✓`);
      }
    });
    return fullReport;
  };

  const addBranchSlot = (newSlot: Omit<BranchSpaceSlot, 'id' | 'lastUpdated'>): BranchSpaceSlot => {
    const id = toDeterministicUuid(generateEntityUuid(), '2');
    const resolvedBranchId = matchBranchIdToCloud(newSlot.branchId, branches);
    const safePhotoUrl = sanitizeMediaUrlForDb(newSlot.photoUrl, 'facade') || 'facade';
    const fullSlot: BranchSpaceSlot = {
      ...newSlot,
      photoUrl: safePhotoUrl,
      photos: newSlot.photos ? sanitizeMediaListForDb(newSlot.photos) : undefined,
      branchId: resolvedBranchId,
      id,
      lastUpdated: todayInCairo()
    };
    setBranchSlots(prev => [fullSlot, ...prev]);
    upsertBranchSlotToSupabase(fullSlot, branches).then(ok => {
      if (ok) {
        setSupabaseStatus('connected');
        setSupabaseMessage(`تم حفظ المساحة المصورة "${fullSlot.slotNumberOrName}" وصورتها في Supabase ✓`);
      }
    });

    const branch = branches.find(b => b.id === resolvedBranchId);
    addFieldReport({
      branchId: resolvedBranchId,
      branchName: branch ? branch.name : 'الفرع',
      title: `إضافة وتصوير مساحة جديدة: ${newSlot.slotNumberOrName}`,
      category: newSlot.slotType.includes('واجهة') ? 'تركيب واجهة' : 'تجهيز أرفف',
      assignedStaff: 'مشرف الدعاية الميدانية',
      photoUrl: safePhotoUrl,
      status: 'verified',
      notes: `مساحة ${newSlot.slotType} أبعاد ${newSlot.dimensions} جاهزة لتسكين العقود`
    });

    return fullSlot;
  };

  const updateBranchSlot = (slotId: string, updatedData: Partial<BranchSpaceSlot>) => {
    const today = todayInCairo();
    const existing = branchSlots.find(s => s.id === slotId);
    if (existing) {
      const updated: BranchSpaceSlot = {
        ...existing,
        ...updatedData,
        lastUpdated: today
      };
      setBranchSlots(prev => prev.map(s => (s.id === slotId ? updated : s)));
      upsertBranchSlotToSupabase(updated, branches).then(ok => {
        if (ok) {
          setSupabaseStatus('connected');
          setSupabaseMessage(`تم حفظ تعديلات المكان الإعلاني "${updated.slotNumberOrName}" في Supabase ✓`);
        }
      });
    } else {
      setBranchSlots(prev => prev.map(s => (s.id === slotId ? { ...s, ...updatedData, lastUpdated: today } : s)));
    }
  };

  const updateBranchSlotPhoto = (slotId: string, photoUrl: string) => {
    const today = todayInCairo();
    const existing = branchSlots.find(s => s.id === slotId);
    const safePhotoUrl = sanitizeMediaUrlForDb(photoUrl, existing?.photoUrl || 'facade') || 'facade';
    if (existing) {
      const existingPhotos = sanitizeMediaListForDb(Array.isArray(existing.photos) ? existing.photos : []);
      const wasRealExisting = existing.photoUrl && (existing.photoUrl.startsWith('http') || isPendingMediaRef(existing.photoUrl));
      const baseList = wasRealExisting && !existingPhotos.includes(existing.photoUrl)
        ? [existing.photoUrl, ...existingPhotos]
        : existingPhotos;
      const nextPhotos = safePhotoUrl && (safePhotoUrl.startsWith('http') || isPendingMediaRef(safePhotoUrl))
        ? [safePhotoUrl, ...baseList.filter(p => p !== safePhotoUrl)]
        : baseList;

      const updated: BranchSpaceSlot = {
        ...existing,
        photoUrl: safePhotoUrl,
        photos: nextPhotos,
        lastUpdated: today
      };
      setBranchSlots(prev => prev.map(s => (s.id === slotId ? updated : s)));
      upsertBranchSlotToSupabase(updated, branches).then(ok => {
        if (ok) {
          setSupabaseStatus('connected');
          setSupabaseMessage(`تم تحديث وحفظ الصورة الحية للمساحة "${updated.slotNumberOrName}" في Supabase ✓`);
        }
      });

      const branch = branches.find(b => b.id === existing.branchId);
      addFieldReport({
        branchId: existing.branchId,
        branchName: branch ? branch.name : 'الفرع',
        title: `تحديث الصورة الحية للمساحة: ${existing.slotNumberOrName}`,
        category: existing.slotType.includes('واجهة') ? 'تركيب واجهة' : 'تجهيز أرفف',
        assignedStaff: 'مسؤول الفرع الميداني',
        photoUrl: safePhotoUrl,
        status: 'verified',
        companyName: existing.assignedCompanyName,
        notes: `تم التقاط ورفع صورة حية محدثة للمساحة بالفرع وتوثيق حالة المعروضات سحابياً`
      });
    } else {
      setBranchSlots(prev => prev.map(s => (s.id === slotId ? { ...s, photoUrl: safePhotoUrl, lastUpdated: today } : s)));
    }
  };

  const deleteBranchSlotPhoto = (slotId: string, photoUrlToRemove?: string) => {
    const today = todayInCairo();
    const previousSlots = branchSlotsRef.current;
    const existing = previousSlots.find(s => s.id === slotId);
    if (!existing) return;

    const existingPhotos = Array.isArray(existing.photos) ? existing.photos : [];
    let nextPhotos: string[] = [];
    let nextMainPhoto = 'none';

    if (photoUrlToRemove) {
      nextPhotos = existingPhotos.filter(p => p !== photoUrlToRemove);
      if (existing.photoUrl === photoUrlToRemove) {
        nextMainPhoto = nextPhotos[0] || 'none';
      } else {
        nextMainPhoto = existing.photoUrl;
      }
    } else {
      nextPhotos = [];
      nextMainPhoto = 'none';
    }

    const updated: BranchSpaceSlot = {
      ...existing,
      photoUrl: nextMainPhoto,
      photos: nextPhotos,
      lastUpdated: today
    };
    const nextSlots = previousSlots.map(s => (s.id === slotId ? updated : s));
    branchSlotsRef.current = nextSlots;
    setBranchSlots(nextSlots);

    upsertBranchSlotToSupabase(updated, branchesRef.current).then(ok => {
      if (ok) {
        setSupabaseStatus('connected');
        setSupabaseMessage(`تم مسح الصورة من المكان الإعلاني "${updated.slotNumberOrName}" وتحديث Supabase ✓`);
        notifyEventsAction('success', `تم مسح الصورة من "${updated.slotNumberOrName}" بنجاح ✓`);
      } else {
        branchSlotsRef.current = previousSlots;
        setBranchSlots(previousSlots);
        notifyEventsAction('error', 'تعذر مسح الصورة من السحابة. يرجى المحاولة مرة أخرى.');
      }
    });
  };

  const assignContractToSlot = (slotId: string, bookingOrId: string | SpaceBooking) => {
    const booking = typeof bookingOrId === 'string'
      ? bookings.find(b => b.id === bookingOrId)
      : bookingOrId;
    if (!booking) return;

    const today = todayInCairo();
    const existing = branchSlots.find(s => s.id === slotId);
    if (existing) {
      const updated: BranchSpaceSlot = {
        ...existing,
        status: 'occupied',
        assignedBookingId: booking.id,
        assignedCompanyName: booking.companyName,
        assignedContractNumber: booking.contractNumber,
        assignedStartDate: booking.startDate,
        assignedEndDate: booking.endDate,
        assignedArtworkUrl: sanitizeMediaUrlForDb(booking.artworkUrl, '') || undefined,
        lastUpdated: today
      };
      setBranchSlots(prev => prev.map(s => (s.id === slotId ? updated : s)));
      upsertBranchSlotToSupabase(updated, branches).then(ok => {
        if (ok) {
          setSupabaseStatus('connected');
          setSupabaseMessage(`تم تسكين العقد "${booking.contractNumber}" وحفظه في Supabase بنجاح ✓`);
        }
      });

      const branch = branches.find(b => b.id === existing.branchId);
      addFieldReport({
        branchId: existing.branchId,
        branchName: branch ? branch.name : 'الفرع',
        title: `تسكين العقد ${booking.contractNumber} على المساحة المصورة: ${existing.slotNumberOrName}`,
        category: existing.slotType.includes('واجهة') ? 'تركيب واجهة' : 'تجهيز أرفف',
        assignedStaff: 'إدارة التسويق المركزية',
        photoUrl: existing.photoUrl,
        status: 'verified',
        companyName: booking.companyName,
        notes: `تم تسكين الحملة رسمياً للشركة ${booking.companyName} من ${booking.startDate} حتى ${booking.endDate}`
      });
    }
  };

  const unassignContractFromSlot = (slotId: string) => {
    const today = todayInCairo();
    const existing = branchSlots.find(s => s.id === slotId);
    if (existing) {
      const updated: BranchSpaceSlot = {
        ...existing,
        status: 'vacant',
        assignedBookingId: undefined,
        assignedCompanyName: undefined,
        assignedContractNumber: undefined,
        assignedStartDate: undefined,
        assignedEndDate: undefined,
        assignedArtworkUrl: undefined,
        lastUpdated: today
      };
      setBranchSlots(prev => prev.map(s => (s.id === slotId ? updated : s)));
      upsertBranchSlotToSupabase(updated, branches);
    }
  };

  const deleteBranchSlot = (slotId: string) => {
    const previous = branchSlotsRef.current.find(s => s.id === slotId);
    if (!previous) return;

    pendingDeletedSlotIdsRef.current.add(slotId);
    const nextSlots = branchSlotsRef.current.filter(s => s.id !== slotId);
    branchSlotsRef.current = nextSlots;
    setBranchSlots(nextSlots);

    deleteBranchSlotDetailedFromSupabase(slotId).then(res => {
      pendingDeletedSlotIdsRef.current.delete(slotId);
      if (res.success) {
        recentlyDeletedSlotsRef.current.set(slotId, Date.now() + DELETE_GRACE_MS);
        setSupabaseStatus('connected');
        notifyEventsAction('success', `تم حذف المساحة "${previous.slotNumberOrName}" بنجاح ✓`);
      } else {
        recentlyDeletedSlotsRef.current.delete(slotId);
        const restored = [previous, ...branchSlotsRef.current.filter(s => s.id !== slotId)];
        branchSlotsRef.current = restored;
        setBranchSlots(restored);
        notifyEventsAction('error', res.error || 'تعذر حذف المساحة الإعلانية حالياً.');
      }
    });
  };

  const initializeBranchSlots = (branchId: string) => {
    const branch = branches.find(b => b.id === branchId);
    if (!branch) return;
    const today = todayInCairo();
    const defaultSlots: BranchSpaceSlot[] = [
      {
        id: toDeterministicUuid(`slot-${branch.code.toLowerCase()}-${branch.id}-facade`, '2'),
        branchId: branch.id,
        slotType: 'واجهة زجاجية',
        slotNumberOrName: `واجهة ${branch.name} الرئيسية`,
        photoUrl: 'facade',
        dimensions: '4.5م × 2.8م',
        monthlyPrice: getSpacePriceForClass('واجهة زجاجية', branch.classTier),
        status: 'vacant',
        lastUpdated: today,
        notes: `واجهة زجاجية رئيسية على الشارع لفرع ${branch.name} (${branch.classTier})`
      },
      {
        id: toDeterministicUuid(`slot-${branch.code.toLowerCase()}-${branch.id}-gondola`, '2'),
        branchId: branch.id,
        slotType: 'رأس استاند جندولا',
        slotNumberOrName: 'رأس استاند جندولا المدخل الرئيسي',
        photoUrl: 'shelf',
        dimensions: '1.2م × 1.9م',
        monthlyPrice: getSpacePriceForClass('رأس استاند جندولا', branch.classTier),
        status: 'vacant',
        lastUpdated: today,
        notes: 'مساحة عرض مميزة أمام باب الدخول'
      },
      {
        id: toDeterministicUuid(`slot-${branch.code.toLowerCase()}-${branch.id}-eye`, '2'),
        branchId: branch.id,
        slotType: 'رف مستوى النظر',
        slotNumberOrName: 'رف كوزمتكس مميز مستوى النظر',
        photoUrl: 'shelf',
        dimensions: '1.0م × 0.4م',
        monthlyPrice: getSpacePriceForClass('رف مستوى النظر', branch.classTier),
        status: 'vacant',
        lastUpdated: today,
        notes: 'ممر العناية الشخصية ومستحضرات التجميل'
      },
      {
        id: toDeterministicUuid(`slot-${branch.code.toLowerCase()}-${branch.id}-pos`, '2'),
        branchId: branch.id,
        slotType: 'استاند كاشير POS',
        slotNumberOrName: 'استاند كاشير الدفع السريع',
        photoUrl: 'shelf',
        dimensions: '0.6م × 0.8م',
        monthlyPrice: getSpacePriceForClass('استاند كاشير POS', branch.classTier),
        status: 'vacant',
        lastUpdated: today,
        notes: 'بجوار نقطة الدفع والمحاسبة الرئيسية'
      }
    ];

    setBranchSlots(prev => {
      const existingIds = new Set(prev.map(s => s.id));
      const uniqueNew = defaultSlots.filter(s => !existingIds.has(s.id));
      return [...prev, ...uniqueNew];
    });
    bulkUpsertBranchSlotsToSupabase(defaultSlots, branches);
    setSupabaseStatus('connected');
    setSupabaseMessage(`تم تجهيز وحفظ 4 مساحات افتراضية لفرع "${branch.name}" في Supabase ✓`);
  };

  const clearAllDemoData = async (
    includeBranches: boolean = false
  ): Promise<{ success: boolean; cloudCleared: boolean; message: string }> => {
    setIsSyncingToCloud(true);
    try {
      companiesRef.current = [];
      eventsRef.current = [];
      pendingEventMutationIdsRef.current.clear();
      pendingDeletedEventIdsRef.current.clear();
      setCompanies([]);
      setBookings([]);
      setEvents([]);
      setPermanentPromoters([]);
      setInspections([]);
      setFieldReports([]);
      setBranchSlots([]);
      setPromoterAttendanceLogs([]);

      if (includeBranches) {
        setBranches([]);
      }

      let cloudCleared = false;
      let message = 'تم مسح جميع البيانات المؤقتة والتجريبية مع الحفاظ على شبكة الفروع الـ 75 وقوالب التفتيش وحسابات النظام.';

      if (getSupabaseConfig().isConfigured) {
        const cloudRes = await clearTransactionalDataFromSupabase({
          branches: includeBranches ? [] : branches,
          inspectionTemplates,
          availableClasses,
          spaceCategories
        });
        cloudCleared = cloudRes.success;
        if (cloudRes.success) {
          message = 'تم مسح البيانات المؤقتة بنجاح مع الحفاظ على الفروع الـ 75 وقوالب التفتيش وحسابات النظام.';
          setSupabaseStatus('connected');
          setSupabaseMessage(message);
        } else {
          message = 'تعذر تحديث بعض البيانات الآن. يرجى المحاولة مرة أخرى لاحقاً.';
          setSupabaseMessage(message);
        }
      }

      return { success: true, cloudCleared, message };
    } finally {
      setIsSyncingToCloud(false);
    }
  };

  const totalBranches = branches.length;
  const activeContracts = bookings.filter(b => b.status === 'active' || b.status === 'confirmed').length;
  const pendingBookings = bookings.filter(b => b.status === 'pending_approval').length;
  const pendingEvents = events.filter(e => !e.approvalStatus || e.approvalStatus === 'pending_approval').length;
  const activeEvents = events.filter(e => e.status === 'live_in_progress' || e.status === 'scheduled').length;
  const complianceAverage = inspections.length > 0 
    ? Math.round(inspections.reduce((sum, i) => sum + i.scorePercentage, 0) / inspections.length) 
    : 0;
  const totalRevenue = bookings
    .filter(b => b.status === 'active' || b.status === 'confirmed')
    .reduce((sum, b) => sum + b.agreedPrice, 0);

  return (
    <AppContext.Provider
      value={{
        branches,
        companies,
        bookings,
        events,
        permanentPromoters,
        inspections,
        inspectionTemplates,
        fieldReports,
        branchSlots,
        spaceCategories,
        users,
        currentUser,
        authChecking,
        bootstrapStatus,
        bootstrapError,
        refreshBootstrapStatus,
        bootstrapFirstAdmin,
        promoterAttendanceLogs,
        login,
        logout,
        addUser,
        updateUser,
        toggleUserActive,
        deleteUser,
        generateAllBranchAccounts,
        preliminaryApproveBooking,
        finalApproveBooking,
        preliminaryApproveEvent,
        finalApproveEvent,
        respondToEventRequest,
        recordPromoterCheckIn,
        recordPromoterCheckOut,
        activeTab,
        setActiveTab,
        selectedBranchId,
        setSelectedBranchId,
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
        addSpaceCategoryPhoto,
        deleteSpaceCategoryPhoto,
        addCompany,
        addCompanyAsync,
        updateCompany,
        deleteCompany,
        addBooking,
        updateBooking,
        updateBookingStatus,
        deleteBooking,
        addEvent,
        addEventAsync,
        updateEvent,
        resubmitRejectedEventAsync,
        deleteEvent,
        updateEventStatus,
        updatePromoterStatus,
        addPermanentPromoter,
        updatePermanentPromoter,
        deletePermanentPromoter,
        updatePromoterMonthlyEvaluation,
        addInspection,
        updateInspection,
        deleteInspection,
        addInspectionTemplateItem,
        updateInspectionTemplateItem,
        deleteInspectionTemplateItem,
        resetInspectionTemplatesToDefault,
        addFieldReport,
        addBranchSlot,
        updateBranchSlot,
        updateBranchSlotPhoto,
        deleteBranchSlotPhoto,
        assignContractToSlot,
        unassignContractFromSlot,
        deleteBranchSlot,
        initializeBranchSlots,
        uploadPhoto,
        supabaseStatus,
        supabaseMessage,
        isSyncingToCloud,
        eventsRealtimeStatus,
        lastEventsSyncAt,
        eventsActionAlert,
        clearEventsActionAlert,
        refreshEventsFromCloud,
        reloadBranchesFromCloud,
        syncBranchesToSupabase,
        syncAllToSupabase,
        initSupabaseBranchesWithSeed,
        configureSupabaseAnonKey,
        clearAllDemoData,
        slicePagination,
        ensureTabDataLoaded,
        loadMoreSlice,
        stats: {
          totalBranches,
          activeContracts,
          pendingBookings,
          pendingEvents,
          activeEvents,
          complianceAverage,
          totalRevenue
        }
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useOptionalApp = (): AppContextType | null => {
  return useContext(AppContext) ?? null;
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
