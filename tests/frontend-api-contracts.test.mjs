import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const root = path.resolve(".");

function source(file) {
  return fs.readFileSync(path.join(root, file), "utf8");
}

function assertContains(file, patterns) {
  const text = source(file);
  for (const pattern of patterns) {
    assert.match(text, pattern, `${file} is missing ${pattern}`);
  }
}

test("shared Button keeps disabled actions visually distinct", () => {
  assert.match(
    source("src/components/ui/Button.module.css"),
    /\.button:disabled\s*\{[^}]*cursor:\s*not-allowed;[^}]*opacity:\s*0\.6;/s,
  );
});

test("shared pager keeps enabled, active, and disabled button colors distinct", () => {
  const styles = source("src/styles/global.css");
  assert.match(styles, /data-ui-surface="light"\].*?color:\s*var\(--color-neutral-700\)/s);
  assert.ok(styles.includes("not(.pager-num.is-active):disabled"));
  assert.match(styles, /color:\s*var\(--color-neutral-600\)/);
  assert.match(styles, /\.pager \.btn\.ghost\.pager-num\.is-active,[\s\S]*color: var\(--color-neutral-0\)/s);
  assert.match(styles, /\.pager\s*\{[^}]*padding:\s*var\(--space-3\) var\(--space-1\) var\(--space-1\)/s);
});

test("Pagination exposes surface and navigation labels", () => {
  const pagination = source("src/components/ui/Pagination.jsx");
  assert.match(pagination, /navigationLabel = "Pagination"/);
  assert.match(pagination, /surface = "light"/);
  assert.match(pagination, /aria-label=\{navigationLabel\}/);
  assert.match(pagination, /data-ui-surface=\{surface\}/);
  assert.match(source("src/components/gallery/GalleryView.jsx"), /surface="dark"/);
  assert.match(source("src/pages/admin/AdminLeave.jsx"), /"Pending leave requests pagination"/);
  assert.match(source("src/pages/admin/AdminLeave.jsx"), /"Leave history pagination"/);
});

test("global metadata font remains smaller than labels", () => {
  assert.match(source("src/styles/tokens.css"), /--font-size-meta:\s*0\.75rem;/);
});

test("FormField connects a single custom control through DOM and Fragment wrappers", () => {
  const field = source("src/components/ui/FormField.jsx");
  assert.match(field, /function countCustomControls\(children\)/);
  assert.match(field, /child\.type === Fragment \|\| typeof child\.type === "string"/);
  assert.match(field, /const wrappedCustomControl =[\s\S]*nativeControlCount === 0[\s\S]*customControlCount === 1/);
  assert.match(field, /const directCustomControl = topLevelChildren\.length === 1/);
  assert.match(field, /const canAssignCustomId = directCustomControl \|\| wrappedCustomControl/);
  assert.match(field, /customControl && canAssignCustomId/);
});

test("profile InfoCards identify their light UI surface", () => {
  assert.match(
    source("src/pages/profile/cards/InfoCard.jsx"),
    /<section[^>]*data-ui-surface="light"/,
  );
  assert.match(
    source("src/pages/profile/cards/ProfileSummaryCard.jsx"),
    /<section[^>]*data-ui-surface="light"/,
  );
});

