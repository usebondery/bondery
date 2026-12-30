/**
 * Writes text to the clipboard. This is the only clipboard write on the web.
 *
 * Browsers leave `navigator.clipboard` undefined outside a secure context, such as a self-hosted
 * install on plain http. The property access then throws. The async function turns that throw
 * into a rejection, so a caller has one kind of failure to handle.
 */
async function writeToClipboard(text: string): Promise<void> {
  await navigator.clipboard.writeText(text);
}

export { writeToClipboard };
