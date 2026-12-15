import { useEffect, useState } from "react";
import { CloudOff, Download, LifeBuoy, Loader2, Play } from "lucide-react";
import { Banner, EmptyState, PageHeader, PageLoading } from "../components/kit";
import { api } from "../lib/api";
import { HeroBanner } from "../components/hero";

interface SupportTutorial {
  id: string;
  title: string;
  description: string;
  fileName: string;
  videoUrl: string;
  downloaded: boolean;
  sortOrder: number | null;
}

export function SupportPage() {
  const [tutorials, setTutorials] = useState<SupportTutorial[] | null>(null);
  const [offline, setOffline] = useState(false);
  const [selectedId, setSelectedId] = useState("");
  const [playing, setPlaying] = useState(false);
  const [saving, setSaving] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    api()
      .support.list()
      .then((result) => {
        setTutorials(result.tutorials);
        setOffline(result.offline);
        setSelectedId((current) => current || result.tutorials[0]?.id || "");
      })
      .catch((err: Error) => setError(err.message));
  }, []);

  async function saveOffline(t: SupportTutorial) {
    setSaving(t.id);
    try {
      const saved = await api().support.download(t);
      setTutorials((list) => (list ?? []).map((x) => (x.id === t.id ? { ...x, downloaded: saved.downloaded } : x)));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving("");
    }
  }

  if (tutorials === null && !error) return <PageLoading label="Loading tutorials" />;
  const list = tutorials ?? [];
  const selected = list.find((item) => item.id === selectedId) || null;
  const localSrc = selected?.downloaded ? `app-video://video/${encodeURIComponent(selected.id)}` : "";
  const remoteSrc = !offline && selected?.videoUrl ? selected.videoUrl : "";
  const src = localSrc || remoteSrc;

  return (
    <>
      <PageHeader title="Tutorials" />
      <HeroBanner compact art="help" eyebrow="Learn" title="SHUZEE in a few short videos">
        Layouts, presets and running orders, one step at a time. Save a video to watch it without internet.
      </HeroBanner>
      {error ? (
        <Banner tone="error" title="Tutorials could not load" onClose={() => setError("")}>
          {error}
        </Banner>
      ) : null}
      {offline && list.length > 0 ? (
        <Banner tone="info" title="You are offline">
          Videos marked “On this PC” still play.
        </Banner>
      ) : null}
      {list.length === 0 ? (
        <EmptyState icon={offline ? CloudOff : LifeBuoy} title={offline ? "No saved tutorials" : "No tutorials yet"}>
          {offline ? "Connect to the internet to watch tutorials, or save some for offline use when you are online." : "New tutorials appear here when they are published."}
        </EmptyState>
      ) : (
        <div className="support-layout">
          <ul className="support-list" aria-label="Tutorials">
            {list.map((tutorial, index) => (
              <li key={tutorial.id}>
                <button
                  type="button"
                  className="support-item"
                  aria-current={tutorial.id === selectedId ? "true" : undefined}
                  onClick={() => {
                    setSelectedId(tutorial.id);
                    setPlaying(false);
                  }}
                >
                  <span className="support-num">{String(index + 1).padStart(2, "0")}</span>
                  <span>
                    <strong>{tutorial.title}</strong>
                    {tutorial.description ? <span>{tutorial.description}</span> : null}
                    {tutorial.downloaded ? <span className="badge ok">On this PC</span> : offline ? <span className="badge">Needs internet</span> : null}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {selected ? (
            <section className="support-player" aria-label={selected.title}>
              <div className="video-frame">
                {src && playing ? (
                  <video key={selected.id} controls autoPlay preload="metadata" src={src} />
                ) : src ? (
                  <button type="button" className="video-placeholder" onClick={() => setPlaying(true)} aria-label={`Play ${selected.title}`}>
                    <span className="play" aria-hidden="true">
                      <Play />
                    </span>
                    <span>Play</span>
                  </button>
                ) : (
                  <div className="video-placeholder">
                    <CloudOff aria-hidden="true" />
                    <span>This video needs an internet connection.</span>
                  </div>
                )}
              </div>
              <div className="support-meta">
                <h2>{selected.title}</h2>
                {selected.description ? <p className="muted">{selected.description}</p> : null}
                {!selected.downloaded && !offline && selected.videoUrl ? (
                  <div className="btn-row" style={{ marginTop: 10 }}>
                    <button className="btn sm" type="button" disabled={saving === selected.id} onClick={() => void saveOffline(selected)}>
                      {saving === selected.id ? <Loader2 className="spin" aria-hidden="true" /> : <Download aria-hidden="true" />}
                      {saving === selected.id ? "Saving…" : "Save for offline"}
                    </button>
                  </div>
                ) : null}
              </div>
            </section>
          ) : null}
        </div>
      )}
    </>
  );
}
