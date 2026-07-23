// The left-hand "mission stage" on the auth pages: a looping background video
// framed inside the HUD's corner brackets, plus the telemetry overlay and the
// company tagline as the hero. Shared by Login and Signup so the two stay
// identical.
//
// /public/mission-stage.mp4 is a placeholder clip — swap it for the real one
// by replacing that file. It's pre-processed (not done at runtime): 2x
// speed, cropped 200px off the top / 100px off the bottom, scaled to 1600px
// wide, muted with no audio track, and self-crossfaded (last 0.8s dissolves
// into the first 0.8s) so `loop` doesn't jump-cut. A replacement clip should
// go through the same treatment to loop cleanly — a raw drop-in will just
// hard-cut at the loop point.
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
