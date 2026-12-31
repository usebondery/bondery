import type { Contact } from "@bondery/schemas";
import type { SortOrder } from "@/lib/contacts/table-types";

type HeadingContact = Pick<Contact, "createdAt" | "firstName" | "lastInteraction" | "lastName">;

interface HeadingOptions {
  formatMonth: (date: Date) => string;
  formatYear: (date: Date) => string;
  /** BCP 47 tag for upper case. Turkish `i` becomes `İ`. */
  locale: string;
  neverLabel: string;
  now: Date;
  sort: SortOrder;
}

/** Heading for a name without a letter to file it under, such as an emoji or a Chinese name. */
const OTHER_HEADING = "#";
const COMBINING_MARKS = /\p{M}/gu;
const CASED_LETTER = /^\p{Lu}$/u;

function upperFirst(text: string, locale: string): string {
  const [first = "", ...rest] = text;
  return first.toLocaleUpperCase(locale) + rest.join("");
}

/** `Á` files under `A`, because the database sorts the two together. */
function letterHeading(name: string | null | undefined, locale: string): string {
  const [first = ""] = (name ?? "").trim();
  const [letter = ""] = first
    .toLocaleUpperCase(locale)
    .normalize("NFD")
    .replace(COMBINING_MARKS, "");
  return CASED_LETTER.test(letter) ? letter : OTHER_HEADING;
}

/** The month in the current year, and the year before that. */
function dateHeading(value: string | null | undefined, options: HeadingOptions): string {
  if (!value) {
    return options.neverLabel;
  }
  const date = new Date(value);
  const year = options.formatYear(date);
  return year === options.formatYear(options.now)
    ? upperFirst(options.formatMonth(date), options.locale)
    : year;
}

/** Heading above a person in the phone list. It follows the field that sorts the list. */
export function phoneListHeading(contact: HeadingContact, options: HeadingOptions): string {
  switch (options.sort) {
    case "nameAsc":
    case "nameDesc":
      return letterHeading(contact.firstName, options.locale);
    case "surnameAsc":
    case "surnameDesc":
      return letterHeading(contact.lastName, options.locale);
    case "interactionAsc":
    case "interactionDesc":
      return dateHeading(contact.lastInteraction, options);
    default:
      return dateHeading(contact.createdAt, options);
  }
}
