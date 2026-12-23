"use client";

import { BrandIcon } from "@bondery/branding";
import type { VCardSourceId } from "@bondery/schemas";
import { ThemeIcon } from "@mantine/core";
import { IconAddressBook } from "@tabler/icons-react";
import { importSourceUi } from "./import-sources";

const ADDRESS_BOOK_GLYPH_RATIO = 0.6;

export function ImportSourceLogo({ sourceId, size }: { size: number; sourceId: VCardSourceId }) {
  const source = importSourceUi(sourceId);
  if (source.logo === "address-book") {
    return (
      <ThemeIcon radius="md" size={size} variant="filled">
        <IconAddressBook size={Math.round(size * ADDRESS_BOOK_GLYPH_RATIO)} stroke={1.7} />
      </ThemeIcon>
    );
  }

  return <BrandIcon name={source.logo} size={size} />;
}
