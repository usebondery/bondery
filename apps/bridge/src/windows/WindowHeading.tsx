import { Stack, Title } from "@mantine/core";
import { useFocusOnOpen } from "./useFocusOnOpen";

export function WindowHeading({ title }: { title: string }) {
  const headingRef = useFocusOnOpen<HTMLHeadingElement>(title);
  return (
    <Stack p="lg">
      <Title order={1} ref={headingRef} tabIndex={-1}>
        {title}
      </Title>
    </Stack>
  );
}
