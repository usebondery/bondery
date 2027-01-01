/** The screens around the create form: the page behind, the sheet, the dialog and the messages. */
import { ADA, CHANNELS, EDIT_TILE } from "../person/parts.mjs";
import { createPhotoParts } from "../photo/parts.mjs";
import { box, createFields, EN } from "./fields.mjs";

const FACE_SIZE = 42;

const PEOPLE = [
  ["CB", "Charles Babbage", "Inventor"],
  ["MS", "Mary Somerville", "Mathematician"],
  ["AM", "Augustus De Morgan", "Logician"],
  ["MF", "Michael Faraday", "Physicist"],
];
const NUMBER_ROWS = [
  ["1", "2", "3"],
  ["4", "5", "6"],
  ["7", "8", "9"],
  ["+", "0", "⌫"],
];
function createPersonParts(kit) {
  const photo = createPhotoParts(kit);

  const people = [
    kit.topBar({ title: "People" }),
    kit.content(
      {},
      kit.card(
        ...PEOPLE.map(([initials, title, text]) =>
          kit.listRow({ leading: photo.person.face(initials, FACE_SIZE), text, title }),
        ),
      ),
    ),
  ];

  const createMore = (isOn, text = EN) =>
    `<div class="create-more"${isOn ? " data-on" : ""}><i></i>${text.createMore}</div>`;
  const footer = ({ hasSwitch = true, isDisabled, isLoading, isOn, text = EN } = {}) =>
    box(
      "footer",
      hasSwitch ? createMore(isOn, text) : "",
      kit.buttonStack(
        { align: "center" },
        { icon: "UserPlus", isDisabled, isLoading, label: text.add, tone: "primary" },
      ),
    );

  const inlineError = (text) => box("problem", kit.icon("AlertCircle", { size: 22 }), text);
  const sheet = (...content) => kit.modal({ icon: "UserPlus", title: EN.title }, ...content);
  /** Puts the next sheet on top of the keyboard. Add `kit.keyboard()` after the sheet. */
  const overKeys = '<div class="create-over-keys"></div>';
  const keyRow = (keys) =>
    ["<div>", ...keys.map((key) => `<span>${key}</span>`), "</div>"].join("");
  const numberKeys = `<div class="wf-keyboard create-number-keys">${NUMBER_ROWS.map(keyRow).join("")}</div>`;
  /** The person page right after the create, with only what the form asked for. */
  const newPerson = [
    kit.topBar({ hasBack: true, title: "" }),
    kit.content(
      {},
      `<div class="photo-identity">${photo.face({ hasBadge: true, size: 96, state: "initials" })}<h4>${ADA.name}</h4>${photo.person.channels([...CHANNELS.slice(0, 2), EDIT_TILE])}</div>`,
      photo.person.keepInTouch({ last: "", status: "Choose how often" }),
      photo.person.head("Notes", "Add a note"),
    ),
    photo.person.personBar,
  ];
  const dialog = (...content) =>
    box(
      "dialog",
      `<div class="wf-modal-title">${kit.icon("UserPlus", { size: 24 })}${EN.title}${kit.icon("X", { size: 24 })}</div>`,
      ...content,
    );
  const dialogFooter = (options) =>
    box(
      "dialog-footer",
      createMore(false),
      kit.button({ label: "Cancel" }),
      kit.button({ icon: "UserPlus", label: EN.add, tone: "primary", ...options }),
    );
  const added = (name) =>
    `<div class="wf-toast create-added"><span class="wf-toast-icon">${kit.icon("Check", { size: 18 })}</span><div><b>${name} added</b><u>View person</u></div>${kit.icon("X", { size: 16 })}</div>`;

  return {
    ...createFields(kit),
    added,
    createMore,
    dialog,
    dialogFooter,
    footer,
    inlineError,
    newPerson,
    numberKeys,
    overKeys,
    people,
    photo,
    sheet,
  };
}

export { createPersonParts };
