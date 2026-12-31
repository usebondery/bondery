import { Container, type ContainerProps } from "@mantine/core";
import type { ComponentPropsWithoutRef } from "react";

/**
 * Side gap between the viewport edge and page content. Every page type uses it,
 * so content starts at the same x on a phone.
 */
const PAGE_GUTTER = "md";

type PageContainerProps = ContainerProps & Omit<ComponentPropsWithoutRef<"div">, "color">;

/**
 * The one width and side gap for page content.
 *
 * The default `xl` size is the landing page width. Pass a smaller `size` for a
 * narrow reading column. The side gap stays the same. Do not add side padding
 * inside, because that moves the content edge away from the other pages.
 */
export function PageContainer({ size = "xl", ...props }: PageContainerProps) {
  return <Container px={PAGE_GUTTER} size={size} {...props} />;
}
