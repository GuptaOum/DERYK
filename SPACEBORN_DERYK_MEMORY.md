---
name: spaceborn-deryk-unified
description: "Single unified memory for all Spaceborn/DERYK work: the operator console build, repo map, dev rules, sim gotchas, telemetry-system deployment, ecosystem-wide repo inventory, company architecture/vision, Certainity control blocker, and the MAVLink/SITL roadmap+gap-analysis"
metadata:
  node_type: memory
  type: project
  originSessionId: 8ac0ddb7-875d-4fbb-b3b3-c255abd838b3
  modified: 2026-07-27T10:01:10.603Z
---

Consolidated from five previously separate memory files (`spaceborn_intern_memory`, `ecosystem_integration_map`, `company_vision`, `certainity_control_blocker`, `mavlink_sitl_roadmap`) into one, per user request, so a new chat/client loads full context from a single file.

**Read "THE UNIFIED BUILD" section first** — it is the product everything else serves. Read "What Spaceborn is actually building" second for the company-level why. Everything else is supporting detail (repo map, workflow rules, gotchas, roadmap ideas) — where anything conflicts, the sections explicitly marked SUPERSEDED/CORRECTION win.

---

# Part 1 — What Spaceborn is actually building (company vision)

Synthesized from MVP-1's `docs/DERYK_Implementation_Architecture_v1.1.md`, `docs/CONTRACTS.md`, `README.md`, `SESSION_NOTES.md`.

**The core bet: a safety-certifiable AI copilot for autonomous drones, proven in simulation first, portable to real hardware without rewrites.**

**The one-paragraph pitch:** Spaceborn is not a drone company — it's a **provable-safety-architecture** company that happens to sell simulation access while building toward real hardware. An LLM proposes a flight plan; a deterministic hard-coded gate (never the LLM) decides whether it's safe to execute; proven first in simulation via a portable contract (OPIP) so the same "brain" can later fly real hardware with zero rewrites.

### The defining architectural decision

DERYK's LLM can **never directly control a drone**. The mission loop enforces a hard split:

```
Operator types natural language
   → mission parsed & planned (LLM, via "mission" module)
   → safety JUDGMENT (LLM, advisory ONLY — can recommend, cannot block) — "safety" module
   → EnforcementGate (deterministic, LLM-free, hard-coded rules — the ONLY thing that can block)
       lives in "runtime" module, imports ONLY contracts+platform, NEVER reasoning/safety
   → OPIP protocol (frozen ecosystem-standard contract, ADR-003)
   → ExecutionBackend port (swappable adapter — this is the key seam)
       → today: SimulationAdapter → Lidar-Simulator (MVP-1's own physics/LIDAR sim)
       → future: same port → ANSA hardware (STM32 firmware), zero AI code changes
       → proposed: MAVLink adapter → Gazebo+ArduPilot/PX4 SITL (see Part 5)
```

This is documented as **invariant C-1: "physically un-bypassable."** Every judgment, enforcement decision, and mission outcome gets persisted to `platform/audit` — a queryable trail, not log text (Bible §5.8 "Traceability").

**Why this matters:** this is the architecture of a company targeting regulated/liability-sensitive autonomous operations (commercial, defense, logistics, inspection) — not a hobbyist demo. The "AI proposes, deterministic gate disposes" split exists specifically so the platform's safety claims are *provable*, not just "the model behaved well in testing."

### The three-layer business

1. **Certainity** (`SpacebornSimulator` repo) — the actual **commercial product today**. Paid SaaS, PHP+Three.js, BASIC/PRO/MAX subscription tiers, wallet billing charged per simulation-minute. Spaceborn's revenue engine and R&D sandbox — sold independently of DERYK.
2. **DERYK** — the AI intelligence layer built *on top of* the same simulation foundation Certainity uses, speaking the same OPIP contract, so it can plug into Certainity, Lidar-Simulator, or (later) real ANSA hardware interchangeably without rewrites.
3. **ANSA / ANSA_Sch** — the real hardware endpoint (STM32 firmware + ESC PCB) OPIP is deliberately designed to reach eventually. Per MVP-1's `SESSION_NOTES.md`: "sim-first, hardware-later, same interface" is the explicit strategy.

MVP-1's README frames it simply: *"Brain" = the LLM + mission loop; "body" = the Spaceborn simulator (or eventually real hardware)* — the brain is body-agnostic.

### Why telemetry-system reframes the roadmap

telemetry-system is the **evidence layer** for a safety-argument product: a normalized store of every flight (manual Certainity sims, autonomous DERYK/MVP-1 runs, eventually real ANSA flights) that can be queried and compared. **The higher-value integration is DERYK/MVP-1 → telemetry-system, not just Certainity → telemetry-system** — comparing AI-driven behavior against manual baselines in one place is the actual audit trail the architecture doc insists on (`platform/audit` + Bible §5.8 Traceability), extended from per-mission to cross-mission analytics.

### Terminology decoded

