import { existsSync } from "node:fs";
import { defineConfig } from "drizzle-kit";

// drizzle-kit ne lit pas les fichiers .env de Next : on charge .env.local s'il existe.
if (existsSync(".env.local")) process.loadEnvFile(".env.local");

export default defineConfig({
  schema: "./db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: { url: process.env.DATABASE_URL ?? "" },
  // Ne gérer que le schéma public : auth, storage… appartiennent à Supabase.
  schemaFilter: ["public"],
  strict: true,
  verbose: true,
});
