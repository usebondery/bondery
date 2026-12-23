/**
 * Better Auth plugin: a signed-in user cannot set `user.image` to a URL.
 *
 * The server downloads `user.image` when it prepares a new account, so the value must come from
 * the sign-in provider. A user changes their photo with an upload (`POST /me/photo`).
 */
import { APIError, createAuthMiddleware } from "better-auth/api";

const UPDATE_USER_PATH = "/update-user";

export function lockUserImage() {
  return {
    hooks: {
      before: [
        {
          handler: createAuthMiddleware(async (ctx) => {
            const image: unknown = ctx.body?.image;
            if (image !== undefined && image !== null) {
              throw new APIError("BAD_REQUEST", {
                code: "USER_IMAGE_NOT_EDITABLE",
                message: "Upload a photo instead of setting an image URL",
              });
            }
          }),
          matcher: (context: { path?: string }) => context.path === UPDATE_USER_PATH,
        },
      ],
    },
    id: "lock-user-image" as const,
  };
}
