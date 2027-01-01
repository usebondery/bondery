"use client";

import { WEBAPP_ROUTES } from "@bondery/helpers/globals/paths";
import { ButtonLink } from "@bondery/mantine-next";
import { Text } from "@mantine/core";
import { useMounted } from "@mantine/hooks";
import { IconMapPin, IconMapPinQuestion } from "@tabler/icons-react";
import { RecommendationCard } from "@/components/contacts/RecommendationCard";
import { useAddressPinsTranslations } from "@/lib/i18n/generated/hooks";
import { routeAssert } from "@/lib/navigation/route/assert";
import {
  useAddressesWithoutPinQuery,
  useAddressPinProgressQuery,
} from "@/lib/query/hooks/useAddressPins";

interface AddressPinMapCardProps {
  /** Counts of the server render. The first browser render repeats them. */
  initialMissingCount: number;
  initialWaitingCount: number;
}

/**
 * Says above the map why some contacts are not there: the work still runs, or a place is unknown.
 */
export function AddressPinMapCard({
  initialMissingCount,
  initialWaitingCount,
}: AddressPinMapCardProps) {
  const t = useAddressPinsTranslations();
  const { data: progress } = useAddressPinProgressQuery();
  const { data: missing } = useAddressesWithoutPinQuery(false);
  const isMounted = useMounted();
  const waitingCount =
    isMounted && progress ? progress.totalCount - progress.completedCount : initialWaitingCount;
  const missingCount =
    (isMounted ? missing?.pages[0]?.pagination.totalCount : undefined) ?? initialMissingCount;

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
