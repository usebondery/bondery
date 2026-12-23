import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { betterAuth } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";
import { lockUserImage } from "./lock-user-image.js";

const ORIGIN = "http://localhost:3000";
const PROVIDER_IMAGE = "https://avatars.githubusercontent.com/u/1";

async function signedInUser() {
  const db = { account: [], session: [], user: [] as { image?: string; name: string }[] };
  const auth = betterAuth({
    baseURL: ORIGIN,
    database: memoryAdapter({ ...db, verification: [] } as Record<string, never[]>),
    emailAndPassword: { enabled: true },
    plugins: [lockUserImage()],
    rateLimit: { enabled: false },
    secret: "test-value-that-is-long-enough-for-better-auth",
  });
  const signUp = await auth.api.signUpEmail({
    asResponse: true,
    body: {
      email: "ada@example.test",
      image: PROVIDER_IMAGE,
      name: "Ada",
      password: "correct horse battery",
    },
  });
  const cookie = signUp.headers
    .getSetCookie()
    .map((value) => value.split(";")[0])
    .join("; ");
  const update = (body: object) =>
    auth.handler(
      new Request(`${ORIGIN}/api/auth/update-user`, {
        body: JSON.stringify(body),
        headers: { "content-type": "application/json", cookie, origin: ORIGIN },
        method: "POST",
      }),
    );
  const readUser = async () =>
    (await auth.api.getSession({ headers: new Headers({ cookie }) }))?.user;
  return { readUser, update };
}

describe("lockUserImage", () => {
  it("refuses an image URL and keeps the stored image", async () => {
    const { readUser, update } = await signedInUser();
    const response = await update({ image: "http://127.0.0.1/x.png", name: "Eve" });
    assert.equal(response.status, 400);
    const user = await readUser();
    assert.equal(user?.image, PROVIDER_IMAGE);
    assert.equal(user?.name, "Ada");
  });

  it("still lets a user change their name", async () => {
    const { readUser, update } = await signedInUser();
    assert.equal((await update({ name: "Grace" })).status, 200);
    assert.equal((await readUser())?.name, "Grace");
  });
});
