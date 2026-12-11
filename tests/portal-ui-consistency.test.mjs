import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const read = (file) => fs.readFileSync(path.resolve(file), "utf8");
const contrast = (foreground, background) => {
  const luminance = (hex) => {
    const channels = [1, 3, 5].map((offset) => {
      const value = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255;
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
  };
  const levels = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
  return (levels[0] + 0.05) / (levels[1] + 0.05);
};
const filesIn = (directory, extension) =>
  fs.readdirSync(path.resolve(directory))
    .filter((file) => file.endsWith(extension))
    .map((file) => path.join(directory, file));

const pageFiles = [
  ...filesIn("src/pages/parent", ".jsx"),
  ...filesIn("src/pages/staff", ".jsx"),
];

test("parent navigation keeps every destination inside the shared responsive shell", () => {
  const shell = read("src/components/layout/ParentShell.jsx");
  for (const route of [
    "/parent/home",
    "/parent/attendance",
    "/parent/timetable",
    "/parent/marks",
    "/parent/report",
    "/parent/gallery",
    "/parent/leave",
    "/parent/barter",
    "/parent/exams",
    "/parent/performance",
    "/parent/vehicle-status",
    "/parent/trips",
    "/parent/communication",
    "/parent/announcements",
    "/parent/notifications",
    "/parent/notification-preferences",
  ]) {
    assert.ok(shell.includes(`to: "${route}"`), `ParentShell lost ${route}`);
  }
  assert.match(shell, /<WebLayout navItems=\{navItems\} portalLabel="PARENT PORTAL" collapsible>/);
  assert.match(shell, /label: "Transport"/);
  assert.match(shell, /to: "\/parent\/vehicle-status"/);
  assert.match(shell, /to: "\/parent\/trips"/);
  assert.doesNotMatch(shell, /MobileLayout|useIsWide/);
  assert.match(shell, /setSelectedChildId\(Number\(e\.target\.value\)\)/);
  assert.match(shell, /No children linked to this parent account yet/);
});

test("admin and parent trip history sidebar entries open registered pages", () => {
  const admin = read("src/components/layout/AdminShell.jsx");
  const parent = read("src/components/layout/ParentShell.jsx");
  const app = read("src/App.jsx");

  assert.match(admin, /to: "\/admin\/trips", icon: History, label: "Trip History"/);
  assert.match(parent, /to: "\/parent\/trips", icon: History, label: "Trip History"/);
  assert.match(app, /path="trips" element=\{\s*<FeatureRoute feature="route_enabled">\s*<AdminTripHistory \/>\s*<\/FeatureRoute>\s*\}/);
  assert.match(app, /path="trips" element=\{<ParentTripHistory \/>\}/);
});

test("admin sidebar sections are ordered and Staff lives under People & Learning", () => {
  const shell = read("src/components/layout/AdminShell.jsx");
  const order = [
    'section: "School Operations"',
    'section: "Communication"',
    'section: "People & Learning"',
    'section: "Finance & Insights"',
    'section: "Website"',
  ];
  let cursor = -1;
  for (const marker of order) {
    const index = shell.indexOf(marker);
    assert.ok(index > cursor, `${marker} must appear once and in order`);
    cursor = index;
  }

  // Staff sits inside People & Learning, between Subjects and Academics.
  const people = shell.slice(
    shell.indexOf('section: "People & Learning"'),
    shell.indexOf('section: "Finance & Insights"'),
  );
  assert.ok(people.includes('label: "Staff"'), "Staff moved into People & Learning");
  assert.ok(
    people.indexOf('label: "Subjects"') < people.indexOf('label: "Staff"') &&
      people.indexOf('label: "Staff"') < people.indexOf('label: "Academics"'),
    "People & Learning keeps Students, Classes, Subjects, Staff, Academics order",
  );
  // Exactly one Staff entry in the whole configuration.
  assert.equal(shell.split('label: "Staff"').length - 1, 1, "Staff appears once");
});

test("admin academics sidebar group is ordered, collapsible and opens for the active child", () => {
  const shell = read("src/components/layout/AdminShell.jsx");
  const layout = read("src/components/layout/WebLayout.jsx");
  const css = read("src/components/layout/WebLayout.module.css");

  // One Academics group holds the six exam-area entries in reference order.
  assert.match(shell, /label: "Academics"/);
  const itemsBlock = shell.match(/label:\s*"Academics"[\s\S]*?items:\s*\[(.*?)\s*\],\s*\},/s)?.[1] ?? "";
  assert.ok(itemsBlock, "Academics items block missing");
  const tos = [...itemsBlock.matchAll(/to: "([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(tos, [
    "/admin/academic-calendar",
    "/admin/exam-settings",
    "/admin/examinations",
    "/admin/marks-entry",
    "/admin/exam-results",
    "/admin/promotion",
  ]);
  // The six exist exactly once each — grouped, not duplicated as flat entries.
  for (const to of tos) {
    const count = shell.split(`to: "${to}"`).length - 1;
    assert.equal(count, 1, `${to} should appear exactly once`);
  }

  // Active child auto-expands its group on mount and on later navigation,
  // while a manual toggle can still close it.
  assert.match(layout, /function openGroupsFor\(navItems, pathname\)/);
  assert.match(layout, /function isChildActive\(item, pathname\)/);
  assert.match(layout, /useState\(\(\) =>\s*openGroupsFor\(navItems, location\.pathname\),?\s*\)/);
  assert.match(layout, /const expanded = !!openGroups\[item\.label\]/);
  assert.match(layout, /\{!compact && expanded && \(/);
  // Group open state: compact mode uses flyout label, expanded mode uses openGroups
  assert.match(layout, /const groupOpen = compact \? flyout\?\.label === item\.label : expanded/);
  assert.match(layout, /aria-expanded=\{groupOpen\}/);
  assert.match(layout, /aria-controls=\{groupOpen \? \(compact \? flyoutId : groupId\) : undefined\}/);
  assert.match(layout, /ChevronDown/);

  // Group + section styles reuse the sidebar token set.
  for (const cls of ["navSection", "navSectionLabel", "navGroup", "navGroupToggle", "navGroupItems", "navChevron"]) {
    assert.ok(css.includes(`.${cls}`), `missing .${cls} style`);
  }
  assert.match(css, /\.navLink\.navLinkActive\s*\{[\s\S]*?background:\s*var\(--sidebar-active-bg\)/);
});

test("the desktop sidebar collapses to an icon rail with tooltips and a flyout", () => {
  const layout = read("src/components/layout/WebLayout.jsx");
  const css = read("src/components/layout/WebLayout.module.css");

  // Preference is persisted, and the rail is desktop-only.
  assert.match(layout, /const COLLAPSED_KEY = "schoolers\.sidebar\.collapsed"/);
  assert.match(layout, /useState\(readCollapsedPreference\)/);
  assert.match(layout, /window\.localStorage\.setItem\(COLLAPSED_KEY, collapsed \? "1" : "0"\)/);
  assert.match(layout, /const compact = collapsible && collapsed && !isMobile/);
  assert.match(layout, /aria-label=\{collapsed \? "Expand sidebar" : "Collapse sidebar"\}/);

  // Icon-only rail keeps labels at hand through aria-label + tooltip, and the
  // nested group opens as a fixed flyout instead of inline children.
  assert.match(layout, /function navAriaLabel\(item\)/);
  assert.match(layout, /aria-label=\{navAriaLabel\(item\)\}/);
  assert.match(layout, /`\$\{item\.label\}, \$\{item\.badge\} unread`/);
  assert.match(layout, /className=\{styles\.tooltip\}/);
  assert.match(layout, /className=\{styles\.flyout\}/);
  assert.match(layout, /data-nav-flyout-trigger/);
  assert.match(css, /\.sidebarCollapsed\s*\{[\s\S]*?width:\s*var\(--sidebar-collapsed-width\)/);
  assert.match(css, /\.sidebarCollapsed \.navLabel[\s\S]*?display:\s*none/);
  assert.match(css, /\.tooltip\s*\{[\s\S]*?position:\s*fixed/);
  assert.match(css, /\.flyout\s*\{[\s\S]*?position:\s*fixed/);
});

test("staff navigation and profile/sign-out use the shared shell configuration", () => {
  const shell = read("src/components/layout/StaffShell.jsx");
  for (const route of ["/staff/broadcast", "/staff/gallery", "/staff/report"]) {
    assert.ok(shell.includes(`to: "${route}"`), `StaffShell lost ${route}`);
  }
  assert.match(shell, /<WebLayout navItems=\{NAV\} portalLabel="STAFF PORTAL">/);
  const layout = read("src/components/layout/WebLayout.jsx");
  assert.match(layout, /staff:\s*"\/staff\/profile"/);
  assert.match(layout, /<span className=\{styles\.navLabel\}>My Profile<\/span>/);
  assert.match(layout, /<span className=\{styles\.navLabel\}>Sign Out<\/span>/);
});

test("staff and parent screens use semantic shared page headers", () => {
  // A page may compose a shared profile/report component that renders the
  // header itself; that keeps one <h1> and one Download action rather than a
  // duplicate header at the route and in the component.
  const selfSummary = read("src/components/profile/StaffSelfSummary.jsx");
  for (const page of pageFiles) {
    const text = read(page);
    const delegatesHeader = /<StaffSelfSummary\b/.test(text) && /<PageHeader\b/.test(selfSummary);
    assert.ok(
      /<PageHeader\b/.test(text) || delegatesHeader,
      `${page} should render the shared page header`
    );
  }
  // The shared profile page renders its own heading, so it still ships one
  // semantic <h1> without the route duplicating it.
  assert.match(read("src/pages/UserProfile.jsx"), /<ProfileWorkspace\b/);
  assert.match(read("src/pages/profile/ProfileWorkspace.jsx"), /<h1\b/);
});

test("Staff and Parent code has no inline styles, hard-coded colors, px values, overrides or emoji icons", () => {
  const scopedFiles = [
    ...pageFiles,
    ...filesIn("src/pages/parent", ".module.css"),
    ...filesIn("src/pages/staff", ".module.css"),
    "src/components/layout/ParentShell.jsx",
    "src/components/layout/ParentShell.module.css",
    "src/components/layout/StaffShell.jsx",
    ...filesIn("src/components/parent", ".jsx"),
    ...filesIn("src/components/parent", ".module.css"),
    "src/components/ui/RichTextEditor.jsx",
    "src/components/ui/RichTextEditor.module.css",
  ];
  const scopedSource = scopedFiles.map(read).join("\n");
  assert.doesNotMatch(scopedSource, /style\s*=\s*\{\{/i);
  assert.doesNotMatch(scopedSource, /#[0-9a-fA-F]{3,8}\b/);
  assert.doesNotMatch(scopedSource, /\b\d+(?:\.\d+)?px\b/i);
  assert.doesNotMatch(scopedSource, /!important/i);
  assert.doesNotMatch(scopedSource, /\p{Extended_Pictographic}/u);
});

test("shared portal shell keeps its responsive drawer and desktop sidebar breakpoints", () => {
  const layout = read("src/components/layout/WebLayout.jsx");
  const css = read("src/components/layout/WebLayout.module.css");
  assert.match(css, /@media \(max-width: 1023px\)/);
  assert.match(css, /@media \(min-width: 1024px\)/);
  assert.match(layout, /event\.key === "Escape"/);
  assert.match(layout, /event\.key !== "Tab"/);
  assert.match(layout, /toggleButton\.focus\(\)/);
  assert.match(layout, /aria-modal=\{isMobile && drawerOpen \? "true" : undefined\}/);
});

test("new portal surfaces and text styles inherit light-surface tokens", () => {
  assert.match(read("src/components/ui/Card.module.css"), /color:\s*var\(--color-text\)/);
  assert.match(read("src/pages/parent/ParentHome.module.css"), /color:\s*var\(--color-text\)/);
  const broadcast = read("src/pages/staff/StaffBroadcast.module.css");
  assert.match(broadcast, /background:\s*var\(--color-surface-raised\)/);
  assert.match(broadcast, /color:\s*var\(--color-text\)/);
  assert.match(broadcast, /--surface-text-muted:\s*var\(--color-text-muted\)/);
});

test("Staff and Parent light-surface foreground tokens meet WCAG AA", () => {
  const tokens = read("src/styles/tokens.css");
  const value = (name) => {
    const hex = tokens.match(new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})`))?.[1];
    assert.ok(hex, `missing color token ${name}`);
    return hex;
  };
  const lightBackgrounds = ["--color-surface", "--color-surface-raised", "--color-neutral-100"];
  const lightText = [
    "--color-text",
    "--color-text-muted",
    "--color-primary",
    "--color-secondary",
    "--color-success",
    "--color-warning",
    "--color-danger",
  ];
  for (const background of lightBackgrounds) {
    for (const foreground of lightText) {
      const ratio = contrast(value(foreground), value(background));
      assert.ok(ratio >= 4.5, `${foreground} on ${background} is ${ratio.toFixed(2)}:1`);
    }
  }
});

test("right-side drawers share one shell instead of cloning backdrop and focus logic", () => {
  // Every consumer that inlines a fixed backdrop + Escape handler is a bug:
  // the shared SideDrawer owns the backdrop, focus trap and focus restoration.
  const consumers = [
    "src/components/admin/StudentAddDrawer.jsx",
    "src/components/admin/StudentEditDrawer.jsx",
    "src/components/admin/StudentViewDrawer.jsx",
    "src/pages/teacher/reports/ReportDrawer.jsx",
    "src/components/parent/ParentGalleryDrawers.jsx",
    "src/components/parent/barter/BarterDrawers.jsx",
    "src/components/support/SupportStatusDrawer.jsx",
    "src/components/support/SupportTicketDrawer.jsx",
    "src/pages/profile/cards/drawers/DrawerShell.jsx",
    "src/pages/admin/AdminNotifications.jsx",
    "src/pages/admin/AdminClasses.jsx",
    "src/pages/admin/AdminExamSettings.jsx",
    "src/pages/admin/AdminTripHistory.jsx",
    "src/pages/teacher/TeacherGallery.jsx",
    "src/pages/teacher/TeacherResources.jsx",
  ];
  for (const file of consumers) {
    const source = read(file);
    assert.match(source, /import SideDrawer from /, `${file} must use the shared SideDrawer`);
    assert.ok(source.includes("<SideDrawer"), `${file} must render SideDrawer`);
  }
  // The portal-local clone is gone; new drawers must not resurrect it.
  assert.ok(!fs.existsSync(path.resolve("src/components/parent/ParentDrawer.jsx")));
  const shell = read("src/components/ui/SideDrawer.jsx");
  for (const token of ['role="dialog"', 'aria-modal="true"', "styles.backdrop", "styles.footer"]) {
    assert.ok(shell.includes(token), `SideDrawer is missing ${token}`);
  }
});
