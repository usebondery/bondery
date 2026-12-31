import { readFileSync } from "node:fs";
import { drawStory } from "./story.mjs";

const BRANDS_DIR = new URL("../../../packages/branding/src/assets/brands/", import.meta.url);
/** Apps that show Bondery contacts. The two in the middle of the list are next to Bondery. */
const APPS = ["samsung", "ios-contacts", "google-contacts", "thunderbird"];
const PEOPLE = ["first", "second", "third"];
const OLD_NUMBER = "020 7946 0142";
const NEW_NUMBER = "020 7946 0815";

function appMark(name, className) {
  const svg = readFileSync(new URL(`${name}.svg`, BRANDS_DIR)).toString("base64");
  return `<img class="${className}" alt="" src="data:image/svg+xml;base64,${svg}">`;
}

/**
 * A: Bondery and a phone with a dot that travels between them, both ways. It has the nodes and the
 * line of `ExtensionLinkedInAnimation`. The contact that changed is purple.
 */
function syncLine(isLive) {
  const rows = PEOPLE.map((name) => `<span data-person="${name}"><i></i><b></b></span>`);
  return `<div class="carddav-visual"${isLive ? " data-live" : ""}>
    <span class="carddav-node"><i></i></span>
    <span class="carddav-line"><i></i></span>
    <span class="carddav-phone">${rows.join("")}</span>
  </div>`;
}

/** B: the same contact in Bondery and on the phone. The new number appears on one, then the other. */
function twinCards(isLive) {
  const card = (side, mark, place) => `<div class="carddav-card" data-side="${side}">
    <small>${mark}${place}</small>
    <span class="carddav-face">AL</span>
    <strong>Ada Lovelace</strong>
    <span class="carddav-number"><i>${OLD_NUMBER}</i><em>${NEW_NUMBER}</em></span>
  </div>`;
  const bondery = '<span class="carddav-mark"></span>';
  const contacts = appMark("ios-contacts", "carddav-mark");
  return `<div class="carddav-twins"${isLive ? " data-live" : ""}>${card("bondery", bondery, "Bondery")}${card("phone", contacts, "Phone")}</div>`;
}

/** C: the phone rings and shows the name. The lower part of the phone is outside the picture. */
function incomingCall(kit, isLive) {
  return `<div class="carddav-stage"${isLive ? " data-live" : ""}><div class="carddav-call">
    <span class="carddav-face">AL</span>
    <strong>Ada Lovelace</strong>
    <small>Incoming call</small>
    <span class="carddav-answer"><i data-call="decline">${kit.icon("PhoneFilled", { size: 18 })}</i><i data-call="accept">${kit.icon("PhoneFilled", { size: 18 })}</i></span>
  </div></div>`;
}

/** D: Bondery between the contacts apps that it works with. They move out from behind it once. */
function appRow(isLive) {
  const marks = APPS.map((name) => appMark(name, "carddav-app"));
  const bondery = '<span class="carddav-node"><i></i></span>';
  const row = [...marks.slice(0, 2), bondery, ...marks.slice(2)].join("");
  return `<div class="carddav-apps"${isLive ? " data-live" : ""}>${row}</div>`;
}

/** `step` is a step of the story in E. `live` moves the picture, in each idea. */
export function drawVisual(kit, variant, step) {
  const isLive = step === "live";
  return {
    A: () => syncLine(isLive),
    B: () => twinCards(isLive),
    C: () => incomingCall(kit, isLive),
    D: () => appRow(isLive),
    E: () => drawStory(kit, appRow(false), step ?? "call"),
  }[variant]();
}
