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

## Typography

All typography is driven by tokens in `tokens.css` and semantic role classes in
`base.css`. Change a token once and every role that consumes it updates.

- **Families:** `--font-family-primary`, `--font-family-secondary`,
  `--font-family-monospace` (`--font-sans` and `--font-family-mono` remain as
  compatibility aliases).
- **Sizes:** `--font-size-3xs` (10px), `--font-size-2xs` (11px),
  `--font-size-xs` (12px), `--font-size-label`/`--font-size-table` (13px),
  `--font-size-sm`/`--font-size-button` (14px), `--font-size-meta` (14.4px),
  `--font-size-body` (15px), `--font-size-base`/`--font-size-md` (16px),
  `--font-size-card-title` (17px), `--font-size-lg` (18px), then the responsive
  heading clamps `--font-size-xl` through `--font-size-4xl`, plus the role
  clamps `--font-size-page-title` and `--font-size-section-title`.
- **Weights:** `--font-weight-light` (300) through `--font-weight-extrabold`
  (800); `--font-weight-normal` aliases regular.
- **Line heights:** `--line-height-none` (1), `tight` (1.2), `compact` (1.3),
  `control` (1.35), `snug` (1.45), `normal` (1.5), `body` (1.55), `relaxed`
  (1.65), `loose` (1.7).
- **Letter spacing:** `--letter-spacing-tight`, `normal`, `label`, `wide`,
  `wider`.
- **Semantic roles:** `.page-title`, `.section-title`, `.card-title`,
  `.subheading`, `.body-text`, `.secondary-text`, `.label-text`, `.form-label`,
  `.input-text`, `.button-text`, `.nav-item-text`, `.table-header`,
  `.table-cell-text`, `.helper-text`, `.badge-text`, `.caption-text`,
  `.breadcrumb-text`.

CSS Modules should reference the tokens for local typography instead of raw
literals. Components that can use a global role use the class directly (for
example `PageHeader` adds `.page-title` and `Badge` adds `.badge-text`). Do not
add inline `fontSize`, `fontWeight`, `lineHeight`, `letterSpacing`, or
`fontFamily` styles in JSX.

### Documented typography exceptions

Raw typography values are permitted only in these branded or user-generated
surfaces, where size is content- or theme-driven:

- `components/site/SiteSection.module.css` and
  `components/site/PublicSiteCanvas.module.css` — public site themes; includes
  the decorative Georgia `.quoteMark`.
- `pages/admin/AdminWebsiteBuilder.module.css` — the website-builder editor,
  which mirrors user-authored site themes.
- `src/utils/*Pdf.js` and `pages/teacher/reports/reportUtils.js` — jsPDF
  document configuration (`fontSize` is a PDF point size, not DOM text).

## Portal sidebar

Every portal renders the same `components/layout/WebLayout` sidebar. Shells only
supply their role-specific `navItems` and `portalLabel`; they must not add their
own sidebar markup or styling. The desktop icon rail is enabled by default, and
a shell can opt out with `collapsible={false}`.

Sidebar geometry and theme come from `tokens.css`:

- Widths: `--sidebar-width` (260px expanded), `--sidebar-collapsed-width`
  (80px rail), `--sidebar-drawer-width` (mobile drawer, `min(296px, 88vw)`).
- Surfaces and text: `--sidebar-bg`, `--sidebar-text`, `--sidebar-text-muted`,
  `--sidebar-section-label`, `--sidebar-hover-bg`, `--sidebar-active-bg`,
  `--sidebar-active-text`, `--sidebar-group-active-bg`, `--sidebar-divider`,
  `--sidebar-tooltip-bg`.
- Metrics: `--sidebar-item-height`, `--sidebar-item-height-mobile`,
  `--sidebar-item-gap`, `--sidebar-item-padding-block`,
  `--sidebar-item-padding-inline`, `--sidebar-item-radius`,
  `--sidebar-icon-size`, `--sidebar-icon-size-collapsed`,
  `--sidebar-transition`.

The collapse preference persists in `localStorage` under
`schoolers.sidebar.collapsed`. Collapsed rail items keep their labels through
`aria-label` and a tooltip revealed on hover or keyboard focus; press Escape
to dismiss the tooltip while keeping focus on its trigger. Nested groups open
as a fixed flyout with the parent link's `aria-controls` pointing to the flyout
ID; the flyout receives focus on open and remains focused while open. When a
user navigates through a flyout link to a different route, focus moves to
`#main-content` on the destination page—not back to the trigger. Pressing
Escape dismisses the flyout and returns focus to the trigger link, preserving
the tab order. On the same-route click (e.g., opening a query-prefixed tab),
focus stays on the destination element instead. Below 1024px the same sidebar
becomes a modal drawer with a backdrop and close control.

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
- `FormField` connects a single eligible control, including one nested in DOM
  or Fragment wrappers, to its label and hint/error text.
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
