import type { InstagramImportStrategy, InstagramParseResponse } from "@bondery/schemas";
import {
  instagramImportCommitRequestSchema,
  instagramImportCommitResponseSchema,
  instagramParseResponseSchema,
} from "@bondery/schemas";
import { IMPORT_HANDLE_LOOKUP_CHUNK_SIZE } from "@bondery/schemas/constants";
import type { FastifyZodOpenApiSchema } from "fastify-zod-openapi";
import { domainDb } from "../../../domains/_shared/domain-db.js";
import { commitInstagramImport } from "../../../domains/import/instagram.js";
import { canonicalHandleForPlatform } from "../../../lib/contacts/canonical-handle.js";
import { UPLOAD_LIMITS } from "../../../lib/platform/config.js";
import { domainContextFromRequest } from "../../../lib/platform/domain-context.js";
import { badRequest } from "../../../lib/platform/errors/http-errors.js";
import type { AppRoutePlugin } from "../../../lib/platform/fastify-types.js";
import { withOkResponse } from "../../../lib/platform/openapi/responses.js";
import { IMPORT_TIER } from "../../../lib/platform/rate-limit.js";
import { withDomainRoute } from "../../../lib/platform/with-domain-route.js";
import { parseInstagramExportUpload } from "./parser.js";

const SUPPORTED_STRATEGIES: InstagramImportStrategy[] = [
  "close_friends",
  "following",
  "followers",
  "following_and_followers",
  "mutual_following",
];

function resolveStrategy(input: unknown): InstagramImportStrategy {
  if (typeof input !== "string") {
    return "following_and_followers";
  }

  const normalized = input.trim() as InstagramImportStrategy;
  return SUPPORTED_STRATEGIES.includes(normalized) ? normalized : "following_and_followers";
}

export const instagramImportRoutes: AppRoutePlugin = async (fastify) => {
  fastify.addHook("onRoute", (routeOptions) => {
    if (routeOptions.schema) {
      routeOptions.schema.tags = ["Import"];
    }
  });

  fastify.post(
    "/parse",
    {
      schema: {
        description: "Parse an Instagram export and preview contacts for import.",
        response: withOkResponse(instagramParseResponseSchema, "Parsed Instagram contacts"),
        summary: "Parse an Instagram export",
      } satisfies FastifyZodOpenApiSchema,
    },
    async (request) => {
      const ctx = domainContextFromRequest(request);
      const db = domainDb(ctx);

      try {
        const files: Array<{ fileName: string; content: Buffer }> = [];
        let strategy: InstagramImportStrategy = "following_and_followers";

        for await (const part of request.parts({
          limits: { fileSize: UPLOAD_LIMITS.instagramExport },
        })) {
          if (part.type === "file") {
            const content = await part.toBuffer();
            if (!content || !part.filename) {
              continue;
            }

            files.push({
              content,
              fileName: part.filename,
            });

            continue;
          }

          if (part.fieldname === "strategy") {
            strategy = resolveStrategy(part.value);
          }
        }

        const contacts = parseInstagramExportUpload(files, strategy);
        const normalizedHandles = Array.from(
          new Set(
            contacts
              .map((contact) => canonicalHandleForPlatform("instagram", contact.instagramUsername))
              .filter((handle): handle is string => Boolean(handle)),
          ),
        );

        const existingHandleSet = new Set<string>();

        if (normalizedHandles.length > 0) {
          for (
            let index = 0;
            index < normalizedHandles.length;
            index += IMPORT_HANDLE_LOOKUP_CHUNK_SIZE
          ) {
            const handleChunk = normalizedHandles.slice(
              index,
              index + IMPORT_HANDLE_LOOKUP_CHUNK_SIZE,
            );

            const existingRows = await db.peopleSocial.findMany({
              select: { handle: true },
              where: {
                handle: { in: handleChunk },
                platform: "instagram",
                userId: ctx.user.id,
              },
            });

            for (const row of existingRows) {
              if (typeof row.handle !== "string") {
                continue;
              }

              existingHandleSet.add(row.handle);
            }
          }
        }

        const contactsWithExistingState: InstagramParseResponse["contacts"] = [];
        for (const contact of contacts) {
          const normalizedHandle = canonicalHandleForPlatform(
            "instagram",
            contact.instagramUsername,
          );
          contactsWithExistingState.push({
            ...contact,
            alreadyExists: Boolean(normalizedHandle && existingHandleSet.has(normalizedHandle)),
          });
        }

        const response: InstagramParseResponse = {
          contacts: contactsWithExistingState,
          invalidCount: contactsWithExistingState.filter((item) => !item.isValid).length,
          totalCount: contactsWithExistingState.length,
          validCount: contactsWithExistingState.filter((item) => item.isValid).length,
        };

        return response;
      } catch (error) {
        const message = error instanceof Error ? error.message : "Failed to parse Instagram export";
        throw badRequest(message, "bad_request");
      }
    },
  );

  fastify.post(
    "/commit",
    {
      config: { rateLimit: IMPORT_TIER },
      schema: {
        body: instagramImportCommitRequestSchema,
        description: "Commit an Instagram import from previously parsed contacts.",
        response: withOkResponse(instagramImportCommitResponseSchema, "Instagram import result"),
        summary: "Commit an Instagram import",
      } satisfies FastifyZodOpenApiSchema,
    },
    withDomainRoute({ body: instagramImportCommitRequestSchema }, async (ctx, { body }) =>
      commitInstagramImport(ctx, body.contacts),
    ),
  );
};
