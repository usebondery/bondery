function desktop(kit, parts) {
  const { addRow, dialog, dialogFooter, email, link, nameRow, phone } = parts;
  const crop = (options, ...content) =>
    kit.phone({ isFit: true, width: 520, ...options }, dialog(...content));
  return kit.section(
    "6. Desktop: the same form as a dialog",
    "Same fields, same order. Cancel stays, because a dialog has the room.",
    kit.row(
      crop(
        { note: "Type a name and press Enter. Nothing got slower.", title: "Dialog" },
        nameRow({ isFocused: true, value: "" }),
        addRow(),
        dialogFooter({ isDisabled: true }),
      ),
      crop(
        {
          note: "Tab goes from the name to the buttons. A new field takes the focus.",
          title: "With details",
        },
        nameRow({ photoState: "photo" }),
        phone(),
        email(),
        link({ icon: "BrandLinkedin", value: "ada-lovelace" }),
        addRow(),
        dialogFooter(),
      ),
    ),
    kit.bullets(
      "<b>One Link button, not six.</b> It covers LinkedIn, Instagram, Facebook, WhatsApp, Signal and websites.",
      "<b>No type to choose.</b> Mobile, home or work can wait for the person page.",
      "<b>Log interaction opens the same form</b>, without Create more, because it needs one person back.",
    ),
  );
}

export const desktopSections = [desktop];
