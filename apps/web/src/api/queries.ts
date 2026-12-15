import {
  parseProductUrl,
  titleFromUrl,
  type AddProductInput,
  type ProductDetail,
  type ProductSummary,
  type SearchResult,
  type StoreOffer,
  type UpsertWatchInput,
  type Watch,
} from "@tagwatch/shared";
import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { api, ApiError } from "./client";

export const keys = {
  products: ["products"] as const,
  product: (id: string) => ["products", id] as const,
  watches: ["watches"] as const,
  telegram: ["telegram"] as const,
};

const isPending = (p: Pick<ProductSummary, "scrape">) => p.scrape === "queued" || p.scrape === "fetching";

/** Cât timp un produs e verificat în fundal, interogăm des ca să arătăm progresul. */
export function useProducts(enabled = true) {
  return useQuery({
    enabled,
    queryKey: keys.products,
    queryFn: api.listProducts,
    refetchInterval: (q) => (q.state.data?.some(isPending) ? 1500 : false),
  });
}

export function useProduct(id: string) {
  return useQuery({
    queryKey: keys.product(id),
    queryFn: () => api.getProduct(id),
    // Și cât se citesc prețurile din celelalte magazine (cel mult 2 minute de la deschidere).
    refetchInterval: (q) => {
      const d = q.state.data;
      if (!d) return false;
      if (isPending(d)) return 1500;
      const waiting = d.offers.some((o) => o.match === "name" && o.state === "ok" && !o.lastCheckedAt);
      return waiting && q.state.dataUpdateCount < 40 ? 3000 : false;
    },
  });
}

/** Doherty: detaliile se încarcă în avans la hover, ca deschiderea să fie instantă. */
export function prefetchProduct(qc: QueryClient, id: string) {
  return qc.prefetchQuery({ queryKey: keys.product(id), queryFn: () => api.getProduct(id), staleTime: 15_000 });
}

/** Cheia stabilă a unui produs: nu se schimbă când ID-ul temporar e înlocuit de cel de pe server. */
export const productKey = (p: Pick<ProductSummary, "store" | "externalId">) => `${p.store}:${p.externalId}`;

/** Căutare după nume. Rezultatele vechi rămân pe ecran cât se încarcă cele noi, ca lista să nu clipească. */
export function useSearch(term: string) {
  const q = term.trim();
  return useQuery({
    queryKey: ["search", q],
    queryFn: ({ signal }) => api.search(q, signal),
    enabled: q.length >= 2,
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });
}

/** Toate rezultatele unei căutări, pentru pagina cu filtre. Filtrele se aplică pe loc, fără cereri noi. */
export function useSearchAll(term: string) {
  const q = term.trim();
  return useQuery({
    queryKey: ["search-all", q],
    queryFn: ({ signal }) => api.searchAll(q, signal),
    enabled: q.length >= 2,
    staleTime: 60_000,
  });
}

/** Ce știm despre un link lipit (titlu, preț, mărimi), înainte să fie urmărit. */
export function usePreview(url: string | null) {
  return useQuery({
    queryKey: ["preview", url],
    queryFn: ({ signal }) => api.preview(url!, signal),
    enabled: Boolean(url),
    staleTime: 60_000,
  });
}

export function useAddProduct() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: AddProductInput) => api.addProduct(input),
    // Doherty: cardul apare imediat, înainte de răspunsul serverului.
    onMutate: async ({ url, title, imageUrl, variant }: AddProductInput) => {
      const parsed = parseProductUrl(url);
      const prev = qc.getQueryData<ProductSummary[]>(keys.products);
      if (!parsed || !prev || prev.some((p) => productKey(p) === productKey(parsed))) return { prev, tempId: null };
      await qc.cancelQueries({ queryKey: keys.products });
      const tempId = `tmp-${Date.now()}`;
      const optimistic: ProductSummary = {
        id: tempId,
        store: parsed.store,
        externalId: parsed.externalId,
        url: parsed.canonicalUrl,
        title: title ?? titleFromUrl(url) ?? "Produs nou",
        currency: parsed.store === "amazon" ? "EUR" : "RON",
        priceBani: null,
        listPriceBani: null,
        previousPriceBani: null,
        inStock: true,
        min30Bani: null,
        spark: [],
        verdict: null,
        watching: false,
        scrape: "queued",
        lastCheckedAt: null,
        addedAt: new Date().toISOString(),
        imageUrl: imageUrl ?? null,
        variant: variant ?? null,
        retryAt: null,
      };
      qc.setQueryData<ProductSummary[]>(keys.products, [optimistic, ...prev]);
      return { prev, tempId };
    },
    onError: (_err, _url, ctx) => {
      if (ctx?.prev) qc.setQueryData(keys.products, ctx.prev);
    },
    onSuccess: (product, _url, ctx) => {
      qc.setQueryData<ProductSummary[]>(keys.products, (list = []) =>
        ctx?.tempId ? list.map((p) => (p.id === ctx.tempId ? product : p)) : [product, ...list],
      );
    },
    onSettled: () => qc.invalidateQueries({ queryKey: keys.products }),
  });
}

