import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "sqlite",
  schema: ["./lib/db/auth-schema.ts", "./lib/db/ledger-schema.ts"],
  out: "./drizzle",
});
