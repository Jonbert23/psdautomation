import { Monitor, Moon, Sun } from "lucide-react";
import { setThemeChoice, useThemeChoice, type ThemeChoice } from "../lib/theme";

const OPTIONS: { id: ThemeChoice; label: string; icon: typeof Sun; hint: string }[] = [
  { id: "light", label: "Light", icon: Sun, hint: "Bright pages" },
  { id: "dark", label: "Dark", icon: Moon, hint: "Easier at night" },
  { id: "system", label: "Same as Windows", icon: Monitor, hint: "Follows this PC" },
];

/** Light or dark pages (Studio always stays light, so colours on the garment read the same). */
export function AppearanceCard() {
  const choice = useThemeChoice();
  return (
    <section className="card" id="appearance">
      <div className="card-head">
        <div>
          <h2>Look</h2>
          <p>Light or dark pages. Studio always stays light, so the colours on a garment look the same as in print.</p>
        </div>
      </div>
      <div className="card-body">
        <div className="theme-picks" role="radiogroup" aria-label="Look">
          {OPTIONS.map((o) => (
            <button key={o.id} type="button" role="radio" aria-checked={choice === o.id} className="theme-pick" data-look={o.id} onClick={() => setThemeChoice(o.id)}>
              <span className="theme-pick-art" aria-hidden="true">
                <i />
                <b />
              </span>
              <span className="theme-pick-label">
                <o.icon aria-hidden="true" /> {o.label}
              </span>
              <span className="theme-pick-hint">{o.hint}</span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
