/**
 * The history behind the fictional sample contacts: what an assistant reads in a demo or a
 * directory review (ChatGPT, Claude). `build-sample-zip.mjs` adds it to the export files.
 *
 * Edit the data here, never in `export-files/`, then run:
 *   node packages/tests/sample-data/bondery/build-sample-zip.mjs
 *
 * The review test cases in `llm-plugins/src/plugin.config.json` describe this data. Change both.
 *
 * Two kinds of important date:
 * - Birthdays carry a real birth year, for briefs.
 * - Events are single dates through 2027. Upcoming reminders compare the stored year, so these
 *   fill the "dates coming up" list. Move them to a later year when 2027 runs out.
 */
import { createHash } from "node:crypto";

/** Every record the story adds has an id with this first group, so a rebuild can replace them. */
const STORY_ID_PREFIX = "de30d0c5";

const NOTIFY_DAYS_BEFORE = 7;

/** `[date, type, title, description, people]` */
const INTERACTIONS = [
  [
    "2026-09-16",
    "Networking event",
    "Design systems meetup",
    "Met again at the Mexico City meetup. Talked about design tokens across web and mobile.",
    ["Alex Rivera"],
  ],
  [
    "2026-10-21",
    "Call",
    "Design token audit",
    "Alex offered to review our color tokens. Send the audit sheet.",
    ["Alex Rivera"],
  ],
  [
    "2026-12-03",
    "Coffee",
    "Coffee before the holidays",
    "Alex is hiring a second designer and is preparing a talk on accessible color.",
    ["Alex Rivera"],
  ],
  [
    "2026-10-28",
    "Networking event",
    "Portfolio review night",
    "Reviewed junior portfolios together. Jordan and Alex swapped hiring notes.",
    ["Jordan Lee", "Alex Rivera"],
  ],
  [
    "2026-09-22",
    "Meeting",
    "Hiring plan review",
    "Walked through two open roles. Jordan will share three candidate profiles.",
    ["Jordan Lee"],
  ],
  [
    "2026-10-15",
    "Meal",
    "Lunch in Toronto",
    "We are both training for a spring half marathon. Jordan suggested the waterfront route.",
    ["Jordan Lee"],
  ],
  [
    "2026-11-18",
    "Call",
    "Candidate follow-up",
    "One candidate reached the final round. Jordan asked whether Morgan would join a hiring panel.",
    ["Jordan Lee"],
  ],
  [
    "2026-09-04",
    "Meeting",
    "Demo day follow-up",
    "Monsoon Grid forecasts rooftop solar output for apartment blocks. Sam is raising pre-seed.",
    ["Sam Patel"],
  ],
  [
    "2026-11-05",
    "Call",
    "Pilot check-in",
    "Two housing societies signed pilots. Sam wants feedback on the onboarding flow.",
    ["Sam Patel"],
  ],
  [
    "2026-12-10",
    "Email",
    "Launch plan",
    "Sam shared the product launch plan for late January and asked for beta testers.",
    ["Sam Patel"],
  ],
  [
    "2026-10-02",
    "Meeting",
    "Component API review",
    "Casey reviewed the component API with Alex. Keep the props small.",
    ["Casey Nguyen", "Alex Rivera"],
  ],
  [
    "2026-11-12",
    "Party/Social",
    "Founder circle dinner",
    "Riley hosted. Sam met two possible pilot customers.",
    ["Riley Okonkwo", "Sam Patel"],
  ],
  [
    "2026-12-01",
    "Call",
    "Seed round questions",
    "Avery asked about retention targets before the next round.",
    ["Avery Schmidt", "Sam Patel"],
  ],
  [
    "2026-11-27",
    "Coffee",
    "Causal inference chat",
    "Morgan explained a difference-in-differences setup and recommended a book.",
    ["Morgan Chen"],
  ],
];

