import type { VCardSourceId } from "@bondery/schemas";
import { captureEvent } from "./client";

export type ImportSource = "bondery_export" | "instagram" | "linkedin" | "thunderbird" | "vcard";

export function captureImportComplete(
  importSource: ImportSource,
  itemCount: number,
  isFirstImport: boolean,
  extras?: {
    vcardSource: VCardSourceId;
    vcardSourceSelected: VCardSourceId;
  },
): void {
  captureEvent("imports:import_complete", {
    import_source: importSource,
    is_first_import: isFirstImport,
    item_count: itemCount,
    ...(extras === undefined
      ? {}
      : {
          vcard_source: extras.vcardSource,
          vcard_source_selected: extras.vcardSourceSelected,
        }),
  });
}
