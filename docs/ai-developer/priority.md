# Priority

What no command can say: the order of work agreed with Terje and why, what waits on him, and known faults with no plan. What is in flight: `urb plan list`.

Updated 2026-12-09.

## The order

1. **The script**: [PLAN-formscanner-the-script-that-reads-every-field-of-every-form](plans/backlog/PLAN-formscanner-the-script-that-reads-every-field-of-every-form.md), made 2026-12-09 from the investigation, which is *checked*. Waits in `backlog/` for Terje to approve it.

## Waiting on Terje

- Reading and approving the plan, including its four choices: Node with `tsx`, the form key, the test values, the pace.

## Known faults with no plan

- `output/` is wholly in `.gitignore` because the pages as read hold tokens (D10). The plan that builds the script brings the scrubber and narrows the ignore, so that `forms/` and the scrubbed `pages/` are committed.
