import { useRef } from "react";
import { FolderOpen } from "lucide-react";
import { BUILTIN_TOKENS } from "@shared/naming";
import { profileReuseReady } from "@shared/steps";
import { api } from "../../lib/api";
import { useGuardedNavigate } from "../../lib/unsaved";
import { startDesign } from "../../studio/startDesign";
import type { OrderDraft } from "./useOrderDraft";

/** The order form's fields, one component each, so the full page and the order dialog lay them out their own way. */

export function NameField({ d, autoFocus }: { d: OrderDraft; autoFocus?: boolean }) {
  const order = d.order!;
  return (
    <div className="field">
      <label htmlFor="order-name">Order name</label>
      <input
        id="order-name"
        className={d.fieldErr("name") ? "input invalid" : "input"}
        value={order.name}
        placeholder="e.g. Tigers FC home kit"
        aria-invalid={Boolean(d.fieldErr("name"))}
        onChange={(e) => d.patch({ name: e.target.value })}
        autoFocus={autoFocus}
      />
      {d.fieldErr("name") ? <span className="field-error">Give the order a name.</span> : null}
    </div>
  );
}

export function LayoutField({ d }: { d: OrderDraft }) {
  const order = d.order!;
  return (
    <div className="field">
      <label htmlFor="order-layout">Layout</label>
      <select id="order-layout" className="select" value={d.profile ? order.profileId : ""} onChange={(e) => void d.changeLayout(e.target.value)} disabled={d.running}>
        {!d.profile ? <option value="">Pick a layout</option> : null}
        {d.profiles.map((p) => (
          <option key={p.id} value={p.id} disabled={!profileReuseReady(p)}>
            {p.name || "Untitled"}
            {profileReuseReady(p) ? "" : " (not finished)"}
          </option>
        ))}
      </select>
    </div>
  );
}

export function CustomerField({ d }: { d: OrderDraft }) {
  return (
    <div className="field">
      <label htmlFor="order-customer">
        Customer or team <span className="optional">(optional)</span>
      </label>
      <input id="order-customer" className="input" value={d.order!.customerName} onChange={(e) => d.patch({ customerName: e.target.value })} />
    </div>
  );
}

export function SaveAsField({ d }: { d: OrderDraft }) {
  const order = d.order!;
  return (
    <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
      <legend className="field-label" style={{ marginBottom: 6 }}>
        Save as
      </legend>
      <div className="check-list">
        {(
          [
            ["savePsd", "PSD"],
            ["savePng", "PNG"],
            ["saveJpg", "JPG"],
          ] as const
        ).map(([key, label]) => (
          <label key={key} className="check-chip">
            <input type="checkbox" checked={order.exportFormats[key]} onChange={(e) => d.patch({ exportFormats: { ...order.exportFormats, [key]: e.target.checked } })} />
            {label}
          </label>
        ))}
      </div>
      {d.issueAt("exportFormats") ? <span className="field-error">Tick at least one file type.</span> : null}
    </fieldset>
  );
}

export function SourceToggle({ d }: { d: OrderDraft }) {
  const order = d.order!;
  return (
    <div className="seg" role="radiogroup" aria-labelledby="order-design-source">
      <button
        type="button"
        role="radio"
        aria-checked={d.source === "studio"}
        className={d.source === "studio" ? "on" : ""}
        onClick={() => {
          d.setSource("studio");
          if (!order.designId && d.layoutDesigns[0]) d.patch({ designId: d.layoutDesigns[0].id });
        }}
      >
        Project
      </button>
      <button
        type="button"
        role="radio"
        aria-checked={d.source === "psd"}
        className={d.source === "psd" ? "on" : ""}
        onClick={() => {
          d.setSource("psd");
          d.patch({ designId: undefined });
        }}
      >
        Photoshop file
      </button>
    </div>
  );
}

/** "New project" on this order's layout: creates it and opens it in Studio. */
export function useNewProject(d: OrderDraft) {
  const guarded = useGuardedNavigate();
  return async () => {
    if (!d.profile) return;
    try {
      const made = await startDesign(d.profile, d.designs);
      void guarded(`/designs/${made.id}`);
    } catch (e) {
      d.setError((e as Error).message);
    }
  };
}

