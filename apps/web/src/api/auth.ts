import type { User, UserSettings } from "@tagwatch/shared";
import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { api } from "./client";

export const authKeys = {
  me: ["me"] as const,
  settings: ["me", "settings"] as const,
  stats: ["me", "stats"] as const,
  showcase: ["showcase"] as const,
};

/** Cine e conectat. `undefined` cât se încarcă, `null` pentru vizitatori. */
export function useMe() {
  return useQuery({ queryKey: authKeys.me, queryFn: api.me, staleTime: 60_000, retry: false });
}

/** La schimbarea contului, datele contului vechi nu trebuie să mai apară nicăieri. */
function switchAccount(qc: QueryClient, user: User | null) {
  qc.removeQueries({ predicate: (q) => q.queryKey[0] !== "me" && q.queryKey[0] !== "showcase" });
  qc.removeQueries({ queryKey: authKeys.settings });
  qc.removeQueries({ queryKey: authKeys.stats });
  qc.setQueryData(authKeys.me, user);
}

export function useLogin() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: api.login, onSuccess: (u) => switchAccount(qc, u) });
}

export function useRegister() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: api.register, onSuccess: (u) => switchAccount(qc, u) });
}

export function useForgotPassword() {
  return useMutation({ mutationFn: api.forgotPassword });
}

export function useResetPassword() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: api.resetPassword, onSuccess: (u) => switchAccount(qc, u) });
}

export function useDemoLogin() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: api.loginDemo, onSuccess: (u) => switchAccount(qc, u) });
}

export function useLogout() {
  const qc = useQueryClient();
  // Doar după ce serverul a închis sesiunea: altfel pagina ar arăta „ieșit”, iar la reîncărcare am fi tot în cont.
  return useMutation({ mutationFn: api.logout, onSuccess: () => switchAccount(qc, null) });
}

/** `leave` rulează înaintea ștergerii sesiunii din cache, ca pagina contului să nu mai apuce să ceară conectarea. */
export function useDeleteAccount(leave: () => void) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.deleteAccount,
    onSuccess: () => {
      leave();
      switchAccount(qc, null);
    },
  });
}

export function useUpdateAccount() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: api.updateAccount, onSuccess: (u) => qc.setQueryData(authKeys.me, u) });
}

export function useChangePassword() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.changePassword,
    onSuccess: () => qc.setQueryData<User | null>(authKeys.me, (u) => (u ? { ...u, hasPassword: true } : u)),
  });
}

export function useSettings(enabled = true) {
  return useQuery({ queryKey: authKeys.settings, queryFn: api.settings, enabled, staleTime: 5 * 60_000 });
}

/** Setările se salvează imediat, cu actualizare optimistă și revenire la eroare. */
export function useSaveSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.saveSettings,
    onMutate: async (next: UserSettings) => {
      await qc.cancelQueries({ queryKey: authKeys.settings });
      const prev = qc.getQueryData<UserSettings>(authKeys.settings);
      qc.setQueryData(authKeys.settings, next);
      return { prev };
    },
    onError: (_e, _v, ctx) => ctx?.prev && qc.setQueryData(authKeys.settings, ctx.prev),
    onSuccess: (s) => qc.setQueryData(authKeys.settings, s),
  });
}

export function useStats() {
  return useQuery({ queryKey: authKeys.stats, queryFn: api.stats });
}

export function useShowcase(enabled: boolean) {
  return useQuery({ queryKey: authKeys.showcase, queryFn: api.showcase, enabled, staleTime: 5 * 60_000 });
}

/** Inițialele pentru avatar: „Ana Pop” → „AP”. */
export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? (parts.at(-1)?.[0] ?? "") : "")).toUpperCase() || "?";
}
