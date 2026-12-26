# Scroll areas

Use `PageScrollArea` from `@bondery/mantine-next/PageScrollArea` for a page, a sidebar or a panel that scrolls. Do not set `overflow: auto` in CSS: that shows the scrollbar of the operating system.

```tsx
<PageScrollArea styles={{ content: { padding: "var(--mantine-spacing-md)" } }}>
  {children}
</PageScrollArea>;
```

- It fills the rest of a flex column. The parent needs `display: flex`, `flex-direction: column` and a height.
- Put the padding on `content`, not on the parent. Then the thumb sits on the edge.
- The content is a flex column of at least the full height. `margin-top: auto` pins a footer.
- `locked` stops the scroll, for example under an open menu.
- A list in a dropdown and the body of a modal keep `ScrollArea.Autosize` or `ModalScrollLayout`: they grow up to a maximum height.

The webapp shell (`AppShellMainScrollArea`) and every Bridge window use it. A Biome rule rejects `overflow: auto` and `overflow: scroll` in the CSS of Bridge.
