import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useRouter } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

const AuthContext = createContext<{ user: User | null; ready: boolean; recovery: boolean }>({
  user: null,
  ready: false,
  recovery: false,
});
export const useAuth = () => useContext(AuthContext);
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [recovery, setRecovery] = useState(false);
  const router = useRouter();
  const qc = useQueryClient();
  useEffect(() => {
    let mounted = true;
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY") {
        setRecovery(true);
        setUser(session?.user ?? null);
        setReady(true);
        return;
      }
      if (!["SIGNED_IN", "SIGNED_OUT", "USER_UPDATED"].includes(event)) return;
      if (mounted) {
        setUser(session?.user ?? null);
        setReady(true);
      }
      void qc.cancelQueries({ queryKey: ["dashboard", "private"] });
      qc.removeQueries({ queryKey: ["dashboard", "private"] });
      void router.invalidate();
      if (event !== "SIGNED_OUT") void qc.invalidateQueries({ queryKey: ["dashboard"] });
    });
    void supabase.auth.getUser().then(({ data }) => {
      if (mounted) {
        setUser(data.user);
        setReady(true);
      }
    });
    return () => {
      mounted = false;
      data.subscription.unsubscribe();
    };
  }, [router, qc]);
  return <AuthContext.Provider value={{ user, ready, recovery }}>{children}</AuthContext.Provider>;
}
export async function signOut(qc: ReturnType<typeof useQueryClient>) {
  await qc.cancelQueries();
  qc.clear();
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}
