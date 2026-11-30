import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { useAuth } from "@/components/auth-provider";
import { dashboardQuery, privateDashboardQuery } from "@/lib/api";
import { guestDashboard } from "@/lib/knights-model";
export function useDashboard() {
  const { data: publicData } = useSuspenseQuery(dashboardQuery());
  const { user, ready } = useAuth();
  const privateQuery = useQuery({ ...privateDashboardQuery(), enabled: ready && !!user });
  return { data: { ...publicData, ...(user ? privateQuery.data ?? guestDashboard : guestDashboard) }, pending: !!user && privateQuery.isPending, error: privateQuery.error };
}