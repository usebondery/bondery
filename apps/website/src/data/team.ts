import type { TranslateFn } from "@bondery/translations";

/** A member of the Bondery team. */
type TeamMember = {
  /** Display name — also used as `author` in PostMeta. */
  name: string;
  /** Avatar image path relative to /public (e.g. "/images/team/sveetya.png"). */
  image: string;
  /** Short role label shown under the name. */
  role: string;
  /** One-line description shown on the team card. */
  description: string;
  /** Full LinkedIn profile URL. */
  linkedin: string;
  /** Full X (Twitter) profile URL, if any. */
  x?: string;
};

const SVEETYA_BASE = {
  image: "/images/team/sveetya.png",
  linkedin: "https://linkedin.com/in/mareksvitek",
  name: "Sveetya",
  x: "https://x.com/sveetya",
} as const;

export type { TeamMember };

/**
 * Named exports for each team member — use these as the source of truth for
 * the `author` field in PostMeta, instead of hardcoding a string.
 */
export const sveetya: TeamMember = {
  ...SVEETYA_BASE,
  description: "Built the foundation.",
  role: "Founder",
};

/** Team cards for the marketing site, with locale-specific role and description. */
export function buildTeamMembers(t: TranslateFn<"WebsiteLanding", "Team.Members">): TeamMember[] {
  return [
    {
      ...SVEETYA_BASE,
      description: t("Sveetya.Description"),
      role: t("Sveetya.Role"),
    },
  ];
}

/**
 * Single source of truth for Bondery team members.
 * Used as the author registry for blog posts (English routes).
 * The `name` field maps to PostMeta.author.
 */
export const TEAM_MEMBERS: TeamMember[] = [sveetya];

/** Look up a team member by name (matches PostMeta.author). */
export function getTeamMember(name: string): TeamMember | undefined {
  return TEAM_MEMBERS.find((m) => m.name === name);
}
