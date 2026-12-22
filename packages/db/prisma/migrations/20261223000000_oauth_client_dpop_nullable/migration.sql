-- Better Auth 1.7.27 clears the fields that a client metadata document omits when it refreshes a
-- CIMD client. It stores null here, and a NOT NULL column turned each refresh into a 500.
ALTER TABLE "oauth_client" ALTER COLUMN "dpop_bound_access_tokens" DROP NOT NULL;
