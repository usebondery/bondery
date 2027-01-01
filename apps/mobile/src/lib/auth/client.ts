import { expoClient } from "@better-auth/expo/client";
import { lastLoginMethodClient } from "@better-auth/expo/plugins";
import { detachPromise } from "@bondery/helpers/async";
import { BETTER_AUTH_BASE_PATH } from "@bondery/helpers/globals/paths";
import { expoPasskeyClient } from "@lobehub/expo-better-auth-passkey";
import { magicLinkClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";
import * as SecureStore from "expo-secure-store";
import * as WebBrowser from "expo-web-browser";
import { API_URL, HAS_MOBILE_CONFIG } from "../config";
import { resolveExpoLastLoginMethod } from "./last-login-method";
import { AUTH_SCHEME } from "./native-auth-deep-link";

WebBrowser.maybeCompleteAuthSession();

const AUTH_STORAGE_PREFIX = "bondery";
const AUTH_COOKIE_STORAGE_KEY = `${AUTH_STORAGE_PREFIX}_cookie`;
const AUTH_NATIVE_STORAGE = SecureStore;
const LAST_LOGIN_METHOD_STORAGE_KEY = `${AUTH_STORAGE_PREFIX}_last_login_method`;

const lastLoginMemory = new Map<string, string>();

/**
 * Sync `getItem` over SecureStore. Expo `lastLoginMethodClient`
 * reads last-used synchronously and writes asynchronously.
 */
const lastLoginStorage = {
  deleteItemAsync: async (key: string) => {
    lastLoginMemory.delete(key);
    await AUTH_NATIVE_STORAGE.deleteItemAsync(key);
  },
  getItem: (key: string) => lastLoginMemory.get(key) ?? null,
  setItem: async (key: string, value: string) => {
    lastLoginMemory.set(key, value);
    await AUTH_NATIVE_STORAGE.setItemAsync(key, value);
  },
};

async function hydrateLastLoginMethod(): Promise<void> {
  const value = await AUTH_NATIVE_STORAGE.getItemAsync(LAST_LOGIN_METHOD_STORAGE_KEY);
  if (value) {
    lastLoginMemory.set(LAST_LOGIN_METHOD_STORAGE_KEY, value);
  }
}

async function rememberLastLoginMethod(method: string): Promise<void> {
  await lastLoginStorage.setItem(LAST_LOGIN_METHOD_STORAGE_KEY, method);
}

detachPromise(hydrateLastLoginMethod());

/** Sign-in and session calls send no `signal`, so Better Auth needs the limit as an option. */
const AUTH_TIMEOUT_MS = 30_000;

const authClient = HAS_MOBILE_CONFIG
  ? createAuthClient({
      basePath: BETTER_AUTH_BASE_PATH,
      baseURL: API_URL,
      fetchOptions: { timeout: AUTH_TIMEOUT_MS },
      plugins: [
        expoClient({
          scheme: AUTH_SCHEME,
          storage: AUTH_NATIVE_STORAGE,
          storagePrefix: AUTH_STORAGE_PREFIX,
        }),
        lastLoginMethodClient({
          customResolveMethod: resolveExpoLastLoginMethod,
          storage: lastLoginStorage,
          storagePrefix: AUTH_STORAGE_PREFIX,
        }),
        expoPasskeyClient(),
        magicLinkClient(),
      ],
    })
  : null;

export { AUTH_SCHEME, nativeAuthDeepLink } from "./native-auth-deep-link";
export {
  AUTH_COOKIE_STORAGE_KEY,
  AUTH_NATIVE_STORAGE,
  AUTH_STORAGE_PREFIX,
  authClient,
  hydrateLastLoginMethod,
  LAST_LOGIN_METHOD_STORAGE_KEY,
  lastLoginStorage,
  rememberLastLoginMethod,
};
