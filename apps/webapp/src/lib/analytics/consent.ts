interface AnalyticsSettings {
  productAnalyticsEnabled?: boolean | null;
}

/**
 * The saved analytics choice, or null while the settings are unknown. A missing value inside
 * known settings means the default, which is on. Missing settings mean nothing: the user may
 * have opted out, so the caller must not opt them in.
 */
function savedAnalyticsConsent(settings: AnalyticsSettings | null | undefined): boolean | null {
  return settings ? settings.productAnalyticsEnabled !== false : null;
}

/** Applies the saved choice to this browser. Does nothing while the settings are unknown. */
function syncAnalyticsConsent(
  consent: boolean | null,
  applyConsent: (isEnabled: boolean) => void,
): void {
  if (consent !== null) {
    applyConsent(consent);
  }
}

/**
 * Saves the choice, then applies it to this browser. When the save fails it throws and the
 * browser keeps the saved choice, so tracking and the account never disagree.
 */
async function saveAnalyticsConsent(options: {
  applyConsent: (isEnabled: boolean) => void;
  isEnabled: boolean;
  save: (isEnabled: boolean) => Promise<unknown>;
}): Promise<void> {
  await options.save(options.isEnabled);
  options.applyConsent(options.isEnabled);
}

export { saveAnalyticsConsent, savedAnalyticsConsent, syncAnalyticsConsent };
