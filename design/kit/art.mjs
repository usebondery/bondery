/**
 * Two-tint drawings for the brand panel of a sign-in page: white and light purple on purple.
 * They are sketches. The app needs its own asset when a drawing ships.
 */
const TINT = "#ead3f6";
const INK = "#8a2fb8";
const LINE = "#c98be6";
const PETAL_ANGLES = [0, 60, 120, 180, 240, 300];

function drawing(size, shapes) {
  return `<svg viewBox="0 0 120 120" width="${size}" height="${size}" aria-hidden="true" fill="none">${shapes}</svg>`;
}

/** The flower of the Bondery logo, around the origin. */
function flower(distance, petalRadius, centerRadius) {
  const petals = PETAL_ANGLES.map((angle) => {
    const radians = (angle * Math.PI) / 180;
    const x = (distance * Math.cos(radians)).toFixed(1);
    const y = (distance * Math.sin(radians)).toFixed(1);
    return `<circle cx="${x}" cy="${y}" r="${petalRadius}"/>`;
  }).join("");
  return `${petals}<circle r="${centerRadius}"/>`;
}

/** Drawings by name. Each takes its size in CSS pixels. */
export const ART = {
  browser: (size) =>
    drawing(
      size,
      `<rect x="8" y="18" width="104" height="84" rx="13" fill="#fff"/><path d="M8 31a13 13 0 0 1 13-13h78a13 13 0 0 1 13 13v9H8z" fill="${TINT}"/><g fill="${INK}"><circle cx="21" cy="29" r="3.5"/><circle cx="32" cy="29" r="3.5"/><circle cx="43" cy="29" r="3.5"/><g transform="translate(60 71)">${flower(11, 7, 9)}</g></g>`,
    ),
  connect: (size) =>
    drawing(
      size,
      `<rect x="0" y="32" width="56" height="56" rx="16" fill="${TINT}"/><rect x="64" y="32" width="56" height="56" rx="16" fill="#fff"/><g fill="${INK}"><path d="M27 43c2 11 6 15 16 17-10 2-14 6-16 17-2-11-6-15-16-17 10-2 14-6 16-17z"/></g><g fill="${INK}" transform="translate(94 60)">${flower(10, 6.5, 8)}</g><circle cx="60" cy="60" r="12" fill="${INK}"/><path d="M55 60h10M60 55v10" stroke="#fff" stroke-width="4" stroke-linecap="round"/>`,
    ),
  connectFailed: (size) =>
    drawing(
      size,
      `<rect x="0" y="32" width="56" height="56" rx="16" fill="${TINT}"/><rect x="64" y="32" width="56" height="56" rx="16" fill="#fff"/><circle cx="60" cy="60" r="15" fill="#e03131"/><path d="M55 55l10 10M65 55 55 65" stroke="#fff" stroke-width="4" stroke-linecap="round"/>`,
    ),
  mail: (size) =>
    drawing(
      size,
      `<rect x="12" y="28" width="96" height="68" rx="12" fill="#fff"/><path d="M14 36l38 31a13 13 0 0 0 16 0l38-31" stroke="${LINE}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`,
    ),
  mailExpired: (size) =>
    drawing(
      size,
      `<rect x="8" y="26" width="88" height="64" rx="12" fill="#fff"/><path d="M10 34l34 28a13 13 0 0 0 16 0l34-28" stroke="${LINE}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="92" cy="84" r="23" fill="${INK}"/><circle cx="92" cy="84" r="18" fill="${TINT}"/><path d="M92 73v12l8 5" stroke="${INK}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`,
    ),
  mailOpen: (size) =>
    drawing(
      size,
      `<path d="M12 52 40 31h40l28 21v44a12 12 0 0 1-12 12H24a12 12 0 0 1-12-12z" fill="${TINT}"/><rect x="26" y="20" width="68" height="66" rx="8" fill="#fff"/><path d="M38 36h44M38 48h28" stroke="${LINE}" stroke-width="5" stroke-linecap="round"/><path d="M12 54l40 28a14 14 0 0 0 16 0l40-28v42a12 12 0 0 1-12 12H24a12 12 0 0 1-12-12z" fill="#fff"/><path d="M12 54l40 28a14 14 0 0 0 16 0l40-28" stroke="${TINT}" stroke-width="4" stroke-linejoin="round"/>`,
    ),
  shield: (size) =>
    drawing(
      size,
      `<path d="M60 10c12 10 27 15 42 15 5 38-9 70-42 85-33-15-47-47-42-85 15 0 30-5 42-15z" fill="#fff"/><path d="M60 10c12 10 27 15 42 15 5 38-9 70-42 85z" fill="${TINT}"/><circle cx="60" cy="53" r="10" fill="${INK}"/><path d="M60 56v19" stroke="${INK}" stroke-width="8" stroke-linecap="round"/>`,
    ),
};
