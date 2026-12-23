import "server-only";

import { resolveLastLoginMethodCookieName } from "@bondery/helpers/auth/resolve-cookie-domain";
import { cookies } from "next/headers";
import { readWebappPublicUrls } from "@/lib/platform/runtimeConfig.server";

/** Reads the last-used login method from the cookie this deployment sets. */
export async function getLastUsedLoginMethodCookie(): Promise<string | null> {
  const cookieStore = await cookies();
  const name = resolveLastLoginMethodCookieName(readWebappPublicUrls().webappUrl);
  return cookieStore.get(name)?.value ?? null;
}
