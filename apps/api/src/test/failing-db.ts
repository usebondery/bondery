/** A real Prisma client on which one model method throws, to make a late step of a command fail. */
import { type PrismaClient, prisma } from "@bondery/db";

/** The message of the injected failure. */
export const INJECTED_FAILURE = "injected failure";

/**
 * The shared client, and every transaction opened on it, with `model.method` replaced by a
 * function that throws.
 */
export function failingDb(model: string, method: string): PrismaClient {
  const wrap = (client: PrismaClient): PrismaClient =>
    new Proxy(client, {
      get(target, property) {
        if (property === "$transaction") {
          return (fn: (tx: PrismaClient) => Promise<unknown>, options?: object) =>
            target.$transaction((tx) => fn(wrap(tx as unknown as PrismaClient)), options);
        }
        const value = Reflect.get(target, property);
        if (property === model) {
          return new Proxy(value as object, {
            get(delegate, name) {
              if (name === method) {
                return () => Promise.reject(new Error(INJECTED_FAILURE));
              }
              return Reflect.get(delegate, name);
            },
          });
        }
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
  return wrap(prisma);
}
