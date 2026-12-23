export type CanonicalSocialFixture = {
  platform: string;
  input: string;
  expected: string | null;
  /** When false, the SQL migration leaves the row unchanged (percent-encoded). */
  sqlCovered: boolean;
};

/**
 * Shared fixtures for the TypeScript helper and the SQL migration parity test.
 * Invented handles only.
 */
export const CANONICAL_SOCIAL_FIXTURES: readonly CanonicalSocialFixture[] = [
  { expected: "jane-doe", input: "Jane-Doe", platform: "linkedin", sqlCovered: true },
  { expected: "jane-doe", input: "  jane-doe  ", platform: "linkedin", sqlCovered: true },
  { expected: "jane-doe", input: "@Jane-Doe", platform: "linkedin", sqlCovered: true },
  {
    expected: "jane-doe",
    input: "https://www.linkedin.com/in/Jane-Doe/",
    platform: "linkedin",
    sqlCovered: true,
  },
  {
    expected: "jane-doe",
    input: "https://linkedin.com/in/jane-doe?trk=public",
    platform: "linkedin",
    sqlCovered: true,
  },
  {
    expected: "jane-doe",
    input: "https://m.linkedin.com/in/jane-doe#about",
    platform: "linkedin",
    sqlCovered: true,
  },
  {
    expected: "jane-doe",
    input: "https://mobile.linkedin.com/in/Jane-Doe/",
    platform: "linkedin",
    sqlCovered: true,
  },
  {
    expected: "jane-doe",
    input: "linkedin.com/in/jane-doe/",
    platform: "linkedin",
    sqlCovered: true,
  },
  {
    expected: null,
    input: "https://www.linkedin.com/company/acme",
    platform: "linkedin",
    sqlCovered: true,
  },
  {
    expected: null,
    input: "https://www.linkedin.com/school/example-university",
    platform: "linkedin",
    sqlCovered: true,
  },
  {
    expected: "odalys-vrbová-3c9e41a7",
    input: "odalys-vrbov%C3%A1-3c9e41a7",
    platform: "linkedin",
    sqlCovered: false,
  },
  {
    expected: "odalys-vrbová-3c9e41a7",
    input: "odalys-vrbová-3c9e41a7".normalize("NFD"),
    platform: "linkedin",
    sqlCovered: true,
  },
  { expected: "jane.doe", input: "@Jane.Doe", platform: "instagram", sqlCovered: true },
  { expected: "jane.doe", input: "  Jane.Doe  ", platform: "instagram", sqlCovered: true },
  {
    expected: "jane.doe",
    input: "https://www.instagram.com/Jane.Doe/",
    platform: "instagram",
    sqlCovered: true,
  },
  {
    expected: "jane.doe",
    input: "https://m.instagram.com/jane.doe?hl=en",
    platform: "instagram",
    sqlCovered: true,
  },
  {
    expected: null,
    input: "https://www.instagram.com/p/AbC123/",
    platform: "instagram",
    sqlCovered: true,
  },
  {
    expected: null,
    input: "https://instagram.com/reel/AbC123/",
    platform: "instagram",
    sqlCovered: true,
  },
  {
    expected: null,
    input: "https://instagram.com/reels/",
    platform: "instagram",
    sqlCovered: true,
  },
  {
    expected: null,
    input: "https://instagram.com/stories/jane.doe/1",
    platform: "instagram",
    sqlCovered: true,
  },
  {
    expected: null,
    input: "https://instagram.com/explore/",
    platform: "instagram",
    sqlCovered: true,
  },
  {
    expected: null,
    input: "https://instagram.com/accounts/login/",
    platform: "instagram",
    sqlCovered: true,
  },
  { expected: "jane.doe", input: "Jane.Doe", platform: "facebook", sqlCovered: true },
  { expected: "jane.doe", input: "@Jane.Doe", platform: "facebook", sqlCovered: true },
  {
    expected: "jane.doe",
    input: "https://www.facebook.com/Jane.Doe/",
    platform: "facebook",
    sqlCovered: true,
  },
  {
    expected: "jane.doe",
    input: "https://m.facebook.com/jane.doe?ref=page",
    platform: "facebook",
    sqlCovered: true,
  },
  {
    expected: "123456789",
    input: "https://www.facebook.com/profile.php?id=123456789",
    platform: "facebook",
    sqlCovered: true,
  },
  {
    expected: "123456789",
    input: "https://www.facebook.com/people/Jane-Doe/123456789/",
    platform: "facebook",
    sqlCovered: true,
  },
  {
    expected: null,
    input: "https://www.facebook.com/pages/Some-Page/1",
    platform: "facebook",
    sqlCovered: true,
  },
  {
    expected: null,
    input: "https://www.facebook.com/groups/123",
    platform: "facebook",
    sqlCovered: true,
  },
  {
    expected: null,
    input: "https://www.facebook.com/events/123",
    platform: "facebook",
    sqlCovered: true,
  },
  {
    expected: null,
    input: "https://www.facebook.com/watch/?v=1",
    platform: "facebook",
    sqlCovered: true,
  },
  {
    expected: null,
    input: "https://www.facebook.com/share/abc",
    platform: "facebook",
    sqlCovered: true,
  },
  { expected: null, input: "profile.php", platform: "facebook", sqlCovered: true },
  {
    expected: "+14155552671",
    input: "+1 415 555 2671",
    platform: "whatsapp",
    sqlCovered: false,
  },
  {
    expected: "+14155552671",
    input: "+1 415 555 2671",
    platform: "signal",
    sqlCovered: false,
  },
  {
    expected: "https://example.com/Path/Keep",
    input: "HTTPS://Example.COM/Path/Keep",
    platform: "website",
    sqlCovered: false,
  },
  { expected: "MixedCase", input: "  MixedCase  ", platform: "twitter", sqlCovered: false },
  { expected: null, input: "   ", platform: "linkedin", sqlCovered: true },
];
