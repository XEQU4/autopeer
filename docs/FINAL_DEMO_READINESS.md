# Final local demo readiness

2026-10-22 — **Ready with limitations for a local demonstration.**

Git base: `688af3e3b51919f9538de471a577c54e036ac444`, branch `main`.
At the end of the readiness pass, Phase 12A–12C and this pass were uncommitted.
All 22 preexisting modified or
untracked files matched their start-of-pass hashes; `.env` also matched.
No commit, push or deployment was performed during that pass. This is one scoped FLOW-01 smoke
journey, not full PRD section 69 acceptance, production readiness or owner visual approval.

Checkpoint status, 2026-10-23: Phase 12A–12C, the navigation breakpoint correction,
final Russian copy fixes and their documentation are included in the final
local-demo source checkpoint. The dated phase reports retain their historical
Git-state statements. This checkpoint reuses the recorded checks below; no
application suites, inference or Docker builds were rerun. Local-only evidence
and runtime data remain excluded. The readiness verdict and limitations are unchanged.

## Startup and normal environment

From the configured checkout with Docker Desktop running:

```powershell
Set-Location 'D:\MyProjects\MyOwnProjects\autopeer'
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-demo.ps1
```

Preview: http://localhost:5173/. This turn used the same command with `-NoBrowser`.
Initially web/API were running and the dedicated Ollama listener was stopped.
The existing helper started `.tools/ollama/ollama.exe` on loopback port 11435,
using AutoPeer's existing model cache. Runtime identity was checked afterward.
Startup rebuilt/started this stack, passed API and web-proxy health checks,
confirmed container-to-model connectivity, and seeded **0** new jobs.
No model download, provider switch, fixture fallback, `.env` replacement,
volume deletion, database reset or iz2 change occurred.

Live provider: **ollama**, runtime **0.40.0**, model **qwen3:4b**,
digest `359d7dd4bcdab3d86b87d73ac27966f4dbb9f5efdfcc75d34a8764a09474fae7`.
The existing normal API and dedicated model remain running.
After the copy edit, only web was rebuilt with
`docker compose up -d --build --no-deps web`.

## First live result and explicit recovery

A fresh synthetic account registered from the landing, selected Backend Intern,
Astana and Flexible, then saved this project through the UI:

| Field | Saved value |
| --- | --- |
| Title | Authentication log API — demo |
| Summary | Our team built an API for inspecting authentication logs. |
| Personal role | Backend developer |
| Personal contribution | I wrote Python scripts to parse authentication logs and implemented HTTP endpoints with FastAPI. My teammate configured Docker. |

Exactly **one** extraction POST was observed. The persisted result succeeded with
provider `ollama`, model/requested model `qwen3:4b`, prompt `personal-evidence-v8`,
English output and project version 1. No input, prompt or model changes and no
rerun were used. The stored creation/finish timestamps differ by seven seconds;
that is not a performance guarantee.

The complete first suggestion was:

- Skill/category: `FastAPI` / `framework`.
- Usage context: “Implemented HTTP endpoints using FastAPI”.
- Source excerpt: “I wrote Python scripts to parse authentication logs and implemented HTTP endpoints with FastAPI.”
- Evidence level: `self_reported`; `requires_confirmation=true`.
- Confidence note: “Evidence is explicit personal use of FastAPI for implementing HTTP endpoints, as stated in the personal_contribution field.”
- Clarification questions: `[]`.

Python was omitted. Docker was neither suggested nor confirmed. FastAPI was
individually confirmed through the UI. Python was added through **Add a skill
manually → Programming language → Add and confirm**, with the truthful authored
explanation “I wrote Python scripts to parse authentication logs.” Its manual
provenance remained distinct from FastAPI's reviewed AI provenance. No other
suggestion needed correction or removal. Manual recovery repaired the reviewed
record; it did not repair the model. A final read confirmed the original result
remained byte-for-byte equivalent as parsed JSON after review and navigation.

## Actual checks this turn

| Check | Observed outcome |
| --- | --- |
| Normal desktop journey, EN 1440px | Landing → registration → onboarding → saved project → one live extraction → individual FastAPI confirmation → manual Python → catalog/detail → bookmark → refresh → UI logout/login → saved vacancy completed. |
| Fictional Python Backend Intern | Required Python/FastAPI matched, Docker `not_found`: **2/3**. Preferred SQL/Git not found: **0/2**. English and office/time conditions stayed separate. |
| Evidence/source | Exact sources, manual versus reviewed AI origin, self-report caveat, fictional Steppe Sandbox employer, Astana and sample date 2026-10-22 were visible. No original posting was invented. |
| Persistence | Saved job survived refresh and logout/login. Final API read still reported saved, 2/3 coverage. Project/result/claims persisted through subsequent mobile reload. |
| RU 375px | Review, comparison and saved-job screens captured and visually inspected. Authored English input/output remained unchanged. Corrected Russian labels rendered. No horizontal overflow was observed. |
| Phase 12B navigation | Keyboard Enter opened Menu; Escape closed it and restored toggle focus; destination selection closed it. Focus moved from toggle to visible desktop link at 1440px and back to toggle at 768px. Mobile collapsed header measured 120.8px. |
| Language and comparison focus | EN/RU switching and refresh retained RU and saved state. Keyboard activation of the comparison anchor set `document.activeElement.id` to `job-comparison`, with visible outline. |
| Frontend checks | Lint, typecheck and production build passed. Existing >500 kB bundle warning remains. Web rebuild passed. |
| Browser diagnostics | Zero page runtime exceptions during the completed journey. Expected signed-out `/auth/me` 401 messages and a web-rebuild connection interruption were present; this is not a claim of zero console messages. |