export function ProjectSelectField({ d }: { d: OrderDraft }) {
  const guarded = useGuardedNavigate();
  const newProject = useNewProject(d);
  const order = d.order!;
  return (
    <div className="field span-2">
      <label htmlFor="order-studio-design">Project</label>
      <div className="path-row">
        <select
          id="order-studio-design"
          className={d.fieldErr("designTemplatePath") || (order.designId && !d.orderDesign) ? "input invalid" : "input"}
          value={order.designId ?? ""}
          onChange={(e) => d.patch({ designId: e.target.value || undefined })}
        >
          <option value="">{d.layoutDesigns.length ? "Choose a project" : "No projects for this layout yet"}</option>
          {order.designId && !d.orderDesign ? <option value={order.designId}>Deleted project</option> : null}
          {d.layoutDesigns.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
        </select>
        {d.orderDesign ? (
          <button className="btn" type="button" onClick={() => void guarded(`/designs/${d.orderDesign!.id}`)}>
            Open in Studio
          </button>
        ) : d.profile ? (
          <button className="btn" type="button" onClick={() => void newProject()}>
            New project
          </button>
        ) : null}
      </div>
      <span className={d.fieldErr("designTemplatePath") ? "field-error" : "hint"}>
        Produced inside the app at the exact pixel sizes of the layout's presets. Photoshop is not needed.
      </span>
    </div>
  );
}

export function PsdFileField({ d }: { d: OrderDraft }) {
  const order = d.order!;
  return (
    <div className="field span-2">
      <label htmlFor="order-design">Design file</label>
      <div className="path-row">
        <input
          id="order-design"
          className={d.fieldErr("designTemplatePath") ? "input mono invalid" : "input mono"}
          value={order.designTemplatePath}
          placeholder="C:\Designs\tigers-home.psd"
          onChange={(e) => d.patch({ designTemplatePath: e.target.value })}
        />
        <button className="btn" type="button" onClick={() => void d.browseDesign()}>
          Browse…
        </button>
      </div>
      <span className={d.fieldErr("designTemplatePath") ? "field-error" : "hint"}>
        The PSD or PSB with a layer or group for each part. It is opened read-only and never saved over.
      </span>
    </div>
  );
}

export function OutputFolderField({ d }: { d: OrderDraft }) {
  const order = d.order!;
  return (
    <div className="field span-2">
      <label htmlFor="order-output">Output folder</label>
      <div className="path-row">
        <input
          id="order-output"
          className={d.fieldErr("outputFolder") ? "input mono invalid" : "input mono"}
          value={order.outputFolder}
          placeholder="C:\Production\Tigers"
          onChange={(e) => d.patch({ outputFolder: e.target.value })}
        />
        <button className="btn" type="button" onClick={() => void d.browseOutput()}>
          Browse…
        </button>
        {order.outputFolder ? (
          <button className="btn icon-btn" type="button" aria-label="Open output folder" title="Open folder" onClick={() => void api().system.openPath(order.outputFolder)}>
            <FolderOpen aria-hidden="true" />
          </button>
        ) : null}
      </div>
      {d.fieldErr("outputFolder") ? <span className="field-error">Pick the folder where finished files are saved.</span> : null}
    </div>
  );
}

export function NamingField({ d }: { d: OrderDraft }) {
  const namingRef = useRef<HTMLInputElement>(null);
  const order = d.order!;
  function insertToken(token: string) {
    const input = namingRef.current;
    const value = order.namingTemplate;
    const at = input?.selectionStart ?? value.length;
    const sep = at > 0 && !/[_\-\s]$/.test(value.slice(0, at)) ? "_" : "";
    d.patch({ namingTemplate: `${value.slice(0, at)}${sep}{${token}}${value.slice(at)}` });
    requestAnimationFrame(() => input?.focus());
  }
  return (
    <div className="field span-2">
      <label htmlFor="order-naming">File name pattern</label>
      <input
        ref={namingRef}
        id="order-naming"
        className={d.issueAt("namingTemplate") ? "input mono invalid" : "input mono"}
        value={order.namingTemplate}
        onChange={(e) => d.patch({ namingTemplate: e.target.value })}
      />
      <div className="token-row" aria-label="Insert a token">
        {[...BUILTIN_TOKENS, ...d.attrs.map((a) => a.key)].map((t) => (
          <button key={t} type="button" className="token" onClick={() => insertToken(t)}>
            {`{${t}}`}
          </button>
        ))}
      </div>
      {d.issueAt("namingTemplate") ? <span className="field-error">{d.issueAt("namingTemplate")?.message}</span> : null}
    </div>
  );
}

/** The full page's "Order details" card body, in its original order. */
export function OrderDetailsFields({ d }: { d: OrderDraft }) {
  return (
    <div className="card-body form-grid">
      <NameField d={d} autoFocus={!d.id} />
      <LayoutField d={d} />
      <CustomerField d={d} />
      <SaveAsField d={d} />
      <div className="field span-2">
        <span className="field-label" id="order-design-source">
          Design
        </span>
        <SourceToggle d={d} />
      </div>
      {d.source === "studio" ? <ProjectSelectField d={d} /> : <PsdFileField d={d} />}
      <OutputFolderField d={d} />
      <NamingField d={d} />
    </div>
  );
}
