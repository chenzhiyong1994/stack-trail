<p align="center">
  <img src="docs/assets/stack-trail-cover.jpg" alt="Stack Trail: a trail of evidence from an uncertain idea to a deliverable product" width="100%">
</p>

<h1 align="center">Stack Trail</h1>

<p align="center">
  <strong>Do not stare at the whole mountain. Reach the next waypoint.</strong><br>
  Turn one real project into a traceable practice loop across product judgment, design, building, validation, operations, and portfolio storytelling.
</p>

<p align="center">
  <strong>English</strong> ·
  <a href="README.zh-CN.md">简体中文</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="docs/README.md">Docs</a> ·
  <a href="CONTRIBUTING.md">Contributing</a> ·
  <a href="SECURITY.md">Security</a>
</p>

<p align="center">
  <a href="https://github.com/chenzhiyong1994/stack-trail/actions/workflows/ci.yml"><img src="https://github.com/chenzhiyong1994/stack-trail/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <img src="https://img.shields.io/badge/version-0.14.0-cb321b" alt="0.14.0">
  <img src="https://img.shields.io/badge/Node.js-22%2B-174d40?logo=nodedotjs&logoColor=white" alt="Node.js 22+">
  <img src="https://img.shields.io/badge/data-local--first-c8ee61" alt="Local-first data">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-173f35" alt="MIT License"></a>
</p>

AI has made it much faster to produce a demo. It has not removed the difficult middle: deciding what to do next, preserving evidence, separating AI output from personal judgment, validating behavior, and explaining what was actually delivered.

Stack Trail is not a course catalog and it does not manufacture a polished answer for you. It is a local-first project practice application that reduces a large goal to one next waypoint, connects tasks with evidence and decisions, and derives capability feedback and portfolio material from the same project history.

## What it changes

| Common gap | Stack Trail's approach |
| --- | --- |
| A complete project feels too large to start | One visible waypoint, one weekly outcome, up to three priorities, and recoverable focus sessions |
| “Done” is hard to defend | Artifacts, supporting and counter evidence, decisions, revisions, tests, and outcomes remain linked |
| AI assistance obscures personal contribution | AI contribution, human review, adoption, revision, and rejection are recorded separately |
| Validation and operations are postponed | Four evidence gates, behavior tests, outcome metrics, and cold-start experiments constrain the loop |
| A portfolio has to be rebuilt afterwards | Multiple case narratives and a job-ready package are generated from the project record |

## The trail

```mermaid
flowchart LR
    A["Capability baseline"] --> B["3-day warm-up"]
    B --> C["Personal project"]
    C --> D["Problem gate"]
    D --> E["Solution gate"]
    E --> F["Demo gate"]
    F --> G["Release gate"]
    G --> H["Cold start and outcomes"]
    H --> I["Portfolio and tuning"]
```

Gates are not passed by time spent. They look for inspectable material, evidence-backed conclusions, and a clear human/AI responsibility boundary. Rolling back an earlier gate invalidates downstream claims without deleting the work already captured.

## Real product UI

<p align="center">
  <img src="docs/assets/execution-cockpit.jpg" alt="Stack Trail execution cockpit with one next action, weekly outcome, blocker radar, and gate rehearsal" width="100%">
</p>

<p align="center">
  <img src="docs/assets/capability-map.jpg" alt="Stack Trail capability map with stage, five delivery domains, and next growth actions" width="49%">
  <img src="docs/assets/portfolio.jpg" alt="Stack Trail portfolio generated from real project material" width="49%">
</p>

> These are real local renders populated with synthetic demo content. They contain no real user, company, interview, or project data. The cover is an original generated project asset.

## What is implemented

- A lightweight baseline, three-day warm-up, configurable project, four hard gates, and 16 structured tasks.
- Weekly outcomes, focus sessions, blocker radar, gate rehearsal, retrospectives, and an activity timeline.
- Structured evidence with strength and stance, evidence-linked decisions, anonymous behavior tests, before/after retests, and outcome checkpoints.
- Four AI coaching modes: a critical question, an adjacent example, a rubric review, and a next-action breakdown.
- A server-side model adapter with request validation, context limits, timeouts, truncation disclosure, and a static fallback.
- L0–L3 stages, five delivery domains, six shared spines, portfolio narratives, interview-defense material, and offline exports.
- Versioned local storage, migrations from older schemas, repairable imports, restore points, JSON backups, and Markdown/CSV/HTML exports.

## Quick start

Requirements: Node.js 22+ and npm.

```bash
git clone https://github.com/chenzhiyong1994/stack-trail.git
cd stack-trail
npm ci
npm run dev
```

Open `http://localhost:5173`. No model credentials are required for the product flow or the static coach.

To use a model compatible with the OpenAI Responses API, expose these variables to the server process:

```text
AI_API_KEY=your-server-side-key
AI_MODEL=your-model
AI_BASE_URL=https://api.openai.com/v1
```

See [`.env.example`](.env.example) for the variable names. The application does not automatically load `.env`, and it never sends `AI_API_KEY` to the browser.

Useful commands:

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the Vite client and Express service |
| `npm test` | Run domain, migration, accessibility, and server-boundary tests |
| `npm run build` | Type-check and build the application |
| `npm run check:public` | Scan publishable files for common credentials, personal paths, and direct emails |
| `npm run check` | Run the complete public-release, test, build, and bundle-budget gate |

## Data and privacy boundary

- Project state remains in the current browser by default and can be exported as a backup. The repository contains no account, telemetry, or cloud-sync implementation.
- When a model is configured, only the context needed for the current coaching request is sent to the chosen provider. Remove personal or confidential material first.
- Do not place names, contact details, company secrets, unpublished interview transcripts, API keys, or personal absolute paths in the repository, Issues, screenshots, or model context.
- The interface loads fonts from Google Fonts; project records are not included in those requests.
- Open source does not mean public-SaaS ready. The current architecture is intentionally a single-browser, single-user MVP without authentication, a remote database, or internet-grade rate limiting.

## Project status

Version **0.14.0** is a single-user self-test MVP. The local gate currently covers 83 tests, schema migration and repair, server boundaries, a production build, and gzip bundle budgets. It does not claim production maturity.

The next evidence is deliberately non-technical: completing a real six-to-eight-week project without bypassing the rules, then using those failures to calibrate the rubrics, AI support, and product scope. Community, payments, recruiting transactions, multi-user collaboration, and professional certification are outside the current scope.

## Contributing

The most useful contributions expose a real failure mode: a reproducible state bug, an evidence-chain gap, a rubric false positive, an accessibility problem, a migration failure, a privacy risk, or a small change that makes a complicated workflow easier to understand.

Read [CONTRIBUTING.md](CONTRIBUTING.md) and the [Code of Conduct](CODE_OF_CONDUCT.md) before opening a PR. Report credential, private-material, or unauthorized-access issues through [GitHub Private Vulnerability Reporting](SECURITY.md), not a public Issue.

Stack Trail is available under the [MIT License](LICENSE).
