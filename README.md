# AOT Playbook Deliverables

Internal web app to prepare and track the AOT deliverables of every project: **Milestone Plan**, **Work Packages**
and **Checklists** (reserved). Built on the architecture in [`../BLUEPRINT.md`](../BLUEPRINT.md): one JSON project
document with optimistic concurrency, snapshot versioning, soft delete, presence, audit log and reporting projections.

- Sign-in with Microsoft Entra ID (MSAL), with a dev sign-in mode for local work
- Home page: portfolio dashboard + project list with progress per deliverable, and a work package tracker
  (projects with work packages, count per project, work packages by title)
- Project workspace: Project Information (shared Page 1 data + source documents with an in-app viewer), Milestone Plan,
  Work Packages, Checklists, Activity, Deviations
- Milestone Plan: the optimized 29-activity AOT plan; due dates prefilled from the project timelines (lockable per row),
  status per activity, table and weekly Gantt views
- Work Package editor aligned with the templates and master prompt (see [docs/TEMPLATE_ALIGNMENT.md](docs/TEMPLATE_ALIGNMENT.md));
  scope, requirements and deliverables are edited with pencil / trash, every change needs a reason; changes autosave and are
  recorded in the deviation tracker as soon as focus leaves the row (one "Done" checkbox per section at the end of the page);
  appendix sections can be deleted (re-lettered) and restored
- Export of work packages, the milestone plan and the deviation tracker to **Word, PDF or Excel**
- Upload BRD / Estimation / BOM / Concept / Layout files: fields and hardware rows are extracted as suggestions (no AI, never costs)

## Folder structure

```
aot-engineering-hub/
├─ backend/                        FastAPI + SQLAlchemy (SQLite local, PostgreSQL prod)
│  ├─ app/
│  │  ├─ main.py                   app, lifespan (migrate), middleware
│  │  ├─ config.py                 env settings
│  │  ├─ auth.py                   Entra JWT validation / dev auth, roles
│  │  ├─ db.py                     tables (source of truth + projections)
│  │  ├─ schemas.py                typed project document (template field names)
│  │  ├─ routers/                  common (health, me, templates, reports), projects, documents, export
│  │  ├─ services/                 projects (1 function per endpoint), documents, extraction, preview, export, progress
│  │  ├─ assets/                   Maersk logo used in exported documents
│  │  └─ template_library/         generated JSON: work package templates T1–T8, milestone plan seed (29 rows + rules)
│  ├─ tests/                       pytest (concurrency, versions, delete, extraction, templates, export, preview)
│  ├─ Dockerfile, gunicorn.conf.py, requirements*.txt, .env.example
├─ frontend/                       React + TypeScript + Vite
│  └─ src/
│     ├─ auth/                     MSAL config, AuthProvider, useCurrentUser
│     ├─ api/                      typed client (409/410), queries, export download
│     ├─ store/                    project document store: autosave, baseRevision, conflict handling, migrations
│     ├─ domain/                   types, templates, factories, milestone schedule, appendix letters, progress,
│     │                            work package renderer + deviations, export model
│     ├─ modules/                  _registry, overview, milestones (table + Gantt), workPackages (editor + steps), checklists
│     ├─ features/                 dashboard, documents (viewer), deviations, exports, presence, versions
│     ├─ pages/ layout/ components/ styles/
├─ tools/                          extract_templates.py, extract_milestone_plan.py
└─ docs/                           TEMPLATE_ALIGNMENT.md
```

## Run locally

Backend (Python 3.12+):

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python -m pip install -r requirements-dev.txt
.\.venv\Scripts\python -m uvicorn app.main:app --port 8080 --reload
```

Frontend (Node 20+), in a second terminal:

```powershell
cd frontend
npm install
npm run dev          # http://localhost:5179 (proxies /api to :8080)
```

Tests:

```powershell
cd backend;  .\.venv\Scripts\python -m pytest -q
cd frontend; npm test; npm run build
```

## Regenerate the template library

When a `.docx` template or the milestone plan workbook changes (the plan defaults to
`Knowledgebase/Workpackage templates/Milestone Plan example 1DC 1.xlsx`; due-date rules live in the script):

```powershell
backend\.venv\Scripts\python tools\extract_templates.py
backend\.venv\Scripts\python tools\extract_milestone_plan.py
```

## Configuration

Backend (`backend/.env`, see `.env.example`):

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | `sqlite+aiosqlite:///./aot_dev.db` or `postgresql+psycopg://…` |
| `AUTH_MODE` | `dev` (no token check, local only) or `entra` |
| `ENTRA_TENANT_ID`, `ENTRA_CLIENT_ID`, `ENTRA_AUDIENCE` | API app registration; tokens are checked for RS256 signature, audience, issuer (v1/v2), tenant and `oid` |
| `ADMIN_EMAILS` | Comma-separated bootstrap admins (app roles `Admin/Lead/Contributor/Viewer` in the token win) |
| `CORS_ORIGINS`, `PATH_PREFIX` | SPA origin(s); prefix stripped behind the API gateway |
| `KEEP_VERSIONS`, `VERSION_MERGE_MINUTES` | Snapshot retention and merge window |
| `UPLOAD_DIR`, `MAX_UPLOAD_MB` | Source document storage (swap for blob storage in prod) |

Frontend (`frontend/.env.local`, see `.env.example`): `VITE_AUTH_MODE`, `VITE_API_BASE_URL`, `VITE_ENTRA_TENANT_ID`,
`VITE_ENTRA_CLIENT_ID` (SPA app registration), `VITE_API_SCOPE` (e.g. `api://<api-client-id>/access_as_user`), `VITE_REDIRECT_URI`.

## API → service function

| Endpoint | Function |
|---|---|
| `GET /me` | `routers/common.me` |
| `GET /templates/work-packages`, `GET /templates/milestone-plan` | `template_library` |
| `GET /reports/summary` | `services/projects.summary_report` |
| `GET /projects`, `POST /projects` | `list_projects`, `create_project` |
| `GET / PUT / DELETE /projects/{id}` | `get_project`, `save_project` (200 / 409 / 410), `delete_project` (soft) |
| `POST /projects/{id}/restore` (Admin) | `restore_project` |
| `GET /projects/{id}/versions[/{rev}]` | `list_versions`, `get_version` |
| `PUT / DELETE /projects/{id}/presence` | `touch_presence`, `leave_presence` |
| `GET /projects/{id}/audit` | `list_audit` |
| `GET / POST /projects/{id}/documents`, `GET …/{doc}/file`, `POST …/{doc}/extract`, `DELETE …/{doc}` | `services/documents.*` |
| `GET /projects/{id}/documents/{doc}/preview`, `GET …/{doc}/pages/{n}` | `services/preview` (Word → HTML, Excel → sheets, PDF → page PNGs) |
| `POST /projects/{id}/export` `{kind, format: docx\|pdf\|xlsx, …blocks}` | `services/export.render` (work package, milestone plan, deviations) |
| `GET /health`, `GET /ready` | liveness / DB readiness |

## Roles

| Role | Can |
|---|---|
| Admin | everything, restore deleted projects |
| Lead | edit, delete any project |
| Contributor (default) | create and edit projects, delete own projects |
| Viewer | read only |

## Next steps (not built yet)

- Checklist templates and instances (module registered as "coming soon"; the optimized milestone workbook has an
  "AOT Checklist" sheet that can seed it)
- Per-project members / RBAC, blob storage for uploads, Prometheus metrics
