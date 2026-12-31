"use client";

import { BRAND_PRIMARY_COLOR, BRAND_PRIMARY_SHADES } from "@bondery/branding";
import { SignInArt, type SignInArtName } from "@bondery/branding/react";
import { ActionIcon, Box, Group, Loader, Stack, Text, ThemeIcon, Title } from "@mantine/core";
import { IconArrowLeft, IconCheck } from "@tabler/icons-react";
import {
  AnimatePresence,
  motion,
  useIsPresent,
  useReducedMotion,
  type Variants,
} from "motion/react";
import type { ReactNode } from "react";
import { useCommonTranslations, useLoginPageTranslations } from "@/lib/i18n/generated/hooks";
import { ConnectArt, type ConnectArtProps } from "./ConnectArt";
import { LetterArt } from "./LetterArt";
import { LockArt } from "./LockArt";
import classes from "./LoginBrandShell.module.css";
import { Logo } from "./Logo";
import type { LockPicture } from "./useLock";
import { useHasStepChanged, useHeightTransition } from "./useStepTransition";

type LoginBrandShellProps = {
  /** Drawing for this step. Without it, the panel shows the marketing slogan. */
  art?: SignInArtName;
  /** Target of the back arrow on the stacked phone layout. */
  backHref?: string;
  children: ReactNode;
  /** Shows an app and Bondery with a line between them, in the place of a drawing. */
  connect?: ConnectArtProps;
  /** The last buttons are a phone footer, so the content fills the sheet down to the edge. */
  hasPhoneFooter?: boolean;
  /** Small drawing on the stacked layout, to leave room for the keyboard. */
  isCompact?: boolean;
  loading?: boolean;
  /** While the lock moves, it takes the place of the drawing. The form stays. */
  lock?: LockPicture | null;
  onBack?: () => void;
  websiteUrl: string;
};

const PANEL_GRADIENT = `linear-gradient(160deg, ${BRAND_PRIMARY_COLOR}, ${BRAND_PRIMARY_SHADES[7]})`;

/** Seconds. The next drawing starts before the last one is gone. */
const DRAWING_FADE = { delayIn: 0.11, in: 0.33, out: 0.18 };

/** One drawing fades out while the next one fades in. `isAnimated` is false at first paint. */
const DRAWING_VARIANTS: Variants = {
  hidden: (isAnimated: boolean) => ({
    opacity: 0,
    scale: 0.9,
    transition: { duration: isAnimated ? DRAWING_FADE.out : 0 },
  }),
  shown: (isAnimated: boolean) => ({
    opacity: 1,
    scale: 1,
    transition: {
      delay: isAnimated ? DRAWING_FADE.delayIn : 0,
      duration: isAnimated ? DRAWING_FADE.in : 0,
    },
  }),
};

/**
 * One drawing of the panel. A leaving drawing is out of the flow, so that the panel takes the
 * size of the next one at once. `popLayout` of motion does this with a `<style>` element that
 * has no nonce, so the style sheet does it.
 */
function Drawing({
  children,
  isAnimated,
  isCentered,
}: {
  children: ReactNode;
  isAnimated: boolean;
  isCentered: boolean;
}) {
  const isPresent = useIsPresent();

  return (
    <motion.div
      animate="shown"
      className={classes["drawing"]}
      custom={isAnimated}
      data-centered={isCentered || undefined}
      data-leaving={isPresent ? undefined : true}
      exit="hidden"
      initial={isAnimated ? "hidden" : false}
      variants={DRAWING_VARIANTS}
    >
      {children}
    </motion.div>
  );
}

function BackArrow({ href, onClick }: { href?: string; onClick?: () => void }) {
  const tCommon = useCommonTranslations();
  const sharedProps = {
    "aria-label": tCommon("actions.back"),
    c: "white",
    hiddenFrom: "md",
    // The icon keeps the panel's start line. The 44px touch target grows outwards.
    m: -10,
    size: 44,
    variant: "transparent",
  } as const;
  const icon = <IconArrowLeft size={24} />;

  return href === undefined ? (
    <ActionIcon {...sharedProps} onClick={onClick}>
      {icon}
    </ActionIcon>
  ) : (
    <ActionIcon {...sharedProps} component="a" href={href}>
      {icon}
    </ActionIcon>
  );
}

