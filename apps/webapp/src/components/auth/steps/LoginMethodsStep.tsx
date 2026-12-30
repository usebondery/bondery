import { Stack } from "@mantine/core";
import type { ReactNode, Ref } from "react";
import { LoginHeading } from "../LoginHeading";

type LoginMethodsStepProps = {
  /** The method buttons. */
  children: ReactNode;
  description: ReactNode;
  headingRef: Ref<HTMLHeadingElement>;
  title: string;
};

export function LoginMethodsStep({
  children,
  description,
  headingRef,
  title,
}: LoginMethodsStepProps) {
  return (
    <Stack gap="lg">
      <LoginHeading ref={headingRef} title={title}>
        {description}
      </LoginHeading>
      {children}
    </Stack>
  );
}
