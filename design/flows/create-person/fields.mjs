/** Sample data and the fields of the create form. */
import { ADA } from "../person/parts.mjs";

const EN = {
  add: "Add to Bondery",
  createMore: "Create more",
  email: "Email",
  link: "Link",
  name: "Full name",
  phone: "Phone",
  title: "Create person",
};
/** From the German catalog. Its labels are longer than the English ones. */
const DE = {
  add: "Zu Bondery hinzufügen",
  createMore: "Weitere erstellen",
  email: "E-Mail",
  link: "Link",
  name: "Vollständiger Name",
  phone: "Telefon",
  title: "Person erstellen",
};
const EMAIL = "ada@example.com";
const EXAMPLE_NAME = "e.g. Grace Hopper";

const box = (name, ...parts) => `<div class="create-${name}">${parts.join("")}</div>`;
const hint = (text) => `<span class="create-hint">${text}</span>`;
const caret = '<i class="create-caret"></i>';

function createFields(kit) {
  const typed = (value, isFocused) => `<span>${value}</span>${isFocused ? caret : ""}`;
  /** `state`: `empty`, `initials` or `photo`. Initials follow the name while the user types. */
  const face = (state, initials = ADA.initials) => {
    const inside = { empty: kit.icon("User", { size: 30 }), initials, photo: "" }[state];
    return `<span class="create-face" data-state="${state}"><i>${inside}</i><span>${kit.icon("Camera", { size: 15 })}</span></span>`;
  };

  const nameRow = ({ initials, isFocused, photoState = "initials", text = EN, value = ADA.name }) =>
    box(
      "name",
      face(value ? photoState : "empty", initials),
      kit.field({
        isFocused,
        label: `${text.name} <em>*</em>`,
        value: value ? typed(value, isFocused) : hint(EXAMPLE_NAME),
      }),
    );

  const remove = `<span class="create-remove">${kit.icon("X", { size: 20 })}</span>`;
  /** One detail. The X takes the field away again. `picker` stands in front of the value. */
  const detail = ({ error, example, isFocused, label, picker = "", value }) =>
    box(
      `detail${error ? " create-wrong" : ""}`,
      kit.field({
        isFocused,
        label,
        value: picker + (value ? typed(value, isFocused) : hint(example)) + remove,
      }),
      error ? `<p class="create-error">${error}</p>` : "",
    );
  const createPicker = (content) =>
    `<span class="create-lead">${content}${kit.icon("ChevronDown", { size: 16 })}</span>`;
  const phone = ({ text = EN, value = "20 7946 0018", ...options } = {}) =>
    detail({
      ...options,
      example: "Phone number",
      label: text.phone,
      picker: createPicker("+44"),
      value,
    });
  const email = ({ text = EN, value = EMAIL, ...options } = {}) =>
    detail({ ...options, example: "e.g. grace@example.com", label: text.email, value });
  const link = ({ icon = "BrandInstagram", text = EN, value = "ada.lovelace", ...options } = {}) =>
    detail({
      ...options,
      example: "Paste a link or type a username",
      label: text.link,
      picker: createPicker(kit.icon(icon, { size: 22 })),
      value,
    });

  const addRow = (text = EN) =>
    box(
      "add",
      ...[text.phone, text.email, text.link].map(
        (label) => `<span>${kit.icon("Plus", { size: 18 })}${label}</span>`,
      ),
    );

  return { addRow, email, link, nameRow, phone };
}

export { box, createFields, DE, EN, hint };
