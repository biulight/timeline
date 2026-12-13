---
name: biulight-docs-review
description: Review and update Biulight documentation across product, public portal, and private documentation repositories while preserving bilingual and source-of-truth boundaries. Use for user-documentation clarity and content reviews, product-change or release documentation audits, bilingual manual updates, route migrations, and public or private documentation follow-up.
---

# Biulight Docs Review

Keep product manuals, public portals, and private extensions aligned without creating duplicate sources of truth.

## Select the review mode

Infer the mode from the request and existing context. User instructions take precedence over this skill's workflow preferences; carry forward authorization already given. Resolve routine choices and complete authorized work; ask only when missing information materially changes the outcome or additional authorization is required.

- `content-review`: Review or improve existing pages or sections for their intended readers and tasks, without requiring a code change. Use for requests about correctness, clarity, excess detail, or organization.
- `product-change`: Review the current branch or a requested commit range for user-visible changes. Use when the request concerns product changes.
- `release-review`: Review all user-visible changes between a supplied baseline version or ref and the target revision.
- `route-migration`: Review manual URLs, navigation, portal links, redirects, and downstream references.

## Discover the repositories

1. Resolve the current Git repository root.
2. Read its complete `AGENTS.md` and all directly imported instructions before acting.
3. For a scoped content review, use known manual roots and locale mappings when ownership is clear; consult the registry only to resolve missing ownership, locale, or destination information. Otherwise locate the documentation registry:
   - Prefer `.agents/projects.yml` in the current repository.
   - Otherwise look for a nearby documentation hub named `blog` whose registry identifies the current product repository.
   - Do not scan unrelated directories or assume a user-specific absolute path.
4. When using the registry, read the matching entry and resolve paths relative to its repository.
5. Read every target repository's complete `AGENTS.md` before inspecting or changing it.
6. If a required repository cannot be resolved, report the missing path and continue with the resolvable, authorized scope.

Treat registry paths as discovery hints, not as authority over a repository's own instructions.

## Establish scope and authority

Map content before editing:

| Content | Authority | Typical destination |
| --- | --- | --- |
| Product behavior, commands, configuration, compatibility, releases | Product repository | Product implementation and release artifacts |
| Migrated public user manual | Product repository | English manual plus localized translations |
| Product portal, public reusable knowledge, blog content | Public documentation repository | Portal, compatibility redirects, knowledge, blog |
| Private hosts, network topology, deployment overlays, internal product docs | Private documentation repository | Internal overlays, internal product extensions, metadata |

Follow these boundaries:

- Never recreate a migrated product manual in the public documentation repository.
- Never place secrets, credentials, or private keys in any documentation repository (public or private); never place private hosts, private paths, or internal procedures in public content.
- Never edit generated synchronized content in the private repository; edit its authoritative source or the private overlay.
- Do not modify another repository merely because it may be affected. Cross repository writes require the user's request to include that scope; otherwise report the follow-up.
- Preserve unrelated working-tree and staged changes.

## Determine the review scope

For `content-review`:

1. Start with the requested pages or sections, their intended readers, primary tasks, and page purpose.
2. Identify the target documentation version and corresponding locale pages. Review the reading flow
   before inspecting implementation; consult product evidence where needed to confirm facts.
3. State the content scope instead of inventing a commit comparison. Follow adjacent references only
   as needed for context, relocation, or link checks; do not expand into unrelated pages or repositories.
4. When reviewing a public hub (`docs/knowledge/` and `blog/`), verify that evergreen troubleshooting
   takeaways flow back into knowledge guides instead of drifting as duplicate blog/knowledge copies,
   and flag unreferenced attachments or leftover drafting artifacts.

For `product-change`:

1. Use the user-supplied base when present.
2. Otherwise inspect the current branch against its appropriate merge base or recent release boundary.
3. State the selected range before drawing conclusions.

For `release-review`:

1. Require or discover an authoritative last reviewed release/ref from the product repository.
2. Compare through the requested target revision.
3. Do not use a public portal's `last_migrated_ref` as an ongoing product documentation review marker.

