import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import { FloatingChip, PixelMosaic, StatusPill } from "../components/brand";
import { Loading, ProgressBar } from "../components/ui";

function MicrosoftLogo() {
  return (
    <svg width="20" height="20" viewBox="0 0 21 21" aria-hidden="true">
      <rect x="1" y="1" width="9" height="9" fill="#f25022" />
      <rect x="11" y="1" width="9" height="9" fill="#7fba00" />
      <rect x="1" y="11" width="9" height="9" fill="#00a4ef" />
      <rect x="11" y="11" width="9" height="9" fill="#ffb900" />
    </svg>
  );
}

/** Decorative, non-interactive cards that mirror the product (blueprint 4.1). */
function LoginDecorations() {
  return (
    <div aria-hidden="true">
      <div className="login-deco deco-chip-1"><FloatingChip tone="green">WP-01 · 98% complete</FloatingChip></div>
      <div className="login-deco deco-chip-2"><FloatingChip tone="amber">MS3 due Friday</FloatingChip></div>
      <div className="login-deco deco-chip-3"><FloatingChip>Template-aligned exports</FloatingChip></div>
      <div className="login-deco deco-checklist">
        <div className="float-card glass">
          <div className="row between"><strong>Deliverables</strong><StatusPill tone="green" live>Live</StatusPill></div>
          <ul>
            <li><span className="tick">✓</span>Milestone plan</li>
            <li><span className="tick">✓</span>Work packages</li>
            <li><span className="tick open" /><span>Checklists</span><span className="muted" style={{ marginLeft: "auto", fontSize: "0.75rem" }}>soon</span></li>
          </ul>
        </div>
      </div>
      <div className="login-deco deco-progress">
        <div className="float-card glass">
          <div className="row between"><strong>Project progress</strong><StatusPill live>Live</StatusPill></div>
          <ProgressBar value={62} label="3 of 5 deliverables" />
        </div>
      </div>
    </div>
  );
}

export function LoginPage() {
  const { status, login, mode, error } = useAuth();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? "/";
  if (status === "loading") return <Loading text="Checking your session…" />;
  if (status === "signedIn") return <Navigate to={from} replace />;

  return (
    <div className="login-scene">
      <PixelMosaic edge="top" seed={7} rows={5} cell={38} density={0.7} />
      <PixelMosaic edge="bottom" seed={21} rows={4} cell={38} density={0.6} />
      <LoginDecorations />
      <main className="login-card glass">
        <img className="logo" src="/maersk-logo.png" alt="Maersk" />
        <div>
          <div className="eyebrow">Automation &amp; Operational Technology</div>
          <h1>AOT Playbook Deliverables</h1>
        </div>
        <p className="serif tagline">“Every deliverable, governed and on time.”</p>
        <button className="ms-btn" onClick={() => void login()}>
          <MicrosoftLogo />
          {mode === "entra" ? "Sign in with Microsoft" : "Continue (local dev sign-in)"}
        </button>
        <small className="muted" style={{ textAlign: "center", marginTop: "-0.4rem" }}>Use your Maersk account</small>
        {mode === "dev" && (
          <div className="banner warn">
            Dev mode: Entra ID is not configured. Set VITE_AUTH_MODE=entra to enable Microsoft SSO.
          </div>
        )}
        {error && <div className="banner error">{error}</div>}
        <div className="legal">Single sign-on with Microsoft Entra ID · No passwords are stored · Classification: Internal</div>
      </main>
    </div>
  );
}
