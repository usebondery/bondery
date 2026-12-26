import { BonderyIconWhite } from "@bondery/branding";
import type { InstagramProfileSnapshot } from "@bondery/connectors/instagram";
import { detachPromise } from "@bondery/helpers/async";
import { Button, Text } from "@mantine/core";
import type React from "react";
import { useRef, useState } from "react";
import { browser } from "wxt/browser";
import { useExtensionSocialButtonsTranslations } from "../../../lib/i18n/generated/hooks";
import { extLog } from "../../../lib/log";
import type { AddPersonResult } from "../../../lib/messaging/types";

interface InstagramButtonProps {
  /**
   * Reads the profile the page shows now, or `null` when the page is not a profile. The handle,
   * name and photo of one snapshot always belong to the same profile.
   */
  getSnapshot: () => InstagramProfileSnapshot | null;
}

function InstagramButton({ getSnapshot }: InstagramButtonProps) {
  const t = useExtensionSocialButtonsTranslations("Instagram");
  const [isLoading, setIsLoading] = useState(false);
  const requestInFlightRef = useRef<boolean>(false);

  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  async function submitAddPerson(): Promise<void> {
    try {
      const snapshot = getSnapshot();
      if (!snapshot) {
        setStatusMessage(t("SomethingWrong"));
        return;
      }

      extLog.debug("Instagram Profile Data:", {
        name: {
          firstName: snapshot.firstName,
          lastName: snapshot.lastName,
          middleName: snapshot.middleName,
        },
        notes: snapshot.notes,
        profilePicture: snapshot.profileImageUrl,
        username: snapshot.handle,
      });

      const result: AddPersonResult = await browser.runtime.sendMessage({
        payload: {
          firstName: snapshot.firstName,
          handle: snapshot.handle,
          headline: snapshot.headline,
          lastName: snapshot.lastName,
          location: snapshot.location,
          middleName: snapshot.middleName,
          notes: snapshot.notes,
          platform: snapshot.platform,
          profileImageUrl: snapshot.profileImageUrl,
        },
        type: "ADD_PERSON_REQUEST",
      });

      if (result.payload.success) {
        return;
      }
      if (result.payload.requiresAuth) {
        setStatusMessage(t("SignInRequired"));
      } else {
        setStatusMessage(result.payload.error ?? t("SomethingWrong"));
      }
    } catch (error) {
      extLog.error("Error opening in Bondery:", error);
      setStatusMessage(t("ExtensionError"));
    } finally {
      setIsLoading(false);
      requestInFlightRef.current = false;
    }
  }

  const handleClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (requestInFlightRef.current) {
      return;
    }

    requestInFlightRef.current = true;
    setIsLoading(true);
    setStatusMessage(null);
    detachPromise(submitAddPerson());
  };

  return (
    <>
      <Button
        fullWidth
        leftSection={<BonderyIconWhite height={16} width={16} />}
        loading={isLoading}
        onClick={handleClick}
      >
        {t("OpenInBondery")}
      </Button>
      {statusMessage ? (
        <Text c="dimmed" mt={4} size="xs" ta="center">
          {statusMessage}
        </Text>
      ) : null}
    </>
  );
}

export default InstagramButton;
