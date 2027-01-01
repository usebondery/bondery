import { exportContactsVcardRequestSchema, MAX_VCARD_EXPORT_CONTACTS } from "@bondery/schemas";
import { EXAMPLE_VCARD_EXPORT } from "@bondery/schemas/openapi/fixtures/responses";
import type { FastifyZodOpenApiSchema } from "fastify-zod-openapi";
import { z } from "zod";
import { attachmentDisposition } from "../../lib/platform/content-disposition.js";
import { domainContextFromRequest } from "../../lib/platform/domain-context.js";
import type { AppFastifyInstance } from "../../lib/platform/fastify-types.js";
import { withOkResponse } from "../../lib/platform/openapi/responses.js";
import { VCARD_EXPORT_TIER } from "../../lib/platform/rate-limit.js";
import { getContactsVCardExport } from "../../services/contacts/queries.js";

export function registerContactVcardRoutes(fastify: AppFastifyInstance): void {
  fastify.post(
    "/vcard",
    {
      // The response holds the data of up to 50 people, so it is not stored for a replay.
      config: { idempotency: false, rateLimit: VCARD_EXPORT_TIER },
      schema: {
        body: exportContactsVcardRequestSchema,
        description: `Export up to ${MAX_VCARD_EXPORT_CONTACTS} contacts as one vCard (.vcf) file, in the order of the ids. An id that does not exist is left out.`,
        response: withOkResponse(
          z.string().meta({ description: "vCard file content", example: EXAMPLE_VCARD_EXPORT }),
          "vCard export",
        ),
        summary: "Export contacts as vCard",
      } satisfies FastifyZodOpenApiSchema,
    },
    async (request, reply) => {
      const ctx = domainContextFromRequest(request);
      const { filename, vcard } = await getContactsVCardExport(ctx, request.body.ids);

      reply.header("Content-Type", "text/vcard; charset=utf-8");
      reply.header("Content-Disposition", attachmentDisposition(filename));

      return vcard;
    },
  );
}
