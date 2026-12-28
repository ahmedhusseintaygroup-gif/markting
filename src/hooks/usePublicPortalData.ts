import { useState, useEffect, useCallback } from 'react';
import { Branch } from '../types';
import { mockBranches } from '../data/mockData';
import {
  fetchBranchesFromSupabase,
  fetchPublicAvailabilityFromSupabase,
  PublicEventBusyRange,
  PublicSpaceBusyRange
} from '../lib/supabase';

export interface PublicPortalDataState {
  branches: Branch[];
  eventBusyRanges: PublicEventBusyRange[];
  spaceBusyRanges: PublicSpaceBusyRange[];
  isLoading: boolean;
  lastSyncedAt: string | null;
  refreshPublicAvailability: () => Promise<boolean>;
}

/**
 * خطاف خفيف ومعزول بالكامل لصفحات الزوار الخارجيين (?booking= و ?portal=):
 * يجلب الفروع والمواعيد المتاحة/المحجوزة فقط بدون تحميل المستخدمين أو الشركات أو العقود أو التقارير أو localStorage الإداري.
 */
export const usePublicPortalData = (enabled = true): PublicPortalDataState => {
  const [branches, setBranches] = useState<Branch[]>(mockBranches);
  const [eventBusyRanges, setEventBusyRanges] = useState<PublicEventBusyRange[]>([]);
  const [spaceBusyRanges, setSpaceBusyRanges] = useState<PublicSpaceBusyRange[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(enabled);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const loadData = useCallback(async (): Promise<boolean> => {
    setIsLoading(true);
    try {
      const [cloudBranches, availability] = await Promise.all([
        fetchBranchesFromSupabase(),
        fetchPublicAvailabilityFromSupabase()
      ]);

      if (cloudBranches && cloudBranches.length > 0) {
        setBranches(cloudBranches);
      }

      if (availability.success) {
        setEventBusyRanges(availability.eventRanges);
        setSpaceBusyRanges(availability.spaceRanges);
      }

      setLastSyncedAt(
        new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })
      );
      return Boolean(cloudBranches || availability.success);
    } catch {
      return false;
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    loadData();
  }, [enabled, loadData]);

  return {
    branches,
    eventBusyRanges,
    spaceBusyRanges,
    isLoading,
    lastSyncedAt,
    refreshPublicAvailability: loadData
  };
};
