import { BONDERY_STEP_UP_HEADER } from "@bondery/helpers/globals/paths";
import type { McpConsentListItem } from "@bondery/schemas";
import { mcpConsentsListResponseSchema } from "@bondery/schemas";
import { clientApiJson, clientApiSend } from "@/lib/api/client";
import { MCP_CONSENTS_API_PATH, parseMcpConsentsList } from "@/lib/api/resources/mcpConsents";

export async function getMcpConsents(): Promise<McpConsentListItem[]> {
  const raw = await clientApiJson(MCP_CONSENTS_API_PATH, mcpConsentsListResponseSchema);
  return parseMcpConsentsList(raw);
}

export async function revokeMcpConsent(id: string, stepUpToken: string): Promise<void> {
  await clientApiSend(`${MCP_CONSENTS_API_PATH}/${id}`, {
    headers: { [BONDERY_STEP_UP_HEADER]: stepUpToken },
    method: "DELETE",
  });
}
