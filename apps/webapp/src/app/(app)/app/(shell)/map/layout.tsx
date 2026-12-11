import { preloadWebNamespaces } from "@/lib/i18n/preloadNamespaces.server";
import { resolveLocaleSettings } from "@/lib/i18n/resolveLocaleSettings";

// The map is not gated. Its tiles come from OpenFreeMap (see components/map/openFreeMapStyle.ts),
// so drawing needs no credential of ours. Only geocoding, suggestions and timezone resolution
// call Mapy.com. A deployment with no key still plots every contact that already has
// coordinates; it just gains no new pins.
export default async function MapRouteLayout({ children }: { children: React.ReactNode }) {
  const { locale } = await resolveLocaleSettings();
  await preloadWebNamespaces(locale, ["web.map", "web.people"]);
  return children;
}