function patchProduct(qc: QueryClient, id: string, patch: Partial<ProductSummary>) {
  qc.setQueryData<ProductSummary[]>(keys.products, (list) => list?.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  qc.setQueryData<ProductDetail>(keys.product(id), (p) => (p ? { ...p, ...patch } : p));
}

export function useRefreshProduct(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.refreshProduct(id),
    onMutate: () => patchProduct(qc, id, { scrape: "queued" }),
    onSettled: () => qc.invalidateQueries({ queryKey: keys.products }),
  });
}

export function useDeleteProduct() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.deleteProduct(id),
    onMutate: (id: string) => {
      qc.setQueryData<ProductSummary[]>(keys.products, (list) => list?.filter((p) => p.id !== id));
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: keys.products });
      qc.invalidateQueries({ queryKey: keys.watches });
    },
  });
}

export function useWatches(enabled = true) {
  return useQuery({ queryKey: keys.watches, queryFn: api.listWatches, enabled });
}

export function useUpsertWatch() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: UpsertWatchInput) => api.upsertWatch(input),
    onMutate: (input: UpsertWatchInput) => patchProduct(qc, input.productId, { watching: true }),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: keys.watches });
      qc.invalidateQueries({ queryKey: keys.products });
    },
  });
}

export function useSetWatchActive() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) => api.setWatchActive(id, active),
    onMutate: ({ id, active }) => {
      qc.setQueryData<Watch[]>(keys.watches, (list) => list?.map((w) => (w.id === id ? { ...w, active } : w)));
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: keys.watches });
      qc.invalidateQueries({ queryKey: keys.products });
    },
  });
}

export function useDeleteWatch() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.deleteWatch(id),
    onMutate: (id: string) => {
      qc.setQueryData<Watch[]>(keys.watches, (list) => list?.filter((w) => w.id !== id));
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: keys.watches });
      qc.invalidateQueries({ queryKey: keys.products });
    },
  });
}

export function useTelegram(enabled = true) {
  return useQuery({
    queryKey: keys.telegram,
    queryFn: api.telegram,
    enabled,
    // Cât timp așteptăm codul la bot, verificăm des: contul se leagă singur când botul îl primește.
    refetchInterval: (q) => (q.state.data?.code ? 3000 : false),
  });
}

export function useTelegramAction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.telegramAction,
    onSuccess: (data) => qc.setQueryData(keys.telegram, data),
  });
}

/**
 * Deschide pagina unui produs fără să-l urmărești (din catalog): serverul îl creează dacă trebuie și îi citește prețul.
 * Pagina apare imediat cu ce știm din căutare (nume, poză); prețul se completează când îl citește serverul.
 */
export function useOpenProduct() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (r: SearchResult) => api.openProduct({ url: r.url, title: r.title }),
    onSuccess: ({ id }, r) => {
      if (!qc.getQueryData(keys.product(id))) {
        const now = new Date().toISOString();
        qc.setQueryData<ProductDetail>(keys.product(id), {
          id,
          store: r.store,
          externalId: r.externalId,
          url: r.url,
          title: r.title,
          currency: r.currency,
          priceBani: null,
          listPriceBani: null,
          previousPriceBani: null,
          inStock: null,
          min30Bani: null,
          spark: [],
          verdict: null,
          watching: false,
          scrape: "queued",
          lastCheckedAt: null,
          retryAt: null,
          addedAt: now,
          imageUrl: r.imageUrl,
          variant: null,
          history: [],
          offers: [],
          tracked: false,
        });
      }
      void qc.invalidateQueries({ queryKey: keys.product(id), exact: true });
    },
  });
}

/**
 * Urmărește același model și la celelalte magazine (ofertele găsite după nume), cu aceeași alertă, dacă e una.
 * Întoarce câte produse noi a adăugat.
 */
export function useTrackOffers() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ offers, alert }: { offers: StoreOffer[]; alert: Omit<UpsertWatchInput, "productId"> | null }) => {
      let added = 0;
      for (const o of offers) {
        let id: string | undefined;
        try {
          id = (await api.addProduct({ url: o.url, title: o.title })).id;
          added++;
        } catch (e) {
          // Îl urmărea deja: punem doar alerta.
          if (e instanceof ApiError && e.status === 409) id = e.data?.existingId;
          else throw e;
        }
        if (id && alert) await api.upsertWatch({ ...alert, productId: id });
      }
      return added;
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: keys.products });
      void qc.invalidateQueries({ queryKey: keys.watches });
    },
  });
}

/** Scorurile magazinelor se schimbă cel mult o dată la câteva ore: nu le cerem din nou la fiecare pagină. */
export function useStoresHonesty() {
  return useQuery({ queryKey: ["stores", "honesty"], queryFn: api.storesHonesty, staleTime: 30 * 60_000 });
}

export function useStoreHonesty(code: string) {
  return useQuery({ queryKey: ["stores", "honesty", code], queryFn: () => api.storeHonesty(code), staleTime: 30 * 60_000, retry: false });
}

/** „Trending”: se schimbă încet, deci nu-l cerem din nou la fiecare intrare pe pagină. */
export function useTrending(limit?: number) {
  return useQuery({ queryKey: ["trending", limit ?? "all"], queryFn: () => api.trending(limit), staleTime: 5 * 60_000 });
}
