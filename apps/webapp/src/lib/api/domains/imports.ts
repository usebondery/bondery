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
import {
  instagramImportCommitResponseSchema,
  instagramParseResponseSchema,
  linkedInImportCommitResponseSchema,
  linkedInParseResponseSchema,
  thunderbirdParseResponseSchema,
  vcardImportCommitResponseSchema,
  vcardParseResponseSchema,
} from "@bondery/schemas";
import { clientApiJson } from "@/lib/api/client";
import { IMPORT_TIMEOUT_MS } from "@/lib/api/requestTimeouts";

export async function parseVCardImport(formData: FormData): Promise<VCardParseResponse> {
  return clientApiJson(
    `${API_ROUTES.CONTACTS_IMPORT_VCARD}/parse`,
    vcardParseResponseSchema,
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
  return clientApiJson(
    `${API_ROUTES.CONTACTS_IMPORT_VCARD}/commit`,
    vcardImportCommitResponseSchema,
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
  return clientApiJson(
    `${API_ROUTES.CONTACTS_IMPORT_THUNDERBIRD}/parse`,
    thunderbirdParseResponseSchema,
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
  return clientApiJson(
    `${API_ROUTES.CONTACTS_IMPORT_THUNDERBIRD}/commit`,
    vcardImportCommitResponseSchema,
    {
      body: JSON.stringify(body),
      headers: { "Content-Type": "application/json" },
      method: "POST",
    },
    { timeoutMs: IMPORT_TIMEOUT_MS },
  );
}

export async function parseLinkedInImport(formData: FormData): Promise<LinkedInParseResponse> {
  return clientApiJson(
    `${API_ROUTES.CONTACTS_IMPORT_LINKEDIN}/parse`,
    linkedInParseResponseSchema,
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
  return clientApiJson(
    `${API_ROUTES.CONTACTS_IMPORT_LINKEDIN}/commit`,
    linkedInImportCommitResponseSchema,
    {
      body: JSON.stringify(body),
      headers: { "Content-Type": "application/json" },
      method: "POST",
    },
    { timeoutMs: IMPORT_TIMEOUT_MS },
  );
}

export async function parseInstagramImport(formData: FormData): Promise<InstagramParseResponse> {
  return clientApiJson(
    `${API_ROUTES.CONTACTS_IMPORT_INSTAGRAM}/parse`,
    instagramParseResponseSchema,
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
  return clientApiJson(
    `${API_ROUTES.CONTACTS_IMPORT_INSTAGRAM}/commit`,
    instagramImportCommitResponseSchema,
    {
      body: JSON.stringify(body),
      headers: { "Content-Type": "application/json" },
      method: "POST",
    },
    { timeoutMs: IMPORT_TIMEOUT_MS },
  );
}
