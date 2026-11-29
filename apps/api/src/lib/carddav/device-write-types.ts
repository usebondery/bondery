import type { CardExtras, CardProjection, DeviceCardPhoto } from "@bondery/vcard";

/** The device that sends a write and the user it belongs to. */
interface DeviceWriteActor {
  /** Email of the signed-in user, for the domain context. */
  email: string;
  id: string;
  userId: string;
}

interface PutCardInput {
  /** Raw `If-Match` header, or null. */
  ifMatch: string | null;
  /** Raw `If-None-Match` header, or null. */
  ifNoneMatch: string | null;
  /** Card file name from the path, for example `{uid}.vcf`. */
  name: string;
  /** The vCard text. */
  text: string;
}

interface DeleteCardInput {
  /** Raw `If-Match` header, or null. */
  ifMatch: string | null;
  name: string;
}

/** What a `PUT` answers. A person card answers no ETag, because the server normalizes the card. */
type PutOutcome =
  | { etag?: string; status: 201 | 204 }
  | { message: string; status: 400 }
  | { reason: "kind-mismatch" | "no-uid-conflict"; status: 409 }
  | { status: 412 }
  | { status: 413 | 415 }
  | { reason: "max-resource-size" | "too-many-cards"; status: 507 }
  | { retryAfterSeconds: number; status: 503 };

type DeleteOutcome =
  | { status: 204 | 404 | 412 }
  | { reason: "kind-mismatch"; status: 409 }
  | { retryAfterSeconds: number; status: 503 };

/** Card row fields a write reads. */
interface StoredCard {
  deletedAt: Date | null;
  etag: string;
  id: string;
  kind: "opaque" | "person";
  personId: string | null;
  revision: bigint;
  uid: string;
}

/** What the transaction leaves for the work after the commit. */
interface PhotoPlan {
  /** Avatar version of the card the device last saw. Null for a new person. */
  baseVersion: string | null;
  /** Avatar version in Bondery when the transaction ran. */
  currentVersion: string | null;
  isNewPerson: boolean;
  personId: string;
}

type PutTransactionResult =
  | { outcome: PutOutcome; photoPlan?: undefined; recordedEdit?: undefined }
  | { outcome: PutOutcome; photoPlan: PhotoPlan; recordedEdit: boolean };

/** The parts of a parsed person card a create or an edit reads. */
interface ParsedPersonCard {
  defaultCountry: string | null;
  extras: CardExtras;
  photo: DeviceCardPhoto | undefined;
  projection: CardProjection;
}

export type {
  DeleteCardInput,
  DeleteOutcome,
  DeviceWriteActor,
  ParsedPersonCard,
  PhotoPlan,
  PutCardInput,
  PutOutcome,
  PutTransactionResult,
  StoredCard,
};
