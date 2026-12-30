/** Names that stay in English in every locale. */
export const KEEP_AS_IS = [
  "Avatar",
  "Blog",
  "Bondery",
  "CardDAV",
  "Claude",
  "Cursor",
  "Email",
  "Emoji",
  "Facebook",
  "GitHub",
  "Google",
  "Instagram",
  "LinkedIn",
  "MCP",
  "PRM",
  "Reddit",
  "Signal",
  "Stripe",
  "Thunderbird",
  "WhatsApp",
];

/** Brand names that must stay unchanged when English uses them. */
export const BRAND_NAMES = [
  "Bondery",
  "CardDAV",
  "Claude",
  "Cursor",
  "Facebook",
  "GitHub",
  "Google",
  "Instagram",
  "LinkedIn",
  "MCP",
  "PRM",
  "Reddit",
  "Signal",
  "Stripe",
  "Thunderbird",
  "WhatsApp",
];

export const SCRIPT_BY_LOCALE = {
  bg: "cyrillic",
  el: "greek",
  ru: "cyrillic",
  sr: "latin",
  uk: "cyrillic",
};

export const FORBIDDEN_COPIES = [
  { locale: "bg", minLength: 24, source: "ru" },
  { locale: "sr", minLength: 24, source: "de" },
  { locale: "hr", minLength: 18, source: "pl" },
  { locale: "sr", minLength: 18, source: "pl" },
  { locale: "pl", minLength: 24, source: "cs" },
  { locale: "sl", minLength: 24, source: "sk" },
  { locale: "sl", minLength: 24, source: "cs" },
];

export const REPAIR_COPIES = [
  ...FORBIDDEN_COPIES,
  { locale: "uk", minLength: 24, source: "ru" },
  { locale: "sk", minLength: 24, source: "cs" },
  { locale: "it", minLength: 24, source: "pt" },
  { locale: "da", minLength: 24, source: "sv" },
  { locale: "sr", minLength: 24, source: "hr" },
  { locale: "pl", minLength: 24, source: "sk" },
];

export const PROFILE_MARKERS = [
  { forbidden: ["mleko", "nemački", "italijanski"], locale: "hr", source: "sr" },
  {
    forbidden: [
      "Wstecz",
      "Anulować",
      "Kontynuować",
      "Importować",
      "Usunąć",
      "Zapisać",
      "Cofnąć",
      "Pełny",
    ],
    locale: "hr",
    source: "pl",
  },
  {
    forbidden: [
      "mlijeko",
      "njemački",
      "talijanski",
      "Tko",
      "tko",
      "tjedan",
      "tvrtka",
      "tvrtki",
      "tvrtke",
      "španjolski",
      "namjerno",
      "najdragocjeniji",
      "ovdje",
      "Vidjeti",
      "Zauvijek",
    ],
    locale: "sr",
    source: "hr",
  },
  {
    forbidden: [
      "Wstecz",
      "Anulować",
      "Kontynuować",
      "Importować",
      "Usunąć",
      "Zapisać",
      "Cofnąć",
      "Pełny",
    ],
    locale: "sr",
    source: "pl",
  },
  { forbidden: ["ikke", "hvad", "fortrydes", "brugt"], locale: "sv", source: "da" },
  { forbidden: ["não", "você", "ficheiro", "Tenho", "Selecione"], locale: "it", source: "pt" },
  {
    forbidden: [
      "Кто",
      "кто",
      "Мы",
      "мы",
      "Подождите",
      "Выбрать",
      "который",
      "которая",
      "которые",
      "можно",
      "через",
      "уже",
      "были",
      "выбранных",
      "Отправить",
      "группу",
      "добавлено",
      "Обогащено",
      "Просрочено",
      "нельзя",
    ],
    locale: "bg",
    source: "ru",
  },
  {
    forbidden: ["vašeho", "odpojení", "Tyto", "sdíleny", "spravovat"],
    locale: "sk",
    source: "cs",
  },
  {
    forbidden: [
      "Žiadne",
      "Časové",
      "ktorou",
      "hledáte",
      "zkušenosti",
      "predplatné",
      "požiadavka",
      "neodpovídají",
    ],
    locale: "sl",
    source: "sk",
  },
  {
    forbidden: ["Resetovat", "odmítnuté", "protože", "dostáváte", "Momentálne"],
    locale: "pl",
    source: "cs",
  },
];

export const CONTAMINATION_SOURCES = REPAIR_COPIES.reduce((sources, rule) => {
  const list = sources[rule.locale] ?? [];
  if (!list.includes(rule.source)) {
    list.push(rule.source);
  }
  sources[rule.locale] = list;
  return sources;
}, {});

export const NEIGHBOR_PAIRS = [
  ["hr", "sr"],
  ["es", "pt"],
  ["da", "sv"],
  ["cs", "de"],
  ["cs", "sk"],
  ["sk", "sl"],
  ["da", "nb"],
];
