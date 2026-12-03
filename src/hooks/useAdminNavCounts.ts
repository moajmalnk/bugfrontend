import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/context/AuthContext';
import {
  ADMIN_NAV_COUNTS_QUERY_KEY,
  adminNavCountsQueryKey,
  EMPTY_ADMIN_NAV_COUNTS,
  fetchAdminNavCounts,
  subscribeAdminNavCountsChanged,
} from '@/services/adminNavCountsService';
import type { AdminNavCounts } from '@/types/adminNavCounts';

export type { AdminNavCounts } from '@/types/adminNavCounts';

/**
 * Why: Keep Administration nav badges in sync without loading each list page.
 * Keyed by user id so logout → login as another Admin never shows stale badges.
 */
export function useAdminNavCounts(enabled: boolean): AdminNavCounts {
  const { currentUser } = useAuth();
  const queryClient = useQueryClient();
  const userId = currentUser?.id ? String(currentUser.id) : null;
  const queryKey = adminNavCountsQueryKey(userId);

  const { data } = useQuery<AdminNavCounts>({
    queryKey,
    queryFn: fetchAdminNavCounts,
    enabled: enabled && Boolean(userId),
    staleTime: 30_000,
    refetchInterval: enabled && userId ? 45_000 : false,
    refetchOnWindowFocus: true,
  });

  useEffect(() => {
    if (!enabled || !userId) return;
    return subscribeAdminNavCountsChanged(() => {
      void queryClient.invalidateQueries({ queryKey: ADMIN_NAV_COUNTS_QUERY_KEY });
    });
  }, [enabled, userId, queryClient]);

  return data ?? EMPTY_ADMIN_NAV_COUNTS;
}
