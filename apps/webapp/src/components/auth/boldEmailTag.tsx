import { Text } from "@mantine/core";

/** `<email>` in a login string: the address stands out from the dimmed sentence. */
export const BOLD_EMAIL_TAG = {
  email: (
    <Text c="var(--mantine-color-text)" component="strong" fw={600} inherit>
      {null}
    </Text>
  ),
};
