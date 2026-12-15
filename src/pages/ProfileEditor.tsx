import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, Check, Loader2, Save } from "lucide-react";
import type { Category, GarmentProfile } from "@shared/types";
import { emptyProfile } from "@shared/defaults";
import { PROFILE_STEPS, type ProfileStepId, presetCoverage, profileReuseReady, stepStates } from "@shared/steps";
import { Banner, EmptyState, PageLoading, useFeedback } from "../components/kit";
import { api } from "../lib/api";
import { relativeTime } from "../lib/format";
import { useGuardedNavigate, useUnsavedChanges } from "../lib/unsaved";
import { IdentityStep } from "./profile/IdentityStep";
import { PartsStep } from "./profile/PartsStep";
import { SizesStep } from "./profile/SizesStep";
import { PresetsStep } from "./profile/PresetsStep";
import { LayoutStep } from "./profile/LayoutStep";
import { FieldsStep } from "./profile/FieldsStep";

/* The "export" step held conflict/organize options that the Photoshop engine never reads,
   so it is not shown. Its data stays on the profile untouched. */
const STEPS = PROFILE_STEPS.filter((s) => s.id !== "export");
type StepId = Exclude<ProfileStepId, "export">;

const STEP_INFO: Record<StepId, { title: string; lead: string }> = {
  identity: { title: "Name the garment", lead: "Give the layout a name you will recognise when you start an order, and pick the categories it belongs to." },
  parts: { title: "List the parts", lead: "Each part is one printed panel, like the front or a sleeve. SHUZEE finds it in your design file by its Photoshop layer or group name." },
  sizes: { title: "Add sizes", lead: "Use the size labels your shop prints on orders. Turn a size off to hide it from new orders without deleting it." },
  presets: { title: "Attach a PNG preset for each size", lead: "A preset is the cut shape of a part in one size. Every required part needs one PNG per size." },
  layout: { title: "Arrange the print sheet", lead: "Place the parts where they should sit on the sheet. The same arrangement is used for every size." },
  fields: { title: "Choose what changes per garment", lead: "Fields are the details you type on each order row, like a player name or number. Text fields replace a text layer in the design." },
};

function snapshot(p: GarmentProfile) {
  const { updatedAt: _u, ...rest } = p;
  return JSON.stringify(rest);
}

