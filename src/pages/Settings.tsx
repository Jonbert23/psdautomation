import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { CheckCircle2, Download, Pencil, Plus, Trash2, Upload, XCircle } from "lucide-react";
import type { AppSettings, Category, GarmentProfile } from "@shared/types";
import { profileCategoryIds } from "@shared/defaults";
import { api } from "../lib/api";
import { SheetHeader } from "../components/SheetHeader";
import { ReelsSettings } from "../components/reels/ReelsSettings";
import { useCanManage } from "../lib/adminAccess";
import { AppearanceCard } from "../components/AppearanceCard";
import { Banner, PageLoading, useFeedback } from "../components/kit";
import { fileName, plural } from "../lib/format";

export function SettingsPage() {
  const { hash } = useLocation();
  const admin = useCanManage();
  const { confirm, toast } = useFeedback();
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [psPath, setPsPath] = useState("");
  const [detected, setDetected] = useState<{ found: boolean; path: string } | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [profiles, setProfiles] = useState<GarmentProfile[]>([]);
  const [newCategory, setNewCategory] = useState("");
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
  const [error, setError] = useState("");

  async function load() {
    const [s, c, ps, p] = await Promise.all([api().settings.get(), api().categories.list(), api().photoshop.detect(), api().profiles.list()]);
    setSettings(s);
    setPsPath(s.photoshopPath);
    setCategories(c);
    setDetected(ps);
    setProfiles(p);
  }

  useEffect(() => {
    load().catch((e: Error) => setError(e.message));
  }, []);

  useEffect(() => {
    if (!settings || !hash) return;
    requestAnimationFrame(() => document.getElementById(hash.slice(1))?.scrollIntoView({ block: "start" }));
  }, [settings, hash, admin]);

  async function savePhotoshop(path: string) {
    try {
      const next = await api().settings.update({ photoshopPath: path });
      setSettings(next);
      setPsPath(next.photoshopPath);
      setDetected(await api().photoshop.detect());
      toast("Photoshop location saved.");
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function browsePs() {
    const file = await api().dialogs.openFile({
      title: "Find Photoshop.exe",
      filters: [{ name: "Program", extensions: ["exe"] }],
    });
    if (file) await savePhotoshop(file);
  }

  async function toggle(key: "notifyOnJobFinished" | "notifyOnLicenseExpiry", value: boolean) {
    if (!settings) return;
    setSettings({ ...settings, [key]: value });
    try {
      setSettings(await api().settings.update({ [key]: value }));
    } catch (e) {
      setSettings(settings);
      setError((e as Error).message);
    }
  }

  async function addCategory() {
    setError("");
    try {
      const created = await api().categories.create(newCategory);
      setNewCategory("");
      setCategories(await api().categories.list());
      toast(`Added “${created.name}”.`);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function renameCategory() {
    if (!editing) return;
    setError("");
    try {
      await api().categories.rename(editing.id, editing.name);
      setEditing(null);
      setCategories(await api().categories.list());
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function deleteCategory(c: Category) {
    const ok = await confirm({ title: `Delete “${c.name}”?`, body: "Only categories that no layout uses can be deleted.", confirmLabel: "Delete category", danger: true });
    if (!ok) return;
    try {
      await api().categories.delete(c.id);
      setCategories(await api().categories.list());
      toast(`Deleted “${c.name}”.`);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function backup() {
    try {
      const path = await api().workspace.backup();
      if (path)
        toast(`Backup saved as ${fileName(path)}.`, { label: "Show", run: () => void api().system.showItem(path) });
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function restore() {
    const ok = await confirm({
      title: "Restore from a backup file?",
      body: "Every layout, order and run on this PC is replaced by the contents of the backup. Make a backup first if you might need today's data. Your sign-in and license are not affected.",
      confirmLabel: "Choose backup and restore",
      danger: true,
    });
    if (!ok) return;
    try {
      const result = await api().workspace.restore();
      if (result) {
        await load();
        toast("Workspace restored.");
      }
    } catch (e) {
      setError((e as Error).message);
    }
  }

  if (!settings) return error ? <Banner tone="error">{error}</Banner> : <PageLoading label="Loading settings" />;

  const usedBy = (id: string) => profiles.filter((p) => profileCategoryIds(p).includes(id)).length;
  const psChanged = psPath.trim() !== settings.photoshopPath.trim();

  return (
    <>
      <SheetHeader size="sm" title="Settings" description="Look, Photoshop location, notifications, garment categories and backups. These settings apply to this PC only." />
      {error ? (
        <Banner tone="error" title="That did not work" onClose={() => setError("")}>
          {error}
        </Banner>
      ) : null}
      <div className="settings-layout">
        <nav className="settings-nav" aria-label="Settings sections">
          <a href="#/settings#appearance" onClick={(e) => { e.preventDefault(); document.getElementById("appearance")?.scrollIntoView(); }}>Look</a>
          <a href="#/settings#photoshop" onClick={(e) => { e.preventDefault(); document.getElementById("photoshop")?.scrollIntoView(); }}>Photoshop</a>
          <a href="#/settings#notifications" onClick={(e) => { e.preventDefault(); document.getElementById("notifications")?.scrollIntoView(); }}>Notifications</a>
          <a href="#/settings#categories" onClick={(e) => { e.preventDefault(); document.getElementById("categories")?.scrollIntoView(); }}>Categories</a>
          <a href="#/settings#backup" onClick={(e) => { e.preventDefault(); document.getElementById("backup")?.scrollIntoView(); }}>Backup and restore</a>
          {admin ? (
            <>
              {[["social", "Social accounts"], ["reel-posting", "Posting reels"], ["reel-defaults", "New reels"], ["reel-tools", "Reel maker"]].map(([id, label]) => (
                <a key={id} href={`#/settings#${id}`} onClick={(e) => { e.preventDefault(); document.getElementById(id)?.scrollIntoView(); }}>{label}</a>
              ))}
            </>
          ) : null}
        </nav>
        <div>
          <AppearanceCard />
          <section className="card" id="photoshop">
            <div className="card-head">
              <div>
                <h2>Photoshop</h2>
                <p>SHUZEE finds Photoshop automatically. Set the location only if it is installed somewhere unusual.</p>
              </div>
            </div>
            <div className="card-body">
              <div className="field">
                <label htmlFor="ps-path">Photoshop.exe location</label>
                <div className="path-row">
                  <input
                    id="ps-path"
                    className="input mono"
                    value={psPath}
                    placeholder="Found automatically"
                    onChange={(e) => setPsPath(e.target.value)}
                  />
                  <button className="btn" type="button" onClick={() => void browsePs()}>
                    Browse…
                  </button>
                  {psChanged ? (
                    <button className="btn primary" type="button" onClick={() => void savePhotoshop(psPath)}>
                      Save
                    </button>
                  ) : null}
                </div>
                {detected ? (
                  detected.found ? (
                    <p className="status-line ok">
                      <CheckCircle2 aria-hidden="true" /> Using <span className="mono">{detected.path}</span>
                    </p>
                  ) : (
                    <p className="status-line bad">
                      <XCircle aria-hidden="true" /> Photoshop was not found. Click Browse and pick Photoshop.exe.
                    </p>
                  )
                ) : null}
              </div>
            </div>
          </section>

          <section className="card" id="notifications">
            <div className="card-head">
              <div>
                <h2>Notifications</h2>
                <p>Shown as Windows notifications, even when SHUZEE is in the background.</p>
              </div>
            </div>
            <div className="card-body" style={{ paddingTop: 4 }}>
              <label className="switch">
                <span>
                  <strong>When a run finishes or fails</strong>
                  <br />
                  <span className="hint">Useful for long orders.</span>
                </span>
                <input
                  className="switch-input"
                  type="checkbox"
                  role="switch"
                  checked={settings.notifyOnJobFinished}
                  onChange={(e) => void toggle("notifyOnJobFinished", e.target.checked)}
                />
                <span className="switch-track" aria-hidden="true" />
              </label>
              <label className="switch">
                <span>
                  <strong>When the plan ends within 7 days</strong>
                  <br />
                  <span className="hint">So production never stops by surprise.</span>
                </span>
                <input
                  className="switch-input"
                  type="checkbox"
                  role="switch"
                  checked={settings.notifyOnLicenseExpiry}
                  onChange={(e) => void toggle("notifyOnLicenseExpiry", e.target.checked)}
                />
                <span className="switch-track" aria-hidden="true" />
              </label>
            </div>
          </section>

          <section className="card" id="categories">
            <div className="card-head">
              <div>
                <h2>Garment categories</h2>
                <p>Used to group layouts and orders. Add any garment type your shop makes.</p>
              </div>
            </div>
            <div className="card-body">
              <form
                className="category-row"
                onSubmit={(e) => {
                  e.preventDefault();
                  void addCategory();
                }}
              >
                <input
                  className="input"
                  aria-label="New category name"
                  placeholder="e.g. Basketball jersey"
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                />
                <button className="btn" type="submit" disabled={!newCategory.trim()}>
                  <Plus aria-hidden="true" /> Add
                </button>
              </form>
              <div className="table-wrap" style={{ marginTop: 12 }}>
                <table>
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Used by</th>
                      <th>
                        <span className="sr-only">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {categories.map((c) => {
                      const n = usedBy(c.id);
                      return (
                        <tr key={c.id}>
                          <td>
                            {editing?.id === c.id ? (
                              <form
                                className="category-row"
                                onSubmit={(e) => {
                                  e.preventDefault();
                                  void renameCategory();
                                }}
                              >
                                <input
                                  className="input"
                                  aria-label={`New name for ${c.name}`}
                                  value={editing.name}
                                  autoFocus
                                  onChange={(e) => setEditing({ id: c.id, name: e.target.value })}
                                  onKeyDown={(e) => e.key === "Escape" && setEditing(null)}
                                />
                                <button className="btn sm primary" type="submit">
                                  Save
                                </button>
                                <button className="btn sm ghost" type="button" onClick={() => setEditing(null)}>
                                  Cancel
                                </button>
                              </form>
                            ) : (
                              c.name
                            )}
                          </td>
                          <td className="muted">{n ? plural(n, "layout") : "Not used"}</td>
                          <td className="actions">
                            <button className="btn sm ghost icon-btn" type="button" aria-label={`Rename ${c.name}`} title="Rename" onClick={() => setEditing({ id: c.id, name: c.name })}>
                              <Pencil aria-hidden="true" />
                            </button>
                            <button
                              className="btn sm ghost icon-btn"
                              type="button"
                              aria-label={`Delete ${c.name}`}
                              title={n ? "In use by a layout" : "Delete"}
                              disabled={n > 0}
                              onClick={() => void deleteCategory(c)}
                            >
                              <Trash2 aria-hidden="true" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </section>

          <section className="card" id="backup">
            <div className="card-head">
              <div>
                <h2>Backup and restore</h2>
                <p>A backup file holds your layouts, orders, runs and these settings. It does not hold your sign-in or license, or your PNG and PSD files.</p>
              </div>
            </div>
            <div className="card-body btn-row">
              <button className="btn" type="button" onClick={() => void backup()}>
                <Download aria-hidden="true" /> Save a backup…
              </button>
              <span className="spacer" style={{ flex: 1 }} />
              <button className="btn danger" type="button" onClick={() => void restore()}>
                <Upload aria-hidden="true" /> Restore from backup…
              </button>
            </div>
          </section>
          {admin ? <ReelsSettings /> : null}
        </div>
      </div>
    </>
  );
}
