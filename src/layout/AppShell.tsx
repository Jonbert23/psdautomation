import { Suspense, useEffect, useRef, useState, type MouseEvent } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { ClipboardCheck, ClipboardList, CloudUpload, Shapes, FileUp, History, Home, LayoutTemplate, LifeBuoy, Palette, Settings, type LucideIcon } from "lucide-react";
import { AccountMenu } from "../components/AccountMenu";
import { UpdateBanner } from "../components/UpdateBanner";
import { Brand } from "../components/BrandMark";
import { useGuardedNavigate } from "../lib/unsaved";
import { useCanManage } from "../lib/adminAccess";
import { PageLoading } from "../components/kit";
import { preloadPages } from "../lib/lazyPage";

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
}

const WORK: NavItem[] = [
  { to: "/", label: "Home", icon: Home },
  { to: "/layouts", label: "Layouts", icon: LayoutTemplate },
  { to: "/designs", label: "Designs", icon: Palette },
  { to: "/orders", label: "Orders", icon: ClipboardList },
  { to: "/runs", label: "Runs", icon: History },
];

/** Only for the template admin account (the main process checks again on every change). */
const ADMIN: NavItem[] = [
  { to: "/import", label: "Imports", icon: FileUp },
  { to: "/review", label: "Review", icon: ClipboardCheck },
  { to: "/assets", label: "Assets", icon: Shapes },
  { to: "/publish", label: "Library", icon: CloudUpload },
];

const HELP: NavItem[] = [
  { to: "/support", label: "Tutorials", icon: LifeBuoy },
  { to: "/settings", label: "Settings", icon: Settings },
];

/** Shows the label next to a collapsed (icon-only) rail item on hover and keyboard focus. */
function useRailTip() {
  const [tip, setTip] = useState<{ text: string; top: number; left: number } | null>(null);
  const collapsed = useRef(window.matchMedia("(max-width: 1279px)"));
  function show(el: HTMLElement, text: string) {
    if (!collapsed.current.matches) return;
    const r = el.getBoundingClientRect();
    setTip({ text, top: r.top + r.height / 2 - 14, left: r.right + 10 });
  }
  return { tip, show, hide: () => setTip(null) };
}

export function AppShell() {
  const { pathname } = useLocation();
  const guarded = useGuardedNavigate();
  const rail = useRailTip();
  const canManage = useCanManage();
  const editing = /^\/(layouts|orders)\/[^/]+/.test(pathname);
  const fill = /^\/(layouts|designs)\/[^/]+/.test(pathname);
  // Studio is a full-window editor (like Canva): the app's sidebar steps aside.
  const immersive = /^\/designs\/[^/]+/.test(pathname);

  useEffect(() => rail.hide(), [pathname]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => preloadPages(), []);

  function onNav(event: MouseEvent<HTMLAnchorElement>, to: string) {
    if (!editing) return;
    event.preventDefault();
    void guarded(to);
  }

  function renderItems(items: NavItem[]) {
    return items.map((item) => (
      <NavLink
        key={item.to}
        to={item.to}
        end={item.to === "/"}
        className={({ isActive }) => (isActive ? "nav-link active" : "nav-link")}
        aria-label={item.label}
        onClick={(e) => onNav(e, item.to)}
        onMouseEnter={(e) => rail.show(e.currentTarget, item.label)}
        onMouseLeave={rail.hide}
        onFocus={(e) => rail.show(e.currentTarget, item.label)}
        onBlur={rail.hide}
      >
        <item.icon aria-hidden="true" strokeWidth={1.75} />
        <span className="nav-label">{item.label}</span>
      </NavLink>
    ));
  }

  return (
    <div className={immersive ? "shell immersive" : "shell"}>
      <aside className="sidebar" aria-label="Main" hidden={immersive}>
        <Brand />
        <nav className="nav" aria-label="Work">
          {renderItems(WORK)}
        </nav>
        {canManage ? (
          <>
            <p className="nav-section eyebrow">Admin</p>
            <nav className="nav" aria-label="Admin">
              {renderItems(ADMIN)}
            </nav>
          </>
        ) : null}
        <p className="nav-section eyebrow">Help</p>
        <nav className="nav" aria-label="Help and settings">
          {renderItems(HELP)}
        </nav>
        <div className="sidebar-foot">
          <AccountMenu onNavigate={(to) => void guarded(to)} active={pathname === "/account"} />
        </div>
      </aside>
      <main className="main" id="main">
        <div className={fill ? "content fill" : "content"}>
          {fill ? null : <UpdateBanner />}
          {/* key: a page that is still loading never holds the previous page on screen. */}
          <Suspense key={pathname.split("/")[1]} fallback={<PageLoading label="Loading page" />}>
            <Outlet />
          </Suspense>
        </div>
      </main>
      {rail.tip ? (
        <div className="rail-tip" role="tooltip" style={{ top: rail.tip.top, left: rail.tip.left }}>
          {rail.tip.text}
        </div>
      ) : null}
    </div>
  );
}
