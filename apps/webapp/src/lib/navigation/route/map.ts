import { WEBAPP_ROUTES } from "@bondery/helpers/globals/paths";
import type { Route } from "next";

/** The map with one pin for each saved address. */
export function routeMapAddresses(): Route {
  return `${WEBAPP_ROUTES.MAP}?view=addresses` as Route;
}
