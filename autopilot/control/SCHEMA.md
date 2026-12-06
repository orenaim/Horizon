# Horizon Control — data the page and the agents share

Horizon Control is a private claude.ai artifact (the owner's phone dashboard). Its page source
is `autopilot/control/index.html`; its slug is in `autopilot/control/ARTIFACT`. Agents read and
write its database with the claude-artifacts tools `db_get`, `db_list`, `db_query`, `db_write`
(load them with ToolSearch "claude-artifacts db"), always passing that slug.

**Everything written here is for the owner's eyes: plain language only.** No PR numbers, branch
names, file names, commits, CI, or code. Say what a player gets, not how it was built.

## `status/board` (one document, agents overwrite it whole at the end of every run)

```json
{
  "updatedAt": "2026-12-05T16:10:00-08:00",
  "updatedBy": "Designer | Builder | QA",
  "headline": "One sentence: what's happening right now.",
  "now": {
    "title": "Touchdown report card",
    "why": "Why it's fun, one line.",
    "stage": "idea | building | testing | your-turn | live",
    "note": "Plain progress note, e.g. 'Card works on runways; tuning the star thresholds.'"
  },
  "next": [ { "title": "...", "why": "...", "size": "small | medium | large" } ],
  "shipped": [ { "date": "2026-12-05", "title": "...", "what": "What a player gets." } ],
  "liveUrl": "https://orenaim.github.io/Horizon/",
  "previewUrl": "https://orenaim.github.io/Horizon/preview/  (only while something is in testing / your-turn, else omit)"
}
```
`now` is omitted when nothing is in flight. `next` holds up to 6 items, `shipped` the latest 8.

## `control/settings` (the owner's switches; the page writes, agents only read)

```json
{ "paused": true, "at": "ISO time" }
```
If `paused` is true, treat it exactly like `autopilot/PAUSE`: do nothing this run.

## `asks/<id>` (questions for the owner; agents create, the page answers)

```json
{
  "kind": "decision | try-this",
  "title": "Short title",
  "question": "The question in one or two sentences.",
  "context": "Optional: what it affects, what you'd do by default.",
  "options": ["Playful stars", "Dry numbers"],
  "tryUrl": "https://… (try-this only: the preview link)",
  "createdAt": "ISO time", "by": "Designer",
  "status": "open | answered | closed",
  "answer": { "choice": "Playful stars", "text": "free text or voice", "at": "ISO time" },
  "outcome": "What the team did with the answer (agents fill this, then set status closed)."
}
```
Use ids like `2026-12-05-landing-tone`. At most 3 open asks at once.

## `notes/<id>` (the owner's voice/text instructions; the page creates, agents handle)

```json
{
  "text": "the raw words",
  "items": [ { "text": "Move photo mode up", "kind": "idea | change | priority | bug | other" } ],
  "createdAt": "ISO time",
  "status": "new | seen | done",
  "reply": "Agent's plain-language reply, e.g. 'Photo mode is now #2.'",
  "handledAt": "ISO time"
}
```
Agents: handle every `new` note (update ROADMAP/INBOX accordingly), then `update` it with
`status`, `reply`, `handledAt`. Notes and answers from the owner override the roadmap.

## Mirroring

`autopilot/*.md` stay the agents' working files. The board and asks mirror them in plain
language; when the owner answers on the page, copy the answer into `INBOX.md` under "Answered".
