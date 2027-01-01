# Phone layout (webapp / PWA)

How a page in **`apps/webapp`** changes below Mantine `sm` (48em). This is the phone version of the PWA, not the Expo app. For the header and the navigation overlay, see [mobile-pwa-shell.md](./mobile-pwa-shell.md).

**When to read:** adding or changing a page, a page action, a table toolbar, a modal or a form in the webapp.

---

## Rules

1. **One page gutter: 16px (`md`).** The shell scroller owns it. Signed-out pages use the same gutter. A card on a phone uses `p={{ base: "md", sm: "xl" }}`. A map or another canvas can span edge to edge on a phone. On desktop it stays a card inside the gutter. Settings puts its rows in cards, see rule 15. The Groups page has no section card at any width, because its tiles are the cards. A people table always sits in a `ContactsTableCard`, on People, on a group and on Map. It is no card on a phone, because the phone list draws its own (rule 16). Other pages keep their section cards until the product owner extends this. A card that is one record, such as an interaction or a tile, always keeps its border.

2. **`PageHeader` owns the actions.** Pass data, not buttons:

   | Prop                               | Use                                     | Desktop               | Phone                             |
   | ---------------------------------- | --------------------------------------- | --------------------- | --------------------------------- |
   | `primaryAction`, `secondaryAction` | Create or add records on this page      | Labelled buttons      | Floating icon buttons, bottom end |
   | `controls`                         | View switch, time window                | Beside the title      | Full-width row in the page        |
   | `itemActions`                      | Actions on the item that the page shows | Kebab, last in header | Floating bar, bottom center       |

   The header holds no action on what the page lists. Refresh on Fix & merge is a `ToolbarMenuButton` in the page, in one row with the view switch.

3. **Floating actions create or add records on the current page.** Two at most. They never navigate between app sections and never open a speed dial. Chat, Map and Graph have none. Import contacts is the one exception to the navigation rule, because it opens the import settings. Do not build a floating button or bar by hand: `PageHeader` also handles the safe area, the space below the content, and the bulk selection.

4. **A page about one item (person, Myself, group) has `itemActions`.** Desktop shows a kebab, never a filled "Actions" button. A phone has no kebab at the top of the page. It shows a floating bar with the three most useful actions as icons, then a three-dot button. The button opens a sheet with every action, as in rule 13.
   - Set `phonePlacement: "bar"` on the three actions a user needs most. Delete stays in the sheet.
   - The bar replaces the floating buttons of rule 3, so list the `primaryAction` of the page there too.
   - The group page uses `GroupHeader` in place of `PageHeader`: emoji, name and description on a tint of the group color, with the back button in the top bar. A phone centers them in a block that spans the screen under the top bar. It takes the same `itemActions`.
   - The page has one set of item actions. Do not repeat them in a menu on a card of the same page.
   - Set `desktopMenu: false` on an action that desktop already shows elsewhere on the page.
   - Set `phoneBar: false` when the page has its own bar at the bottom. Chat does this for its composer. Then the same actions must be reachable elsewhere on a phone.

5. **Toolbar buttons show only their icon on a phone.** Use `ToolbarMenuButton` (Filter, Sort, Visible columns). Its `icon` is required and its label becomes the accessible name. Do not hide the label by hand.

