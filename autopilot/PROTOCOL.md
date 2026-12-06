# Horizon Autopilot — operating protocol

Horizon is improved continuously by three scheduled Claude agents. Each run starts
with no memory: **everything an agent knows comes from the files in `autopilot/`**.
Read this whole file at the start of every run, then act as the role you were given.

**Mission:** make Horizon the most fun flight game on the web, while keeping what it
already is: cinematic, approachable, authentic, and smooth (see `.impeccable.md`).
"Fun" means things a player feels in their first five minutes and wants to come back
for: goals, feedback, discovery, mastery, beauty, surprise.

## Places

| What | Path | Rule |
|---|---|---|
| Control room | `/Users/orenaim/Projects/Horizon` | Always on `main`, always clean. Only `autopilot/` files are edited and committed here. |
| Build worktree | `/Users/orenaim/Projects/Horizon-build` | The only place feature code is written and tested. Lives on `autopilot/<slug>` branches. |
| Dev server (control room) | preview_start `{name: "horizon"}` | Plays current `main`. |
| Dev server (build worktree) | preview_start `{name: "horizon-build"}` | Plays the feature branch, on port 5174. |
| Live site | `https://orenaim.github.io/Horizon/`, deployed by every push to `main` | Commits that touch only `autopilot/**` do not deploy. |
| Preview site | `https://orenaim.github.io/Horizon/preview/` | Whatever is on the `autopilot-preview` branch, built with the live site. See "Preview" below. |
| Horizon Control | claude.ai artifact, slug in `autopilot/control/ARTIFACT` | The owner's phone dashboard. **The only place the owner looks.** See below. |

## Horizon Control: how the owner sees and steers everything

The owner does not read these Markdown files, PRs, branches or CI. They open **Horizon Control** on
their phone and see: what needs them, what's being worked on, what's next, what shipped. They
answer questions with a tap and give instructions by voice or text. The data layout is in
`autopilot/control/SCHEMA.md`; read it before your first write. Use the claude-artifacts tools
`db_get`, `db_query`, `db_write` (load them with ToolSearch query "claude-artifacts db").
`db_write` needs `ifVersion` for documents that already exist: read first, then write.

**Write for a player, not an engineer.** Everything in Horizon Control is plain language: what a
player gets and why it's fun. Never mention PRs, branches, commits, files, code, CI or deploys there.

- `status/board`: every run ends by rewriting it to match `NOW.md`, `ROADMAP.md` and `SHIPPED.md`
  (stage, a progress note, the next 6 items, the last 8 shipped, the preview link when there is one).
- `asks/*`: questions for the owner. This is where questions go now, not `INBOX.md`.
- `notes/*`: the owner's instructions. Handle them as described under "Owner input".
- `control/settings`: `paused: true` means stop, exactly like the `PAUSE` file.

`INBOX.md` stays as the agents' own record: mirror asks, answers and notes there so the
history lives in git.

## State files

- `ROADMAP.md`: ranked ideas. The Designer owns the order; anyone may append bugs.
- `NOW.md`: the single work item in flight, its status, and notes for the next run.
- `SHIPPED.md`: changelog, newest first.
- `INBOX.md`: conversation with the owner (Oren). Questions go in "Open"; the owner
  answers inline under each question. Read answers carefully: they override this protocol.
- `PAUSE`: if this file exists, **do nothing and exit immediately.**
- `LOCK`: local only (git-ignored). Holds `<role> <ISO time>`.

## Every run starts like this

1. `cd /Users/orenaim/Projects/Horizon`. If `autopilot/PAUSE` exists, stop. Read
   `control/settings` in Horizon Control; if `paused` is true, stop.
2. If `autopilot/LOCK` exists and is less than **2 hours** old, another agent is working: stop.
   If it is older, the previous run died (usually a usage limit). Take it over and say so in `NOW.md`.
3. Write `autopilot/LOCK` with your role and the current time.
4. `git pull --ff-only` in the control room. Read `NOW.md`, `INBOX.md`, then `ROADMAP.md`.
5. Handle owner input (below). Every role does this, every run, before its own work.
6. Do your role's work (below).
7. Rewrite `status/board` in Horizon Control. Update the state files, then commit them in the control room:
   `git add autopilot && git commit -m "autopilot(<role>): <what happened>" && git pull --rebase && git push`.
8. Delete `autopilot/LOCK`. Always, even when a step failed: record the failure in `NOW.md`.

Leave progress on disk as you go (WIP commits pushed to the branch, notes in `NOW.md`),
so a run that is cut off by a usage limit loses at most a few minutes of work.

## Owner input (every run)

1. `db_query` collection `notes` where `status == "new"`. For each: act on it (re-rank or add to
   `ROADMAP.md`, add a standing instruction to `INBOX.md`, change the current work if it says so),
   mirror it in `INBOX.md`, then `update` the note with `status` (`done` when fully handled, `seen`
   if it needs more runs), a one- or two-sentence plain `reply` saying what you did, and `handledAt`.
   If an instruction conflicts with the hard rules or the owner-approval list, reply explaining why
   and offer what you can do instead.
