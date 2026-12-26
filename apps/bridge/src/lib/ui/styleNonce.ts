/**
 * The nonce that lets a script add a `<style>` tag under the policy of the app.
 *
 * Tauri writes a new nonce on the `<style>` tags of `index.html` at each load, and adds the same
 * nonce to `style-src`. The dev server sends no policy, so there the nonce is empty.
 */
export function styleNonce(): string {
  return document.querySelector<HTMLStyleElement>("#style-nonce")?.nonce ?? "";
}

/** The scroll lock of Mantine modals adds its own tag and reads the nonce from this global. */
export function shareStyleNonce(): void {
  Object.assign(globalThis, { __webpack_nonce__: styleNonce() });
}
