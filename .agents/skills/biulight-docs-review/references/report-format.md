# Documentation review report format

Use the smallest report that makes the decision and result clear. The headings below describe
what to report, not a mandatory layout; a small change may use a few sentences. Keep maintenance
and validation evidence out of the user manual unless it helps the reader perform the task.

## Outcome and scope

State whether the review or update is complete or blocked. Identify the target version and scoped
pages/chapters; include a commit range only for behavior-driven reviews.

## Documentation-impact decision

For product-change and release reviews, connect the before/after user task to the documentation
action. Explain why public instructions needed an edit or already remained correct and sufficient.
Existing inaccuracies, omissions, or locale disagreements justify correction without a product
behavior change. Do not turn each implementation fix or test case into a separate entry.

For a single decision, use a sentence naming the user need, destination/locales or no-edit reason,
and supporting evidence. Use a table only when several distinct impacts benefit from comparison:

| User-task change | Documentation decision | Destination/locales | Evidence |
| --- | --- | --- | --- |
| Changed task or existing content gap | Update / correct / already covered / no public impact | Owning pages or none | Target-version definition, implementation, test, or release artifact |

For content reviews, identify the existing task and the requested reading improvement without
inventing a behavior change or commit comparison. For route migrations, describe the navigation
change and compatibility handling.

## Content review

Give the chapter-level verdict separately from tool results: can the intended reader follow the
prerequisites, actions, expected results, and recovery? Summarize the meaningful content choices
(retained, removed, merged, or reordered), preservation of necessary warnings, and semantic parity
between supported locales where applicable. Name the affected chapter; avoid a sentence-by-sentence audit or repeating all
unchanged boundaries. If public prose stays unchanged, explain why it still serves the task and
needs no correction. Identify unresolved content issues independently of technical check failures.

## Technical verification

List checks actually run and their results; identify any required checks not run or blocked.
Include applicable command, link, locale inventory, type/build, and generated-page checks.
Distinguish pre-existing failures from introduced ones. Report a failed check even when the prose
is ready, and unresolved content issues even when builds pass. Checks performed early as evidence
still belong here; they do not replace the content-review verdict.

## Repository impact and follow-ups

Identify repositories changed and unresolved work only when relevant. Distinguish product-owned
manuals, portal/navigation content, and private extensions. Another repository outside the
requested write scope is a follow-up, not a completed update.

Report incomplete locale coverage, unverified behavior, missing redirect handling, authorized
private-document follow-up, and consequential pre-existing warnings when applicable. Do not
include credentials, private hostnames, personal paths, or sensitive command output.