For `route-migration`:

1. Compare existing and proposed routes, slugs, locale prefixes, and base URLs.
2. Inventory inbound portal links, compatibility pages, canonical URLs, and downstream private-site
   sidebars, sync scripts, and internal links when synced public directories or routes move.

## Follow the content workflow

Use these three steps for the scoped pages. Keep the decision in working notes and summarize it
in the review report; do not add a tracking document or put the review rationale in the manual.

### 1. Identify what changes for the reader

For product-change and release reviews, inspect the relevant diff and answer: **Who needs to do,
choose, interpret, or troubleshoot what differently?** Describe the before/after user task, not
the implementation change. A more precise diagnostic or a new regression test may leave the
user's procedure unchanged.

For content reviews, start with the existing task and the requested accuracy, clarity, or
organization problem; no product behavior change is required. For route migrations, identify how readers reach
the same task and which links or navigation change.

Verify substantive claims against the target version: use command definitions or `--help`,
parsers and implementation, tests, then release artifacts. Current code does not prove historical
behavior; issue proposals and plans do not establish implemented behavior. Consult code to settle
uncertain facts and critical permission/recovery limits, not to collect topics for the manual.

### 2. Decide the documentation impact before editing

Read the existing instructions for the target version and reader task. Check whether they are
correct and sufficient, including agreement between supported locales; an unchanged product can
still have incorrect or incomplete documentation. Choose the applicable actions below. They may
combine; the no-edit branch applies only when no correction or requested editorial work remains.

| Finding | Documentation action |
| --- | --- |
| Scoped instructions are wrong, incomplete, contradictory, or differ in meaning across locales | Correct the affected content even if product behavior did not change |
| An action, choice, prerequisite, supported scenario, result interpretation, or recovery step changed and is not adequately covered | Update the owning guide, reference, troubleshooting page, or migration instructions in the affected supported locales |
| The user requested clearer or shorter documentation | Revise the existing explanation without inventing a behavior change |
| A route or navigation changed | Update navigation and compatibility paths using the portal workflow below |
| Existing content is correct and sufficient, and no editorial work remains; changes are already covered or concern only implementation/tests | Leave public prose unchanged and state why; update an authorized internal record only if it adds lasting maintenance value |

For each distinct impact, record the user need and destination, or the reason no public edit is
needed. A concise sentence is enough; several code changes may share one documentation decision.
A request to synchronize documentation calls for this assessment, not a mandatory prose addition
for every fix. An explicit request to explain technical details still applies to its intended audience.

For example, improving error detection while leaving the remedy unchanged usually needs no guide
addition. Requiring a new preparation command does need an updated operating step.

### 3. Revise, then review the whole chapter

For an edit decision, write the minimum explanation needed and apply the relevant bilingual,
portal, or private-document procedures below. For a no-edit decision, skip drafting. In either
case, read the entire scoped page or chapter in its final order, including unchanged text, to
confirm the decision. Return to step 2 if this reveals a necessary correction; keep edits within
the authorized scope.

Follow the reader from prerequisites through actions, expected results, and recovery. For each
added or retained explanation, identify the decision, action, or understanding it enables. Remove
material that only demonstrates implementation correctness or narrates a fix. Replace or merge
existing explanations instead of appending exceptions after each review cycle.

Check that supported scope, commands, necessary warnings, permissions, and recovery limits remain
clear. Omit algorithms, call chains, storage mechanics, and release procedures from user task guides
unless requested or needed for that audience's task. Do not move discarded detail to another page
merely to retain it; reuse existing internal records when they already cover the subject. Never
publish or link internal KB pages, PRDs, or runbooks from the public manual.

Review the supported locales for the same meaning, appropriate detail, and usable reading sequence.
For bilingual manuals, check both versions and edit whichever needs correction; single-language
content does not require a new translation. Record a brief **content verdict**: whether the reader
can complete the task and what was retained, removed, or reorganized to achieve that. Accuracy alone is not a reason to keep a paragraph. If an explanation
still has no reader purpose, revise it before declaring the content review complete.

