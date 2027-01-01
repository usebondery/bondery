"use client";

import { BRAND_ICON_SRC } from "@bondery/branding";
import { BonderyIcon } from "@bondery/branding/react";
import { BrandMark } from "@bondery/mantine-next";
import { IconPhoneFilled, IconUser } from "@tabler/icons-react";
import { cn } from "cn";
import { useSettingsPageTranslations } from "@/lib/i18n/generated/hooks";
import { useDateFormatter } from "@/lib/i18n/useDateFormatter";
import classes from "./CardDavStory.module.css";

/** The person who calls and writes. Sample people only, never a contact of the user. */
const CALLER = { initials: "AL", name: "Ada Lovelace" };
const PEOPLE = [
  CALLER,
  { initials: "AT", name: "Alan Turing" },
  { initials: "GH", name: "Grace Hopper" },
];
/** From the range that Ofcom keeps free for films and examples. */
const UNKNOWN_NUMBER = "020 7946 0815";
const CLOCK_TIME = "18:42:00";
const NEAR_APP_PX = 44;
const FAR_APP_PX = 36;

function AppIcon({ size, src }: { size: number; src: string }) {
  // Data-URI brand icons: next/image cannot optimize them.
  // biome-ignore lint/performance/noImgElement: small brand icons in a data URI
  return <img alt="" height={size} src={src} width={size} />;
}

function Face({ initials }: { initials: string }) {
  return <span className={classes["face"]}>{initials}</span>;
}

/**
 * Decorative: the contacts apps, then the sync to a phone, then a call and a message that show a
 * name. It plays once and stops on the message. Without motion it shows the call.
 * The motion comes from the board `design/flows/carddav-setup.mjs`.
 */
export function CardDavStory() {
  const t = useSettingsPageTranslations("CardDav");
  const { formatClockTime } = useDateFormatter();

  return (
    <div aria-hidden="true" className={classes["root"]} data-testid="carddav-story">
      <div className={cn(classes["layer"], classes["apps"])}>
        <AppIcon size={FAR_APP_PX} src={BRAND_ICON_SRC.samsung} />
        <AppIcon size={NEAR_APP_PX} src={BRAND_ICON_SRC.ioscontacts} />
        <span className={classes["bondery"]}>
          <BonderyIcon height={42} width={42} />
        </span>
        <AppIcon size={NEAR_APP_PX} src={BRAND_ICON_SRC.googlecontacts} />
        <BrandMark name="thunderbird" size={FAR_APP_PX} />
      </div>

      <div className={cn(classes["layer"], classes["source"])}>
        <span className={cn(classes["bondery"], classes["bonderySmall"])}>
          <BonderyIcon height={33} width={33} />
        </span>
        <span className={classes["line"]}>
          <span className={classes["dot"]} />
        </span>
      </div>

      <div className={classes["phone"]}>
        <div className={cn(classes["layer"], classes["people"])}>
          {PEOPLE.map(({ initials, name }) => (
            <div className={classes["person"]} key={name}>
              <Face initials={initials} />
              {name}
            </div>
          ))}
        </div>

        <div className={cn(classes["layer"], classes["call"])}>
          <span className={classes["swap"]}>
            <span className={cn(classes["face"], classes["unknown"])}>
              <IconUser size={20} />
            </span>
            <span className={classes["known"]}>
              <Face initials={CALLER.initials} />
            </span>
          </span>
          <span className={cn(classes["swap"], classes["caller"])}>
            <span className={classes["unknown"]}>{UNKNOWN_NUMBER}</span>
            <span className={classes["known"]}>{CALLER.name}</span>
          </span>
          <span className={classes["detail"]}>{t("StoryIncomingCall")}</span>
          <span className={classes["answer"]}>
            <span className={classes["decline"]}>
              <IconPhoneFilled size={16} />
            </span>
            <span className={classes["accept"]}>
              <IconPhoneFilled size={16} />
            </span>
          </span>
        </div>

        <div className={cn(classes["layer"], classes["message"])}>
          <span className={classes["clock"]}>{formatClockTime(CLOCK_TIME)}</span>
          <div className={classes["banner"]}>
            <Face initials={CALLER.initials} />
            <div className={classes["bannerText"]}>
              <span className={classes["sender"]}>{CALLER.name}</span>
              <span className={classes["detail"]}>{t("StoryMessage")}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
