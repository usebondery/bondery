import { API_ROUTES } from "@bondery/helpers/globals/paths";
import type { ChatSession } from "@bondery/schemas";
import {
  chatMessagesListResponseSchema,
  chatSessionCreatedResponseSchema,
  chatSessionsListResponseSchema,
} from "@bondery/schemas";
import type { UIMessage } from "ai";
import { clientApiJson, clientApiSend } from "@/lib/api/client";

import {
  buildChatSessionMessagesPath,
  CHAT_SESSIONS_LIST_PATH,
  type ChatMessageRow,
  mapChatMessageRowsToUI,
  parseChatSessionMessages,
  parseChatSessions,
} from "@/lib/api/resources/chat";

export type { ChatMessageRow } from "@/lib/api/resources/chat";

export async function createChatSession(): Promise<string> {
  const { session } = await clientApiJson(
    API_ROUTES.CHAT_SESSIONS,
    chatSessionCreatedResponseSchema,
    {
      body: JSON.stringify({}),
      headers: { "Content-Type": "application/json" },
      method: "POST",
    },
  );

  if (!session?.id) {
    throw new Error("Chat session was created but response did not include id");
  }

  return session.id;
}

export async function deleteChatSession(sessionId: string): Promise<void> {
  await clientApiSend(`${API_ROUTES.CHAT_SESSIONS}/${sessionId}`, { method: "DELETE" });
}

export async function getChatSessions(): Promise<ChatSession[]> {
  const raw = await clientApiJson(CHAT_SESSIONS_LIST_PATH, chatSessionsListResponseSchema);

  return parseChatSessions(raw);
}

export async function getChatSessionMessages(sessionId: string): Promise<ChatMessageRow[]> {
  const raw = await clientApiJson(
    buildChatSessionMessagesPath(sessionId),
    chatMessagesListResponseSchema,
  );

  return parseChatSessionMessages(raw);
}

export async function getChatSessionMessagesUI(sessionId: string): Promise<UIMessage[]> {
  const rows = await getChatSessionMessages(sessionId);

  return mapChatMessageRowsToUI(rows);
}
