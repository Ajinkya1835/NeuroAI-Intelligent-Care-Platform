<div align="center">
  <img src="frontend/public/neuroai-logo.png" alt="NeuroAI Logo" width="120" />
  <h1>NeuroAI Intelligent Care Platform</h1>
  <p>
    <strong>Collaborative autism care, sensory episode tracking, daily routines, therapist coordination, guided parent learning, and privacy-first pattern insights.</strong>
  </p>
  <p>
    <img src="https://img.shields.io/badge/version-2.0.0-4f46e5?style=flat-square" alt="Version 2.0.0" />
    <img src="https://img.shields.io/badge/Backend-Express_4_%2B_MongoDB-059669?style=flat-square" alt="Backend Express + MongoDB" />
    <img src="https://img.shields.io/badge/Care_App-Next.js_14_%2B_React_18-0284c7?style=flat-square" alt="Care App Next.js 14" />
    <img src="https://img.shields.io/badge/Landing-Next.js_16_%2B_React_19-7c3aed?style=flat-square" alt="Landing Next.js 16" />
    <img src="https://img.shields.io/badge/CI-Backend_%7C_Care_App_%7C_Landing-16a34a?style=flat-square" alt="CI" />
  </p>
</div>

---

## Table of Contents

- [1. Platform Overview & Architecture](#1-platform-overview--architecture)
- [2. Visual Tour & Screenshots](#2-visual-tour--screenshots)
- [3. Repository Structure](#3-repository-structure)
- [4. How Everything Works](#4-how-everything-works)
  - [4.1 Authentication & Token Revocation](#41-authentication--token-revocation)
  - [4.2 Role-Based Access Control & Care Team Privacy](#42-role-based-access-control--care-team-privacy)
  - [4.3 Care Workflows (Episodes, Routines, Check-ins & SOS)](#43-care-workflows-episodes-routines-check-ins--sos)
  - [4.4 Pattern Engine, Charts & Visual Analytics](#44-pattern-engine-charts--visual-analytics)
  - [4.5 Optional AI Insights & "Ask NeuroAI" Assistant](#45-optional-ai-insights--ask-neuroai-assistant)
  - [4.6 Parent Course (Learn) & Printable Worksheets (Teach)](#46-parent-course-learn--printable-worksheets-teach)
  - [4.7 Therapist Caseload, Goals, Sessions & Home Practice](#47-therapist-caseload-goals-sessions--home-practice)
  - [4.8 Database Schema & GridFS Storage](#48-database-schema--gridfs-storage)
  - [4.9 Migrations & Safe Demo Seeding](#49-migrations--safe-demo-seeding)
- [5. Complete API Surface](#5-complete-api-surface)
- [6. How to Run the Project](#6-how-to-run-the-project)
  - [6.1 Prerequisites](#61-prerequisites)
  - [6.2 Environment Variables](#62-environment-variables)
  - [6.3 Installation & Startup](#63-installation--startup)
  - [6.4 Demo Accounts](#64-demo-accounts)
- [7. Testing, Linting, Typechecking & CI](#7-testing-linting-typechecking--ci)
- [8. Project Plans & Roadmap](#8-project-plans--roadmap)

---

## 1. Platform Overview & Architecture

**NeuroAI** connects **parents/caregivers** and **therapists** around a shared, timezone-aware care record for each child. Everything is built to answer three practical questions: *what happened, what helped, and what should we try next?*

```mermaid
flowchart TB
    subgraph Clients["Client Applications"]
        Web["Care App (Next.js 14 / React 18)\nhttp://localhost:3000"]
        Landing["Marketing & Product Tour (Next.js 16 / React 19)\nhttp://localhost:3001"]
    end

    subgraph Proxy["Next.js API Proxy & Auth"]
        Rewrite["/api/:path* Rewrite\nnext.config.js"]
        JWT["Bearer JWT (HS256)\nlocalStorage session"]
    end

    subgraph API["Backend API (Express 4 / Node.js)\nhttp://localhost:5000"]
        Limiter["Rate Limiters\nauthLimiter / apiLimiter / aiLimiter"]
        AuthMW["requireAuth + tokenVersion check\nrequireRole + loadChild()"]
        Routes["12 Domain Route Modules\nZod validation + createRouter()"]
        Engine["Services Layer\nbuildProfile() / analyze() / PDFKit"]
    end

    subgraph Storage["Data & Optional AI"]
        Mongo[("MongoDB\n20 Collections + _migrations")]
        GridFS[("GridFS Bucket: uploads\nWorksheet Photos & PDFs")]
        OR["Optional OpenRouter LLM\nOpt-in per child (Child.aiEnabled)"]
    end

    Web --> JWT --> Rewrite --> Limiter
    Web -.->|"Direct /api when NEXT_PUBLIC_API_URL set"| Limiter
    Landing -->|"Links to Care App"| Web
    Limiter --> AuthMW --> Routes --> Engine
    Engine --> Mongo
    Routes --> GridFS
    Engine -.->|"De-identified summary only when aiEnabled=true"| OR
```

### Key Design Principles

- **Timezone-accurate day keys**: All routines, check-ins, episode trends, and charts compute local calendar dates (`YYYY-MM-DD`) in the **child's IANA timezone** (via `backend/src/lib/dates.js`), never naive server UTC.
- **Strict care-team isolation**: Every child endpoint passes through `loadChild()` / `loadOwned()`. Unknown IDs and unauthorized IDs both return `404` so child IDs cannot be probed.
- **Zero-dependency accessible charts**: Custom SVG/HTML chart components (`ColumnChart`, `LineChart`, `HBarChart`, `HeatGrid`, `CalendarHeat`) with built-in accessible data-table fallbacks.
- **Works 100% offline from LLMs**: Pattern detection (`analyze()`), rule-based summaries, and common assistant Q&A run deterministically on the backend without requiring an external AI key.

---

## 2. Visual Tour & Screenshots

### Brand & Hero

| NeuroAI Brand Mark | Care Platform Overview |
| :---: | :---: |
| <img src="logo.jpeg" alt="NeuroAI Logo" width="220" /> | <img src="https://hebbkx1anhila5yf.public.blob.vercel-storage.com/hero-bg-PLFhh5y4c7DXk6IyUU6Ky218HQcGra.jpg" alt="Parent and child learning together" width="460" /> |

### Product Screens

| Parent Today Dashboard | Therapist Caseload Triage |
| :---: | :---: |
| ![NeuroAI Today Dashboard](https://hebbkx1anhila5yf.public.blob.vercel-storage.com/dashboard-kMyAcu15gWr2Yl9xrGybGhbfF12Beh.jpeg) | ![NeuroAI Therapist Caseload](https://hebbkx1anhila5yf.public.blob.vercel-storage.com/therapist-caseload-pwsaucswAtGX6bJ53GrYZnOyfTXdrp.jpeg) |
| **Daily snapshot**: Today's routines, sleep & mood check-in, recent episodes, open home practice, and rule-based findings. | **Prioritized caseload**: Children sorted by attention flags and 7-day episode activity, with adherence and goal progress. |

| Patterns & Trigger Analytics | Child Profile & Calm Plan |
| :---: | :---: |
| ![NeuroAI Patterns View](https://hebbkx1anhila5yf.public.blob.vercel-storage.com/patterns-p134H4S6hurCIYTgfD8sBvyKwMw24f.jpeg) | ![NeuroAI Child Profile](https://hebbkx1anhila5yf.public.blob.vercel-storage.com/child%20profile-4Q2ritpVfaM4jPlGcAQQMtCNwRaVyZ.jpeg) |
| **Multi-window charts**: Daily episodes, time-of-day heat grid, trigger recovery averages, and routine-vs-episode correlation. | **Shared profile**: Communication preferences, interests, sensory triggers, calming strategies, and SOS Calm Plan. |

| AI Insights & Privacy Controls | Guided Learning & Sensory Care |
| :---: | :---: |
| ![NeuroAI AI Insights](https://hebbkx1anhila5yf.public.blob.vercel-storage.com/AI%20insights-j0pgCs4UtO2hKjkOnaYAs8OuDtTBM5.jpeg) | ![Sensory Activity and Spectrum Learning](https://hebbkx1anhila5yf.public.blob.vercel-storage.com/therapist-parent-tablet-6frc3i3RslwkwCJPfEJVdyelv5lkOq.png) |
| **Transparent insights**: Rule-based findings, opt-in AI summaries, and "Ask NeuroAI" Q&A over the child's own records. | **Care team alignment**: Shared notes, clinical sessions, parent learning courses, and printable home worksheets. |

<details>
<summary>Additional Sensory & Curriculum Visuals</summary>

| Understanding Autism Course | Sensory Exploration | Calm Corner Support |
| :---: | :---: | :---: |
| <img src="frontend/public/learning/autism-spectrum.jpg" alt="Understanding Autism" width="260" /> | <img src="https://hebbkx1anhila5yf.public.blob.vercel-storage.com/sensory-activity-E20a8XysMJJzn2dozgCs7NdZuHT4fC.png" alt="Sensory Activity" width="260" /> | <img src="https://hebbkx1anhila5yf.public.blob.vercel-storage.com/calm-corner-75XTk9pKWBsgJMqaUYN4PlDWVGtFDN.png" alt="Calm Corner" width="260" /> |

</details>

---

## 3. Repository Structure

```text
NeuroAI-Intelligent-Care-Platform/
├── package.json                          # Monorepo orchestration (concurrently dev, test, lint, typecheck, build)
├── .github/workflows/ci.yml              # 3-job CI pipeline (Backend, Care App, Landing Site)
├── docs/                                 # Printable Module 2 & Module 3 curriculum PDFs
│   ├── NeuroAI_Module_2_Sensory_Learning_PDFs/
│   └── NeuroAI_Module_3_Sensory_Skills_PDFs/
│
├── backend/                              # Express 4 + Mongoose API (Port 5000)
│   ├── content/
│   │   ├── learning/                     # 3 parent course JSON modules
│   │   └── teaching/                     # 3 child worksheet JSON modules
│   ├── scripts/
│   │   ├── dev-db.js                     # Optional persistent local MongoDB (port 27018, stored in .dev-db/)
│   │   ├── build-teaching-content.js
│   │   └── rebalance-quiz-answers.js
│   ├── src/
│   │   ├── app.js                        # Express app factory (helmet, cors, rate limits, auth, 11 route modules)
│   │   ├── config.js                     # Environment validation (JWT, CORS, timezone, uploads, OpenRouter)
│   │   ├── db.js                         # Mongoose connection, index sync, GridFS "uploads" bucket helpers
│   │   ├── server.js                     # Startup: DB connect -> runMigrations() -> ensureIndexes() -> listen
│   │   ├── lib/                          # dates.js (tz math), http.js (Zod + createRouter), stats.js
│   │   ├── middleware/                   # auth.js, access.js (loadChild/loadOwned), errors.js, rateLimits.js
│   │   ├── migrations/                   # Idempotent runner + 001-v2-schema + 002-demo-data
│   │   ├── models/index.js               # 20 Mongoose schemas + CHILD_COLLECTIONS cascade list
│   │   ├── routes/                       # auth, children, episodes, routines, checkins, team, therapy,
│   │   │                                 # activities, insights, learning, teaching, misc
│   │   ├── seed/                         # cli.js + demo.js (non-destructive demo data)
│   │   └── services/                     # ai.js, assistant.js, childData.js, content.js, exports.js,
│   │                                     # goals.js, insights.js, notify.js, profile.js, routines.js, pdf/
│   └── tests/                            # node:test + supertest + mongodb-memory-server (23 tests)
│
├── frontend/                             # Care App - Next.js 14 App Router + Tailwind CSS (Port 3000)
│   ├── app/
│   │   ├── page.tsx                      # Root redirect (/login, /dashboard, or /caseload)
│   │   ├── (auth)/                       # login, signup, forgot-password, reset-password
│   │   ├── (app)/                        # Protected AppShell routes:
│   │   │   ├── dashboard/                # Parent/child Today overview
│   │   │   ├── caseload/                 # Therapist caseload prioritization
│   │   │   ├── episodes/                 # Episode log, filter, Before->During->After form, CSV export
│   │   │   ├── routines/                 # Weekly schedule grid, completion streaks, pause/resume
│   │   │   ├── checkins/                 # Daily sleep, mood, appetite & meds tracking
│   │   │   ├── patterns/                 # Multi-chart analytics (7 to 365 days)
│   │   │   ├── insights/                 # Findings, opt-in AI summary & Ask NeuroAI chat
│   │   │   ├── goals/                    # Therapist goals, progress reviews & milestones
│   │   │   ├── homework/                 # Therapist-assigned home practice & parent completion
│   │   │   ├── teach/                    # Printable PDF worksheets, rubric scoring & GridFS uploads
│   │   │   ├── activities/               # Fit-scored calming/developmental activities & planner
│   │   │   ├── learn/                    # Parent course modules, lessons & chapter quizzes
│   │   │   ├── sessions/                 # Clinical therapy session notes (with private notes)
│   │   │   ├── team/                     # Care team grants, shared/private notes & emergency contacts
│   │   │   ├── child/                    # Child profile, Calm Plan editor, AI consent, JSON export, delete
│   │   │   ├── children/new/             # Onboarding flow to add a child
│   │   │   ├── reports/                  # Activity timeline, PDF progress report, CSV & JSON exports
│   │   │   └── settings/                 # Profile/timezone, password change, sign-out-everywhere, delete account
│   │   └── schedule/[childId]/           # Distraction-free tablet/child visual schedule mode (with TTS)
│   ├── components/                       # Modular UI: care/, charts/, grow/, learn/, sessions/, shell/, team/, ui/, understand/
│   └── lib/                              # api.ts, auth.tsx, child.tsx, format.ts, hooks.ts, options.ts, types.ts
│
└── neuro-ai-landing-page-development/    # Marketing & Product Tour Site - Next.js 16 (Port 3001)
    ├── app/                              # Interactive tour, day timeline, feature showcase, evidence & FAQ
    └── components/                       # Tailwind v4 + shadcn/base-ui components
```

---

## 4. How Everything Works

### 4.1 Authentication & Token Revocation

- Passwords are hashed with `bcryptjs` (cost `11` in dev/prod, `4` in tests). Login uses a dummy hash comparison when an email does not exist to prevent timing-based user enumeration.
- Sessions use HS256-signed JWTs (`Authorization: Bearer <token>`; URL `?token=` parameters are rejected).
- Every JWT embeds `tv` (`user.tokenVersion`). Changing password, completing a password reset, or calling `POST /api/auth/logout-all` increments `tokenVersion` in MongoDB, immediately invalidating all existing tokens across devices.

```mermaid
sequenceDiagram
    actor User
    participant Web as Care App (Next.js)
    participant API as Express API
    participant DB as MongoDB

    User->>Web: Submit email + password (or Demo button)
    Web->>API: POST /api/auth/login
    API->>DB: User.findOne(email) + bcrypt.compare()
    DB-->>API: User document (role, timezone, tokenVersion)
    API-->>Web: 200 { token (sub, role, tv), user }
    Web->>Web: Save to localStorage ("neuroai.session")
    Web->>Web: Redirect via homeFor(role) -> /dashboard or /caseload

    Note over Web,API: Subsequent API requests
    Web->>API: GET /api/children (Authorization: Bearer token)
    API->>API: requireAuth verifies HS256 JWT + checks user.tokenVersion === payload.tv
    API-->>Web: 200 ChildSummary[] (or 401 -> onUnauthorized() clears session)
```

### 4.2 Role-Based Access Control & Care Team Privacy

| Capability | Parent (`owner`) | Therapist (`granted`) | Outsider |
| :--- | :---: | :---: | :---: |
| Create / edit / delete child profile & export full JSON | Yes | No (`403`) | No (`404`) |
| Toggle AI consent (`Child.aiEnabled`) & clear AI cache | Yes | No (`403`) | No (`404`) |
| Grant or revoke therapist access (`Child.grants`) | Yes | Can remove self only | No (`404`) |
| Create / edit / delete routines & log daily check-ins | Yes | Read-only | No (`404`) |
| Log episodes, calm plan, milestones, shared (`team`) notes | Yes | Yes | No (`404`) |
| Create / edit / delete goals & record goal reviews | No (`403`) | Yes | No (`404`) |
| Create therapy sessions & home practice assignments | No (`403`) | Yes | No (`404`) |
| Read / write `private` notes & session `privateNotes` | **Hidden** | Yes | No (`404`) |
| Parent Learning Course (`/api/learning/*`) | Own progress only | `403` | `401` |

### 4.3 Care Workflows (Episodes, Routines, Check-ins & SOS)

- **Episode Logger (`episodes.js` + `episode-form.tsx`)**: Captures timestamp, intensity (`1–5`), trigger, location, activity, sensory environment, sleep hours, hunger level, behaviors, duration, calming interventions, recovery minutes, and post-episode behavior. Parents receive a calm high-intensity notification trigger to therapists for intensity `>= 4`.
- **Routines (`routines.js` + `services/routines.js`)**: Routines specify days of the week (`0–6`), start time (`HH:MM`), visual steps, and supports. A unique `(routineId, date)` index in `RoutineLog` tracks `completed` / `skipped` / `pending` per local day, computing 7-day grids, streaks, adherence percentages, and "needs attention" alerts for repeatedly skipped routines.
- **Visual Schedule Mode (`/schedule/[childId]`)**: A distraction-free tablet interface for the child showing "Now" and "Next" steps with optional Web Speech API read-aloud (`speechSynthesis`).
- **Daily Check-ins (`checkins.js`)**: One record per child per local day capturing `sleepHours`, `sleepQuality`, `mood` (`1–5`), `appetite`, `medsTaken`, and `notes`.
- **SOS Sheet (`sos-sheet.tsx`)**: Always accessible from the top bar; surfaces the child's Calm Plan (`warningSigns`, `helps`, `avoid`, `steps`, `safePlace`) and one-tap `tel:` links for emergency/care contacts.

### 4.4 Pattern Engine, Charts & Visual Analytics

All analytics are computed server-side by `buildProfile()` (`backend/src/services/profile.js`) and `GET /api/children/:childId/patterns` (`backend/src/routes/insights.js`), then visualized in `frontend/components/charts/index.tsx`:

| Chart Component | Visualization | Data Powered |
| :--- | :--- | :--- |
| `ColumnChart` | Vertical bars with nice-tick Y axis | Daily episode counts, sleep hours, mood scores |
| `LineChart` | SVG polyline with hover/focus point tooltips | Weekly episode frequency & average intensity trends |
| `HBarChart` | Horizontal comparison bars with labels | Top triggers, calming strategy usage & recovery times |
| `HeatGrid` | 7 × 5 intensity matrix | Weekday (`Sun–Sat`) × Time of Day (`Morning`..`Night`) |
| `CalendarHeat` | Day-by-day calendar heatmap | Calm days & longest calm streak across 30–365 days |

#### Sample Pattern Correlation View (Rendered Concept)

```mermaid
xychart-beta
    title "Sample Weekly Episode Count vs. Routine Adherence (%)"
    x-axis ["Wk 1", "Wk 2", "Wk 3", "Wk 4", "Wk 5", "Wk 6"]
    y-axis "Count / Adherence %" 0 --> 100
    bar [60, 65, 72, 78, 85, 88]
    line [7, 6, 5, 4, 3, 2]
```

> *Above: As routine adherence (bars, %) rises, weekly sensory episodes (line) trend downward—matching NeuroAI's `routineLink` (`onTrack` >= 80% routines vs. `slipping`) and `sleepLink` (short nights below median sleep vs. other nights) calculations.*

### 4.5 Optional AI Insights & "Ask NeuroAI" Assistant

```mermaid
flowchart LR
    Logs["Episodes, Check-ins, Routines, Goals"] --> Profile["buildProfile(child, days=90)\nin child timezone"]
    Profile --> Rules["Deterministic analyze()\n11 pattern detectors"]
    Rules --> Gate{"ai.available() &&\nchild.aiEnabled?"}
    Gate -- "No (default)" --> RuleOut["ruleBasedSummary()\n+ Intent-matched Assistant"]
    Gate -- "Yes (parent opt-in)" --> Strip["promptFacts()\nStrips name, notes, contacts"]
    Strip --> OpenRouter["OpenRouter API\ndata_collection: deny"]
    OpenRouter --> Cache["AiInsight Cache\nKeyed by dataVersion"]
    OpenRouter -- "On error / timeout" --> RuleOut
```

- **Privacy enforcement (`backend/src/services/ai.js`)**: Nothing leaves the server unless `OPENROUTER_API_KEY` is configured **and** the parent explicitly enables `Child.aiEnabled`. Even then, `promptFacts()` excludes the child's name, free-text notes, worksheet photos, and contacts, and sends `provider: { data_collection: 'deny' }` by default.
- **Ask NeuroAI (`backend/src/services/assistant.js`)**: Common questions about triggers, timing, latest episode, routines, homework, therapist notes, goals, sleep, calming strategies, and app how-to are answered instantly from records via regex intent matching—working even offline.

### 4.6 Parent Course (Learn) & Printable Worksheets (Teach)

- **Learn (`backend/content/learning/`, `routes/learning.js`)**:
  - `understanding-autism` (*Understanding Autism*, 2 chapters)
  - `sensory-learning-and-exploration` (*Sensory Learning and Exploration*, 6 chapters)
  - `sensory-skills-and-communication` (*Sensory Skills and Communication*, 6 chapters)
  - Tracks per-parent lesson completion, 5-question chapter quizzes (80% mastery threshold), accuracy, and learning streaks.
- **Teach (`backend/content/teaching/`, `routes/teaching.js`, `services/pdf/worksheet.js`)**:
  - `early-learning-foundations` (*Module 1: Early Learning Foundations*, ages 3–6, 6 chapters)
  - `sensory-learning-and-exploration` (*Module 2: Sensory Learning and Exploration*, 6 chapters)
  - `sensory-skills-and-communication` (*Module 3: Sensory Skills and Communication*, 6 chapters)
  - Parents can download/print PDF worksheets generated dynamically with `PDFKit`, score each item (`2 = On their own`, `1 = With help`, `0 = Not yet`), and upload photos/scans (`JPEG`, `PNG`, `WebP`, `PDF` up to `MAX_UPLOAD_MB` with magic-byte verification in `looksLike()`) stored in MongoDB **GridFS** (`uploads` bucket). Reaching 80%+ automatically creates a `Milestone` and logs `Progress`.

### 4.7 Therapist Caseload, Goals, Sessions & Home Practice

- **Caseload (`/caseload` -> `GET /api/therapist/caseload`)**: Scores every granted child over the past 7 days (`priority = highFlags * 100 + episodes7d`), surfacing worsening trends, sleep links, routine adherence, goal attainment, and open homework.
- **Goals & Milestones**: Therapists define goals with target scores (`1–100`) and submit reviews; reaching the target automatically creates a `Milestone` and notifies the team.
- **Therapy Sessions**: Supports `clinic`, `online`, `home`, and `school` sessions linked to goals, with optional `privateNotes` (stripped for parent views) and one-click `createHomework` assignment generation.
- **Home Practice (`Assignment`)**: Supports `custom`, `worksheet`, or `activity` tasks with due dates; parents mark tasks complete with a note, notifying the therapist.

### 4.8 Database Schema & GridFS Storage

```mermaid
erDiagram
    USER ||--o{ CHILD : "owns (parentId)"
    USER }o--o{ CHILD : "granted access (grants)"
    USER ||--o{ LEARNING_PROGRESS : "tracks course"
    USER ||--o{ NOTIFICATION : "receives"

    CHILD ||--o{ EPISODE : "logs"
    CHILD ||--o{ DAILY_CHECKIN : "unique(childId, date)"
    CHILD ||--o{ ROUTINE : "defines"
    ROUTINE ||--o{ ROUTINE_LOG : "unique(routineId, date)"
    CHILD ||--o{ NOTE : "team or private"
    CHILD ||--o{ CONTACT : "emergency/school"
    CHILD ||--o{ GOAL : "tracks"
    GOAL ||--o{ PROGRESS : "reviews & worksheets"
    CHILD ||--o{ MILESTONE : "celebrates"
    CHILD ||--o{ THERAPY_SESSION : "records"
    CHILD ||--o{ ASSIGNMENT : "home practice"
    CHILD ||--o{ ACTIVITY_PLAN : "favorite / planned"
    CHILD ||--o{ ACTIVITY_FEEDBACK : "ratings"
    CHILD ||--o{ TEACHING_SUBMISSION : "GridFS fileId"
    CHILD ||--o| AI_INSIGHT : "cached by dataVersion"
    ACTIVITY ||--o{ ACTIVITY_PLAN : "referenced"
    ACTIVITY ||--o{ ACTIVITY_FEEDBACK : "rated"
```

### 4.9 Migrations & Safe Demo Seeding

- On startup (`backend/src/server.js`), `runMigrations()` acquires a distributed lock (`_migrations` collection `_lock_`) and runs each migration once:
  1. `2026-11-001-v2-schema`: Backfills `timezone`, `tokenVersion`, `calmPlan`, `visibility`, merges duplicate routine logs, separates `therapist` vs `worksheet` progress entries, and migrates inline v1 worksheet uploads into GridFS.
  2. `2026-11-002-demo-data`: Cleans up legacy v1 demo accounts and idempotently ensures the 2 demo accounts (`goon@example.com` and `dr.ajinkya@neurocare.com`) when `DEMO_DATA=true`.

---

## 5. Complete API Surface

All `/api/*` endpoints (except `/api/health`, `/api/auth/register`, `/api/auth/login`, `/api/auth/forgot`, and `/api/auth/reset`) require `Authorization: Bearer <token>`.

<details>
<summary>Expand Full REST Endpoint Reference (50+ Endpoints)</summary>

| Group | Method & Path | Role / Access | Description |
| :--- | :--- | :--- | :--- |
| **Health** | `GET /api/health` | Public | API & MongoDB connection health check (`version: '2.0.0'`) |
| **Auth** | `POST /api/auth/register` | Public | Create `parent` or `therapist` account (if `ALLOW_SIGNUP=true`) |
| | `POST /api/auth/login` | Public | Authenticate with email + password |
| | `POST /api/auth/forgot` | Public | Issue single-use 30-min password reset token |
| | `POST /api/auth/reset` | Public | Reset password & increment `tokenVersion` |
| | `GET /api/auth/me` | Signed-in | Get current user profile |
| | `PATCH /api/auth/me` | Signed-in | Update display name and/or IANA timezone |
| | `POST /api/auth/password` | Signed-in | Change password & revoke older tokens |
| | `POST /api/auth/logout-all` | Signed-in | Increment `tokenVersion` to sign out all devices |
| | `DELETE /api/auth/me` | Signed-in | Permanently delete user (and owned children if parent) |
| **Children** | `GET /api/children` | Signed-in | List parent's children or therapist's granted caseload |
| | `POST /api/children` | Parent | Create child profile |
| | `GET /api/children/:childId` | Team | Child detail, team members & access flags |
| | `PATCH /api/children/:childId` | Parent | Update child profile fields |
| | `DELETE /api/children/:childId` | Parent | Confirm by exact name (`confirmName`) & cascade delete |
| | `GET /api/children/:childId/overview` | Team | Aggregated Today dashboard snapshot |
| | `GET /api/children/:childId/timeline` | Team | Unified chronological event stream (`?limit=`) |
| | `PUT /api/children/:childId/calm-plan` | Team | Update SOS Calm Plan |
| | `PUT` / `POST /api/children/:childId/ai` | Parent | Toggle `aiEnabled` consent |
| | `DELETE /api/children/:childId/ai-cache` | Parent | Wipe cached `AiInsight` document |
| | `GET /api/children/:childId/export` | Parent | Download complete child record as JSON |
| **Episodes** | `GET /api/children/:childId/episodes` | Team | Filterable episodes (`q`, `trigger`, `min`, `max`, `from`, `to`) |
| | `POST /api/children/:childId/episodes` | Team | Log sensory episode |
| | `PATCH /api/episodes/:id` | Parent / Author | Edit episode |
| | `DELETE /api/episodes/:id` | Parent / Author | Delete episode |
| | `GET /api/children/:childId/episodes.csv` | Team | Download episodes CSV spreadsheet |
| **Routines** | `GET /api/children/:childId/routines` | Team | Weekly schedule grid, streaks & adherence stats |
| | `POST /api/children/:childId/routines` | Parent | Create routine |
| | `PATCH /api/routines/:id` | Parent | Update or pause/resume routine |
| | `DELETE /api/routines/:id` | Parent | Delete routine & logs |
| | `PUT /api/routines/:id/log` | Parent | Mark `completed` / `skipped` / `pending` for local day |
| **Check-ins** | `GET /api/children/:childId/checkins` | Team | Daily check-ins + sleep/mood series (`?days=`) |
| | `PUT /api/children/:childId/checkins/:date` | Parent | Upsert check-in for `YYYY-MM-DD` (not future) |
| | `DELETE /api/children/:childId/checkins/:date` | Parent | Delete check-in for date |
| **Team & Notes** | `GET /api/children/:childId/team` | Team | List parent & granted therapists |
| | `POST /api/children/:childId/team` | Parent | Grant therapist access by email |
| | `DELETE /api/children/:childId/team/:userId` | Parent / Self | Revoke therapist or leave care team |
| | `GET /api/users/search?q=` | Parent | Search therapist directory |
| | `GET /api/children/:childId/notes` | Team | List visible notes (`visibility=team\|private`) |
| | `POST /api/children/:childId/notes` | Team | Add shared or therapist-private note |
| | `DELETE /api/notes/:noteId` *(or `/children/:childId/notes/:noteId`)* | Parent / Author | Delete note |
| | `GET /api/children/:childId/contacts` | Team | List emergency/school/medical contacts |
| | `POST /api/children/:childId/contacts` | Parent | Add contact |
| | `PATCH /api/contacts/:contactId` *(or `/children/:childId/contacts/:contactId`)* | Parent | Update contact |
| | `DELETE /api/contacts/:contactId` *(or `/children/:childId/contacts/:contactId`)* | Parent | Delete contact |
| **Therapy** | `GET /api/therapist/caseload` | Therapist | Prioritized caseload summary |
| | `GET` / `POST /api/children/:childId/goals` | Team / Therapist | List or create therapy goal |
| | `PATCH` / `DELETE /api/goals/:id` | Therapist | Update/archive or delete goal |
| | `POST /api/goals/:id/reviews` | Therapist | Record progress review (auto-milestones on target) |
| | `GET` / `POST /api/children/:childId/milestones` | Team | List or add milestone |
| | `DELETE /api/milestones/:id` | Parent / Author | Delete milestone |
| | `GET` / `POST /api/children/:childId/sessions` | Team / Therapist | List or log clinical therapy session |
| | `PATCH` / `DELETE /api/sessions/:id` | Author Therapist | Edit or delete session |
| | `GET` / `POST /api/children/:childId/assignments` | Team / Therapist | List or assign home practice |
| | `PATCH` / `DELETE /api/assignments/:id` | Therapist | Edit or delete assignment |
| | `POST /api/assignments/:id/complete` | Parent | Mark assignment complete |
| | `POST /api/assignments/:id/reopen` | Team | Reopen assignment |
| **Insights & AI** | `GET /api/children/:childId/patterns` | Team | Aggregated chart datasets (`?days=7..365`) |
| | `GET /api/children/:childId/insights` | Team | Rule-based findings, sleepLink & weekly series |
| | `POST /api/children/:childId/insights/ai` | Team | Generate/fetch AI or rule-based summary (`{ refresh }`) |
| | `POST /api/children/:childId/assistant` | Team | Ask NeuroAI Q&A (`{ message }`) |
| | `GET /api/children/:childId/reports/progress` | Team | Download PDF progress report (`?days=`) |
| **Activities** | `GET /api/children/:childId/activities` | Team | Fit-scored activity library, favorites & plan |
| | `POST /api/children/:childId/activity-plan` | Parent | Toggle favorite or schedule activity |
| | `PATCH` / `DELETE /api/children/:childId/activity-plan/:planId` | Parent | Mark done or remove planned item |
| | `POST /api/children/:childId/activity-feedback` | Parent | Rate activity (`Completed`, `Enjoyed`, etc.) |
| **Learn & Teach** | `GET /api/learning/overview` | Parent | Course overview, streak & next-up lesson/quiz |
| | `GET /api/learning/modules/:slug` | Parent | Module lessons, sources & progress |
| | `POST /api/learning/modules/:slug/submit` | Parent | Grade lesson or chapter quiz |
| | `GET /api/children/:childId/teaching` | Team | Teaching overview, age-fit & recommendations |
| | `GET /api/children/:childId/teaching/modules/:slug` | Team | Worksheets & mastery progress |
| | `GET /api/children/:childId/teaching/submissions` | Team | Attempt history |
| | `GET /api/children/:childId/teaching/worksheets/:slug/:wid/pdf` | Team | Download/print worksheet PDF |
| | `POST /api/children/:childId/teaching/submissions` | Parent | Submit rubric marks + optional photo/PDF upload |
| | `DELETE /api/teaching/submissions/:id` | Parent | Delete attempt, linked progress, milestone & GridFS file |
| | `GET /api/teaching/submissions/:id/file` | Team | Stream GridFS upload with strict CSP & `nosniff` |
| **Notifications** | `GET /api/notifications` | Signed-in | List notifications & unread count |
| | `POST /api/notifications/read` | Signed-in | Mark specific or all notifications read |
| | `DELETE /api/notifications` | Signed-in | Clear read notifications |

</details>

---

## 6. How to Run the Project

### 6.1 Prerequisites

- **Node.js** `20+` (CI runs Node `22`) and **npm** `9+`
- **MongoDB** (either an external/local MongoDB instance via `MONGO_URI`, or use the built-in `npm run dev:db` which downloads and runs MongoDB 7.0.24 locally in `backend/.dev-db/`)

### 6.2 Environment Variables

Create `backend/.env` from `backend/.env.example` (and optionally `frontend/.env.local` from `frontend/.env.example`):

<details>
<summary>Backend & Frontend Environment Reference</summary>

#### `backend/.env`

| Variable | Default | Description |
| :--- | :--- | :--- |
| `PORT` | `5000` | Express HTTP port |
| `NODE_ENV` | `development` | `development`, `production`, or `test` |
| `MONGO_URI` | `mongodb://127.0.0.1:27017/neuroai` | MongoDB connection string (`mongodb://127.0.0.1:27018/neuroai` when using `npm run dev:db`) |
| `CORS_ORIGIN` | `http://localhost:3000` | Comma-separated allowed browser origins |
| `APP_URL` | `http://localhost:3000` | Base URL used in password reset links |
| `DEFAULT_TIMEZONE` | `UTC` (`Asia/Kolkata` in `.env.example`) | Default IANA timezone |
| `RUN_MIGRATIONS` | `true` | Run pending one-time migrations at startup |
| `ALLOW_SIGNUP` | `true` | Allow public account registration |
| `DEMO_DATA` | `true` in dev, `false` in prod | Seed the 2 demo accounts during migration |
| `SHOW_RESET_LINKS` | `true` in dev, `false` in prod | Log/return `devResetUrl` on `/api/auth/forgot` |
| `TRUST_PROXY` | *(empty)* | Express `trust proxy` hop count / setting behind reverse proxy |
| `MAX_UPLOAD_MB` | `10` | Max worksheet upload size (`1–25` MB) |
| `JWT_SECRET` | *(required, >= 32 chars)* | Secret for HS256 JWT signing (`node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`) |
| `JWT_TTL` | `7d` | Token lifetime |
| `OPENROUTER_API_KEY` | *(empty)* | Optional OpenRouter key; leave empty for rule-based mode |
| `OPENROUTER_MODEL` | `openrouter/auto` | OpenRouter model ID |
| `OPENROUTER_URL` | `https://openrouter.ai/api/v1/chat/completions` | Chat completions endpoint |
| `AI_TIMEOUT_MS` | `20000` | AI request timeout in milliseconds (`>= 1000`) |
| `AI_ALLOW_DATA_COLLECTION` | `false` | Set `true` only if provider data retention is permitted |
| `SEED_PASSWORD` | `password123` | Password assigned when seeding demo accounts |

#### `frontend/.env.local` (optional)

| Variable | Default | Description |
| :--- | :--- | :--- |
| `NEXT_PUBLIC_API_URL` | `/api` | Backend base URL; when omitted, `/api/*` proxies via `frontend/next.config.js` |
| `BACKEND_URL` | `http://127.0.0.1:5000` | Server-side rewrite target used by `frontend/next.config.js` |

#### `neuro-ai-landing-page-development/.env.local` (optional)

| Variable | Default | Description |
| :--- | :--- | :--- |
| `NEXT_PUBLIC_APP_URL` | `http://localhost:3000` | Target URL for "Open Care App" buttons |

</details>

### 6.3 Installation & Startup

```bash
# 1. Install dependencies across root, backend, frontend, and landing site
npm run setup

# 2. Configure backend environment
cp backend/.env.example backend/.env
# (Edit backend/.env to set a 32+ char JWT_SECRET and your MONGO_URI)

# 3. Optional: if you do not have MongoDB installed locally, start the built-in dev DB on port 27018
# (In a separate terminal, and set MONGO_URI=mongodb://127.0.0.1:27018/neuroai in backend/.env)
npm run dev:db

# 4. Run all 3 services together: API (:5000) + Care App (:3000) + Landing Site (:3001)
npm run dev
```

Or run services individually:

```bash
npm run dev:app     # Backend (:5000) + Care App (:3000) only
npm run backend     # Backend API only (http://localhost:5000)
npm run frontend    # Care App only (http://localhost:3000)
npm run landing     # Landing Site only (http://localhost:3001)
npm run seed:demo   # Manually run non-destructive demo seed
npm run migrate     # Run pending migrations manually
npm run migrate:status
```

### 6.4 Demo Accounts

When `DEMO_DATA=true` (or after `npm run seed:demo`), the login screen displays quick demo buttons in development mode (default password: `password123` or `SEED_PASSWORD`):

| Role | Name | Email | Password | Landing Route |
| :--- | :--- | :--- | :--- | :--- |
| **Parent** | Goon Sharma | `goon@example.com` | `password123` | `/dashboard` |
| **Therapist** | Dr. Ajinkya | `dr.ajinkya@neurocare.com` | `password123` | `/caseload` |

Demo data includes two child profiles (**Somik Sharma** and **Riya Sharma**), routines, episodes, daily check-ins, goals, therapy sessions, home practice, activities, and care-team notes.

---

## 7. Testing, Linting, Typechecking & CI

### Local Verification Commands

```bash
npm test                                               # Backend suite: 23 tests across 5 files (node --test + MongoMemoryServer)
npm run typecheck                                      # Care App TypeScript check (tsc --noEmit)
npm run lint                                           # Care App ESLint check
npm run build                                          # Build both Care App and Landing Site
npx --prefix neuro-ai-landing-page-development tsc -p neuro-ai-landing-page-development/tsconfig.json --noEmit
npm --prefix backend audit --omit=dev --audit-level=high
```

### Continuous Integration (`.github/workflows/ci.yml`)

Every push and pull request runs 3 parallel GitHub Actions jobs on `ubuntu-latest` (Node 22):

1. **`Backend tests`**: caches MongoDB `7.0.24` test binary -> `npm ci` -> `npm test` -> `npm audit --omit=dev --audit-level=high`
2. **`Care app (typecheck, lint, build)`**: `npm ci` -> `npm run typecheck` -> `npm run lint` -> `npm run build`
3. **`Landing site build`**: `npm ci` -> `npm run build`

---

## 8. Project Plans & Roadmap

```mermaid
flowchart LR
    P1["Phase 1: v1 Foundation\nCompleted\nSingle-page dashboard, MongoDB models, seed data"]
    P2["Phase 2: v2 Platform & Stabilization\nCompleted\nMulti-page Care App, Role RBAC, GridFS, PDFs, 3/3 CI"]
    P3["Phase 3: AI & Communications\nPlanned\nOpenRouter LLM setup, email reset delivery, push alerts"]
    P4["Phase 4: Scale & E2E Hardening\nPlanned\nNext.js 16 security upgrade, Playwright E2E, offline PWA"]

    P1 --> P2 --> P3 --> P4
```

| Phase | Initiative | Scope & Action Plan | Status |
| :--- | :--- | :--- | :--- |
| **Phase 1** | Core Prototype (`v1`) | Initial Express API, Mongoose schemas, demo seeding, and marketing site | Completed |
| **Phase 2** | Modular `v2` & CI Stabilization | Modular App Router UI (`/dashboard`, `/caseload`, `/schedule/[childId]`, `/teach`, `/learn`), Express 4 `createRouter()` async error forwarding, `loadChild()` RBAC, idempotent migrations, GridFS file uploads, PDF reports, `zod` v4 security upgrade, 23 backend tests + 3/3 CI passing | Completed |
| **Phase 3** | AI Model & Email Integration | Configure `OPENROUTER_API_KEY` and evaluate model selection for `insights/ai` and `assistant`; wire transactional email provider (SMTP/Resend/SES) in `backend/src/routes/auth.js` for password reset links (`SHOW_RESET_LINKS=false` in prod) | Planned |
| **Phase 4** | Dependency & E2E Hardening | Upgrade `neuro-ai-landing-page-development` Next.js past the `16.4.0` security advisory (`next upgrade`), sync `frontend`/`landing` lockfiles, add Playwright E2E tests for parent/therapist flows, and add real-time WebSocket/SSE notifications | Planned |
| **Phase 5** | Production Deployment & Offline Child Mode | Containerize API + Care App + Landing behind a single HTTPS reverse proxy (`TRUST_PROXY=1`), enable offline-capable PWA caching for `/schedule/[childId]`, and set automated MongoDB/GridFS backups | Planned |
