import { ADA, CHANNELS, createParts, EDIT_TILE, NOTE } from "../person/parts.mjs";

const UPLOAD = ["Upload", "Upload photo"];
const UPLOAD_NEW = ["Upload", "Upload new photo"];
const ADJUST = ["Crop", "Adjust photo"];
const REMOVE = ["Trash", "Remove photo", "danger"];

const box = (name, ...parts) => `<div class="photo-${name}">${parts.join("")}</div>`;

/** The parts that only the photo board has. The page behind is the one of the person board. */
function createPhotoParts(kit) {
  const person = createParts(kit);

  /** `state`: `photo`, `new` (after a new crop) or `initials`. */
  const face = ({ hasBadge, size, state = "photo" }) => {
    const badge = hasBadge
      ? `<span class="photo-badge">${kit.icon("Camera", { size: 18 })}</span>`
      : "";
    const text = state === "initials" ? ADA.initials : "";
    return `<span class="photo-face" data-state="${state}" style="--face:${size}px"><i>${text}</i>${badge}</span>`;
  };

  const page = (state) => [
    kit.topBar({ hasBack: true, title: "" }),
    kit.content(
      {},
      box(
        "identity",
        face({ hasBadge: true, size: 96, state }),
        `<h4>${ADA.name}</h4><p>${ADA.headline}</p><p>${ADA.location}</p>`,
        person.channels([...CHANNELS, EDIT_TILE]),
      ),
      person.keepInTouch({ status: "Quarterly · Next due: Feb 18, 2027" }),
      person.notes(NOTE),
    ),
    person.personBar,
  ];

  const myself = [
    kit.topBar({ title: "Myself" }),
    kit.content(
      {},
      box(
        "identity",
        face({ hasBadge: true, size: 96 }),
        `<h4>${ADA.name}</h4><p>${ADA.headline}</p><p>${ADA.location}</p>`,
        person.channels([...CHANNELS, EDIT_TILE]),
      ),
      person.notes("Send the notes on the engine to the printer."),
    ),
    person.bar("Share", "Id", "BrandLinkedin", "Dots"),
  ];

  /** One card per group, as `PhoneActionSheet` does. */
  const actions = (...groups) =>
    groups.map((group) => kit.card(box("actions", person.actionList(...group)))).join("");

  /** The cropper: the photo moves behind a fixed circle. `zoom` is the place of the thumb, 0 to 100. */
  const cropper = ({ isLocked, zoom = 30 } = {}) =>
    box(
      "cropper",
      `<div class="photo-viewport"${isLocked ? " data-locked" : ""}><i></i></div>`,
      box(
        "controls",
        kit.icon("ZoomOut", { size: 22 }),
        `<span class="photo-slider" style="--zoom:${zoom}%"><i></i></span>`,
        kit.icon("ZoomIn", { size: 22 }),
        `<span class="photo-rotate">${kit.icon("RotateClockwise2", { size: 22 })}</span>`,
      ),
    );

  const preview = (state) => box("preview", face({ size: 144, state }));
  const inlineError = (text) => box("error", kit.icon("AlertCircle", { size: 22 }), text);

  return { actions, cropper, face, inlineError, myself, page, person, preview };
}

export { ADJUST, box, createPhotoParts, REMOVE, UPLOAD, UPLOAD_NEW };
