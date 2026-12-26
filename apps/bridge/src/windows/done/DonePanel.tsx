import { detachPromise } from "@bondery/helpers/async";
import { SettingsRow } from "@bondery/mantine-next/SettingsRow";
import { Card, CardSection, Divider, Group, Image, Switch, Text } from "@mantine/core";
import { IconBell, IconExternalLink, IconPower, IconUserPlus } from "@tabler/icons-react";
import { type ReactNode, useId } from "react";
import trayImage from "../../assets/tray/none-128.png";
import { useBridgeTranslations } from "../../lib/i18n/generated/hooks";
import { useRowAction } from "../../lib/useRowAction";
import { SetupFooter, useSetupChrome } from "../main/setupContext";
import { MutedText, PrimaryButton, SetupHeading, SetupState } from "../main/setupParts";
import { useFocusOnOpen } from "../useFocusOnOpen";
import classes from "./DonePanel.module.css";

interface DonePanelProps {
  accountName?: string;
  attention: boolean;
  name: string;
  onAttention: (enabled: boolean) => Promise<unknown>;
  onDone: () => void;
  onImport: () => void;
  onStartAtLogin: (enabled: boolean) => Promise<unknown>;
  platform: string;
  reload: () => Promise<void>;
  startAtLogin: boolean;
}

function DonePanel({
  accountName,
  attention,
  name,
  onAttention,
  onDone,
  onImport,
  onStartAtLogin,
  platform,
  reload,
  startAtLogin,
}: DonePanelProps) {
  useSetupChrome("complete", accountName);
  const t = useBridgeTranslations();
  const titleRef = useFocusOnOpen<HTMLHeadingElement>("done");

  return (
    <SetupState>
      <SetupHeading title={t("Done.Title")} titleRef={titleRef}>
        <Text>{t("Done.Body", { name })}</Text>
      </SetupHeading>
      <Card padding="md" shadow="none" withBorder={true}>
        <CardSection inheritPadding={true} py="sm">
          <SwitchRow
            checked={startAtLogin}
            description={t("Settings.General.StartAtLoginHelp")}
            icon={<IconPower size={18} />}
            onChange={onStartAtLogin}
            reload={reload}
            title={t("Settings.General.StartAtLogin")}
          />
        </CardSection>
        <CardSection>
          <Divider />
        </CardSection>
        <CardSection inheritPadding={true} py="sm">
          <SwitchRow
            checked={attention}
            icon={<IconBell size={18} />}
            onChange={onAttention}
            reload={reload}
            title={t("Done.Attention")}
          />
        </CardSection>
        <CardSection>
          <Divider />
        </CardSection>
        <CardSection className={classes["import"]} inheritPadding={true} py="sm">
          <ImportRow onImport={onImport} />
        </CardSection>
      </Card>
      <Group gap="sm" wrap="nowrap">
        <Image alt="" flex="none" h={24} src={trayImage} w={24} />
        <MutedText size="sm">
          {platform === "windows" ? t("Done.WindowsHint") : t("Done.MacHint")}
        </MutedText>
      </Group>
      <SetupFooter>
        <PrimaryButton onClick={onDone}>{t("Done.Done")}</PrimaryButton>
      </SetupFooter>
    </SetupState>
  );
}

/** A switch that goes back when the change was not saved. */
function SwitchRow({
  checked,
  description,
  icon,
  onChange,
  reload,
  title,
}: {
  checked: boolean;
  description?: string;
  icon: ReactNode;
  onChange: (enabled: boolean) => Promise<unknown>;
  reload: () => Promise<void>;
  title: string;
}) {
  const action = useRowAction(reload);
  const titleId = useId();
  const descriptionId = useId();
  return (
    <SettingsRow
      control={
        <Switch
          aria-describedby={description ? descriptionId : undefined}
          aria-labelledby={titleId}
          checked={action.next ?? checked}
          disabled={action.busy}
          onChange={(event) => {
            const next = event.currentTarget.checked;
            detachPromise(action.run(() => onChange(next), next));
          }}
        />
      }
      description={description}
      descriptionId={descriptionId}
      icon={icon}
      title={title}
      titleId={titleId}
    />
  );
}

/** The whole row is the button. It lies over the row, which holds no control of its own. */
function ImportRow({ onImport }: { onImport: () => void }) {
  const t = useBridgeTranslations();
  const titleId = useId();
  const descriptionId = useId();
  return (
    <>
      <SettingsRow
        control={<IconExternalLink aria-hidden={true} size={16} />}
        description={t("Done.ImportBody")}
        descriptionId={descriptionId}
        icon={<IconUserPlus size={18} />}
        title={t("Done.ImportLink")}
        titleId={titleId}
      />
      <button
        aria-describedby={descriptionId}
        aria-labelledby={titleId}
        className={classes["cover"]}
        onClick={() => onImport()}
        type="button"
      />
    </>
  );
}

export type { DonePanelProps };
export { DonePanel };
