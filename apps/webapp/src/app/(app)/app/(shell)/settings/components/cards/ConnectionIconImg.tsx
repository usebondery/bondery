"use client";

/** Icon at the start of a `ConnectionRow`: a glyph, a brand mark or a remote logo. */
const CONNECTION_ICON_PX = 22;
/** Icon of an entry in the three-dot menu of a row. */
const ROW_ACTION_ICON_SIZE = 16;

type ConnectionIconImgProps = {
  onError?: () => void;
  src: string;
};

/** Remote or data-URI logo (passkey catalog, assistant favicon). */
function ConnectionIconImg({ onError, src }: ConnectionIconImgProps) {
  return (
    // Catalog icons are often data: SVG URIs — next/image cannot optimize them.
    // biome-ignore lint/performance/noImgElement: small brand icons; external HTTPS URLs
    <img
      alt=""
      aria-hidden
      height={CONNECTION_ICON_PX}
      onError={onError}
      src={src}
      width={CONNECTION_ICON_PX}
    />
  );
}

export { CONNECTION_ICON_PX, ConnectionIconImg, ROW_ACTION_ICON_SIZE };