function Slogan() {
  const tBenefits = useLoginPageTranslations("Benefits");
  const tCommon = useCommonTranslations();
  const benefits = [tBenefits("FreeForever"), tBenefits("ImportSocials"), tBenefits("PlugInApps")];

  return (
    <Stack gap="lg">
      <Title c="white" fz="2rem" lh={1.2} order={1}>
        {tCommon("app.description")}
      </Title>
      <Stack gap="sm" visibleFrom="md">
        {benefits.map((label) => (
          <Group gap="sm" key={label} wrap="nowrap">
            <ThemeIcon color="white" radius="xl" size={20} variant="outline">
              <IconCheck size={12} stroke={2.75} />
            </ThemeIcon>
            <Text c="white" size="md">
              {label}
            </Text>
          </Group>
        ))}
      </Stack>
    </Stack>
  );
}

export function LoginBrandShell({
  art,
  backHref,
  children,
  connect,
  hasPhoneFooter = false,
  isCompact = false,
  loading = false,
  lock = null,
  onBack,
  websiteUrl,
}: LoginBrandShellProps) {
  const t = useLoginPageTranslations();
  const tCommon = useCommonTranslations();
  const hasArt = art !== undefined || connect !== undefined;
  const hasBack = backHref !== undefined || onBack !== undefined;
  const isLetter = art === "mail" || art === "mail-open";
  const step = art ?? (connect ? "connect" : "slogan");
  // Both envelopes are one drawing, so that the letter opens and closes in place.
  const lockState = lock?.state ?? null;
  const isLock = lockState !== null || art === "shield";
  const ownDrawing = isLetter ? "letter" : step;
  const drawing = isLock ? "lock" : ownDrawing;
  const hasStepChanged = useHasStepChanged(step, loading);
  const hasPictureChanged = useHasStepChanged(`${step} ${drawing}`, loading);
  const prefersReducedMotion = useReducedMotion();
  const isAnimated = hasPictureChanged && !prefersReducedMotion;
  const panelRef = useHeightTransition(drawing, isAnimated);

  const renderDrawing = () => {
    if (isLock) {
      return (
        <SignInArt name="shield" size="var(--art-size)">
          <LockArt ref={lock?.ref} state={lockState} />
        </SignInArt>
      );
    }
    if (connect) {
      return <ConnectArt {...connect} />;
    }
    if (art) {
      return (
        <SignInArt name={art} size="var(--art-size)">
          {isLetter ? <LetterArt isAnimated={isAnimated} isOpen={art === "mail-open"} /> : null}
        </SignInArt>
      );
    }
    return <Slogan />;
  };

  return (
    <Box className={classes["page"]}>
      <Box className={classes["card"]}>
        <Box
          className={classes["panel"]}
          mod={{ art: hasArt, compact: isCompact }}
          ref={panelRef}
          style={{ background: PANEL_GRADIENT }}
        >
          <Box className={classes["top"]}>
            {hasBack ? <BackArrow href={backHref} onClick={onBack} /> : null}
            <Logo
              ariaLabel={t("LogoAriaLabel")}
              color="white"
              href={new URL(websiteUrl)}
              size={28}
            />
          </Box>
          <Box className={classes["panelBody"]}>
            <AnimatePresence custom={isAnimated} initial={false}>
              <Drawing isAnimated={isAnimated} isCentered={isLock} key={drawing}>
                {renderDrawing()}
              </Drawing>
            </AnimatePresence>
          </Box>
        </Box>
        <Box
          className={classes["sheet"]}
          mod={{ center: loading, fill: loading || hasArt, footer: hasPhoneFooter }}
        >
          <Box className={classes["content"]} key={step} mod={{ enter: hasStepChanged }}>
            {loading ? (
              <Group justify="center">
                <Loader
                  aria-label={tCommon("a11y.loading")}
                  data-testid="login-card-loader"
                  size="lg"
                />
              </Group>
            ) : (
              children
            )}
          </Box>
        </Box>
      </Box>
    </Box>
  );
}
