import { randomUUID } from "node:crypto";
import { agentFeedbackRequestSchema } from "@bondery/schemas";
import type { McpServer } from "@modelcontextprotocol/server";
import type { DomainContext } from "../../../domains/_shared/context.js";
import { agentFeedbackResponseSchema } from "../../../services/assistant-tools/feedback.js";
import { mcpJsonResult, runMcpTool } from "./json.js";
import { mcpToolMeta } from "./mcp-tool-meta.js";

/**
 * A fault description only. The shared schema also carries product feedback
 * and an NPS score, which are not a tool fault and give an agent room to pass
 * conversation text, so this tool leaves them out.
 */
const mcpFeedbackRequestSchema = agentFeedbackRequestSchema.omit({
  generalFeedback: true,
  npsScore: true,
});

/**
 * Agent defect report. Same delivery path as `POST /me/feedback`, so a report
 * from an assistant lands in the inbox we already read.
 *
 * Not a write tool: it changes no CRM data. A Read only token can report a
 * broken read tool, so this tool uses `runMcpTool`, not `runMcpWriteTool`.
 *
 * See `.agents/skills/bondery-ux/references/common/agent-interfaces.md`.
 */
export function registerFeedbackMcpTools(server: McpServer, ctx: DomainContext): void {
  server.registerTool(
    "create_agent_feedback",
    {
      ...mcpToolMeta("create", "Report a tool problem"),
      description:
        "Report a problem with these tools so the Bondery team can review it. Ask the user first, and call this only after they agree. Use it when a tool returns a wrong result, an argument or description is unclear, or a capability you need is missing. Send a short description of the fault only: the tool, what you expected, what you got, and the request_id. Do not send the conversation, its history, a summary of it, or contact data. Returns a report id.",
      inputSchema: mcpFeedbackRequestSchema,
      outputSchema: agentFeedbackResponseSchema,
    },
    async (args) =>
      runMcpTool(ctx, async () => {
        // Loaded on demand: the email renderer is heavy and unused until a
        // report is sent.
        const { sendFeedbackEmail } = await import("../../../services/notifications/feedback.js");
        const reportId = randomUUID();
        await sendFeedbackEmail({
          agentReport: {
            actual: args.actual,
            expected: args.expected,
            kind: args.kind,
            requestId: args.requestId,
            toolName: args.toolName,
          },
          userEmail: ctx.user.email,
          userId: ctx.user.id,
        });
        const reply = agentFeedbackResponseSchema.parse({
          message:
            "Report received. The Bondery team will review it. Do not retry the failing call with the same arguments.",
          reportId,
        });
        return mcpJsonResult(reply);
      }),
  );
}
