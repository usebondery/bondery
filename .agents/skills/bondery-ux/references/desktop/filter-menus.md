# Filter menus (desktop / webapp)

A filter menu holds one or more filters. The user opens it from a filter button.

Search that sits on the same row, outside the menu, is a separate control.

Use `FilterMenu`. It renders the button and the fields: a popover on desktop, a bottom sheet on a phone. Pass its `withinPortal` value to each dropdown inside. Below `sm` the button shows only its icon. The label stays as the accessible name, and the primary color shows an active filter.

---

## Reset

`FilterMenu` puts a Reset button at the top end of the popover.
In the sheet, Reset sits below the main button, Done.
The label is the verb `Reset`.

The button clears every filter inside that menu in one action.
The button leaves a search field outside the menu unchanged.

Disable the button when every filter in the menu is already clear.
