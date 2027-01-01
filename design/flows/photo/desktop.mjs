import { ADA } from "../person/parts.mjs";
import { ADJUST, box, REMOVE, UPLOAD_NEW } from "./parts.mjs";

const CANCEL = { label: "Cancel" };

function desktop(kit, parts) {
  const header = (face) =>
    box(
      "beside",
      face,
      `<div><h4>${ADA.name}</h4><p>${ADA.headline}</p><p>${ADA.location}</p></div>`,
    );
  const dialog = (icon, title, ...content) =>
    box(
      "dialog",
      `<div class="wf-modal-title">${kit.icon(icon, { size: 24 })}${title}${kit.icon("X", { size: 24 })}</div>`,
      ...content,
    );
  const footer = (action) => box("footer", kit.button(CANCEL), kit.button(action));
  const crop = (options, ...content) =>
    kit.phone({ isFit: true, width: 560, ...options }, ...content);

  return kit.section(
    "4. Desktop: the sheet becomes a menu and a dialog",
    "Same words, same order, same states. The menu opens at the photo.",
    kit.row(
      crop(
        { note: "A click on the photo. Enter and Space open it too.", title: "Menu" },
        header(parts.face({ hasBadge: true, size: 128 })),
        box(
          "menu",
          parts.person.actionList(UPLOAD_NEW, ADJUST),
          "<hr>",
          parts.person.actionList(REMOVE),
        ),
      ),
      crop(
        { note: "Drag, scroll or use the slider. Arrow keys move, + and - zoom.", title: "Fit" },
        dialog(
          "Crop",
          "Fit the photo",
          parts.cropper(),
          footer({ label: "Save photo", tone: "primary" }),
        ),
      ),
      crop(
        { note: "Drop a file on the photo and go straight to Fit.", title: "Drop a file" },
        header(
          `<span class="photo-drop">${parts.face({ size: 128 })}<span><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="48" pathLength="96"/></svg>${kit.icon("Upload", { size: 34 })}</span></span>`,
        ),
      ),
      crop(
        { note: "The same question as on a phone.", title: "Remove" },
        dialog(
          "Trash",
          "Remove photo?",
          "<p>The page shows initials instead. You can't undo this.</p>",
          footer({ label: "Remove", tone: "danger" }),
        ),
      ),
    ),
    kit.bullets(
      "<b>Two dialogs are gone.</b> Today you pass a drop area, then a preview that you cannot move. The picker opens at once, and Fit is the preview.",
      "<b>Three controls, not six.</b> Move, zoom and turn. Flip and Reset do not help a face fit in a circle.",
      "<b>The saved photo is a square.</b> The app draws the circle. Phones and exports that show a square then have no empty corners.",
      "<b>The photo is a real button</b> with a name, “Change photo of Ada Lovelace”, for the keyboard and for screen readers.",
    ),
  );
}

export const desktopSections = [desktop];
