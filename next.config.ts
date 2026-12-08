import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  experimental: {
    agentFeedback: true,
    serverActions: {
      // P-roll envoyé à l'écran d'import : 8 Mo max (lib/import/fichier.ts) + enveloppe multipart.
      bodySizeLimit: "9mb",
    },
  },
  async redirects() {
    // Pas encore de tableau de bord : l'accueil mène à l'import.
    return [{ source: "/", destination: "/import", permanent: false }];
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
