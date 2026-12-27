/**
 * Merge API error catalog into common.json errors.api for every UI locale.
 *
 * Usage: node packages/translations/scripts/generate-api-error-translations.mjs
 */

import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { API_ERROR_CODE_ENTRIES } from "@bondery/schemas/errors";
import localeCatalog from "@bondery/schemas/locale/supported-locales.json" with { type: "json" };

const __dirname = dirname(fileURLToPath(import.meta.url));
const localesRoot = join(__dirname, "..", "src", "locales");
const locales = localeCatalog.supported.map((entry) => entry.code);

function userFacingMessage(code, template, locale, existing) {
  const messages = {
    cs: {
      auth_required: "Pro pokračování se prosím přihlaste.",
      bridge_device_required: "Před synchronizací zaregistrujte tento počítač.",
      bridge_device_signed_out: "Tento počítač byl odhlášen z Bondery.",
      bridge_run_not_found: "Tento běh synchronizace se nepodařilo najít.",
      bridge_run_not_running: "Tento běh synchronizace už skončil.",
      bridge_run_too_soon: "Synchronizace už proběhla. Další může začít později.",
      conflict: "Tato akce je v konfliktu s existujícími daty.",
      contact_not_found: "Tento kontakt se nepodařilo najít.",
      export_failed_to_generate: "Váš export se nepodařilo vytvořit. Zkuste to znovu.",
      import_bondery_failed: "Váš import se nepodařilo dokončit. Zkuste to znovu.",
      import_bondery_invalid:
        "Toto není platný export z Bondery. Stáhněte ho v Nastavení a zkuste to znovu.",
      internal_server_error: "Něco se pokazilo na naší straně. Zkuste to prosím znovu.",
      not_found: "Požadovanou položku se nepodařilo najít.",
      rate_limit_exceeded: "To děláte příliš často. Chvíli počkejte a zkuste to znovu.",
      service_unavailable: "Služba je dočasně nedostupná. Zkuste to prosím později.",
      session_not_fresh:
        "Tato akce potřebuje nedávné potvrzení. Potvrďte, že jste to vy, a zkuste to znovu.",
      sync_conflict: "Tento kontakt byl upraven na jiném zařízení. Obnovte data a zkuste to znovu.",
      validation_error: "Některé zadané údaje nejsou platné.",
    },
    de: {
      auth_required: "Bitte melden Sie sich an, um fortzufahren.",
      bridge_device_required:
        "Registrieren Sie diesen Computer, bevor die Synchronisierung startet.",
      bridge_device_signed_out: "Dieser Computer wurde von Bondery abgemeldet.",
      bridge_run_not_found: "Dieser Synchronisierungslauf wurde nicht gefunden.",
      bridge_run_not_running: "Dieser Synchronisierungslauf ist bereits beendet.",
      bridge_run_too_soon: "Eine Synchronisierung lief bereits. Die nächste kann später starten.",
      conflict: "Diese Aktion steht im Konflikt mit vorhandenen Daten.",
      contact_not_found: "Dieser Kontakt wurde nicht gefunden.",
      export_failed_to_generate: "Dein Export wurde nicht erstellt. Versuche es erneut.",
      import_bondery_failed: "Dein Import wurde nicht abgeschlossen. Versuche es erneut.",
      import_bondery_invalid:
        "Das ist kein gültiger Bondery-Export. Lade ihn in den Einstellungen herunter und versuche es erneut.",
      internal_server_error: "Bei uns ist etwas schiefgelaufen. Bitte versuchen Sie es erneut.",
      not_found: "Der angeforderte Eintrag wurde nicht gefunden.",
      rate_limit_exceeded:
        "Das haben Sie zu oft versucht. Bitte warten Sie kurz und versuchen Sie es erneut.",
      service_unavailable:
        "Der Dienst ist vorübergehend nicht verfügbar. Bitte versuchen Sie es später erneut.",
      session_not_fresh:
        "Diese Aktion braucht eine aktuelle Bestätigung. Bestätige, dass du es bist, und versuch es dann nochmal.",
      sync_conflict:
        "Dieser Kontakt wurde auf einem anderen Gerät aktualisiert. Aktualisieren Sie die Daten und versuchen Sie es erneut.",
      validation_error: "Einige der eingegebenen Angaben sind ungültig.",
    },
    en: {
      auth_required: "Please sign in to continue.",
      bridge_device_required: "Register this computer before syncing.",
      bridge_device_signed_out: "This computer was signed out of Bondery.",
      bridge_run_not_found: "This sync run could not be found.",
      bridge_run_not_running: "This sync run is already finished.",
      bridge_run_too_soon: "A sync already ran. The next one can start later.",
      conflict: "That action conflicts with existing data.",
      contact_not_found: "This contact could not be found.",
      export_failed_to_generate: "Your export wasn't created. Try again.",
      import_bondery_failed: "Your import didn't finish. Try again.",
      import_bondery_invalid:
        "This isn't a valid Bondery export. Download one from Settings, then try again.",
      internal_server_error: "Something went wrong on our end. Please try again.",
      not_found: "We couldn't find what you're looking for.",
      rate_limit_exceeded: "You're doing that too often. Please wait a moment and try again.",
      service_unavailable: "The service is temporarily unavailable. Please try again shortly.",
      session_not_fresh:
        "This action needs a recent confirmation. Confirm it's you, then try again.",
      sync_conflict: "This contact was updated on another device. Refresh and try again.",
      validation_error: "Some of the information you entered isn't valid.",
    },
  };

  if (messages[locale]?.[code]) {
    return messages[locale][code];
  }

  if (typeof existing === "string" && existing.trim().length > 0) {
    return existing;
  }

  const fallback = template.replace(/\b\w/gu, (c) => c.toLowerCase());
  return `${fallback.charAt(0).toUpperCase()}${fallback.slice(1)}.`;
}

for (const locale of locales) {
  const path = join(localesRoot, locale, "common.json");
  const json = JSON.parse(readFileSync(path, "utf8"));
  json.errors ??= {};
  json.errors.api ??= {};

  for (const [code, definition] of Object.entries(API_ERROR_CODE_ENTRIES)) {
    json.errors.api[code] = userFacingMessage(
      code,
      definition.messageTemplate,
      locale,
      json.errors.api[code],
    );
  }

  json.errors.api = Object.fromEntries(
    Object.entries(json.errors.api).sort(([left], [right]) => left.localeCompare(right)),
  );

  writeFileSync(path, `${JSON.stringify(json, null, 2)}\n`, "utf8");
  console.log(`updated ${path} (${Object.keys(json.errors.api).length} api error keys)`);
}
