# PRD: Nodd, a web design editor with Figma import and AI edits

Dec 31, 2026 · @Amlan

Drop in a Figma file, edit it with AI, approve each change, then download it as React, Tailwind and TypeScript or have the agent build it in your GitHub repo. V1 is a free, public portfolio project that a stranger can try in two minutes without signing up.

## Product summary

Most AI design tools ask you to trust the agent and undo the whole turn if it goes wrong. Nodd shows each AI change on the canvas, and nothing lands until you give it the nod.

- **For:** developers and designers who have a Figma file and want it changed and built in their React app.
- **Also for:** recruiters and engineers judging the project. They get a working link, a sample file and no signup.
- **Closest products:** chort (local Mac canvas for agents), Doan (HTML canvases in a repo), OpenPencil and Tidy (editors that already import `.fig`).
- **What is different:** nothing to install, a real Figma file as the starting point, control over every AI change, and working code at the end, as a download or a pull request.

**V1 succeeds when** a first-time visitor can open the sample, ask for a change, accept two edits, reject one, adjust spacing by hand and download code that runs, in about two minutes and without help. Connecting a repo is optional, and gives a pull request that builds.

## Scope

Import, reviewable AI edits and code output are the project. Everything else can shrink to protect them.

| Area | In v1 | Not in v1 |
| --- | --- | --- |
| Editor | Select, move, resize, layers, properties, undo, auto layout | Pen tool, rulers, plugins |
| Figma | Import a copy of a `.fig` file | Saving to `.fig`, live sync with Figma |
| Components | Flattened into normal layers on import | Variants, overrides |
| AI | In-app chat, per-change review, automatic checks, free models or the visitor’s own | Image generation |
| Output | React, Tailwind and TypeScript, as a download or an optional GitHub pull request | Other frameworks, other CSS systems, changes synced back from code |
| Repos | Public repos on the free models; private repos with the visitor’s own API key | GitLab, Bitbucket, creating a new repo |
| Accounts | Anonymous designs with a private edit link and a read-only share link; GitHub only to build | Separate login, teams, billing, multiplayer |

If time runs short, cut the MCP server first, then the share link, then the GitHub build. The download still delivers the code.

## Screens

The product is one editor with three short steps around it.

| Screen | What is on it | Main action |
| --- | --- | --- |
| Start | Upload `.fig`, describe a design, or open the sample | Open the sample |
| Import | Page and frame picker with thumbnails, privacy notice | Import selected frames |
| Import report | What converted, what was simplified, which fonts were replaced | Open in editor |
| Editor | Layers on the left, canvas in the middle, properties and chat on the right | Edit or ask AI |
| Model settings | Free model with edits left today, or provider and key for the visitor’s own model | Use my model |
| Review | Changes outlined on the canvas, a list of them, before/after toggle | Accept or reject |
| Get the code | Code preview and two choices: download or connect a repo | Download |
| Connect repo (optional) | GitHub sign-in, repo picker, base branch, React and Tailwind check | Connect |
| Build (optional) | Agent progress, files it read, a diff of new and changed files | Open pull request |
| Shared view | Read-only canvas | Make a copy |

Review happens inside the editor, not on a separate page. On phones, v1 shows the shared view only and asks people to edit on a computer.

## Requirements

Numbers here are proposed targets, to be adjusted after the first import test.

### Editor

- Pan, zoom, click-select, multi-select, drag, resize, reorder, duplicate and delete.
- Edit text in place. Edit size, spacing, fill, border, radius, shadow and type in the properties panel.
- Auto layout supports direction, gap, padding, alignment, and fixed, hug or fill sizing.
- **Done when:** dragging feels smooth with 500 layers on screen, and undo then redo returns exactly the same document.

### Figma import

- Accept `.fig` files up to 30 MB. Parse them in a Web Worker so the page never freezes.
- Convert frames, groups, text, rectangles, ellipses, images, solid and gradient fills, borders, shadows and auto layout.
- Show vectors as SVG. Flatten component instances. Replace missing fonts and report each one.
- Never drop a layer silently: anything unsupported appears in the import report.
- **Done when:** five real `.fig` files import without a crash, and their main frames look right beside the Figma originals.