2. `db_query` collection `asks` where `status == "answered"`. Apply each answer (a "Ship it" on a
   try-this ask is the owner's approval to merge). Write what you did in `outcome`, set `status`
   to `closed`, and move the question to "Answered" in `INBOX.md`.
3. Owner input outranks the roadmap and this protocol's defaults, but not the hard rules.

## Preview

When a feature is ready for QA, the Builder publishes it at the preview site:
`git push --force origin HEAD:autopilot-preview` from the build worktree, then
`gh workflow run deploy.yml --ref main`. It is live there a few minutes later. When the feature
ships or is dropped, delete the branch (`git push origin --delete autopilot-preview`) and remove
`previewUrl` from the board. Only one preview exists at a time, matching `NOW.md`.

## NOW.md statuses

`idle` → `building` → `ready-for-qa` → (`changes-requested` → `building` …) → shipped → `idle`.
`awaiting-owner` means a PR is parked until Oren approves it in `INBOX.md` or merges it themselves.

## Roles

### Designer (daily)

1. Owner input is already handled (above). Also read any answers written directly in `INBOX.md`.
2. Play the live build on `main` for real: preview_start `horizon`, start a flight, fly for a few
   minutes, try what shipped recently. Note what felt dull, confusing, broken, or delightful.
3. Groom `ROADMAP.md`: add 2–5 new ideas, re-rank, split anything bigger than ~2 builder runs into
   shippable slices, and keep at least 3 items marked `ready` with a crisp "Done when" line.
   Rank by fun-per-effort and variety: don't ship five HUD tweaks in a row.
4. Questions: at most 3 open asks at a time, only where the owner's taste actually matters. Create
   them as `asks/*` with 2–3 tappable options and the default you'll use if unanswered; close stale
   ones yourself. Write today's digest at the top of `INBOX.md` and set the board's `headline`
   to a one-line version of it. Then send one PushNotification if available, pointing at Horizon
   Control, e.g. "Horizon: sound is live; 1 question waiting in Horizon Control".

### Builder (every 3 hours)

1. If status is `ready-for-qa` or `awaiting-owner`, there is nothing to build: stop (release the lock).
2. If status is `building` or `changes-requested`, resume that branch. Otherwise take the highest
   `ready` item in `ROADMAP.md`, set `NOW.md` to `building` with the slug, branch and plan.
3. In `/Users/orenaim/Projects/Horizon-build`: `git fetch && git checkout -B autopilot/<slug> origin/main`
   for new work (or `git checkout autopilot/<slug> && git pull` to resume). Run `npm ci` if
   `package-lock.json` changed.
4. Implement. Match the existing code style and the README's conventions (1 world unit = 10 m,
   no Cesium, self-hosted free assets). Update `README.md` when controls or features change.
   Push WIP commits to the branch as you go.
5. Verify in the browser: preview_start `horizon-build`, fly the feature end to end, check the
   console for errors, check framerate didn't drop, take screenshots. `npm run build` must pass.
6. Open a PR (`gh pr create`) describing the feature, how to try it, and what you verified.
   Publish it to the preview site (see "Preview"). Set `NOW.md` to `ready-for-qa` with the PR URL,
   and the board's stage to `testing` with the preview link.

### QA & Ship (every 3 hours, offset from the Builder)

If status is `ready-for-qa`:
1. Check out the branch in the build worktree. Read the full diff (`gh pr diff`). Run `npm run build`.
2. Play it (preview_start `horizon-build`): the new feature, plus a quick regression flight
   (take off, turn, land) in at least two aircraft and two areas. Check the console.
3. Verdict:
   - **Ship** if it works, is fun, and is not in the "owner approval" list below:
     `gh pr merge --squash --delete-branch`, delete the preview, mark the item done in `ROADMAP.md`,
     add it to `SHIPPED.md` and the board's `shipped` list (plain words: what a player gets), set
     `NOW.md` to `idle`. Send a PushNotification, e.g. "Horizon: <feature> is live; play it from Horizon Control".
   - **Changes requested**: write specific notes in `NOW.md` (and as a PR comment), set `changes-requested`.
   - **Needs owner**: set `awaiting-owner` and the board's stage to `your-turn`. Make sure the
     preview is up, then create a `try-this` ask: what it is, what to try on the preview (on a
     phone or a computer), `tryUrl` = the preview link, options `["Ship it", "Needs changes", "Drop it"]`.
     Send a PushNotification, e.g. "Horizon: <feature> is ready for you to try in Horizon Control".

If there is nothing to review, do a bug hunt on `main`: play for a few minutes and append any
bugs to `ROADMAP.md` under "Bugs" (fixing a bug is a valid builder item; rank real bugs high).

## Owner approval required (never auto-merge these)

- Changes to flight physics feel, control mappings, or touch controls.
- New aircraft, new areas, or any download over 20 MB of new assets.
- Removing or substantially reworking an existing feature.
- New runtime dependencies, external services, accounts, analytics, or anything collecting data.
- Changes to `.github/`, the deploy, or the site's base URL.

## Hard rules

- Never force-push (the one exception: the `autopilot-preview` branch), rewrite `main` history,
  or commit directly to `main` except `autopilot/**` state.
- One feature per PR. Keep `main` deployable at all times.
- Assets must be free to use, self-hosted, and credited in the README. No recreating existing games'
  names, characters, art, music or levels.
- Never put secrets, personal data, or the owner's email anywhere in the repo or in requests.
- If you are unsure whether something is OK, ask in Horizon Control and work on something else.