/** `[person, type, date, note]` */
const IMPORTANT_DATES = [
  ["Alex Rivera", "birthday", "1994-01-19", null],
  ["Jordan Lee", "birthday", "1995-02-11", null],
  ["Sam Patel", "birthday", "1992-03-06", null],
  ["Morgan Chen", "birthday", "1990-04-23", null],
  ["Casey Nguyen", "birthday", "1988-05-15", null],
  ["Riley Okonkwo", "birthday", "1993-07-02", null],
  ["Avery Schmidt", "birthday", "1996-09-30", null],
  ["Alex Rivera", "other", "2027-01-08", "Talk on accessible color"],
  ["Jordan Lee", "other", "2027-01-14", "Half marathon registration closes"],
  ["Sam Patel", "other", "2027-01-22", "Monsoon Grid product launch"],
  ["Morgan Chen", "other", "2027-02-12", "Conference talk"],
  ["Casey Nguyen", "other", "2027-03-05", "Starts as engineering lead"],
  ["Riley Okonkwo", "anniversary", "2027-03-26", "Founder circle anniversary"],
  ["Avery Schmidt", "other", "2027-04-16", "Moves to Berlin"],
  ["Quinn Nakamura", "other", "2027-05-07", "Visits Toronto"],
  ["Jamie Ortega", "other", "2027-05-28", "Photo exhibition opens"],
  ["Robin Singh", "other", "2027-06-18", "Speaks in London"],
  ["Taylor Brooks", "other", "2027-07-09", "Team offsite"],
  ["Drew Kim", "other", "2027-07-30", "New office opens"],
  ["Alex Rivera", "other", "2027-08-20", "Portfolio relaunch"],
  ["Jordan Lee", "anniversary", "2027-09-10", "Work anniversary"],
  ["Sam Patel", "other", "2027-10-01", "Pilot review"],
  ["Morgan Chen", "other", "2027-10-22", "Submits a paper"],
  ["Casey Nguyen", "other", "2027-11-12", "Architecture review"],
  ["Riley Okonkwo", "other", "2027-12-03", "Year-end founder dinner"],
];

/** `[person, relationshipType, otherPerson]` */
const RELATIONSHIPS = [
  ["Jordan Lee", "friend", "Alex Rivera"],
  ["Jordan Lee", "friend", "Morgan Chen"],
  ["Jordan Lee", "colleague", "Casey Nguyen"],
  ["Alex Rivera", "friend", "Casey Nguyen"],
  ["Sam Patel", "friend", "Riley Okonkwo"],
  ["Sam Patel", "other", "Avery Schmidt"],
];

/** Work is `[title, company, location, start, end]`. Companies are invented. */
const LINKEDIN = {
  "Alex Rivera": {
    bio: "Product designer who builds design systems that engineers like to use.",
    education: ["Universidad Nacional Autónoma de México", "BA Industrial Design", 2016, 2020],
    work: [
      ["Senior Product Designer", "Lumen Studio", "Mexico City", "2024-03-01", null],
      ["Product Designer", "Copper Kite Labs", "Guadalajara", "2020-08-01", "2024-02-29"],
    ],
  },
  "Jordan Lee": {
    bio: "Recruiter for product and engineering teams. Honest feedback for every candidate.",
    education: ["University of Toronto", "BA Psychology", 2014, 2018],
    work: [
      ["Senior Talent Partner", "Harbor & Pine", "Toronto", "2023-09-11", null],
      ["Technical Recruiter", "Northfield Labs", "Toronto", "2020-05-01", "2023-08-31"],
      ["Recruiting Coordinator", "Cedar Health", "Ottawa", "2018-07-02", "2020-04-30"],
    ],
  },
  "Sam Patel": {
    bio: "Building forecasting tools for rooftop solar.",
    education: ["IIT Madras", "BTech Mechanical Engineering", 2015, 2019],
    work: [
      ["Founder and CEO", "Monsoon Grid", "Bengaluru", "2025-02-03", null],
      ["Product Lead", "Tidewater Energy", "Pune", "2019-07-15", "2025-01-31"],
    ],
  },
};

/** @param {string} key */
function storyId(key) {
  const hex = createHash("sha256").update(`bondery-demo-story:${key}`).digest("hex");
  return `${STORY_ID_PREFIX}-${hex.slice(0, 4)}-5${hex.slice(4, 7)}-8${hex.slice(7, 10)}-${hex.slice(10, 22)}`;
}

