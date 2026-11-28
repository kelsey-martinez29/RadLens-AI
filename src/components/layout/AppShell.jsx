import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useAuth } from "@/lib/AuthContext";
import { base44 } from "@/api/base44Client";
import {
  IconArrow, IconBell, IconClose, IconGear, IconGrid, IconHome,
  IconMenu, IconPanel, IconSearch, IconTeam,
} from "./nav-icons";
import "./app-shell.css";

const SECTIONS = [
  {
    name: "Workstation",
    icon: IconHome,
    children: [
      { label: "Overview", to: "/" },
      { label: "Patients", to: "/patients" },
      { label: "Imaging Studies", to: "/studies" },
    ],
  },
  {
    name: "Intelligence",
    icon: IconGrid,
    children: [
      { label: "AI Analysis", to: "/analysis" },
      { label: "X-ray Comparison", to: "/compare" },
    ],
  },
  {
    name: "Reports",
    icon: IconTeam,
    children: [
      { label: "Saved Reports", to: "/reports" },
    ],
  },
];

const FOOTER = [{ label: "Settings", to: "/settings" }];

function initialsOf(name, email) {
  const source = (name || email || "OL").trim();
  const parts = source.split(/[\s@._-]+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

function isActive(pathname, to) {
  if (to === "/") return pathname === "/";
  return pathname === to || pathname.startsWith(to + "/");
}

function relativeAge(iso) {
  if (!iso) return "";
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 1) return "now";
  if (mins < 60) return `${mins}m`;
  if (mins < 1440) return `${Math.round(mins / 60)}h`;
  return `${Math.round(mins / 1440)}d`;
}

export default function AppShell({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  const rootRef = useRef(null);
  const mainRef = useRef(null);
  const headerRef = useRef(null);
  const notesRef = useRef(null);
  const accountRef = useRef(null);
  const bellBtnRef = useRef(null);
  const avatarBtnRef = useRef(null);
  const searchRef = useRef(null);

  const [entering, setEntering] = useState(true);
  const [collapsed, setCollapsed] = useState(false);
  const [animating, setAnimating] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [flyout, setFlyout] = useState(null);
  const [openSec, setOpenSec] = useState(null);
  const [pop, setPop] = useState(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [notifications, setNotifications] = useState([]);

  const loadNotifications = useCallback(async () => {
    const rows = await base44.entities.Notification.list("-created_date", 8);
    setNotifications(rows.map((n) => ({ ...n, age: relativeAge(n.created_date) })));
  }, []);

  useEffect(() => {
    loadNotifications().catch(() => setNotifications([]));
  }, [loadNotifications, pathname]);

  const markAllRead = async () => {
    const unreadRows = notifications.filter((n) => !n.read);
    setNotifications((rows) => rows.map((n) => ({ ...n, read: true })));
    await Promise.all(unreadRows.map((n) => base44.entities.Notification.update(n.id, { read: true }).catch(() => null)));
  };

  const openNotification = async (notification) => {
    if (!notification.read) {
      await base44.entities.Notification.update(notification.id, { read: true }).catch(() => null);
    }
    setPop(null);
    if (notification.route) navigate({ to: notification.route });
    loadNotifications().catch(() => null);
  };

  const unread = notifications.filter((n) => !n.read).length;
  const displayName = user?.full_name || user?.email?.split("@")[0] || "Radiologist";
  const initials = initialsOf(user?.full_name, user?.email);

  useEffect(() => {
    const t = setTimeout(() => setEntering(false), 1300);
    try {
      if (localStorage.getItem("oncolens-sidebar") === "1") setCollapsed(true);
    } catch (e) { /* opaque origin */ }
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    setDrawerOpen(false);
    setPop(null);
    setSearchOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!collapsed) return;
    setFlyout(null);
    setPop(null);
  }, [collapsed]);

  /* ── the bell: one driven spring, user-triggered only ───────────────── */
  const spring = useRef({ th: 0, v: 0, cl: 0, clv: 0, raf: 0, last: 0 });
  const ring = useCallback((weight) => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const s = spring.current;
    if (s.raf) { s.v = Math.max(-900, Math.min(900, s.v + (s.v > 1 ? 1 : -1) * 500 * weight)); return; }
    s.v = Math.max(-900, Math.min(900, s.v + (s.v > 1 ? 1 : -1) * 500 * weight));
    s.last = performance.now();
    const step = (t) => {
      const dt = Math.min(32, t - s.last) / 1000;
      s.last = t;
      s.v += (-220 * s.th - 10 * s.v) * dt;
      s.th += s.v * dt;
      const target = Math.max(-13, Math.min(13, (-s.v / 450) * 13));
      s.clv += (300 * (target - s.cl) - 14 * s.clv) * dt;
      s.cl += s.clv * dt;
      const el = bellBtnRef.current;
      if (el) {
        el.style.setProperty("--bell-swing", s.th + "deg");
        el.style.setProperty("--bell-clapper", s.cl + "deg");
      }
      const rest = Math.abs(s.th) < 0.01 && Math.abs(s.v) < 0.01 && Math.abs(s.cl) < 0.05;
      if (rest) {
        s.raf = 0; s.th = 0; s.v = 0; s.cl = 0; s.clv = 0;
        if (el) { el.style.removeProperty("--bell-swing"); el.style.removeProperty("--bell-clapper"); }
      } else {
        s.raf = requestAnimationFrame(step);
      }
    };
    s.raf = requestAnimationFrame(step);
  }, []);

  const placePop = (node, trigger) => {
    if (!node || !trigger || !mainRef.current || !headerRef.current) return;
    const main = mainRef.current.getBoundingClientRect();
    const head = headerRef.current.getBoundingClientRect();
    const t = trigger.getBoundingClientRect();
    const w = node.offsetWidth;
    let left = Math.round(t.right - main.left - w);
    left = Math.min(left, Math.round(main.width - w - 8));
    left = Math.max(left, 8);
    node.style.top = Math.round(head.bottom - main.top + 8) + "px";
    node.style.left = left + "px";
  };

  const togglePop = (kind) => {
    if (pop === kind) { setPop(null); return; }
    setPop(kind);
    requestAnimationFrame(() => {
      placePop(kind === "notes" ? notesRef.current : accountRef.current,
        kind === "notes" ? bellBtnRef.current : avatarBtnRef.current);
    });
  };

  const setCollapse = (on) => {
    setCollapsed(on);
    setAnimating(true);
    setTimeout(() => setAnimating(false), 240);
    try { localStorage.setItem("oncolens-sidebar", on ? "1" : "0"); } catch (e) { /* noop */ }
  };

  const onRootKeyDown = (e) => {
    rootRef.current?.classList.remove("as1-pointer");
    if (e.key === "Escape") {
      if (pop) { setPop(null); return; }
      if (flyout !== null) { setFlyout(null); return; }
      if (searchOpen) { setSearchOpen(false); return; }
      if (drawerOpen) { setDrawerOpen(false); return; }
    }
    if ((e.metaKey || e.ctrlKey) && (e.key === "b" || e.key === "B")) {
      e.preventDefault();
      setCollapse(!collapsed);
    }
  };

  const submitSearch = (e) => {
    e.preventDefault();
    const q = query.trim();
    navigate({ to: "/patients", search: q ? { q } : {} });
    setSearchOpen(false);
  };

  const activeSection = SECTIONS.findIndex((s) => s.children.some((c) => isActive(pathname, c.to)));

  return (
    <div
      ref={rootRef}
      className={`as1-section${entering ? " as1-entering" : ""}`}
      onPointerDown={() => rootRef.current?.classList.add("as1-pointer")}
      onKeyDown={onRootKeyDown}
    >
      <div className={`as1-shell${collapsed ? " as1-collapsed" : ""}${drawerOpen ? " as1-open" : ""}${animating ? " as1-animating" : ""}`}>
        <div className="as1-grid" aria-hidden="true">
          <span className="as1-grid-strip as1-grid-side" />
          <span className="as1-grid-strip as1-grid-top" />
          <span className="as1-grid-strip as1-grid-bottom" />
          <span className="as1-grid-strip as1-grid-right" />
        </div>

        <aside className="as1-side" aria-label="RadLens navigation">
          <button
            className="as1-collapse"
            type="button"
            aria-expanded={!collapsed}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            onClick={() => setCollapse(!collapsed)}
          >
            <IconPanel />
            <span className="as1-tip as1-chip" aria-hidden="true">
              {collapsed ? "Expand sidebar" : "Collapse sidebar"}
            </span>
          </button>

          <div className="as1-brand">
            <Link to="/" aria-label="RadLens AI — overview" style={{ display: "flex", alignItems: "flex-end", gap: 8, textDecoration: "none", minWidth: 0 }}>
              <svg className="as1-brand-mark" viewBox="0 0 29 29" fill="none" aria-hidden="true">
                <circle cx="14.5" cy="14.5" r="12.6" stroke="currentColor" strokeWidth="1.3" />
                <circle cx="14.5" cy="14.5" r="5.1" stroke="currentColor" strokeWidth="1.3" />
                <path d="M14.5 1.2v5.2M14.5 22.6v5.2M1.2 14.5h5.2M22.6 14.5h5.2" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
                <circle cx="14.5" cy="14.5" r="1.8" fill="currentColor" />
              </svg>
              <span className="as1-brand-name">RadLens <em>AI</em></span>
            </Link>
            <button className="as1-icon-btn as1-side-close" type="button" aria-label="Close navigation" onClick={() => setDrawerOpen(false)}>
              <IconClose />
            </button>
          </div>

          <nav className="as1-nav" aria-label="Main">
            {SECTIONS.map((section, si) => {
              const Icon = section.icon;
              const holdsActive = si === activeSection;
              return (
                <div
                  key={section.name}
                  className={`as1-navsec as1-expanded${holdsActive ? " as1-holds-active" : ""}${flyout === si ? " as1-flyout-open" : ""}${openSec === si ? " as1-open-sec" : ""}`}
                  onPointerEnter={() => { if (collapsed) setFlyout(si); }}
                  onPointerLeave={() => { if (collapsed && flyout === si) setFlyout(null); }}
                >
                  <button
                    className="as1-navrow as1-parent"
                    type="button"
                    tabIndex={collapsed ? 0 : -1}
                    aria-expanded={collapsed ? flyout === si : undefined}
                    onClick={() => {
                      if (window.innerWidth < 720) { setOpenSec(openSec === si ? null : si); return; }
                      if (!collapsed) return;
                      navigate({ to: section.children[0].to });
                      setFlyout(null);
                    }}
                  >
                    <Icon className="as1-navrow-icon" />
                    <span className="as1-navrow-label">{section.name}</span>
                    <svg className="as1-parent-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="m6 9.5 6 6 6-6" />
                    </svg>
                  </button>
                  <div className="as1-submenu">
                    <div className="as1-submenu-inner">
                      <p className="as1-flyout-head" aria-hidden="true">{section.name}</p>
                      <ul className="as1-submenu-body">
                        {section.children.map((child) => {
                          const active = isActive(pathname, child.to);
                          return (
                            <li key={child.to}>
                              <Link
                                to={child.to}
                                className="as1-navrow as1-child"
                                aria-current={active ? "page" : undefined}
                                onClick={() => setDrawerOpen(false)}
                              >
                                <span className="as1-tick" aria-hidden="true" />
                                <span className="as1-navrow-label">{child.label}</span>
                                <span className="as1-tip as1-chip" aria-hidden="true">{child.label}</span>
                              </Link>
                            </li>
                          );
                        })}
                        <li className="as1-ticks" aria-hidden="true">
                          <i className="as1-rt" /><i className="as1-rt" /><i className="as1-rt" />
                          <i className="as1-rt" /><i className="as1-rt" /><i className="as1-rt" />
                        </li>
                      </ul>
                    </div>
                  </div>
                </div>
              );
            })}
          </nav>

          <div className="as1-navfoot">
            {FOOTER.map((item) => {
              const active = isActive(pathname, item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className="as1-navrow as1-route"
                  aria-current={active ? "page" : undefined}
                  onClick={() => setDrawerOpen(false)}
                >
                  <IconGear className="as1-navrow-icon" />
                  <span className="as1-navrow-label">{item.label}</span>
                  <span className="as1-tip as1-chip" aria-hidden="true">{item.label}</span>
                </Link>
              );
            })}
          </div>

          <div className="as1-sideacct">
            <span className="as1-sideacct-rule" aria-hidden="true" />
            <div className="as1-sideacct-row">
              <button className="as1-sideacct-who" type="button" onClick={() => { setDrawerOpen(false); navigate({ to: "/settings" }); }}>
                <span className="as1-pop-avatar" aria-hidden="true">{initials}</span>
                <span className="as1-pop-who">
                  <span className="as1-pop-name">{displayName}</span>
                  <span className="as1-pop-mail">{user?.email || "signed in"}</span>
                </span>
              </button>
              <button className="as1-sideacct-out" type="button" aria-label="Sign out" onClick={() => logout()}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M9.5 4.5H6.2A1.7 1.7 0 0 0 4.5 6.2v11.6a1.7 1.7 0 0 0 1.7 1.7h3.3" />
                  <path d="M15.2 15.8 19 12l-3.8-3.8" />
                  <path d="M19 12H9.6" />
                </svg>
              </button>
            </div>
          </div>
        </aside>

        <span className="as1-mark as1-mark-tl" aria-hidden="true" />
        <span className="as1-mark as1-mark-tr" aria-hidden="true" />
        <span className="as1-mark as1-mark-br" aria-hidden="true" />
        <span className="as1-mark as1-mark-bl" aria-hidden="true" />

        <div className="as1-main" ref={mainRef}>
          <header className={`as1-header${searchOpen ? " as1-search-open" : ""}`} ref={headerRef}>
            <button className="as1-icon-btn as1-menu" type="button" aria-label="Open navigation" aria-expanded={drawerOpen} onClick={() => setDrawerOpen(true)}>
              <IconMenu />
            </button>

            <form className={`as1-search${query ? " as1-has-value" : ""}`} onSubmit={submitSearch} role="search">
              <span className="as1-search-lens" aria-hidden="true">
                <svg className="as1-search-icon as1-search-ring" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                  <path fillRule="evenodd" d="M6.4375 1.75A4.6875 4.6875 0 1 1 6.4375 11.125A4.6875 4.6875 0 1 1 6.4375 1.75ZM6.4375 2.9375A3.5 3.5 0 1 0 6.4375 9.9375A3.5 3.5 0 1 0 6.4375 2.9375Z" />
                </svg>
                <svg className="as1-search-icon" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                  <path d="M10.1547 9.29375L14.2125 13.3516C14.2244 13.3635 14.2338 13.3776 14.2403 13.3931C14.2467 13.4087 14.2501 13.4254 14.2501 13.4422C14.2501 13.459 14.2467 13.4757 14.2403 13.4912C14.2338 13.5068 14.2244 13.5209 14.2125 13.5328L13.5312 14.2125C13.5194 14.2244 13.5052 14.2338 13.4897 14.2403C13.4741 14.2467 13.4575 14.2501 13.4406 14.2501C13.4238 14.2501 13.4071 14.2467 13.3916 14.2403C13.376 14.2338 13.3619 14.2244 13.35 14.2125L9.29219 10.1562Z" />
                </svg>
              </span>
              <input
                ref={searchRef}
                className="as1-search-input"
                type="search"
                placeholder="Search patient ID or study…"
                aria-label="Search patients and studies"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <button className="as1-search-clear" type="button" aria-label="Clear search" onClick={() => { setQuery(""); searchRef.current?.focus(); }}>
                <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" aria-hidden="true">
                  <path d="M3.5 3.5l5 5M8.5 3.5l-5 5" />
                </svg>
              </button>
            </form>

            <button className="as1-search-close" type="button" aria-label="Close search" onClick={() => setSearchOpen(false)}>
              <IconClose />
            </button>

            <span className="as1-header-spacer" aria-hidden="true" />

            <button className="as1-icon-btn as1-search-toggle" type="button" aria-label="Search" onClick={() => setSearchOpen(true)}>
              <IconSearch />
            </button>

            <button
              ref={bellBtnRef}
              className="as1-icon-btn as1-bell"
              type="button"
              aria-expanded={pop === "notes"}
              data-count={unread}
              aria-label={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"}
              onPointerEnter={() => ring(0.4)}
              onClick={() => { ring(1); togglePop("notes"); }}
            >
              <IconBell />
            </button>

            <button
              ref={avatarBtnRef}
              className="as1-avatar"
              type="button"
              aria-expanded={pop === "account"}
              aria-label="Account"
              onClick={() => togglePop("account")}
            >
              {initials}
            </button>

            <button className="as1-share" type="button" aria-label="Upload DICOM study" onClick={() => navigate({ to: "/studies", search: { upload: "1" } })}>
              <span className="as1-share-label">Upload DICOM</span>
              <span className="as1-share-arrow" aria-hidden="true">
                <span className="as1-share-arrow-clip">
                  <IconArrow className="as1-share-glyph as1-share-glyph-out" />
                  <IconArrow className="as1-share-glyph as1-share-glyph-in" />
                </span>
              </span>
            </button>
          </header>

          <div ref={notesRef} className={`as1-pop as1-pop-notes${pop === "notes" ? " as1-pop-open" : ""}`}>
            <div className="as1-note-head">
              <span className="as1-note-title">Notifications</span>
              <button className="as1-note-clear" type="button" onClick={markAllRead}>Mark all read</button>
            </div>
            <span className="as1-pop-sep" aria-hidden="true" />
            <div className="as1-note-list" role="menu" aria-label="Notifications">
              {notifications.map((n) => (
                <button
                  key={n.id}
                  className="as1-pop-row as1-note"
                  type="button"
                  role="menuitem"
                  data-unread={n.read ? undefined : ""}
                  onClick={() => openNotification(n)}
                >
                  <span className="as1-note-dot" aria-hidden="true" />
                  <span className="as1-pop-label">{n.title}</span>
                  <span className="as1-note-time">{n.age || ""}</span>
                </button>
              ))}
            </div>
            <p className="as1-note-empty">You&rsquo;re all caught up</p>
            <span className="as1-pop-sep" aria-hidden="true" />
            <div className="as1-pop-list" role="menu" aria-label="All notifications">
              <button className="as1-pop-row" type="button" role="menuitem" onClick={() => { setPop(null); navigate({ to: "/analysis" }); }}>
                <span className="as1-pop-label">View all analysis runs</span>
              </button>
            </div>
          </div>

          <div ref={accountRef} className={`as1-pop as1-pop-account${pop === "account" ? " as1-pop-open" : ""}`}>
            <div className="as1-pop-head">
              <span className="as1-pop-avatar" aria-hidden="true">{initials}</span>
              <span className="as1-pop-who">
                <span className="as1-pop-name">{displayName}</span>
                <span className="as1-pop-mail">{user?.email || ""}</span>
              </span>
            </div>
            <span className="as1-pop-sep" aria-hidden="true" />
            <div className="as1-pop-list" role="menu" aria-label="Account">
              <button className="as1-pop-row" type="button" role="menuitem" onClick={() => { setPop(null); navigate({ to: "/settings" }); }}>
                <span className="as1-pop-label">Profile &amp; access</span>
              </button>
              <button className="as1-pop-row" type="button" role="menuitem" onClick={() => { setPop(null); navigate({ to: "/settings" }); }}>
                <span className="as1-pop-label">Preferences</span>
              </button>
              <span className="as1-pop-sep" role="separator" />
              <button className="as1-pop-row" type="button" role="menuitem" onClick={() => logout()}>
                <span className="as1-pop-label">Sign out</span>
              </button>
            </div>
          </div>

          <div className="as1-content" tabIndex={0}>
            {children}
          </div>
        </div>

        <nav className="ol-mobilebar" aria-label="Quick navigation">
          {[
            { to: "/patients", label: "Patients", icon: IconTeam },
            { to: "/studies", label: "Viewer", icon: IconGrid },
            { to: "/reports", label: "Reports", icon: IconHome },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <Link key={item.to} to={item.to} data-active={isActive(pathname, item.to)}>
                <Icon />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <button className="as1-scrim" type="button" aria-label="Close navigation" tabIndex={-1} onClick={() => setDrawerOpen(false)} />
      </div>
    </div>
  );
}