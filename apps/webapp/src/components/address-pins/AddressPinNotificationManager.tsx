"use client";

import { detachPromise } from "@bondery/helpers/async";
import { WEBAPP_ROUTES } from "@bondery/helpers/globals/paths";
import { StatusNotificationContent, statusNotificationTemplate } from "@bondery/mantine-next";
import type { AddressPinProgress } from "@bondery/schemas";
import { Button } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { IconMap2, IconMapPinQuestion } from "@tabler/icons-react";
import { useQueryClient } from "@tanstack/react-query";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useRef } from "react";
import { statusNotificationsStore } from "@/lib/extension/statusNotificationsStore";
import { useAddressPinsTranslations } from "@/lib/i18n/generated/hooks";
import { routeAssert } from "@/lib/navigation/route/assert";
import { routeMapAddresses } from "@/lib/navigation/route/map";
import { useAddressPinProgressQuery } from "@/lib/query/hooks/useAddressPins";
import {
  invalidateAddressPins,
  invalidateContactDomain,
  invalidateContactMapPins,
} from "@/lib/query/invalidation";
import { AddressPinProgressContent } from "./AddressPinProgressContent";

const WORKING_ID = "address-pins-working";
const DELAYED_ID = "address-pins-delayed";
const DONE_ID = "address-pins-done";

/**
 * The bottom-right card of the map pins that the server adds after an import.
 *
 * It shows in the tray of `EnrichStatusNotificationManager`. The result card shows only in a tab
 * that saw the work, so a later visit does not announce an old import.
 */
export function AddressPinNotificationManager() {
  const t = useAddressPinsTranslations();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data: progress } = useAddressPinProgressQuery();
  const state = progress?.state;
  const foundCount = progress?.foundCount ?? 0;
  const didSeeWorkRef = useRef<boolean>(false);

  useEffect(() => {
    if (state !== "running") {
      return;
    }
    notifications.hide(DONE_ID, statusNotificationsStore);
    notifications.show(
      statusNotificationTemplate({
        color: "green",
        id: WORKING_ID,
        message: <AddressPinProgressContent isDelayed={false} />,
        title: t("WorkingTitle"),
      }),
      statusNotificationsStore,
    );
    return () => {
      notifications.hide(WORKING_ID, statusNotificationsStore);
    };
  }, [state, t]);

  useEffect(() => {
    if (state !== "delayed") {
      return;
    }
    notifications.show(
      statusNotificationTemplate({
        color: "gray",
        id: DELAYED_ID,
        isClosable: true,
        message: <AddressPinProgressContent isDelayed />,
        title: t("DelayedTitle"),
      }),
      statusNotificationsStore,
    );
    return () => {
      notifications.hide(DELAYED_ID, statusNotificationsStore);
    };
  }, [state, t]);

  const showResult = useEffectEvent(({ foundCount: found, notFoundCount }: AddressPinProgress) => {
    if (found === 0 && notFoundCount === 0) {
      return;
    }
    const describeResult = () => {
      if (notFoundCount === 0) {
        return t("DoneDescription");
      }
      return found > 0
        ? t("NotFoundDescription", { count: notFoundCount })
        : t("NoneFoundDescription");
    };
    const open = (route: Route) => () => {
      router.push(route);
      notifications.hide(DONE_ID, statusNotificationsStore);
    };
    const action =
      notFoundCount > 0 ? (
        <Button
          color="green.8"
          leftSection={<IconMapPinQuestion size={12} />}
          onClick={open(routeAssert(WEBAPP_ROUTES.FIX_CONTACTS))}
          size="xs"
        >
          {t("ReviewAddresses")}
        </Button>
      ) : (
        <Button
          color="green.8"
          leftSection={<IconMap2 size={12} />}
          onClick={open(routeMapAddresses())}
          size="xs"
        >
          {t("OpenMap")}
        </Button>
      );
    notifications.show(
      statusNotificationTemplate({
        color: "green",
        id: DONE_ID,
        isResult: true,
        message: (
          <StatusNotificationContent actions={action}>{describeResult()}</StatusNotificationContent>
        ),
        title:
          found > 0
            ? t("DoneTitle", { count: found })
            : t("NotFoundTitle", { count: notFoundCount }),
      }),
      statusNotificationsStore,
    );
  });

  const finishRun = useEffectEvent(() => {
    if (!progress) {
      return;
    }
    detachPromise(
      Promise.all([invalidateAddressPins(queryClient), invalidateContactDomain(queryClient)]),
    );
    showResult(progress);
  });

  useEffect(() => {
    if (state === undefined) {
      return;
    }
    if (state !== "idle") {
      didSeeWorkRef.current = true;
      return;
    }
    if (didSeeWorkRef.current) {
      didSeeWorkRef.current = false;
      finishRun();
    }
  }, [state]);

  // New pins appear on an open map while the work runs.
  useEffect(() => {
    if (state === "running" && foundCount > 0) {
      detachPromise(invalidateContactMapPins(queryClient));
    }
  }, [foundCount, queryClient, state]);

  return null;
}
