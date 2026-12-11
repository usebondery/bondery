import { type NumberedStep, NumberedSteps } from "@bondery/mantine-next";
import { Children, isValidElement, type ReactNode } from "react";

type DocsStepProps = {
  children: ReactNode;
};

/**
 * The MDX `<Steps>` block. It renders the shared `NumberedSteps` at the large docs size and
 * gives each step body the prose rhythm class, so headings, paragraphs and code blocks inside a
 * step space the same way as in the page body.
 */
export function DocsSteps({ children }: { children: ReactNode }) {
  const steps: NumberedStep[] = [];
  for (const child of Children.toArray(children)) {
    if (isValidElement<DocsStepProps>(child)) {
      steps.push({ content: child.props.children, id: String(child.key) });
    }
  }

  return <NumberedSteps bodyClassName="docsRhythm" size="lg" steps={steps} />;
}

/** The MDX `<Step>`. `DocsSteps` reads its children, so it renders no markup of its own. */
export function DocsStep({ children }: DocsStepProps) {
  return children;
}
