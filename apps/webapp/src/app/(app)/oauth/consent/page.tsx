import { resolveFirstPartyOAuthClients } from "@bondery/helpers/env/oauth-client-ids";
import { Suspense } from "react";
import { OAuthConsentClient } from "./OAuthConsentClient";

export default function OAuthConsentPage() {
  return (
    <Suspense>
      <OAuthConsentClient firstPartyClients={resolveFirstPartyOAuthClients()} />
    </Suspense>
  );
}
