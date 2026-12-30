/**
 * True when a visible dialog, spotlight or drawer is open.
 *
 * Mantine sets `aria-modal="true"` on those overlays. `UpgradeButton` keeps a closed
 * checkout dialog mounted, so a hidden node must not count. `Element.checkVisibility`
 * is supported by every browser we target (Chrome/Edge 105, Firefox 106, Safari 17.4).
 */
export type OverlayRoot = {
  querySelectorAll: (selector: string) => Iterable<OverlayNode>;
};

export type OverlayNode = {
  checkVisibility: (options?: CheckVisibilityOptions) => boolean;
};

export function hasVisibleAriaModal(root: OverlayRoot = document): boolean {
  for (const node of root.querySelectorAll('[aria-modal="true"]')) {
    if (isVisibleOverlay(node)) {
      return true;
    }
  }
  return false;
}

export function isVisibleOverlay(node: OverlayNode): boolean {
  return node.checkVisibility({
    contentVisibilityAuto: true,
    opacityProperty: true,
    visibilityProperty: true,
  });
}
