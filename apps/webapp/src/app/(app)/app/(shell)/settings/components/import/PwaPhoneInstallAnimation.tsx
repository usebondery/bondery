"use client";

import { BonderyIcon } from "@bondery/branding/react";
import { IconArrowRight, IconDotsVertical, IconShare2, IconSquarePlus } from "@tabler/icons-react";
import { cn } from "cn";
import classes from "./PwaPhoneInstallAnimation.module.css";

const styles = {
  address: classes["address"] ?? "",
  app: classes["app"] ?? "",
  arrow: classes["arrow"] ?? "",
  bar: classes["bar"] ?? "",
  button: classes["button"] ?? "",
  choice: classes["choice"] ?? "",
  dialog: classes["dialog"] ?? "",
  dock: classes["dock"] ?? "",
  grid: classes["grid"] ?? "",
  line: classes["line"] ?? "",
  page: classes["page"] ?? "",
  phone: classes["phone"] ?? "",
  row: classes["row"] ?? "",
  scene: classes["scene"] ?? "",
  sheet: classes["sheet"] ?? "",
  tap: classes["tap"] ?? "",
  tile: classes["tile"] ?? "",
};

const HOME_TILES = ["a", "b", "c", "d", "e"];
const DOCK_TILES = ["f", "g", "h"];

/** Safari: the Share button at the bottom, and Add to Home Screen in its sheet. */
function IosBrowser() {
  return (
    <>
      <div className={styles.page}>
        <BonderyIcon height={30} width={30} />
      </div>
      <div className={styles.bar} data-bottom>
        <span className={styles.address} />
        <IconShare2 className={styles.tap} size={15} stroke={2} />
      </div>
      <div className={styles.sheet}>
        <span className={styles.row}>
          <span className={styles.line} />
        </span>
        <span className={cn(styles.row, styles.choice)}>
          <span className={styles.line} />
          <IconSquarePlus size={13} stroke={2} />
        </span>
        <span className={styles.row}>
          <span className={styles.line} />
        </span>
      </div>
    </>
  );
}

/** Chrome: the menu at the top, and the install dialog. */
function AndroidBrowser() {
  return (
    <>
      <div className={styles.bar}>
        <span className={styles.address} />
        <IconDotsVertical className={styles.tap} size={15} stroke={2} />
      </div>
      <div className={styles.page}>
        <BonderyIcon height={30} width={30} />
      </div>
      <div className={styles.dialog}>
        <BonderyIcon height={16} width={16} />
        <span className={styles.line} />
        <span className={cn(styles.button, styles.choice)} />
      </div>
    </>
  );
}

/** From the browser to the home screen, as it looks on an iPhone or on Android. Decorative. */
export function PwaPhoneInstallAnimation({ platform }: { platform: "android" | "ios" }) {
  return (
    <div aria-hidden className={styles.scene} data-platform={platform}>
      <div className={styles.phone}>{platform === "ios" ? <IosBrowser /> : <AndroidBrowser />}</div>
      <IconArrowRight className={styles.arrow} size={20} />
      <div className={styles.phone}>
        <div className={styles.grid}>
          {HOME_TILES.map((tile) => (
            <span className={styles.tile} key={tile} />
          ))}
          <span className={styles.app}>
            <BonderyIcon height={24} width={24} />
          </span>
        </div>
        <div className={styles.dock}>
          {DOCK_TILES.map((tile) => (
            <span className={styles.tile} key={tile} />
          ))}
        </div>
      </div>
    </div>
  );
}
