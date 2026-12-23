# @bondery/vcard

Internal vCard parsing and serialization utilities for Bondery.

## Scope

- Parses vCard 2.1, 3.0, and 4.0 input.
- Serializes standards-compliant vCard 4.0 output.
- Preserves unknown X- and IANA properties in the raw document model.
- Normalizes common legacy mobile variants, including inline base64 media.
- Detects the contact app that produced an export (Proton, Google Contacts, Samsung, iPhone, classic Outlook). Seznam and Nextcloud are not auto-detected. See "Detection policy".
- Reads exports from Outlook (classic vCard 2.1, windows-1250 after decoding) and Seznam Email (vCard 4.0). Outlook also exports a CSV. The CSV reader lives in `apps/api`, not here.

## Public API

- `parseVCards(input)` parses one or more VCARD entities into raw and normalized models.
- `parseVCard(input)` parses a single VCARD entity.
- `detectVCardSource(parsed)` scores parsed cards against source profiles and returns `{ source, confidence }`. `source` is null when the file is mixed or unknown.
- `serializeVCard(card)` emits RFC 6350-compliant text/vcard output.
- `contactToVCard(contact)` maps a Bondery contact into a normalized vCard.
- `vCardToContactDraft(card)` maps a parsed vCard into a contact-shaped draft suitable for import flows. It repairs a staff-directory name with `repairDirectoryName` from `@bondery/helpers/name`: titles in the given slot and the full name in the family slot. It passes `hasTitleAffixes` (the `N` prefix or suffix is not empty), so a given name such as `Ma` in `N:Li;Ma;;;` stays. The repair is an import step. `parseDeviceCard` and the CardDAV projection never call it.
- `UNDETECTABLE_VCARD_SOURCE_IDS` lists the source ids the detector never returns: `other`, `nextcloud` and `seznam`. `DetectableVCardSourceId` is every other id.
- `VCARD_SOURCE_PROFILES` holds one profile for each detectable source. `UNDETECTED_VCARD_SOURCE_PROFILES` holds the profile of a source that has a fixture but is not detected (Seznam). The detector reads only the first.
- The quirks `charset-parameter` and `ms-outlook-properties` (a `CHARSET` parameter, an `X-MS-*` property) feed detection. Samsung also writes `CHARSET=UTF-8`, so it lists `charset-parameter` too.
- `attachMedia(card, property, attachment)` attaches PHOTO, LOGO, SOUND, or KEY values.
- `createDataUriAttachment(data, mediaType)` converts binary data into a data URI.

## Decoding

The parser takes text. Decode file bytes first with `decodeContactFileBytes` from `@bondery/helpers/contact-file`. A classic Outlook export is windows-1250 and names it in `CHARSET=`. Reading it as UTF-8 loses the characters. A file with no BOM, no valid UTF-8 and no `CHARSET=` (an ANSI CSV) needs the `fallbackCharset` option. See "Outlook CSV".

A quoted-printable value is decoded with the `CHARSET` parameter of its own property (UTF-8 when there is none or the label is unknown). `ADR;ENCODING=QUOTED-PRINTABLE;CHARSET=windows-1250:;;=D8=ED=E8ansk=E1` gives `Říčanská`.

## Dates

`BDAY` and `ANNIVERSARY` accept `YYYY-MM-DD`, the basic form `YYYYMMDD`, and a date-time (the time is dropped). A date with no year gets the placeholder year 1604 (ADR 0042). A date has no year when it is `--MM-DD` or `--MMDD`, when its year is 1604 (with or without `X-APPLE-OMIT-YEAR`), or when the property carries `X-APPLE-OMIT-YEAR`. The CardDAV reader and the file reader use the same function, `readVCardDate`. Both also read `itemN.X-ABDATE` with its `itemN.X-ABLabel` through `date-labels.ts`: a known label gives the type, and any other label becomes the note. The file reader keeps an exact repeat once. A value that is not a real calendar date is dropped. `X-ANDROID-CUSTOM` contact events use the same rules.

## Detection policy

