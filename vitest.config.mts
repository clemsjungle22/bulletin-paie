import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Lancer les tests avec `npm test` (scripts/vitest.mjs) plutôt que `npx vitest` :
// sous Windows, un dossier courant en « c:\… » minuscule fait planter vitest.

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./", import.meta.url)) } },
  test: { environment: "node", include: ["lib/**/*.test.ts"] },
});
