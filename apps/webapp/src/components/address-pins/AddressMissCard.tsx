"use client";

import { getUserFacingError } from "@bondery/helpers/api";
import { detachPromise } from "@bondery/helpers/async";
import { errorNotificationTemplate, PersonChip } from "@bondery/mantine-next";
import type { AddressWithoutPin } from "@bondery/schemas";
import { Button, Text } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { IconMapPin, IconMapPinQuestion, IconRefresh, IconX } from "@tabler/icons-react";
import { RecommendationCard } from "@/components/contacts/RecommendationCard";
import { cardStyles } from "@/components/contacts/recommendationCardLayout";
import { useAddressPinsTranslations, useCommonTranslations } from "@/lib/i18n/generated/hooks";
import { useSetAddressKeptMutation } from "@/lib/query/hooks/useAddressPins";
import { openFindOnMapModal } from "./openFindOnMapModal";

interface AddressMissCardProps {
  address: AddressWithoutPin;
  /** The user kept this address without a pin. The card offers to restore it. */
  isKept: boolean;
}

/** One saved address that the map service does not know. */
export function AddressMissCard({ address, isKept }: AddressMissCardProps) {
  const t = useAddressPinsTranslations();
  const tCommon = useCommonTranslations();
  const keptMutation = useSetAddressKeptMutation();

  const handleSetKept = async () => {
    try {
      await keptMutation.mutateAsync({ addressId: address.id, isKept: !isKept });
    } catch (error) {
      notifications.show(
        errorNotificationTemplate({
          description: getUserFacingError(error, tCommon),
          title: isKept ? t("CouldNotRestore") : t("CouldNotKeep"),
        }),
      );
    }
  };

  return (
    <RecommendationCard
      accent="green"
      actions={
        <>
          <Button
            leftSection={isKept ? <IconRefresh size={16} /> : <IconX size={16} />}
            loading={keptMutation.isPending}
            onClick={() => detachPromise(handleSetKept())}
            variant="default"
          >
            {isKept ? t("Restore") : t("KeepAsIs")}
          </Button>
          {isKept ? null : (
            <Button
              color="green.8"
              disabled={keptMutation.isPending}
              leftSection={<IconMapPin size={16} />}
              onClick={() => openFindOnMapModal(address)}
            >
              {t("FindIt")}
            </Button>
          )}
        </>
      }
      badgeIcon={<IconMapPinQuestion color="var(--mantine-color-green-6)" size={14} />}
      badgeLabel={t("MissingBadge")}
      badgeTooltip={null}
    >
      <div className={cardStyles.people}>
        <PersonChip isClickable person={address.contact} prefetch={false} showHoverCard />
        <Text size="sm" style={{ overflowWrap: "anywhere" }}>
          {address.value}
        </Text>
      </div>
    </RecommendationCard>
  );
}
