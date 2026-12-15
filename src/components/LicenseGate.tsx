import type { ReactNode } from "react";
import { useLicense } from "../lib/LicenseContext";
import { LicenseBlockedPage } from "../pages/LicenseBlocked";
import { LoginPage } from "../pages/Login";
import { HalftoneBackground } from "./HalftoneBackground";
import { Brand } from "./BrandMark";
import { Skeleton } from "./kit";

export function LicenseGate({ children }: { children: ReactNode }) {
  const { status, loading } = useLicense();
  const usable = Boolean(status?.usable);
  const signedIn = Boolean(status?.signedIn);
  const checking = loading || !status;
  const blocked = !checking && signedIn;

  return (
    <div className="app-root">
      <div
        className={usable ? "h-full min-h-0" : "app-inert"}
        aria-hidden={!usable}
        ref={(node) => {
          if (node) node.inert = !usable;
        }}
      >
        {children}
      </div>
      {!usable ? (
        <div
          className={blocked ? "auth-overlay wide-card" : "auth-overlay"}
          role="dialog"
          aria-modal="true"
          aria-labelledby="auth-overlay-title"
        >
          <div className="auth-art">
            <HalftoneBackground />
            <div className="auth-art-copy">
              <p className="eyebrow">Garment production for Photoshop</p>
              <h2>Set up a garment once. Produce every order from it.</h2>
              <p>Build a layout with its parts, sizes and print fields, then let Photoshop place every name and number for you.</p>
            </div>
          </div>
          <div className="auth-side">
            {checking ? (
              <div className="auth-card" aria-busy="true">
                <Brand />
                <h1 id="auth-overlay-title">Checking your license…</h1>
                <p>This takes a moment. You need to sign in before you can use SHUZEE on this PC.</p>
                <Skeleton height={42} />
              </div>
            ) : !signedIn ? (
              <LoginPage />
            ) : (
              <LicenseBlockedPage />
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
