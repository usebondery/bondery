import { box, DE, hint } from "./fields.mjs";

function compare(kit, parts) {
  const { addRow, createMore, footer, nameRow, overKeys, people, sheet } = parts;
  return kit.section(
    "1. Phone: the first look",
    "Still one field to fill in. Everything else is one tap away, and none of it is in the way.",
    kit.row(
      kit.phone(
        {
          note: "One extra field, always open, for one network. No photo, phone or email.",
          title: "Today",
        },
        ...people,
        overKeys,
        sheet(
          kit.field({
            isFocused: true,
            label: "Full name <em>*</em>",
            value: hint("Grace Hopper"),
          }),
          kit.field({
            label: "LinkedIn",
            value: `${kit.icon("BrandLinkedin")}${hint("linkedin.com/in/username or just…")}`,
          }),
          box(
            "footer",
            createMore(false),
            kit.buttonStack(
              { align: "center" },
              { icon: "UserPlus", isDisabled: true, label: "Add to Bondery", tone: "primary" },
              { label: "Cancel" },
            ),
          ),
        ),
        kit.keyboard(),
      ),
      kit.phone(
        {
          note: "The name is ready to type. The photo sits beside it, so it costs no height.",
          title: "Proposed",
        },
        ...people,
        overKeys,
        sheet(nameRow({ isFocused: true, value: "" }), addRow(), footer({ isDisabled: true })),
        kit.keyboard(),
      ),
      kit.phone(
        {
          note: "A name is enough. The initials appear while you type.",
          title: "Only a name",
        },
        ...people,
        overKeys,
        sheet(nameRow({ isFocused: true }), addRow(), footer()),
        kit.keyboard(),
      ),
    ),
  );
}

function details(kit, parts) {
  const { addRow, email, footer, link, nameRow, numberKeys, overKeys } = parts;
  const { people, phone, photo, sheet } = parts;
  return kit.section(
    "2. Phone: add a detail",
    "A tap opens one field above the buttons, and its button goes away. The sheet grows upward, so the buttons stay under your thumb.",
    kit.row(
      kit.phone(
        {
          note: "The field opens with the number keys. The country code is filled in.",
          title: "Tap Phone",
        },
        ...people,
        overKeys,
        sheet(
          nameRow({}),
          phone({ isFocused: true, value: "" }),
          addRow({ without: ["phone"] }),
          footer(),
        ),
        numberKeys,
      ),
      kit.phone(
        {
          note: "Paste any profile link. Bondery sees that it is Instagram and keeps the username.",
          title: "Tap Link and paste",
        },
        ...people,
        overKeys,
        sheet(nameRow({}), link({ isFocused: true }), addRow({ without: ["link"] }), footer()),
        kit.keyboard(),
      ),
      kit.phone(
        {
          note: "Only for a username without a link. WhatsApp and Signal ask for a number.",
          title: "Choose the network",
        },
        ...people,
        kit.modal(
          { icon: "Link", title: "Type of link" },
          photo.actions([
            ["BrandLinkedin", "LinkedIn"],
            ["BrandInstagram", "Instagram"],
            ["BrandFacebook", "Facebook"],
            ["BrandWhatsapp", "WhatsApp"],
            ["BrandSignal", "Signal"],
            ["World", "Website"],
          ]),
        ),
      ),
      kit.phone(
        {
          note: "One field of each kind. More go on the person page. With the keyboard open, the fields scroll and the button stays.",
          title: "All filled in",
        },
        ...people,
        sheet(nameRow({ photoState: "photo" }), phone(), email(), link(), footer()),
      ),
    ),
  );
}

function photos(kit, parts) {
  const { addRow, footer, nameRow, newPerson, people, photo, sheet } = parts;
  return kit.section(
    "3. Phone: add a photo",
    "A tap on the circle opens the phone's own picker. The rest is the sheet of the photo board.",
    kit.row(
      kit.phone(
        {
          note: "The same Fit step as on the person page. The name you typed is kept.",
          title: "Fit",
        },
        ...people,
        kit.modal(
          { icon: "Crop", title: "Fit the photo" },
          photo.cropper(),
          kit.buttonStack(
            { align: "center" },
            { label: "Use photo", tone: "primary" },
            { label: "Cancel" },
          ),
        ),
      ),
      kit.phone(
        {
          note: "Tap the photo again to replace, adjust or remove it.",
          title: "Back in the form",
        },
        ...people,
        sheet(nameRow({ photoState: "photo" }), addRow(), footer()),
      ),
      kit.phone(
        {
          note: "The person is saved first, so a bad photo never costs you the rest.",
          title: "Photo failed",
        },
        ...newPerson,
        kit.toast("Couldn't save the photo", "Ada Lovelace is added. Tap the photo to try again."),
      ),
    ),
  );
}

function states(kit, parts) {
  const { addRow, email, footer, inlineError, nameRow, people, sheet } = parts;
  return kit.section(
    "4. Phone: when it takes time or fails",
    "",
    kit.row(
      kit.phone(
        {
          note: "The message comes when you leave the field. An empty field is ignored.",
          title: "Not an email",
        },
        ...people,
        sheet(
          nameRow({}),
          email({ error: "Enter a full email, such as ada@example.com", value: "ada@example" }),
          addRow({ without: ["email"] }),
          footer({ isDisabled: true }),
        ),
      ),
      kit.phone(
        {
          note: "The fields lock and the X is gone until the save ends.",
          title: "Saving",
        },
        ...people,
        '<div class="photo-no-close"></div>',
        sheet(
          box("locked", nameRow({ photoState: "photo" }), email(), addRow({ without: ["email"] })),
          footer({ isLoading: true }),
        ),
      ),
      kit.phone(
        {
          note: "Everything you typed is still here. The reason is beside the button.",
          title: "Save failed",
        },
        ...people,
        sheet(
          nameRow({ photoState: "photo" }),
          email(),
          addRow({ without: ["email"] }),
          inlineError("Couldn't add Ada Lovelace. Check your connection and try again."),
          footer(),
        ),
      ),
    ),
  );
}

function extremes(kit, parts) {
  const { added, addRow, footer, link, nameRow, overKeys, people, phone, sheet } = parts;
  return kit.section(
    "5. Phone: create more, small and dark",
    "",
    kit.row(
      kit.phone(
        {
          note: "Name, photo and details are empty again. The switch stays on.",
          title: "Create more, after the first",
        },
        ...people,
        overKeys,
        sheet(
          nameRow({ isFocused: true, value: "" }),
          addRow(),
          footer({ isDisabled: true, isOn: true }),
        ),
        kit.keyboard(),
        added("Ada Lovelace"),
      ),
      kit.phone(
        {
          note: "The same sheet, in dark.",
          theme: "dark",
          title: "Dark theme",
        },
        ...people,
        sheet(
          nameRow({ photoState: "photo" }),
          phone(),
          link({ icon: "BrandLinkedin", value: "ada-lovelace" }),
          addRow({ without: ["phone", "link"] }),
          footer(),
        ),
      ),
      kit.phone(
        {
          note: "The longer labels still fit.",
          title: "320px, in German",
          width: 320,
        },
        ...people,
        kit.modal(
          { icon: "UserPlus", title: DE.title },
          nameRow({}),
          phone({ text: DE }),
          addRow({ text: DE, without: ["phone"] }),
          footer({ text: DE }),
        ),
      ),
    ),
  );
}

export const phoneSections = [compare, details, photos, states, extremes];
