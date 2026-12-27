/**
 * The LinkedIn selector registry. This is the only file under `src/linkedin` that holds a CSS
 * selector string. The entry shape (`SelectorDef`) and the meaning of each kind are in `#shared/selectors.js`.
 */
/** The registry. `selectors.test.ts` checks that every entry is a well-formed `SelectorDef`. */
export const S = {
  aboutAny: { id: "about-any", kind: "risky", selector: '[componentkey*="About"]' },
  aboutId: { id: "about-id", kind: "risky", selector: "#about" },
  aboutSectionHasId: { id: "about-section-has-id", kind: "risky", selector: "section:has(#about)" },
  aboutTextBox: {
    id: "about-text-box",
    kind: "test-hook",
    selector: '[data-testid="expandable-text-box"]',
  },
  aboutTopLevel: {
    id: "about-top-level",
    kind: "risky",
    selector: '[componentkey*="AboutTopLevelSection"]',
  },
  anyImage: { id: "any-image", kind: "stable", selector: "img" },
  aside: { id: "aside", kind: "stable", selector: "aside" },
  codeBlock: { id: "code-block", kind: "stable", selector: "code" },
  companyAnchor: { id: "company-anchor", kind: "stable", selector: 'a[href*="/company/"]' },
  div: { id: "div", kind: "stable", selector: "div" },
  educationAny: { id: "education-any", kind: "risky", selector: '[componentkey*="Education"]' },
  educationId: { id: "education-id", kind: "risky", selector: "#education" },
  educationSectionHasId: {
    id: "education-section-has-id",
    kind: "risky",
    selector: "section:has(#education)",
  },
  educationTopLevel: {
    id: "education-top-level",
    kind: "risky",
    selector: '[componentkey*="EducationTopLevelSection"]',
  },
  experienceAny: { id: "experience-any", kind: "risky", selector: '[componentkey*="Experience"]' },
  experienceId: { id: "experience-id", kind: "risky", selector: "#experience" },
  experienceItem: {
    id: "experience-item",
    kind: "risky",
    selector:
      '[componentkey^="entity-collection-item-"], li.artdeco-list__item, div[data-view-name="profile-component-entity"]',
  },
  experienceMounted: {
    id: "experience-mounted",
    kind: "risky",
    selector: '[componentkey*="ExperienceTopLevelSection"], section:has(#experience), #experience',
  },
  experienceSectionHasId: {
    id: "experience-section-has-id",
    kind: "risky",
    selector: "section:has(#experience)",
  },
  experienceTopLevel: {
    id: "experience-top-level",
    kind: "risky",
    selector: '[componentkey*="ExperienceTopLevelSection"]',
  },
  h1: { id: "h1", kind: "stable", selector: "h1" },
  h2: { id: "h2", kind: "stable", selector: "h2" },
  imageWithAlt: { id: "image-with-alt", kind: "stable", selector: "img[alt]" },
  leafTextElement: { id: "leaf-text-element", kind: "stable", selector: "p, span" },
  main: { id: "main", kind: "stable", selector: "main" },
  paragraph: { id: "paragraph", kind: "stable", selector: "p" },
  personNameHook: {
    id: "person-name-hook",
    kind: "test-hook",
    selector: '[data-anonymize="person-name"]',
  },
  profilePhotoImage: {
    id: "profile-photo-image",
    kind: "stable",
    selector: 'img[src*="profile-displayphoto"]',
  },
  schoolAnchor: { id: "school-anchor", kind: "stable", selector: 'a[href*="/school/"]' },
  section: { id: "section", kind: "stable", selector: "section" },
  svgWithLabel: { id: "svg-with-label", kind: "stable", selector: "svg[aria-label]" },
  topcard: { id: "topcard", kind: "risky", selector: '[componentkey*="Topcard"]' },
} as const;
