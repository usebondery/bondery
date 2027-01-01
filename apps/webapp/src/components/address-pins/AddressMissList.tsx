"use client";

import { detachPromise } from "@bondery/helpers/async";
import { Button, Stack } from "@mantine/core";
import { useState } from "react";
import { ADDRESSES_WITHOUT_PIN_PAGE_SIZE } from "@/lib/api/resources/addressPins";
import { useAddressPinsTranslations } from "@/lib/i18n/generated/hooks";
import { useAddressesWithoutPinQuery } from "@/lib/query/hooks/useAddressPins";
import { AddressMissCard } from "./AddressMissCard";

/** The first cards, so that many misses do not push the page down. */
const FIRST_COUNT = 3;

interface AddressMissListProps {
  isKept: boolean;
}

/** The addresses without a pin: three at first, then more on request. */
export function AddressMissList({ isKept }: AddressMissListProps) {
  const t = useAddressPinsTranslations();
  const { data, fetchNextPage, hasNextPage, isFetchingNextPage } =
    useAddressesWithoutPinQuery(isKept);
  const [visibleCount, setVisibleCount] = useState(FIRST_COUNT);

  const addresses = data?.pages.flatMap((page) => page.addresses) ?? [];
  const totalCount = data?.pages[0]?.pagination.totalCount ?? 0;
  const remainingCount = totalCount - Math.min(visibleCount, addresses.length);

  if (totalCount === 0) {
    return null;
  }

  const handleShowMore = () => {
    const nextCount = visibleCount + ADDRESSES_WITHOUT_PIN_PAGE_SIZE;
    setVisibleCount(nextCount);
    if (hasNextPage && addresses.length < nextCount) {
      detachPromise(fetchNextPage());
    }
  };

  return (
    <Stack gap="sm">
      {addresses.slice(0, visibleCount).map((address) => (
        <AddressMissCard address={address} isKept={isKept} key={address.id} />
      ))}
      {remainingCount > 0 ? (
        <Button color="gray" loading={isFetchingNextPage} onClick={handleShowMore} variant="subtle">
          {t("ShowMore", { count: Math.min(remainingCount, ADDRESSES_WITHOUT_PIN_PAGE_SIZE) })}
        </Button>
      ) : null}
    </Stack>
  );
}
