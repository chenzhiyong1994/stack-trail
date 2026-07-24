# Stack Trail Project Guide

## Purpose

This repository implements the Stack Trail web product described in:

1. `docs/product-framework.md`
2. `docs/development-handoff.md`

Read both files before product design, architecture, coding, testing, or deployment work.

## Current Phase

The current phase is a single-user self-test MVP for the project initiator.

Build the complete P0 path first:

`能力诊断 → 热身项目 → 个人主项目 → 四个硬关卡 → 作品集 → 调优清单`

Do not add invitation, peer review, founder feedback queues, payments, community, recruiting, expert certification, or additional career tracks unless the user explicitly changes the product scope.

## Product Source Of Truth

- The canonical product decisions live in the sibling `product-manager` repository:
  `docs/fullstack-product-builder-framework.md`.
- `docs/product-framework.md` is the development handoff snapshot.
- Implementation discoveries may be recorded locally.
- Changes to positioning, target users, learning path, quality gates, evaluation rules, AI boundaries, or MVP scope must be reconciled with the canonical product document.

## Implementation Principles

- The first usable screen must help the user continue the real product workflow; do not start with a generic marketing page.
- Prefer the smallest architecture that can complete the single-user path.
- Do not build speculative multi-user abstractions before they are required.
- Persist core project data and provide an export path so self-test results are not trapped in temporary storage.
- Keep model credentials on the server. Never expose API keys to the browser or commit them.
- Put model calls behind an adapter and keep the static task/Rubric experience usable when AI is unavailable.
- AI feedback must reference user evidence and must not claim expert certification.
- Do not publicly deploy or share the product until the user explicitly requests it.

## Change Discipline

After changes:

1. Inspect `git status --short`.
2. Compare changed files with the requested scope.
3. Review for unrelated refactors, generated files, secrets, or formatting churn.
4. Run the narrowest meaningful validation.
5. Update affected documentation when product behavior, environment variables, routes, data models, or workflows change.
6. Commit a stable logical checkpoint unless the user asks to keep work uncommitted.

Keep unrelated pre-existing work intact.
