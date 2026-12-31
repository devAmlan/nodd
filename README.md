<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo-dark.svg" />
    <img src="assets/logo-light.svg" alt="Nodd" width="220" />
  </picture>
</h1>

<p align="center"><strong>Import a Figma file, edit it with AI, approve each change, and get React code.</strong></p>

<p align="center">Nothing changes until you nod.</p>

<p align="center">
  <img src="https://img.shields.io/badge/status-in%20development-111111?style=flat-square" alt="Status: in development" />
  <img src="https://img.shields.io/badge/runs%20in-the%20browser-111111?style=flat-square" alt="Runs in the browser" />
  <img src="https://img.shields.io/badge/output-React%20%2B%20Tailwind%20%2B%20TypeScript-111111?style=flat-square" alt="Output: React, Tailwind and TypeScript" />
</p>

Nodd is a design editor that runs in your browser. Drop in a `.fig` file, ask AI to change it, and review every edit on the canvas before it lands. When you are happy, download the code or have it opened as a pull request in your repo.

> [!NOTE]
> Nodd is in early development. This README describes version 1. The [roadmap](#roadmap) shows what works today.

## Why Nodd

Most AI design tools write straight to your design. If the result is wrong, you undo the whole turn and lose the good parts with the bad.

Nodd treats an AI edit like a pull request. Each change is outlined and labelled, and you accept or reject it on its own.

## Features

- **Figma import.** Open a `.fig` file and pick the frames you want. A report lists anything that was simplified or replaced, so no layer goes missing silently.
- **Reviewable AI edits.** Ask for a change to a frame or a single layer. The AI works on a draft, and you decide what reaches your design.
- **Editing by hand.** Select, move, resize, restyle and reorder layers, with auto layout and full undo.
- **Automatic design checks.** Each AI edit is checked for overflow, low contrast, tiny text and uneven spacing.
- **Code you can keep.** Download a typed React and Tailwind project, or copy a single component.
- **Optional GitHub build.** Connect a repo, and the agent adapts the code to your components and opens a pull request. It never writes to your default branch.
- **Your model or ours.** Start on a free model, or use your own Gemini, OpenAI, Anthropic or OpenRouter key.
- **MCP server.** Let Claude Code or Codex propose edits that go through the same review.

## How it works

1. **Import** a `.fig` file, describe a design, or open the sample.
2. **Ask** for a change, such as "Make this pricing card dark and highlight the middle plan."
3. **Review** each change on the canvas. Accept what works and reject the rest.
4. **Adjust** anything by hand.
5. **Get the code** as a download or a pull request.

## Getting the code

|  | Download | Connect a repo |
| --- | --- | --- |
| **You get** | A ZIP with a small Vite project | A pull request |
| **Sign-in** | None | GitHub |
| **Uses AI** | No | Yes, to match your components and theme |
| **Best for** | Trying Nodd or starting fresh | Adding a design to an existing app |

Output is React, Tailwind and TypeScript. A connected repo must already use React and Tailwind.

## Architecture

```mermaid
flowchart TB
  subgraph Browser
    Importer[".fig importer<br/>Web Worker"] --> Canvas["Editor canvas<br/>nodes drawn as HTML"]
    Canvas --> Output["Code output<br/>ZIP or pull request"]
  end
  subgraph Cloudflare
    API["Worker API"] --> Doc["Document object<br/>validates and orders edits"]
    Doc --> Storage["R2 and D1"]
  end
  Canvas <-->|"edits and proposals"| Doc
  Doc <--> Models["Gemini, Workers AI<br/>or your own model"]
  API <--> GitHub["GitHub, optional"]
  MCP["MCP clients"] --> API
```

- **A node tree is the source of truth.** HTML is only how it is drawn, so the browser handles layout and there is no custom rendering engine.
- **Every edit is an operation that can be reversed.** Manual edits, AI edits and MCP edits share one path, which makes undo and per-change review possible.
- **The agent never touches the saved design.** Its tools write to a draft. Only your approval applies a change.

### Agent tools

| Tool | What it does |
| --- | --- |
| `get_tree` | Reads a frame or layer in a compact form |
| `find_nodes` | Finds layers by name, text or type |
| `write_html` | Adds or replaces a section using a limited set of HTML and CSS |
| `update_nodes` | Changes many layers in one call, all or nothing |
| `move_nodes` | Changes the parent or order of layers |
| `delete_nodes` | Removes layers |
| `check_design` | Lists layout and contrast problems |

## Tech stack

| Area | Technology |
| --- | --- |
| Frontend | React 19, TypeScript, Vite, Tailwind CSS 4 |
| API | Hono on Cloudflare Workers |
| Live documents | Cloudflare Durable Objects, WebSockets |
| Storage | Cloudflare R2 and D1 |
| AI | Vercel AI SDK, Gemini, Workers AI |
| MCP | MCP TypeScript SDK |
| `.fig` parsing | kiwi-schema, fflate, fzstd |
| Change tracking | mutative |
| Validation | Zod |

## Run it locally

You need Node.js 22 or newer and pnpm.

```sh
git clone https://github.com/devAmlan/nodd.git
cd nodd
pnpm install
cp .dev.vars.example .dev.vars
pnpm dev
```

Add your settings to `.dev.vars`:

| Variable | Needed for |
| --- | --- |
| `GEMINI_API_KEY` | AI edits on the default model |
| `TURNSTILE_SECRET_KEY` | Bot protection on a public deployment |
| `GITHUB_APP_ID`, `GITHUB_APP_PRIVATE_KEY` | The optional GitHub build |

Importing, manual editing and code download work without any keys.

## Privacy

- **Free models:** Google may use prompts and designs sent to the free Gemini tier to improve its products, and people may review them. Do not use confidential designs with it.
- **Your own key:** it stays in the open tab's memory. It is sent with each request and is never saved or logged.
- **Private repos:** their code is never sent to the free Gemini tier. Building in a private repo needs your own key.
- **GitHub access:** the app is installed only on the repos you pick, and it cannot edit workflow files.

## Limits in version 1

- Edits are not saved back to `.fig` or synced with Figma.
- Component instances become normal layers on import.
- Vectors are shown but cannot be edited point by point.
- There is no real-time collaboration.
- Editing needs a computer. Phones can open shared designs.

## Roadmap

- [ ] Import test: one real `.fig` frame drawn as HTML
- [ ] Editor core: canvas, layers, properties, undo
- [ ] Full `.fig` import with a report
- [ ] AI edits with per-change review
- [ ] Bring your own model
- [ ] Code download
- [ ] GitHub pull requests
- [ ] Public demo
- [ ] MCP server

## Acknowledgments

Nodd learned from these projects:

- [chort](https://github.com/deeflect/chort), for HTML canvases and design checks returned with every write
- [OpenPencil](https://github.com/open-pencil/open-pencil), for batched agent edits and `.fig` support
- [Tidy](https://github.com/tidydesigns/tidy), for importing `.fig` files into a DOM canvas
- [Doan](https://github.com/SinhyeokKang/doan-design), for pointing at an element and asking for a change
- [Kiwi](https://github.com/evanw/kiwi) by Evan Wallace, the binary format inside `.fig` files

Nodd is an independent project. It is not affiliated with or endorsed by Figma, Inc.

## License

Not chosen yet. Until a license is added, all rights are reserved.
