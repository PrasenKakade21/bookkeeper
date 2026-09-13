/**
 * Better-Auth instance (server only — never import from client components).
 *
 * - Database: Turso via the Drizzle adapter (lib/db/server.ts).
 * - Methods: email+password (zero external setup) and Google OAuth, which is
 *   only registered when GOOGLE_CLIENT_ID/SECRET are set so local/dev and
 *   pre-OAuth deploys keep working with email auth alone.
 */

import { betterAuth } from "better-auth";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { db } from "./db/server";
import * as schema from "./db/auth-schema";

const googleClientId = process.env.GOOGLE_CLIENT_ID;
const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET;

export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: "sqlite",
    schema,
  }),
  emailAndPassword: {
    enabled: true,
  },
  socialProviders: {
    ...(googleClientId && googleClientSecret
      ? {
          google: {
            clientId: googleClientId,
            clientSecret: googleClientSecret,
            // Persist the Google avatar onto user.image so Profile can show it.
            // (Google returns the avatar as `picture`.)
            mapProfileToUser: (profile: {
              name?: string;
              email?: string;
              picture?: string;
            }) => ({
              name: profile.name,
              email: profile.email,
              image: profile.picture,
            }),
          },
        }
      : {}),
  },
});
