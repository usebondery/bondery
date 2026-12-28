import { type BuildAppOptions, buildApp } from "../build-app.js";
import { registerAuthRoutes } from "../lib/auth/routes.js";
import { shutdownRedis } from "../lib/data/redis.js";
import { registerDefaultNotFoundHandler } from "../lib/platform/rate-limit.js";

export async function createTestApp(options: BuildAppOptions = {}) {
  const app = await buildApp(options);
  registerDefaultNotFoundHandler(app);
  await registerAuthRoutes(app);
  // Same as `buildServer`. An open Redis socket keeps the test process alive.
  app.addHook("onClose", shutdownRedis);
  await app.ready();
  return app;
}
