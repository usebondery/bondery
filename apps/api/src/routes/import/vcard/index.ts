import type { VCardParseResponse } from "@bondery/schemas";
import {
  vcardImportCommitRequestSchema,
  vcardImportCommitResponseSchema,
  vcardParseResponseSchema,
} from "@bondery/schemas";
import type { FastifyZodOpenApiSchema } from "fastify-zod-openapi";
import { domainDb } from "../../../domains/_shared/domain-db.js";
import { commitVCardImport } from "../../../domains/import/vcard.js";
import { loadDefaultPhoneCountryForUser } from "../../../lib/me/default-phone-country.js";
import { domainContextFromRequest } from "../../../lib/platform/domain-context.js";
import type { AppRoutePlugin } from "../../../lib/platform/fastify-types.js";
import { withOkResponse } from "../../../lib/platform/openapi/responses.js";
import { IMPORT_TIER } from "../../../lib/platform/rate-limit.js";
import { withDomainRoute } from "../../../lib/platform/with-domain-route.js";
import { toParseFailure } from "./parse-failure.js";
import { readParseUpload } from "./parse-upload.js";
import { parseVCardUploadResult } from "./parser.js";

export const vcardImportRoutes: AppRoutePlugin = async (fastify) => {
  fastify.addHook("onRoute", (routeOptions) => {
    if (routeOptions.schema) {
      routeOptions.schema.tags = ["Import"];
    }
  });

  fastify.post(
    "/parse",
    {
      // A parse geocodes every address, so it is limited like the commit.
      config: { rateLimit: IMPORT_TIER },
      schema: {
        description:
          "Parse vCard files or an Outlook contacts CSV and preview contacts for import. The request is multipart form data: one or more `files` parts, and an optional text field `source` with the contact app the user picked (one of the `VCardSourceId` values). The hint changes how a format with no marker in its content is read: for `seznam` the name comes from the display name, because Seznam has one name field. An unknown or missing `source` is ignored, and the hint never changes the detected source. A phone, website or email that fails the check the app applies to a value typed by hand is dropped, and names and headline are cut to the length the app allows. One request holds one kind of file. The response names the detected source: `outlook` for an Outlook CSV, and for a vCard the app the card came from, or null when it cannot tell. Classic Outlook vCard files in windows-1250 are read with their own charset. A file the user can fix is rejected with HTTP 400 and one of these codes: `import_file_invalid` (a file that cannot be read as a vCard or CSV, or no file), `import_csv_unrecognized` (a CSV that is not an Outlook contacts export that Bondery can read: in Outlook on the web, open People, click Export contacts, and upload that file), `import_file_kinds_mixed` (a vCard and a CSV in one request), or `import_row_limit_exceeded` (a CSV with more than 20,000 rows).",
        response: withOkResponse(vcardParseResponseSchema, "Parsed contacts"),
        summary: "Parse a vCard or Outlook CSV file",
      } satisfies FastifyZodOpenApiSchema,
    },
    async (request) => {
      try {
        const { files, source } = await readParseUpload(request);

        const ctx = domainContextFromRequest(request);
        const defaultCountry = await loadDefaultPhoneCountryForUser(domainDb(ctx), ctx.user.id);
        const parsed = await parseVCardUploadResult(files, defaultCountry, source);

        const response: VCardParseResponse = {
          contacts: parsed.contacts,
          detectedSource: parsed.detectedSource,
          dialect: parsed.dialect,
          invalidCount: parsed.contacts.filter((item) => !item.isValid).length,
          totalCount: parsed.contacts.length,
          validCount: parsed.contacts.filter((item) => item.isValid).length,
        };

        return response;
      } catch (error) {
        throw toParseFailure(error);
      }
    },
  );

  fastify.post(
    "/commit",
    {
      config: { rateLimit: IMPORT_TIER },
      schema: {
        body: vcardImportCommitRequestSchema,
        description:
          "Commit a contacts-file import from previously parsed contacts. The optional `source` picks the default group: Outlook and Seznam have their own groups, and any other source uses the vCard group.",
        response: withOkResponse(vcardImportCommitResponseSchema, "Contacts-file import result"),
        summary: "Commit a contacts-file import",
      } satisfies FastifyZodOpenApiSchema,
    },
    withDomainRoute({ body: vcardImportCommitRequestSchema }, async (ctx, { body }) =>
      commitVCardImport(ctx, body.contacts, { source: body.source }),
    ),
  );
};
