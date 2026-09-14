"use client";

/**
 * Browser auth client (same-domain server, so no baseURL needed).
 * Exported helpers: signIn / signUp / useSession / signOut.
 */

import { createAuthClient } from "better-auth/react";

export const authClient = createAuthClient();

export const { signIn, signUp, useSession, signOut, updateUser, deleteUser } = authClient;