- Auto-detected: Proton, Google Contacts, Samsung, iPhone (Apple) and classic Outlook. Proton and iPhone have a `PRODID`. The others do not. Google Contacts scores from `VERSION:2.1` alone. Samsung relies on quoted-printable text plus its custom `X-SAMSUNGADR` property. Outlook relies on its `X-MS-*` properties and the `CHARSET` parameter. A test runs the detector over every committed vCard fixture and states the expected source.
- Known edge: a Google 2.1 card whose only mark is `CHARSET=UTF-8` is not detected (`source: null`). `charset-parameter` is not in the Google profile, so the extra quirk drops its score below `DETECTION_THRESHOLD`. The fix is to count `charset-parameter` only for a charset other than UTF-8. Then any 2.1 card with a windows-125x charset and no `X-MS-*` property would detect as Outlook, so the fix is not applied. A test pins the current result.
- Not auto-detected: Seznam and Nextcloud. Their vCard 4.0 cards have no `PRODID` and no quirk. That card scores exactly `DETECTION_THRESHOLD` on `VERSION` alone, so a detection would label other apps as Seznam. The user picks the tile. The Seznam fixture must detect as `null`, never as another app.
- Outlook CSV is not a vCard. The API detects it from its header row.
- The type system holds this rule. `VCARD_SOURCE_PROFILES` is keyed by `DetectableVCardSourceId`, so a profile for an undetectable source does not compile there.

## CardDAV API

The CardDAV server keeps one projection per person. A projection holds the fields a device card shows. A device owns everything else, called the extras. The server stores both and renders vCard text from them.

- `projectCard(input)` maps a `CardDavPersonInput` to a `CardProjection`. The projection is canonical and version-neutral. Every list has one stable order.
- `CARD_FIELD_GROUPS`, `readFieldGroup(projection, group)` and `changedFieldGroups(a, b)` address the groups a three-way merge compares: `name`, `headline`, `phones`, `emails`, `addresses`, `websitesAndSocials`, `dates`, `photo`, `timezone`, `language`, and `categories`.
- `splitHeadline(headline)` and `joinHeadline(title, org)` map between a headline and title plus organization. "Title @ Org" and "Title @Org" both split into title and org. The join gives "Title @Org".
- `canonicalJson(projection, extras)` gives deterministic JSON with sorted keys.
- `projectionEtag(projection, extras, version)` gives a strong, quoted ETag: 27 characters of base64url SHA-256, then `-3` or `-4`.
- `serializeCardV3(projection, { uid, extras, photo? })` writes vCard 3.0 in the Apple dialect.
- `parseDeviceCard(text, { defaultCountry? })` reads a card from a device. It returns one of:
  - `{ kind: "person", uid, projection, extras, photo? }` for an individual card (vCard 2.1, 3.0 or 4.0).
  - `{ kind: "opaque", uid }` for a group card (`X-ADDRESSBOOKSERVER-KIND:group`, `KIND:group` or any other kind). The caller stores the raw text as it is.
  - `{ kind: "error", code, message }` with `code` one of `invalid_vcard`, `missing_uid` and `extras_too_large`. The caller answers `507` for `extras_too_large`.

### Card rules

- The projection leaves out notes, groups, location, keep-in-touch and LinkedIn history. `timezone` and `language` are projection fields. `categories` holds tag labels the server fills from tags. The reader does not take `CATEGORIES` from a device card.
- A date with year 1604 has no year. The writer gives it as `BDAY;X-APPLE-OMIT-YEAR=1604:1604-MM-DD`. Other dates are `itemN.X-ABDATE` with an `itemN.X-ABLabel`.
- A profile URL of LinkedIn, Instagram or Facebook becomes a social profile. Any other URL stays a website.
- WhatsApp and Signal are `IMPP` with `X-SERVICE-TYPE`. Other `IMPP` and `X-SOCIALPROFILE` values stay in the extras.
- The writer never emits `REV`. A revision would change the text of an unchanged card, and the card would not reach a fixed point.
- Same input gives the same bytes. `serializeCardV3(parse(serializeCardV3(p)).projection)` equals `serializeCardV3(p)`, after the caller puts `categories` back. The reader always clears them.
- Device cards carry data Bondery does not store. The extras keep it: every unmapped property with its group and parameters, and the `N` prefix and suffix. Extras never hold `VERSION`, `PRODID`, `REV`, `UID`, a mapped property or the label of a mapped property. Extras never override a mapped field. Serialized extras are at most 64 KB.
- The reader keeps the first `TITLE`, the first component of `ORG` and the first `N`. It drops the other values of these. It reads `FN` only when `N` has no name. Photos by URL are dropped. Only inline photos reach `photo`.
- The reader does not set `photoVersion`. The caller sets it after it stores the photo.
- A card with no name shows the first email or phone as `FN`. The reader gives that card no name. The caller applies the rule "first name is the first email" when it creates a person.

