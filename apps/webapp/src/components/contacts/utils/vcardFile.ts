const VCARD_MIME_TYPE = "text/vcard";

/** Characters that a file name cannot hold on every system. */
const UNSAFE_FILE_NAME_CHARACTERS = /[\\/:*?"<>|]/gu;

type ShareResult = "closed" | "refused" | "shared";

export interface VcardPerson {
  firstName?: string | null;
  id: string;
  lastName?: string | null;
}

export function createVcardFile(content: Blob, person: VcardPerson): File {
  const name = [person.firstName, person.lastName]
    .filter(Boolean)
    .join("_")
    .replace(UNSAFE_FILE_NAME_CHARACTERS, "_");
  return new File([content], `${name === "" ? "contact" : name}.vcf`, { type: VCARD_MIME_TYPE });
}

/**
 * Whether the share sheet takes a vCard, which is so on iPhone and iPad.
 *
 * Chromium shares only the file types on a fixed list, and a vCard is not on it. Its `canShare`
 * still returns true and `share` then fails, so `userAgentData`, which only Chromium has, decides.
 * A Mac can share too, but its sheet cannot save the file, so a computer keeps the download.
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

/**
 * Opens the share sheet. The browser refuses when the tap was too long ago, for example after a
 * slow download.
 */
export async function shareVcardFile(
  file: File,
  share: (data: ShareData) => Promise<void> = (data) => navigator.share(data),
): Promise<ShareResult> {
  try {
    await share({ files: [file] });
    return "shared";
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      return "closed";
    }
    if (error instanceof DOMException && error.name === "NotAllowedError") {
      return "refused";
    }
    throw error;
  }
}

export function saveVcardFile(file: File): void {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