No behavior defect requiring a code fix was reproduced. No broad backend suite,
historical recovery/concurrency suite, new framework or additional live extraction
was run. No fresh full accessibility, 200% zoom or clean-machine validation is
claimed for this pass. Historical acceptance results remain in `MVP_ACCEPTANCE.md`.

An initial synthetic account/project was left intact before inference because
the browser automation's cross-call credential variable was not retained.
The completed journey used a second fresh account with credentials held only in
automation memory. This setup interruption was not an application failure or
an extra model attempt. Locator/API-read automation mistakes were corrected
without application changes. No existing owner projects or outputs were edited
or deleted; new records were created only through supported synthetic flows.

## Focused changes

- `frontend/src/locales/ru/projects.json`: seven journey strings now use informal
  “ты”: empty-state heading/body, summary/contribution/role labels, and two hints.
  Shared form/detail/list usages were inspected. User text, stored model output,
  source quotations, vacancy facts and original PRDs were not rewritten.
- `docs/DEMO_GUIDE.md`: current sample fields, manual-entry wording, mobile menu
  path and a reference to this pass. Historical Phase 08 evidence stays explicit.
- `docs/FINAL_DEMO_READINESS.md`: this handoff.

No layouts, tokens, shared controls, dependencies, backend logic or AI settings changed.

## 3–5 minute presentation

1. **0:00–0:45:** Landing → Get started → fresh synthetic registration/onboarding.
2. **0:45–1:30:** Add the sample above. Point out team summary versus personal contribution.
3. **1:30–2:45:** Request suggestions once. Show the actual pending result and
   analysis details. Confirm supported skills individually; use truthful manual
   entry for omissions and identify that provenance. Never confirm teammate Docker.
4. **2:45–3:45:** Open Python Backend Intern. Explain fictional source/date,
   required 2/3 only after Python/FastAPI are confirmed, exact evidence and separate conditions.
5. **3:45–4:45:** Save → Saved jobs → refresh → logout/login. Switch to RU,
   show compact Menu and the persisted bookmark. Timing depends on live inference;
   do not hide an error or replace a live result with an undisclosed fixture.

## Local-only evidence

These ignored `tmp/` paths are workstation artifacts, unavailable after cloning.
They contain synthetic project/results, not passwords, session tokens or account credentials.

- `tmp/final-demo-first-live-en-1440.png` — pending first output, source and provider/model details.
- `tmp/final-demo-reviewed-en-1440.png` — reviewed FastAPI and manual Python.
- `tmp/final-demo-comparison-en-1440.png` — desktop comparison.
- `tmp/final-demo-review-top-ru-375.png` — corrected labels and preserved input.
- `tmp/final-demo-review-cards-ru-375.png` — mobile review/provenance viewport.
- `tmp/final-demo-comparison-top-ru-375.png` — identity and summary.
- `tmp/final-demo-comparison-evidence-ru-375.png` — evidence and keyboard focus.
- `tmp/final-demo-saved-top-ru-375.png` — saved vacancy after login recovery.
- `tmp/final-demo-first-live-result.json` — original persisted extraction response.
- `tmp/final-demo-journey-results.json` — non-secret checks and measurements.

Full-page mobile captures were also inspected, but screenshot-time viewport
changes cropped their right gutter; the viewport captures listed above are the
mobile visual evidence. This capture issue did not require application changes.
The older 12-second fixture revisit remains local-only and is not a full live-demo recording.

## Remaining limitations and owner action

All catalog vacancies are fictional; no live job feed or genuine original-posting
journey was verified. Explicit Python omission was reproduced; earlier FastAPI
omissions and misleading clarification questions remain model limitations.
Unsaved recovery is memory-only and can be lost on reload/navigation/account
change. The **Phase 11D concurrency-related 503 remains unresolved**, was not
reproduced/diagnosed in this sequential journey, and is not dismissed as a harness
issue. Fixture mode was unnecessary and was not selected during this pass.
Clean-machine setup execution and owner visual approval remain outstanding.

No configuration repair is required from the owner for this local demo. Keep
Docker Desktop running, use the startup command and a fresh synthetic account
whose credentials you retain privately. Review the presentation with these limits;
this report does not authorize the next phase or deployment.
