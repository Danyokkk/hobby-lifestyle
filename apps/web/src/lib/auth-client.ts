"use client";
import { createAuthClient } from "better-auth/react";
import { passkeyClient } from "@better-auth/passkey/client";
import { oauthProviderClient } from "@better-auth/oauth-provider/client";

// oauthProviderClient: on the sign-in page of an AI app's "Connect" flow, signing in continues that flow.
export const authClient = createAuthClient({ plugins: [passkeyClient(), oauthProviderClient()] });
export const { signIn, signUp, signOut, useSession } = authClient;
