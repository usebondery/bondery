import { Alert, Button, type ButtonProps, Stack, Text, type TextProps, Title } from "@mantine/core";
import { IconAlertCircle } from "@tabler/icons-react";
import type { ComponentPropsWithRef, ReactNode, Ref } from "react";
import classes from "./setup.module.css";

type SetupButtonProps = ButtonProps &
  Omit<ComponentPropsWithRef<"button">, keyof ButtonProps | "onClick"> & {
    /** The handler gets no event: it passes a command on as it is. */
    onClick?: (() => void) | undefined;
  };

const BUTTON_CLASSES = { label: classes["buttonLabel"] ?? "", root: classes["button"] ?? "" };

export function PrimaryButton({ onClick, ...props }: SetupButtonProps) {
  return (
    <Button
      classNames={BUTTON_CLASSES}
      fullWidth={true}
      onClick={() => onClick?.()}
      size="lg"
      type="button"
      {...props}
    />
  );
}

export function SecondaryButton({ onClick, ...props }: SetupButtonProps) {
  return (
    <Button
      classNames={BUTTON_CLASSES}
      fullWidth={true}
      onClick={() => onClick?.()}
      size="md"
      type="button"
      variant="subtle"
      {...props}
    />
  );
}

export function MutedText({ children, ...props }: TextProps & { children: ReactNode }) {
  return (
    <Text className={classes["muted"]} {...props}>
      {children}
    </Text>
  );
}

/** The title of a setup state and the text under it. */
export function SetupHeading({
  children,
  title,
  titleRef,
}: {
  children?: ReactNode;
  title: string;
  titleRef: Ref<HTMLHeadingElement>;
}) {
  return (
    <Stack gap={6}>
      <Title
        className={classes["title"]}
        fw={700}
        fz="h2"
        lh={1.15}
        order={1}
        ref={titleRef}
        tabIndex={-1}
      >
        {title}
      </Title>
      {children}
    </Stack>
  );
}

/** One state of a setup view. It fades in when it replaces another. */
export function SetupState({
  children,
  gap = "lg",
  signIn,
}: {
  children: ReactNode;
  gap?: "md" | "lg";
  signIn?: boolean;
}) {
  return (
    <Stack className={classes["step"]} data-sign-in={signIn ?? undefined} gap={gap}>
      {children}
    </Stack>
  );
}

/** A state the user cannot pass until something changes, such as an app that is too old. */
export function ErrorAlert({ children }: { children: ReactNode }) {
  return (
    <Alert color="orange" icon={<IconAlertCircle aria-hidden={true} size={18} />}>
      <Text size="sm">{children}</Text>
    </Alert>
  );
}
