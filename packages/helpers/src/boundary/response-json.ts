/**
 * Types the body of a fetch response as `unknown`.
 *
 * The DOM and Node types give `any`, so `const data = await response.json()` reads any field of
 * any shape with no error. This file is part of every program that imports
 * `@bondery/helpers/boundary`. Use `readJson` with a schema.
 */
declare global {
  interface Response {
    json: () => Promise<unknown>;
  }
}

export type {};
