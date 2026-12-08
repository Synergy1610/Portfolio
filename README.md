# soorya.runs-on.dev

A log-first personal site: a dated stream of things built, broken and learned, plus
projects, a resume and a GitHub contribution graph. Terminal-styled, static, no
tracking, no CMS service.

```
soorya@runs-on.dev:~$ git log --graph --decorate -n 4
```

## Stack

- [Astro](https://astro.build) — static output, content collections
- plain CSS, one global stylesheet (`src/styles/global.css`)
- JetBrains Mono via `@fontsource`
- no client framework; ~40 lines of vanilla JS for the clock, the archive filter
  and the accordion, plus a small scroll-spy and heatmap tooltip

## Local

```bash
npm install
npm run dev        # http://localhost:4321
npm run build      # fetches contributions, then builds to dist/
npm run preview
```

Node 22.23+ is required (Astro 7).

## Control panel

```bash
npm run admin      # http://127.0.0.1:4322
```

A local-only editor. It binds to `127.0.0.1` and writes files directly — no auth,
no database, nothing exposed to the network. Keep `npm run dev` running in another
terminal to see changes live.

Tabs:

| tab | writes to |
| --- | --- |
| `log` | `src/content/log/*.md` |
| `projects` | `src/content/projects/*.md` |
| `now` | `src/data/now.json` |
| `resume` | `public/resume.pdf` + `src/data/resumeFile.json` (upload only) |
| `site` | `src/data/site.json` |

The **publish** button runs `git add -A && git commit && git push`. It needs a
configured git identity and an `origin` remote; otherwise it prints the git error
and changes stay uncommitted.

### Content model

Log entries are markdown files with frontmatter (no body):

```yaml
---
title: "why my prompt printed twice"
date: "2026-12-07"
summary: "wrote a shell that does `cd` and `exit` today…"
draft: false
---
```

`summary` is the whole entry. Backticks become `<code>`. Drafts are hidden from the
site and the archive.

Projects:

```yaml
---
name: "jot"
description: "one-keystroke scratchpad…"
url: "https://github.com/Synergy1610/Jot"
stack: "qt6/qml · rust · kotlin"
status: "shipped"   # shipped | wip | hackathon | shelved
order: 1
featured: true      # false keeps it on /projects/ but off the homepage
draft: false
---
```

`now` is an array of `{ label, value }` rows — any number, delete what you aren't
doing. `resume.json` is the structured resume that `/resume/` renders (it is no
longer edited from the panel; change the file directly if the page content needs
to change). The **resume** tab only uploads a PDF: it is written to
`public/resume.pdf`, recorded in `src/data/resumeFile.json`, served at
`/resume.pdf` and linked from `/resume/`. `site.json` holds the prompt
handle/host, name, bio and footer links.

## Contributions

`scripts/fetch-contributions.mjs` pulls the public calendar page for
`Synergy1610`, bakes levels + per-day counts into `src/data/contributions.json`,
and computes the current-year total. `npm run build` runs it first. If GitHub is
unreachable or the markup changes, the script keeps the last good JSON and the
build continues.

The deploy workflow also runs nightly, so the graph and the "N in 2026" tail stay
fresh without a manual redeploy.

Commit hashes in the log graph are decorative: a stable SHA-1 of each entry id.
They are not real git objects.

## Deploy

1. Create a repo under `Synergy1610` and push `main`.
2. **Settings → Pages → Source: GitHub Actions.**
3. Add the custom domain in **Settings → Pages** (`soorya.runs-on.dev`).
4. At the DNS provider, point `soorya.runs-on.dev` at `synergy1610.github.io`
   (`CNAME` record). `public/CNAME` is already in the build.

The workflow builds on every push to `main`, plus nightly and on manual dispatch.

## Notes

- Dark only. There is no light theme and no `prefers-color-scheme` switch; the
  palette is fixed. Paper/print output for the resume is the only light surface.
- The log currently contains **placeholder entries** beyond the five real ones
  (shell, Jot v3, writing the site, the skill suite, the subdomain). Edit or delete
  them in the admin panel — the `24` older titles are invented scaffolding, not
  facts.
- `src/content/projects/` also has three `placeholder-*` projects with
  `featured: false`, so the homepage “view all” button and `/projects/` have
  something to show. Delete them once you have real projects.
- Projects: the homepage lists only `featured` projects; `/projects/` lists every
  non-draft project, ordered by `order`. The “view all” button appears on the
  homepage whenever something is hidden from it.
- No RSS. The clock in the header is the visitor's local time, rendered client-side
  (the static HTML shows `--:--` until the script runs).
- Resume: `/resume/` is generated from `resume.json` and has print styles; the
  button calls `window.print()` for a clean PDF. The homepage date is the uploaded
  PDF's date when there is one, otherwise `site.resumeUpdated` (DD-MM-YYYY).
