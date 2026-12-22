import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Copy, Palette, Plus, Search, Trash2 } from "lucide-react";
import type { Design } from "@shared/design";
import { createId, nowIso } from "@shared/ids";
import type { GarmentProfile, ProductionOrder } from "@shared/types";
import { FolderCard, FolderGrid, HeroBanner } from "../components/hero";
import { Banner, Dialog, EmptyState, PageHeader, PageLoading, useFeedback } from "../components/kit";
import { usePagedList } from "../components/LoadMore";
import { api } from "../lib/api";
import { plural, relativeTime } from "../lib/format";
import { designBlocker, startDesign } from "../studio/startDesign";

/** Garment-first: pick the garment, then design on its real panels. */
export function GarmentPicker({
  profiles,
  onPick,
  onClose,
  busyId,
}: {
  profiles: GarmentProfile[];
  onPick: (p: GarmentProfile) => void;
  onClose: () => void;
  busyId: string | null;
}) {
  const sorted = [...profiles].sort((a, b) => Number(Boolean(designBlocker(a))) - Number(Boolean(designBlocker(b))) || b.updatedAt.localeCompare(a.updatedAt));
  return (
    <Dialog title="Pick a garment to design on" onClose={onClose} size="medium">
      <p className="hint" style={{ marginTop: 0 }}>
        The design opens on this garment's real panels, at the pixel sizes of its PNG presets.
      </p>
      {sorted.length === 0 ? (
        <p>You have no layouts yet. Create one in Layouts first.</p>
      ) : (
        <ul className="garment-pick">
          {sorted.map((p) => {
            const blocker = designBlocker(p);
            return (
              <li key={p.id}>
                <button type="button" className="garment-pick-row" disabled={Boolean(blocker) || busyId !== null} onClick={() => onPick(p)}>
                  <span>
                    <strong>{p.name || "Untitled layout"}</strong>
                    <small>
                      {blocker || `${plural(p.parts.filter((x) => x.enabled).length, "part")} · ${plural(p.sizes.filter((s) => s.enabled).length, "size")} · ${plural(p.attributes.length, "field")}`}
                    </small>
                  </span>
                  <span className={blocker ? "badge warn" : "badge ok"}>{busyId === p.id ? "Opening…" : blocker ? "Needs setup" : "Start design"}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Dialog>
  );
}

export function DesignsPage() {
  const navigate = useNavigate();
  const { confirm, toast } = useFeedback();
  const [designs, setDesigns] = useState<Design[] | null>(null);
  const [profiles, setProfiles] = useState<GarmentProfile[]>([]);
  const [orders, setOrders] = useState<ProductionOrder[]>([]);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [picking, setPicking] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function refresh() {
    const [d, p, o] = await Promise.all([api().designs.list(), api().profiles.list(), api().orders.list()]);
    setDesigns(d);
    setProfiles(p);
    setOrders(o);
  }

  useEffect(() => {
    refresh().catch((e: Error) => setError(e.message));
  }, []);

  const list = designs ?? [];
  const profileName = (id: string) => profiles.find((p) => p.id === id)?.name ?? "";
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return list
      .filter((d) => `${d.name} ${profileName(d.profileId)}`.toLowerCase().includes(needle))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [list, query, profiles]); // eslint-disable-line react-hooks/exhaustive-deps
  // Long lists arrive a page at a time as they scroll into view.
  const paged = usePagedList(filtered, 24, [query]);

  async function onStart(profile: GarmentProfile) {
    setBusyId(profile.id);
    try {
      const d = await startDesign(profile, list);
      navigate(`/designs/${d.id}`);
    } catch (e) {
      setError((e as Error).message);
      setPicking(false);
    } finally {
      setBusyId(null);
    }
  }

  async function onDuplicate(d: Design) {
    try {
      const stamp = nowIso();
      await api().designs.save({ ...structuredClone(d), id: createId("dsn"), name: `${d.name} copy`, createdAt: stamp, updatedAt: stamp });
      await refresh();
      toast(`Duplicated “${d.name}”.`);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function onDelete(d: Design) {
    const used = orders.filter((o) => o.designId === d.id);
    if (used.length) {
      setError(`“${d.name}” is used by ${plural(used.length, "order")} (${used.slice(0, 3).map((o) => o.name || "Untitled").join(", ")}). Pick another design on ${used.length === 1 ? "it" : "them"} first.`);
      return;
    }
    const ok = await confirm({
      title: `Delete “${d.name}”?`,
      body: <>The design is removed from this PC. Files you already produced with it are not touched.</>,
      confirmLabel: "Delete design",
      danger: true,
    });
    if (!ok) return;
    try {
      await api().designs.delete(d.id);
      await refresh();
      toast(`Deleted “${d.name}”.`);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <>
      <PageHeader title="Designs" />
      <HeroBanner
        compact
        art="designs"
        eyebrow="No Photoshop needed"
        title="Design on the garment's real panels"
        actions={
          <button className="btn lg accent" type="button" onClick={() => setPicking(true)}>
            <Plus aria-hidden="true" /> New design
          </button>
        }
      >
        Pick a garment, place text, numbers, logos and shapes on its parts, and check every size. Orders that use a design are produced inside the app.
      </HeroBanner>
      {error ? (
        <Banner tone="error" title="Something went wrong" onClose={() => setError("")}>
          {error}
        </Banner>
      ) : null}

      {designs === null && !error ? (
        <PageLoading label="Loading designs" />
      ) : list.length === 0 ? (
        <EmptyState
          icon={Palette}
          title="Start your first design"
          actions={
            <button className="btn primary" type="button" onClick={() => setPicking(true)}>
              <Plus aria-hidden="true" /> Pick a garment
            </button>
          }
        >
          A design is made for one garment layout. Its print fields, like the player name and number, are placed for you.
        </EmptyState>
      ) : (
        <>
          <div className="toolbar">
            <div className="search-wrap">
              <Search aria-hidden="true" />
              <input className="search" type="search" aria-label="Search designs" placeholder="Search designs" value={query} onChange={(e) => setQuery(e.target.value)} />
            </div>
          </div>
          {filtered.length === 0 ? (
            <EmptyState icon={Search} title="No designs match" actions={<button className="btn" type="button" onClick={() => setQuery("")}>Clear search</button>}>
              Try another word.
            </EmptyState>
          ) : (
            <>
              <FolderGrid label="Designs">
                {paged.visible.map((d) => {
                  const garment = profileName(d.profileId);
                  const usedBy = orders.filter((o) => o.designId === d.id).length;
                  const layers = Object.values(d.parts).reduce((n, p) => n + p.layers.length, 0);
                  return (
                    <FolderCard
                      key={d.id}
                      listItem
                      onOpen={() => navigate(`/designs/${d.id}`)}
                      label={garment || "Layout deleted"}
                      badge={garment ? usedBy ? <span className="badge ok">{plural(usedBy, "order")}</span> : null : <span className="badge warn">No layout</span>}
                      title={d.name}
                      detail={plural(layers, "layer")}
                      meta={`Edited ${relativeTime(d.updatedAt)}`}
                      foot={
                        <>
                          <button className="btn sm ghost" type="button" onClick={() => void onDuplicate(d)}>
                            <Copy aria-hidden="true" /> Duplicate
                          </button>
                          <button className="btn sm ghost icon-btn" type="button" aria-label={`Delete ${d.name}`} title="Delete design" onClick={() => void onDelete(d)}>
                            <Trash2 aria-hidden="true" />
                          </button>
                        </>
                      }
                    />
                  );
                })}
              </FolderGrid>
              {paged.more}
            </>
          )}
        </>
      )}
      {picking ? <GarmentPicker profiles={profiles} busyId={busyId} onPick={(p) => void onStart(p)} onClose={() => setPicking(false)} /> : null}
    </>
  );
}
