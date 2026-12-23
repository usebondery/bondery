/** Company name in the `<title>` that the SVG Tiny PS profile requires. */
const BIMI_TITLE = "Bondery";

const ROOT_TAG = /<svg (?<attributes>[^>]*)>/u;
const VIEW_BOX = /\bviewBox="0 0 (?<width>\d+) (?<height>\d+)"/u;
/** The rounded tile behind the mark: the only path of the icon that a gradient fills. */
const GRADIENT_TILE = /<path d="[^"]*" fill="(?<fill>url\(#[^)"]+\))"\/>/gu;

/**
 * Turn the Bondery icon into the logo file that a BIMI DNS record points to.
 *
 * Mailbox providers accept only the SVG Tiny Portable/Secure profile (`tiny-ps`) with a `<title>`,
 * and ask for a solid square background because they crop the logo to their own shape. The icon has
 * neither, and its rounded corners are transparent. Everything else in the icon is allowed as is.
 *
 * Throws when the icon no longer has the expected shape, so a redesign cannot publish a bad file.
 */
export function toBimiSvg(iconSvg: string): string {
  const viewBox = VIEW_BOX.exec(ROOT_TAG.exec(iconSvg)?.groups?.["attributes"] ?? "")?.groups;
  if (!viewBox) {
    throw new Error('BIMI logo: the icon needs an <svg> root with viewBox="0 0 <width> <height>".');
  }
  const { height, width } = viewBox;
  if (height !== width) {
    throw new Error(`BIMI logo: the icon must be square, got ${width}x${height}.`);
  }
  const tileCount = [...iconSvg.matchAll(GRADIENT_TILE)].length;
  if (tileCount !== 1) {
    throw new Error(
      `BIMI logo: expected one gradient-filled background path in the icon, found ${tileCount}. Update GRADIENT_TILE in packages/branding/scripts/bimi-svg.ts to match the new icon.`,
    );
  }

  return iconSvg
    .replace(
      ROOT_TAG,
      `<svg version="1.2" baseProfile="tiny-ps" $<attributes>>\n<title>${BIMI_TITLE}</title>`,
    )
    .replace(GRADIENT_TILE, `<rect width="${width}" height="${height}" fill="$<fill>"/>`);
}
