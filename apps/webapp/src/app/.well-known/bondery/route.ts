import { API_ROUTES } from "@bondery/helpers/globals/paths";
import { joinApiUrl, resolvePublicApiBaseUrl } from "@/lib/api/resolveServerApiUrl";
import { permanentRedirectExternal } from "@/lib/navigation/redirect/external";

/** Discovery pointer. The Bridge manifest stays on the public API origin. */
export function GET() {
  permanentRedirectExternal(joinApiUrl(resolvePublicApiBaseUrl(), `${API_ROUTES.BRIDGE}/manifest`));
}