### AI edits with review

- The user can ask about the whole frame or a selected layer.
- Edits arrive as a proposal. The saved design does not change until the user accepts.
- Related edits are grouped under a plain label, such as “Highlight the middle plan”.
- Accept or reject one change or all of them. Accepted changes undo like any other edit.
- Rejecting a change also rejects the changes that depend on it, and says so.
- If the user edits the same property first, their edit wins and the AI change is marked out of date.
- **Done when:** any mix of accepts and rejects leaves a valid document.

### Get the code

Both options start from the same React, Tailwind and TypeScript code. Download is the default and needs no sign-in, repo access or AI.

**Option 1: Download**

- Download a ZIP with a small Vite project: typed `.tsx` components, the Tailwind theme, images and a short README.
- Generate it with ordinary code, so it works even when the AI quota is used up.
- Let the user copy a single component instead of the whole project.
- **Done when:** the project passes type checking, runs after `npm install`, and closely matches the canvas.

**Option 2: Connect a repo (optional)**

- Connect through a GitHub App installed only on the repos the user picks.
- Confirm the repo uses React and Tailwind before starting. If not, explain why and offer the download.
- Write TypeScript by default. If the repo uses plain JavaScript, match it.
- Build one frame at a time. Reuse the repo’s components, Tailwind theme and folder style where they fit.
- Show a full diff before anything is written. The user can ask for changes or cancel.
- Push to a new branch and open a pull request. Never write to the default branch.
- Do not change workflows, lockfiles, environment files or dependencies in v1.
- Link to a sample pull request, so people can see the result before giving access.
- **Done when:** pull requests in three different React and Tailwind repos build without manual fixes and closely match the canvas.

## Architecture

Each design has one Cloudflare Durable Object that validates, orders and saves every edit. The browser does layout and measuring, so there is no rendering engine to build.

![Diagram: Every edit passes through one document object (System architecture · browser, Cloudflare and models)](images/chart-b852e6a9b02855f5.png)

+ Browser
  + .fig importer · Runs in a Web Worker · Turns layers into nodes · Writes the import report
  + Editor canvas · Draws nodes as HTML · Measures and checks layout · Shows changes for review
  + Code output · React, Tailwind, TypeScript · Download as a ZIP · Or a pull request
+ Cloudflare
  + Worker API · Uploads and GitHub access · Limits and region check · MCP endpoint
  + Document object (highlighted) · One per design · Validates and orders edits · Runs the agent loop
  + Storage · R2: images and snapshots · D1: links and usage counts
+ GitHub · Optional: opens a PR
+ MCP · Claude Code · Codex
+ Gemini 3.8 Flash · Default free model · Or the visitor’s own model
+ Workers AI · Backup when quota ends · EEA, UK, Swiss visitors
+ .fig importer → Editor canvas
+ Editor canvas → Code output
+ Editor canvas ↔ Document object: edits and proposals, live
+ Worker API → Document object
+ Document object → Storage
+ Worker API ↔ GitHub
+ MCP → Worker API
+ Document object ↔ Gemini 3.8 Flash
+ Gemini 3.8 Flash ⇢ Workers AI

**Stack:** React 19, TypeScript, Vite and Tailwind 4 in the browser; Hono on Cloudflare Workers, with Durable Objects, R2 and D1; Vercel AI SDK for models and tool calls; the MCP TypeScript SDK; mutative for change tracking and undo; kiwi-schema, fflate and fzstd for reading .fig files; a GitHub App for repo access; Zod for validation. A single `ModelProvider` interface hides which model answered.

## Data model

The node tree is the source of truth, and HTML is only how it is drawn. Every edit, by hand or by AI, is an operation on that tree. That one rule gives undo, review and live updates the same foundation.

