import { WEBAPP_ROUTES } from "@bondery/helpers/globals/paths";
import type { Route } from "next";
import type { SettingsSectionId } from "../settingsSections";

/** The Settings menu, or the page of one section. */
export function routeSettings(section?: SettingsSectionId): Route {
  if (!section) {
    return WEBAPP_ROUTES.SETTINGS as Route;
  }
  return `${WEBAPP_ROUTES.SETTINGS}/${section}` as Route;
}
