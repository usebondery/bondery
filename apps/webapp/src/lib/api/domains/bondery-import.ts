import { API_ROUTES } from "@bondery/helpers/globals/paths";
import type { ImportResultResponse } from "@bondery/schemas";
import { importResultResponseSchema } from "@bondery/schemas";
import { clientApiJson } from "@/lib/api/client";

export async function importBonderyExportZip(
  formData: FormData,
  init?: RequestInit,
): Promise<ImportResultResponse> {
  return clientApiJson(API_ROUTES.ME_IMPORT, importResultResponseSchema, {
    ...init,
    body: formData,
    method: "POST",
  });
}
