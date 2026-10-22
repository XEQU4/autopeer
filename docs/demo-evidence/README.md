# Portable Phase 08 evidence

These are unchanged copies of five actual Phase 08 captures from the original
workstation, inspected for Phase 09. They show synthetic project content and
fictional vacancies, not personal account details. No passwords, session tokens,
cookies, account email addresses or raw authentication responses are included.
Analysis IDs visible in the review captures identify synthetic analyses; they are
not credentials. Original files remain untouched under ignored `tmp/`.

| Capture | What it records |
| --- | --- |
| [First live result](phase08-first-live-result.png) | FastAPI only, pending review; explicitly stated Python was omitted. Docker was not suggested. |
| [Reviewed skills](phase08-reviewed-skills.png) | FastAPI explicitly confirmed; Python manually added with its authored source. Provider/model/prompt details are expanded. |
| [Job comparison](phase08-job-comparison.png) | Python and FastAPI matched, Docker not found: 2 of 3 required tools. Fictional vacancy; conditions checked separately. |
| [Saved jobs, Russian 375px](phase08-saved-jobs-ru-375.png) | Persisted bookmark with explicit removal action and fictional-vacancy disclosure. |
| [Fixture disclosure](phase08-fixture-disclosure.png) | Prerecorded Python sample, explicitly labeled through review. This is not live inference. |

Together the five PNGs occupy 1,015,310 bytes (about 0.97 MiB). They are a small
selection, not complete evidence for every acceptance scenario. The
[acceptance report](../MVP_ACCEPTANCE.md) retains the methods, outcomes and limitations;
the [demo guide](../DEMO_GUIDE.md) explains reproduction and manual recovery.

Other screenshots, raw QA results, browser profiles and the
`tmp/phase08-fixture-walkthrough.webm` video remain local-only and are unavailable
after cloning. That video is a **12-second revisit of persisted fixture review,
comparison and a saved job**, not a full live-demo recording. The historical 20 MB
design-reference PDF is also excluded. No missing capture was regenerated or fabricated.

Phase 09 changes documentation, evidence packaging and Git configuration only.
It does not rerun the Phase 08 tests, tune the model, alter application behavior,
or change the ready-with-limitations verdict.
