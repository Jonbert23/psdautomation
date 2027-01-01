import { Suspense, useEffect, useMemo, useState, type MouseEvent, type ReactNode } from "react";
import { Link, Outlet, useLocation } from "react-router-dom";
import {
  BookOpen,
  CircleAlert,
  CircleCheck,
  Clapperboard,
  ClipboardCheck,
  ClipboardList,
  Clock,
  CloudUpload,
  FileUp,
  FolderOpen,
  History,
  Home,
  LayoutGrid,
  LayoutTemplate,
  Library,
  LifeBuoy,
  MoreHorizontal,
  PanelLeft,
  Plus,
  Settings,
  Shapes,
  Shirt,
  Sparkles,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import type { Design } from "@shared/design";
import type { GarmentProfile } from "@shared/types";
import { TEMPLATE_GROUPS } from "@shared/designTemplates";
import { CreateProjectProvider, useCreateProject } from "../components/create/CreateProject";
import { AccountMenu } from "../components/AccountMenu";
import { UpdateBanner } from "../components/UpdateBanner";
import { PhotoshopReminder } from "../components/PhotoshopReminder";
import { useLicense } from "../lib/LicenseContext";
import { Brand } from "../components/BrandMark";
import { useGuardedNavigate } from "../lib/unsaved";
import { useCanManage } from "../lib/adminAccess";
import { PageLoading } from "../components/kit";
import { preloadPages } from "../lib/lazyPage";
import { useApplyTheme } from "../lib/theme";
import { api } from "../lib/api";
import { useTemplates } from "../studio/templates";

/**
 * The app frame, after Canva's: an icon rail (Create on top), a panel with the current section's places, and the
 * page on a rounded sheet. Studio is a full-window editor and keeps its own look (always light).
 */

type SectionId = "home" | "projects" | "templates" | "layouts" | "orders" | "runs" | "more";

interface RailItem {
  id: SectionId;
  to: string;
  label: string;
  icon: LucideIcon;
}

const RAIL: RailItem[] = [
  { id: "home", to: "/", label: "Home", icon: Home },
  { id: "projects", to: "/designs", label: "Projects", icon: FolderOpen },
  { id: "templates", to: "/templates", label: "Templates", icon: LayoutGrid },
  { id: "layouts", to: "/layouts", label: "Layouts", icon: Shirt },
  { id: "orders", to: "/orders", label: "Orders", icon: ClipboardList },
  { id: "runs", to: "/runs", label: "Runs", icon: History },
];

function sectionOf(pathname: string): SectionId {
  if (pathname === "/") return "home";
  if (pathname.startsWith("/designs") || pathname.startsWith("/projects")) return "projects";
  if (pathname.startsWith("/templates")) return "templates";
  if (pathname.startsWith("/layouts")) return "layouts";
  if (pathname.startsWith("/orders")) return "orders";
  if (pathname.startsWith("/runs") || pathname.startsWith("/jobs")) return "runs";
  return "more";
}

const PANEL_KEY = "shuzee-panel";

export function AppShell() {
  return (
    <CreateProjectProvider>
      <Shell />
    </CreateProjectProvider>
  );
}

interface PanelLink {
  to: string;
  label: string;
  icon?: LucideIcon;
  thumb?: ReactNode;
}

function Shell() {
  const create = useCreateProject();
  const location = useLocation();
  // No Photoshop alert over the sign-in or plan screen.
  const licenseUsable = Boolean(useLicense().status?.usable);
  const { pathname, search, hash } = location;
  const guarded = useGuardedNavigate();
  const canManage = useCanManage();
  const fill = /^\/(layouts|designs)\/[^/]+/.test(pathname);
  // Studio is a full-window editor (like Canva's): the frame steps aside.
  const immersive = /^\/designs\/[^/]+/.test(pathname);
  useApplyTheme(immersive);

  const routeSection = sectionOf(pathname);
  const [shown, setShown] = useState<SectionId>(routeSection);
  const [open, setOpen] = useState(() => localStorage.getItem(PANEL_KEY) !== "closed");
  useEffect(() => setShown(routeSection), [routeSection, pathname]);
  useEffect(() => preloadPages(), []);

  // Places in the panel that depend on the shop's own things.
  const [profiles, setProfiles] = useState<GarmentProfile[]>([]);
  const [designs, setDesigns] = useState<Design[]>([]);
  useEffect(() => {
    if (immersive) return;
    let alive = true;
    Promise.all([api().profiles.list(), api().designs.list()])
      .then(([p, d]) => {
        if (!alive) return;
        setProfiles(p);
        setDesigns(d.filter((x) => !x.templateDraft));
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [pathname, immersive]);
  const { list: templates } = useTemplates();

  function toggle() {
    setOpen((v) => {
      localStorage.setItem(PANEL_KEY, v ? "closed" : "open");
      return !v;
    });
  }

  // Always guarded: an order dialog drawn over another page can hold unsaved edits too.
  function onNav(event: MouseEvent<HTMLAnchorElement>, to: string) {
    if (event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    void guarded(to);
  }

  const panel = useMemo((): { title: string; groups: { label?: string; links: PanelLink[] }[] } => {
    const recent = [...designs].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 6);
    const usedLayouts = profiles.filter((p) => designs.some((d) => d.profileId === p.id));
    switch (shown) {
      case "home":
        return {
          title: "Home",
          groups: [
            { links: [{ to: "/", label: "Home", icon: Home }, { to: "/templates", label: "Templates", icon: LayoutGrid }] },
            { label: "Recent projects", links: recent.map((d) => ({ to: `/designs/${d.id}`, label: d.name || "Untitled project", icon: Clock })) },
          ],
        };
      case "projects":
        return {
          title: "Projects",
          groups: [
            { links: [{ to: "/designs", label: "All projects", icon: FolderOpen }, { to: "/designs?orders=1", label: "Used in orders", icon: ClipboardList }] },
            { label: "By layout", links: usedLayouts.map((p) => ({ to: `/designs?layout=${p.id}`, label: p.name || "Untitled layout", icon: Shirt })) },
          ],
        };
      case "templates": {
        const used = new Set(templates.map((t) => t.group));
        return {
          title: "Templates",
          groups: [
            { links: [{ to: "/templates", label: "All templates", icon: LayoutGrid }] },
            { label: "Styles", links: TEMPLATE_GROUPS.filter((g) => used.has(g)).map((g) => ({ to: `/templates?group=${encodeURIComponent(g)}`, label: g, icon: Sparkles })) },
          ],
        };
      }
      case "layouts":
        return {
          title: "Layouts",
          groups: [
            {
              links: [
                { to: "/layouts", label: "Your layouts", icon: Shirt },
                { to: "/layouts#layout-library", label: "Layout library", icon: Library },
                { to: "/layouts/new", label: "New layout", icon: Plus },
              ],
            },
          ],
        };
      case "orders":
        return {
          title: "Orders",
          groups: [
            {
              links: [
                { to: "/orders", label: "All orders", icon: ClipboardList },
                { to: "/orders?status=open", label: "Not run yet", icon: Clock },
                { to: "/orders?status=completed", label: "Done", icon: CircleCheck },
                { to: "/orders?status=failed", label: "Failed", icon: CircleAlert },
              ],
            },
          ],
        };
      case "runs":
        return { title: "Runs", groups: [{ links: [{ to: "/runs", label: "All runs", icon: History }] }] };
      default:
        return {
          title: "More",
          groups: [
            {
              links: [
                { to: "/support", label: "Tutorials", icon: LifeBuoy },
                { to: "/settings", label: "Settings", icon: Settings },
                { to: "/account", label: "Account", icon: UserRound },
              ],
            },
            canManage
              ? {
                  label: "Admin",
                  links: [
                    { to: "/import", label: "Imports", icon: FileUp },
                    { to: "/review", label: "Review", icon: ClipboardCheck },
                    { to: "/assets", label: "Assets", icon: Shapes },
                    { to: "/publish", label: "Online library", icon: CloudUpload },
                    { to: "/reels", label: "Reels studio", icon: Clapperboard },
                  ],
                }
              : { links: [] },
          ],
        };
    }
  }, [shown, designs, profiles, templates, canManage]);

  const here = `${pathname}${search}${hash}`;
  const isActive = (to: string) => {
    if (to.includes("?") || to.includes("#")) return here === to;
    return pathname === to && !search && !hash;
  };

  return (
    <div className={immersive ? "shell immersive" : "shell"} data-panel={open ? "open" : "closed"}>
      <aside className="rail" aria-label="Main" hidden={immersive}>
        <button type="button" className="rail-toggle" onClick={toggle} aria-label={open ? "Hide side panel" : "Show side panel"} aria-expanded={open} title={open ? "Hide side panel" : "Show side panel"}>
          <PanelLeft aria-hidden="true" strokeWidth={1.75} />
        </button>
        <button type="button" className="rail-create" aria-label="Create a project" aria-keyshortcuts="Control+N" title="Create (Ctrl+N)" onClick={() => create.open()}>
          <span className="rail-create-dot">
            <Plus aria-hidden="true" strokeWidth={2.25} />
          </span>
          <span className="rail-label">Create</span>
        </button>
        <nav className="rail-nav" aria-label="Sections">
          {RAIL.map((item) => (
            <Link
              key={item.id}
              to={item.to}
              className="rail-item"
              aria-current={routeSection === item.id ? "page" : undefined}
              data-shown={shown === item.id && !open ? undefined : shown === item.id ? "" : undefined}
              onClick={(e) => onNav(e, item.to)}
            >
              <span className="rail-icon">
                <item.icon aria-hidden="true" strokeWidth={1.75} />
              </span>
              <span className="rail-label">{item.label}</span>
            </Link>
          ))}
          <button
            type="button"
            className="rail-item"
            aria-current={routeSection === "more" ? "page" : undefined}
            aria-expanded={open && shown === "more"}
            onClick={() => {
              setShown("more");
              if (!open) toggle();
            }}
          >
            <span className="rail-icon">
              <MoreHorizontal aria-hidden="true" strokeWidth={1.75} />
            </span>
            <span className="rail-label">More</span>
          </button>
        </nav>
        <div className="rail-foot">
          <AccountMenu onNavigate={(to) => void guarded(to)} active={pathname === "/account"} />
        </div>
      </aside>

      {!immersive && open ? (
        <aside className="side-panel" aria-label={`${panel.title} places`}>
          <div className="side-panel-head">
            <Brand />
          </div>
          <div className="side-panel-body">
            {panel.groups
              .filter((g) => g.links.length)
              .map((g, i) => (
                <div key={g.label ?? i} className="side-group">
                  {g.label ? <p className="side-group-label">{g.label}</p> : null}
                  {g.links.map((l) => (
                    <Link key={l.to} to={l.to} className="side-link" aria-current={isActive(l.to) ? "page" : undefined} onClick={(e) => onNav(e, l.to)} title={l.label}>
                      {l.icon ? <l.icon aria-hidden="true" strokeWidth={1.75} /> : null}
                      <span>{l.label}</span>
                    </Link>
                  ))}
                </div>
              ))}
            {shown === "home" && !designs.length ? (
              <p className="side-empty">
                <BookOpen aria-hidden="true" /> Projects you open show up here.
              </p>
            ) : null}
          </div>
          <div className="side-panel-foot">
            <button type="button" className="side-link" onClick={() => create.open()}>
              <LayoutTemplate aria-hidden="true" strokeWidth={1.75} />
              <span>Create a project</span>
              <kbd>Ctrl N</kbd>
            </button>
          </div>
        </aside>
      ) : null}

      <main className="main" id="main">
        <div className="sheet">
          <div className={fill ? "content fill" : "content"}>
            {fill ? null : <UpdateBanner />}
            <PhotoshopReminder paused={!licenseUsable || immersive || pathname.startsWith("/settings")} />
            {/* key: a page that is still loading never holds the previous page on screen. */}
            <Suspense key={pathname.split("/")[1]} fallback={<PageLoading label="Loading page" />}>
              <Outlet />
            </Suspense>
          </div>
        </div>
      </main>
    </div>
  );
}
