"use client";

import { API_ROUTES, toBffApiPath } from "@bondery/helpers/globals/paths";
import type { SubscriptionStatus } from "@bondery/schemas";
import { Badge, Button, CardSection, Group, Progress, Stack, Text } from "@mantine/core";
import { IconCreditCard, IconExternalLink } from "@tabler/icons-react";
import { UpgradeButton } from "@/components/shared/UpgradeButton";
import { useFeature } from "@/hooks/useFeature";
import { canShowUsageReset } from "@/lib/api/resources/subscription";
import { useSettingsPageTranslations } from "@/lib/i18n/generated/hooks";
import { useDateFormatter as useFormatter } from "@/lib/i18n/useDateFormatter";
import { useSubscriptionQuery } from "@/lib/query/hooks/useSubscription";
import { SETTINGS_SUBSCRIPTION_SECTION_ID } from "../../settingsSectionIds";
import { SettingsActionRow } from "./SettingsActionRow";
import { SettingsSection } from "./SettingsSection";

/**
 * The monthly AI allowance.
 *
 * It has its own condition rather than riding on whether the billing half of the card renders.
 * A deployment that caps nothing has nothing to meter, and a deployment that caps something must
 * show the meter whatever else is hidden.
 */
function AiAllowanceMeter({ subscriptionStatus }: { subscriptionStatus: SubscriptionStatus }) {
  const t = useSettingsPageTranslations("Subscription");
  const format = useFormatter();
  const monthlyResetAt = subscriptionStatus.aiMonthlyResetAt
    ? format.formatDate(new Date(subscriptionStatus.aiMonthlyResetAt), "medium")
    : null;

  const resolveBarColor = () => {
    if (subscriptionStatus.aiMessagesUsed >= subscriptionStatus.aiMessageLimit) {
      return "red";
    }
    if (subscriptionStatus.aiMessagesUsed / subscriptionStatus.aiMessageLimit >= 0.8) {
      return "orange";
    }
    return "violet";
  };

  return (
    <div>
      <Group justify="space-between" mb={6}>
        <Text c="dimmed" size="xs">
          {t("MonthlyUsageLabel", {
            limit: subscriptionStatus.aiMessageLimit,
            used: subscriptionStatus.aiMessagesUsed,
          })}
        </Text>
        {canShowUsageReset(subscriptionStatus) && monthlyResetAt ? (
          <Text c="dimmed" size="xs">
            {t("MonthlyUsageReset", { date: monthlyResetAt })}
          </Text>
        ) : null}
      </Group>
      <Progress
        color={resolveBarColor()}
        radius="xl"
        size="sm"
        value={(subscriptionStatus.aiMessagesUsed / subscriptionStatus.aiMessageLimit) * 100}
      />
    </div>
  );
}