const isStoryRecord = (record) => record.id.startsWith(STORY_ID_PREFIX);

/**
 * @param {{ records: Array<{ id: string }> }} file
 * @param {Array<{ id: string }>} added
 */
function replaceStoryRecords(file, added) {
  file.records = [...file.records.filter((record) => !isStoryRecord(record)), ...added];
}

/** @param {string} day ISO calendar date */
const timestamp = (day) => `${day}T17:00:00.000Z`;

function linkedinRecord(name, { bio, education, work }) {
  const [schoolName, degree, startYear, endYear] = education;
  const createdAt = timestamp("2026-09-01");
  return {
    bio,
    educationHistory: [
      {
        createdAt,
        degree,
        description: null,
        endDate: `${endYear}-06-01`,
        id: storyId(`education:${name}`),
        schoolLinkedinId: null,
        schoolName,
        startDate: `${startYear}-09-01`,
        updatedAt: createdAt,
      },
    ],
    workHistory: work.map(([title, companyName, location, startDate, endDate]) => ({
      companyLinkedinId: null,
      companyName,
      createdAt,
      description: null,
      employmentType: "Full-time",
      endDate,
      id: storyId(`work:${name}:${companyName}`),
      location,
      startDate,
      title,
      updatedAt: createdAt,
    })),
  };
}

/**
 * Adds the story to a parsed Bondery export. Running it twice gives the same result.
 *
 * @param {Record<string, any>} files export files by name, such as `people.json`
 * @returns {Record<string, any>} a copy of `files` with the story added
 */
export function applyDemoStory(files) {
  const result = structuredClone(files);
  const people = result["people.json"].records;

  const findPerson = (name) => {
    const person = people.find((entry) => `${entry.firstName} ${entry.lastName}` === name);
    if (!person) {
      throw new Error(`Demo story names ${name}, who is not in the sample export.`);
    }
    return person;
  };

  const interactions = INTERACTIONS.map(([day, type, title, description, names]) => ({
    createdAt: timestamp(day),
    date: timestamp(day),
    description,
    id: storyId(`interaction:${day}:${title}`),
    participantIds: names.map((name) => findPerson(name).id),
    title,
    type,
    updatedAt: timestamp(day),
  }));

  for (const person of people) {
    person.importantDates = person.importantDates.filter((record) => !isStoryRecord(record));
    const [latest] = interactions
      .filter((entry) => entry.participantIds.includes(person.id))
      .toSorted((left, right) => right.date.localeCompare(left.date));
    if (latest) {
      person.lastInteraction = latest.date;
      person.lastInteractionActivityId = latest.id;
    }
  }

  for (const [name, type, date, note] of IMPORTANT_DATES) {
    findPerson(name).importantDates.push({
      createdAt: timestamp("2026-09-01"),
      date,
      id: storyId(`date:${name}:${date}`),
      note,
      notifyDaysBefore: NOTIFY_DAYS_BEFORE,
      notifyOn: null,
      type,
      updatedAt: timestamp("2026-09-01"),
    });
  }

  for (const [name, record] of Object.entries(LINKEDIN)) {
    findPerson(name).linkedin = linkedinRecord(name, record);
  }

  const relationships = RELATIONSHIPS.map(([source, relationshipType, target]) => ({
    createdAt: timestamp("2026-09-01"),
    id: storyId(`relationship:${source}:${target}`),
    relationshipType,
    sourcePersonId: findPerson(source).id,
    targetPersonId: findPerson(target).id,
    updatedAt: timestamp("2026-09-01"),
  }));

  replaceStoryRecords(result["interactions.json"], interactions);
  replaceStoryRecords(result["relationships.json"], relationships);

  const manifest = result["manifest.json"];
  for (const entry of manifest.files) {
    entry.count = result[entry.name].records.length;
    manifest.counts[entry.name.replace(".json", "")] = entry.count;
  }
  delete manifest.counts.myself;

  return result;
}
