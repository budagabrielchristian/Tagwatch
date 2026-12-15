import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "motion/react";
import type { CSSProperties } from "react";
import { createBrowserRouter } from "react-router";
import { RouterProvider } from "react-router/dom";
import { Toaster } from "sonner";
import { AppShell } from "@/components/AppShell";
import { Dashboard } from "@/routes/Dashboard";
import { NotFound } from "@/routes/NotFound";
import { RequireAuth } from "@/components/RequireAuth";
import { Login, Register, ResetPassword } from "@/routes/Auth";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 10_000, refetchOnWindowFocus: false, retry: 1 },
  },
});

const router = createBrowserRouter([
  {
    element: <AppShell />,
    children: [
      { index: true, element: <Dashboard /> },
      // Detaliul (cu graficul d3) și alertele se încarcă la cerere; dashboard-ul rămâne în pachetul principal.
      { path: "p/:id", lazy: async () => ({ Component: (await import("@/routes/ProductDetail")).ProductDetail }) },
      {
        path: "cautare",
        lazy: async () => {
          const { Search } = await import("@/routes/Search");
          return { element: <RequireAuth><Search /></RequireAuth> };
        },
      },
      {
        path: "produse",
        lazy: async () => {
          const { MyProducts } = await import("@/routes/MyProducts");
          return { element: <RequireAuth><MyProducts /></RequireAuth> };
        },
      },
      {
        path: "trending",
        lazy: async () => {
          const { Trending } = await import("@/routes/Trending");
          return { element: <RequireAuth><Trending /></RequireAuth> };
        },
      },
      {
        path: "alerte",
        lazy: async () => {
          const { Alerts } = await import("@/routes/Alerts");
          return { element: <RequireAuth><Alerts /></RequireAuth> };
        },
      },
      {
        path: "profil",
        lazy: async () => {
          const { Profile } = await import("@/routes/Profile");
          return { element: <RequireAuth><Profile /></RequireAuth> };
        },
      },
      // Starea magazinelor, pentru noi: cere tokenul de admin, nu e legată din meniu.
      { path: "admin", lazy: async () => ({ Component: (await import("@/routes/Admin")).Admin }) },
      { path: "magazine", lazy: async () => ({ Component: (await import("@/routes/Stores")).StoresIndex }) },
      { path: "magazine/:code", lazy: async () => ({ Component: (await import("@/routes/Stores")).StoreHonestyPage }) },
      { path: "stare-produse", lazy: async () => ({ Component: (await import("@/routes/ConditionGuide")).ConditionGuide }) },
      { path: "conectare", element: <Login /> },
      { path: "cont-nou", element: <Register /> },
      { path: "resetare-parola", element: <ResetPassword /> },
      { path: "*", element: <NotFound /> },
    ],
  },
]);

/** Toast-urile în aceeași paletă monocromă. Se închid și cu swipe (sonner). */
const toasterStyle = {
  "--normal-bg": "var(--c-surface)",
  "--normal-text": "var(--c-ink)",
  "--normal-border": "var(--c-line)",
  "--error-bg": "var(--c-surface)",
  "--error-text": "var(--c-ink)",
  "--error-border": "var(--c-line)",
} as CSSProperties;

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      {/* Mișcare redusă: Motion sare peste animațiile de transformare când sistemul o cere. */}
      <MotionConfig reducedMotion="user">
        <RouterProvider router={router} />
        <Toaster
          theme="dark"
          position="bottom-right"
          style={toasterStyle}
          toastOptions={{
            classNames: {
              toast: "!rounded-lg !shadow-pop !font-sans",
              description: "!text-ink-2",
              actionButton: "!bg-accent !text-on-accent !rounded-lg",
            },
          }}
        />
      </MotionConfig>
    </QueryClientProvider>
  );
}
