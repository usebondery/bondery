import { type BuildAppOptions, buildApp } from "../build-app.js";
import { registerAuthRoutes } from "../lib/auth/routes.js";
import { registerDefaultNotFoundHandler } from "../lib/platform/rate-limit.js";

export async function createTestApp(options: BuildAppOptions = {}) {
  const app = await buildApp(options);
  registerDefaultNotFoundHandler(app);
  await registerAuthRoutes(app);
  await app.ready();
  return app;
}
