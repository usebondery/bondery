/** What the sections share. */
import { box } from "../person/parts.mjs";

/** Heading and add button: below the heading on a phone, at its end on desktop. */
const phoneHead = (kit, title, action) =>
  `<b class="facts-title">${title}</b>${kit.buttonStack({ align: "center" }, { icon: "Plus", label: action, tone: "outline" })}`;
const phone = (kit, options, [title, action], ...body) =>
  kit.phone({ isFit: true, ...options }, box("group", phoneHead(kit, title, action), ...body));
const desktop = ({ kit, parts }, options, [title, action], ...body) =>
  kit.desktop(
    options,
    `<div class="facts-desk">${parts.head(title, action)}${body.join("")}</div>`,
  );
const grid = (columns, ...items) =>
  `<div class="facts-grid" style="--columns:${columns}">${items.join("")}</div>`;

export { desktop, grid, phone, phoneHead };