## Source formats

What each contact app writes. Detection profiles in `src/sources/` follow this section. Each fact has a tag:

- **[spec]** is from a vendor page.
- **[sample]** is from one real export. Add an anonymized fixture before you rely on it.
- **[unverified]** is from memory or a third party. Confirm it with a real export.

Never commit a raw export as a fixture. Anonymize it with `packages/tests/sample-data/anonymize.mjs`.

Notes are not imported yet, for any source. Bondery stores notes (`people.notes`), but the prepared contact that the import flow builds has no notes field. The Outlook CSV has a `Notes` column and the Seznam sample has a `NOTE`.

### Outlook (classic) vCard

- **[spec]** Classic Outlook has no "export vCard" command. The documented route is People → select contacts → Share → Forward Contact → As a Business Card. Outlook attaches a vCard to a new message, and the user saves the attachment ([Microsoft](https://support.microsoft.com/en-us/outlook/share-contacts-as-vcards)). The page does not say whether several contacts become one `.vcf` or several, so Bondery reads any number of cards per file.
- **[sample]** `VERSION:2.1`. No `PRODID`. CRLF line endings.
- **[sample]** Text properties carry a charset parameter, for example `N;LANGUAGE=cs;CHARSET=windows-1250:...`. The file bytes use that code page and are not UTF-8. Reading the file as UTF-8 loses these characters. `decodeContactFileBytes` decodes it with the declared charset.
- **[sample]** Outlook-only properties: `X-MS-OL-DEFAULT-POSTAL-ADDRESS`, `X-MS-CARDPICTURE;TYPE=JPEG;ENCODING=BASE64`, `X-MS-OL-DESIGN;CHARSET=utf-8` (XML card layout), `REV`.
- **[spec]** `X-MS-OL-DESIGN` is the electronic business card. It maps to `PidLidBusinessCardDisplayDefinition` in [MS-OXVCARD](https://learn.microsoft.com/en-us/openspecs/exchange_server_protocols/ms-oxvcard/aa6d012e-64b9-4e15-99b8-d40a11b1ae2d). Bondery ignores it.
- **[unverified]** `X-MS-CARDPICTURE` has no public definition. In the sample it is a JPEG of 39 × 148 px, which may be a card crop and not a portrait. Bondery ignores it and does not map it to an avatar. The parser keeps it in `customProperties`, and a blank line after the base64 block does not break the next property.
- **[unverified]** The property mapping table is in the MS-OXVCARD PDF, revision 9.0. The web pages do not include it.
- **[sample]** Name quirk. When a contact comes from a directory with academic titles, Outlook puts the titles in the given-name slot. The real given name stays inside the family-name slot: `N:Jan Novak;MSc;;Bc.;Ph.D.` with `FN:Bc. Jan Novak, MSc, Ph.D.`. The fix is `repairDirectoryName` in `@bondery/helpers/name`. The vCard import mapping and the Outlook CSV reader both call it. CardDAV does not.

### Proton Mail

- **[sample]** The export path, checked by hand in Proton Mail on the web: open `mail.proton.me`, click Contacts in the right panel, select all contacts, open the three dots menu, and choose "Export selection as .VCF". Proton saves a `.vcf` file. There is no Settings → Import/Export route for contacts.
- Proton cards have a `PRODID`, so the detector reads them. See "Detection policy".

### Outlook CSV

Not a vCard. The importer lives in `apps/api`. The facts are here so they stay next to the vCard ones.

- **[spec]** Classic Outlook: File → Open & Export → Import/Export → Export to a file → Comma Separated Values.
- **[spec]** New Outlook: People → Export contacts.
- **[sample]** Outlook on the web opens at `outlook.cloud.microsoft/people`. The export is People → Export contacts → All contacts → Export. Outlook saves `contacts.csv`. The old "Manage contacts" step is gone.
- **[spec]** The import header language must match the Outlook default language ([Microsoft](https://support.microsoft.com/office/bb796340-b58a-46c1-90c7-b549b8f3c5f8)).
- **[sample]** Header language is verified for Outlook on the web: a CSV from a Czech account has English headings, in every display language. The advice "switch the Outlook display language to English" is wrong there.
- **[unverified]** Header language for classic Outlook. Microsoft says the headings follow the display language. A file with translated headings is not read.
- **[sample]** A new-Outlook export has English headers, UTF-8 with a BOM, and CRLF line endings.
- **[sample]** A CSV from a Czech Outlook on the web has English headings and a UTF-8 BOM.
- **[sample]** 63 columns, in this order: `First Name, Middle Name, Last Name, Title, Suffix, Nickname, Given Yomi, Surname Yomi, E-mail Address, E-mail 2 Address, E-mail 3 Address, Home Phone, Home Phone 2, Business Phone, Business Phone 2, Mobile Phone, Car Phone, Other Phone, Primary Phone, Pager, Business Fax, Home Fax, Other Fax, Company Main Phone, Callback, Radio Phone, Telex, TTY/TDD Phone, IMAddress, Job Title, Department, Company, Office Location, Manager's Name, Assistant's Name, Assistant's Phone, Company Yomi, Business Street, Business City, Business State, Business Postal Code, Business Country/Region, Home Street, Home City, Home State, Home Postal Code, Home Country/Region, Other Street, Other City, Other State, Other Postal Code, Other Country/Region, Personal Web Page, Spouse, Schools, Hobby, Location, Web Page, Birthday, Anniversary, Notes`. There is no `Categories` column.
- **[sample]** Most cells are empty. `IMAddress` held an email address, not a chat handle.
- **[sample]** The name quirk above appears here too: `First Name` holds the titles and `Last Name` holds the full name.
- **[unverified]** Birthday and Anniversary format. Parse defensively and treat `0/0/00` as empty.
- **[unverified]** Older classic exports, and a CSV that a local Excel saved again, may use the system ANSI code page (windows-1250 on a Czech PC) with no BOM. A CSV has no `CHARSET=`, so the bytes alone cannot tell windows-1250 from windows-1252. `decodeContactFileBytes` takes a `fallbackCharset`. The API passes one chosen from the user's default country with `legacyCharsetForCountry`. That is a guess from the PC locale. It is wrong when the file came from a PC in another country, and the letters then look wrong. The docs tell the user to save the file as UTF-8 in that case.

### Seznam Email

- **[spec]** "Export kontaktů" creates a `.vcf` file from all or the selected contacts ([Seznam help](https://o-seznam.cz/napoveda/email/kontakty-a-skupiny/detail-a-uprava-kontaktu/)). Automatic contacts (našeptávání) cannot be exported.
- **[sample]** Entry point: `email.seznam.cz/?&c=abook` opens the "Všechny kontakty" page. "Export kontaktů" is on that page.
- **[spec]** The help pages do not name a CSV export, an import path, a vCard version, an encoding, or a file name.
- **[spec]** A contact holds a job title, a website, a postal address, a Skype contact, a note, and many emails, phones, Skype contacts and addresses.
- **[sample]** The file is `kontakty.vcf`. `VERSION:4.0`. No `PRODID`. CRLF line endings. No BOM. The file has no final newline after `END:VCARD`.
- **[sample]** Fields seen: `FN`, `N` with four parts, `URL`, `ORG`, `TITLE`, `NOTE`, `ADR` with an empty region, and `TEL` and `EMAIL` with no `TYPE` parameter.
- **[sample]** Several `TEL` and several `EMAIL` lines occur on one card, with no `TYPE`. A card with no address has no `ADR` line.
- **[sample]** Seznam has one name field. It splits the text on the last word into `N`: the last word is the family name and the rest is the given name. A one-word name gives `N:word;;;`.
- **[sample]** Seznam does not validate what a user types. Junk phone numbers (such as `22`) and junk websites (such as `web.`) occur in real exports.
- **[sample]** The sample does not show `TYPE` values, a photo, a birthday, the Skype field or groups.
- The import reads a Seznam name as one field with the full-name parser, not from the `N` split. A one-word name becomes the first name. The import drops phone numbers, emails and websites that are not valid.
- Detection risk. A 4.0 card with no `PRODID` and no quirk scores exactly `DETECTION_THRESHOLD`. Do not detect Seznam from `VERSION` alone.

## Notes

- Output is UTF-8 with CRLF line endings.
- `serializeVCard` always emits `VERSION:4.0` immediately after `BEGIN:VCARD`. `serializeCardV3` emits `VERSION:3.0`.
- Both serializers fold lines at 75 octets without splitting UTF-8 code points.
- `pnpm --filter @bondery/vcard run test` runs the unit tests.
