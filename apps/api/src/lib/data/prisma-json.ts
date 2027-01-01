import type { Prisma } from "@bondery/db";

/** `T` when it is plain JSON data. A `Date`, a function or a `bigint` in it becomes `never`. */
type JsonData<T> = T extends string | number | boolean | null | undefined
  ? T
  : T extends bigint | symbol | Date | ((...args: never[]) => unknown)
    ? never
    : { [K in keyof T]: JsonData<T[K]> };

/**
 * Passes an object of a known interface to a Prisma JSON column.
 *
 * Prisma accepts only types with an index signature, and an interface has none. `JsonData` makes
 * sure that the value survives the trip through `jsonb`, so this is the one place for the cast.
 */
export function toPrismaJson<T extends object>(value: T & JsonData<T>): Prisma.InputJsonValue {
  // biome-ignore lint/plugin: `JsonData` checks the value, and no narrower cast exists from an interface to an indexed type.
  return value as unknown as Prisma.InputJsonValue;
}
