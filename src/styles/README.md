# Frontend styling guide

## Layer ownership

`tokens.css` owns semantic design tokens. `base.css` owns reset, default
typography, focus-visible, and reduced-motion behavior. `layout.css` owns portal
shells and the dark-shell/light-content boundary. `global.css` remains a
compatibility layer for existing global classes; move a rule only with its
consumer and retain aliases until a source scan confirms they are unused.

CSS Modules own component and page composition. New shared controls should use
the UI components and tokens instead of adding generic global selectors.
Inline styles are appropriate for runtime data values; fixed presentation
belongs in tokens or stylesheets.
`main.jsx` loads `tokens.css`, `base.css`, `global.css`, then `layout.css`;
preserve that order because layout rules intentionally override compatibility
styles. Component and page modules stay colocated with their JSX.

## Shared controls

- `Button` supports `primary`, `secondary`, `tertiary`, `ghost`, and `danger`
  variants and `sm`, `md`, and `lg` sizes. `outline`, `subtle`, and `teal` stay
  available as compatibility variants.
- `Input` passes native input attributes and events to its `<input>`. Use
  `className` for the wrapper, `inputClassName` for the field, and `error` or
  `invalid` for invalid styling and `aria-invalid`. It supports `sm`, `md`, and
  `lg` sizes, icons, disabled, and read-only states.
- `Select` keeps its custom keyboard-accessible menu and native form field and
  supports the same control sizes.
- `Card` supports `default`, `raised`, and `muted` surfaces with `none`, `sm`,
  `md`, and `lg` padding.
- `FormField` connects direct or wrapped controls to hint/error text and
  forwards required and invalid semantics without changing nested layouts.
- Use `--control-height-compact` (36px), `--control-height-default` (44px),
  and `--control-height-large` (48px). The legacy `--control-height` aliases
  the default size. Icon-only controls should retain a 44px hit target unless
  the context explicitly requires compact density.
- Keep keyboard focus visible, respect `prefers-reduced-motion`, and do not
  communicate status by color alone.

## Responsive layout

Use 480px, 640px, 768px, 1024px, and 1280px as the standard media-query
breakpoints. CSS custom properties cannot be used in ordinary `@media`
conditions; use these documented values directly and record genuine exceptions
such as print, canvas, or content-specific layouts.

## Migration safety

Preserve routes, permissions, API behavior, form validation, navigation,
feature availability, and role-specific information architecture during
styling migrations. Keep page-specific composition local and extract shared
styles only when multiple pages share the same visual and behavioral contract.
