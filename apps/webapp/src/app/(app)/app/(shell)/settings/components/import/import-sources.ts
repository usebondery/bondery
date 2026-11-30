import type { BrandIconName } from "@bondery/branding";
import type { VCardSourceId } from "@bondery/schemas";

interface ImportSourceUi {
  /** Brand name shown in copy. Not translated. */
  brandName: string;
  id: VCardSourceId;
  /** Brand logo, or the generic address-book icon. */
  logo: BrandIconName | "address-book";
  /** Translation keys of the export steps. Must have at least one. */
  steps: readonly [string, ...string[]];
}

const IMPORT_SOURCES: readonly ImportSourceUi[] = [
  {
    brandName: "Proton",
    id: "proton",
    logo: "protonmail",
    steps: ["Sources.proton.Step1", "Sources.proton.Step2", "Sources.proton.Step3"],
  },
  {
    brandName: "Google Contacts",
    id: "google",
    logo: "googlecontacts",
    steps: ["Sources.google.Step1", "Sources.google.Step2", "Sources.google.Step3"],
  },
  {
    brandName: "Samsung Contacts",
    id: "samsung",
    logo: "samsung",
    steps: [
      "Sources.samsung.Step1",
      "Sources.samsung.Step2",
      "Sources.samsung.Step3",
      "Sources.samsung.Step4",
    ],
  },
  {
    brandName: "Nextcloud",
    id: "nextcloud",
    logo: "nextcloudcontacts",
    steps: ["Sources.nextcloud.Step1", "Sources.nextcloud.Step2", "Sources.nextcloud.Step3"],
  },
  {
    brandName: "iPhone",
    id: "apple",
    logo: "ioscontacts",
    steps: [
      "Sources.apple.Step1",
      "Sources.apple.Step2",
      "Sources.apple.Step3",
      "Sources.apple.Step4",
    ],
  },
  {
    brandName: "vCard",
    id: "other",
    logo: "address-book",
    steps: ["Sources.other.Step1", "Sources.other.Step2", "Sources.other.Step3"],
  },
];

const IMPORT_SOURCE_BY_ID = new Map(IMPORT_SOURCES.map((source) => [source.id, source]));

function importSourceUi(id: VCardSourceId): ImportSourceUi {
  const source = IMPORT_SOURCE_BY_ID.get(id);
  if (source === undefined) {
    throw new Error(`Unknown vCard import source: ${id}`);
  }
  return source;
}

export type { ImportSourceUi };
export { IMPORT_SOURCES, importSourceUi };
