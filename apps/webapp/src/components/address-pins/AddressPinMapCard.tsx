"use client";

import { WEBAPP_ROUTES } from "@bondery/helpers/globals/paths";
import { ButtonLink } from "@bondery/mantine-next";
import { Text } from "@mantine/core";
import { IconMapPin, IconMapPinQuestion } from "@tabler/icons-react";
import { RecommendationCard } from "@/components/contacts/RecommendationCard";
import { useAddressPinsTranslations } from "@/lib/i18n/generated/hooks";
import { routeAssert } from "@/lib/navigation/route/assert";
import {
  useAddressesWithoutPinCount,
  useAddressPinProgressQuery,
} from "@/lib/query/hooks/useAddressPins";

/** Says on the map why some contacts are not there: the work still runs, or a place is unknown. */
export function AddressPinMapCard() {
  const t = useAddressPinsTranslations();
  const { data: progress } = useAddressPinProgressQuery();
  const missingCount = useAddressesWithoutPinCount();
  const waitingCount = progress ? progress.totalCount - progress.completedCount : 0;

  if (waitingCount > 0) {
    return (
      <RecommendationCard
        accent="green"
        badgeIcon={<IconMapPin color="var(--mantine-color-green-6)" size={14} />}
        badgeLabel={t("MapWorkingBadge")}
        badgeTooltip={null}
      >
        <Text fw={500} size="sm">
          {t("WaitingCount", { count: waitingCount })}
        </Text>
      </RecommendationCard>
    );
  }

  if (missingCount === 0) {
    return null;
  }

  return (
    <RecommendationCard
      accent="green"
      actions={
        <ButtonLink
          color="green.8"
          href={routeAssert(WEBAPP_ROUTES.FIX_CONTACTS)}
          leftSection={<IconMapPinQuestion size={16} />}
        >
          {t("Review")}
        </ButtonLink>
      }
      badgeIcon={<IconMapPinQuestion color="var(--mantine-color-green-6)" size={14} />}
      badgeLabel={t("MissingBadge")}
      badgeTooltip={null}
    >
      <Text fw={500} size="sm">
        {t("NotFoundTitle", { count: missingCount })}
      </Text>
    </RecommendationCard>
  );
}
