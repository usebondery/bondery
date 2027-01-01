/** How long the Blob URL stays valid after the download starts. */
const BLOB_URL_REVOKE_DELAY_MS = 10_000;

/**
 * Downloads a file through a temporary link. Safari starts reading a Blob URL after the click
 * returns, and a revoke in the same tick can cancel the download, so the revoke waits.
 */
export function saveFile(content: Blob, fileName: string): void {
  const url = URL.createObjectURL(content);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), BLOB_URL_REVOKE_DELAY_MS);
}
