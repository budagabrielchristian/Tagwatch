import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./styles/theme.css";

/** Până pornește backend-ul, API-ul e simulat în browser cu MSW. Cu VITE_API_URL setat, mock-urile se opresc. */
async function enableMocks() {
  if (import.meta.env.VITE_API_URL) return;
  const { worker } = await import("./mocks/browser");
  await worker.start({ onUnhandledFrame: "bypass", quiet: true });
}

enableMocks().then(() => {
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
});
