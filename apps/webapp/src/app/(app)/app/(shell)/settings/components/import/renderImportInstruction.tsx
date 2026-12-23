import { ExternalLink } from "@bondery/mantine-next";
import type { TranslateFn } from "@bondery/translations";
import { Text } from "@mantine/core";
import type { ReactNode } from "react";
import { TypedTrans } from "@/lib/i18n/TypedTrans";
import type { VCardInstruction } from "./vcard-import-copy";

type VCardImportT = TranslateFn<"SettingsPage", "DataManagement.VCardImport">;

/**
 * The body of one instruction step. A step without a link is its plain string, which the step list
 * shows as small body text. A step with a link renders its catalog string through `TypedTrans`: the
 * `<exportLink>` tag around the web address becomes a mantine-next `ExternalLink`, the repo's
 * component for a third-party web page: it opens in a new tab, shows an external-link marker, and
 * tells a screen reader that it opens in a new tab (`newTabLabel`, translated by the caller). The
 * host favicon is off, because it is fetched from a third-party service and an import dialog
 * should not make that request. Every locale uses the same tag name, so no source needs its own
 * branch. The tag is not named `link`: the i18n parser treats `<link>` as an HTML void element and
 * drops the text in it. The element holds `{null}` as children because `Trans` fills an element
 * only when it has children.
 */
function renderImportInstruction(
  t: VCardImportT,
  instruction: VCardInstruction,
  newTabLabel: string,
): ReactNode {
  const { linked } = instruction;
  if (linked === null) {
    return instruction.text;
  }

  return (
    <Text size="sm">
      <TypedTrans
        components={{
          exportLink: (
            <ExternalLink href={linked.link} inherit newTabLabel={newTabLabel} showFavicon={false}>
              {null}
            </ExternalLink>
          ),
        }}
        i18nKey={linked.key}
        t={t}
        values={linked.values}
      />
    </Text>
  );
}

export { renderImportInstruction };