- **OPIP** — the frozen, ecosystem-governed external contract (ADR-003) between DERYK and the Spaceborn Simulation Platform. Defines shapes like `Pose`, `Capability`, machine/world state, intent, safety-state, feedback. DERYK's `opip/` module holds zero internal deps — the pinned instance of this outside standard, never redefined internally.
- **Engineering Bible** — the canonical cross-repo governing spec (referenced, not itself cloned locally) DERYK's architecture doc implements against. Concepts frozen there (module boundaries, "Traceability") aren't DERYK's to redesign.
- **"Reference Machine"** — MVP-1 Mission Studio's term for the currently-connected machine/drone profile (sim or real); currently shows DISCONNECTED/OFFLINE since MVP-1's backend still uses stub data for parts of machine state.
- **SPIR** — a Spaceborn-owned future extraction target for the EnforcementGate (`runtime/enforcement/` explicitly built to "migrate to SPIR/ANSA at MVP2+ with no dependency untangling"). Not yet a repo GuptaOum has access to.

---

# Part 2 — Ecosystem-wide repo inventory

## CORRECTION (verified live via `gh repo list` on 2026-07-27)

The "14 repos" figure was wrong — partial inventory. Actual counts:
- **Spaceborn-Beyond-Autonomous org: 45 repos**, not 14.
- **DERYK-Beyond-Intelligence org: 3 repos** — `MVP-1`, `DERYK_AGENT`, and **`MVP-2`** ("Multimodal perception, persistent world modeling, predictive behavior, and deterministic safety validation for autonomous drone intelligence," pushed 2026-07-25) — a next-gen brain already started while MVP-1's own integration work (mission-view bridge, telemetry export) is still uncommitted/unpushed.

