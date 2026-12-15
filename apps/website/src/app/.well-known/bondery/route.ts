import { API_ROUTES } from "@bondery/helpers/globals/paths";
import { apiUrl } from "@/lib/api-url";
import { permanentRedirectExternal } from "@/lib/navigation/redirect/external";

/** Discovery pointer. The Bridge manifest stays on the API. */
export function GET() {
  permanentRedirectExternal(apiUrl(`${API_ROUTES.BRIDGE}/manifest`));
}
