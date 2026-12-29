"use client";

import { formatContactName } from "@bondery/helpers/contact";
import { WEBSITE_ROUTES } from "@bondery/helpers/globals/paths";
import { getAppLanguageExonymKey } from "@bondery/helpers/locale";
import { AnchorLink, hrefAssert, PhotoAvatar } from "@bondery/mantine-next";
import { coerceSupportedLocale } from "@bondery/translations";
import { UnstyledButton, VisuallyHidden } from "@mantine/core";
import {
  type Icon,
  IconBook,
  IconChevronRight,
  IconDeviceDesktopDown,
  IconExternalLink,
  IconMail,
  IconMessageCircle,
  IconSettings,
} from "@tabler/icons-react";
import { cn } from "cn";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode, useId } from "react";
import { PageHeader } from "@/components/shell/PageHeader";
import { usePWAInstall } from "@/hooks/usePWAInstall";
import {
  useCommonTranslations,
  useLanguagesTranslations,
  useSettingsPageTranslations,
} from "@/lib/i18n/generated/hooks";
import { routeSettings } from "@/lib/navigation/route/settings";
import {
  DEFAULT_SETTINGS_SECTION,
  type SettingsSectionId,
} from "@/lib/navigation/settingsSections";
import { useWebappRuntimeConfig } from "@/lib/platform/runtimeConfig.client";
import { useMePersonQuery } from "@/lib/query/hooks/useMePerson";
import { useSettingsQuery } from "@/lib/query/hooks/useSettings";
import { useSubscriptionQuery } from "@/lib/query/hooks/useSubscription";
import { useTagsListQuery } from "@/lib/query/hooks/useTags";
import { SETTINGS_TAGS_PREVIEW } from "@/lib/query/settingsPageQueryParams";
import {
  useHasSubscriptionSection,
  useSettingsSectionTitles,
} from "../../hooks/useSettingsSections";
import { openFeedbackModal } from "../modals/openFeedbackModal";
import { openPwaInstallModal } from "../modals/openPwaInstallModal";
import classes from "./SettingsFrame.module.css";
import { settingsSectionIcons } from "./settingsSectionIcons";

const AVATAR_SIZE = 40;

const styles = {
  avatar: classes["avatar"] ?? "",
  groups: classes["groups"] ?? "",
  groupTitle: classes["groupTitle"] ?? "",
  icon: classes["icon"] ?? "",
  item: classes["item"] ?? "",
  label: classes["label"] ?? "",
  list: classes["list"] ?? "",
  name: classes["name"] ?? "",
  person: classes["person"] ?? "",
  title: classes["title"] ?? "",
  trailing: classes["trailing"] ?? "",
  value: classes["value"] ?? "",
};

function MenuGroup({ children, title }: { children: ReactNode; title?: string }) {
  const titleId = useId();

  return (
    <div>
      {title ? (
        <div className={styles.groupTitle} id={titleId}>
          {title}
        </div>
      ) : null}
      <ul aria-labelledby={title ? titleId : undefined} className={styles.list}>
        {children}
      </ul>
    </div>
  );
}

interface MenuItemContentProps {
  icon: Icon;
  isExternal?: boolean;
  label: string;
  value?: string | undefined;
}

function MenuItemContent({
  icon: ItemIcon,
  isExternal = false,
  label,
  value,
}: MenuItemContentProps) {
  const tCommon = useCommonTranslations("a11y");

  return (
    <>
      <ItemIcon aria-hidden className={styles.icon} size={20} stroke={1.5} />
      <span className={styles.label}>{label}</span>
      {value ? <span className={styles.value}>{value}</span> : null}
      {isExternal ? (
        <>
          <VisuallyHidden>{tCommon("opensInNewTab")}</VisuallyHidden>
          <IconExternalLink aria-hidden className={styles.trailing} data-external size={16} />
        </>
      ) : (
        <IconChevronRight aria-hidden className={styles.trailing} size={16} />
      )}
    </>
  );
}

/**
 * Settings menu: the whole page on a phone, a second sidebar on desktop. One element for both, so
 * the server renders the right one without knowing the screen width.
 */
