import { SettingsRow } from "@bondery/mantine-next/SettingsRow";
import { Card } from "@mantine/core";
import { useEffect, useState } from "react";
import { cardRows } from "./rows";

const DELAY_MS = 150;

/** Skeleton rows while the first read runs. A fast read shows nothing at all. */
export function LoadingCards() {
  const [late, setLate] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setLate(true), DELAY_MS);
    return () => window.clearTimeout(timer);
  }, []);

  if (!late) {
    return null;
  }

  return (
    <Card shadow="sm" withBorder>
      {cardRows([
        <SettingsRow control={<span />} icon={<span />} key="first" loading title="" />,
        <SettingsRow control={<span />} icon={<span />} key="second" loading title="" />,
      ])}
    </Card>
  );
}