```ts
type DesignNode = {
  id: string
  type: 'frame' | 'text' | 'rect' | 'ellipse' | 'image' | 'vector'
  name: string
  parentId: string | null
  order: string                    // sort key among siblings
  position: 'flow' | 'absolute'
  x?: number; y?: number
  width: Size; height: Size
  layout?: { direction: 'row' | 'column'; gap: number;
             padding: [number, number, number, number];
             align: string; justify: string }
  style: { fills: Paint[]; border?: Border; radius?: number;
           shadows?: Shadow[]; opacity?: number }
  text?: { content: string; font: FontStyle }
  assetId?: string                 // image or SVG in R2
}

type Size = { mode: 'fixed'; value: number } | { mode: 'hug' } | { mode: 'fill' }

type Operation =
  | { op: 'create'; node: DesignNode }
  | { op: 'update'; id: string; before: Partial<DesignNode>; after: Partial<DesignNode> }
  | { op: 'move'; id: string; from: Place; to: Place }
  | { op: 'delete'; nodes: DesignNode[] }

type Place = { parentId: string | null; order: string }

type Proposal = {
  id: string
  baseVersion: number
  prompt: string
  changes: { id: string; label: string; ops: Operation[];
             dependsOn: string[];
             status: 'pending' | 'accepted' | 'rejected' | 'outdated' }[]
}
```

Each operation stores enough of the old state to reverse itself. Validate every operation with Zod before applying it, whether it came from the UI, the in-app agent or MCP.

A repo build is stored separately, so a failed build never touches the design.

```ts
type RepoBuild = {
  id: string
  frameId: string
  designVersion: number
  repo: string                     // owner/name
  baseBranch: string
  baseCommit: string               // detects a repo that moved on
  files: { path: string; before: string | null; after: string }[]
  status: 'reading' | 'writing' | 'review' | 'opened' | 'failed'
  pullRequestUrl?: string
}
```

## AI agent

The agent edits through seven narrow tools. They change a draft, never the saved design, and the user approves each change.

| Tool | What it does |
| --- | --- |
| `get_tree` | Returns a frame or layer in a compact form, to a chosen depth |
| `find_nodes` | Finds layers by name, text or type without loading the whole tree |
| `write_html` | Adds a section, or replaces one, from a limited set of HTML and inline CSS |
| `update_nodes` | Changes properties or text on many layers in one call |
| `move_nodes` | Changes the parent or order of layers |
| `delete_nodes` | Removes layers |
| `check_design` | Lists overflow, low contrast, tiny text and uneven spacing for a frame |

The model writes HTML because models handle it better than custom JSON. The app converts that HTML into nodes, so the node tree stays the source of truth.

**Rules for the tools**

- `write_html` accepts basic layout, text and image tags with inline CSS the editor supports. Scripts, event handlers and outside links are removed, and the result says what was ignored.
- A replaced layer keeps its ID, so the review can show what changed.
- `update_nodes`, `move_nodes` and `delete_nodes` take a list and apply all of it or none of it.
- Every write returns the design problems it caused, so the agent does not need a separate check.
- A rejected call names the bad field, lists the accepted ones and gives a short example.
- If the user changed the same property since the agent last read it, the write is refused and names what to read again.

**One edit, step by step**

1. Send the prompt, the selected layer, a compact tree of its frame and the tool list to the model.
2. Validate each tool call, then apply it to the draft and draw the draft on the canvas.
3. Return the result with any design problems found.
4. Repeat until the agent is done. Run `check_design` once on the whole frame and allow one round of fixes.
5. Group the changes, label them and hand them to the user for review.

Stop after 10 model requests per edit, and tell the agent to wrap up when 3 are left. Stop at once if the user presses Stop, and keep the valid changes for review. The checks run in the visitor’s open tab, where the browser has already measured the layout, so no server-side browser is needed.

Screenshots for the agent are not in v1, because images use more of the free quota. Add them later for visitors using their own model.