export function SettingsMenu() {
  const t = useSettingsPageTranslations();
  const tLanguages = useLanguagesTranslations();
  const pathname = usePathname();
  const titles = useSettingsSectionTitles();
  const hasSubscription = useHasSubscriptionSection();
  const { websiteUrl } = useWebappRuntimeConfig();
  const { install, isChromiumDesktop, isInstalledFromBrowser, isPWAInstalled } = usePWAInstall();
  const { data: settingsResult } = useSettingsQuery();
  const { data: person } = useMePersonQuery("small");
  const { data: subscription } = useSubscriptionQuery();
  const { data: tags } = useTagsListQuery(SETTINGS_TAGS_PREVIEW);

  const isMenuPage = pathname === routeSettings();
  const personName = person ? formatContactName(person) : "";
  const language = settingsResult?.data?.language;

  const planName = () => {
    if (!subscription) {
      return;
    }
    return subscription.plan === "premium"
      ? (subscription.productName ?? t("Subscription.PremiumPlan"))
      : t("Subscription.FreePlan");
  };

  const linkProps = (section: SettingsSectionId) => {
    const isOpen = pathname === routeSettings(section);
    // Desktop shows the default section on `/app/settings`. A phone shows no section there.
    const isActive = isOpen || (isMenuPage && section === DEFAULT_SETTINGS_SECTION);
    return {
      "aria-current": isOpen ? ("page" as const) : undefined,
      "data-active": isActive || undefined,
      href: routeSettings(section),
    };
  };

  const renderSection = (section: SettingsSectionId, value?: string) => (
    <li key={section}>
      <Link className={styles.item} {...linkProps(section)}>
        <MenuItemContent
          icon={settingsSectionIcons[section]}
          label={titles[section]}
          value={value}
        />
      </Link>
    </li>
  );

  const ProfileIcon = settingsSectionIcons.profile;

  return (
    <>
      <PageHeader icon={IconSettings} title={t("Title")} />
      <nav aria-label={t("Title")} className={styles.groups}>
        <MenuGroup>
          <li>
            <Link className={cn(styles.item, styles.person)} {...linkProps("profile")}>
              <PhotoAvatar
                className={styles.avatar}
                name={personName}
                radius="xl"
                size={AVATAR_SIZE}
                src={person?.avatar ?? undefined}
              />
              <ProfileIcon aria-hidden className={styles.icon} size={20} stroke={1.5} />
              <span className={styles.label}>
                {personName ? <span className={styles.name}>{personName}</span> : null}
                <span className={styles.title}>{titles.profile}</span>
              </span>
              <IconChevronRight aria-hidden className={styles.trailing} size={16} />
            </Link>
          </li>
        </MenuGroup>

        <MenuGroup title={t("Navigation.General")}>
          {renderSection(
            "preferences",
            language
              ? tLanguages(getAppLanguageExonymKey(coerceSupportedLocale(language)) as never)
              : undefined,
          )}
          {renderSection("tags", tags ? String(tags.length) : undefined)}
          {hasSubscription ? renderSection("subscription", planName()) : null}
          {renderSection("advanced")}
        </MenuGroup>

        <MenuGroup title={t("DataManagement.Title")}>
          {renderSection("sources")}
          {renderSection("destinations")}
          {renderSection("connections")}
        </MenuGroup>

        <MenuGroup title={t("Support.Title")}>
          {isPWAInstalled || isInstalledFromBrowser ? null : (
            <li>
              <UnstyledButton
                className={styles.item}
                onClick={() => openPwaInstallModal({ install, isChromiumDesktop })}
              >
                <MenuItemContent icon={IconDeviceDesktopDown} label={t("Navigation.InstallApp")} />
              </UnstyledButton>
            </li>
          )}
          <li>
            <AnchorLink
              className={styles.item}
              href={hrefAssert(`${websiteUrl}${WEBSITE_ROUTES.DOCS}`)}
              target="_blank"
              underline="never"
            >
              <MenuItemContent icon={IconBook} isExternal label={t("Support.DocumentationTitle")} />
            </AnchorLink>
          </li>
          <li>
            <AnchorLink
              className={styles.item}
              href={hrefAssert(`${websiteUrl}${WEBSITE_ROUTES.CONTACT}`)}
              target="_blank"
              underline="never"
            >
              <MenuItemContent icon={IconMail} isExternal label={t("Support.ContactTitle")} />
            </AnchorLink>
          </li>
          <li>
            <UnstyledButton className={styles.item} onClick={() => openFeedbackModal()}>
              <MenuItemContent icon={IconMessageCircle} label={t("Support.FeedbackTitle")} />
            </UnstyledButton>
          </li>
        </MenuGroup>
      </nav>
    </>
  );
}
