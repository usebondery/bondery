type SessionPhase = "active" | "deleting_account" | "ended";

export type EndSessionReason = "user_initiated" | "session_expired" | "account_deleted";

export type SessionEndGuard = {
  /** Leaves the deletion phase after a failed deletion. True when the session expired meanwhile. */
  abandonAccountDeletion: () => boolean;
  /** True when the caller may end the session. False when another end already owns it. */
  claim: (reason: EndSessionReason) => boolean;
  startAccountDeletion: () => void;
};

/**
 * Decides which event ends the session, and so which page the person sees last.
 *
 * The server removes the user before it answers the delete request. Every other request of the page
 * gets a 401 in that time. That 401 is a result of the deletion, not an expired session, so it must
 * not send the person to login.
 *
 * "ended" is final: the page stays alive for a moment after the navigation starts, and a late 401
 * would replace the destination. The next document starts with a new guard.
 */
export function createSessionEndGuard(): SessionEndGuard {
  let phase: SessionPhase = "active";
  let expiredDuringDeletion = false;

  return {
    abandonAccountDeletion: () => {
      if (phase === "deleting_account") {
        phase = "active";
      }
      return expiredDuringDeletion;
    },
    claim: (reason) => {
      if (phase === "ended") {
        return false;
      }
      if (phase === "deleting_account" && reason === "session_expired") {
        expiredDuringDeletion = true;
        return false;
      }
      phase = "ended";
      return true;
    },
    startAccountDeletion: () => {
      phase = "deleting_account";
      expiredDuringDeletion = false;
    },
  };
}