This design borrows from two open codebases. [chort](https://github.com/deeflect/chort/tree/main/src/core/tools) writes HTML, returns problems with each write and refuses conflicting edits. [OpenPencil](https://github.com/open-pencil/open-pencil/tree/master/packages/core/src/tools) batches edits and warns the agent before its step limit. Both write straight to the design and undo a whole turn; per-change approval is this product’s own addition.

Text inside an imported file is design content, never an instruction to the agent. The tools can only touch the open document.

The MCP server exposes the same tools to Claude Code or Codex through a private link. Its edits go through the same review, and the design must be open in a tab.

### Repo build

Code generates the first draft and the model adapts it to the repo. This keeps the layout accurate and uses far fewer tokens than asking a model to write everything.

1. Take the same generated code that the download uses. No AI is involved so far.
2. Read `package.json`, the Tailwind theme and the file list, then up to 8 relevant components.
3. Ask the model to swap in matching components and theme values, and to follow the repo’s file style.
4. Check that the code parses, imports exist and only allowed paths changed. Allow one repair attempt.
5. Show the diff. After approval, create the branch, commit and pull request.
6. Show the repo’s own CI result on the build screen, when it has one.

| Tool | What it does |
| --- | --- |
| `list_files` | Lists paths in the connected repo |
| `read_file` | Reads one file within the size limit |
| `propose_files` | Adds new or changed files to the diff |

The model cannot commit, push or open a pull request. Only the user’s approval does that. The app does not run the repo’s code, so a passing build is confirmed by CI or on the user’s machine. Text inside repo files is data, never an instruction.

## Models and zero-cost plan

Visitors start on a free model and can switch to their own at any time. The project’s bill stays at zero because neither free provider has billing turned on.

| Option | Limit | Used when |
| --- | --- | --- |
| Gemini 3.8 Flash | Shown per project in AI Studio; [community estimate](https://klymentiev.com/blog/gemini-api-free-tier) of 10 requests a minute and 1,500 a day | Default free model |
| Workers AI, Gemma 4 26B | [10,000 neurons a day](https://developers.cloudflare.com/workers-ai/platform/pricing/), about 75 edits | Gemini quota is used up, or the visitor is in the EEA, UK or Switzerland |
| Visitor’s own model | Set by their provider; no daily limit in the app | The visitor adds a key, for better edits, more edits or private repos |

The edit estimate assumes 10,000 input and 1,500 output tokens per edit. A repo build reads more and will cost several edits’ worth, so measure both before relying on these limits.

**Limits:** 5 AI edits and 1 repo build per visitor per day, a global daily cap, and Cloudflare Turnstile before the first edit. API keys stay in the Worker.

### Bring your own model

Anyone who finds the free models too weak can use a stronger one with their own key.

- Support Gemini, OpenAI, Anthropic and OpenRouter in v1. Do not accept custom server addresses, which could be used to reach private systems.
- When a key is added, run a small tool-calling test and say whether the model works with the editor.
- Keep the key in the open tab’s memory only. Send it with each request, never save or log it, and clear it on close or “Remove key”.
- Show the model name and tokens used for each edit, because the visitor is paying.
- If their provider fails, show its error. Never switch to a free model without asking.
- After two failed or fully rejected edits on a free model, suggest trying another model.

### When a quota runs out

Only free AI edits stop. Importing, manual editing, review and code download keep working.

| What happened | What the app does | What the visitor sees |
| --- | --- | --- |
| Too many requests this minute | Waits and retries twice | “Busy, retrying” |
| Gemini’s daily quota is used up | Restarts the edit on Workers AI | A small note naming the backup model |
| The visitor used their 5 edits | Pauses free AI for that visitor | When edits return, plus “Use my model” |
| Both free quotas are used up | Pauses free AI for everyone | When edits return, “Use my model”, and a recorded sample edit labelled as recorded |
| Quota ends during an edit, with no backup left | Keeps the valid changes made so far | An “Incomplete” proposal they can still review |
| Quota ends before a repo build | Skips the AI step | A choice: open the pull request with the plain generated code, or wait |

- Check and reserve quota before an edit starts, so most edits do not fail halfway.
- Run one AI edit at a time per visitor. Failed edits do not count towards their limit.
- Hold back 20% of the daily quota for first-time visitors, so one busy day does not break the demo for a recruiter.
- Count usage by signed cookie and hashed IP address, so clearing cookies does not reset the limit.
- Alert the project owner at 80% of the daily quota.
- **Done when:** each row above has been tested by forcing that failure, and no case shows a blank screen or loses work.

**Google’s free-tier terms** affect a public link, so read [the full terms](https://ai.google.dev/gemini-api/terms) before launch:

- Apps offered to users in the EEA, UK or Switzerland must use the paid tier. The Worker sends those visitors to Workers AI.
- Google may use prompts and responses to improve its products, and people may review them. The import and connect screens must say so.
- For that reason, private repo code never goes to the free Gemini tier. Private repos need the visitor’s own API key.
- The terms exclude consumer use and apps likely to be used by people under 18.

**Model test:** run the same 20 edit requests through Gemini 3.8 Flash, Gemini 3.5 Flash-Lite and Gemma 4 26B. Compare valid tool calls, requests per edit and how many changes you would accept. Publish the results in the README.

## Milestones

The riskiest part comes first. Do not start a milestone until the one before it passes its test.

| Milestone | Build | Passes when |
| --- | --- | --- |
| 0. Import test | Load one real `.fig` and draw one frame as HTML | The frame is recognisably right beside Figma |
| 1. Editor core | Node tree, operations, canvas, panels, undo, saving | A pricing card can be built by hand, and a reload keeps it |
| 2. Import | Frame picker, conversion, images, report | Five real files import with nothing dropped silently |
| 3. AI review | Tools, free models, bring your own model, draft canvas, accept and reject | 16 of 20 test requests give a valid proposal |
| 4a. Code download | Frame to React, Tailwind and TypeScript without AI, packed as a ZIP | The downloaded sample type-checks and runs |
| 4b. GitHub build (optional path) | GitHub App, repo reading, model step, diff, pull request | Pull requests build in three different repos |
| 5. Launch | Sample file, sample pull request, quota handling, share link, demo video, README | Three people finish the two-minute flow without help, and every quota case passes |
| 6. MCP | Same tools for Claude Code and Codex | Claude Code makes an edit that appears for review |

## Risks and open questions

| Risk | Response |
| --- | --- |
| Figma changes the `.fig` format, which it treats as internal | Use a maintained parser, keep sample files as tests, show a clear error |
| Imported text wraps differently from Figma | Bundle common Google Fonts and report replacements |
| Free models return poor or invalid edits | Bring your own model; also narrow tools, validation, one repair attempt and the 20-request test |
| The agent writes code that breaks a repo | Pull request only, diff approval, path limits, the repo’s own CI |
| Repos vary too much to support | React and Tailwind only; test on Vite and Next.js first |
| People hesitate to give repo access | Connecting is optional: download the code instead. Those who connect pick single repos and grant minimum permissions |
| A GitHub token leaks | Short-lived installation tokens created in the Worker, never sent to the browser or model |
| Someone uses up the daily quota | Per-visitor limit, Turnstile, 20% held back for new visitors, backup model, bring your own model |
| The editor grows into a full Figma clone | Hold the “Not in v1” column until milestone 5 passes |

**GitHub App permissions:** Metadata read, Contents read and write, Pull requests read and write, Checks read. Leave out Workflows, which GitHub requires separately for [editing workflow files](https://docs.github.com/en/apps/creating-github-apps/registering-a-github-app/choosing-permissions-for-a-github-app).

**To decide**

- [ ] Which domain will Nodd use? A Mumbai networking startup founded in 2016 has the same name and uses noddapp.com, so check trademarks before any commercial launch. Avoid “Fig” or “Figma” in the name.
- [ ] Reuse Tidy’s Apache-2.0 importer with its notices, or write one on top of `openfig-core`?
- [ ] Is the repository public from day one, and under which licence?
- [ ] How long are anonymous documents kept? Proposed: 30 days after the last edit.
- [ ] Do the free limits of Durable Objects, R2 and D1 cover expected traffic?
- [ ] What is the target launch date?

## Sources

- Products: [chort](https://chort.design/), [Doan](https://doan.design/), [OpenPencil](https://openpencil.dev/), [Tidy](https://tidydesign.co/)
- Code: [chort architecture](https://github.com/deeflect/chort), [Tidy importer](https://github.com/tidydesigns/tidy/tree/main/packages/design), [OpenPencil `fig` package](https://github.com/open-pencil/open-pencil/tree/master/packages/fig)
- Limits and terms: [Workers AI pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/), [Gemini API terms](https://ai.google.dev/gemini-api/terms), [Gemini free-tier estimates](https://klymentiev.com/blog/gemini-api-free-tier)
- `.fig` format: [Evan Wallace’s file parser](https://madebyevan.com/figma/fig-file-parser/)
