import { Stack, Text, Title } from "@mantine/core";
import type { ReactNode, Ref } from "react";

type LoginHeadingProps = {
  /** The description below the title. */
  children: ReactNode;
  /** Lets a step change move focus to the new title. */
  ref?: Ref<HTMLHeadingElement>;
  title: ReactNode;
};

export function LoginHeading({ children, ref, title }: LoginHeadingProps) {
  return (
    <Stack gap={6}>
      {/* The title takes focus for screen readers only. It is not a control, so it has no ring. */}
      <Title
        fw={700}
        fz="h2"
        lh={1.15}
        order={2}
        ref={ref}
        style={{ outline: "none" }}
        tabIndex={-1}
      >
        {title}
      </Title>
      <Text c="dimmed" size="md">
        {children}
      </Text>
    </Stack>
  );
}
