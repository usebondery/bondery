# Date inputs (desktop / webapp)

Use this when a screen has a start date and an end date.

Mantine props: [`minDate`](https://mantine.dev/dates/date-picker/) and `maxDate` on `DatePicker` / `DatePickerInput`. Both bounds are inclusive.

The webapp `DatePickerWithPresets` formats the field with `valueFormatter` and `formatUserDate`. Do not pass `valueFormat`. Do not pass dayjs `LL`. That token prints as the letters `LL` unless a dayjs plugin is loaded, and Bondery does not load it.

Store a calendar day as `YYYY-MM-DD` from the local year, month, and day. Use `formatLocalCalendarDate`, `parseLocalCalendarDate`, and `toLocalCalendarDate` from `@bondery/helpers/date`. Do not use `toISOString().slice(0, 10)`. That string is UTC and can be the previous day.

`biome/plugins/use-local-calendar-date.grit` rejects that UTC slice, `toISOString().substring(0, 10)`, `toISOString().split("T")[0]`, and `valueFormat={dateInputValueFormat()}` in `apps/webapp` and `packages/mantine-next`. The test is `scripts/check/use-local-calendar-date.test.mjs`.

---

## Optional year (important dates)

Only important dates may omit the year. Pass `omitYear` on `DatePickerWithPresets`. The dropdown stays two columns: Without year above the presets on the left, the calendar on the right. A vertical line splits those columns the same way it does without the checkbox. A horizontal line of the same weight and colour splits Without year from the presets.

When Without year is on, keep every preset visible. Disable Last year only. Today, tomorrow, yesterday, last week, and last month stay usable (a birthday tomorrow with no year). Do not hide presets. A shorter list moves the remaining buttons. See [layout-stability.md](../common/layout-stability.md).

Storage uses year `1604` (`YEARLESS_DATE_SENTINEL`, [ADR 0042](../../../../../docs/adr/0042-yearless-dates-1604.mdx)). The CardDAV server sends such a date without a year. The picker does not write `1604`. The caller uses `applyYearless` from `@bondery/helpers/date`.

Birthday and nameday start with the year omitted when the date is empty. Activity dates, last interaction, and list filters keep the year.

The picker passes the checkbox hint through `Checkbox` `hint`, not `description`. The label keeps a trailing help icon, and the hint shows in a tooltip on the label or the icon. A second line under the checkbox would make the dropdown taller. See [motion.md](../common/motion.md) for the disabled preset fade.

The active preset compares the shown day. A year-less day carries the sentinel year, so the picker moves it to this year before the comparison. Yesterday stays highlighted on a year-less birthday.

---

## Start and end must not cross

The start day is on or before the end day.
The end day is on or after the start day.
The same calendar day is valid for both fields.

When one field has a day, the other field disables each day that crosses it.
A disabled day is not selectable.

Set `maxDate` on the start field to the selected end day.
Set `minDate` on the end field to the selected start day.
When the other field is empty, omit that prop.

Preset buttons use the same bound.
Omit each preset that is before `minDate` or after `maxDate`.
The user cannot select that preset.
When Without year is on, Last year stays in the list and is disabled. Do not omit it for that mode.

---

## Show the selected day in the field

The field value is a `YYYY-MM-DD` string.
Pass that string to `DatePickerInput` as `value`.

Store the selected day in field state when the user selects it.
The field displays that day immediately.
The search field uses the same rule: the control holds the visible value.
A URL write may follow. The field displays the day from field state.

The interaction form stores `date` as this string and passes it with `getInputProps`.
