import { API_ROUTES } from "@bondery/helpers/globals/paths";
import type {
  InstagramImportCommitRequest,
  InstagramImportCommitResponse,
  InstagramParseResponse,
  LinkedInImportCommitRequest,
  LinkedInImportCommitResponse,
  LinkedInParseResponse,
  ThunderbirdImportCommitRequest,
  ThunderbirdParseResponse,
  VCardImportCommitRequest,
  VCardImportCommitResponse,
  VCardParseResponse,
} from "@bondery/schemas";
import { clientApiJson } from "@/lib/api/client";
import { IMPORT_TIMEOUT_MS } from "@/lib/api/requestTimeouts";

export async function parseVCardImport(formData: FormData): Promise<VCardParseResponse> {
  return clientApiJson<VCardParseResponse>(
    `${API_ROUTES.CONTACTS_IMPORT_VCARD}/parse`,
    {
      body: formData,
      method: "POST",
    },
    { timeoutMs: IMPORT_TIMEOUT_MS },
  );
}

export async function commitVCardImport(
  body: VCardImportCommitRequest,
): Promise<VCardImportCommitResponse> {
  return clientApiJson<VCardImportCommitResponse>(
    `${API_ROUTES.CONTACTS_IMPORT_VCARD}/commit`,
    {
      body: JSON.stringify(body),
      headers: { "Content-Type": "application/json" },
      method: "POST",
    },
    { timeoutMs: IMPORT_TIMEOUT_MS },
  );
}

export async function parseThunderbirdImport(
  formData: FormData,
): Promise<ThunderbirdParseResponse> {
  return clientApiJson<ThunderbirdParseResponse>(
    `${API_ROUTES.CONTACTS_IMPORT_THUNDERBIRD}/parse`,
    {
      body: formData,
      method: "POST",
    },
    { timeoutMs: IMPORT_TIMEOUT_MS },
  );
}

export async function commitThunderbirdImport(
  body: ThunderbirdImportCommitRequest,
): Promise<VCardImportCommitResponse> {
  return clientApiJson<VCardImportCommitResponse>(
    `${API_ROUTES.CONTACTS_IMPORT_THUNDERBIRD}/commit`,
    {
      body: JSON.stringify(body),
      headers: { "Content-Type": "application/json" },
      method: "POST",
    },
    { timeoutMs: IMPORT_TIMEOUT_MS },
  );
}

export async function parseLinkedInImport(formData: FormData): Promise<LinkedInParseResponse> {
  return clientApiJson<LinkedInParseResponse>(
    `${API_ROUTES.CONTACTS_IMPORT_LINKEDIN}/parse`,
    {
      body: formData,
      method: "POST",
    },
    { timeoutMs: IMPORT_TIMEOUT_MS },
  );
}

export async function commitLinkedInImport(
  body: LinkedInImportCommitRequest,
): Promise<LinkedInImportCommitResponse> {
  return clientApiJson<LinkedInImportCommitResponse>(
    `${API_ROUTES.CONTACTS_IMPORT_LINKEDIN}/commit`,
    {
      body: JSON.stringify(body),
      headers: { "Content-Type": "application/json" },
      method: "POST",
    },
    { timeoutMs: IMPORT_TIMEOUT_MS },
  );
}

export async function parseInstagramImport(formData: FormData): Promise<InstagramParseResponse> {
  return clientApiJson<InstagramParseResponse>(
    `${API_ROUTES.CONTACTS_IMPORT_INSTAGRAM}/parse`,
    {
      body: formData,
      method: "POST",
    },
    { timeoutMs: IMPORT_TIMEOUT_MS },
  );
}

export async function commitInstagramImport(
  body: InstagramImportCommitRequest,
): Promise<InstagramImportCommitResponse> {
  return clientApiJson<InstagramImportCommitResponse>(
    `${API_ROUTES.CONTACTS_IMPORT_INSTAGRAM}/commit`,
    {
      body: JSON.stringify(body),
      headers: { "Content-Type": "application/json" },
      method: "POST",
    },
    { timeoutMs: IMPORT_TIMEOUT_MS },
  );
}