function tokenColor(styles, name) {
  const value = styles.match(new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})`))?.[1];
  assert.ok(value, `missing hex color token ${name}`);
  return value;
}

function contrastRatio(first, second) {
  const luminance = (hex) => {
    const channels = [1, 3, 5].map((offset) => {
      const value = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255;
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
  };
  const values = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (values[0] + 0.05) / (values[1] + 0.05);
}

test("design tokens meet body-text contrast on light and dark surfaces", () => {
  const styles = source("src/styles/tokens.css");
  const value = (name) => tokenColor(styles, name);
  const lightSurfaces = ["--color-surface", "--color-surface-raised"].map(value);
  const darkSurfaces = ["--color-background", "--color-primary"].map(value);
  for (const surface of lightSurfaces) {
    for (const text of ["--color-text", "--color-text-muted", "--color-danger"]) {
      assert.ok(contrastRatio(value(text), surface) >= 4.5, `${text} lacks AA contrast on ${surface}`);
    }
  }
  for (const surface of darkSurfaces) {
    for (const text of ["--color-text-on-dark", "--color-text-muted-on-dark"]) {
      assert.ok(contrastRatio(value(text), surface) >= 4.5, `${text} lacks AA contrast on ${surface}`);
    }
    assert.ok(contrastRatio(value("--color-focus-on-dark"), surface) >= 3, `dark focus color lacks 3:1 contrast on ${surface}`);
  }
  for (const surface of lightSurfaces) {
    assert.ok(contrastRatio(value("--color-focus"), surface) >= 3, `focus color lacks 3:1 contrast on ${surface}`);
  }
});

test("admin staff, student, and class pages use tokenized responsive CSS modules", () => {
  const pages = [
    ["src/pages/admin/AdminStaff.jsx", "src/pages/admin/AdminStaff.module.css"],
    ["src/pages/admin/AdminStudents.jsx", "src/pages/admin/AdminStudents.module.css"],
    ["src/pages/admin/AdminClasses.jsx", "src/pages/admin/AdminClasses.module.css"],
  ];

  for (const [pagePath, stylesPath] of pages) {
    const page = source(pagePath);
    const styles = source(stylesPath);
    assert.match(page, /import styles from "\.\/Admin(?:Staff|Students|Classes)\.module\.css"/);
    assert.doesNotMatch(page, /style=\{\{/i, `${pagePath} should not use inline style objects`);
    assert.doesNotMatch(page, /#[0-9a-fA-F]{3,8}\b/, `${pagePath} should not hard-code colors`);
    assert.match(styles, /var\(--(?:color|space|font|radius)-/, `${stylesPath} should use design tokens`);
    assert.match(styles, /@media/, `${stylesPath} should include a responsive layout`);
    assert.doesNotMatch(styles, /#[0-9a-fA-F]{3,8}\b|!important/, `${stylesPath} should not reintroduce hard-coded colors or overrides`);
  }
});

test("every frontend API module is wired to its required backend surface", () => {
  assertContains("src/api/auth.js", [
    /\/auth\/login/,
    /\/auth\/me/,
    /\/auth\/forgot-password/,
    /\/auth\/forgot-password\/reset/,
    /\/auth\/change-password/,
    /current_password/,
    /new_password/,
    /otp/,
  ]);
  assertContains("src/api/academics.js", [/\/classes/, /\/subjects/, /\/periods/, /\/holidays/]);
  assertContains("src/api/attendance.js", [/\/attendance\/mark/, /\/attendance/]);
  assertContains("src/api/marks.js", [/\/marks\/student/, /\/marks\/class/, /\/marks\/\$\{studentId\}/]);
  assertContains("src/api/leave.js", [/\/leave/, /approve/, /reject/, /\/leave\/mine/]);
  assertContains("src/api/people.js", [/\/teachers/, /\/staff/, /\/parents/, /\/students/]);
  assertContains("src/api/transport.js", [/\/routes/, /\/vehicles/, /\/pilots/, /\/stops/, /students/, /\/routes\/mine/]);
  assertContains("src/api/schools.js", [/\/schools/, /features/, /status/, /stats/]);
  assertContains("src/api/reports.js", [/\/reports\/school/, /\/reports\/class/]);
  assertContains("src/api/notifications.js", [/\/notifications\/school/, /\/notifications\/\$\{id\}\/read/]);
  assertContains("src/api/barter.js", [/\/barter/]);
  assertContains("src/api/activities.js", [/\/activities/]);
  assertContains("src/api/communication.js", [/\/broadcasts/, /\/media/]);
  assertContains("src/api/website.js", [/\/website\/builder/, /\/builder\/draft/, /\/builder\/publish/, /\/builder\/assets/, /\/public\/sites\/by-name/, /\/public\/sites/]);
  assertContains("src/api/media.js", [/\/media/]);
  assertContains("src/api/uploads.js", [/\/schools\/\$\{schoolId\}\/upload/, /\/documents\/upload/, /School ID is required/]);
  assertContains("src/api/systemHealth.js", [/\/health/, /\/health\/services/]);
  assertContains("src/api/support.js", [
    /\/support\/tickets/,
    /\/support\/tickets\/\$\{ticketId\}/,
    /\/support\/tickets\/\$\{ticketId\}\/messages/,
    /\/support\/tickets\/\$\{ticketId\}\/status/,
  ]);
  assertContains("src/api/timetable.js", [
    /\/timetable\/class\/\$\{classId\}/,
    /\/timetable\/class\/\$\{classId\}\/period/,
    /\/timetable\/entry\/\$\{entryId\}/,
  ]);
});

test("trip history API paths are relative to the versioned API base URL", () => {
  const pilotTrips = source("src/api/trips.js");
  const transport = source("src/api/transport.js");

  assert.match(pilotTrips, /client\.get\("\/trips\/mine"/);
  assert.match(pilotTrips, /client\.get\(`\/trips\/mine\/\$\{tripId\}`\)/);
  assert.match(transport, /client\.get\("\/trips"/);
  assert.match(transport, /client\.get\(`\/trips\/\$\{tripId\}`\)/);
  assert.doesNotMatch(pilotTrips + transport, /\/api\/v1\/trips/);
});

test("admin and parent trip history are registered in portal navigation and routes", () => {
  assert.match(source("src/components/layout/AdminShell.jsx"), /to: "\/admin\/trips", icon: History, label: "Trip History"/);
  assert.match(source("src/components/layout/ParentShell.jsx"), /to: "\/parent\/trips", icon: History, label: "Trip History"/);
  assert.match(source("src/App.jsx"), /path="trips" element=\{\s*<FeatureRoute feature="route_enabled">\s*<AdminTripHistory \/>\s*<\/FeatureRoute>\s*\}/);
  assert.match(source("src/App.jsx"), /path="trips" element=\{<ParentTripHistory \/>\}/);
  assert.match(source("src/api/trips.js"), /getChildTripHistory = \(studentId, params\)/);
});

test("admin and teacher portals use shared outlet layouts", () => {
  const app = source("src/App.jsx");
  assert.match(app, /path="\/admin"/);
  assert.match(app, /<AdminShell \/>/);
  assert.match(app, /path="\/teacher"/);
  assert.match(app, /<TeacherShell \/>/);
  const layout = source("src/components/layout/WebLayout.jsx");
  assert.match(layout, /import \{ NavLink, Outlet,/);
  assert.match(layout, /\{children \?\? <Outlet \/>\}/);
  assert.match(layout, /aria-expanded=\{drawerOpen\}/);
  assert.match(layout, /event\.key === "Escape"/);
  assert.match(layout, /event\.key !== "Tab"/);
});

test("academics API exposes subject deactivation and reactivation (soft delete)", () => {
  const academics = source("src/api/academics.js");
  assert.match(academics, /deactivateSubject/);
  assert.match(academics, /activateSubject/);
});

test("gallery components render albums and a confirmation dialog for removal", () => {
  const gallery = source("src/components/gallery/GalleryView.jsx");
  assert.match(gallery, /album/);
  assert.match(gallery, /ConfirmDialog/);
  assert.match(gallery, /formatDateTime/);
  assert.match(gallery, /pendingDelete/);
  const primitives = source("src/components/ui/Primitives.jsx");
  assert.match(primitives, /ConfirmDialog/);
});

test("timetable API uses entry updates for subject, teacher, and time changes", () => {
  const timetable = source("src/api/timetable.js");
  assert.match(timetable, /client\.patch\(`\/timetable\/entry\/\$\{entryId\}`, data\)/);
  assert.doesNotMatch(source("src/pages/admin/AdminTimetable.jsx"), /academicsApi\.updatePeriod/);
});

test("key frontend workflows remain represented by application routes", () => {
  const app = source("src/App.jsx");
  for (const route of ["/login", "/site/:schoolId", "/website/:schoolName"]) {
    assert.ok(app.includes(`path="${route}"`), `route ${route} is not registered`);
  }
  const routeGroups = {
    parent: ["home", "pickdrop", "attendance", "timetable", "marks", "gallery", "leave", "barter"],
    teacher: ["dashboard", "attendance", "marks", "timetable", "broadcast", "gallery", "report"],
    staff: ["broadcast", "gallery", "report"],
    admin: ["dashboard", "classes", "timetable", "gallery", "broadcast", "students", "staff", "routes", "leave", "website", "build-your-site", "my_website2", "notifications", "support"],
    pilot: ["pickdrop", "broadcast", "leave", "report"],
    master: ["schools", "schools/:schoolId", "system-health", "support", "accounts"],
  };
  for (const [role, routes] of Object.entries(routeGroups)) {
    const portalRoute = ["teacher", "admin", "staff", "parent"].includes(role)
      ? `path="/${role}"`
      : `path="/${role}/*"`;
    assert.ok(app.includes(portalRoute), `route group /${role} is not registered`);
    for (const route of routes) {
      assert.ok(app.includes(`path="${route}"`), `route /${role}/${route} is not registered`);
    }
  }
});

test("public website is reachable by school slug after builder publish", () => {
  const app = source("src/App.jsx");
  assert.ok(app.includes('path="/website/:schoolName"'), "public website slug route is not registered");
  const website = source("src/api/website.js");
  assert.match(website, /client\.get\(`\/website\/\$\{schoolId\}`\)/);
  assert.match(website, /readLocalWebsiteDraft\(window\.localStorage, schoolId\)/);
  assert.match(website, /catch \(error\) \{[\s\S]*?readLocalWebsiteDraft\(window\.localStorage, schoolId\)/);
  assert.match(website, /if \(!localDraft\) throw error/);
  assert.match(website, /client\.put\("\/website\/builder\/draft", content\)/);
  assert.match(website, /client\.post\("\/website\/builder\/publish"\)/);
  assert.match(website, /form\.append\("file", file\)/);
  assert.match(website, /client\.post\("\/website\/builder\/assets", form\)/);
  assert.match(website, /client\.get\("\/website\/queries"\)/);
  assert.match(website, /axios\.post\(`\$\{BASE_URL\}\/public\/sites\/\$\{schoolId\}\/queries`, payload\)/);
  assert.match(website, /\/website\/builder\/publish/);
  assert.match(website, /\/public\/sites\/by-name/);
  assert.match(website, /axios\.get\(`\$\{BASE_URL\}\/public\/sites\/\$\{schoolId\}`\)/);
  const publicPage = source("src/pages/PublicWebsite.jsx");
  assert.match(publicPage, /getPublicSiteByName/);
  assert.match(publicPage, /submitWebsiteQuery\(site\.school_id, payload\)/);
  assert.match(publicPage, /getPublicSite\(/);
  assert.match(publicPage, /nodes=\{site\.nodes\}/);
  assert.match(publicPage, /canvasSize=\{site\.canvas_size\}/);
  assert.doesNotMatch(publicPage, /PublicSiteView/);
});

test("admin website builder saves and publishes the canvas through the API", () => {
  const builder = source("src/pages/admin/AdminWebsiteBuilder.jsx");
  assert.match(builder, /websiteApi\.getBuilderState\(user\?\.schoolId\)/);
  assert.match(builder, /websiteApi\.saveBuilderDraft\(content\)/);
  assert.match(builder, /websiteApi\.publishBuilderSite\(\)/);
  assert.match(builder, /const draft = await websiteApi\.saveBuilderDraft\(content\);[\s\S]*?const site = await websiteApi\.publishBuilderSite\(\)/);
  assert.match(builder, /Publish website/);
  assert.match(builder, /getPublicSite|publicSitePath/);
  assert.doesNotMatch(builder, /writeWebsiteBuilderDraft\(window\.localStorage/);
  assert.match(builder, /serializeWebsiteBuilderContent\(document/);
  assert.match(builder, /tagline: document\.settings\?\.tagline/);
  assert.match(builder, /logoUrl: document\.settings\?\.logoUrl/);
  const model = source("src/utils/websiteBuilder.js");
  assert.match(model, /school_name: normalized\.schoolName/);
  assert.match(model, /canvas_size: normalized\.canvasSize/);
  assert.match(model, /settings: normalized\.settings/);
  assert.match(model, /pending_testimonials: normalized\.pendingTestimonials/);
  assert.match(builder, /apiErrorMessage\(error\)/);
  assert.match(builder, /disabled=\{publishing \|\| !savedDraft \|\| dirty \|\| Boolean\(previewDraft\)\}/);
  assert.match(builder, /websiteApi\.getWebsiteQueries\(\)/);
  assert.match(builder, /User queries/);
  assert.match(builder, /setPreviewDraft\(null\);\s*setShowPreview\(true\)/);
});

test("student records capture photo, identity numbers, and documents in the roster workflow", () => {
  const students = source("src/pages/admin/AdminStudents.jsx");
  const drawers = [
    source("src/components/admin/StudentEditDrawer.jsx"),
    source("src/components/admin/StudentAddDrawer.jsx"),
  ].join("\n");
  // DocumentUpload and ImageUpload are used in the roster page flow (add/edit drawers)
  assert.match(drawers, /DocumentUpload/);
  assert.match(drawers, /ImageUpload/);
  assert.match(drawers, /aadhaar_number/);
  assert.match(drawers, /birth_certificate_number/);
  assert.match(drawers, /photo_url/);
  assert.match(drawers, /documents/);
  // Uploads need the school id from the authenticated admin — the page must
  // pull the current user from AuthContext (regression: missing useAuth
  // caused a blank screen at /admin/students).
  assert.match(students, /useAuth\(\)/);
  assert.match(students, /user\?\.schoolId/);
  assert.match(source("src/components/ui/DocumentUpload.jsx"), /uploadDocument/);
});

test("role shells and feature pages are imported by the application", () => {
  const app = source("src/App.jsx");
  for (const component of [
    "Login", "PublicWebsite", "ParentHome", "TeacherDashboard", "AdminDashboard",
    "AdminTimetable", "AdminBroadcast", "AdminRoutes",
    "MasterSchools", "MasterSystemHealth",
    "ParentVehicleStatus",
  ]) {
    assert.match(app, new RegExp(`import ${component} from`), `${component} is not imported`);
  }
});

test("authentication persists and clears the complete session lifecycle", () => {
  const auth = source("src/context/AuthContext.jsx");
  assert.match(auth, /schoolers_access_token/);
  assert.match(auth, /schoolers_refresh_token/);
  assert.match(auth, /schoolers_user/);
  assert.match(auth, /localStorage\.clear\(\)/);
  assert.match(auth, /setUser\(null\)/);
});

test("stale access tokens are refreshed before protected requests start", () => {
  const clientSource = source("src/api/client.js");
  assert.match(clientSource, /const REFRESH_SKEW_MS = 30_000/);
  assert.match(clientSource, /function tokenNeedsRefresh\(token\)/);
  assert.match(clientSource, /client\.interceptors\.request\.use\(async/);
  assert.match(clientSource, /await refreshAccessToken\(\)/);
  // The reactive 401 retry remains as the fallback for a token that expires
  // between the request interceptor and the server handling the call.
  assert.match(clientSource, /original\._retry = true/);
  assert.match(clientSource, /status === 401/);
});

test("pilot broadcast is a routed tab that sends school-scoped broadcasts", () => {
  assertContains("src/App.jsx", [/import PilotBroadcast from/, /path="broadcast" element=\{<PilotBroadcast \/>\}/]);
  assertContains("src/pages/pilot/PilotBroadcast.jsx", [
    /scope: "school"/,
    /communicationApi\.createBroadcast/,
  ]);
});

test("pilot Vehicle Status is the landing page and Pickup/Drop is no longer a separate screen", () => {
  const app = source("src/App.jsx");
  const shell = source("src/components/layout/PilotShell.jsx");
  assert.match(app, /pilot: "\/pilot\/current-status"/);
  assert.match(source("src/pages/Login.jsx"), /pilot: "\/pilot\/current-status"/);
  assert.match(source("src/pages/UserProfile.jsx"), /pilot: "\/pilot\/current-status"/);
  assert.match(app, /<Route path="current-status" element=\{<VehicleCurrentStatus \/>}/);
  assert.doesNotMatch(app, /<Route path="pickdrop" element=\{<Pilot/);
  assert.doesNotMatch(shell, /\/pilot\/pickdrop|label: "Pick & Drop"/);
  assert.ok(shell.indexOf('to: "/pilot/current-status"') < shell.indexOf('to: "/pilot/broadcast"'));
  const vehicleStatus = source("src/pages/pilot/VehicleCurrentStatus.jsx");
  assert.match(vehicleStatus, /setActivityMode\("pickup"\)/);
  assert.match(vehicleStatus, /setActivityMode\("drop"\)/);
  assertContains("src/pages/pilot/PilotBroadcast.jsx", [/PilotShell/]);
  assertContains("src/pages/pilot/PilotLeave.jsx", [/PilotShell/]);
});

test("parent vehicle status is selected-child scoped and shows persisted route and activity data", () => {
  assertContains("src/App.jsx", [
    /path="vehicle-status" element=\{<ParentVehicleStatus \/>}/,
    /path="pickdrop" element=\{<Navigate to="\/parent\/vehicle-status"/,
  ]);
  assertContains("src/api/transport.js", [
    /getMyChildVehicleStatus/,
    /\/routes\/mine\/\$\{studentId\}\/vehicle-status/,
  ]);
  assertContains("src/api/trips.js", [/getChildTripHistory/]);
  assertContains("src/components/layout/ParentShell.jsx", [
    /label: "Transport"/,
    /\/parent\/vehicle-status/,
    /label: "Vehicle Status"/,
    /\/parent\/trips/,
  ]);
  assertContains("src/context/ParentContext.jsx", [/myChildren\(\)/, /selectedChild/]);
  assertContains("src/pages/parent/ParentVehicleStatus.jsx", [
    /getMyChildVehicleStatus\(child\.student_id\)/,
    /My Child’s Transport Activity/,
    /Route Progress/,
    /Journey History/,
    /is_child_pickup|is_child_drop/,
    /setInterval\(refetch, POLL_MS\)/,
    /not GPS tracking/,
    /No transport service assigned to this child\./,
  ]);
  assertContains("src/pages/parent/ParentVehicleStatus.module.css", [
    /\.timelineViewport\s*\{[^}]*overflow-x:\s*auto/s,
    /@media \(max-width: 48rem\)/,
    /@media \(max-width: 34rem\)/,
  ]);
  assert.match(source("src/api/people.js"), /myChildren = \(\) => client\.get\("\/parents\/me\/children"\)/);
  const shell = source("src/components/layout/ParentShell.jsx");
  assert.match(shell, /to: "\/parent\/vehicle-status"/, "ParentShell lacks Vehicle Status");
  const home = source("src/pages/parent/ParentHome.jsx");
  assert.match(home, /\/parent\/vehicle-status/);
});

test("parent vehicle status is read-only and has no sibling roster or operations", () => {
  const page = source("src/pages/parent/ParentVehicleStatus.jsx");
  for (const [key, label] of [
    ["Scheduled", "Scheduled"],
    ["Running", "Running"],
    ["Delayed", "Delayed"],
    ["At Stop", "At Stop"],
    ["Completed", "Completed"],
    ["Cancelled", "Cancelled"],
    ["picked_up", "Picked Up"],
    ["dropped", "Dropped"],
  ]) {
    assert.ok(page.includes(key), `missing ${key} status`);
    assert.ok(page.includes(label), `missing status label ${label}`);
  }
  assert.doesNotMatch(page, /updatePickupStatus/, "parents must not flip pilots' status");
  assert.doesNotMatch(page, /\.post\(|\.patch\(|\.delete\(/, "parent page must not mutate route data");
  assert.doesNotMatch(page, /students\.map|student_name.*student_name/, "parent page must not render a route roster");
});

test("parent vehicle status distinguishes request errors from a child with no transport assignment", () => {
  const page = source("src/pages/parent/ParentVehicleStatus.jsx");
  assert.match(page, /\{error && <ErrorBanner message=\{error\} \/>}/);
  assert.match(page, /\{journey && !journey\.has_transport_assignment &&/);
  assert.match(page, /\{journey\?\.has_transport_assignment &&/);
});

test("pilot and parent shells use the shared drawer-based web layout on every screen", () => {
  assertContains("src/hooks/useIsWide.js", [/min-width: \$\{breakpoint\}px/]);
  for (const file of ["src/components/layout/PilotShell.jsx", "src/components/layout/ParentShell.jsx"]) {
    const shell = source(file);
    assert.match(shell, /<WebLayout[^>]*navItems=\{/);
    assert.match(shell, /portalLabel="(?:PILOT|PARENT) PORTAL"/);
    assert.doesNotMatch(shell, /MobileLayout/);
    assert.doesNotMatch(shell, /useIsWide\(\)/);
  }
  assertContains("src/components/layout/PilotShell.jsx", [/WebLayout/, /portalLabel="PILOT PORTAL"/]);
  assertContains("src/components/layout/ParentShell.jsx", [/WebLayout/, /portalLabel="PARENT PORTAL"/, /NAV/]);
});

test("parent pages keep per-child selection in every layout", () => {
  const shell = source("src/components/layout/ParentShell.jsx");
  assert.match(shell, /setSelectedChildId\(Number\(e\.target\.value\)\)/);
  assert.match(shell, /selectedChildId/);
});

test("admin broadcast history uses direction tabs and teacher history separates sent, drafts and received", () => {
  assertContains("src/pages/admin/AdminBroadcast.jsx", [
    /Posted by Me \/ School/,
    /Received Broadcasts/,
    /splitBroadcastsByAuthor\(filteredBroadcasts, user\)/,
    /role="tablist"/,
    /Apply Filters/,
    /View Details/,
  ]);
  assertContains("src/pages/admin/AdminBroadcast.module.css", [
    /grid-template-columns:\s*repeat\(4,\s*minmax\(0,\s*1fr\)\)/,
    /@media \(max-width: 48rem\)/,
  ]);
  assertContains("src/pages/teacher/TeacherBroadcasts.jsx", [
    /const activeTab/,
    /receivedItems/,
    /activeTab === "received"/,
    /publication_status === "draft"/,
    /isOwnBroadcast\(item, user\)/,
    /Continue editing/,
    /<RightDrawer/,
    /PAGE_SIZE = 10/,
  ]);
  const history = source("src/pages/teacher/TeacherBroadcasts.jsx");
  assert.doesNotMatch(history, /senderNameOf\(item\) === myName/);
  assert.doesNotMatch(history, /senderNameForUser/);
  assertContains("src/pages/admin/AdminBroadcast.module.css", [
    /grid-template-columns:\s*repeat\(4,\s*minmax\(0,\s*1fr\)\)/,
    /@media \(max-width: 48rem\)/,
  ]);
  assertContains("src/pages/teacher/TeacherBroadcasts.module.css", [/@media \(max-width: 46rem\)/]);
});

test("parent home renders school announcements from the parent feed", () => {
  assertContains("src/components/ui/BroadcastFeed.jsx", [/listitem/, /sender_name/, /broadcast_id/]);
  assertContains("src/pages/parent/ParentHome.jsx", [
    /communicationApi\.parentAnnouncements\(\{/,
    /announcementView/,
    /School Announcements/,
  ]);
});

test("parent home shows the selected child's timetable for today", () => {
  assertContains("src/pages/parent/ParentHome.jsx", [
    /timetableApi\.classTimetableDay\(selectedChild\.class_id, todayKey\)/,
    /academicsApi\.listSubjects\(\)/,
    /academicsApi\.listPeriods\(\)/,
    /todaySchedule\(day, subjectNames, periodById\)/,
    /nextClass\(schedule, now\)/,
    /Today's Timetable/,
    /row\.timeLabel/,
    /No timetable has been published for this class yet\./,
  ]);
});

test("parent timetable page shows the selected child's class week", () => {
  assertContains("src/pages/parent/ParentTimetable.jsx", [
    /useParentContext/,
    /selectedChild\?\.class_id/,
    /\.classTimetableWeek\(classId, weekStart\)/,
    /mergeWeekColumns\(buildWeekColumns\(weekStart\), week\)/,
    /TimetableWeekHeader/,
    /<TimetableWeekToolbar\b/,
    /No timetable has been published for this class yet\./,
  ]);
  const shell = source("src/components/layout/ParentShell.jsx");
  assert.match(shell, /to: "\/parent\/timetable"/, "ParentShell lacks the Timetable tab");
});

test("parent timetable review fixes keep scope, breaks, views and PDF aligned", () => {
  const page = source("src/pages/parent/ParentTimetable.jsx");
  const styles = source("src/pages/parent/ParentTimetable.module.css");
  const datePicker = source("src/components/ui/DatePicker.jsx");
  for (const token of [
    "const timetableScope = `${classId}:${weekStart}`;",
    "weekResult?.scope === timetableScope",
    "if (column.isHoliday && !entry.is_holiday_override) return;",
    "isHolidayOverride: Boolean(column.isHoliday && entry.is_holiday_override)",
    "const breakPeriodIds = useMemo(() => {",
    "if (breakPeriodIds.has(String(lesson.entry.period_id))) return;",
    "(lesson.date === todayIso && lesson.endMinutes <= nowMinutes)",
    "formatWeekRangeLabel(weekStart, visibleColumns.length)",
    "if (!entry || (column.isHoliday && !entry.is_holiday_override)) return null;",
    "entryTimeLabel: (entry, periodId) => {",
    "periodLabel: (periodId) => {",
    "setExportError(\"Could not export the timetable PDF. Please try again.\");",
    "role=\"group\" aria-label=\"Timetable view\"",
    "aria-pressed={view === \"week\"}",
    "triggerLabel=\"Open week calendar\"",
    "tabIndex={-1}",
  ]) {
    assert.ok(page.includes(token), `${token} is required`);
  }
  assert.match(styles, /\.weekRange :global\(\[data-date-picker-root\]\) > button \{[\s\S]*opacity: 0/);
  assert.ok(!/display:\s*none/.test(
    styles.match(/\.weekRange :global\(\[data-date-picker-root\]\) > button \{[\s\S]*?\}/)?.[0] || ""
  ), "the date picker trigger must remain keyboard reachable");
  assert.match(datePicker, /triggerLabel = "Open calendar"/);
});

test("parent home lays out the timetable, performance and leave panels beside announcements and notifications", () => {
  const home = source("src/pages/parent/ParentHome.jsx");
  const styles = source("src/pages/parent/ParentHome.module.css");
  for (const heading of [
    "Today's Timetable",
    "Latest Academic Performance",
    "Pending Leave Requests",
    "School Announcements",
    "Recent Notifications",
  ]) {
    assert.ok(home.includes(heading), `parent home is missing the ${heading} panel`);
  }
  // The mid row carries timetable + performance + leave, the bottom row pairs
  // announcements with notifications.
  assert.match(home, /styles\.midRow/);
  assert.match(home, /styles\.bottomRow/);
  assert.match(styles, /\.midRow\s*\{[^}]*grid-template-columns:/s);
  assert.match(
    styles,
    /\.bottomRow\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1\.2fr\)\s+minmax\(0,\s*1fr\)/s
  );
  // "View All" expands the in-card list instead of routing to a page that the
  // parent portal does not have.
  assert.match(home, /showAllAnnouncements/);
  assert.match(home, /showAllNotifications/);
  assert.match(styles, /@media \(max-width: 68rem\)/);
  assert.match(styles, /@media \(max-width: 48rem\)/);
});

test("parent home status cards and panels derive live data for the selected child", () => {
  const home = source("src/pages/parent/ParentHome.jsx");
  const helpers = source("src/utils/parentDashboard.js");
  // Every panel converges on real API data for the selected child.
  assert.match(home, /attendanceApi\.getAttendance\(selectedChild\.student_id\)/);
  assert.match(home, /marksApi\.studentMarks\(selectedChild\.student_id\)/);
  assert.match(home, /communicationApi\.parentNotifications\(\{/);
  assert.match(home, /leaveApi\.listMine\(\)/);
  assert.match(home, /transportApi\.getMyPickdropStatus\(\)/);
  // Barter is not part of the dashboard.
  assert.doesNotMatch(home, /barter|Barter/);
  // Summaries are computed from fetched records, never static copy.
  assert.match(home, /attendanceOverview\(attendance, selectedChild, now\)/);
  assert.match(home, /academicPerformance\(marks, subjectNames\)/);
  assert.match(home, /leaveOverview\(leaves, selectedChild\?\.name\)/);
  assert.match(home, /transportStatus\(pickdropRow\)/);
  assert.match(home, /formatRelativeTime\(item\.created_at, now\)/);
  assert.match(home, /pickdropStopText\(pickdropRow, now\)/);
  assert.match(helpers, /\.filter\(\(row\) => normalizeAttendance\(row\.status\) === "Present"\)/);
  assert.match(helpers, /typeof mark\.score !== "number"/);
  assert.match(helpers, /leave\.status === "Pending"/);
  // Each panel links to the real parent route that owns the full record.
  for (const route of [
    "/parent/vehicle-status",
    "/parent/attendance",
    "/parent/timetable",
    "/parent/report",
    "/parent/leave",
  ]) {
    assert.ok(home.includes(route), `missing dashboard link to ${route}`);
  }
  assert.match(helpers, /\/parent\/gallery/);
  assert.match(home, /resolveMediaUrl\(selectedChild\.photo_url\)/);
});

test("parent leave history reads the parent-scoped /leave/mine endpoint", () => {
  assertContains("src/api/leave.js", [/listMine = \(\) => client\.get\("\/leave\/mine"\)/]);
  assertContains("src/pages/parent/ParentLeave.jsx", [/leaveApi\.listMine\(\)/]);
  assertContains("src/pages/parent/ParentHome.jsx", [/leaveApi\.listMine\(\)/]);
});

test("marks API loads class marks and upserts scores", () => {
  assertContains("src/api/marks.js", [
    /classMarks\s*=\s*\(classId, term\)/,
    /\/marks\/class\/\$\{classId\}/,
    /params: \{ term \}/,
    /client\.put\(`\/marks\/\$\{studentId\}\/\$\{subjectId\}`/,
  ]);
});

test("teacher marks page preloads subject names and saved scores before editing", () => {
  assertContains("src/pages/teacher/TeacherMarks.jsx", [
    /academicsApi\.listSubjects\(\)/,
    /marksApi\.classMarks\(selectedClassId, term\)/,
    /academicsApi\.listAcademicPeriods\(Number\(periodYearId\)\)/,
    /subjectName\[subId\]/,
    /`\$\{m\.student_id\}:\$\{m\.subject_id\}`/,
    /current != null \? current : "—"/,
    /setScoreInput\(current != null \? String\(current\) : ""\)/,
    /marksApi\.upsertMark\(studentId, subjectId, term, score\)/,
  ]);
  const page = source("src/pages/teacher/TeacherMarks.jsx");
  assert.doesNotMatch(page, /"Term 1"/);
  assert.doesNotMatch(page, /Subj #\{subId\}\s*<\/th>/);
  assert.match(page, /subjectName\[id\] \|\| `Subj #\$\{id\}`/);
});

