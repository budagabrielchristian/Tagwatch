import {
  ProductDetail,
  ProductSummary,
  SearchResult,
  StoreHonesty,
  TelegramChannel,
  TrendingProduct,
  User,
  UserSettings,
  UserStats,
  Watch,
  type AddProductInput,
  type ChangePasswordInput,
  type ForgotPasswordInput,
  type LoginInput,
  type ResetPasswordInput,
  type RegisterInput,
  type UpdateAccountInput,
  type UpsertWatchInput,
} from "@tagwatch/shared";
import { z } from "zod";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly data: { error?: string; existingId?: string; field?: string } | null,
  ) {
    super(message);
  }
}

async function request<T>(path: string, schema: z.ZodType<T> | null, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  if (!res.ok) {
    let data: ApiError["data"] = null;
    try {
      data = (await res.json()) as ApiError["data"];
    } catch {
      /* răspuns fără corp */
    }
    throw new ApiError(data?.error ?? "Ceva n-a mers. Încearcă din nou.", res.status, data);
  }
  if (res.status === 204 || !schema) return undefined as T;
  return schema.parse(await res.json());
}

const json = (body: unknown): RequestInit => ({ body: JSON.stringify(body) });

export const api = {
  listProducts: () => request("/products", z.array(ProductSummary)),
  /** Cele mai urmărite produse, cu numărul de conturi. */
  trending: (limit?: number) => request(`/trending${limit ? `?limit=${limit}` : ""}`, z.array(TrendingProduct)),
  getProduct: (id: string) => request(`/products/${id}`, ProductDetail),
  addProduct: (input: AddProductInput) => request("/products", ProductSummary, { method: "POST", ...json(input) }),
  /** Pagina unui produs pe care nu-l urmărești: îl pregătește serverul și întoarce ID-ul. */
  openProduct: (input: { url: string; title?: string }) =>
    request("/products/open", z.object({ id: z.string() }), { method: "POST", ...json(input) }),
  search: (q: string, signal?: AbortSignal) =>
    request(`/search?q=${encodeURIComponent(q)}`, z.array(SearchResult), { signal }),
  searchAll: (q: string, signal?: AbortSignal) =>
    request(`/search?all=1&q=${encodeURIComponent(q)}`, z.array(SearchResult), { signal }),
  preview: (url: string, signal?: AbortSignal) =>
    request(`/preview?url=${encodeURIComponent(url)}`, SearchResult.nullable(), { signal }),
  refreshProduct: (id: string) => request(`/products/${id}/refresh`, ProductSummary, { method: "POST" }),
  deleteProduct: (id: string) => request(`/products/${id}`, null, { method: "DELETE" }),

  listWatches: () => request("/watches", z.array(Watch)),
  upsertWatch: (input: UpsertWatchInput) => request("/watches", Watch, { method: "PUT", ...json(input) }),
  setWatchActive: (id: string, active: boolean) =>
    request(`/watches/${id}`, Watch, { method: "PATCH", ...json({ active }) }),
  deleteWatch: (id: string) => request(`/watches/${id}`, null, { method: "DELETE" }),

  telegram: () => request("/channels/telegram", TelegramChannel),
  telegramAction: (action: "link" | "confirm" | "unlink") =>
    request(`/channels/telegram/${action}`, TelegramChannel, { method: "POST" }),

  /** Utilizatorul conectat, sau null fără sesiune. */
  me: async () => {
    try {
      return await request("/me", User.nullable());
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return null;
      throw e;
    }
  },
  register: (input: RegisterInput) => request("/auth/register", User, { method: "POST", ...json(input) }),
  login: (input: LoginInput) => request("/auth/login", User, { method: "POST", ...json(input) }),
  forgotPassword: (input: ForgotPasswordInput) => request("/auth/forgot", null, { method: "POST", ...json(input) }),
  /** Parola nouă din linkul primit pe email; serverul deschide și sesiunea. */
  resetPassword: (input: ResetPasswordInput) => request("/auth/reset", User, { method: "POST", ...json(input) }),
  /** Doar în modul fără server (`npm run dev:mock`): contul cu produsele de test ale mock-urilor. */
  loginMock: () => request("/auth/demo", User, { method: "POST" }),
  logout: () => request("/auth/logout", null, { method: "POST" }),
  updateAccount: (input: UpdateAccountInput) => request("/me", User, { method: "PATCH", ...json(input) }),
  changePassword: (input: ChangePasswordInput) => request("/me/password", null, { method: "POST", ...json(input) }),
  deleteAccount: () => request("/me", null, { method: "DELETE" }),
  exportData: () => request("/me/export", z.unknown()),
  settings: () => request("/me/settings", UserSettings),
  saveSettings: (input: UserSettings) => request("/me/settings", UserSettings, { method: "PUT", ...json(input) }),
  stats: () => request("/me/stats", UserStats),
  /** Scorul de sinceritate al magazinelor; public. */
  storesHonesty: () => request("/stores/honesty", z.array(StoreHonesty)),
  storeHonesty: (code: string) => request(`/stores/${encodeURIComponent(code)}/honesty`, StoreHonesty),
};
