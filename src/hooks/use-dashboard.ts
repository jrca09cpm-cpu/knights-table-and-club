import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { useAuth } from "@/components/auth-provider";
import { dashboardQuery, privateDashboardQuery } from "@/lib/api";
import { guestDashboard } from "@/lib/knights-model";
import { useServerFn } from "@tanstack/react-start";
import { getPrivateStudio } from "@/lib/studio.functions";
export function useDashboard() {
  const { data: publicData } = useSuspenseQuery(dashboardQuery());
  const { user, ready } = useAuth();
  const fetchPrivate = useServerFn(getPrivateStudio);
  const privateQuery = useQuery({
    ...privateDashboardQuery(),
    queryFn: () => fetchPrivate(),
    enabled: ready && !!user,
  });
  if (privateQuery.error && user) throw privateQuery.error;
  return {
    data: { ...publicData, ...(user ? (privateQuery.data ?? guestDashboard) : guestDashboard) },
    pending: !!user && privateQuery.isPending,
    error: privateQuery.error,
  };
}
