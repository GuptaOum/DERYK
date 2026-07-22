// The left-hand "mission stage" on the auth pages: the image placeholder plus a
// HUD/telemetry overlay and the company tagline as the hero. Shared by Login and
// Signup so the two stay identical. The stage background is the image slot — drop
// a real photo in by setting background-image on .auth-stage in index.css.
export function MissionStage({ children }) {
  return (
    <aside className="auth-stage" aria-hidden="true">
      <div className="auth-stage-cap">{children}</div>

      <div className="auth-hud">
        <span className="hud-corner tl" />
        <span className="hud-corner tr" />
        <span className="hud-corner bl" />
        <span className="hud-corner br" />
        <span className="hud-scan" />

        <span className="hud-brand auth-brand">
          <img src="/deryk-mark.png" alt="" className="auth-brand-mark" />
          <img src="/deryk-logo.png" alt="DERYK" className="auth-brand-word" />
        </span>

        <span className="hud-readout">
          <span className="hud-live-dot" /> SIM · ONLINE
        </span>

        <div className="hud-foot">
          <div className="hud-tagline">
            <span className="hud-kicker">DERYK Mission Control</span>
            <h2>
              Simulating Vision.
              <br />
              <span className="soft">Empowering Intelligence.</span>
            </h2>
          </div>
          <div className="hud-coords">
            LAT 19.0760° N
            <br />
            LON 72.8777° E
            <br />
            ap-south-1
          </div>
        </div>
      </div>
    </aside>
  );
}
