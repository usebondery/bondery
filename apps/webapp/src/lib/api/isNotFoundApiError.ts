import { isApiError } from "@bondery/helpers/api";

const NOT_FOUND_STATUS = 404;

/** The API answered that the item does not exist. A failed request or server is not "not found". */
export function isNotFoundApiError(error: unknown): boolean {
  return isApiError(error) && error.status === NOT_FOUND_STATUS;
}
