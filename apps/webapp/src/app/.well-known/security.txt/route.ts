import { permanentRedirectExternal } from "@/lib/navigation/redirect/external";
import { readWebappPublicUrls } from "@/lib/platform/runtimeConfig.server";

const TRAILING_SLASHES = /\/+$/u;

export function GET() {
  const origin = readWebappPublicUrls().websiteUrl.replace(TRAILING_SLASHES, "");
  permanentRedirectExternal(`${origin}/.well-known/security.txt`);
}
