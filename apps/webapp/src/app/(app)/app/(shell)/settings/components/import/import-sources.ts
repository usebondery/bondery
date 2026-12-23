import type { BrandIconName } from "@bondery/branding";
import type { VCardSourceId } from "@bondery/schemas";
import type { PrefixedKeys } from "@bondery/translations";

/** A file type the contacts import accepts. */
type ImportFileKind = "csv" | "vcf";

/** A translation key of the vCard import catalog, such as `Sources.google.Step1`. */
type ImportStepKey = PrefixedKeys<"SettingsPage", "DataManagement.VCardImport">;

/**
 * One export step. A step with a `link` has its link text wrapped in `<exportLink>…</exportLink>` in every
 * locale of the catalog string, and the modal turns that tag into an anchor to `link`.
 */
interface ImportStep {
  key: ImportStepKey;
  /** `https:` URL of the web page where the user starts the export. */
  link?: string;
  /** Values for the `{placeholders}` of the catalog string. */
  values?: Readonly<Record<string, string>>;
}

/**
 * Menu labels in the Seznam Email interface. Seznam shows them in Czech to every user, so they
 * are literals that the step text quotes, not translated words.
 */
const SEZNAM_ALL_CONTACTS_LABEL = "Všechny kontakty";
const SEZNAM_EXPORT_LABEL = "Export kontaktů";

interface ImportSourceUi {
  /** Brand name shown in copy. Not translated. */
  brandName: string;
  /** File types this source accepts. It drives the dropzone and the upload copy. */
  fileKinds: readonly [ImportFileKind, ...ImportFileKind[]];
  id: VCardSourceId;
  /** Brand logo, or the generic address-book icon. */
  logo: BrandIconName | "address-book";
  /** The export steps. Must have at least one. The upload step is not included. */
  steps: readonly [ImportStep, ...ImportStep[]];
}

const IMPORT_SOURCES: readonly ImportSourceUi[] = [
  {
    brandName: "Proton",
    fileKinds: ["vcf"],
    id: "proton",
    logo: "protonmail",
    steps: [
      { key: "Sources.proton.Step1", link: "https://mail.proton.me" },
      { key: "Sources.proton.Step2" },
      { key: "Sources.proton.Step3" },
      { key: "Sources.proton.Step4" },
      { key: "Sources.proton.Step5" },
    ],
  },
  {
    brandName: "Google Contacts",
    fileKinds: ["vcf"],
    id: "google",
    logo: "googlecontacts",
    steps: [
      { key: "Sources.google.Step1", link: "https://contacts.google.com" },
      { key: "Sources.google.Step2" },
      { key: "Sources.google.Step3" },
    ],
  },
  {
    brandName: "Outlook",
    fileKinds: ["csv", "vcf"],
    id: "outlook",
    logo: "outlook",
    steps: [
      { key: "Sources.outlook.Step1", link: "https://outlook.cloud.microsoft/people/" },
      { key: "Sources.outlook.Step2" },
      { key: "Sources.outlook.Step3" },
      { key: "Sources.outlook.Step4" },
    ],
  },
  {
    brandName: "Seznam",
    fileKinds: ["vcf"],
    id: "seznam",
    logo: "seznam",
    steps: [
      {
        key: "Sources.seznam.Step1",
        link: "https://email.seznam.cz/?&c=abook",
        values: { label: SEZNAM_ALL_CONTACTS_LABEL },
      },
      { key: "Sources.seznam.Step2", values: { label: SEZNAM_EXPORT_LABEL } },
      { key: "Sources.seznam.Step3" },
    ],
  },
  {
    brandName: "Samsung Contacts",
    fileKinds: ["vcf"],
    id: "samsung",
    logo: "samsung",
    steps: [
      { key: "Sources.samsung.Step1" },
      { key: "Sources.samsung.Step2" },
      { key: "Sources.samsung.Step3" },
      { key: "Sources.samsung.Step4" },
    ],
  },
  {
    brandName: "Nextcloud",
    fileKinds: ["vcf"],
    id: "nextcloud",
    logo: "nextcloudcontacts",
    steps: [
      { key: "Sources.nextcloud.Step1" },
      { key: "Sources.nextcloud.Step2" },
      { key: "Sources.nextcloud.Step3" },
    ],
  },
  {
    brandName: "iPhone",
    fileKinds: ["vcf"],
    id: "apple",
    logo: "ioscontacts",
    steps: [
      { key: "Sources.apple.Step1" },
      { key: "Sources.apple.Step2", link: "https://www.icloud.com/contacts" },
      { key: "Sources.apple.Step3" },
      { key: "Sources.apple.Step4" },
    ],
  },
  {
    brandName: "vCard",
    fileKinds: ["vcf"],
    id: "other",
    logo: "address-book",
    steps: [
      { key: "Sources.other.Step1" },
      { key: "Sources.other.Step2" },
      { key: "Sources.other.Step3" },
    ],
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

export type { ImportFileKind, ImportSourceUi, ImportStep, ImportStepKey };
export { IMPORT_SOURCES, importSourceUi };
