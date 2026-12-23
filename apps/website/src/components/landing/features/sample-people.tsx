"use client";

import { Avatar, type AvatarProps } from "@mantine/core";
import { useWebsiteLandingVisualsTranslations } from "@/lib/i18n/generated/hooks";

/*
 * The demo cast for every landing page mock-up. These are the same people as the
 * hero screenshot and the repo's sample dataset (`packages/tests/sample-data`).
 * Photos are the dataset's Wikipedia portraits, copied to `public/images/sample-people/`.
 *
 * Names and photos are fixtures. Headlines and birthdays are copy, so they live in the
 * `WebsiteLandingVisuals` catalog namespace under `People`.
 *
 * Rules (see the bondery-brand skill):
 * - Use the headline verbatim. It comes from the sample dataset.
 * - Anything situational (where you met, what you last discussed, a city) may be
 *   invented, but keep it harmless and plausible. Never invent a negative claim.
 * - Never render initials. Every person in a mock has a photo.
 */
const SAMPLE_PEOPLE = {
  ada: { name: "Ada Lovelace", photo: "/images/sample-people/ada-lovelace.jpg" },
  alan: { name: "Alan Turing", photo: "/images/sample-people/alan-turing.jpg" },
  grace: { name: "Grace Hopper", photo: "/images/sample-people/grace-hopper.jpg" },
  hedy: { name: "Hedy Lamarr", photo: "/images/sample-people/hedy-lamarr.jpg" },
  john: { name: "John von Neumann", photo: "/images/sample-people/john-von-neumann.jpg" },
  katherine: { name: "Katherine Johnson", photo: "/images/sample-people/katherine-johnson.jpg" },
  limor: { name: "Limor Fried", photo: "/images/sample-people/limor-fried.jpg" },
  margaret: { name: "Margaret Hamilton", photo: "/images/sample-people/margaret-hamilton.jpg" },
  marissa: { name: "Marissa Mayer", photo: "/images/sample-people/marissa-mayer.jpg" },
  sheryl: { name: "Sheryl Sandberg", photo: "/images/sample-people/sheryl-sandberg.jpg" },
  whitney: { name: "Whitney Wolfe Herd", photo: "/images/sample-people/whitney-wolfe-herd.jpg" },
} as const;

type SamplePersonId = keyof typeof SAMPLE_PEOPLE;

const PERSON_KEYS = {
  ada: "Ada",
  alan: "Alan",
  grace: "Grace",
  hedy: "Hedy",
  john: "John",
  katherine: "Katherine",
  limor: "Limor",
  margaret: "Margaret",
  marissa: "Marissa",
  sheryl: "Sheryl",
  whitney: "Whitney",
} as const satisfies Record<SamplePersonId, string>;

type PersonAvatarProps = Omit<AvatarProps, "name" | "src"> & { person: SamplePersonId };

/**
 * A circular photo avatar for a sample person.
 */
function PersonAvatar({ person, ...avatarProps }: PersonAvatarProps) {
  const { name, photo } = SAMPLE_PEOPLE[person];

  return <Avatar alt={name} name={name} radius="xl" src={photo} {...avatarProps} />;
}

/** Locale-aware headlines and birthdays for sample people in landing mocks. */
function useSamplePeopleCopy() {
  const t = useWebsiteLandingVisualsTranslations("People");

  return {
    personBirthday: (id: "ada" | "alan") => t(`${PERSON_KEYS[id]}.Birthday`),
    personHeadline: (id: SamplePersonId) => t(`${PERSON_KEYS[id]}.Headline`),
  };
}

export type { SamplePersonId };
export { PersonAvatar, SAMPLE_PEOPLE, useSamplePeopleCopy };
