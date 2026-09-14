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
import { eq } from "drizzle-orm";
import { db } from "./db/server";
import * as schema from "./db/auth-schema";
import { serverBooks, serverSessions } from "./db/ledger-schema";

const googleClientId = process.env.GOOGLE_CLIENT_ID;
const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET;

export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: "sqlite",
    schema,
  }),
  session: {
    // Serve session checks from a signed cookie instead of hitting Turso on
    // every getSession (sync, deletes, useSession mounts). The cookie lapses
    // after 15 minutes, then one DB read re-issues it.
    cookieCache: {
      enabled: true,
      maxAge: 900,
    },
  },
  emailAndPassword: {
    enabled: true,
  },
  user: {
    deleteUser: {
      enabled: true,
      // Erase the cloud ledger alongside the account so no orphaned rows
      // (books, sessions, loan names) survive on the server. The on-device
      // library is untouched — it lives with the user, not with us.
      beforeDelete: async (user) => {
        await db.delete(serverSessions).where(eq(serverSessions.userId, user.id));
        await db.delete(serverBooks).where(eq(serverBooks.userId, user.id));
      },
    },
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