test("teacher marks save shows the new score immediately and refreshes server data", () => {
  assertContains("src/pages/teacher/TeacherMarks.jsx", [
    /if \(t === term\) map\[`\$\{sId\}:\$\{subId\}`\] = score;/,
    /refetchMarks\(\)/,
    /setExtraScores\(\(prev\) => \(\{ \.\.\.prev,/,
  ]);
});

test("teacher marks redesign replaces visible marks routes but keeps legacy aliases", () => {
  assertContains("src/App.jsx", [
    /import TeacherMarksDashboard from "\.\/pages\/teacher\/TeacherMarksDashboard"/,
    /import TeacherMarksEntry from "\.\/pages\/teacher\/TeacherMarksEntry"/,
    /<Route path="academics\/marks" element=\{<TeacherMarksDashboard \/>\} \/>/,
    /<Route path="academics\/marks\/entry\/:sessionId" element=\{<TeacherMarksEntry \/>\} \/>/,
    /<Route path="marks" element=\{<TeacherMarksDashboard \/>\} \/>/,
    /<Route path="legacy\/marks" element=\{<TeacherMarks \/>\} \/>/,
    /<Route path="legacy\/marks-workspace" element=\{<TeacherMarksWorkspace \/>\} \/>/,
  ]);
});

test("teacher marks dashboard reads server rows and keeps corrections read-only", () => {
  assertContains("src/pages/teacher/TeacherMarksDashboard.jsx", [
    /marksApi\.teacherExaminations\(apiFilters\)/,
    /academicsApi\.listAcademicYears\(\)/,
    /academicsApi\.listAcademicPeriods\(Number\(periodYearId\)\)/,
    /academicsApi\.listExaminationTypes\(\)/,
    /const SUMMARY_CARDS = \[[\s\S]*?"upcoming"[\s\S]*?"pending_marks"[\s\S]*?"pending_corrections"[\s\S]*?\];/,
    /examinationRows\(examData\)/,
    /filterExaminationRows\(sessionRows, apiFilters, search\)/,
    /usePagination\(visibleRows, PAGE_SIZE\)/,
    /marksApi\.listMarkCorrectionRequests\(\)/,
    /Correction decisions are admin-only\. This view is read-only for teachers\./,
    /marksApi\.examResultsOverview\(resultsExamId, user\?\.schoolId\)/,
    /marksApi\.examResultsListing\(resultsExamId, listingParams\)/,
    /distributionFromRows\(items, "grade"\)/,
    /downloadResultBlob\(/,
  ]);
  const dashboard = source("src/pages/teacher/TeacherMarksDashboard.jsx");
  for (const forbidden of [
    /decideMarkCorrectionRequest/,
    /approveMarkCorrectionRequest/,
    /rejectMarkCorrectionRequest/,
    /\bApprove\b/,
    /\bReject\b/,
    /attachment/i,
    /Term 1/,
    /score >= 90/,
    /gradeFor/,
  ]) {
    assert.doesNotMatch(dashboard, forbidden, `dashboard must not contain ${forbidden}`);
  }
});

test("teacher marks entry gates submission, corrections, and import commits", () => {
  assertContains("src/pages/teacher/TeacherMarksEntry.jsx", [
    /marksApi\.sessionRoster\(sessionId\)/,
    /examinationRows\(examData\)\.find/,
    /academicsApi\.listGradeLevels\(gradeScaleId\)/,
    /rosterCounters\(roster\)/,
    /const COUNTER_CARDS = \[[\s\S]*?"passed"[\s\S]*?"failed"[\s\S]*?"average"[\s\S]*?\];/,
    /validateEntry\(row, draft\)/,
    /marksApi\.createSessionMark\(\{/,
    /marksApi\.updateSessionMark\(row\.mark_id, validated\)/,
    /setSubmitPrompt\(true\)/,
    /Students are still missing marks/,
    /marksApi\.submitSessionMarks\(sessionId\)/,
    /marksApi\.createMarkCorrectionRequest\(\{/,
    /Your proposed value is recorded as a request\. The mark stays unchanged/,
    /a teacher never decides requests/,
    /marksApi\.importTemplate\(sessionId\)/,
    /marksApi\.previewImport\(currentSessionId, currentFile\)/,
    /const previewValid = Boolean\(preview\?\.batch_id\) && previewInvalid === 0/,
    // The extra guard disables import commits while Review Marks is saving drafts.
    /disabled=\{!previewValid \|\| committing \|\| reviewing \|\| submittingPrep\}/,
    /marksApi\.commitImport\(preview\.batch_id\)/,
  ]);
  const entry = source("src/pages/teacher/TeacherMarksEntry.jsx");
  for (const forbidden of [
    /decideMarkCorrectionRequest/,
    /withholdMarks/,
    /\bApprove\b/,
    /\bReject\b/,
    /attachment/i,
    /Term 1/,
    /score >= 90/,
    /gradeFor/,
  ]) {
    assert.doesNotMatch(entry, forbidden, `marks entry must not contain ${forbidden}`);
  }
});

test("teacher marks redesign uses the shared tokenized responsive stylesheet", () => {
  for (const page of [
    "src/pages/teacher/TeacherMarksDashboard.jsx",
    "src/pages/teacher/TeacherMarksEntry.jsx",
  ]) {
    const text = source(page);
    assert.match(text, /import styles from "\.\/TeacherMarksRedesign\.module\.css"/);
  }
  const styles = source("src/pages/teacher/TeacherMarksRedesign.module.css");
  assert.match(styles, /var\(--(?:color|space|font|radius)-/);
  assert.match(styles, /@media \(max-width: 48rem\)/);
  assert.doesNotMatch(styles, /!important/);
});

test("teacher dashboard reads one session-scoped aggregate and covers every responsibility", () => {
  assertContains("src/api/reports.js", [
    /export const teacherDashboard = \(\) =>/,
    /client\.get\("\/reports\/teachers\/me\/dashboard"\)/,
  ]);
  assertContains("src/pages/teacher/TeacherDashboard.jsx", [
    /reportsApi\.teacherDashboard\(\)/,
    /Today's timetable/,
    /My classes/,
    /Attendance overview/,
    /Academic performance/,
    /Pending attendance/,
    /Pending marks/,
    /Class insights/,
    /Leave visibility/,
    /Upcoming activities/,
    /Recent Broadcasts/,
    /communicationApi\.listBroadcasts\(\)/,
    /useTeacherNotifications\(\)/,
    /user\?\.features\?\.examinations_enabled/,
    /snapshot\.marking_system/,
  ]);
  const dashboard = source("src/pages/teacher/TeacherDashboard.jsx");
  assert.doesNotMatch(dashboard, /BroadcastFeed|Announcements/);
  // It is a read-only snapshot: none of the workflow write calls may leak in.
  for (const forbidden of [
    "saveAttendanceSession",
    "submitAttendanceSession",
    "upsertMark",
    "createBroadcast",
    "timetableApi.updateEntry",
  ]) {
    assert.ok(!dashboard.includes(forbidden), `dashboard must not call ${forbidden}`);
  }
});

test("teacher timetable reads only the signed-in teacher's authorized schedules", () => {
  assertContains("src/api/timetable.js", [
    /export const teacherWeek = \(weekStart\) =>/,
    /client\.get\("\/timetable\/teacher\/me\/week", \{ params: weekStart \? \{ week_start: weekStart \} : \{\} \}\)/,
    /export const teacherDay = \(day\) =>/,
    /client\.get\("\/timetable\/teacher\/me\/day", \{ params: \{ day \} \}\)/,
    /export const classTimetableWeek = \(classId, weekStart\) =>/,
    /export const classTimetableDay = \(classId, day\) =>/,
  ]);
  assertContains("src/pages/teacher/TeacherTimetable.jsx", [
    /timetableApi\.teacherWeek\(weekStart\)/,
    /timetableApi\.teacherDay\(day\)/,
    /timetableApi\.classTimetableWeek\(authorizedClassId, weekStart\)/,
    /academicsApi\.listSubjects\(\)/,
    /academicsApi\.listPeriods\(\)/,
    /peopleApi\.listTeachers\(\)/,
    /subject_name \|\| subjectNameById/,
    /teacher_name \|\| teacherNameById/,
    /column\.entries\.map/,
  ]);
  const page = source("src/pages/teacher/TeacherTimetable.jsx");
  assert.doesNotMatch(page, /TeacherShell/);
  assert.doesNotMatch(page, /Subj #\{e\.subject_id\}/);
  // A response must belong to the selection that requested it; failures must
  // never leave a previous week/day/class visible under new controls.
  assert.equal((page.match(/clearOnChange: true, clearOnError: true/g) || []).length, 3);
  assert.match(page, /RequestError message=\{weekError\} onRetry=\{refetchWeek\}/);
  assert.match(page, /RequestError message=\{dayError\} onRetry=\{refetchDay\}/);
  assert.match(page, /RequestError message=\{classError\} onRetry=\{refetchClass\}/);
  assert.match(page, /!classEntries\.length/);
  assert.doesNotMatch(page, /!classPeriodRows\.length/);
});

test("teacher timetable is read-only while admin keeps write controls", () => {
  const teacher = source("src/pages/teacher/TeacherTimetable.jsx");
  for (const forbidden of [
    "timetableApi.createWeekPeriod",
    "timetableApi.updateEntry",
    "timetableApi.deleteEntry",
    "timetableApi.clearOverride",
    "Add period",
    "Save changes",
  ]) {
    assert.ok(!teacher.includes(forbidden), `teacher timetable must not contain ${forbidden}`);
  }
  assert.match(teacher, /timetableApi\.teacherWeek\(weekStart\)/);
  assert.match(teacher, /timetableApi\.teacherDay\(day\)/);
  assertContains("src/pages/admin/AdminTimetable.jsx", [
    /timetableApi\.createWeekPeriod/,
    /timetableApi\.updateEntry/,
    /timetableApi\.deleteEntry/,
    /openCell\(/,
  ]);
});

test("teacher timetable has four tabs, a shared drawer and no derived completion", () => {
  assertContains("src/pages/teacher/TeacherTimetable.jsx", [
    /import Tabs from "\.\.\/\.\.\/components\/ui\/Tabs"/,
    /import RightDrawer from "\.\.\/\.\.\/components\/ui\/RightDrawer"/,
    /label: "My Timetable"/,
    /label: "Daily Schedule"/,
    /label: "Class Timetable"/,
    /label: "Workload"/,
    /aria-label="View"/,
    /aria-label="Subject filter"/,
    /aria-label="Search timetable"/,
    /<RightDrawer/,
    /teacherEntryStatus\(entry, now\)/,
    /unfilteredEntryAt/,
    /Filtered out/,
    /entryTiming/,
    /countStatus\("Free"\)/,
    /role="tabpanel"/,
    /aria-labelledby="tab-/,
    /buildTimetablePdfModel\(/,
    /await downloadTimetablePdf\(model\)/,
    /disabled=\{exporting \|\| weekLoading \|\| Boolean\(weekError\)\}/,
    /window\.print\(\)/,
  ]);
  const page = source("src/pages/teacher/TeacherTimetable.jsx");
  assert.doesNotMatch(page, /Completed/);
  assert.match(page, /Earlier/);
  assert.match(page, /Upcoming/);
  assert.match(page, />Free</);
  assert.match(page, /Breaks not configured/);
});

test("teacher timetable uses a tokenized responsive stylesheet with print rules", () => {
  assertContains("src/pages/teacher/TeacherTimetable.jsx", [
    /import styles from "\.\/TeacherTimetable\.module\.css"/,
    /import \{ useAuth \} from "\.\.\/\.\.\/context\/AuthContext"/,
    /academicsApi\.listAcademicYears\(\)/,
    /className=\{`\$\{styles\.page\} printArea`\}/,
    /\{schoolLabel\} · \{teacherLabel\}/,
    /academicYearLabel \? `\$\{academicYearLabel\} · ` : ""/,
  ]);
  const css = source("src/pages/teacher/TeacherTimetable.module.css");
  assert.match(css, /var\(--font-sans\)/);
  assert.match(css, /var\(--color-accent\)/);
  assert.match(css, /@media \(max-width: 48rem\)/);
  assert.match(css, /grid-template-areas:/);
  assert.doesNotMatch(css, /\.timelineTime,\s*\.timelineMarker\s*\{\s*display: none/);
  assert.match(css, /@media print/);
  assert.match(css, /:global\(\.noPrint\)\s*\{[^}]*display: none/);
  assert.match(css, /:global\(\.printArea\)[\s\S]*?visibility: visible/);
});

test("teacher broadcasts follow the admin flow on a dedicated Broadcast page", () => {
  assertContains("src/components/layout/TeacherShell.jsx", [
    /to: "\/teacher\/broadcast"/,
    /icon:\s*Megaphone/,
    /label: "Sent Broadcasts"/,
  ]);
  assertContains("src/App.jsx", [/import TeacherBroadcast from/, /path="broadcast" element=\{<TeacherBroadcast \/>\}/]);
  assertContains("src/pages/teacher/TeacherBroadcast.jsx", [
    /TeacherShell/,
    /communicationApi\.createBroadcast/,
    /communicationApi\.listBroadcasts\(\)/,
    /RichTextEditor/,
    /useTeacherContext\(\)/,
    /classIds\.some\(/,
    /classes\.map/,
    /communicationApi\.uploadBroadcastAttachment/,
    /publication_status: "draft"/,
    /ConfirmDialog/,
  ]);
  const dashboard = source("src/pages/teacher/TeacherDashboard.jsx");
  assert.doesNotMatch(dashboard, /BroadcastFeed|Announcements/);
});

test("pagination caps every list at 25 records per page", () => {
  assertContains("src/components/ui/Pagination.jsx", [
    /export const PAGE_SIZE = 25/,
    // The optional reset key lets callers with briefly-clearing data keep the
    // current page; the two-argument contract remains unchanged.
    /export function usePagination\(items, pageSize = PAGE_SIZE(?:, resetKey)?\)/,
    /list\.slice\(start, start \+ pageSize\)/,
    /const firstItem = total \? start \+ 1 : 0/,
    /Showing \$\{formatNumber\(firstItem\)\}–\$\{formatNumber\(end\)\} of \$\{formatNumber\(total\)\}/,
    /pageCount <= 1/,
  ]);

  const paginatedPages = [
    "src/pages/admin/AdminStaff.jsx",
    "src/pages/admin/AdminTeachers.jsx",
    "src/pages/admin/AdminClasses.jsx",
    "src/pages/admin/AdminRoutes.jsx",
    "src/pages/admin/AdminNotifications.jsx",
    "src/components/gallery/GalleryView.jsx",
    "src/pages/master/MasterSchools.jsx",
    "src/pages/teacher/TeacherAttendance.jsx",
    "src/pages/teacher/TeacherMarks.jsx",
    "src/pages/teacher/TeacherBroadcasts.jsx",
    "src/pages/parent/ParentAttendance.jsx",
    "src/pages/parent/ParentMarks.jsx",
    "src/pages/parent/ParentLeave.jsx",
    "src/pages/parent/ParentBarter.jsx",
    "src/pages/pilot/PilotLeave.jsx",
  ];

  for (const file of paginatedPages) {
    // The marketplace is server-paged so records beyond the first page are
    // reachable; other lists still use the in-memory hook.
    if (file === "src/pages/teacher/TeacherBroadcasts.jsx") {
      assertContains(file, [/PAGE_SIZE = 10/, /pageItems\.map\(/, /<Pagination/]);
      continue;
    }
    const hook = file === "src/pages/parent/ParentBarter.jsx"
      ? /useServerPagination\(/
      : /usePagination\(/;
    assertContains(file, [hook, /\.pageItems\.map\(/, /<Pagination \{\.\.\./]);
  }

  // AdminStudents uses the shared directory pager with its 10/20/50 row options.
  assertContains("src/pages/admin/AdminStudents.jsx", [
    /usePagination\(/,
    /pager\.pageItems\.map/,
    /pageSizeOptions=\{\[10, 20, 50\]\}/,
    /total=\{pager\.total\}/,
  ]);
  assertContains("src/pages/admin/AdminClasses.jsx", [
    /drawerStudentPager\.pageItems\.map/,
    /drawerStudentPager\.start \+ idx \+ 1/,
  ]);

  // AdminLeave uses the shared pager for its independent Pending and History lists.
  assertContains("src/pages/admin/AdminLeave.jsx", [
    /usePagination\(/,
    /\.pageItems\.map\(/,
    /renderPagination\(pendingPager,/,
    /renderPagination\(historyPager,/,
    /pageSizeOptions=\{\[5, 10, 25\]\}/,
  ]);
  assert.doesNotMatch(
    source("src/pages/admin/AdminLeave.jsx"),
    /<option value="(?:50|100|250)">/,
  );
});

test("teacher marks rounds scores and guards unsaved edits on class switch", () => {
  assertContains("src/pages/teacher/TeacherMarks.jsx", [
    /const score = Math\.round\(raw\)/,
    /Number\.isNaN\(raw\)/,
    /window\.confirm\("You have an unsaved mark\. Discard it and switch class\?"\)/,
    /onSelect=\{changeClass\}/,
  ]);
});

test("gallery uploads media to the school and renders photos and videos", () => {
  assertContains("src/api/gallery.js", [
    /client\.get\("\/media"\)/,
    /\.post\("\/media"/,
    /\.delete\(`\/media\/\$\{mediaId\}`\)/,
    /form\.append\("file", file\)/,
    /form\.append\("title", title\)/,
  ]);
  assertContains("src/components/gallery/GalleryView.jsx", [
    /resolveMediaUrl/,
    /kind=\{it\.media_kind\}/,
    /uploadGalleryMedia/,
    /deleteGalleryMedia/,
  ]);
  assertContains("src/components/gallery/GalleryMedia.jsx", [/kind === "video"/, /<video/, /<img/]);
  // Fileless media are dropped by the helper that builds the cards.
  assert.match(source("src/utils/galleryAlbums.js"), /if \(!item\?\.file_url\) return/);
});

test("admin, teacher, and parent portals each expose the gallery route", () => {
  const app = source("src/App.jsx");
  for (const page of ["AdminGallery", "TeacherGallery", "ParentGallery"]) {
    assert.match(app, new RegExp(`import ${page} from`), `${page} is not imported`);
  }
  assertContains("src/components/layout/AdminShell.jsx", [
    /to: "\/admin\/gallery"/,
    /label: "Gallery"/,
  ]);
  assertContains("src/components/layout/TeacherShell.jsx", [/to: "\/teacher\/gallery"/]);
  assertContains("src/components/layout/ParentShell.jsx", [/to: "\/parent\/gallery"/]);
  // Teachers upload, admins can also remove, parents only view.
  assertContains("src/pages/admin/AdminGallery.jsx", [/<GalleryView canUpload canManage formOpen=\{formOpen\} onFormOpenChange=\{setFormOpen\}/]);
  assertContains("src/pages/teacher/TeacherGallery.jsx", [/<GalleryView canUpload canManage formOpen=\{formOpen\} onFormOpenChange=\{setFormOpen\}/]);
  // Parents get a dedicated read-only gallery rather than the shared staff view.
  assertContains("src/pages/parent/ParentGallery.jsx", [
    /parentGalleryMedia/,
    /parentGalleryAlbums/,
    /MediaDetailsDrawer/,
    /ReportDrawer/,
  ]);
});

test("gallery role matrix keeps write controls off the read-only and teacher pages", () => {
  const teacher = source("src/pages/teacher/TeacherGallery.jsx");
  const parent = source("src/pages/parent/ParentGallery.jsx");
  assert.doesNotMatch(teacher, /canDelete/, "teachers must not get the remove button");
  assert.doesNotMatch(parent, /canUpload/, "parents must not get the upload button");
  assert.doesNotMatch(parent, /deleteGalleryMedia/, "parents must not call the delete API");
  assertContains("src/components/gallery/GalleryView.jsx", [
    /canUpload = false,\s*canManage = false/,
    /empty = "No gallery media yet\."/,
    /<GalleryMedia/,
    /className="album-item-meta"/,
  ]);
  assertContains("src/components/gallery/GalleryMedia.jsx", [
    /setFailed\(true\)/,
    /Preview unavailable/,
    /kind === "video"/,
  ]);
});

test("useIsWide consults matchMedia once and subscribes for change events", () => {
  assertContains("src/hooks/useIsWide.js", [
    /breakpoint = 900/,
    /typeof window !== "undefined"/,
    /window\.matchMedia\(`\(min-width: \$\{breakpoint\}px\)`\)\.matches/,
    /mq\.addEventListener\("change", handler\)/,
    /setIsWide\(event\.matches\)/,
    /mq\.removeEventListener\("change", handler\)/,
    /\[breakpoint\]/,
  ]);
});

test("gallery upload form accepts several files and gates type, size, and required title", () => {
  assertContains("src/components/gallery/GalleryView.jsx", [
    /const ACCEPT = "image\/png,image\/jpeg,image\/gif,image\/webp,video\/mp4,video\/webm,video\/quicktime"/,
    /const MAX_BYTES = 5 \* 1024 \* 1024/,
    /"Give the media a title\."/,
    /"Choose photos or videos to upload\."/,
    /accept=\{ACCEPT\}/,
    /type="file"/,
    /multiple/,
    /onChange=\{pickFiles\}/,
    /Array\.from\(event\.target\.files \|\| \[\]\)/,
    /\.filter\(\s*\(f\) => ACCEPT\.split\(","\)\.includes\(f\.type\) && f\.size <= MAX_BYTES/,
    /uploadGalleryMedia\(files\[i\], title\.trim\(\)\)/,
    /for \(let i = 0; i < files\.length; i\+\+\)/,
    /disabled=\{saving\}/,
    /Uploading/,
  ]);
});

test("gallery multi-upload saves each selected file in sequence with progress and partial-failure reporting", () => {
  assertContains("src/components/gallery/GalleryView.jsx", [
    /const \[done, setDone\] = useState\(0\)/,
    /setFiles\(valid\)/,
    /fileInputRef\.current\.value = ""/,
    /setFiles\(\[\]\)/,
    /for \(let i = 0; i < files\.length; i\+\+\) \{/,
    /uploadGalleryMedia\(files\[i\], title\.trim\(\)\)/,
    /setDone\(i \+ 1\)/,
    /`Uploading \$\{done\}\/\$\{files\.length\}(\.\.\.|…)`/,
    /`Upload \$\{files\.length\} to Gallery`/,
    /refetch\(\)/,
    /ok === files\.length/,
    /`Uploaded \$\{ok\} photos\/videos to the gallery`/,
    /`\$\{ok\} uploaded, \$\{files\.length - ok\} failed/,
    /`\$\{skipped\} file\$\{skipped === 1 \? "" : "s"\} skipped/,
    /fileListLabel/,
  ]);
});

test("gallery drops fileless media, then renders thumbnails that open in the viewer", () => {
  // Albums and the file_url filter moved into a tested helper; the grid is now
  // a set of thumbnails, and playback/enlargement happens in the viewer.
  assertContains("src/utils/galleryAlbums.js", [
    /if \(!item\?\.file_url\) return/,
    /groups\.set\(key, \[\]\)/,
    /groupItems\.length >= 2/,
  ]);
  assertContains("src/components/gallery/GalleryView.jsx", [
    /buildGalleryCards\(data\)/,
    /kind=\{it\.media_kind\}/,
    /resolveMediaUrl\(it\.preview_url \|\| it\.file_url\)/,
    /key=\{it\.media_id\}/,
    /gallery-tile-meta/,
    /it\.posted_by/,
    /formatDateTime\(it\.created_at\)/,
    /toLocaleString\(\)/,
  ]);
  assertContains("src/components/gallery/GalleryMedia.jsx", [
    /kind === "video"/,
    /<video/,
    /preload="metadata"/,
    /<img/,
    /loading="lazy"/,
    /alt=\{alt \|\| "Gallery media"\}/,
    /Preview unavailable/,
  ]);
  // controls belong to the viewer now, so a tile stays a clean click target.
  assertContains("src/components/gallery/MediaLightbox.jsx", [
    /<video/,
    /controls/,
  ]);
});

test("gallery removal opens a confirmation dialog before deleting", () => {
  assertContains("src/components/gallery/GalleryView.jsx", [
    /pendingDelete/,
    /ConfirmDialog/,
    /canManageItem\(it\)/,
    /canManageCard\(card,\s*user\)/,
    /gallery-tile-remove/,
    /refetch\(\)/,
  ]);
  assertContains("src/api/gallery.js", [
    /\.delete\(`\/media\/\$\{mediaId\}`\)/,
  ]);
});

test("gallery API sends a multipart form with file, title, and optional class", () => {
  assertContains("src/api/gallery.js", [
    /classId = null/,
    /form\.append\("file", file\)/,
    /form\.append\("title", title\)/,
    /if \(classId\) form\.append\("class_id", classId\)/,
    /"Content-Type": "multipart\/form-data"/,
    /\.then\(\(r\) => r\.data\)/,
  ]);
});

// ---------------------------------------------------------------------------
// Unified staff model: teachers, pilots and staff collapsed into one staff
// table, with driver names derived through pilots -> staff.name.
// ---------------------------------------------------------------------------

test("teachers are still served from the staff-backed teacher endpoints", () => {
  // teacher_id survives only as a response alias of staff_id, so the API keeps
  // /teachers even though the teachers table is gone.
  assertContains("src/api/people.js", [
    /\/teachers/,
    /\/staff/,
  ]);
  const people = source("src/api/people.js");
  assert.doesNotMatch(
    people,
    /\/pilots/,
    "pilots must come from the transport API, not people"
  );
});

test("pilots are listed from the transport pilots endpoint, keyed by pilot_id", () => {
  assertContains("src/api/transport.js", [
    /export const listPilots = \(\) => client\.get\("\/pilots"\)/,
    /export const createPilot = \(data\) => client\.post\("\/pilots", data\)/,
    /export const updatePilot = \(id, data\) => client\.patch\(`\/pilots\/\$\{id\}`, data\)/,
  ]);
  assert.doesNotMatch(
    source("src/api/transport.js"),
    /listPilots = \(\) => client\.get\("\/staff"/,
    "pilot listing must not read the staff table directly"
  );
});

test("admin route form assigns a driver via driver_pilot_id, not a free-text name", () => {
  assertContains("src/pages/admin/AdminRoutes.jsx", [
    /transportApi\.listPilots\(\)/,
  ]);
  assertContains("src/pages/admin/TransportDrawers.jsx", [
    /driver_pilot_id: Number\(driver\)/,
    /transportApi\.createRoute\(\{[\s\S]*?driver_pilot_id: Number\(driver\)/,
  ]);
  // driver_name is derived server-side, so it must not appear in either route
  // write payload.
  const drawers = source("src/pages/admin/TransportDrawers.jsx");
  for (const call of ["updateRoute", "createRoute"]) {
    const start = drawers.indexOf(`transportApi.${call}(`);
    assert.notEqual(start, -1, `TransportDrawers.jsx must call transportApi.${call}`);
    const payload = drawers.slice(start, start + 220);
    assert.doesNotMatch(
      payload,
      /driver_name\s*:/,
      `${call} must send driver_pilot_id, not a derived driver_name`
    );
  }
});

test("route driver select is fed by the pilot endpoint and keyed on pilot_id", () => {
  assertContains("src/pages/admin/TransportDrawers.jsx", [
    /id: pilot\.pilot_id/,
    /pilot\.is_active !== false/,
    /pilot\.full_name \|\| pilot\.username/,
    /<Select[\s\S]*?value=\{String\(driver\)\}/,
    /<Select[\s\S]*?<option key=\{record\.id\} value=\{record\.id\}/,
  ]);
});

test("admin route display uses the server-derived driver_name", () => {
  assertContains("src/pages/admin/AdminRoutes.jsx", [
    /\{route\.driver_name \|\| "Not assigned"\}/,
  ]);
  assertContains("src/pages/admin/TransportDrawers.jsx", [
    /function routeDriverName\(route, pilotRecords\)/,
    /if \(route\.driver_name\) return route\.driver_name;/,
    /return pilotRecords\.find\(\(record\) => String\(record\.id\) === String\(driverId\)\)\?\.value \|\| "";/,
    /value: routeDriverName\(route, pilotRecords\) \|\| "Not assigned"/,
    /\$\{routeDriverName\(route, pilotRecords\) \|\| "Driver not assigned"\}/,
  ]);
  // The edit form reverse-maps the derived name back to an id; that fallback
  // must stay in place or opening the editor would silently drop the driver.
  assertContains("src/pages/admin/TransportDrawers.jsx", [
    /function pilotIdOf\(route, pilotRecords\)/,
    /const name = route\.driver_name/,
    /pilotRecords\.find\(\(record\) => record\.value === name\)/,
  ]);
});

test("parent vehicle status shows only the selected child's assigned driver", () => {
  assertContains("src/pages/parent/ParentVehicleStatus.jsx", [
    /journey\.pilot_name/,
  ]);
});

test("no frontend module posts a teacher id where the API now expects staff_id", () => {
  // /staff writes take staff_id; teacher_id is a read-only alias.
  const people = source("src/api/people.js");
  assert.doesNotMatch(
    people,
    /createTeacher[\s\S]{0,200}teacher_id\s*:/,
    "teacher creation must not send a teacher_id field"
  );
  assertContains("src/api/people.js", [/\/teachers/]);
});

// ---------------------------------------------------------------------------
// Admin sidebar ordering
//
// The admin nav is grouped by purpose and ordered by dependency inside each
// group, so these lock in the order as a contract rather than a preference.
// A route typo here silently 404s on click, which is how "/admin/commute" got
// caught during the reorder.
// ---------------------------------------------------------------------------

const ADMIN_SHELL = "src/components/layout/AdminShell.jsx";
const ADMIN_NAV = [
  "/admin/dashboard",
  "/admin/vehicle-monitoring",
  "/admin/routes",
  "/admin/trips",
  "/admin/leave",
  "/admin/holidays",
  "/admin/timetable",
  "/admin/broadcast",
  "/admin/notifications",
  "/admin/gallery",
  "/admin/support",
  "/admin/students",
  "/admin/classes",
  "/admin/attendance",
  "/admin/subjects",
  "/admin/staff",
  "/admin/academic-calendar",
  "/admin/exam-settings",
  "/admin/examinations",
  "/admin/marks-entry",
  "/admin/exam-results",
  "/admin/promotion",
  "/admin/accounts",
  "/admin/reports",
  "/admin/build-your-site",
];
// Section order is part of the information architecture: operations, then
// communication, then people, then money, then the public site.
const ADMIN_SECTIONS = [
  "School Operations",
  "Communication",
  "People & Learning",
  "Finance & Insights",
  "Website",
];
// The other portals keep a flat nav, so they must stay group-free.
const FLAT_NAV_SHELLS = [
  "src/components/layout/ParentShell.jsx",
  "src/components/layout/TeacherShell.jsx",
  "src/components/layout/StaffShell.jsx",
  "src/components/layout/PilotShell.jsx",
  "src/components/layout/MasterShell.jsx",
];

function navOrder(file) {
  return [...source(file).matchAll(/to:\s*"([^"]+)"/g)].map((m) => m[1]);
}

test("admin sidebar is ordered by dependency, not alphabetically", () => {
  assert.deepEqual(
    navOrder(ADMIN_SHELL),
    ADMIN_NAV,
    "admin nav order changed; update this test only if the dependency order really changed"
  );
});

test("admin sidebar sections keep the redesigned operational grouping", () => {
  const shell = source(ADMIN_SHELL);
  let cursor = -1;
  for (const section of ADMIN_SECTIONS) {
    const at = shell.indexOf(`section: "${section}"`);
    assert.ok(at > cursor, `${section} must appear once and in order`);
    cursor = at;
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
  // Academics children keep their pedagogical order.
  const academic = shell.indexOf('label: "Academics"');
  const academicBlock = shell.slice(academic);
  const order = [
    "/admin/academic-calendar",
    "/admin/exam-settings",
    "/admin/examinations",
    "/admin/marks-entry",
    "/admin/exam-results",
    "/admin/promotion",
  ];
  let academicCursor = -1;
  for (const to of order) {
    const at = academicBlock.indexOf(`to: "${to}"`);
    assert.ok(at > academicCursor, `${to} must stay in academic order`);
    academicCursor = at;
  }
});

test("every admin sidebar link resolves to a real route", () => {
  const app = source("src/App.jsx");
  const routes = new Set([...app.matchAll(/<Route path="([^"]+)"/g)].map((m) => m[1]));
  for (const to of navOrder(ADMIN_SHELL)) {
    const leaf = to.split("/").pop();
    assert.ok(routes.has(leaf), `admin nav "${to}" has no matching <Route path="${leaf}">`);
  }
});

test("admin sidebar renders labelled sections and grouped links, not bare headings", () => {
  const shell = source(ADMIN_SHELL);
  const layout = source("src/components/layout/WebLayout.jsx");
  assert.deepEqual(navOrder(ADMIN_SHELL), ADMIN_NAV);
  // Sections are presentation wrappers, never clickable destinations.
  assert.match(shell, /section:\s*"/);
  assert.doesNotMatch(shell, /group:\s*"/);
  // The shared shell renders every entry, labels section headings as groups,
  // and makes expandable parents real buttons.
  assert.match(layout, /navItems\.map\(renderEntry\)/);
  assert.match(layout, /item\.items/);
  assert.match(layout, /role="group" aria-label=\{entry\.section\}/);
  assert.match(layout, /<p className=\{styles\.navSectionLabel\}>\{entry\.section\}<\/p>/);
  assert.match(layout, /aria-expanded=\{compact \? flyout\?\.label === item\.label : expanded\}/);
  assert.doesNotMatch(layout, /sidebar-group|item\.group/);
  assert.doesNotMatch(source("src/styles/layout.css"), /sidebar-group/);
});

test("parent, teacher, pilot and master sidebars stay flat", () => {
  for (const file of FLAT_NAV_SHELLS) {
    assert.doesNotMatch(source(file), /group:\s*"/, `${file} must not opt into sidebar groups`);
  }
});

// ---------------------------------------------------------------------------
// Parent transport status: child-specific route progress and activity.
// ---------------------------------------------------------------------------

test("parent dashboard pairs pick & drop status with a stop and time", () => {
  const home = source("src/pages/parent/ParentHome.jsx");
  const helpers = source("src/utils/parentDashboard.js");
  assert.match(helpers, /pickdropStopText/);
  assert.match(
    helpers,
    /\$\{stop\.stop_name\} · \$\{when\}/,
    "the pick & drop summary must name the stop and its time"
  );
  assert.match(helpers, /stop\.pickup_time/);
  assert.match(home, /transportStatus\(pickdropRow\)/);
  assert.match(
    home,
    /transportStatus\(pickdropRow\)[\s\S]{0,400}pickdropStopText\(pickdropRow, now\)/,
    "status and stop must be shown together on the transport card"
  );
});

test("parent vehicle status reads only the server-scoped selected-child response", () => {
  const page = source("src/pages/parent/ParentVehicleStatus.jsx");
  assert.match(page, /getMyChildVehicleStatus\(child\.student_id\)/);
  assert.doesNotMatch(page, /listRouteStudents|listStops|listVehicles|\/trips\/monitoring/);
  assert.match(page, /key=\{selectedChild\.student_id\}/, "child change should remount and clear prior child data");
});

// ---------------------------------------------------------------------------
// School branding header
//
// Every role of a school (admin, teacher, parent, pilot) needs the school's
// name and logo pinned at the top of the sidebar, on every page. The name and
// logo arrive on /auth/me because a parent or teacher cannot read the school
// endpoints at all — both are 403 for those roles.
// ---------------------------------------------------------------------------

test("the sidebar shows school branding above the signed-in user's name", () => {
  const layout = source("src/components/layout/WebLayout.jsx");
  assert.match(layout, /user\?\.schoolName/, "the header must read the school name off the session");
  assert.match(layout, /styles\.productName\}>\{schoolName \|\| "Schoolers"\}/, "school name replaces the Schoolers wordmark for school users");
  assert.match(layout, /className=\{styles\.productIcon\}[\s\S]{0,100}src=\{schoolLogo\}/, "the school logo sits beside its name");
  assert.match(layout, /const userName = user\?\.displayName \|\| user\?\.name \|\| user\?\.username/);
  assert.match(layout, /\{styles\.schoolName\}>\{userName\}/, "the signed-in user's name is rendered in the identity card");
  assert.match(layout, /className=\{styles\.schoolAvatar\}[\s\S]{0,120}<UserRound/);
});

test("a missing or broken logo falls back to a monogram", () => {
  const layout = source("src/components/layout/WebLayout.jsx");
  // Both schools have logo_url = NULL today, so the monogram is the normal
  // path, not an edge case.
  assert.match(layout, /initials \|\| <GraduationCap size=\{18\}/, "the monogram or school icon must render when there is no logo");
  assert.match(layout, /onError=\{\(\) => setFailedSchoolLogoUrl\(schoolLogo\)\}/, "a 404 or stale file must not leave a broken image icon");
  assert.match(layout, /schoolLogo && failedSchoolLogoUrl !== schoolLogo/, "a failed logo is only suppressed for its own URL, so a new school's logo can render immediately");
});

test("a user with no school keeps the product brand", () => {
  // Master has no school of its own; /auth/me returns nulls for it.
  const layout = source("src/components/layout/WebLayout.jsx");
  assert.match(layout, /\{schoolName \? \(/);
  assert.match(layout, /\{styles\.portalOnly\}>\{portalLabel\}/, "master shows its portal label");
  assert.match(layout, /styles\.productName\}>\{schoolName \|\| "Schoolers"\}/, "master must fall back to the product brand");
});

test("the header is pinned so it survives a long nav", () => {
  const css = source("src/components/layout/WebLayout.module.css");
  const head = /\.sidebarHead\s*\{([^}]*)\}/.exec(css);
  assert.ok(head, "there is no .sidebarHead rule");
  assert.match(head[1], /flex:\s*none/, "the school header must not scroll with the nav");
  // The header is transparent over the sidebar's own navy surface, which is
  // what keeps branding and nav visually continuous.
  assert.match(css, /\.sidebar\s*\{[\s\S]*?background:\s*var\(--color-primary\)/);
  // The nav owns the scroll container, so long menus cannot push the branding
  // or the footer off-screen, and the page itself never scrolls sideways.
  const nav = /\.navScroll\s*\{([^}]*)\}/.exec(css);
  assert.ok(nav, "there is no .navScroll rule");
  assert.match(nav[1], /overflow-y:\s*auto/);
  assert.match(nav[1], /min-height:\s*0/);
  assert.match(css, /\.sidebar\s*\{[\s\S]*?height:\s*100dvh/);
});

test("the school logo goes through resolveMediaUrl", () => {
  // logo_url is stored server-relative (/api/v1/schools/uploads/...). The dev
  // server has no /api proxy, so an unresolved path makes the <img> receive
  // the SPA's index.html and silently fail to decode -- which is exactly what
  // happened before this was caught in the browser.
  const layout = source("src/components/layout/WebLayout.jsx");
  assert.match(layout, /import \{ resolveMediaUrl \} from "\.\.\/\.\.\/api\/client"/);
  assert.match(layout, /resolveMediaUrl\(user\?\.schoolLogoUrl\)/);
});

test("all five role shells share the branding header", () => {
  // The requirement is admin, staff and parents -- implemented once in
  // WebLayout rather than per shell, so a new role cannot miss it.
  for (const shell of [
    "src/components/layout/AdminShell.jsx",
    "src/components/layout/MasterShell.jsx",
    "src/components/layout/ParentShell.jsx",
    "src/components/layout/PilotShell.jsx",
    "src/components/layout/TeacherShell.jsx",
  ]) {
    assert.match(source(shell), /WebLayout/, `${shell} does not render through WebLayout`);
  }
});

test("the session hydrates the school name and logo from /auth/me", () => {
  const auth = source("src/context/AuthContext.jsx");
  assert.match(auth, /authApi\.me\(\)/, "the session must ask /auth/me for the branding");
  assert.match(auth, /schoolName:\s*me\.school_name/);
  assert.match(auth, /schoolLogoUrl:\s*me\.school_logo_url/);
  // A failure here must not sign the user out: the cached session still
  // works, the header just falls back to the portal label.
  assert.match(auth, /catch\s*\{[^}]*keep the cached session/s);
  // It runs once per session, plus an explicit retry, not on every render.
  assert.match(auth, /\[user\?\.userId, meReloadKey\]/);
});

test("the branding does not add a request per page", () => {
  // One extra call per session, not one per route. WebLayout must read from
  // the already-hydrated context rather than fetching the school itself.
  const layout = source("src/components/layout/WebLayout.jsx");
  assert.doesNotMatch(layout, /useApi|schoolsApi|getSchool|listSchools/);
});

/* ---- Admin accounts ---- */

test("the accounts API module matches the backend accounts surface", () => {
  assertContains("src/api/accounts.js", [
    /client\.get\("\/accounts\/salaries"/,
    /client\.get\("\/accounts\/fees"/,
    /client\.post\("\/accounts\/salaries"/,
    /client\.post\("\/accounts\/fees"/,
    /client\.get\("\/accounts\/fees\/plans"/,
    /client\.post\("\/accounts\/fees\/deposit\/preview"/,
    /client\.post\("\/accounts\/fees\/deposit"/,
    /client\.delete\(`\/accounts\/salaries\/\$\{staffId\}\/\$\{month\}`/,
    /client\.delete\(`\/accounts\/fees\/\$\{studentId\}\/\$\{month\}`/,
  ]);
});

test("the accounts page reads one shared reporting period for every tab", () => {
  const page = source("src/pages/admin/AdminAccounts.jsx");
  assert.match(page, /const \[anchor, setAnchor\] = useState/);
  assert.match(page, /salarySheet\(windowMonths, periodAnchor\)/);
  assert.match(page, /feeSheet\(windowMonths, periodAnchor\)/);
  assert.doesNotMatch(page, /salaryAnchor|feeAnchor/, "one shared anchor, not two");
});

test("salary and fee windows are six months each", () => {
  const page = source("src/pages/admin/AdminAccounts.jsx");
  assert.match(page, /const FALLBACK_WINDOW_MONTHS = 6/);
  assert.match(page, /windowMonths/);
});

test("the page header names Accounts with the required subtitle", () => {
  const page = source("src/pages/admin/AdminAccounts.jsx");
  assert.match(page, /title="Accounts"/);
  assert.match(page, /Manage staff payroll, student fees and financial transactions/);
});

test("the header carries a shared period selector and an export action", () => {
  const page = source("src/pages/admin/AdminAccounts.jsx");
  assert.match(page, /<MonthSelector/);
  assert.match(page, /label="reporting period"/);
  assert.match(page, /Export report/);
});

test("three tabs: Overview, Staff Payroll, Student Fees", () => {
  const page = source("src/pages/admin/AdminAccounts.jsx");
  assert.match(page, /"overview"/);
  assert.match(page, /"payroll"/);
  assert.match(page, /"fees"/);
  assert.match(page, /Overview/);
  assert.match(page, /Staff Payroll/);
  assert.match(page, /Student Fees/);
  assert.match(page, /role="tab"/);
  assert.match(page, /aria-selected=/);
});

test("only one tab's table renders at a time", () => {
  const page = source("src/pages/admin/AdminAccounts.jsx");
  assert.match(page, /<OverviewTab/);
  assert.match(page, /<PayrollTab/);
  assert.match(page, /<FeesTab/);
  assert.match(page, /activeTab === "overview"/);
  assert.match(page, /activeTab === "payroll"/);
  assert.match(page, /activeTab === "fees"/);
});

test("every tab reads the same shared reporting period", () => {
  const page = source("src/pages/admin/AdminAccounts.jsx");
  assert.match(page, /salarySheet\(windowMonths, periodAnchor\)/);
  assert.match(page, /feeSheet\(windowMonths, periodAnchor\)/);
  assert.equal(
    (page.match(/salarySheet\(windowMonths, periodAnchor\)/g) || []).length, 1,
    "salaries read the shared anchor once",
  );
  assert.equal(
    (page.match(/feeSheet\(windowMonths, periodAnchor\)/g) || []).length, 1,
    "fees read the shared anchor once",
  );
});

test("the page renders through AdminShell", () => {
  const page = source("src/pages/admin/AdminAccounts.jsx");
  assert.match(page, /AdminShell/);
});

test("export report builds the overview CSV from the sheets on screen", () => {
  const page = source("src/pages/admin/AdminAccounts.jsx");
  assert.match(page, /buildOverviewCsv\(/);
  assert.match(page, /downloadCsv\(/);
  assert.match(page, /Export report/);
});

test("the period selector is not a typed month input", () => {
  const page = source("src/pages/admin/AdminAccounts.jsx");
  assert.doesNotMatch(page, /type="month"/);
  assert.doesNotMatch(page, /type="date"/);
});

test("accounts and reporting remain clickable admin navigation links", () => {
  const shell = source("src/components/layout/AdminShell.jsx");
  const accounts = shell.indexOf('to: "/admin/accounts"');
  const reports = shell.indexOf('to: "/admin/reports"');
  assert.ok(accounts !== -1 && reports !== -1);
  assert.ok(accounts < reports, "Accounts must stay before Reporting");
  assert.doesNotMatch(shell, /group:\s*"/);
});

test("both new admin pages are routed and reachable", () => {
  assertContains("src/App.jsx", [
    /import AdminAccounts from "\.\/pages\/admin\/AdminAccounts"/,
    /import AdminReports from "\.\/pages\/admin\/AdminReports"/,
    /<Route path="accounts" element=\{\s*<FeatureRoute feature=\{\["fees_enabled", "salary_enabled"\]\}>\s*<AdminAccounts \/>\s*<\/FeatureRoute>\s*\}/,
    /<Route path="reports" element=\{<AdminReports \/>\}/,
  ]);
  for (const page of ["src/pages/admin/AdminAccounts.jsx", "src/pages/admin/AdminReports.jsx"]) {
    assert.match(source(page), /AdminShell/, `${page} must render through AdminShell`);
  }
});

test("each accounts tab uses real backend values only", () => {
  const overview = source("src/components/accounts/OverviewTab.jsx");
  assert.match(overview, /Recorded amounts only/);
  assert.match(overview, /Unrecorded person-months/);
  assert.doesNotMatch(overview, /expectedSalary|expectedFee|outstandingBalance/);
  const payroll = source("src/components/accounts/PayrollTab.jsx");
  assert.doesNotMatch(payroll, /expectedSalary|expectedFee|outstandingBalance/);
  const fees = source("src/components/accounts/FeesTab.jsx");
  assert.doesNotMatch(fees, /expectedSalary|expectedFee|outstandingBalance/);
});

test("the overview tab reports recorded totals and unrecorded person-months", () => {
  const overview = source("src/components/accounts/OverviewTab.jsx");
  assert.match(overview, /Total fee collection/);
  assert.match(overview, /Outstanding student fees/);
  assert.match(overview, /Total staff payroll/);
  assert.match(overview, /Staff salary paid/);
  assert.match(overview, /Pending salary payments/);
  assert.match(overview, /Monthly collection trend/);
  assert.match(overview, /Fee collection by class/);
  assert.match(overview, /Payroll by role/);
  assert.match(overview, /Recent transactions/);
});

test("the payroll tab searches by name and ID and filters by role and status", () => {
  const payroll = source("src/components/accounts/PayrollTab.jsx");
  assert.match(payroll, /Search staff by name or ID/);
  assert.match(payroll, /Role/);
  assert.match(payroll, /Status/);
  assert.match(payroll, /Recorded/);
  assert.match(payroll, /Not recorded/);
  assert.match(payroll, /Staff ID/);
  assert.match(payroll, /Recorded amount/);
  assert.match(payroll, /Paid on/);
  assert.match(payroll, /Export/);
});

test("the fees tab searches by name, ID and admission number and filters by class and status", () => {
  const fees = source("src/components/accounts/FeesTab.jsx");
  assert.match(fees, /Search by name, ID or admission number/);
  assert.match(fees, /Class/);
  assert.match(fees, /Status/);
  assert.match(fees, /Admission no/);
  assert.match(fees, /Recorded amount/);
  assert.match(fees, /Paid on/);
  assert.match(fees, /Deposit/);
  assert.match(fees, /History/);
});

test("the shared payment dialog validates amount greater than zero", () => {
  const dialog = source("src/components/accounts/AccountPaymentDialog.jsx");
  const validation = source("src/utils/accountsPayment.js");
  assert.match(dialog, /paymentProblem\(/);
  assert.match(validation, /must be greater than zero/);
  assert.match(dialog, /Record salary|Record fee/);
  assert.match(dialog, /Cancel/);
});

test("payment history uses the student fee-history endpoint", () => {
  const fees = source("src/components/accounts/FeesTab.jsx");
  assert.match(fees, /studentFeeHistory\(/);
  const dialog = source("src/components/accounts/PaymentHistoryDialog.jsx");
  assert.match(dialog, /RightDrawer/);
  assert.match(dialog, /Payment History/);
});

test("no hardcoded or fabricated financial figures", () => {
  for (const file of [
    "src/pages/admin/AdminAccounts.jsx",
    "src/components/accounts/OverviewTab.jsx",
    "src/components/accounts/PayrollTab.jsx",
    "src/components/accounts/FeesTab.jsx",
  ]) {
    assert.doesNotMatch(source(file), /(?:₹|\$)[0-9,]/, `${file} must not hardcode currency`);
  }
});

test("accounts stylesheets use tokens and responsive breakpoints only", () => {
  for (const file of [
    "src/pages/admin/AdminAccounts.module.css",
    "src/components/accounts/OverviewTab.module.css",
    "src/components/accounts/PayrollTab.module.css",
    "src/components/accounts/FeesTab.module.css",
  ]) {
    const sheet = source(file);
    assert.doesNotMatch(sheet, /(?:^|\s)\d+px\b/, `${file} must not use px`);
    assert.doesNotMatch(sheet, /!important/, `${file} must not use !important`);
    assert.match(sheet, /@media \(max-width:\s*40rem\)/, `${file} must have a mobile breakpoint`);
  }
});



test("the page uses one shared reporting-period selector", () => {
  // The fee grid reads months a deposit has written ahead, so it is given no
  // boundary. The salary grid has nothing out there, so it is stopped at this
  // month -- the same month the forward arrows stop at. If both sides ever take
  // the same `stopAt`, the arrows and the dropdowns have quietly started
  // disagreeing.
  const selector = source("src/components/ui/MonthSelector.jsx");
  assert.match(selector, /<MonthYearPicker/);
  assert.match(selector, /stopAt=\{allowFuture \? "" : current\}/);
  assert.match(selector, /value=\{anchor\}/);
  // The label the grid passes through reaches the accessible name, so the two
  // grids' pickers stay distinguishable to a screen reader.
  assert.match(selector, /monthLabel=\{`\$\{label\} month`\}/);
  assert.match(selector, /yearLabel=\{`\$\{label\} year`\}/);
  // The page now uses one shared reporting-period selector in the header
  // (read by both tabs), rather than a per-grid picker with its own boundary.
  const page = source("src/pages/admin/AdminAccounts.jsx");
  assert.match(page, /<MonthSelector/);
  assert.match(page, /label="reporting period"/);
});

test("the deposit dialog picks its start month with the same two dropdowns", () => {
  // The dialog is the other place a month is chosen on this screen, and it is
  // the one that was left holding a month input. It gets no boundary on purpose:
  // a yearly plan written from this month reaches twelve months past it, so the
  // admin has to be able to start a term before the month they happen to be
  // looking at -- and forward from it, for a term already partly in the past.
  const dialog = source("src/components/accounts/FeeDepositDialog.jsx");
  assert.match(dialog, /import MonthYearPicker from "\.\.\/ui\/MonthYearPicker"/);
  assert.match(dialog, /<MonthYearPicker[\s\S]*value=\{startMonth\}[\s\S]*onChange=\{setStartMonth\}/);
  assert.doesNotMatch(dialog, /stopAt=/, "the deposit can be dated anywhere, so the picker is unbounded");
  // Two controls means a fieldset, not a label: a label can only name one.
  assert.match(dialog, /<fieldset className="fd-field">/);
  assert.match(dialog, /<legend className="fd-label">Starting from<\/legend>/);
  assert.doesNotMatch(dialog, /htmlFor="fd-start"/, "the old month input's label is gone with it");
});

// ---- Per-student report ----

test("the reports API client reaches the server's student report endpoint with filters", () => {
  assertContains("src/api/reports.js", [
    /export const studentReport = \(studentId, params = \{\}\) =>/,
    /reports\/student\/\$\{studentId\}/,
    /params: reportParams\(params\)/,
  ]);
});

test("the reports page lists students with server-paginated table and search", () => {
  const page = source("src/pages/admin/AdminReports.jsx");
  assert.match(page, /reportsApi\.studentReports/, "the list must come from the reports API");
  assert.match(page, /type="search"/, "the list needs a search box");
  assert.match(page, /aria-label="Search students"/);
  assert.match(page, /studentPage/, "pagination state");
  assert.match(page, /studentPageSize/, "page size state");
});

test("the student list uses server-side pagination", () => {
  const page = source("src/pages/admin/AdminReports.jsx");
  assert.match(page, /listQuery\(\{/);
  assert.match(page, /page: studentPage/);
  assert.match(page, /pageSize: studentPageSize/);
  assert.match(page, /Pagination/, "pagination component rendered");
});

test("searching the student list uses server-side search with filters", () => {
  const page = source("src/pages/admin/AdminReports.jsx");
  // Search is now server-side with the reports API
  assert.match(page, /search: studentSearch/);
  assert.match(page, /academic_year_id: academicYearId/);
  assert.match(page, /class_id: classId/);
  // No-match state distinct from "no students at all"
  assert.match(page, /No students match that search\./);
  assert.match(page, /No students found for the selected filters\./);
});

test("the student report uses the shared drawer that closes on Escape", () => {
  const dialog = source("src/components/reports/StudentReportDialog.jsx");
  const rightDrawer = source("src/components/ui/RightDrawer.jsx");
  assert.match(dialog, /import RightDrawer from "\.\.\/ui\/RightDrawer"/);
  assert.match(dialog, /<RightDrawer/);
  assert.match(rightDrawer, /event\.key === "Escape"[\s\S]*?requestClose\(\)/, "Escape must close the report");
  assert.match(rightDrawer, /role="dialog"/);
  assert.match(rightDrawer, /aria-modal="true"/);
  assert.match(dialog, /className="sr-actions"/);
});

test("the report shows details, marks and attendance in tabs", () => {
  const dialog = source("src/components/reports/StudentReportDialog.jsx");
  assert.match(dialog, /ProfileTab|<Tabs/, "tabbed layout");
  assert.match(dialog, /Profile/, "profile tab");
  assert.match(dialog, /Academic Performance/, "academic tab");
  assert.match(dialog, /Attendance/, "attendance tab");
  assert.match(dialog, /Additional Information/, "additional tab");
  // Guardians are the point of a report card, so every one is rendered.
  assert.match(dialog, /student\.guardians\?\.length/);
  assert.match(dialog, /student\.guardians\.map/);
  // The class name is resolved server-side; the page must not re-derive it.
  assert.match(dialog, /student\.class_name/);
});

test("the report never invents a grade, a pass or a rank", () => {
  // There are no exam, grade or result tables in the system. Emitting a grade
  // band or a pass/fail would mean shipping thresholds nobody agreed to.
  const dialog = source("src/components/reports/StudentReportDialog.jsx");
  const invented = [
    /\bGrade:\s*[A-F]/,
    /letter_grade/i,
    /\bpassed\b/i,
    /\bRank\b/,
    /percentage\s*of\s*marks/i,
  ];
  for (const pattern of invented) {
    assert.doesNotMatch(dialog, pattern, `the report must not show ${pattern}`);
  }
  // Instead it says what the scores are and what they are not.
  assert.match(dialog, /out of max marks per subject/);
  assert.match(dialog, /no grade bands configured/);
});

test("an ungraded term is caveated rather than presented as complete", () => {
  // Three scores out of six subjects must not read like three straight results.
  const dialog = source("src/components/reports/StudentReportDialog.jsx");
  assert.match(dialog, /subjectCoverage\(byTerm\)/);
  const utils = source("src/utils/studentReport.js");
  assert.match(utils, /if \(graded >= total\) return null/, "a complete term needs no caveat");
});

test("the report says 'No records' rather than a percentage of zero", () => {
  // The UI half of the same rule the server enforces: marked_days of 0 must
  // not become "0%".
  assertContains("src/utils/studentReport.js", [
    /if \(!marked\) return null/,
    /if \(pct === null\) return "No records"/,
  ]);
  const dialog = source("src/components/reports/StudentReportDialog.jsx");
  assert.match(dialog, /No attendance has been recorded for this student/);
  // JSX wraps prose across lines, so match the words, not the spacing.
  assert.match(dialog, /not a\s+percentage of zero/s);
});

test("the report explains that unmarked days are not absences", () => {
  const dialog = source("src/components/reports/StudentReportDialog.jsx");
  assert.match(dialog, /nobody marked are not counted as absences/s);
});

test("the report reads its data from the single server-side endpoint", () => {
  // The marks API returns subject_id with no name and the students API returns
  // class_id with no name. A client-side join would need every subject and
  // class loaded per report, so the server does it in one read.
  const dialog = source("src/components/reports/StudentReportDialog.jsx");
  assert.match(dialog, /reportsApi\.studentReport\(studentId\)/);
  assert.doesNotMatch(dialog, /marksApi|marksService|api\/marks/);
  assert.doesNotMatch(dialog, /listSubjects/, "no per-report subject lookup");
});

test("the popup's Download button renders the term that is on screen", () => {
  // A PDF is a snapshot of what the admin is looking at, so the button has to
  // hand the rendered term to the printer -- not invent its own.
  const dialog = source("src/components/reports/StudentReportDialog.jsx");
  assert.match(dialog, /import \{ downloadStudentReport \} from "\.\.\/\.\.\/utils\/studentReportPdf"/);
  assert.match(dialog, /downloadStudentReport\(data, term/);
  assert.match(dialog, />\s*Download PDF\s*<\/button>/);
  // The term lives in the dialog so both the selector and the printer agree.
  assert.match(dialog, /onTermChange=\{setTerm\}/);
});

test("Download and Close are visibly buttons", () => {
  // Download sits on the report's head and is the action an admin came for.
  const dialog = source("src/components/reports/StudentReportDialog.jsx");
  assert.match(dialog, /className="btn primary"/, "Download is the app's primary action");
  assert.match(dialog, /className="btn ghost"/, "Close is a ghost button");
});

test("the report prints through a pure model with branding support", () => {
  // The drawing code is thin; buildPdfModel decides what a PDF may and may not
  // contain, and it returns the document as data so node tests can read it
  // without a PDF parser.
  const pdf = source("src/utils/studentReportPdf.js");
  assert.match(pdf, /export function buildPdfModel/);
  assert.match(pdf, /export function downloadStudentReport/);
  assert.match(pdf, /from "jspdf"/);
  assert.match(pdf, /from "jspdf-autotable"/);
  assert.match(pdf, /schoolName/, "supports school branding");
  assert.match(pdf, /schoolLogoUrl/, "supports school logo");
  assert.match(pdf, /pageNumber/, "supports page numbers");
  assertContains("src/utils/studentReportPdf.js", [
    /\.save\(studentReportFilename\(/,
    /student-report-[a-z0-9-]+\.pdf/,
  ]);
});

test("attendance heatmap is included in the attendance tab", () => {
  const dialog = source("src/components/reports/StudentReportDialog.jsx");
  assert.match(dialog, /import AttendanceHeatmap from "\.\/AttendanceHeatmap"/);
  assert.match(dialog, /<AttendanceHeatmap/);
});

// ---- Per-staff report ----

test("the reports API client reaches the server's staff report endpoint with filters", () => {
  assertContains("src/api/reports.js", [
    /export const staffReport = \(staffId, params = \{\}\) =>/,
    /reports\/staff\/\$\{staffId\}/,
    /params: reportParams\(params\)/,
  ]);
});

test("the reports page lists staff with server-paginated table and search", () => {
  const page = source("src/pages/admin/AdminReports.jsx");
  assert.match(page, /reportsApi\.staffReports/, "the list must come from the reports API");
  assert.match(page, /aria-label="Search staff"/);
  assert.match(page, /staffPage/, "pagination state");
  assert.match(page, /staffPageSize/, "page size state");
});

test("the staff list uses server-side pagination", () => {
  const page = source("src/pages/admin/AdminReports.jsx");
  assert.match(page, /listQuery\(\{/);
  assert.match(page, /page: staffPage/);
  assert.match(page, /pageSize: staffPageSize/);
  assert.match(page, /Pagination/, "pagination component rendered");
});

test("the staff report uses the shared drawer that closes on Escape", () => {
  const dialog = source("src/components/reports/StaffReportDialog.jsx");
  const rightDrawer = source("src/components/ui/RightDrawer.jsx");
  assert.match(dialog, /import RightDrawer from "\.\.\/ui\/RightDrawer"/);
  assert.match(dialog, /<RightDrawer/);
  assert.match(rightDrawer, /event\.key === "Escape"[\s\S]*?requestClose\(\)/, "Escape must close the report");
  assert.match(rightDrawer, /role="dialog"/);
  assert.match(rightDrawer, /aria-modal="true"/);
  assert.match(dialog, /className="sr-actions"/);
});

test("the staff report shows details, salary and attendance in tabs", () => {
  const dialog = source("src/components/reports/StaffReportDialog.jsx");
  assert.match(dialog, /ProfileTab|<Tabs/, "tabbed layout");
  assert.match(dialog, /Profile/, "profile tab");
  assert.match(dialog, /Salary/, "salary tab");
  assert.match(dialog, /Attendance/, "attendance tab");
  // Salary is a set of window months, each with its paid-on date.
  assert.match(dialog, /salaryRows\(salary\)/);
  assert.match(dialog, /row\.record\.paid_on/);
});

test("an unpaid staff month is a dash, never a payment of zero", () => {
  const dialog = source("src/components/reports/StaffReportDialog.jsx");
  assert.match(dialog, /unpaid in that window, never a\s+payment of zero/s);
  assert.match(dialog, /salaryRows\(salary\)/);
  const utils = source("src/utils/staffReport.js");
  assert.match(utils, /record: byMonth\.get\(month\) \|\| null/);
});

test("no attendance is 'No records', never a percentage of zero", () => {
  assertContains("src/utils/staffReport.js", [
    /hasAttendance\(attendance\)/,
  ]);
  const dialog = source("src/components/reports/StaffReportDialog.jsx");
  assert.match(dialog, /No attendance has been recorded for this staff member/);
});

test("the staff popup's Download renders the same report object on screen", () => {
  const dialog = source("src/components/reports/StaffReportDialog.jsx");
  assert.match(dialog, /import \{ downloadStaffReport \} from "\.\.\/\.\.\/utils\/staffReportPdf"/);
  assert.match(dialog, /downloadStaffReport\(data/);
  assert.match(dialog, />\s*Download PDF\s*<\/button>/);
});

test("the staff PDF prints through a pure model with branding support", () => {
  const pdf = source("src/utils/staffReportPdf.js");
  assert.match(pdf, /export function buildPdfModel/);
  assert.match(pdf, /export function downloadStaffReport/);
  assert.match(pdf, /from "jspdf"/);
  assert.match(pdf, /from "jspdf-autotable"/);
  assert.match(pdf, /schoolName/, "supports school branding");
  assert.match(pdf, /schoolLogoUrl/, "supports school logo");
  assert.match(pdf, /pageNumber/, "supports page numbers");
  assertContains("src/utils/staffReportPdf.js", [
    /\.save\(staffReportFilename\(/,
    /staff-report-[a-z0-9-]+\.pdf/,
  ]);
});

test("attendance heatmap is included in the staff attendance tab", () => {
  const dialog = source("src/components/reports/StaffReportDialog.jsx");
  assert.match(dialog, /import AttendanceHeatmap from "\.\/AttendanceHeatmap"/);
  assert.match(dialog, /<AttendanceHeatmap/);
});

test("My Profile reads the caller's own record from a session-scoped endpoint", () => {
  assertContains("src/api/profile.js", [
    /\.get\("\/auth\/me\/profile"\)/,
    /\.patch\("\/auth\/me\/profile", fields\)/,
    /\.post\("\/auth\/me\/avatar"/,
    /\.delete\("\/auth\/me\/avatar"\)/,
  ]);
  assertContains("src/pages/profile/ProfileWorkspace.jsx", [
    /profileApi\.getMyProfile\(\)/,
    /<ProfileSummaryCard/,
    /<PersonalInformationCard/,
  ]);
  const summary = source("src/pages/profile/cards/ProfileSummaryCard.jsx");
  for (const field of ["display_name", "username", "email", "school_name"]) {
    assert.match(summary, new RegExp(`profile\\.${field}`), `${field} must be shown`);
  }
  // Identity fields are display-only. The edit drawer is built only from the
  // server's editable_fields list, so it cannot grow a role/email/school input.
  const fieldConfig = source("src/pages/profile/profileFieldConfig.js");
  assert.match(fieldConfig, /profile\?\.editable_fields/);
  assert.match(fieldConfig, /export function editableFields/);
  const drawer = source("src/pages/profile/cards/drawers/EditProfileDrawer.jsx");
  assert.match(drawer, /editableFields\(profile, order\)/);
  const editFields = source("src/pages/profile/cards/drawers/ProfileEditFields.jsx");
  for (const field of ["username", "email", "role", "school_id", "user_id"]) {
    assert.doesNotMatch(
      fieldConfig,
      new RegExp(`^\\s{2}${field}:`, "m"),
      `${field} must not have an editable field config`
    );
    assert.doesNotMatch(
      editFields,
      new RegExp(`name="${field}"|value=\\{\\s*profile\\.${field}`),
      `${field} must not be an editable input`
    );
  }
});

test("the profile page changes the password through the security drawer", () => {
  assertContains("src/pages/profile/cards/drawers/ChangePasswordDrawer.jsx", [
    /authApi\.changePassword\(form\.currentPassword, form\.newPassword\)/,
    /autoComplete="current-password"/,
    /newPassword\.length < 8/,
    /newPassword !== confirmPassword/,
  ]);
  assertContains("src/pages/profile/cards/AccountSecurityCard.jsx", [
    /Two-Factor Authentication/,
    /Not available/,
  ]);
  assertContains("src/components/ui/PasswordInput.jsx", [
    /visible \? "text" : "password"/,
    /aria-pressed=\{visible\}/,
    /aria-describedby=\{hint \? `\$\{id\}-hint` : undefined\}/,
  ]);
});

test("every role has a profile route under its own portal", () => {
  const app = source("src/App.jsx");
  for (const [role, prefix] of [
    ["parent", "parent"],
    ["teacher", "teacher"],
    ["admin", "admin"],
    ["pilot", "pilot"],
    ["master", "master"],
    ["submaster", "master"],
  ]) {
    assert.match(app, new RegExp(`path="profile" element=\\{<UserProfile />\\}`), `${role} is missing a profile route`);
    const portalRoute = ["teacher", "admin", "parent"].includes(role)
      ? `path="/${prefix}"`
      : `path="/${prefix}/*"`;
    assert.ok(app.includes(portalRoute), `${role} has no portal route to hang it on`);
  }
});

test("the profile link sits above Sign Out in both layouts", () => {
  // Above, not instead: signing out is the last thing in the sidebar, so a
  // profile entry placed after it would be stranded below the fold.
  for (const layout of [
    "src/components/layout/WebLayout.jsx",
    "src/components/layout/MobileLayout.jsx",
  ]) {
    const text = source(layout);
    // The wide sidebar renders the words as a text node after an icon span; the
    // phone topbar is icon-only and carries the label as accessible text. Match
    // whichever this layout uses.
    const profileAt = Math.max(
      ...[/My Profile/.exec(text), /aria-label="My Profile"/.exec(text)].map(
        (m) => (m ? m.index : -1)
      )
    );
    // Compare rendered positions, not the first textual hit: a comment
    // mentioning Sign Out would otherwise decide the order.
    const signOutAt = /<span[^>]*>\s*Sign Out\s*<\/span>/.exec(text)?.index ?? -1;
    assert.ok(profileAt !== -1 && signOutAt !== -1, `${layout} is missing a footer control`);
    assert.ok(
      profileAt < signOutAt,
      `${layout} puts the profile link after Sign Out`
    );
  }
});

test("the profile link is derived from the session role, not hardcoded", () => {
  // One link has to reach five different portals, so the path comes from the
  // signed-in role. Hardcoding one prefix would send four roles to a 404.
  for (const layout of [
    "src/components/layout/WebLayout.jsx",
    "src/components/layout/MobileLayout.jsx",
  ]) {
    assertContains(layout, [
      /parent: "\/parent\/profile"/,
      /teacher: "\/teacher\/profile"/,
      /admin: "\/admin\/profile"/,
      /subadmin: "\/admin\/profile"/,
      /pilot: "\/pilot\/profile"/,
      /master: "\/master\/profile"/,
      /submaster: "\/master\/profile"/,
    ]);
  }
});

test("the profile page renders inside the signed-in role's own shell", () => {
  // Reusing the role's shell keeps its nav and school branding rather than
  // dropping the user onto an unbranded page.
  assertContains("src/pages/UserProfile.jsx", [
    /SHELLS/,
    /parent: ParentContent/,
    /teacher: TeacherShell/,
    /admin: AdminShell/,
    /subadmin: AdminShell/,
    /pilot: PilotShell/,
    /master: MasterShell/,
    /submaster: MasterShell/,
    /<Shell>/,
  ]);
});

test("shared form grids and table scroll hosts shrink safely on narrow viewports", () => {
  const css = source("src/styles/global.css");
  const tokens = source("src/styles/tokens.css");
  assert.match(tokens, /--table-min-width:\s*38\.75rem/);
  assert.match(tokens, /--filter-col-min:\s*10rem/);
  assert.match(tokens, /--control-height-default:\s*2\.75rem/);
  assert.match(tokens, /--control-height:\s*var\(--control-height-default\)/);
  assert.match(css, /\.grid2 \{ grid-template-columns: repeat\(2, minmax\(0, 1fr\)\); \}/);
  assert.match(css, /\.grid2 > \*, \.grid3 > \*, \.grid4 > \* \{ min-width: 0; \}/);
  assert.match(css, /@media \(max-width: 640px\) \{\s*\.grid2, \.grid3, \.grid4 \{ grid-template-columns: minmax\(0, 1fr\); \}/);
  assert.match(css, /\.filters-bar \{[^}]*repeat\(auto-fit, minmax\(min\(100%, var\(--filter-col-min\)\), 1fr\)\)/s);
  assert.match(css, /\.table-scroll \{[^}]*overflow-x:\s*auto/s);
  assert.match(css, /\.data-table \{[^}]*min-width:\s*var\(--table-min-width\)/s);
  assert.match(css, /\.cta-row \{[^}]*flex-wrap:\s*wrap/s);
  // Two-column create forms (Add Staff / Add Student) ride the same grid2
  // stack: short controls pair up, wide/conditional controls span, and the
  // flow margin is dropped so the grid gap alone spaces the rows.
  assert.match(css, /\.form-grid \{ gap: 12px 16px; \}/);
  assert.match(css, /\.form-grid \.field \{ margin-bottom: 0; \}/);
  assert.match(css, /\.form-grid > \.span-2, \.form-grid > \.cta-row \{ grid-column: 1 \/ -1; \}/);
  // The staff modal rides the shared grid2 stack; the student drawer ships its
  // own two-column form grid that collapses to one column on a phone.
  assert.match(
    source("src/pages/admin/AdminStaff.jsx"),
    /className="grid2 form-grid"/,
    "AdminStaff.jsx should lay its create form out in two columns"
  );
  assert.match(
    source("src/components/admin/StudentAddDrawer.jsx"),
    /className=\{styles\.formGrid\}/,
    "StudentAddDrawer.jsx should lay its create form out in two columns"
  );
  const studentDrawerCss = source("src/components/admin/StudentAddDrawer.module.css");
  assert.match(studentDrawerCss, /\.formGrid \{[^}]*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/s);
  assert.match(studentDrawerCss, /@media[\s\S]*?\.formGrid \{[^}]*grid-template-columns: 1fr/s);
  const layout = source("src/components/layout/WebLayout.module.css");
  assert.match(layout, /@media \(max-width: 1023px\)[\s\S]*?\.content\s*\{[^}]*overflow-x:\s*clip/s);
});

test("Add Staff and Add Student pair fields into two-column rows without holes", () => {
  // A lone control in the left cell leaves a visual hole beside it, so the
  // short controls must pair like with like and only genuinely wide controls
  // (conditional fields, uploads, textareas) may span both columns.
  const formBody = (file) => {
    const match = source(file).match(/<div className="grid2 form-grid">([\s\S]*?)<\/div>\s*<\/form>/);
    assert.ok(match, `${file} should wrap its create form in the two-column grid`);
    return { body: match[1], file };
  };

  const { body: staff, file: staffFile } = formBody("src/pages/admin/AdminStaff.jsx");
  for (const conditional of ["Other staff", "Pilot"]) {
    assert.match(
      staff,
      new RegExp(`${conditional}" \\? \\(\\s*<div className="field span-2">`),
      `${staffFile}: the ${conditional} field should span both columns when shown`
    );
  }
  assert.ok(
    staff.indexOf("Aadhaar card number") < staff.indexOf("Present address"),
    `${staffFile}: Aadhaar should sit beside Gender so the address textareas pair`
  );
  assert.ok(
    staff.indexOf("Present address") < staff.indexOf("Permanent address"),
    `${staffFile}: the two address textareas should share a row`
  );
  const lastStaffField = staff.slice(0, staff.indexOf("cta-row")).lastIndexOf("Emergency contact number");
  assert.ok(lastStaffField > staff.indexOf("Permanent address"), `${staffFile}: Emergency contact should close the field rows`);
  assert.match(source(staffFile), /Cancel[\s\S]*?form="staff-form"[\s\S]*?Add Staff/);

  // The student create form lives in the add drawer's own two-column grid.
  const studentFile = "src/components/admin/StudentAddDrawer.jsx";
  const student = source(studentFile);
  const studentForm = student.match(
    /<div className=\{styles\.formGrid\}>([\s\S]*?)<\/div>\s*<div className=\{styles\.ctaRow\}>/
  );
  assert.ok(studentForm, `${studentFile} should wrap its create form in the two-column grid`);
  const studentBody = studentForm[1];
  assert.match(studentBody, /\{styles\.field\} span-2`\}>\s*<ImageUpload/, `${studentFile}: photo upload should span both columns`);
  assert.match(studentBody, /\{styles\.field\} span-2[^`]*`\}>\s*<DocumentUpload/, `${studentFile}: document upload should span both columns`);
  assert.match(
    studentBody,
    /\{styles\.field\} span-2 full-width`\}>\s*<label>Address<\/label>/,
    `${studentFile}: the parent address textarea should span both columns`
  );
  assert.ok(
    studentBody.indexOf("Emergency number") < studentBody.indexOf("<label>Address</label>"),
    `${studentFile}: email/emergency should pair before the full-width address row`
  );
  assert.match(student, /\{styles\.ctaRow\}[\s\S]*?Cancel[\s\S]*?Add Student/);
});

test("the profile cards keep a responsive two-column grid", () => {
  const page = source("src/pages/profile/ProfileWorkspace.jsx");
  assert.match(page, /className=\{styles\.cardGrid\}/);
  const css = source("src/pages/profile/cards/ProfileCards.module.css");
  assert.match(css, /\.cardGrid \{[^}]*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/s);
  assert.match(
    css,
    /@media \(max-width: 56\.25rem\) \{[\s\S]*\.cardGrid \{\s*grid-template-columns: minmax\(0, 1fr\)/
  );
  assertContains("src/pages/profile/cards/drawers/DrawerShell.jsx", [
    /import RightDrawer from "\.\.\/\.\.\/\.\.\/\.\.\/components\/ui\/RightDrawer"/,
    /<RightDrawer open\s+className=\{styles\.drawerTheme\}/,
  ]);
  assert.match(
    css,
    /\.page,\s*\.drawerTheme\s*\{[\s\S]*?--tpf-teal:\s*#0e8c8c;/,
    "profile drawer tokens must be available inside the portaled overlay"
  );
  const summaryCss = source("src/components/profile/StaffSelfSummary.module.css");
  // The salary table keeps a min-width so its columns stay readable; the card
  // scrolls it internally rather than letting it widen the page.
  assert.match(summaryCss, /\.tableScroll \{[^}]*overflow-x: auto/);
  assertContains("src/components/profile/StaffSelfSummary.jsx", [
    /<div className=\{styles\.tableScroll\}>/,
  ]);
});

test("the profile workspace combines identity, cards and the drawers", () => {
  assertContains("src/pages/profile/ProfileWorkspace.jsx", [
    /<ProfileSummaryCard/,
    /<AccountSecurityCard/,
    /<EditProfileDrawer/,
    /<ChangePasswordDrawer/,
    /<ProfilePhotoDrawer/,
  ]);
  assertContains("src/pages/profile/cards/ProfileSummaryCard.jsx", [
    /<h2/,
    /Edit Profile/,
    /Change Password/,
    /derivedAccountId/,
  ]);
});

test("attendance and pay are two separate sections side by side", () => {
  // The two summary cards sit side by side above the calendar, then the
  // calendar and its legend split the row below.
  const component = source("src/components/profile/StaffSelfSummary.jsx");
  assert.match(component, /<div className=\{styles\.summaryGrid\}>/);
  assertContains("src/components/profile/StaffSelfSummary.jsx", [
    /<h2 id="report-attendance-title"/,
    /<h2 id="report-salary-title"/,
  ]);
  const css = source("src/components/profile/StaffSelfSummary.module.css");
  assert.match(css, /\.summaryGrid \{[^}]*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
  assert.match(css, /@media \(max-width: 900px\) \{[\s\S]*\.summaryGrid \{\s*grid-template-columns: minmax\(0, 1fr\)/);
  // Calendar on the left, legend on the right, stacking below 1080px.
  assert.match(css, /\.calendarLayout \{[^}]*grid-template-columns: minmax\(0, 1fr\) 17rem/);
  assert.match(css, /@media \(max-width: 1080px\) \{[\s\S]*\.calendarLayout \{\s*grid-template-columns: minmax\(0, 1fr\)/);
  assert.match(component, /<h2 className=\{styles\.cardTitle\}>Salary History<\/h2>/);
  assert.doesNotMatch(component, /attendanceDays|profile-avatar/);
});

test("the sidebar does not spend vertical space on a greeting", () => {
  // The branding block is intentionally compact: product mark, school card and
  // portal label only, so the navigation gets the height.
  const layout = source("src/components/layout/WebLayout.jsx");
  assert.doesNotMatch(layout, /Welcome \{firstName\}|styles\.welcome/);
});

test("the session caches display_name from /auth/me", () => {
  // The sidebar needs the name on every portal, so it has to survive in the
  // cached session rather than each layout fetching it.
  assertContains("src/context/AuthContext.jsx", [
    /displayName: me\.display_name/,
    /prev\.displayName === me\.display_name/,
  ]);
});

test("the cached session keeps username and email alongside the branding", () => {
  // All three come from the same /auth/me call, so they are cached together
  // and the effect's equality check has to consider all of them.
  assertContains("src/context/AuthContext.jsx", [
    /email: me\.email/,
    /username: me\.username/,
  ]);
});

test("AdminClasses hydrates subject catalog metadata without blocking core details", () => {
  const page = source("src/pages/admin/AdminClasses.jsx");
  assert.match(
    page,
    /const catalogPromise = academicsApi\.listSubjects\(\)\.catch\(\(\) => \[\]\);/,
  );
  assert.match(
    page,
    /const \[classRes, studentsRes, offeringsRes\] = await Promise\.all\(\[[\s\S]*?academicsApi\.listClassOfferings\(drawerClassId\)[\s\S]*?\]\);/,
  );
  const loadStart = page.indexOf("async function load()");
  const loadingEnd = page.indexOf("setDrawerLoading(false);", loadStart);
  const catalogAwait = page.indexOf("const catalogRes = await catalogPromise;", loadStart);
  assert.ok(loadStart > 0 && loadingEnd > loadStart && catalogAwait > loadingEnd,
    "core drawer details must render before the catalog lookup resolves");
  assertContains("src/pages/admin/AdminClasses.jsx", [
    /academicsApi\.listClasses\(\)\.then\(\(list\) => list\.find\(\(c\) => c\.class_id === drawerClassId\)\)/,
    /peopleApi\.listStudents\(\{ class_id: drawerClassId \}\)/,
    /const catalogById = new Map\(/,
    /\(catalogRes \|\| \[\]\)\.map\(\(subject\) => \[subject\.subject_id, subject\]\)/,
    /const catalog = catalogById\.get\(offering\.subject_id\)/,
    /name: offering\.subject_name \|\| catalog\?\.name \|\| ""/,
    /code: catalog\?\.code \|\| offering\.code \|\| ""/,
    /setDrawerSubjects\(/,
    /\{subject\.name \|\| `Subject #\$\{subject\.subject_id\}`\}/,
    /\{subject\.code \|\| \(subject\.is_required === false \? "Optional" : "Required"\)\}/,
  ]);
  assert.doesNotMatch(page, /setDrawerSubjects\(offeringsRes \|\| \[\]\)/);
});