## Update a migrated bilingual manual

When reviewing or updating a migrated bilingual manual:

1. Use English as the default semantic source; update it first when a shared content change is needed.
2. Bring the Simplified Chinese counterpart into semantic alignment in the same task.
3. Keep page inventory, frontmatter, routes, headings, examples, warnings, and cross-links semantically aligned.
4. Write natural Chinese rather than mechanically mirroring English sentence structure.
5. Preserve commands, identifiers, paths, configuration keys, and official product names.
6. Add or remove a page in every supported locale during the same change.
7. Update locale UI strings only when navigation or theme text changes.

If one locale cannot be completed, do not silently ship partial coverage. Report the exact missing page or section.

## Update public portal compatibility

Touch the public documentation repository only when its owned content changes, including:

- product portal destination or positioning
- manual base URL or locale URL
- renamed, merged, or removed manual routes
- reusable public knowledge
- legacy redirect or canonical behavior

For migrated manual routes:

1. Keep old public URLs available through compatibility pages or redirects.
2. Point canonical URLs at the new authoritative manual.
3. Keep compatibility pages out of normal navigation and search indexing when supported.
4. Do not copy the destination page's full content into the compatibility page.

Update `last_migrated_ref` and `last_migrated_version` only for a migration event, not for routine product manual reviews. When removing or moving synced public directories or routes in the public documentation repository, report downstream private-site sidebar and link impact as a follow-up unless private scope is also authorized.

## Review private documentation impact

When private scope is authorized:

1. Prefer **Base + Overlay**: maintain generic reusable baselines in public sources, and keep only
   real topology, deployment parameters, internal product docs, and operational deltas in the
   private repository as `publication: internal-only` (linking back to the public base) rather than
   duplicating full guides. Reserve `publication: sanitized` for rare indivisible derivations.
2. Synchronize public content using the private repository's documented workflow.
3. Keep synchronized public manuals generated from their authoritative product sources for the
   locales enabled by the private site; do not fork or edit generated copies.
4. Apply internal extension content (`docs/internal/`, `docs/products/<product>/internal/`, and
   `blog/internal/`) after public synchronization.
5. Validate publication metadata: ensure `internal-only` pages cannot acquire public targets
   accidentally, and confirm `sanitized` targets exist in their declared public repository.
6. Verify that internal links, source badges, and command examples still match current product
   behavior.

Never expose private values in examples, logs, diffs, or the final report.

## Run technical verification

Use evidence checks whenever needed during the content review, including command validation or
rendered-page inspection. Separating the verdicts does not prohibit early tool use. After the
chapter review, complete the applicable checks required by each changed repository's `AGENTS.md`.
Select additional checks for the actual change and risk:

- validate changed commands/options and configuration examples against the target version
- check links and anchors; check inbound links and redirects when routes move
- run locale inventory checks, applicable type checks, and the required documentation build
- inspect representative generated pages in affected locales; verify canonical URLs, edit links,
  rendered sidebars, and `sitemap.xml` when routes, categories, or `unlisted` pages change
- run `git diff --check` and inspect `git status --short` for unintended changes

Instruction-only skill edits need frontmatter, reference, consistency, and whitespace checks;
they do not require product test suites or a site build unless the repository explicitly says so.
Repeat or broaden checks only for new edits, failures, or unresolved concerns.

Record technical results separately from the content verdict. A successful build, valid link, or
matching page inventory does not establish reader value, translation quality, or a good reading
sequence. If a technical correction changes the explanation, repeat the chapter review before
reporting completion. Report only checks actually run, with failures and material limits.

## Report the result

Read [references/report-format.md](references/report-format.md) before producing the final response. Lead with the outcome and reviewed scope. Summarize the documentation-impact decision, chapter-level content verdict, and technical results separately; a short review may use one sentence for each. Identify changed locale pages, unchanged public documentation where relevant, and unresolved follow-ups.

