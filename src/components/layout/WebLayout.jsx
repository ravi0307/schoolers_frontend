import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { NavLink, Outlet, Link, useLocation, useNavigate } from "react-router-dom";
import {
  ChevronDown,
  GraduationCap,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  UserRound,
  X,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { resolveMediaUrl } from "../../api/client";
import styles from "./WebLayout.module.css";

const PortalShellContext = createContext(false);

// Each role's profile lives under its own portal prefix, so the link is
// derived from the session rather than passed down by every shell.
const PROFILE_PATH = {
  parent: "/parent/profile",
  teacher: "/teacher/profile",
  admin: "/admin/profile",
  subadmin: "/admin/profile",
  pilot: "/pilot/profile",
  master: "/master/profile",
  submaster: "/master/profile",
  staff: "/staff/profile",
};

// Desktop rail preference. localStorage is the only persistence the shell has,
// and a failure to read it must never break navigation.
const COLLAPSED_KEY = "schoolers.sidebar.collapsed";

function readCollapsedPreference() {
  try {
    return window.localStorage.getItem(COLLAPSED_KEY) === "1";
  } catch {
    return false;
  }
}

function isChildActive(item, pathname) {
  return Boolean(
    item.items?.some(
      (child) => pathname === child.to || pathname.startsWith(`${child.to}/`),
    ),
  );
}

/** Expandable groups may sit at the top level or inside a section. */
function collectGroups(navItems) {
  return navItems
    .flatMap((entry) => (entry.section ? entry.items : [entry]))
    .filter((item) => item.items?.length);
}

function openGroupsFor(navItems, pathname) {
  const open = {};
  for (const group of collectGroups(navItems)) {
    if (isChildActive(group, pathname)) open[group.label] = true;
  }
  return open;
}

function groupIdFor(label) {
  return `nav-group-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
}

export default function WebLayout({
  navItems,
  portalLabel,
  children,
  // Every portal exposes the desktop icon rail. A shell can opt out with an
  // explicit `collapsible={false}` if a future layout needs the fixed width.
  collapsible = true,
}) {
  const { logout, user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const profilePath = PROFILE_PATH[user?.role] || "/";
  const parentShellMounted = useContext(PortalShellContext);
  const [drawerOpen, setDrawerOpen] = useState(false);
  // A group starts open when one of its children is the current route, so a
  // refresh or deep link never hides the active page. Later route changes
  // expand the matching group again without closing groups the user opened.
  const [openGroups, setOpenGroups] = useState(() =>
    openGroupsFor(navItems, location.pathname),
  );
  const [collapsed, setCollapsed] = useState(readCollapsedPreference);
  const [flyout, setFlyout] = useState(null);
  const [tooltip, setTooltip] = useState(null);
  const [isMobile, setIsMobile] = useState(
    () => typeof window !== "undefined" && window.matchMedia("(max-width: 1023px)").matches
  );
  const toggleRef = useRef(null);
  const sidebarRef = useRef(null);
  const flyoutRef = useRef(null);
  const flyoutTriggerRef = useRef(null);
  // Set when a link inside the desktop flyout is activated, so the route
  // change can move focus into the destination page instead of leaving it on
  // a node that is about to be unmounted with the flyout.
  const flyoutNavigationRef = useRef(false);
  const navRef = useRef(navItems);
  navRef.current = navItems;
  const [schoolLogoFailed, setSchoolLogoFailed] = useState(false);

  // The rail is desktop-only; on a narrow viewport the drawer is always full.
  const compact = collapsible && collapsed && !isMobile;

  useEffect(() => {
    if (parentShellMounted) return undefined;
    const media = window.matchMedia("(max-width: 1023px)");
    const onChange = (event) => {
      setIsMobile(event.matches);
      if (!event.matches) setDrawerOpen(false);
      setFlyout(null);
      setTooltip(null);
    };
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, [parentShellMounted]);

  useEffect(() => {
    setDrawerOpen(false);
    setFlyout(null);
    setTooltip(null);
    if (!flyoutNavigationRef.current) return;
    flyoutNavigationRef.current = false;
    // The focused flyout link is unmounted by this effect, which would drop
    // focus to the document. Continue keyboard navigation at the new page's
    // main landmark instead. preventScroll keeps the route's own scroll
    // restoration intact.
    document.getElementById("main-content")?.focus({ preventScroll: true });
  }, [location.pathname]);

  useEffect(() => {
    const activeGroups = collectGroups(navRef.current).filter((group) =>
      isChildActive(group, location.pathname),
    );
    if (!activeGroups.length) return;
    setOpenGroups((prev) => {
      if (activeGroups.every((group) => prev[group.label])) return prev;
      const next = { ...prev };
      for (const group of activeGroups) next[group.label] = true;
      return next;
    });
  }, [location.pathname, navItems]);

  useEffect(() => {
    try {
      window.localStorage.setItem(COLLAPSED_KEY, collapsed ? "1" : "0");
    } catch {
      // Private mode or a blocked storage API: the rail still works for the
      // current session, it just will not be remembered.
    }
  }, [collapsed]);

  useEffect(() => setSchoolLogoFailed(false), [user?.schoolLogoUrl]);

  useEffect(() => {
    if (!isMobile || !drawerOpen) return undefined;
    const previousOverflow = document.body.style.overflow;
    const toggleButton = toggleRef.current;
    document.body.style.overflow = "hidden";
    const focusable = () =>
      sidebarRef.current?.querySelectorAll(
        'a[href], button:not(:disabled), [tabindex]:not([tabindex="-1"])'
      ) || [];
    const firstFocusable = focusable()[0];
    firstFocusable?.focus();
    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        setDrawerOpen(false);
        return;
      }
      if (event.key !== "Tab") return;
      const items = Array.from(focusable());
      if (!items.length) {
        event.preventDefault();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
      if (toggleButton?.isConnected) toggleButton.focus();
    };
  }, [drawerOpen, isMobile]);

  // A flyout is a desktop rail affordance. Dismiss it on an outside click or
  // Escape, and put focus back on its trigger when the keyboard closes it.
  useEffect(() => {
    if (!flyout) return undefined;
    const onPointerDown = (event) => {
      if (flyoutRef.current?.contains(event.target)) return;
      if (event.target.closest?.("[data-nav-flyout-trigger]")) return;
      setFlyout(null);
    };
    const onKeyDown = (event) => {
      if (event.key !== "Escape") return;
      setFlyout(null);
      flyoutTriggerRef.current?.focus();
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [flyout]);

  useEffect(() => {
    if (!flyout) return;
    flyoutRef.current?.querySelector("a")?.focus();
  }, [flyout]);

  // A standalone rail tooltip can cover page content while the pointer or
  // keyboard focus stays on its trigger. Escape dismisses it without moving
  // focus, so the trigger keeps its place in the tab order.
  useEffect(() => {
    if (!tooltip) return undefined;
    const onKeyDown = (event) => {
      if (event.key === "Escape") setTooltip(null);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [tooltip]);

  if (parentShellMounted) return children ?? <Outlet />;

  // School branding sits above the portal label for every role scoped to a
  // school (admin, teacher, parent, pilot). Master has no school of its own,
  // so it keeps the product brand instead of inventing one.
  const schoolName = user?.schoolName;
  // logo_url is stored server-relative (/api/v1/schools/uploads/...); the dev
  // server has no /api proxy, so it must be resolved against the API origin
  // or the <img> receives the SPA's index.html and silently fails to decode.
  const schoolLogo = resolveMediaUrl(user?.schoolLogoUrl);
  const initials = schoolName
    ? schoolName
        .split(/\s+/)
        .filter((w) => /[a-z0-9]/i.test(w))
        .slice(0, 2)
        .map((w) => w[0].toUpperCase())
        .join("")
    : "";

  function closeDrawer() {
    setDrawerOpen(false);
  }

  function showTooltip(event, label) {
    if (!compact) return;
    const rect = event.currentTarget.getBoundingClientRect();
    setTooltip({
      label,
      top: Math.max(8, Math.min(rect.top + rect.height / 2, window.innerHeight - 8)),
    });
  }

  function hideTooltip() {
    setTooltip(null);
  }

  function toggleGroup(item, event) {
    hideTooltip();
    if (compact) {
      const alreadyOpen = flyout?.label === item.label;
      if (alreadyOpen) {
        setFlyout(null);
        return;
      }
      flyoutTriggerRef.current = event.currentTarget;
      const rect = event.currentTarget.getBoundingClientRect();
      const estimatedHeight = 56 + item.items.length * 40;
      setFlyout({
        label: item.label,
        left: (sidebarRef.current?.getBoundingClientRect().right ?? 0) + 8,
        top: Math.max(
          8,
          Math.min(rect.top, window.innerHeight - estimatedHeight - 8),
        ),
        items: item.items,
      });
      return;
    }
    setOpenGroups((prev) => ({ ...prev, [item.label]: !prev[item.label] }));
  }

  function renderBadge(item) {
    if (item.badge == null || item.badge === "") return null;
    // The collapsed rail has room for a corner chip, not a full-width count.
    // Cap the visible digits but leave the exact number in the accessible
    // name so assistive technology still announces it.
    const count = Number(item.badge);
    const clipped = compact && Number.isFinite(count) && count > 99;
    return (
      <span className={styles.navBadge} aria-label={`${item.badge} unread`}>
        {clipped ? "99+" : item.badge}
      </span>
    );
  }

  function navAriaLabel(item) {
    if (!compact) return undefined;
    return item.badge == null || item.badge === ""
      ? item.label
      : `${item.label}, ${item.badge} unread`;
  }

  // Entries whose destination encodes a query (e.g. /teacher/broadcasts?tab=sent)
  // share a pathname, so NavLink's pathname match cannot distinguish them.
  // Their active state is query-aware only, and that same result must drive
  // both the styling and aria-current so screen readers announce one link.
  function tabLinkActive(item) {
    const [path, query] = item.to.split("?");
    if (!query) return false;
    if (!item.exactSearch) return location.pathname === path && location.search.includes(query);
    const requested = new URLSearchParams(location.search).get("tab");
    const activeTab = ["sent", "drafts", "received"].includes(requested) ? requested : "sent";
    return location.pathname === path && activeTab === new URLSearchParams(query).get("tab");
  }

  function renderLink(item, { child = false, fromFlyout = false } = {}) {
    const children = (
      <>
        <item.icon className={styles.navIcon} aria-hidden="true" />
        <span className={styles.navLabel}>{item.label}</span>
        {renderBadge(item)}
      </>
    );
    const tooltipLabel = navAriaLabel(item) || item.label;
    // Only set flyout navigation intent when this link will change the pathname,
    // preventing stale state from affecting unrelated navigation after same-route clicks.
    const willNavigateAway = location.pathname !== item.to.split("?")[0];
    const shared = {
      to: item.to,
      onClick: (event) => {
        // Modifier-clicks open the destination in a new tab, so this tab does
        // not navigate and a set flag would leak into the next pathname change.
        // Only record flyout navigation for a plain, unmodified activation.
        const modified = event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
        if (
          fromFlyout &&
          willNavigateAway &&
          !modified &&
          event.button === 0 &&
          !event.defaultPrevented
        ) {
          flyoutNavigationRef.current = true;
        }
        closeDrawer();
      },
      "aria-label": navAriaLabel(item),
      onMouseEnter: (event) => showTooltip(event, tooltipLabel),
      onMouseLeave: hideTooltip,
      onFocus: (event) => showTooltip(event, tooltipLabel),
      onBlur: hideTooltip,
    };
    if (item.to.includes("?")) {
      const active = tabLinkActive(item);
      return (
        <Link
          key={item.to}
          {...shared}
          aria-current={active ? "page" : undefined}
          className={`${styles.navLink}${child ? ` ${styles.navChildLink}` : ""}${active ? ` ${styles.navLinkActive} active` : ""}`}
        >
          {children}
        </Link>
      );
    }
    return (
      <NavLink
        key={item.to}
        {...shared}
        end={item.end}
        className={({ isActive }) =>
          // `end` opts an item out of NavLink's default prefix match, so
          // parent paths like /teacher/resources stay inactive on child
          // pages while still highlighting on the parent route itself.
          `${styles.navLink}${child ? ` ${styles.navChildLink}` : ""}${isActive ? ` ${styles.navLinkActive} active` : ""}`
        }
      >
        {children}
      </NavLink>
    );
  }

  function renderGroup(item) {
    const activeChild = isChildActive(item, location.pathname);
    const expanded = !!openGroups[item.label];
    const groupId = groupIdFor(item.label);
    const flyoutId = `${groupId}-flyout`;
    const groupOpen = compact ? flyout?.label === item.label : expanded;
    return (
      <div key={item.label} className={styles.navGroup}>
        <button
          type="button"
          data-nav-flyout-trigger={compact ? "true" : undefined}
          className={`${styles.navLink} ${styles.navGroupToggle}${
            activeChild ? ` ${styles.navGroupActive}` : ""
          }`}
          aria-expanded={groupOpen}
          aria-controls={groupOpen ? (compact ? flyoutId : groupId) : undefined}
          aria-label={navAriaLabel(item)}
          onMouseEnter={(event) =>
            showTooltip(event, navAriaLabel(item) || item.label)
          }
          onMouseLeave={hideTooltip}
          onFocus={(event) =>
            showTooltip(event, navAriaLabel(item) || item.label)
          }
          onBlur={hideTooltip}
          onClick={(event) => toggleGroup(item, event)}
        >
          <item.icon className={styles.navIcon} aria-hidden="true" />
          <span className={styles.navLabel}>{item.label}</span>
          {renderBadge(item)}
          <ChevronDown
            className={`${styles.navChevron}${
              expanded && !compact ? ` ${styles.navChevronOpen}` : ""
            }`}
            aria-hidden="true"
          />
        </button>
        {!compact && expanded && (
          <div id={groupId} className={styles.navGroupItems}>
            {item.items.map((child) => renderLink(child, { child: true }))}
          </div>
        )}
      </div>
    );
  }

  function renderEntry(entry) {
    if (!entry.section) return renderEntryItem(entry);
    return (
      <div key={entry.section} className={styles.navSection} role="group" aria-label={entry.section}>
        <p className={styles.navSectionLabel}>{entry.section}</p>
        {entry.items.map(renderEntryItem)}
      </div>
    );
  }

  function renderEntryItem(item) {
    if (item.items?.length) return renderGroup(item);
    if (!item.to) return null;
    return renderLink(item);
  }

  return (
    <PortalShellContext.Provider value>
      <div className={`${styles.shell} web-shell`}>
        {isMobile && (
          <header className={styles.mobileHeader}>
            <button
              ref={toggleRef}
              type="button"
              className={styles.menuButton}
              aria-label={drawerOpen ? "Close navigation menu" : "Open navigation menu"}
              aria-expanded={drawerOpen}
              aria-controls="portal-sidebar"
              onClick={() => setDrawerOpen((open) => !open)}
            >
              {drawerOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
            </button>
            <span className={styles.mobileBrand}>{schoolName || "Schoolers"}</span>
            <span className={styles.mobilePortal}>{portalLabel}</span>
          </header>
        )}
        {isMobile && drawerOpen && (
          <button
            type="button"
            className={styles.backdrop}
            aria-label="Close navigation menu"
            onClick={closeDrawer}
          />
        )}
        <aside
          ref={sidebarRef}
          id="portal-sidebar"
          className={`${styles.sidebar} sidebar${compact ? ` ${styles.sidebarCollapsed}` : ""}${
            drawerOpen ? ` ${styles.sidebarOpen}` : ""
          }`}
          aria-label="Primary navigation"
          aria-hidden={isMobile && !drawerOpen}
          aria-modal={isMobile && drawerOpen ? "true" : undefined}
          role={isMobile ? "dialog" : undefined}
          inert={isMobile && !drawerOpen}
        >
          <div className={`${styles.sidebarHead} sidebar-head`}>
            <button
              type="button"
              className={styles.drawerClose}
              aria-label="Close navigation menu"
              onClick={() => {
                setDrawerOpen(false);
                toggleRef.current?.focus();
              }}
            >
              <X aria-hidden="true" />
            </button>
            <div className={styles.brandRow}>
              <div className={styles.product}>
                <GraduationCap className={styles.productIcon} aria-hidden="true" />
                <span className={styles.productName}>Schoolers</span>
              </div>
              {collapsible && !isMobile && (
                <button
                  type="button"
                  className={styles.collapseButton}
                  aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
                  aria-expanded={!collapsed}
                  aria-controls="portal-sidebar"
                  title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
                  onClick={() => {
                    setCollapsed((value) => !value);
                    setFlyout(null);
                    setTooltip(null);
                  }}
                >
                  {collapsed ? (
                    <PanelLeftOpen size={18} aria-hidden="true" />
                  ) : (
                    <PanelLeftClose size={18} aria-hidden="true" />
                  )}
                </button>
              )}
            </div>
            {schoolName ? (
              <div className={styles.schoolCard}>
                <span className={styles.schoolAvatar} aria-hidden="true">
                  {schoolLogo && !schoolLogoFailed ? (
                    <img
                      src={schoolLogo}
                      alt=""
                      onError={() => setSchoolLogoFailed(true)}
                    />
                  ) : (
                    initials || <GraduationCap size={18} />
                  )}
                </span>
                <span className={styles.schoolMeta}>
                  <span className={styles.schoolName}>{schoolName}</span>
                  <span className={styles.schoolRole}>{portalLabel}</span>
                </span>
              </div>
            ) : (
              <p className={styles.portalOnly}>{portalLabel}</p>
            )}
          </div>
          <nav className={styles.navScroll} aria-label="Portal">
            {navItems.map(renderEntry)}
          </nav>
          <footer className={styles.footer}>
            <NavLink
              to={profilePath}
              onClick={closeDrawer}
              aria-label={compact ? "My Profile" : undefined}
              onMouseEnter={(event) => showTooltip(event, "My Profile")}
              onMouseLeave={hideTooltip}
              onFocus={(event) => showTooltip(event, "My Profile")}
              onBlur={hideTooltip}
              className={({ isActive }) =>
                `${styles.navLink} ${styles.profileLink}${
                  isActive ? ` ${styles.navLinkActive} active` : ""
                }`
              }
            >
              <UserRound className={styles.navIcon} aria-hidden="true" />
              <span className={styles.navLabel}>My Profile</span>
            </NavLink>
            <button
              type="button"
              className={`${styles.signout} signout`}
              aria-label={compact ? "Sign Out" : undefined}
              onMouseEnter={(event) => showTooltip(event, "Sign Out")}
              onMouseLeave={hideTooltip}
              onFocus={(event) => showTooltip(event, "Sign Out")}
              onBlur={hideTooltip}
              onClick={() => {
                logout();
                navigate("/login");
              }}
            >
              <LogOut className={styles.navIcon} aria-hidden="true" />
              <span className={styles.navLabel}>Sign Out</span>
            </button>
          </footer>
          {compact && tooltip && (
            <div
              className={styles.tooltip}
              style={{ top: `${tooltip.top}px` }}
              role="tooltip"
              aria-hidden="true"
            >
              {tooltip.label}
            </div>
          )}
        </aside>
        {compact && flyout && (
          <div
            ref={flyoutRef}
            id={`${groupIdFor(flyout.label)}-flyout`}
            className={styles.flyout}
            style={{ top: `${flyout.top}px`, left: `${flyout.left}px` }}
            role="group"
            aria-label={flyout.label}
          >
            <p className={styles.flyoutTitle}>{flyout.label}</p>
            {flyout.items.map((child) =>
              renderLink(child, { child: true, fromFlyout: true }),
            )}
          </div>
        )}
        <main id="main-content" tabIndex={-1} className={`${styles.content} web-content`}>
          {children ?? <Outlet />}
        </main>
      </div>
    </PortalShellContext.Provider>
  );
}
