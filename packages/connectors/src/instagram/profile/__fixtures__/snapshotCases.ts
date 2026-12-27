/**
 * Synthetic Instagram pages and network meta. Every name, handle and address is invented.
 * `snapshot.baseline.json` holds what the extension's `getInstagramSnapshot` returned for each case
 * before it moved into this package. It was recorded from that function, not written by hand.
 */
import type { NetworkMetaPayload } from "#instagram/profile/networkMeta.js";

const NAME_CLASSES =
  "x1lliihq x1plvlek xryxfnj x1n2onr6 xyejjpt x15dsfln x193iq5w xeuugli x1fj9vlw x13faqbe x1vvkbs x1s928wv xhkezso x1gmr53x x1cpjm7i x1fgarty x1943h6x x1i0vuye xvs91rp xo1l8bm x5n08af x10wh9bi xpm28yp x8viiok x1o7cslx";

interface SnapshotCase {
  /** The page has a bio the old snapshot ignored, so the unified reader now returns it as notes. */
  domBio?: string;
  html: string;
  meta: NetworkMetaPayload | null;
  name: string;
  username: string;
}

interface PageOptions {
  bio?: string;
  name?: string;
  photo?: string;
  user: string;
}

function page(options: PageOptions): string {
  return `<html><body><header><section>
${options.name ? `<span class="${NAME_CLASSES}">${options.name}</span>` : ""}
${options.photo ? `<img alt="${options.user}'s profile picture" src="${options.photo}">` : ""}
${options.bio ? `<div dir="auto"><span>${options.bio}</span></div>` : ""}
</section></header></body></html>`;
}

function meta(overrides: Partial<NetworkMetaPayload> = {}): NetworkMetaPayload {
  return {
    addressStreet: "",
    category: "",
    cityName: "",
    description: "",
    displayName: "",
    photoUrl: "",
    username: "mira.example",
    zip: "",
    ...overrides,
  };
}

const snapshotCases: SnapshotCase[] = [
  {
    html: page({
      bio: "dom bio",
      name: "DOM Name",
      photo: "https://img.example/dom.jpg",
      user: "mira.example",
    }),
    meta: meta({
      addressStreet: "1 Test St",
      category: "Bakery",
      cityName: "Exampleville",
      description: "meta bio",
      displayName: "Mira Example",
      photoUrl: "https://img.example/meta.jpg",
      zip: "12345",
    }),
    name: "meta-and-dom",
    username: "mira.example",
  },
  {
    domBio: "dom bio",
    html: page({
      bio: "dom bio",
      name: "Mira Dom Example",
      photo: "https://img.example/dom.jpg",
      user: "mira.example",
    }),
    meta: null,
    name: "dom-only",
    username: "mira.example",
  },
  {
    html: page({ user: "mira.example" }),
    meta: meta({
      category: "Personal blog",
      description: "meta bio",
      displayName: "Mira Example",
      photoUrl: "https://img.example/meta.jpg",
    }),
    name: "meta-only",
    username: "mira.example",
  },
  {
    html: page({
      name: "Mira Dom Example",
      photo: "https://img.example/dom.jpg",
      user: "mira.example",
    }),
    meta: meta({
      description: "x",
      displayName: "Someone Else",
      photoUrl: "https://img.example/x.jpg",
      username: "someone.else",
    }),
    name: "meta-other-user",
    username: "mira.example",
  },
  {
    html: page({ name: "Mira Dom", photo: "https://img.example/dom.jpg", user: "mira.example" }),
    meta: meta(),
    name: "meta-empty-fields",
    username: "mira.example",
  },
  { html: page({ user: "mira.example" }), meta: null, name: "nothing", username: "mira.example" },
  {
    html: page({ user: "mira.example" }),
    meta: meta({ cityName: " Exampleville ", zip: "  " }),
    name: "address-partial",
    username: "mira.example",
  },
];

export type { SnapshotCase };
export { meta, page, snapshotCases };
