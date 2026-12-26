import { BonderyIconWhite } from "@bondery/branding";
import { toApiWorkHistory } from "@bondery/connectors/linkedin";
import { Button, Text } from "@mantine/core";
import type React from "react";
import { useEffect, useState } from "react";
import { browser } from "wxt/browser";
import { useExtensionSocialButtonsTranslations } from "../../../lib/i18n/generated/hooks";
import { extLog } from "../../../lib/log";
import type { AddPersonResult } from "../../../lib/messaging/types";
import { openWebappPersonWindow } from "../../../lib/navigation";
import { profileCache, scrapeLinkedInProfile } from "../profileScraper";

interface LinkedInButtonProps {
  username: string;
}

function LinkedInButton({ username }: LinkedInButtonProps) {
  const t = useExtensionSocialButtonsTranslations("LinkedIn");
  const [isLoading, setIsLoading] = useState(false);
  const [preloadedUsername, setPreloadedUsername] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const isPreloading = !profileCache.has(username) && preloadedUsername !== username;

  useEffect(() => {
    if (profileCache.has(username)) {
      return;
    }

    let cancelled = false;
    scrapeLinkedInProfile(username)
      .catch((error) => {
        extLog.error("[linkedin] Profile preload failed", error);
      })
      .finally(() => {
        if (!cancelled) {
          setPreloadedUsername(username);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [username]);

  const handleClick = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    setIsLoading(true);
    setStatusMessage(null);

    try {
      const profile = await scrapeLinkedInProfile(username);

      extLog.debug("[linkedin][button] Sending ADD_PERSON_REQUEST:", profile);

      const result: AddPersonResult = await browser.runtime.sendMessage({
        payload: {
          educationHistory: profile.educationHistory,
          firstName: profile.firstName,
          handle: username,
          headline: profile.headline,
          lastName: profile.lastName,
          linkedinBio: profile.linkedinBio,
          location: profile.location,
          middleName: profile.middleName,
          platform: "linkedin" as const,
          profileImageUrl: profile.profilePhotoUrl,
          workHistory: toApiWorkHistory(profile.workHistory),
        },
        type: "ADD_PERSON_REQUEST",
      });

      if (result.payload.success) {
        if (result.payload.existed) {
          openWebappPersonWindow(result.payload.contactId);
        }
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
    }
  };

  return (
    <>
      <div style={{ borderRadius: "var(--mantine-radius-xl)", overflow: "clip" }}>
        <Button
          leftSection={<BonderyIconWhite height={14} width={14} />}
          loading={isLoading || isPreloading}
          onClick={handleClick}
          radius="xl"
        >
          {t("OpenInBondery")}
        </Button>
      </div>
      {statusMessage ? (
        <Text c="dimmed" mt={4} size="xs" ta="center">
          {statusMessage}
        </Text>
      ) : null}
    </>
  );
}

export default LinkedInButton;
