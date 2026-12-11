import type { ThunderbirdParseResponse } from "@bondery/schemas";
import {
  thunderbirdImportCommitRequestSchema,
  thunderbirdParseResponseSchema,
  vcardImportCommitResponseSchema,
} from "@bondery/schemas";
import type { FastifyZodOpenApiSchema } from "fastify-zod-openapi";
import { domainDb } from "../../../domains/_shared/domain-db.js";
import { commitThunderbirdImport } from "../../../domains/import/thunderbird.js";
import { loadDefaultPhoneCountryForUser } from "../../../lib/me/default-phone-country.js";
import { UPLOAD_LIMITS } from "../../../lib/platform/config.js";
import { domainContextFromRequest } from "../../../lib/platform/domain-context.js";
import { badRequest } from "../../../lib/platform/errors/http-errors.js";
import type { AppRoutePlugin } from "../../../lib/platform/fastify-types.js";
import { withOkResponse } from "../../../lib/platform/openapi/responses.js";
import { IMPORT_TIER } from "../../../lib/platform/rate-limit.js";
import { withDomainRoute } from "../../../lib/platform/with-domain-route.js";
import { parseThunderbirdCsvUpload } from "./parser.js";

export const thunderbirdImportRoutes: AppRoutePlugin = async (fastify) => {
  fastify.addHook("onRoute", (routeOptions) => {
    if (routeOptions.schema) {
      routeOptions.schema.tags = ["Import"];
    }
  });

  fastify.post(
    "/parse",
    {
      schema: {
        description: "Parse a Thunderbird address book CSV and preview contacts for import.",
        response: withOkResponse(thunderbirdParseResponseSchema, "Parsed Thunderbird contacts"),
        summary: "Parse a Thunderbird export",
      } satisfies FastifyZodOpenApiSchema,
    },
    async (request) => {
      try {
        const files: Array<{ fileName: string; content: Buffer }> = [];

        for await (const part of request.parts({
          limits: { fileSize: UPLOAD_LIMITS.thunderbirdCsv },
        })) {
          if (part.type !== "file") {
            continue;
          }

          const content = await part.toBuffer();
          if (!content || !part.filename) {
            continue;
          }

          files.push({
            content,
            fileName: part.filename,
          });
        }

        const ctx = domainContextFromRequest(request);
        const defaultCountry = await loadDefaultPhoneCountryForUser(domainDb(ctx), ctx.user.id);
        const contacts = await parseThunderbirdCsvUpload(files, defaultCountry);

        const response: ThunderbirdParseResponse = {
          contacts,
          invalidCount: contacts.filter((item) => !item.isValid).length,
          totalCount: contacts.length,
          validCount: contacts.filter((item) => item.isValid).length,
        };

        return response;
      } catch (error) {
        const message = error instanceof Error ? error.message : "Failed to parse Thunderbird CSV";
        throw badRequest(message, "bad_request");
      }
    },
  );

  fastify.post(
    "/commit",
    {
      config: { rateLimit: IMPORT_TIER },
      schema: {
        body: thunderbirdImportCommitRequestSchema,
        description: "Commit a Thunderbird import from previously parsed contacts.",
        response: withOkResponse(vcardImportCommitResponseSchema, "Thunderbird import result"),
        summary: "Commit a Thunderbird import",
      } satisfies FastifyZodOpenApiSchema,
    },
    withDomainRoute({ body: thunderbirdImportCommitRequestSchema }, async (ctx, { body }) =>
      commitThunderbirdImport(ctx, body.contacts),
    ),
  );
};