function SubscriptionCardContent({
  showAllowance,
  showBilling,
  subscriptionStatus,
}: {
  showAllowance: boolean;
  showBilling: boolean;
  subscriptionStatus: SubscriptionStatus;
}) {
  const t = useSettingsPageTranslations("Subscription");
  const format = useFormatter();
  const isPremium = subscriptionStatus.plan === "premium";
  const portalUrl = toBffApiPath(API_ROUTES.SUBSCRIPTIONS_PORTAL);

  const formatDate = (value: string | null): string | null => {
    if (!value) {
      return null;
    }
    return format.formatDate(new Date(value), "medium");
  };

  const formatAmount = (amountMinor: number | null, currency: string | null): string | null => {
    if (amountMinor === null || !currency) {
      return null;
    }
    const upperCurrency = currency.toUpperCase();

    let fractionDigits: number;
    try {
      fractionDigits =
        new Intl.NumberFormat(undefined, {
          currency: upperCurrency,
          style: "currency",
        }).resolvedOptions().maximumFractionDigits ?? 2;
    } catch {
      fractionDigits = 2;
    }

    const majorAmount = amountMinor / 10 ** fractionDigits;

    try {
      return format.number(majorAmount, {
        currency: upperCurrency,
        style: "currency",
      });
    } catch {
      return `${majorAmount.toFixed(2)} ${upperCurrency}`;
    }
  };

  const trialEndsAt = formatDate(subscriptionStatus.trialEndsAt);
  const periodEndsAt = formatDate(subscriptionStatus.currentPeriodEnd);
  const renewalAmount = formatAmount(subscriptionStatus.amount, subscriptionStatus.currency);

  const getSubscriptionDescription = (): { text: string; color: string } => {
    const { billingStatus } = subscriptionStatus;

    if (!isPremium) {
      if (
        billingStatus === "past_due" ||
        billingStatus === "unpaid" ||
        billingStatus === "incomplete"
      ) {
        return { color: "red", text: t("PaymentIssue") };
      }

      if (billingStatus === "canceled" || billingStatus === "incomplete_expired") {
        if (periodEndsAt) {
          return {
            color: "orange",
            text: t("SubscriptionExpiredDate", { date: periodEndsAt }),
          };
        }
        return { color: "orange", text: t("SubscriptionExpired") };
      }

      return {
        color: "dimmed",
        text: t("FreeDescription", {
          limit: subscriptionStatus.aiMessageLimit,
          used: subscriptionStatus.aiMessagesUsed,
        }),
      };
    }

    if (billingStatus === "trialing") {
      if (subscriptionStatus.cancelAtPeriodEnd) {
        if (trialEndsAt) {
          return {
            color: "orange",
            text: t("TrialExpiresNoRenewDate", { date: trialEndsAt }),
          };
        }
        return { color: "orange", text: t("TrialExpiresNoRenew") };
      }

      if (trialEndsAt && renewalAmount) {
        return {
          color: "teal",
          text: t("TrialRenewsWithCharge", {
            amount: renewalAmount,
            date: trialEndsAt,
          }),
        };
      }

      if (trialEndsAt) {
        return { color: "teal", text: t("TrialRenews", { date: trialEndsAt }) };
      }

      return { color: "teal", text: t("TrialActive") };
    }

    if (billingStatus === "active") {
      if (subscriptionStatus.cancelAtPeriodEnd) {
        if (periodEndsAt) {
          return {
            color: "orange",
            text: t("SubscriptionExpiresNoRenewDate", { date: periodEndsAt }),
          };
        }
        return { color: "orange", text: t("SubscriptionExpiresNoRenew") };
      }

      if (periodEndsAt) {
        return { color: "dimmed", text: t("RenewsOn", { date: periodEndsAt }) };
      }

      return { color: "dimmed", text: t("ActivePlan") };
    }

    if (
      billingStatus === "past_due" ||
      billingStatus === "unpaid" ||
      billingStatus === "incomplete"
    ) {
      return { color: "red", text: t("PaymentIssue") };
    }

    if (billingStatus === "canceled" || billingStatus === "incomplete_expired") {
      if (periodEndsAt) {
        return {
          color: "orange",
          text: t("SubscriptionExpiredDate", { date: periodEndsAt }),
        };
      }
      return { color: "orange", text: t("SubscriptionExpired") };
    }

    if (subscriptionStatus.cancelAtPeriodEnd) {
      if (periodEndsAt) {
        return {
          color: "orange",
          text: t("SubscriptionExpiresNoRenewDate", { date: periodEndsAt }),
        };
      }
      return { color: "orange", text: t("SubscriptionExpiresNoRenew") };
    }

    if (periodEndsAt) {
      return { color: "dimmed", text: t("RenewsOn", { date: periodEndsAt }) };
    }

    return { color: "dimmed", text: t("ActivePlan") };
  };

  const description = getSubscriptionDescription();
  const planLabel = isPremium
    ? (subscriptionStatus.productName ?? t("PremiumPlan"))
    : t("FreePlan");

  return (
    <SettingsSection
      icon={<IconCreditCard size={20} />}
      id={SETTINGS_SUBSCRIPTION_SECTION_ID}
      title={t("Title")}
    >
      <CardSection inheritPadding py="md">
        <Stack gap="md">
          {showBilling ? (
            <SettingsActionRow
              action={
                isPremium ? (
                  <Button
                    component="a"
                    href={portalUrl}
                    leftSection={<IconExternalLink size={16} />}
                    variant="light"
                  >
                    {t("ManageSubscription")}
                  </Button>
                ) : (
                  <UpgradeButton />
                )
              }
            >
              <Group gap="xs">
                <Text fw={500}>{t("CurrentPlan")}</Text>
                <Badge color={isPremium ? "violet" : "gray"} variant="light">
                  {planLabel}
                </Badge>
              </Group>
              <Text c="dimmed" mt={4} size="sm">
                {description.text}
              </Text>
            </SettingsActionRow>
          ) : null}
          {showAllowance ? <AiAllowanceMeter subscriptionStatus={subscriptionStatus} /> : null}
        </Stack>
      </CardSection>
    </SettingsSection>
  );
}

export function SubscriptionCard() {
  const billing = useFeature("billing");
  const { data: subscriptionStatus } = useSubscriptionQuery();

  if (!subscriptionStatus) {
    return null;
  }

  /**
   * Two independent reasons to show something, so neither hides the other by accident.
   *
   * A deployment that sells nothing has no plan to show, no plan to change and no portal to
   * open, so the billing half goes: a card offering none of that is the empty state naming a
   * missing feature that ADR 0038 section 7 forbids. The allowance meter is a separate question,
   * answered by the deployment's own cap (ADR 0038 open question 1): billing off means no cap,
   * so there is nothing to meter, and `GET /subscriptions` reports `aiQuotaEnforced: false`.
   */
  const showBilling = billing.isAvailable;
  const showAllowance = subscriptionStatus.aiQuotaEnforced && subscriptionStatus.aiMessageLimit > 0;

  if (!showBilling && !showAllowance) {
    return null;
  }

  return (
    <SubscriptionCardContent
      showAllowance={showAllowance}
      showBilling={showBilling}
      subscriptionStatus={subscriptionStatus}
    />
  );
}
