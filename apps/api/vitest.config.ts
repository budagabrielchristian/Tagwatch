import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Fiecare test pornește o bază PGlite nouă și rulează migrațiile; pe un calculator ocupat (de exemplu cu
    // `npm run dev` pornit) asta trece de 10 s.
    hookTimeout: 30_000,
    testTimeout: 30_000,
  },
});
