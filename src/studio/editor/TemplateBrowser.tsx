import { BrowseBar } from "./BrowseBar";
import { isMadeFor, type MadeForId } from "@shared/madeFor";
import { LibraryEmpty, MadeForEmpty } from "./MadeFor";
import { useEffect, useMemo, useRef, useState } from "react";
import { MoreHorizontal, Pencil, RotateCcw, Trash2 } from "lucide-react";
import { type DesignTemplate, findTemplates, TEMPLATE_GROUPS, templatePart } from "@shared/designTemplates";
import { useLibraryVersion } from "../importedLibrary";
import { renderArtwork } from "@shared/render";
import { isEdited, useTemplates } from "../templates";
import { Popover } from "./Popover";
import { useCloudLibrary } from "../cloudLibrary";

const W = 120;
const H = 160;
const SAMPLE = { name: { key: "name", label: "Name" }, number: { key: "number", label: "Number" } };
const VALUES = { name: "SANTOS", number: "23" };

/** One side of the template, on an upright panel, drawn by the same renderer as the editor and export. */
export function TemplateThumb({ t, role }: { t: DesignTemplate; role: "front" | "back" }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [visible, setVisible] = useState(typeof IntersectionObserver === "undefined");
  useEffect(() => {
    if (visible || !ref.current) return;
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        setVisible(true);
        io.disconnect();
      }
    }, { rootMargin: "300px" });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [visible]);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !visible) return;
    let live = true;
    const draw = () => {
      if (!live) return;
      const dpr = window.devicePixelRatio || 1;
      canvas.width = W * dpr;
      canvas.height = H * dpr;
      const ctx = canvas.getContext("2d")!;
      ctx.scale(dpr, dpr);
      renderArtwork(ctx, templatePart(t, role, SAMPLE, W / H), { w: W, h: H }, { w: W, h: H }, VALUES, () => undefined);
    };
    draw();
    // Draw again once the jersey fonts have loaded, so the number isn't left in a fallback font.
    document.fonts?.ready.then(draw);
    return () => {
      live = false;
    };
  }, [t, role, visible]);
  return <canvas ref={ref} className={`tpl-thumb ${role}`} width={W} height={H} style={{ aspectRatio: `${W} / ${H}`, background: visible ? undefined : t.colors[0] }} aria-hidden="true" />;
}

/** What the template admin can do to a template; the panel shows the menu only when these are given. */
export interface TemplateAdminActions {
  edit: (t: DesignTemplate) => void;
  remove: (t: DesignTemplate) => void;
  reset: (t: DesignTemplate) => void;
  restoreAll: () => void;
}

/** The admin's menu on a template card: edit it in the Studio, put back the original, or delete it. */
function CardMenu({ t, admin }: { t: DesignTemplate; admin: TemplateAdminActions }) {
  return (
    <div className="tpl-actions">
      <Popover className="tpl-more" align="right" title={`Manage “${t.name}”`} label={<MoreHorizontal aria-hidden="true" />}>
        <div role="menu" aria-label={`Manage “${t.name}”`}>
          <button type="button" role="menuitem" className="cv-menu-item" onClick={() => admin.edit(t)}>
            <Pencil aria-hidden="true" />
            <span>Edit template</span>
          </button>
          {isEdited(t.id) ? (
            <button type="button" role="menuitem" className="cv-menu-item" onClick={() => admin.reset(t)}>
              <RotateCcw aria-hidden="true" />
              <span>Reset to original</span>
            </button>
          ) : null}
          <button type="button" role="menuitem" className="cv-menu-item danger" onClick={() => admin.remove(t)}>
            <Trash2 aria-hidden="true" />
            <span>Delete template</span>
          </button>
        </div>
      </Popover>
    </div>
  );
}

/** Search, groups and a grid over every template. */
export function TemplateBrowser({
  onPick,
  madeFor = null,
  onClearMadeFor,
  admin,
}: {
  onPick: (t: DesignTemplate) => void;
  madeFor?: MadeForId | null;
  onClearMadeFor?: () => void;
  admin?: TemplateAdminActions;
}) {
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState<string | null>(null);
  const { list: templates, canManage, edits } = useTemplates();
  // Online templates: their previews, and which are downloading.
  const cloud = useCloudLibrary();
  // Templates made from imported designs join the list when they load.
  useLibraryVersion();
  const manage = canManage ? admin : undefined;
  const deleted = edits?.deleted.length ?? 0;
  const results = useMemo(() => findTemplates(query, group, templates).filter((t) => isMadeFor(t, madeFor)), [query, group, madeFor, templates]);
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => {
    top.current?.closest(".cv-panel-body")?.scrollTo({ top: 0 });
  }, [group]);
  if (!templates.length) {
    return (
      <>
        <LibraryEmpty title="No templates yet">Templates added to the library show here, sorted by what they are made for.</LibraryEmpty>
        {manage && deleted ? (
          <p className="tpl-deleted">
            <span>
              {deleted} deleted template{deleted === 1 ? "" : "s"}
            </span>
            <button type="button" className="link-btn" onClick={manage.restoreAll}>
              Restore all
            </button>
          </p>
        ) : null}
      </>
    );
  }
  if (madeFor && !templates.some((t) => isMadeFor(t, madeFor))) return <MadeForEmpty id={madeFor} what="templates" onClear={() => onClearMadeFor?.()} />;
  return (
    <div className="pb" ref={top}>
      <BrowseBar
        query={query}
        onQuery={setQuery}
        placeholder={`Search ${templates.length} templates`}
        searchLabel="Search templates"
        groups={TEMPLATE_GROUPS}
        group={group}
        onGroup={setGroup}
        groupLabel="Template group"
      />
      <p className="cv-hint" role="status">
        {results.length ? `${results.length} template${results.length === 1 ? "" : "s"}` : `No templates match “${query.trim()}”${group ? ` in ${group}` : ""}.`}
      </p>
      <div className="tpl-grid">
        {results.map((t) => (
          <div key={t.id} className="tpl-item">
            <button type="button" className="tpl-card" title={t.name} aria-label={`${t.name}, front and back`} aria-busy={cloud.pending.has(t.id) || undefined} onClick={() => onPick(t)}>
              {t.cloud && !t.cloud.ready ? (
                // An online template shows its published preview until it is downloaded (on first use).
                <span className="tpl-pair cloud" style={{ background: t.colors[0] }}>
                  {t.cloud.thumbUrl ? <img src={t.cloud.thumbUrl} alt="" loading="lazy" decoding="async" draggable={false} /> : null}
                  {cloud.pending.has(t.id) ? <span className="cloud-spin" aria-hidden="true" /> : null}
                </span>
              ) : (
                <span className="tpl-pair">
                  <TemplateThumb t={t} role="front" />
                  <TemplateThumb t={t} role="back" />
                </span>
              )}
              <span className="tpl-name">
                <span className="ellipsis">{t.name}</span>
                {manage && isEdited(t.id) ? <span className="tpl-tag">Edited</span> : null}
              </span>
            </button>
            {manage ? <CardMenu t={t} admin={manage} /> : null}
          </div>
        ))}
      </div>
      {manage && deleted ? (
        <p className="tpl-deleted">
          <span>
            {deleted} deleted template{deleted === 1 ? "" : "s"}
          </span>
          <button type="button" className="link-btn" onClick={manage.restoreAll}>
            Restore all
          </button>
        </p>
      ) : null}
    </div>
  );
}
