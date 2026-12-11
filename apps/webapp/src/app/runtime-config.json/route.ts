import { resolveWebappRuntimeConfig } from "@/lib/platform/deploymentFeatures.server";

export const dynamic = "force-dynamic";

export async function GET() {
  const config = await resolveWebappRuntimeConfig();

  return Response.json(config, {
    headers: {
      "Cache-Control": "no-store",
    },
  });
}