6. **Modals are bottom sheets on a phone.** The theme does this for each Mantine `Modal`. Open it with `modals.open` as usual. Do not add a `Drawer`, and do not set a radius. A popover with form fields is a sheet too, see [filter-menus.md](./filter-menus.md). See [modals.md](./modals.md#phone-sheet).

7. **Fields stack.** Use `SimpleGrid cols={{ base: 1, sm: 2 }}`. Do not use `Group grow` or `wrap="nowrap"` for fields. A settings row stacks too, see rule 15. For a character count in a field, spread `characterCountSection`.

8. **Touch targets are 44px. Input text is 16px or more.** iOS zooms the page when a focused field has smaller text.

9. **Nothing depends on hover.** If hover opens something, a tap must open it too, and the link or action must be inside it. Example: `SocialPopoverButton`.

10. **An identity block is one centered column:** photo, name, headline, location, channels. The name is one line of text that opens into labelled fields on tap.

11. **The page title is in the top bar on a phone, at 20px on one line.** `PageHeader` does this with the title, the back button and the help button, so a page has no title row of its own. The page icon shows on desktop only, where the title is 28px. Two exceptions:
    - Home sets `phoneLogo` and keeps the logotype.
    - A page about one item shows its large name in the content. Set `scrollTitle`, and the bar shows the name after the large one scrolls away. A skeleton uses `PageHeaderSkeleton` or `PhoneTitleBar`.

12. **Map controls sit at the bottom end** on every width, a round my location button above the plus and minus pair. The location search is at the top with the view switch below it, with no card behind them. They span the width on a phone, where the map starts at the top bar and fits the screen height. On desktop they are 320px wide at the top end.

13. **Selected rows get a floating bar.** `DataTable` renders it: the count, at most three main actions as icons, then a three-dot button. The button opens a sheet that lists every action with its label: first the ones that are not in the bar, then the ones that are. Set `phonePlacement: "menu"` on an action that belongs only in the sheet. A disabled action shows its reason in the sheet, because a phone has no tooltip. The bar replaces the floating page actions and the item bar while rows are selected. Both bars are `PhoneActionBar`.

14. **A phone style must not wait for JavaScript.** The server does not know the screen width. A `useMediaQuery` branch paints the desktop style first, then jumps or slides. Put position, size and transform in a CSS media query. When a phone needs other elements, render both and let `hiddenFrom` and `visibleFrom` show one. `useIsPhone` (`packages/mantine-next/src/utils/useIsPhone.ts`) is null until the page has hydrated, and after that it removes the hidden one.

15. **Settings has one page per topic.** `/app/settings` is the menu and `/app/settings/<section>` is one section. A phone and a tablet show the menu as grouped rows, and a section with a back button. From `lg` (75em) the same `SettingsMenu` element is a second sidebar beside the section, and `/app/settings` shows Profile there.
    - To add a section, add its id to `settingsSections.ts`. TypeScript then asks for its title, icon and content. Add it to a group in `SettingsMenu`.
    - Put settings in `SettingsGroup`, which is one card. Each `SettingsRow` holds one setting: a title and one control. Two settings are two rows.
    - Leave the description out when the title says enough, as for Theme and Language.
    - Set `kind`: a `field` or an `action` spans the row below the text on a phone. A `switch` stays at the end of the row.
    - A group with one add button passes it as `action`. It sits at the end of the heading on desktop. On a phone it sits below the description, at full width. Do not put it at the end of the list.
    - A section that is one list, such as Tags, has a group without a `title`: the page title says it. The `description` and the `action` still show above the card.
    - Tags are `TagRow` elements: a dot in the tag color, the name in the normal text color, the count and up to three faces. The whole row opens the editor, so it has no three dots. Pills are for a tag on a person.
    - Show what is connected on the page, never only inside a dialog. Each item is a `ConnectionRow`: icon, name, when it was last used, the start of an API key, an optional access label, and three dots. The access label is at the end of the row, and below the text on a phone. The dots open `RowActionsMenu`, which is a menu on desktop and a sheet on a phone. Rename opens a dialog with one field.
    - The icon is a `ThemeIcon` with `variant="plain"`: a glyph is black on light and white on dark, without a tile. A brand logo keeps its colors.
    - Tiles are cards already, so set `isPlain` on their group.
    - Link to a section with `routeSettings("sources")`, not with a hash.

16. **Every `DataTable` is a list on a phone.** `phoneList` is required, so People, a group and Map look and work the same. Do not build a second people table. A row is 64px: photo, name, and one line that tells two people with one name apart. The whole row opens the person. Press and hold selects it, and the Select button does the same for people who do not know the gesture. Photos stay while you select, and on a selected row a check fades in over the photo. The letter or month of a section stays below the toolbar while its people scroll by. The line above the rows is always there, so a filter or a selection never moves the list.

---

## How to write it

- Use responsive props, `hiddenFrom="sm"` and `visibleFrom="sm"`. In a CSS module use the literal `@media (max-width: 47.99em)`, because custom properties are not valid in media queries.
- Use `useMediaQuery` only when the phone needs a different DOM order, as `ModalFooter` does.
- Keep the skeleton in the same layout as the page.

---

## Checklist

- [ ] No horizontal scroll and no clipped label at 390px and 320px
- [ ] Nothing covers the search button at the bottom start
- [ ] Last row is clear of the floating actions and of the bulk action bar
- [ ] Nothing moves or flashes while the page loads
- [ ] Each icon-only button has an accessible name
- [ ] Each action works with touch alone
- [ ] Modal opens as a sheet, with the primary action in view
