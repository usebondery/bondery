const VCARD_MIME_TYPE = "text/vcard";

/** Characters that a file name cannot hold on every system. */
const UNSAFE_FILE_NAME_CHARACTERS = /[\\/:*?"<>|]/gu;

export interface VcardPerson {
  firstName?: string | null;
  id: string;
  lastName?: string | null;
}

/** Names the file after the person, or after the number of people. */
export function createVcardFile(content: Blob, people: readonly VcardPerson[]): File {
  const [person] = people;
  const name =
    people.length === 1
      ? [person?.firstName, person?.lastName].filter(Boolean).join("_")
      : `contacts_${people.length}`;
  const safeName = name.replace(UNSAFE_FILE_NAME_CHARACTERS, "_");
  return new File([content], `${safeName === "" ? "contact" : safeName}.vcf`, {
    type: VCARD_MIME_TYPE,
  });
}

/**
 * Whether the share sheet takes a vCard, which is so on iPhone and iPad.
 *
 * Chromium shares only the file types on a fixed list, and a vCard is not on it. Its `canShare`
 * still returns true and `share` then fails, so `userAgentData`, which only Chromium has, decides.
 * A computer offers only the download.
 *
 * @see https://github.com/chromium/chromium/blob/main/components/browser_ui/webshare/android/java/src/org/chromium/components/browser_ui/webshare/ShareServiceImpl.java
 */
export function canShareVcardFile(browser: Window = window): boolean {
  const { navigator } = browser;
  if ("userAgentData" in navigator || typeof navigator.canShare !== "function") {
    return false;
  }
  const sample = new File([], "contact.vcf", { type: VCARD_MIME_TYPE });
  return browser.matchMedia("(pointer: coarse)").matches && navigator.canShare({ files: [sample] });
}

/** Opens the share sheet. Closing it is a choice of the person and not an error. */
export async function shareVcardFile(
  file: File,
  share: (data: ShareData) => Promise<void> = (data) => navigator.share(data),
): Promise<void> {
  try {
    await share({ files: [file] });
  } catch (error) {
    if (!(error instanceof DOMException && error.name === "AbortError")) {
      throw error;
    }
  }
}
