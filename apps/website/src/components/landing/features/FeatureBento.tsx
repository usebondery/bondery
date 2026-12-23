import { API_ROUTES } from "@bondery/helpers/globals/paths";
import {
  IconAffiliate,
  IconBellRinging,
  IconMessageChatbot,
  IconTable,
  IconTimelineEvent,
  IconUserPlus,
} from "@tabler/icons-react";
import { apiUrl } from "@/lib/api-url";
import { getWebsiteLandingTranslations } from "@/lib/i18n/generated/hooks.server";
import { AiClientLinks } from "./AiClientLinks";
import { AssistantVisual } from "./AssistantVisual";
import { BentoCard, type BentoCardProps } from "./BentoCard";
import { GlobeVisual } from "./GlobeVisual";
import { Reveal } from "./Reveal";
import { SourcesVisual } from "./SourcesVisual";
import { SpreadsheetVisual } from "./SpreadsheetVisual";
import { TimelineVisual } from "./TimelineVisual";
import { ReminderEmailVisual } from "./visuals";

type BentoTile = BentoCardProps & {
  id: string;
  /** Grid placement. The grid is 1 column on phones, 2 on tablets, 6 on desktop. */
  span: "wide" | "narrow" | "half";
};

const SPAN_CLASS: Record<BentoTile["span"], string> = {
  half: "lg:col-span-3",
  narrow: "lg:col-span-2",
  wide: "md:col-span-2 lg:col-span-4",
};

/**
 * Six feature tiles on a responsive grid, each pairing a benefit with a product mock.
 */
export async function FeatureBento() {
  const t = await getWebsiteLandingTranslations("Bento");

  /*
   * Copy rules (see the bondery-brand skill): titles of five words or fewer,
   * descriptions of ten words or fewer.
   */
  const tiles: BentoTile[] = [
    {
      description: t("Sources.Description"),
      icon: IconUserPlus,
      id: "sources",
      span: "wide",
      title: t("Sources.Title"),
      visual: <SourcesVisual />,
    },
    {
      description: t("Timeline.Description"),
      icon: IconTimelineEvent,
      id: "timeline",
      span: "narrow",
      title: t("Timeline.Title"),
      visual: <TimelineVisual />,
    },
    {
      description: t("KeepInTouch.Description"),
      icon: IconBellRinging,
      id: "keep-in-touch",
      span: "narrow",
      title: t("KeepInTouch.Title"),
      visual: <ReminderEmailVisual />,
    },
    {
      aside: <AiClientLinks mcpUrl={apiUrl(API_ROUTES.MCP)} />,
      description: t("Assistant.Description"),
      icon: IconMessageChatbot,
      id: "assistant",
      span: "wide",
      title: t("Assistant.Title"),
      visual: <AssistantVisual />,
    },
    {
      description: t("Network.Description"),
      icon: IconAffiliate,
      id: "network",
      span: "half",
      title: t("Network.Title"),
      visual: <GlobeVisual />,
    },
    {
      description: t("Spreadsheet.Description"),
      icon: IconTable,
      id: "spreadsheet",
      span: "half",
      title: t("Spreadsheet.Title"),
      visual: <SpreadsheetVisual />,
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-6 lg:gap-5">
      {tiles.map(({ id, span, ...tile }, index) => (
        <Reveal className={SPAN_CLASS[span]} delay={(index % 2) * 0.08} key={id}>
          <BentoCard {...tile} />
        </Reveal>
      ))}
    </div>
  );
}
