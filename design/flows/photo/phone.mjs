import { ADJUST, box, REMOVE, UPLOAD, UPLOAD_NEW } from "./parts.mjs";

const PHOTO_TITLE = { icon: "Photo", title: "Photo" };
const FIT_TITLE = { icon: "Crop", title: "Fit your photo" };
const SAVE = { label: "Save photo", tone: "primary" };
const CANCEL = { label: "Cancel" };

const flowStep = (text) => `<span>${text}</span>`;
const path = (name, ...steps) => `<p><b>${name}</b>${steps.map(flowStep).join("<i>→</i>")}</p>`;

function flowMap(kit) {
  return kit.section(
    "The flow",
    "Every path starts with a tap on the photo.",
    box(
      "flow",
      path("Upload", "Tap the photo", "Upload", "Phone's own picker", "Fit in the circle", "Save"),
      path("Adjust", "Tap the photo", "Adjust", "Fit in the circle", "Save"),
      path("Remove", "Tap the photo", "Remove", "Confirm", "Initials"),
    ),
  );
}

function phoneUpload(kit, parts) {
  return kit.section(
    "1. Phone: change the photo",
    "One sheet for the choice and one for the fit. The picker between them belongs to the phone.",
    kit.row(
      kit.phone(
        {
          isScrollable: true,
          note: "The camera badge says that the photo can change. Today nothing does.",
          title: "Tap the photo",
        },
        ...parts.page("photo"),
      ),
      kit.phone(
        {
          isScrollable: true,
          note: "Remove has its own card, away from the thumb's first target.",
          title: "Choose",
        },
        ...parts.page("photo"),
        kit.modal(
          PHOTO_TITLE,
          parts.preview("photo"),
          parts.actions([UPLOAD_NEW, ADJUST], [REMOVE]),
        ),
      ),
      kit.phone(
        {
          isScrollable: true,
          note: "Drag to move, pinch or slide to zoom. The circle is what others see.",
          title: "Fit",
        },
        ...parts.page("photo"),
        kit.modal(FIT_TITLE, parts.cropper(), kit.buttonStack({ align: "center" }, SAVE, CANCEL)),
      ),
      kit.phone(
        {
          isScrollable: true,
          note: "The new photo is the confirmation. No notification.",
          title: "Saved",
        },
        ...parts.page("new"),
      ),
    ),
  );
}

function phoneRemove(kit, parts) {
  return kit.section(
    "2. Phone: remove the photo",
    "A removed photo cannot come back, so the same sheet asks once.",
    kit.row(
      kit.phone(
        {
          isScrollable: true,
          note: "Replaces the content of the sheet. Cancel goes back to the choices.",
          title: "Confirm",
        },
        ...parts.page("photo"),
        kit.modal(
          { icon: "Trash", title: "Remove photo?" },
          parts.preview("photo"),
          "<p>The page shows initials instead. You can't undo this.</p>",
          kit.buttonStack(
            { align: "center" },
            { icon: "Trash", label: "Remove", tone: "danger" },
            CANCEL,
          ),
        ),
      ),
      kit.phone(
        { isScrollable: true, note: "Initials return at once.", title: "Removed" },
        ...parts.page("initials"),
      ),
      kit.phone(
        {
          isScrollable: true,
          note: "Only what is possible. No grey Adjust or Remove.",
          title: "Choose, without a photo",
        },
        ...parts.page("initials"),
        kit.modal(PHOTO_TITLE, parts.preview("initials"), parts.actions([UPLOAD])),
      ),
    ),
  );
}

function phoneStates(kit, parts) {
  return kit.section(
    "3. Phone: when it takes time or fails",
    "The fit is never lost. A failed save keeps the photo, the position and the zoom.",
    kit.row(
      kit.phone(
        {
          isScrollable: true,
          note: "The photo locks and the X is gone until the save ends.",
          title: "Saving",
        },
        ...parts.page("photo"),
        '<div class="photo-no-close"></div>',
        kit.modal(
          FIT_TITLE,
          parts.cropper({ isLocked: true }),
          kit.buttonStack(
            { align: "center" },
            { icon: "Photo", isLoading: true, label: "Saving…", tone: "primary" },
            { isDisabled: true, label: "Cancel" },
          ),
        ),
      ),
      kit.phone(
        {
          isScrollable: true,
          note: "The reason is beside the button that tries again.",
          title: "Save failed",
        },
        ...parts.page("photo"),
        kit.modal(
          FIT_TITLE,
          parts.cropper(),
          parts.inlineError("Couldn't save the photo. Check your connection and try again."),
          kit.buttonStack({ align: "center" }, { label: "Try again", tone: "primary" }, CANCEL),
        ),
      ),
      kit.phone(
        {
          isScrollable: true,
          note: "The sheet stays, so another file is one tap away.",
          title: "File does not open",
        },
        ...parts.page("photo"),
        kit.modal(
          PHOTO_TITLE,
          parts.preview("photo"),
          parts.inlineError("Couldn't open this file. Choose a JPEG, PNG, GIF or WebP image."),
          parts.actions([UPLOAD_NEW, ADJUST], [REMOVE]),
        ),
      ),
      kit.phone(
        {
          isScrollable: true,
          note: "Settings links here, so your photo has one place to change.",
          title: "Your own photo, on Myself",
        },
        ...parts.myself,
      ),
      kit.phone(
        { isScrollable: true, note: "The same sheet.", theme: "dark", title: "Dark theme" },
        ...parts.page("photo"),
        kit.modal(FIT_TITLE, parts.cropper(), kit.buttonStack({ align: "center" }, SAVE, CANCEL)),
      ),
      kit.phone(
        {
          isScrollable: true,
          note: "The circle gets smaller. The buttons stay in view.",
          title: "320px",
          width: 320,
        },
        ...parts.page("photo"),
        kit.modal(FIT_TITLE, parts.cropper(), kit.buttonStack({ align: "center" }, SAVE, CANCEL)),
      ),
    ),
  );
}

export const phoneSections = [flowMap, phoneUpload, phoneRemove, phoneStates];
