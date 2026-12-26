import { BRAND_PRIMARY_COLOR } from "@bondery/branding/colors";
import { BonderyLogotypeWhite } from "@bondery/branding/react/BonderyLogotypeWhite";
import { PageScrollArea } from "@bondery/mantine-next/PageScrollArea";
import { List, Stack, Text, ThemeIcon, Title, VisuallyHidden } from "@mantine/core";
import { IconCheck, IconX } from "@tabler/icons-react";
import { type CSSProperties, useId } from "react";
import { useBridgeTranslations } from "../../lib/i18n/generated/hooks";
import classes from "./SetupPanel.module.css";
import type { SetupChrome } from "./setupContext";

const LOGO_HEIGHT = 28;
const LOGO_WIDTH = 95;
const CURRENT_WEIGHT = 700;
const STEP_WEIGHT = 400;

type StepState = "done" | "current" | "next";

function stepState(index: number, step: SetupChrome["step"]): StepState {
  if (step === "complete" || (step !== null && index < step)) {
    return "done";
  }
  return index === step ? "current" : "next";
}

/** The brand side of setup: where the user is, and what the app never does. */
export function SetupPanel({ accountName, step }: SetupChrome) {
  const t = useBridgeTranslations();
  const headingId = useId();
  const steps = [t("Welcome.SignIn"), t("Connect.Title"), t("Done.Done")];
  const promises = [t("Connect.NeverMessages"), t("Connect.NeverPost"), t("Connect.NeverPassword")];

  return (
    <aside
      aria-labelledby={headingId}
      className={classes["panel"]}
      style={{ "--panel-color": BRAND_PRIMARY_COLOR } as CSSProperties}
    >
      <PageScrollArea classNames={{ content: classes["content"] }} overscrollBehavior="auto">
        <div className={classes["logo"]}>
          <BonderyLogotypeWhite aria-hidden={true} height={LOGO_HEIGHT} width={LOGO_WIDTH} />
        </div>
        <Stack className={classes["steps"]} component="ol" gap="sm" m={0} mt="lg" p={0}>
          {steps.map((label, position) => {
            const state = stepState(position + 1, step);
            return (
              <li
                aria-current={state === "current" ? "step" : undefined}
                className={classes["step"]}
                data-state={state}
                key={label}
              >
                <span aria-hidden={true} className={classes["mark"]}>
                  {state === "done" ? <IconCheck size={12} stroke={3} /> : null}
                </span>
                <span className={classes["stepText"]}>
                  <Text
                    component="span"
                    fw={state === "current" ? CURRENT_WEIGHT : STEP_WEIGHT}
                    size="sm"
                  >
                    {label}
                  </Text>
                  {state === "done" ? <VisuallyHidden> {t("Done.Done")}</VisuallyHidden> : null}
                  {position === 0 && state === "done" && accountName ? (
                    <Text component="span" size="xs" truncate="end">
                      {accountName}
                    </Text>
                  ) : null}
                </span>
              </li>
            );
          })}
        </Stack>
        <Stack className={classes["promises"]} gap="sm">
          <Title c="inherit" fw={600} fz="sm" id={headingId} order={2}>
            {t("Connect.NeverTitle")}
          </Title>
          <List className={classes["promiseList"]} m={0} p={0} spacing="sm">
            {promises.map((promise) => (
              <List.Item
                icon={
                  <ThemeIcon color="white" radius="xl" size={20} variant="outline">
                    <IconX aria-hidden={true} size={12} stroke={2.75} />
                  </ThemeIcon>
                }
                key={promise}
              >
                {promise}
              </List.Item>
            ))}
          </List>
        </Stack>
      </PageScrollArea>
    </aside>
  );
}
