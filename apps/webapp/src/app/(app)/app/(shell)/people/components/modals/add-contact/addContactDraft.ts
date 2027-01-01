import type { ContactDetail } from "./contactDetails";

/**
 * Mantine shows one modal at a time. While the photo dialog is open, the create form is not mounted,
 * so what the user entered lives here.
 */
const drafts = new Map<string, AddContactDraft>();

export interface AddContactFormValues {
  details: ContactDetail[];
  fullName: string;
}

export interface AddContactPhoto {
  /** The crop that is uploaded. */
  file: File;
  previewUrl: string;
  /** The file that the user chose. Adjust starts from it, so nothing is lost. */
  source: File;
}

export interface AddContactDraft {
  createMore: boolean;
  photo: AddContactPhoto | null;
  values: AddContactFormValues;
}

export function startAddContactDraft(modalId: string, values: AddContactFormValues): void {
  drafts.set(modalId, { createMore: false, photo: null, values });
}

export function getAddContactDraft(modalId: string): AddContactDraft {
  return (
    drafts.get(modalId) ?? { createMore: false, photo: null, values: { details: [], fullName: "" } }
  );
}

export function updateAddContactDraft(modalId: string, patch: Partial<AddContactDraft>): void {
  const current = drafts.get(modalId);
  if (!current) {
    return;
  }
  if (patch.photo !== undefined && current.photo) {
    URL.revokeObjectURL(current.photo.previewUrl);
  }
  drafts.set(modalId, { ...current, ...patch });
}

export function endAddContactDraft(modalId: string): void {
  updateAddContactDraft(modalId, { photo: null });
  drafts.delete(modalId);
}
