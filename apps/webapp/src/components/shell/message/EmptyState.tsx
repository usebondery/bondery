import type { EmptyArtName } from "./emptyDrawings";
import { type MessageAction, MessagePage } from "./MessagePage";

interface EmptyStateProps {
  /** Required: an empty page always offers the next step. */
  action: MessageAction;
  art: EmptyArtName;
  /** Change it to play the motion again. */
  artKey?: number;
  /** Only when a second way to start is common, such as import and create. */
  secondaryAction?: MessageAction;
  /** One sentence: what appears here, or why it helps. */
  text: string;
  title: string;
}

/**
 * The body of a page that has no items yet, below its `PageHeader`. Hide the toolbar and the list
 * while it shows. A search or a filter without a match is not empty: use one line of text.
 */
export function EmptyState(props: EmptyStateProps) {
  return <MessagePage {...props} headingOrder={2} />;
}