export function ProfileEditorPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const guarded = useGuardedNavigate();
  const { toast } = useFeedback();
  const [categories, setCategories] = useState<Category[]>([]);
  const [initial] = useState<GarmentProfile>(() => emptyProfile({ categoryId: "tshirt" }));
  const [profile, setProfile] = useState<GarmentProfile>(initial);
  const [saved, setSaved] = useState<string>(() => (id ? "" : snapshot(initial)));
  const [savedAt, setSavedAt] = useState<string>("");
  const [step, setStep] = useState<StepId>("identity");
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState(!id);
  const [missing, setMissing] = useState(false);
  const [saving, setSaving] = useState(false);
  const mainRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    api()
      .categories.list()
      .then(setCategories)
      .catch((e: Error) => setError(e.message));
  }, []);

  useEffect(() => {
    if (!id) return;
    api()
      .profiles.get(id)
      .then((found) => {
        if (!found) setMissing(true);
        else {
          setProfile(found);
          setSaved(snapshot(found));
          setSavedAt(found.updatedAt);
        }
        setLoaded(true);
      })
      .catch((e: Error) => {
        setError(e.message);
        setLoaded(true);
      });
  }, [id]);

  const dirty = loaded && !missing && snapshot(profile) !== saved;
  useUnsavedChanges(dirty);

  const states = useMemo(() => stepStates(profile), [profile]);
  const coverage = useMemo(() => presetCoverage(profile), [profile]);
  const ready = profileReuseReady(profile);
  const stepIndex = STEPS.findIndex((s) => s.id === step);

  const patch = useCallback((next: Partial<GarmentProfile>) => setProfile((p) => ({ ...p, ...next })), []);

  const save = useCallback(async () => {
    setError("");
    setSaving(true);
    try {
      const result = await api().profiles.save(profile);
      setProfile(result);
      setSaved(snapshot(result));
      setSavedAt(result.updatedAt);
      if (!id) navigate(`/layouts/${result.id}`, { replace: true });
      toast("Layout saved.");
      return result;
    } catch (e) {
      setError((e as Error).message);
      return null;
    } finally {
      setSaving(false);
    }
  }, [id, navigate, profile, toast]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        if (!saving) void save();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [save, saving]);

  function goTo(next: StepId) {
    setStep(next);
    mainRef.current?.scrollTo({ top: 0 });
    requestAnimationFrame(() => mainRef.current?.querySelector<HTMLElement>("h1")?.focus());
  }

  if (!loaded) {
    return (
      <div style={{ padding: 32 }}>
        <PageLoading label="Loading layout" />
      </div>
    );
  }

  if (missing) {
    return (
      <div style={{ padding: 32 }}>
        <EmptyState
          title="This layout no longer exists"
          actions={
            <button className="btn" type="button" onClick={() => navigate("/layouts")}>
              Back to layouts
            </button>
          }
        >
          It may have been deleted, or the workspace was restored from a backup.
        </EmptyState>
      </div>
    );
  }

  const info = STEP_INFO[step];
  const isLast = stepIndex === STEPS.length - 1;

  return (
    <div className="editor">
      <nav className="editor-steps" aria-label="Layout steps">
        <button type="button" className="back-link" onClick={() => void guarded("/layouts")}>
          <ArrowLeft aria-hidden="true" /> Layouts
        </button>
        <p className="editor-steps-title" title={profile.name}>
          {profile.name.trim() || (id ? "Untitled layout" : "New layout")}
        </p>
        {STEPS.map((item, index) => {
          const state = states[item.id];
          const complete = state === "ready" && !(item.id === "fields" && profile.attributes.length === 0);
          const label = complete ? "Done" : state === "progress" ? "Unfinished" : item.id === "fields" ? "Optional" : "To do";
          return (
            <button
              key={item.id}
              type="button"
              className={complete ? "step-link complete" : "step-link"}
              aria-current={item.id === step ? "step" : undefined}
              onClick={() => goTo(item.id as StepId)}
            >
              <span className="step-num" aria-hidden="true">
                {complete ? <Check strokeWidth={3} /> : index + 1}
              </span>
              <span>{item.label}</span>
              <span className={state === "progress" ? "step-state attention" : "step-state"}>{label}</span>
            </button>
          );
        })}
      </nav>

      <div ref={mainRef} className={step === "layout" ? "editor-main layout-fill" : "editor-main"}>
        <div className="editor-main-inner">
          <p className="eyebrow">
            Step {stepIndex + 1} of {STEPS.length} · {STEPS[stepIndex].label}
          </p>
          <h1 className="step-title" tabIndex={-1} style={{ outline: "none" }}>
            {info.title}
          </h1>
          <p className="step-lead">{info.lead}</p>
          {error ? (
            <Banner tone="error" title="Could not save" onClose={() => setError("")}>
              {error}
            </Banner>
          ) : null}
          {step === "identity" && <IdentityStep profile={profile} categories={categories} onChange={patch} />}
          {step === "parts" && <PartsStep profile={profile} onChange={patch} />}
          {step === "sizes" && <SizesStep profile={profile} onChange={patch} />}
          {step === "presets" && <PresetsStep profile={profile} onChange={patch} onGoTo={goTo} />}
          {step === "layout" && <LayoutStep profile={profile} onChange={patch} onGoTo={goTo} />}
          {step === "fields" && <FieldsStep profile={profile} onChange={patch} />}
        </div>
      </div>

      <footer className="editor-foot">
        <div className="status" aria-live="polite">
          {dirty ? (
            <>
              <span className="dirty-dot" aria-hidden="true" /> Unsaved changes
            </>
          ) : savedAt ? (
            <span>Saved {relativeTime(savedAt)}</span>
          ) : (
            <span>Not saved yet</span>
          )}
          <span aria-hidden="true">·</span>
          {ready ? (
            <span className="badge ok">Ready for orders</span>
          ) : (
            <span>
              {coverage.required === 0
                ? "Add parts and sizes to continue"
                : `Presets ${coverage.filled} of ${coverage.required}`}
            </span>
          )}
        </div>
        <button className="btn" type="button" disabled={stepIndex === 0} onClick={() => goTo(STEPS[stepIndex - 1].id as StepId)}>
          <ArrowLeft aria-hidden="true" /> Back
        </button>
        {isLast ? (
          <button className="btn primary" type="button" disabled={saving} onClick={() => void save()}>
            {saving ? <Loader2 className="spin" aria-hidden="true" /> : <Save aria-hidden="true" />}
            Save layout
          </button>
        ) : (
          <>
            <button className="btn" type="button" disabled={saving || (!dirty && Boolean(id))} onClick={() => void save()} title="Save (Ctrl+S)">
              {saving ? <Loader2 className="spin" aria-hidden="true" /> : <Save aria-hidden="true" />}
              Save
            </button>
            <button className="btn primary" type="button" onClick={() => goTo(STEPS[stepIndex + 1].id as StepId)}>
              Next: {STEPS[stepIndex + 1].label} <ArrowRight aria-hidden="true" />
            </button>
          </>
        )}
      </footer>
    </div>
  );
}
