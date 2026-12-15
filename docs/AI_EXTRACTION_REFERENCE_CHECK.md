# Reference-based extraction: focused live check

2026-11-06. This is a small synthetic evaluation, not a general accuracy or security
assessment. It exercised the FastAPI application with a separate temporary SQLite
database, an isolated synthetic account, and the dedicated Windows Ollama instance.
The temporary database was removed after the check; existing accounts and projects
were not used or changed. No fixture or cloud provider was selected.

The adapter used Ollama `qwen3:4b`, prompt `personal-evidence-refs-v1`, and the
model-selected source fragment references. Before this check, an earlier prompt-only
attempt had failed because the model omitted a word from a generated quotation.
The reference approach makes the backend attach the original saved fragment instead.

| Synthetic input | Actual live result | Observation |
| --- | --- | --- |
| English authentication logs; personal Python/FastAPI, teammate Docker and explicit non-use | Python and FastAPI; no questions | Both excerpts exactly matched the saved personal paragraph; Docker was not suggested. |
| Russian Python work; teammate Docker and explicit non-use | Python; no questions | Exact saved paragraph; Docker was not suggested. |
| English Docker tutorial and explicit non-use | No suggestions or questions | No practical Docker skill was inferred in this run. |
| English vague coding contribution | No suggestions; one question about personally used technologies | The question sought clarification rather than assuming a stack. |
| English 2,322-character paragraph with personal Python and teammate Docker | Python; no questions | The full original paragraph was retained; Docker was not suggested. |

Each result was reread through the API with the same persisted contents. No skill was
pre-confirmed. In the first case, Python and FastAPI were individually confirmed; the
original extraction remained unchanged after review. Confirmation is a user decision,
not independent verification of the claim. The live test did not exercise the browser,
an actual user account, a real vacancy feed, or all possible attribution cases.

The long-paragraph check followed a deterministic reproduction of a limit mismatch:
a saved paragraph over 2,000 characters could be referenced by the model but failed
validation when attached as a source excerpt. The excerpt limit now matches the
10,000-character maximum project text field; the total prompt byte budget remains
in effect, so a sufficiently large input can still return `extraction_input_too_long`.
Long excerpts are displayed in full and may be cumbersome to review.

The server verifies that a fragment ID exists and returns its unmodified source text.
It does not mechanically prove that a fragment supports the suggested skill or that
the work was personally done. Model omissions, incorrect attribution and unnecessary
questions remain possible; users must inspect the evidence and explicitly review every
suggestion. The result of these five cases is not a guarantee for other inputs.
