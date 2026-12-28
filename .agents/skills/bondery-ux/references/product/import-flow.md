# Import flow (product)

LinkedIn, Instagram, vCard, and Bondery JSON imports — shared between **onboarding step 3** (LinkedIn/Instagram) and **Settings → Data management**.

---

## Entry points

| Surface              | Opener                                                                | Notes                                                                                         |
| -------------------- | --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Onboarding           | `StepImport` → `openLinkedInImportModal` / `openInstagramImportModal` | `showNavigationProgress: false`; `onAwaitingExport` completes onboarding with follow-up state |
| Settings             | Data management cards                                                 | Same modals; default navigation progress in modal                                             |
| Getting Started rail | Import task → Settings `#data-management`                             | User finishes import outside onboarding                                                       |

**Placement:** `DataManagementCard` sorts data by direction. A new integration goes in one group: **Sources** (continuous syncing or one-time imports), **Destinations** (one-time exports) or **Two-way connections** (MCP, CardDAV, API keys). Do not add it to **Apps**, which holds only apps to install.

vCard: `openVCardImportModal` — Settings **One-time imports** only (not onboarding cards). One tile per contacts app. See [Contacts file import](#contacts-file-import-vcard-and-csv).

Bondery JSON: `openBonderyImportModal` — Settings **One-time imports → Bondery JSON** and command palette only (not onboarding). Archive-level restore (no row picker).

---

## LinkedIn / Instagram modal pattern

Imperative openers in `settings/components/modals/open*ImportModal.tsx`. Body components:

- `LinkedInImportModal.tsx` / `InstagramImportModal.tsx`
- Shared steps: `ImportIntroStep`, `ImportZipUploadStep`, `ImportModalProcessingSteps`, preview + selection hooks

**Typical LinkedIn steps:** intro → instructions → upload → parse preview (select rows) → commit → finished.

**Blocking:** While parsing or committing — `useModalBlocking`, hide X, disable fields ([modals.md](../desktop/modals.md)).

**Finished step:** `ImportFinishedStep` stays inside the dialog and shows the imported rows. The primary action is **View contacts** (`common.actions.viewContacts`), which closes the dialog and opens `/app/people`. The secondary action is **Close** (`common.a11y.close`), which closes the dialog and keeps the current page. Do not navigate on its own, and do not show a success toast: the step is the confirmation. Onboarding passes `onSuccess`, so that path still closes and reports inline.

**Selection:** `useImportContactSelection` — searchable preview table, select all / deselect, load-more if paginated parse results.

**Commit:** Batched via `SOCIAL_IMPORT_COMMIT_BATCH_SIZE`; progress step during commit.

**Success colour:** The confirmation icon on the finished step and the onboarding result uses `green`, like the other success states. The theme has no success token.

**Success:** Stats `{ imported, updated, skipped }` — onboarding shows inline success; Settings keeps the dialog open on the finished step (imported rows, **View contacts**, **Close**).

---

## Contacts file import (vCard and CSV)

One modal (`VCardImportModal`) serves every contacts app. The sources are in `import/import-sources.ts`: Proton, Google Contacts, Outlook, Seznam, Samsung, Nextcloud, iPhone, and the generic vCard tile.

- **Detection decides what a file is, not the tile.** The dropzone `accept` map is the union of the file kinds of every source (`ALL_IMPORT_ACCEPT`, built from `IMPORT_SOURCES` in `import-file-kinds.ts`). Every tile accepts a `.csv` and a `.vcf`, and the map has no source argument. A new source with a new file kind widens it with no other change. Do not test for a source id inside the modal.
- **`fileKinds` is what a source exports.** It drives the export-steps copy and the tile wording only: `vcardUploadCopy` gives the `.vcf` title, "I have the file" label, select button, and upload step for a vCard-only source, and the `.csv or .vcf` wording when the source exports a CSV.
- **The invalid-file message is the same on every tile.** The dropzone takes every kind, so the message names every kind (`InvalidFileCsvOrVcf`, chosen from the union, not from the tile).
- **Export steps** describe the path a user can actually take. Outlook shows the CSV from Outlook on the web (`outlook.cloud.microsoft/people`, then Export contacts). Its description says a `.vcf` from classic Outlook works too. Outlook on the web writes English headings in every display language, so no step asks for a display language.
- **A step links to the web page where the export starts.** `ImportSourceUi.steps` is a list of `{ key, link?, values? }`. A step with `link` has the link text wrapped in `<exportLink>…</exportLink>` in every locale. `renderImportInstruction` turns the tag into an anchor (`TypedTrans`, `Anchor`, new tab). The tag is `exportLink`, not `link`, because `link` is an HTML void element and the i18n parser would drop the text inside it. One tag name serves every source, and the modal does not test a source id. Proton, Google Contacts, Outlook, Seznam, and iPhone link. Nextcloud, Samsung, and the generic tile have no web page to open, so they have no link. Wrap the text that is already in the locale string. Do not retranslate the sentence.
- **Quoted menu labels are values, not translated words.** Seznam shows its menu in Czech to every user, so the step passes `Všechny kontakty` and `Export kontaktů` as `{label}` values from `import-sources.ts`.
- **Invalid values are skipped.** The importer keeps the person and drops a phone number, email, or website that is not valid. Seznam does not validate what a user types, so junk such as a phone `22` occurs. A Seznam name is one field: the importer reads it with the full-name parser, and a one-word name becomes the first name.
- **Detection.** The API reports `detectedSource`. Outlook (vCard or CSV) is detected. Seznam and Nextcloud are not, because their files have no mark. The user starts from their tile. If detection finds another app, the modal switches the steps, the brand name, and the title, shows the "We detected a {app} export" note, and keeps the parsed contacts (`applyDetection`). It works in both directions: an Outlook CSV on the Google tile switches to Outlook, and a Google `.vcf` on the Outlook tile switches to Google. Back to upload after a switch still accepts both kinds.
- **Parse errors are typed codes with translated messages.** The parse route answers a file the user can fix with HTTP 400 and its own catalog code: `import_file_invalid` (a file that cannot be read, or no file), `import_csv_unrecognized` (a CSV that is not an Outlook export that Bondery can read; the text says to open People in Outlook on the web and click Export contacts), `import_file_kinds_mixed` (a vCard and a CSV in one request), and `import_row_limit_exceeded` (more than 20,000 CSV rows). An unexpected failure is a 500 `import_vcard_failed`, and its text never reaches the user. The modal shows every parse error through `getUserFacingError`, which reads `common.errors.api.{code}`. It never shows the server `message`. A new user-fixable file problem gets a new code and a translation, not a new message string.
- **The dropzone names why it refused a drop.** `dropzoneRejectionReason` reads the react-dropzone error codes. A file of the wrong type gets the invalid-file text (`InvalidFileCsvOrVcf`). A drop of several files gets `OneFileOnly`. A file over the limit gets `FileTooLarge`, with the limit from `IMPORT_MAX_FILE_MEGABYTES`, the same constant that sets the dropzone `maxSize`.
- **Commit sends `source`**, the active source after detection. The API puts the people in a group for that source: `Outlook`, `Seznam`, or the generic vCard group.

---

## Bondery JSON modal

Imperative opener: `openBonderyImportModal({ entryPoint })`. Size `lg` (same as Instagram/vCard).

**Steps:** intro (“How Bondery JSON import works”) → upload ZIP → client peek (`fflate`) → review file counts → `POST /me/import` → finished in the modal (count chips, **View contacts**, **Close**).

**Not used:** row picker, type checkboxes, `useImportContactSelection`, `ContactsTable` preview, LinkedIn/Instagram instructions, success toast.

**Blocking:** While checking or importing — `useModalBlocking`. Cancel remains available during check/import (abort).

**Copy:** additive only; contact avatars included when present; keep the current profile (profile photo is not replaced). Upload up to 100 MB; client abort 180s. Review/finished people chips exclude the exporter profile and do not show a separate avatar count.

---

## Awaiting export follow-up

When user starts import but has not uploaded an export file yet:

1. Modal calls `onAwaitingExport` → onboarding sets `importFollowupPlatform` + `importFollowupStatus: "awaiting_export"` via `finishOnboardingMutation`
2. Getting Started rail shows expanded hint on import task until `importCompletedAt` is set
3. Settings path: `useUpdateImportFollowupMutation` for same fields

Platforms: `linkedin` | `instagram` (`ImportFollowupPlatform` in `@bondery/schemas`).

---

## API / data

- Parse endpoints return preview rows (not DB mutations until commit)
- Commit returns counts; full contacts available via list sync / query invalidation on web
- Mobile: imports are **online-only** — not tier-1 sync ([sync-architecture.md](../../../bondery-api/references/sync-architecture.md))

---

## UX rules

| Rule                                          | Rationale                                                                              |
| --------------------------------------------- | -------------------------------------------------------------------------------------- |
| Opportunity framing on empty preview          | [empty-states.md](../common/empty-states.md) — explain duplicates / no selectable rows |
| No success toast when navigation shows result | [feedback-and-confirmations.md](../common/feedback-and-confirmations.md)               |
| Destructive bulk skip in preview              | Confirm when discarding large selections                                               |
| Sentence case, second person                  | [ux-writing.md](../common/ux-writing.md)                                               |

---

## Key files

| Area                   | Path                                                                                        |
| ---------------------- | ------------------------------------------------------------------------------------------- |
| Onboarding import step | `apps/webapp/src/app/(app)/app/(shell)/onboarding/components/StepImport.tsx`                |
| LinkedIn modal         | `apps/webapp/src/app/(app)/app/(shell)/settings/components/modals/LinkedInImportModal.tsx`  |
| Instagram modal        | `apps/webapp/src/app/(app)/app/(shell)/settings/components/modals/InstagramImportModal.tsx` |
| Getting Started state  | `apps/webapp/src/lib/home/gettingStartedItems.ts`                                           |
| Query hooks            | `lib/query/hooks/useImports.ts`, `useSettings.ts`                                           |
| Import sources         | `apps/webapp/src/app/(app)/app/(shell)/settings/components/import/import-sources.ts`        |
| File kinds and copy    | `.../settings/components/import/import-file-kinds.ts` and `vcard-import-copy.ts`            |
| Step links             | `.../settings/components/import/renderImportInstruction.tsx`                                |
| Bondery JSON modal     | `apps/webapp/src/app/(app)/app/(shell)/settings/components/modals/BonderyImportModal.tsx`   |

---

## Related

- [onboarding.md](./onboarding.md)
- [../common/lists-and-selection.md](../common/lists-and-selection.md) — preview table selection
- [../desktop/modals.md](../desktop/modals.md)