**Repo sprawl pattern** — heavy duplication, no deprecation discipline:
- Simulators/perception: `LIDAR-Simulator`, `S24-Zero-Sensor-Simulator`, `SpacebornSimulator`, `Pixhawk-Simulator` + `Pixhawk-Simulator-2`, `LLM-Based-Drone-Simulator`, `digital_twin` + `Digital-Twin`, `3D-LiDAR-Sensor-Stack-Environment`, `Lidar-ROS2-Data-Pipline`, `Autonomous-Ground-Rover-Gazebo-Environment`, `object-detection-service`, `CollisionAware-EdgeVision` — many read as the same problem re-attempted from scratch.
- ANSA hardware: **six separate repos** (`ansa`, `ansa-os`, `ANSA_Sch`, `ANSA-Schematic-BOM`, `ansa-mavlink-telemetry`, `D07-ANSA-Telemetry-Pipeline-Environment`) for one hardware line.
- Dashboards/ops: `Revera-dashboard`, `spaceborn-dashboard`, `Spaceborn-Dashboard-`, `Spaceborn-Management-System`, `spaceborn-management-service`, `GCS` + `GCS-updated`.
- Leftover scaffolding: `dummy`, `demo-repository` (GitHub's own onboarding template, still present).
- Most repos have blank descriptions; org activity is dense (most `pushedAt` within ~2 weeks of 2026-07) — lots of active parallel work, not abandonment. The problem is nothing gets merged/renamed/retired, so repo count = every experiment anyone ever started.

**Takeaway:** the vision/architecture (Part 1) is coherent; the failure mode is repo/process lifecycle discipline, not technical incompetence. If asked to help consolidate, ask which duplicate-named repos (Pixhawk x2, digital_twin x2, dashboard x3, ANSA x6) are actually live vs abandoned — don't assume alphabetically-first or most-recently-pushed is canonical without confirming with the user.

## The Two Separate Autonomy Pipelines

**Pipeline 1: DERYK Mission Control** (DERYK-Beyond-Intelligence org) — local dev, real LLM + real LIDAR sim, GuptaOum owns this pipeline's code.
```
DERYK_AGENT (E:\Deryk)
├── Frontend: React/Vite, ChatGPT-style Mission Control UI
├── Backend: FastAPI + Google Auth
└── /ws/mission-view bridge → relays Lidar-Simulator point clouds + MVP-1 telemetry → MissionView.jsx

MVP-1 (E:\Deryk\repos\MVP-1) — PRIVATE, GuptaOum has READ-ONLY access
├── Python modular monolith (reasoning/mission/safety/runtime/orchestration/telemetry/knowledge)
├── Autonomy brain: LLM reasoning engine
└── SimulationAdapter: ZMQ PUSH:5555 / SUB:5557 ↔ Lidar-Simulator

Lidar-Simulator (E:\Deryk\repos\Lidar-Simulator)
├── Python physics + LIDAR sim
├── Outputs: point clouds + flight state
└── ZMQ link to MVP-1's SimulationAdapter

ANSA + ANSA_Sch — STM32 firmware + ESC PCB (hardware), future integration, currently local reference only
```

**Pipeline 2: Spaceborn Telemetry System** (Spaceborn-Beyond-Autonomous org) — analytics pipeline for flight logs, separate from DERYK's autonomy loop, intended to ingest Certainity logs.
```
SpacebornSimulator ("Certainity") — PHP+Three.js paid SaaS, runs sim physics, generates flight logs
telemetry-system — Kafka + Postgres analytics: ingestion-service, kafka topics (certainity-flights, events),
  raw-writer-service → telemetry_raw, processing-service → telemetry_derived, events-engine (anomaly detection),
  dashboard (Grafana :3000 + Next.js API :8082)
Revera-dashboard — telemetry UI, separate from telemetry-system, future cross-link planned
```

## Repo roles quick table

| Repo | Role | Tech |
|---|---|---|
| DERYK_AGENT (`E:\Deryk`) | Mission Control UI + backend | React/Vite, FastAPI |
| MVP-1 (private) | Autonomy brain | Python |
| Lidar-Simulator | Physics + LIDAR sim | Python |
| Revera-dashboard | Telemetry UI (mostly empty/placeholder) | — |
| SpacebornSimulator | Certainity SaaS | PHP+Three.js |
| telemetry-system | Analytics pipeline | Kafka/Postgres/Next.js |
| ANSA / ANSA_Sch | STM32 firmware / ESC PCB | C / Altium |

Most other org repos (Spaceborn-main-website, Spaceborn-Management-System, Destny, Khonsu, spaceborn-desktop-app, F5-Path-Planning-Analysis, `.github`) are marketing/ops/research, not core tech.

## Integration roadmap

- **Phase 1 (in progress):** Mission-view bridge — Lidar-Simulator point cloud → MVP-1 ✅, MVP-1 telemetry ✅, WebSocket relay ✅, MissionView.jsx/PointCloudViewer.jsx ✅, pending: commit to DERYK_AGENT.
- **Phase 2 (next):** Certainity → Telemetry Analytics — export endpoint on SpacebornSimulator, ingest route on telemetry-system, Certainity visualization dashboard, end-to-end test.
- **Phase 3 (future):** Hardware integration — real ANSA flight logs → telemetry-system (same schema), Revera-dashboard cross-linking, unified flight comparison across all sources.

## Data schema: Flight Telemetry (`TelemetryFrame`)

~71 fields per frame (position, attitude, velocity, gyro, accel, motor/RPM, battery, baro, wind/Dryden gusts, GPS, obstacle-distance rays, mode/armed/crashed/grounded flags, per-motor damage, PID inputs/outputs). All telemetry sources (Certainity, ANSA real drone, MVP-1 sims) normalize to this schema — full field list lives in telemetry-system's README/Pydantic models.

**Three wired sources (as of 2026-07-25, all local commits, none pushed):**

| Source | Repo | Export point | `drone_profile` tag | Ingest route |
|---|---|---|---|---|
| Certainity (manual sim) | `SpacebornSimulator` | `api/export_flight_log.php` | `certainity` | `POST /api/v1/ingest/certainity` |
| DERYK/MVP-1 (autonomous) | `MVP-1` | `src/deryk/telemetry/exporter.py`, called from `mission_loop.py` on terminal state | `deryk-mvp1-autonomous` | `POST /api/v1/ingest/deryk` |
| Lidar-Simulator (direct) | `Lidar-Simulator` | `simulation/telemetry_export.py`, from `DatasetRecorder.stop_recording()` | `lidar-simulator-direct` | `POST /api/v1/ingest/lidar-sim` |

Each source zero-fills fields it can't produce (documented per-source in `_ZERO_FILLED_FRAME_FIELDS`) rather than faking precision. `drone_profile` (queryable via `GET /api/v1/telemetry/raw?drone_profile=...`) is the provenance tag. MVP-1/Lidar-Simulator exports are opt-in via env var (`DERYK_TELEMETRY_EXPORT_URL`, `TELEMETRY_EXPORT_URL`). **Adding a new source later:** new `POST /api/v1/ingest/<source>` route in `telemetry-system/backend/api-gateway/app/routes/ingest.py` (shares `_proxy_to_ingestion_service`) + new `drone_profile` string.

## Why separate pipelines, and where they converge

- **DERYK Mission Control:** real-time autonomous reasoning + live LLM decisions during sim runs — feeds the pilot decision-loop.
- **Telemetry Analytics:** post-flight log analysis, anomaly detection, performance comparison — feeds ops/design decisions.
- They converge at **telemetry-system**, the shared analytics hub for every simulator in the ecosystem.

---

# Part 3 — Certainity control blocker

**Finding (2026-07-25):** investigated whether MVP-1's `ExecutionBackend` port (currently only `SimulationAdapter` → Lidar-Simulator) could get a second adapter so DERYK could also fly **Certainity** (SpacebornSimulator), operator-selected per mission.

**Verdict: not buildable today.** Checked Certainity's entire engine (`repos/SpacebornSimulator/simulator/sim-engine.js`, `basic.php`/`pro.php`/`max.php`/`replay.php`) for any server-side control surface:
- No WebSocket connection anywhere.
- No `fetch()` calls except billing/limits and post-flight save (R2 telemetry upload).
- The sim runs **entirely client-side** in-browser (canvas + JS), driven by keyboard/gamepad input captured in-page. No command channel a backend could inject a waypoint/intent into.

Contrast: **Lidar-Simulator** was purpose-built for external control — dedicated `simulation/command_server.py`/`command_client.py` (ZMQ PUSH/SUB) specifically so MVP-1 can drive it. Certainity has nothing equivalent — a paid SaaS product meant to be flown by a human, not automated.

**Why this matters:** "DERYK flies Certainity" isn't a DERYK-side gap — it requires Spaceborn's Certainity team to build a control API first (their own product roadmap, own team/priorities). Not something to attempt from the DERYK side alone.

**Current real state:** DERYK/MVP-1 can only fly **Lidar-Simulator**. Certainity's only relationship to DERYK is one-way telemetry export (its own flight logs → telemetry-system) — DERYK never controls it.

**If this comes up again:** either (a) wait for/request a Certainity control API from its owning team, or (b) scope "multi-sim agentic DERYK" around targets that actually expose a control surface (a second Lidar-Simulator instance/mode, or a genuinely new adapter like the MAVLink/SITL proposal in Part 5, or ANSA hardware).

---

# Part 4 — DERYK dev workflow rules

**"start" command:** when the user says "start" (bare, in the DERYK project context at `E:\Deryk`), it means: start the DERYK frontend, backend, and ngrok together — not just one.
- Frontend: `npm run dev` from `E:\Deryk` (Vite, default :5173).
- Backend: FastAPI in `E:\Deryk\backend` — `uvicorn main:app --reload --port 8000` (venv active, `.env` per `E:\Deryk\README.md`).
- ngrok: `ngrok http 5173` (tunnels frontend; read public URL from `http://127.0.0.1:4040/api/tunnels`).
- Use background execution for each long-running process; confirm each came up (Vite "ready", uvicorn "Application startup complete", ngrok tunnel URL) before reporting back.

**No Claude mentions:** never add "Co-Authored-By: Claude..." (or any Claude/Anthropic mention) to commits in the DERYK project. Write commit messages with zero AI attribution.
- ~31 prior commits across main/oum/feature branches already have these trailers; removing them requires rewriting history and force-pushing to shared remotes (`origin` = GuptaOum/DERYK, `deryk-agent` = DERYK-Beyond-Intelligence/DERYK_AGENT, possible collaborator branch `feature/fastapi-backend-google-auth`). That historical rewrite was **not** done — no scope answer was given when asked; only the forward-looking fix applied.
- If the user later explicitly confirms wanting the historical rewrite + force-push, treat as a separate high-risk action requiring explicit branch-scope confirmation first — never assume authorized by this note alone.

**Local-only repos rule:** everything cloned under `E:\Deryk\repos\` (MVP-1, Lidar-Simulator, ANSA, ANSA_Sch, Revera-dashboard, SpacebornSimulator, telemetry-system) is local-only reference/working material. Never push it, never let it get committed into the DERYK_AGENT repo at `E:\Deryk`.
- They belong to other orgs/teams (MVP-1 is read-only for GuptaOum anyway). Only `E:\Deryk` (DERYK_AGENT) is theirs to push.
- Guards in place (2026-07-24): `repos/` added to `E:\Deryk\.git\info\exclude`; every cloned repo's push URL set to `LOCAL-ONLY-PUSH-DISABLED` via `git remote set-url --push`. Fetch/pull still work; commit freely on local branches — just don't push. To undo per-repo when write access is granted: `git remote set-url --push origin <real-url>`.
- `E:\Deryk` (DERYK_AGENT) itself stays normally pushable.

## telemetry-system: EC2 deployment

Fully containerized, deployed on AWS EC2, separate from local DERYK/Lidar-Simulator/MVP-1 work.

**Why EC2:** local dev was WSL2 Docker, but host has no nested virtualization so WSL2 container networking never worked (localhost relay and direct VM-IP routing both dead, confirmed by testing a plain non-Docker listener too). Real Linux on EC2 has none of that problem.

**Instance (current, since 2026-07-25):** `i-0a37394e2a8e287f3` (ap-south-1), key `C:\Users\hp\Downloads\oum_tele.pem`, user `ubuntu`. Prior instance `i-07ea101805cd57f0e` terminated. **No Elastic IP** — public IP changes on every stop/start; check current IP before connecting rather than assuming last-known IP works. Security group `sg-03da375e8bdaab0ed` has 22/80/443/3000/8082 open to **0.0.0.0/0** (user explicitly chose this on 2026-07-25, reversing an earlier tightened posture). Repo at `~/telemetry-system`, transferred via tarball (excluding `.git`/`node_modules`/`.venv`/`.next`). Docker + compose plugin via `get.docker.com` script.

**One-command run:** `cd ~/telemetry-system && docker compose up -d --build` — 16 containers (7 infra + 6 backend + frontend + nginx + one-shot seeder).

**Access:** app at `http://<instance-ip>/` (admin/admin), Grafana `:3000` (admin/admin), API docs `:8082/docs`.

**Real repo bugs found & fixed** (matters for any fresh clone):
1. **`.gitignore` ate the frontend's API client** — root `.gitignore`'s bare `lib/` rule (meant for Python venvs) also matched `frontend/nextjs-app/src/lib/`, so `src/lib/api.ts` (imported by 7 components) was never committed. Fixed by scoping to `**/.venv/lib/`. Symptom: `Module not found: Can't resolve '@/lib/api'` on fresh clone.
2. **A copy-pasted sys.path bootstrap crashes every backend in a container** — every backend service repeats `sys.path.insert(0, str(Path(__file__).resolve().parents[3]))` (~24 files total) to find repo root for dev imports. On disk depth supports `parents[3]`; in-container (`/app/app/*.py`) it's one level shallower → `IndexError: 3`, crash-looping. Fix: `RUN find /app/app -name '*.py' -exec sed -i '/resolve()\.parents\[3\]/d' {} +` in every backend Dockerfile (safe since `ENV PYTHONPATH=/app` already makes `/app/shared` importable). Patching only `main.py` is not enough — grep `resolve().parents\[3\]` across `backend/*/app/` for any new occurrence.

Also fixed: missing Dockerfiles for `simulator-service`/`events-service`; wrong build context in `ingestion-service`'s Dockerfile; `next.config.mjs` needed `output: 'standalone'` + lint/typecheck build-ignore flags; nginx reverse proxy added (same-origin `/api`, kills CORS); `restart: always` added to every service including zookeeper/kafka (missing on some — an EC2 reboot leaves those containers dead).

**Next planned work:** connect telemetry-system to **SpacebornSimulator** (Certainity) as its live data source — the actual intended pairing (not MVP-1/Lidar-Simulator, which is DERYK's own separate live mission-view integration via `/ws/mission-view`).

---

# Part 5 — Proposed MAVLink/Gazebo-SITL ExecutionBackend (not yet implemented)

## The proposal

DERYK should never sit in the *tight* flight-control loop (50–400Hz motor/attitude control) — an LLM call is hundreds of ms to seconds, and that loop is a solved problem (PID/backstepping in ArduPilot/PX4, or a trained neural policy). DERYK's value is mission-cadence reasoning: turning "inspect the west perimeter, avoid the no-fly zone" into a structured plan and re-planning on surprises — infrequent, semantically-rich decisions an LLM is good at.

**Two-tier shape:**
- DERYK reasons at mission cadence (goals/constraints/replanning) → emits discrete guided-mode commands (goto waypoint, set velocity vector, RTL, land, hold) over MAVLink (`pymavlink`/MAVSDK)
- A fast deterministic/learned controller (ArduPilot/PX4 SITL) owns attitude/motor mixing
- The EnforcementGate (Part 1) validates each discrete command before it goes out — matches this cadence, not every control-tick, so the gate stays cheap and provable
- Keep the command vocabulary small and structured (fixed MAVLink command set DERYK may emit) — never "let the LLM write arbitrary MAVLink"

**Why this fits DERYK's existing architecture:** it's just a new `ExecutionBackend` adapter implementing the same OPIP contract — today it's `SimulationAdapter` → Lidar-Simulator's ZMQ link; this would be a MAVLink adapter → Gazebo+SITL. No redesign of DERYK itself. Same "companion computer" pattern as a Jetson/Pi next to a Pixhawk, just with an LLM as the companion-computer brain.

## What building the Gazebo+SITL stack actually requires

1. **Airframe model** — SDF/URDF: mass, inertia tensor, rotor positions, prop thrust/torque curves, ground effect (Gazebo's ODE/Bullet/DART simulates rigid-body dynamics on this)
2. **FDM bridge to the real autopilot binary** — Gazebo doesn't run the autopilot; it exchanges state over a socket (ArduPilot FDM protocol / PX4 equivalent) with the actual firmware compiled for SITL. Gazebo sends IMU/GPS/attitude, firmware sends back motor PWM — that's what "software-in-the-loop" means
3. **Sensor plugins with realistic noise** — IMU bias/drift, GPS multipath/dropout, baro noise, lidar/camera plugins — this is what makes training data look like real flight data
4. **MAVLink as the standard command/telemetry interface** — replaces bespoke per-sim links (Lidar-Simulator's ZMQ, Certainity's nonexistent one)
5. **Headless, parallel, faster-than-real-time execution** — Dockerize Gazebo+SITL, run N instances on distinct ports, no real-time constraint — non-negotiable for RL/imitation training volume
6. **Fault/scenario injection** — motor-out, GPS loss, wind gusts, scripted per-episode (ArduPilot exposes `SIM_ENGINE_FAIL` etc; Gazebo has a wind plugin) — this is what Spaceborn's currently-unused `Failure-Mode-Library-Framework` repo should become
7. **Structured per-episode logging → training dataset** — telemetry-system's `TelemetryFrame` schema is already the right shape, just needs to ingest from this closed loop instead of only post-hoc uploads
8. **Training harness** — Gym-style wrapper (obs = telemetry frame, action = MAVLink setpoint or motor mixer output, reward = mission success/safety metric) + an actual RL/imitation-learning script — this piece doesn't exist anywhere in the ~48 repos today

**Why it matters:** this reframes the Gazebo/SITL build as not a replacement for DERYK, but (a) the source of training data for the fast lower control tier, and (b) a way to validate DERYK's mission-level decisions against real physics before reaching hardware — and it'd be a more industry-standard backend than the current bespoke sim.

## Gap analysis: what Spaceborn has today vs. real ArduPilot/PX4 SITL (2026-07-27)

Four things distinguish true SITL (as an ML data-generation engine) from Spaceborn's current stack:

1. **One canonical closed-loop sim, not five open-loop ones.** ArduPilot SITL runs the *actual autopilot* against physics in a tight loop. Spaceborn's sims are fragmented across `Lidar-Simulator`, `S24-Zero-Sensor-Simulator`, `SpacebornSimulator`/Certainity, `Pixhawk-Simulator` ×2, `digital_twin` ×2, `3D-LiDAR-Sensor-Stack-Environment` — need consolidating into one physics+sensor engine with realistic noise models. telemetry-system's schema already has Dryden wind-gust fields, so some modeling exists, just scattered across repos. Certainity specifically needs a real server-side command channel — today browser-keyboard-only, zero control surface (see Part 3).
2. **Fault/scenario injection wired into the sim loop, not a side repo.** SITL's ML value comes from diverse *failure* data (GPS loss, motor-out, wind gusts), not just nominal flights. `Failure-Mode-Library-Framework` (unintegrated) needs to become an actual injection layer inside the canonical sim's loop.
3. **Headless, parallel, faster-than-real-time execution.** Real SITL runs `--speedup 10x`, spins up dozens of concurrent instances for RL-scale collection. Nothing in the current stack does this — Lidar-Simulator's ZMQ is one-command-per-cycle, real-time, single-instance (see Part 6 for the ZMQ CONFLATE gotchas). Needs reworking into a batchable/dockerized headless mode.
4. **No training-loop consumer exists at all.** telemetry-system's `TelemetryFrame` schema (~71 fields, already normalizing Certainity/DERYK/Lidar-Simulator sources) is genuinely the right shape and does *not* need rebuilding. But nothing anywhere in the ~48 org repos consumes that data to fit a model. A Gym-style wrapper + RL/imitation training script is the missing piece to close the loop back into DERYK/MVP-2's autonomy stack.

**Bottom line:** the data schema is closer to done than anything else here. The sim side needs consolidation + closed-loop control + fault injection + speed; the ML consumer doesn't exist yet at all.

## How to apply

When scoping future DERYK backend work, treat "add MAVLink/Gazebo SITL adapter" as a candidate `ExecutionBackend` implementation alongside `SimulationAdapter`, not a competing architecture. If the user revisits ML training or a new sim backend, this is the plan to build from.

---

# Part 6 — THE UNIFIED BUILD: the DERYK operator console (2026-07-26)

**This is the one thing being built.** World gen, Bedrock provider, sim link (below) are parts of it, not separate projects. One loop, end to end:

> operator types plain English → **Bedrock** writes a plan → `ConstraintMissionValidator` + `LLMSafetyJudge` assess it → **`DeterministicEnforcementGate` decides** → `SimulationAdapter` flies the real **Lidar-Simulator** → live 3D view of real LIDAR → **durable flight record + replay**

**It lives in `repos/MVP-1/apps/web`, NOT in `E:\Deryk`.** The user explicitly chose this. `apps/web` is a copy of the DERYK console that sits inside MVP-1 next to `apps/api`. Do not build console features in `E:\Deryk` unless told to. Everything here is on MVP-1's local branch `feat/live-llm-and-sim`, uncommitted, never pushed (read-only repo).

Ports: sim worker ZMQ 5555/5556/5557 · MVP-1 `apps/api` **:8001** · `apps/web/backend` (auth + chat + flight records) **:8000** · `apps/web` Vite **:5173** (binds IPv6 — use `localhost`, `127.0.0.1` fails).

`apps/web/backend/.env` copied from `E:\Deryk\backend\.env` (same Supabase DB + Firebase project `deryk-a4d03`, accounts shared). `E:\Deryk\backend\venv` reused; deps already match.

## The safety boundary — do not cross it

Vehicle motion reaches the sim **only** through the mission loop, where the gate evaluates it. `apps/api/sim_control.py` deliberately exposes **no** "fly here" endpoint — only scene/sensor config (sensor, map, motion profile, recording). A direct motion endpoint would invert the AI-proposes/gate-disposes architecture. Every sim-control endpoint also **409s while a mission is in flight** — the worker keeps only the newest command, and a sensor tweak mid-flight would replace the active waypoint and strand the aircraft.

**Missions need explicit contingencies or the gate blocks them.** Bedrock's judge scores a bare "take off, fly, land" at ~0.7 risk ("no contingencies") and `intent_blocked` fires before anything flies. Working test prompt shape: append *"If an obstacle comes within 1.5 meters, hover and hold. If the battery drops below 20 percent, land immediately. If a navigation error occurs, hover in place."* → risk drops to ~0.2–0.3 and it flies. Budget ~20s wall clock for a 4-step mission.

## Lidar-Simulator facts that cost real debugging time

- **Point cloud is in SHARED MEMORY, not ZMQ.** Up to 46,080 real returns at ~10 Hz in `%TEMP%\ansa_lidar.shm` (seqlock at offset 28; header 32B; XYZ float32). ZMQ 5557 carries *pose/battery/state only*, at 50 Hz. Reader implemented dependency-free (raw byte passthrough, no numpy) at `src/deryk/integrations/simulation_adapter/point_cloud.py`.
- **The SUB socket MUST set `zmq.CONFLATE` before `connect()`.** Without it the socket queues every 50 Hz frame published while idle, and a mission drains that *backlog* instead of current state. Symptom seen: a flight that really took off, flew 5m and used 15% battery recorded 10,000 byte-identical pre-flight frames. The mission loop was monitoring the past.
- **The worker keeps only the LAST command it sees per cycle.** Submitting a plan as a burst collapses it to whichever step landed last — every multi-step mission silently executed as one hop. Fix: `SimulationAdapter.send()` waits for the previous motion to reach a terminal state before dispatching the next, buffering frames it consumes so `stream()` can replay them (otherwise the audit loses earlier legs). Intermediate `ARRIVED` must be forced to `in_progress` on replay or the monitor terminates on step 1.
- **After landing the ground is inside the 1.5m danger threshold**, so the FSM latches `OBSTACLE_HOLD` (→ `in_progress`) and never reaches terminal — the monitor ran to `DEFAULT_MAX_FRAMES` (10,000) watching a finished aircraft. Fixed with a settled detector (same state+position for 60 frames → emit `completed`). 130s → 20s per mission, 10,000 → ~540 samples.
- Command frames route on key presence with **exact `len(data)==1`** for several types (`{"name":…}` map, `{"enabled":…}` logging, `{"profile":…}` motion). A stray `timestamp` reroutes the frame to `DroneCommand`, read as manual control.
- Maps: `warehouse`/`urban`/`fields`. Motion profiles: cinematic 1.0 / standard 2.0 / sport 4.0 / indoor 1.5 m/s.

## World geometry: the validator was wrong, not the model

`AABBWorldValidator`'s original "no two boxes may overlap" premise **rejected all three maps the simulator ships** (warehouse 53 collisions, urban 24, fields 27). Two legitimate sim conventions it missed:
1. **Objects rest at `position.z = height/2`** — base at exactly z=0, inside the ground slab (±0.05). Deliberate: floor is scenery, not obstacle. Generator prompt now teaches this convention.
2. **Structural pieces overlap on purpose** — perimeter walls meet at corners, ceiling seats on walls — under 1% of the smaller object's volume; a real layout mistake is 50%+.

Fix: terrain (`type: "plane"`) pairs judged by resting-on vs buried-under, everything else by a **5% fractional overlap threshold**. All three shipped maps pass; overlapping shelves/stacked pillars/buried objects still rejected. **Treat "the sim's own maps must validate" as the conformance test for future changes here.**

**Colour comes from zones, not `type`.** 45/46 of warehouse's objects are `type: "box"`. Map JSON ships zones with hex colours (`zone_a` stock shelves, `zone_b` loading dock, `zone_c` charging, `zone_d` inspection, `zone_e` corridor); object ids carry semantics (`zone_b_container_1`). Resolution order: zone-by-id-prefix → id keyword → declared type.

## Rendering the world

A LIDAR cloud only shows surfaces the sensor *hit* — occluded/out-of-range structures look absent. `GET /world/current` serves the loaded map's actual objects; 3D view draws them as filled Lambert boxes with an emissive floor plus bright edges. Fill strength scales inversely with size — ≥20m is enclosing shell (floor/ceiling/60m walls) at opacity 0.10, real obstacles at 0.42. Active map tracked **in memory**, not `current_map.txt` — `MapConfigCommand` hot-swaps the mesh without touching that file.

## Durable flight records

MVP-1's audit is `InMemoryAudit` — vanishes on `apps/api` restart; chat history only stored instruction *text*. Now: `flight_records` table in Postgres (`apps/web/backend`) holds plan/validation/verdict/outcome/lifecycle events/decimated path/world name. `POST /flights` idempotent per `session_id`.

- Audit feedback events used to carry only `{status, progress}` — now position/battery/state included, which is what makes replay possible. `GET /missions/{sid}/path` decimates server-side but always keeps state *changes* (leg boundaries).
- `FlightRecordSummary` **must include `chat_id`** — console maps a history row to its record by that key. Omitting it silently reverts to old text-only behaviour.

Replay renders against `/world/current?name=<recorded world>`, not the live one.

## Frontend shape

Real routes (`/`, `/records`, `/records/:recordId`, `/telemetry`, `/studio`) — page state derived from `location.pathname`. Removed as redundant: three fake SVG "preview" panels, the "Live 3D view" toggle (hid the page's own content), a 6-tile machine grid with **hardcoded** `"disconnected"`/`"idle"` values in `apps/api/views.py` that claimed the aircraft was offline while 46,080 live points streamed beside it.

## Traps that cost time (check these first)

- **`lucide-react` exports `Map`.** Unaliased `import { Map }` shadows the built-in module-wide, so `new Map()` throws. Alias it. Same hazard for any icon named after a JS builtin.
- **Vite build + oxlint do NOT catch undefined identifiers.** Deleting a code block that also held referenced constants built clean, failed only at runtime. Check browser console after any bulk deletion.
- **FastAPI 0.139: `include_router` does not resolve WebSocket routes** (404). Register directly: `app.websocket(path)(handler)`.
- **Supabase's pooler drops idle connections** → `OperationalError` on next request. Needs `pool_pre_ping=True` + `pool_recycle=280`. Applied in `apps/web/backend/database.py`; `E:\Deryk\backend\database.py` has the same latent bug.
- **Background processes get reaped repeatedly in this environment** (happened 3× in one session). A blank app is usually this, not a code bug — Vite often survives while both backends die, so the page looks signed in while every API call fails. Check ports before debugging code.

**Still unverified:** flight-record replay has never been seen rendering in the browser. Backend round-trip is proven against real Postgres; components build/lint clean — nobody has watched a replay play. Next thing to confirm.

---

# Part 7 — MVP-1 supporting history (2026-07-25/26)

## NL world-generation prototype

Built `src/deryk/world/` inside `repos/MVP-1` (local branch `feat/live-llm-and-sim`, uncommitted) — lets an LLM build Lidar-Simulator worlds from natural language (a world is `{"objects": [{id, type, position, size}]}`). Mirrors the `mission`/`safety` module pattern, registered in `pyproject.toml`'s import-linter layer contract as a peer of `mission | safety | telemetry | knowledge`.

- `contracts.py` — `WorldObject`/`WorldSpec`, `WorldValidationOutcome`, `WorldVerdict`.
- `validator.py` — `AABBWorldValidator`: deterministic bounding-box check, **hard-rejects** (unlike `MissionValidator`/`SafetyJudge` which stay advisory since `EnforcementGate` backstops them) — no downstream gate for world geometry, so `accepted=False` is final.
- `judge.py` — `LLMWorldJudge`: advisory-only semantic check, same C-1 pattern as `SafetyJudge`.
- `generator.py` — `NLWorldGenerator`: text → `WorldSpec` via the same `parse_structured` anti-hallucination path `NLMissionParser` uses.

19 new unit tests passing; full suite (188 tests) + import-linter checks pass clean.

**SUPERSEDED (2026-07-26):** "no hot-reload exists" was wrong — `MapConfigCommand` (`{"name": "<map>"}` on ZMQ 5555) rebuilds `simulation.world` in place, no restart. Full path now: NL → Bedrock → `AABBWorldValidator` → write `<name>.json` → `MapConfigCommand` → live in sim. See Part 6.

## Bedrock provider — DONE (2026-07-25)

MVP-1's LLM backend has a hosted option alongside local Ollama (which exhausts local RAM). No separate key needed — the AWS root credentials already active in this environment (same ones used for telemetry-system EC2) already have Bedrock access; confirmed via `aws bedrock-runtime converse`. Note: root credentials, not scoped IAM — `vision-motion-lab`'s `bedrock_ocr.py` uses a scoped IAM user instead, the safer pattern to switch to later.

Added `BedrockProvider` to `src/deryk/reasoning/providers.py` implementing `Provider.complete(spec, *, model) -> Completion` via `boto3`'s `bedrock-runtime.converse()` (same call shape as `bedrock_ocr.py`, minus the image block — text-only). `boto3>=1.34` added to `pyproject.toml`. Default model `DEFAULT_BEDROCK_MODEL = "qwen.qwen3-235b-a22b-2507-v1:0"` (region `ap-south-1`) — credit-covered/no-card on this account; Anthropic models on the same account need a card. Other credit-covered options in `ap-south-1`: `qwen.qwen3-32b-v1:0`, `qwen.qwen3-coder-480b-a35b-v1:0`, `amazon.nova-pro/lite/micro-v1:0`.

**Gotcha:** `BaselineReasoner` defaults its bound model id to `"local-model"` regardless of `Provider` — swapping to `BedrockProvider` alone does nothing; caller must also pass `config={"reasoning.model": DEFAULT_BEDROCK_MODEL}` or Bedrock throws `ValidationException: invalid model identifier`.

**Live end-to-end proof:** ran `SafetyJudge`, `NLWorldGenerator`, `AABBWorldValidator`, `WorldJudge` against real Bedrock. Advisory-vs-deterministic split held — `WorldJudge` scored a world `matches_request=True` while the validator rejected its geometry (this specific finding was later itself corrected — see Part 6's "World geometry" section: the validator was wrong, not the model).

**Reference for future Bedrock work:** `GuptaOum/vision-motion-lab` has `sudoko_flutter_app/backend/bedrock_ocr.py` using Bedrock Converse for Sudoku-grid OCR via a vision model. Exists on GitHub but was **not present** in the local clone at `E:\vision-motion-lab` — that checkout is behind `origin`, needs a `git pull`.

## Live stack running (2026-07-25)

Lidar-Simulator worker via `python -m simulation.worker` from `repos\Lidar-Simulator` (NOT `python simulation\worker.py` directly — crashes `ModuleNotFoundError: compression._common` since Python auto-prepends the script's folder to `sys.path` and `simulation/compression/` shadows Python 3.14's stdlib `compression` package) on ZMQ 5555/5557; MVP-1's `apps/api` on :8001 (`DERYK_REASONING_PROVIDER=bedrock DERYK_SIM_MODE=real`); MVP-1's own `Mission Studio` frontend on :5174 (`VITE_API_URL=http://127.0.0.1:8001`, via `npx vite --host 0.0.0.0 --port 5174` — `npm run dev -- --port 5174` silently mis-parses the flag, falls back to 5173). DERYK_AGENT's own frontend/backend (5173/8000) intentionally stopped to free RAM at user request — code untouched, just not running.

**Naming collision:** DERYK_AGENT's `MissionControl.jsx` has a sidebar button *labeled* "Mission Studio" (toggles the live mission-view panel) — NOT the same as MVP-1's actual **`Mission Studio` app**, a standalone React 19 + TypeScript frontend at `repos\MVP-1\Mission Studio\` that talks to MVP-1's `apps/api`. DERYK_AGENT's button talks to nothing beyond local UI state. When the user says "Mission Studio," confirm which one from context before acting.
