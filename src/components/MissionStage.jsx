// The left-hand "mission stage" on the auth pages: a looping background video
// (the placeholder visual) plus a HUD/telemetry overlay and the company
// tagline as the hero. Shared by Login and Signup so the two stay identical.
// /public/mission-stage.mp4 is a placeholder clip — swap it for the real one
// by replacing that file (2x speed, top-cropped, 1280px wide, muted, no
// audio track needed since it never plays with sound). Named "mission-" and
// not "auth-" deliberately: Vite's dev proxy forwards any /auth* path to the
// FastAPI backend for the real /auth/* routes, so a same-prefixed static
// asset here would 404 against the API instead of being served.
export function MissionStage() {
  return (
    <aside className="auth-stage" aria-hidden="true">
      <video
        className="auth-stage-video"
        src="/mission-stage.mp4"
        autoPlay
        loop
        muted
        playsInline
      />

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

        <div className="hud-foot">
          <div className="hud-tagline">
            <span className="hud-kicker">DERYK Mission Control</span>
            <h2>
              <span className="hud-tagline-line">Simulating Vision.</span>
              <br />
              <span className="hud-tagline-line soft">Empowering Intelligence.</span>
            </h2>
          </div>
        </div>
      </div>
    </aside>
  );
}
