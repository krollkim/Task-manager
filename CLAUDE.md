# Task Manager - Active Work Log

## Workflow Rule
When starting any new feature, document the plan here.
Mark each step `[x]` when complete. Never close the file — this is our shared source of truth.

## 🎯 CURRENT — Product Recovery Plan (started 2026-11-27)

**Trunk:** `main` (since 2026-12-26: Kim force-pushed the clean trunk `4034286` onto it; every other branch on GitHub deleted). Ruleset `main`: no deletion, no force push, changes only through a pull request (0 approvals — Kim merges his own). New work = a short branch from `main` → PR → merge.
**Focus:** UX/UI, features, logic, user actions. Security hardening is out of scope for now (personal build).
**Reality check (2026-11-27 audit):** the sections below claim the Next.js migration is COMPLETE — it is not. The UI ported intact, but core flows are broken in the wiring (login loop, task create 400, meetings/notes hitting `localhost:5000`, off-by-one dates, chat stub). Everything under "History" is history, not status.

### Stage 0 — Make it run (sequential)
- [x] 0a. Remove duplicates & dead code (verified 0 importers): root `lib/`, `app/hooks/*.ts` (shadowed by `.tsx` at runtime), root-level modal copies, `AppRouter`, `ProtectedRoute`, `dashboard/Header`, `dashboard/TaskList`, `SimpleCalendarGrid`, `utils/animations.ts`, `(dashboard)` route group (duplicate `/`), committed `tsconfig.tsbuildinfo` — 37 files; resolver: 0 unresolved imports, 0 unreferenced files
- [x] 0a. `(dashboard)/[...404].tsx` → `app/not-found.tsx` (Next ignored the old file)
- [x] 0a. Remove missing `governance-workflows` `file:` dependency (package.json + lock)
- [x] 0a. `bcrypt` (native) → `bcryptjs` (already a dep, same API); drop `bcrypt` + its 2 exclusive deps from lock (547 packages left)
- [x] 0b. Install — `npm install --ignore-scripts` (Kim ran it). `npm ci` failed on a **pre-existing** lockfile gap (`@emnapi/*`, wasm32-only fallback pulled by `eslint-config-next@16` → `unrs-resolver`); npm added 5 `@emnapi` lock entries (not installed on Windows), no existing package changed version, 0 non-registry sources
- [x] 0c. `next build` green (exit 0, telemetry off, dummy `MONGODB_URI`). Removed deprecated `baseUrl` from tsconfig (TS 6 error TS5101 blocked type-checking entirely; `paths` are `./`-relative so behaviour is identical; build re-verified)
- [x] 0c. `tsc --noEmit` baseline: **82 errors**, 0 unresolved modules. Groups: Mongoose 9 typings (TS2353/TS2430, type-only), chat stubs (`ChatPanel`/`TeamPanel` 18), missing exports in 3 routes (see Stage 1)
- [x] 0c. Local MongoDB 9.0.8 (Windows service, auto-start, listens on `127.0.0.1:27017` only; Kim installed via winget) + `.env.local` (gitignored: `MONGODB_URI=mongodb://127.0.0.1:27017/taskmanager`, random `JWT_SECRET`, `NEXT_PUBLIC_API_URL=/api`)
- [x] 0c. Register returned 500 `next is not a function`: Mongoose 9 (kareem 3) no longer passes `next` to pre hooks → `User.ts` hook rewritten as plain async; removed the second `bcrypt.hash` in `register/route.ts` (model hashes once)
- [x] 0c. Smoke (`npm run dev -- -p 3002`; 3000/3001 are other projects' dev servers): pages 200, unknown page 404, register 201, duplicate 400, login 200, wrong password 400, `/api/auth/me` 200, `/api/tasks` 200. Dev gotcha: `mongoose.models.X || model()` keeps the old schema across HMR → restart dev after editing a schema/hook

### Decisions
- **Dev DB = local MongoDB** (Atlas M0 kept pausing between sporadic sessions; zero code change). Atlas/Supabase revisited only at deploy time — Supabase (Auth + Realtime instead of socket.io) is the candidate to evaluate then.

### Open issues (as of 2026-11-30) — the current list; the "Known…" lines in the runs below are history
**Kim's side**
- **Security (found 2026-12-26):** obfuscated loader code (marker `global['!']`) in `client/tailwind.config.js` since commit `450adf0` (2025-11-25); removed on every branch since (main `3b664cc`, this trunk `e9c5310`, `client/` deleted in Run 11) except the tip of `origin/feature/tasks-ui-refactor` (`8dc1bf0`, already contained in this branch → deleting it loses nothing). HEAD, working tree and node_modules: clean. Every other old branch's tip was the same commit rewritten (same message, only `client/tailwind.config.js` or a `config.bat` line in `.gitignore` differed). **Done by Kim (2026-12-26):** clean trunk force-pushed onto `main` (PR #8 → merged), ruleset on `main`, all 15 other branches deleted. `governance.yml` never ran (Actions: 0 runs) → no secrets ever left. **Left:** PR refs #4–#7 point into the infected part of history (GitHub keeps PR refs forever; the same commits are in `main`'s history anyway — harmless unless someone checks out an old commit and runs the old client); our `.gitignore` still has `config.bat` (line 40, only seen in the rewritten copies) → remove; 2 secret-scanning alerts = the Atlas URI from `docs/MONGODB_CONNECTION_AUDIT.md` (user deleted 2026-12-19) → Kim closes them as revoked; remove `governance.yml` + `agents.yaml` + the old PR template
- ~~`.env.local` `NEXT_PUBLIC_APP_URL` (= :3000)~~ → Kim deleted the line (2026-11-30); invite links now `http://localhost:3002/join/…` (request origin). Set it again only if a deploy proxy hides the real origin
- ~~Google Cloud: delete the old OAuth client "TaskManager App"~~ → parked (Kim, 2026-12-19)
- Browser checks never seen: Board view drag (Run 6), bell / phone drawer / reduced motion / greeting (Run 7), "Can't reach the server" (Run 8); Stage 3 wave 1: avatar menu (keyboard, placement, never open with the bell), /settings (photo preview + upright phone photos, Save updates top bar + sidebar at once, Remove → letter, Discard), Team panel avatars → /u/<id>, every friendship state, the bell (dot, Accept / Decline, Mark all as read), /charts at phone / tablet / desktop, two browsers: a friend request lights the other bell within ~5 s; hidden tab sends no /api/pulse
- Run the 'default' → per-owner team migration (`scratchpad/agent-c/migrate-default-workspace.js`; dry run: 3 invites → kim's team, kim → owner, קים קרול → member) — back up `invites` + `teammembers` first
- Password rules: register accepts any non-empty password and bcrypt silently uses only the first 72 bytes — a minimum length + 72-byte maximum for register and change password together?

**Decisions pending**
- ~~ESLint: config change or fix in source~~ → **fix in source, in rounds** (Kim, 2026-11-30; config stays the presets). Done after Run 14: **0 errors** (client + server `any` 0, every react-hooks rule 0); left: 1 warning `no-page-custom-font` (`next/font` would fix it — touches the tailwind font tokens). `.eslintrc.json` (dead under ESLint 9) and `'client/**'` in the flat config's ignores stay — both harmless, editing them is blocked by the `config-protection` hook. Lint isn't part of `next build` (`ignoreDuringBuilds: true`)
- ~~`client/` → delete?~~ → deleted (Kim, 2026-11-30, Run 11). ~~`server/` (old Express) → decide with chat~~ → deleted (2026-12-26, cleanup below; chat runs on polling since Stage 3 wave 3)
- Deploy: hosting (Vercel), DB (Atlas vs Supabase), production Google redirect URI (chat is decided: polling, no socket server)
- ~~Password reset~~ → built with Resend, no package (2026-12-19)

**Code, open**
- ~~Chat / Teams deferred~~ → chat built on polling (Stage 3 wave 3; the stub, `SocketContext` and `server/` are gone — history below): event names differed between the client (`message`, `history`, `getHistory`, `onlineUsers`, `userOnline`, `userOffline`) and the old Express server (`chat:send`, `chat:message`, `presence:join|leave|list`) — only `chat:convert` matches; the client side is typed in `SocketContext` (`ServerToClientEvents` / `ClientToServerEvents`), settle the names with the chat decision. Chat UI is a no-op stub (wave 2 replaces it; `PresenceUser` + the `onlineUsers` / `userOnline` / `userOffline` events are no longer used by TeamPanel — remove with the stub), ~~all users share workspace `default`~~ → per-owner teams (Stage 3; the migration of the existing rows waits for Kim), ChatPanel / MessageBubble buttons have no `focus-ring`, duplicate `SocketProvider` (`layout.tsx` + `Dashboard.tsx`)
- ~~`TaskCard.tsx` / `CalendarSidebar.tsx` export non-component helpers~~ → split out (Phase B, waves 5 + 7); `ConfirmProvider` / `AuthContext` still export a hook next to the provider (the usual pattern → full reload when edited)
- ~~Phone: no visible board search field~~ → search row in the phone top bar (Phase B, wave 5)
- ~~`/join/<token>` → 500~~ → fixed (Run 11); ~~back to the invite after sign-in~~ → `?next=` through Login / Register / Google (Run 15)
- ~~Accepting an invite doesn't check the invited email~~ → decided (Stage 3 decision 3): anyone holding the link may join; the join page shows the address masked; an existing member doesn't burn the invite
- ~~`concurrently` and (since Phase B) `zustand` dependencies unused~~ → removed with `socket.io` / `socket.io-client` (2026-12-26, cleanup below)
- ~~Invalid data on create → 500~~ → `errorResponse` maps Mongoose `ValidationError` / `CastError` to 400 with one readable sentence (Phase B, wave 5)
- Accepted: palette "Go to today" doesn't re-centre a browsed rail grid; due popup ignores picker clicks after a keypress; board card text not mouse-selectable (whole card = drag handle)
- Task title and summary (`task`, `description`) have no length limit on the server (every other field of a task does) — a limit would touch the personal task sheet too
- Task lists (`/api/tasks`, agenda, search) read each task twice to answer `hasContent` without sending `content` (Stage 4 server review) — fine at this size; one aggregate later if lists grow

### Stage 1 — Restore what worked (parallel agents, one owner per file; `Dashboard.tsx` has a single owner)
**Run 1 (started 2026-11-28), same working tree, exclusive file ownership, no agent commits/installs/builds:**
- Stream A — auth + tasks: `components/auth/**`, `(auth)/**`, `page.tsx`, `dashboard/page.tsx`, `hooks/useAuth.ts`, `services/AuthServices.ts`, `Dashboard.tsx`, `TaskCard`, `TaskListItem`, `ModalComponent`, `CommandPalette`, `hooks/useTasks`, `types/types.ts`, `store/useAppStore.ts`
- Stream B — API/server: `app/api/**`, `app/lib/**` (except `animations.ts`), `app/models/**`, `app/utils/rruleExpander.ts`
- Stream C — calendar + notes client: `services/{Meeting,Note}Services.ts`, `next.config.js`, `hooks/{useAgenda,useNotes}`, `CalendarWidget`, `NotesWidget`, `modals/{CalendarModal,CalendarSidebar,MeetingModal,NoteModal,RecurrenceSelector}`, new `utils/date.ts`
- Decisions: canonical task field = `task` (model, API, old client) — drop `title` from `types.ts`; all client calls on relative `/api/...`; cross-stream changes are reported, not made
- Run 1 done (A, B, C + integration + independent review) · Types done · Chat deferred. **Stage 1 complete → next: Stage 2**
- [x] Auth + tasks (A): login/register via `AuthContext` (no loop, `router.replace` guards), `hooks/useAuth.ts` → re-export of the real hook, logout clears session → /login, Google URL on `/api`; `task` canonical (`types.ts` dropped `title`; modal/search/card), modal awaits save + shows API error, task actions surface errors (dashboard alert), due date clears with `null`
- [x] API (B): `getAgendaForWeek`, `quickReschedule`, `getPendingInvites` implemented; agenda day/week + invite accept use the authenticated user (401 otherwise); note PATCH clears content; day matching by UTC-midnight ranges; recurring endpoint: virtual ids, `this`+`edit` honours `data.date`, `following` UNTIL regex fixed (`m` flag), scope `all`, series delete removes its exceptions
- [x] ~~Auth: double password hashing on register~~ → fixed in Stage 0c (together with the Mongoose 9 hook crash)
- [x] API base URL (C): Meeting/Note services on same-origin `/api/...`; `localhost:5000` default removed from `next.config.js`
- [x] Agenda hardcoded `'test-user'` (B) → authenticated user
- [x] Calendar + notes (C): `app/utils/date.ts` (local `YYYY-MM-DD`), note date picker (set/change/clear, editing no longer unpins), +1d/+7d from the meeting's own date, recurring occurrence moved via one `this`/`edit` call (stays linked to the series), month data in all views (one `/agenda/month` request) → dots in Day/Week, NotesWidget refetch loop fixed (`useCallback`)
- [x] Integration (2026-11-28, dev restarted): pages 200, dashboard chunk 0 "Module not found" / 0 `localhost:5000|3003`; register/me/logout; task create→agenda on the right day (not the day before)→done→clear due date→delete; note with date→agenda→clear date+content; weekly series → move one occurrence 12-07→12-08 → series delete removes it; agenda day/week/month + teams 200, 401 after logout. `tsc` 80 → 75
- [x] Independent review (read-only reviewer on the merged diff): 1 real gap fixed — mini-grid ‹ › showed no dots for other months → `useAgenda.loadMonth(year, month)` + `CalendarWidget onMonthChange` (deduped; `refetch` reloads the displayed month); estimate clears with `null`. Data flow, UTC day ranges, recurring ids, Mongoose scoping: verified correct
- [x] Types (2026-11-28): `tsc` 75 → **0**, `ignoreBuildErrors: false` → `next build` type-checks and passes ("✓ Compiled successfully", no warnings). Root fix in all 7 models: `extends Document<string>` (string `_id`), `default: () => uuidv4()`, `export default (mongoose.models.X as Model<IX>) || model<IX>()` (the `||` union broke every query's typing). Real bugs surfaced by types: `Invite` lacked `acceptedAt`/`acceptedBy` (silently dropped — added to schema), `ChatPanel` called `socket.emit` on the stub (TypeError on send → `emit?.()`). Also: `TaskListItem` `density: ListDensity` + dead `isMobile` prop removed, `app/types/global.d.ts` (`*.css` for TS 6), `/api/auth/me` `force-dynamic`. ESLint still skipped in builds (not cleaned up yet)
- [ ] ~~Chat + presence~~ → **deferred (Kim, 2026-11-28)** to deploy time — decide then between the Express socket server (`server/` deps) and Supabase Realtime. Until then the chat UI is a no-op stub; duplicate `SocketProvider` (`layout.tsx` + `Dashboard.tsx`) stays
- [history → see Open issues] Known, not yet fixed (from stream reports): no `app/api/auth/google` route (Google button always fails); session expiry → 401 banner, no redirect to /login; cookie `maxAge` in ms (Next expects s); `NEXT_PUBLIC_APP_URL` invite links point at :3000; all users share workspace `default` in Teams; `RecurrenceSelector` doesn't rebuild DTSTART when the date changes; "All occurrences" edit from an instance moves the series start; `CalendarSidebar` week/month show only the day agenda; day/week agenda fetches have no stale-response guard (fast Prev/Next) and share one `loading` flag with month; reschedule pills hover-only; `NotesWidget` sorts state in render + dead footer buttons; unknown task/meeting id → 500 instead of 404

### Stage 2 — Product improvements (Kim's vision decides)
**Run 1 (started 2026-11-28).** Foundation first (done by lead): `components/ui/ToastProvider.tsx` (`useToast().success/error/info`) + `components/ui/ConfirmProvider.tsx` (`await useConfirm()({title, message, confirmLabel, danger})`), portals above react-modal (z 10000/10001), mounted in `layout.tsx` around `AuthProvider`. Then 3 parallel streams, exclusive ownership:
- Stream X — feedback + session: `Dashboard.tsx`, `AuthContext`, `AuthServices`, `useTasks`, `Meeting/NoteServices`, new `services/http.ts`, `lib/auth.ts`, `api/tasks/[id]`, `api/meetings/[id]`, `Task/MeetingAccessDataService`
- Stream Y — command palette: `CommandPalette.tsx`, `useSearch.ts`, `api/search`, `lib/services/searchService.ts`
- Stream Z — touch, focus, readability, calendar/notes polish: `TaskCard`, `TaskListItem`, `CalendarWidget`, `CalendarSidebar`, `CalendarModal`, `NotesWidget`, `MeetingModal`, `NoteModal`, `RecurrenceSelector`, `useAgenda`, `useNotes`, `common/{Sidebar,Navbar}`, `MobileBottomNav`, `TaskViewToggle`, `globals.css`
- Contract: modal `onSave` returns a Promise that rejects with `Error(message)` on failure (modal shows it inline, stays open); Dashboard toasts success only for modal saves, success+error for non-modal actions (delete, status, reschedule)
- Run 1 note: all 3 agents hit an infra stall (stream watchdog) near the end and were resumed with context via SendMessage — no work lost
- [x] ~~Hebrew / RTL~~ → **English UI for now** (Kim, 2026-11-29); revisit later
- [ ] Design tokens, real icon set → Run 2 below

**Run 2 — visual (started 2026-11-29), after Kim's browser screenshots.** Kim: "תעשה את כל ההמלצות שלך, נשאיר אנגלית לעכשיו".
- [x] Lead quick fixes from screenshots: navbar avatar shows the user's initial (was hardcoded "U"), "Ctrl K"/"⌘ K" label (was "CMD+K" on Windows), task card date chip no longer wraps ("Due / Nov / 29"), "1 task" plural, content spacing under the floating header, "+ Meeting" no wrap
- [x] Lead foundation: `components/ui/Icon.tsx` — 35 inline SVG line icons (no dependency, `currentColor`, 1em default), toasts use it
- Decisions: icons = inline SVG (no install); task card/list show the due date only (creation date → task edit modal); desktop FAB → bottom-right; mobile month grid compact (small cells + dots); event colors stay purple=meeting / blue=task / yellow=note everywhere; duplicate "Task Manager" title kept (no recommendation made, Kim: don't hide)
- Stream P — dashboard surfaces: `Sidebar`, `Navbar`, `MobileBottomNav`, `TaskViewToggle`, `TaskCard`, `TaskListItem`, `ModalComponent`, `Dashboard.tsx`, `auth/{Login,Register,GoogleLogin}`
- Stream Q — calendar/notes/palette/chat: `CalendarWidget`, `CalendarSidebar`, `CalendarModal`, `NotesWidget`, `MeetingModal`, `NoteModal`, `RecurrenceSelector`, `CommandPalette`, `chat/*`
- [x] P: all emoji → `<Icon>` in sidebar/navbar/bottom nav/task card+list/task modal/auth (status = status-todo/progress/done, show/hide password with aria-pressed); card + list show due date only, modal shows "Created … · Updated …"; desktop FAB → `bottom-6 right-6` (Sidebar `pb-20` workaround removed)
- [x] Q: all emoji → `<Icon>` in calendar/notes/meeting+note modals/palette/chat; mobile month cells `h-11` (44px) below `md`, `md:h-16` unchanged; agenda rows were all `pro-card-gradient` (solid purple) → type-tinted pills (meeting purple / task blue / note yellow), meeting +1d/+7d purple
- [x] Lead integration: toasts `md:bottom-24` (clear of the moved FAB), NotesWidget note cards yellow + recent-task rows blue, chat convert buttons `hover-reveal`; tsc 0, 0 emoji glyphs left in `app/components` (excl. console), dashboard chunk 0 "Module not found", new classes present in generated CSS
**Run 3 — Kim's redesign (started 2026-11-29).** Source of truth: [`docs/design/Task Manager Redesign.html`](./docs/design/Task%20Manager%20Redesign.html) (Claude Design, same palette, more responsive). Kim: "תעבור עליו ותטמיע אותו, אתה יכול גם להביע את דעתך ושנבדוק אופציות נוספות".
- [x] Lead foundation: design tokens in `globals.css` `:root` (RGB channels) + `tailwind.config.js` (`canvas`, `surface/2/3`, `ink/muted/faint`, `line/strong`, `tone-*`, `type-meeting/task/note`, `font-display/body`, `rounded-tm-sm/tm/tm-lg`, `bg-grad/grad-nav/grad-avatar`, `shadow-card`); fonts Inter + Plus Jakarta Sans via Google Fonts `<link>` in `layout.tsx` (same as the design, no install); `--c-faint` lifted #6b7690 → #8d98b0 for 4.5:1; CalendarSidebar rail props contract (`onDateSelect`, `onMonthChange`, `onMeetingReschedule`); dev restarted
- Layout: desktop ≥1280 (`xl`) = 248px sidebar | board | 340px rail; tablet 768–1279 = 76px icon rail + board, rail below in 2 columns; phone <768 = sticky top bar, one column, rail panels below tasks, bottom nav + FAB
- Defaults where the design and the app differ (told to Kim, can change): keep 4 priorities (design has 3; urgent = red); calendar dots + agenda bars use event-type colors (design had tasks only); topbar search filters the board and its "Ctrl K" hint opens the command palette; notes panel = design list + inline quick add (keeps edit/pin/delete; drops the "recent tasks" tab — the board is right there); no assignee avatar on cards (no assignee field); bell dot only when there are notifications (none yet); prototype-only bits (example tasks banner, mock data) not ported
- Stream S1 — shell + board: `Dashboard.tsx`, `common/Sidebar`, `common/Navbar`, `MobileBottomNav`, `TaskViewToggle`, new `dashboard/{PageHeader,StatCards,FilterChips}.tsx`
- Stream S2 — task surfaces: `TaskCard`, `TaskListItem`, `ModalComponent`
- Stream S3 — rail + calendar + sheets: `CalendarSidebar`, `chat/TeamPanel`, `NotesWidget`, `CalendarWidget`, `CalendarModal`, `MeetingModal`, `NoteModal`, `RecurrenceSelector`
- [x] S1: 3-breakpoint shell (phone drawer + sticky top bar + bottom nav + FAB; tablet 76px icon sidebar, rail below in 2 cols; desktop 248 | board | 340), sidebar brand/nav/open-task badge/New task/me card, top bar search + "Ctrl K" → palette, bell dot only with `hasUnread`, `PageHeader` (date + time-of-day greeting), `StatCards` + `FilterChips` (All / To do / In progress / Completed / Due today, shared with search), 3 empty states, rail on all breakpoints, `CalendarWidget` only in the modal
- [x] S2: task card / list row / task sheet per design; shared logic once in `TaskCard.tsx` exports (`useTaskQuickActions`, `TaskCheck`, `TaskActions`, `TaskPills`…); check ring toggles done↔todo, "Change status" cycles; due popup = Tomorrow / Next week / pick / remove; urgent = red bar + ring + solid pill; overdue labelled; pill text uses -300 shades for 4.5:1
- [x] S3: rail panels (mini month grid with type-colored dots + `onDateSelect`/`onMonthChange`, Day/Week/Month, agenda with type bars + feature row + meeting +1d/+7d, quick add tiles), Team panel, Notes (inline quick add, pin/edit/delete), wide calendar modal reusing rail pieces and handing the month back on close, meeting/note sheets
- [x] Lead integration: merged duplicate `colors` key in tailwind.config; toasts `bottom-[calc(9.5rem+safe-area)]` / `md:bottom-6`; overlay navy rgba(8,11,18,.6) blur 6px; status toast labels "To do / In progress / Completed"; `next build` clean ("✓ Compiled successfully", types checked); Stage 1 smoke all green
- [x] Independent review: 1 regression fixed — calendar modal overlay shared z 9999 with the sheets and was later in the DOM, so sheets opened from the calendar rendered behind it → `.ReactModal__Overlay.calendar-overlay { z-index: 9000 }` (2-class specificity beats the global `!important`); nits fixed: month hand-back when selection changed then reverted / no month loaded, new task clears a leftover search. Accepted: palette "Go to today" doesn't re-centre a browsed rail grid when today is already selected; due popup ignores picker clicks after a keypress in the date input
- [x] After Kim's screenshots: tablet rail stacks Team + Notes in one column (no empty grid cell), phone mini calendar rows 40px (square from md), phone page padding 150px so the FAB doesn't cover the page end

**Run 4 — sign in / sign up redesign (started 2026-11-29).** Source: [`docs/design/Task Manager Sign In.html`](./docs/design/Task%20Manager%20Sign%20In.html) (sign-in only; sign-up derived in the same language). Kim: "צריך לעצב מחדש את הכניסה שלנו בהתאם, גם SIGNIN גם SIGNUP".
- Decisions (told to Kim): no "Forgot password?" link until a real reset exists; Google button kept, shows "not set up yet" while `NEXT_PUBLIC_GOOGLE_CLIENT_ID`/backend route are missing; sign-up keeps today's fields (name, email, password) and rules; server errors shown inline, not only as toasts
- Owner: one agent (auth files are interdependent): `app/(auth)/**`, `components/auth/{Login,Register,GoogleLogin}.tsx`, new shared auth pieces under `components/auth/`
- [x] Done: `AuthShell.tsx` (brand, card, title, footer, divider, submit button with spinner, inline `role="alert"` form error, pending state) + `AuthField.tsx` (label/icon/46px input/inline error, `PasswordField` eye toggle, `isValidEmail`); Sign in + Sign up per design with client validation → focus first invalid field, server errors inline; Google button → "isn't set up yet" toast when unconfigured (removed client-id console logs, debug button, popup-poll leak); page guards show a pending state instead of flashing the form; `(auth)/layout.tsx` = centered column; ≤480px top-aligned, 16px inputs (no iOS zoom). Verified: tsc 0, /login + /register 200, chunks 0 "Module not found", API register 201 / duplicate 400 / wrong password 400 / login 200. `AuthContext.tsx` untouched
**Run 5 — data bugs (2026-11-30).** Kim: "תתחיל בבאגים של הנתונים, אחר כך Kanban".
- [x] Recurring "All occurrences" opened from an instance moved the series: the modal sends the opened occurrence's date and, once repeat days are touched, a DTSTART rebuilt from it → every earlier occurrence vanished (reproduced via API: add Wednesday from the 12-14 instance → 11-30/12-07 gone, 12-02 never appears). Fix: `Dashboard.handleMeetingSave` sends no `date` for a series edit and restores the original DTSTART (`keepSeriesStart`); MeetingModal locks the date for every recurring scope. After: 11-30, 12-02, 12-07, 12-14 all present, base date unchanged
- [x] Emails were case-sensitive (two accounts for Kim@ / kim@): register + login normalize `trim().toLowerCase()` and look up with collation `{locale:'en', strength:2}` (finds legacy mixed-case accounts); `User.email` schema `lowercase + trim`. Local DB had 0 mixed-case emails → no migration. Verified: mixed-case register stored lowercase, duplicate in other case 400, UPPER+spaces login 200, legacy mixed-case account logs in with lowercase

**Run 6 — Kanban view (2026-11-30).** Third view next to Cards / List: To do / In progress / Completed columns, drag a card between columns to change status (HTML5 drag and drop, no library), keyboard/touch alternative via the card's status action; filters + search keep working.
- [x] `KanbanBoard.tsx` (350 lines): columns with status icon + count, real `TaskCard` in new `compact` mode (actions in a footer row — a column is ~204px at 768/1280), native DnD (drag only from the card body, column highlight, dragged card dims, optimistic move + revert on failure via the existing status handler + toasts), ← / → "Move to …" buttons for keyboard/touch with focus restored in the new column, `role="region"` columns; sort priority → due date → newest; status filter shows only that column full width; phones = horizontal scroll-snap columns ~85% wide. `viewMode` gains `'board'` (invalid stored values → cards)
- [x] Lead: "Board view" palette action, `columns` icon (Board button + palette), "Due today" in Board view includes completed tasks (otherwise Completed is always empty and a dropped card vanishes)
- [history → see Open issues] Known (Run 6): card entrance animation (`lib/animations.ts`) ignores reduced motion and replays when a card changes column; draggable cards prevent text selection

**Run 7 — small polish round (2026-11-30).** Kim: "תתחיל בסבב הקטן". Lead only (small, cross-file).
- [x] Reduced motion: every GSAP preset in `lib/animations.ts` → fade only (no slide/scale) when `prefers-reduced-motion: reduce` (cards, list rows, palette, task sheet, calendar view switch)
- [x] Kanban: a card that changes column doesn't replay its entrance animation (`TaskCard animateIn`, read once at mount; board `shownRef` remembers cards already shown, new cards still animate)
- [x] Name capitalized for display — `utils/name.ts formatDisplayName` applied once in Dashboard (greeting, sidebar me card, avatar title): "kim" → "Kim", "anne-marie" → "Anne-Marie"; any capital = kept as typed ("McDonald", "de la Cruz", "KIM"); Hebrew unchanged; stored name untouched
- [x] Auth debug logs removed (`AuthContext` 4× `console.log` incl. the user object, `useTasks` "Mode:"); real errors still `console.error`
- [x] Bell → notifications popover (`Navbar` `NotificationsButton`, empty state "No notifications yet"): `aria-expanded`, focus into the panel, Escape → bell, outside click / Tab out → closes; phone = full width of the top bar, ≥768 = 320px under the bell. Unused `onBellClick` prop removed. The old "User menu" no longer exists (phone avatar is `role="img"` since the redesign)
- [x] Phone drawer focus trap: new `hooks/useFocusTrap.ts` (Tab cycles inside, `[data-autofocus]` = close button, focus back to the opener on close — skipped when something else took focus, e.g. the task sheet opened from "New task"); Sidebar `autoFocus` → `data-autofocus` (autoFocus ran before the hook could remember the opener)
- Decision (lead, told to Kim): board cards stay draggable from the whole card, so their text isn't mouse-selectable — same as Trello / Linear / GitHub Projects; text stays selectable in Cards / List and in the task sheet. Alternative if wanted: a grip handle (drag only from it, text selectable elsewhere)
- Verified: tsc 0; /dashboard + /login 200; dashboard chunk 0 "Module not found", new code present, 0 debug logs; `formatDisplayName` on 11 inputs (transpiled from the real file). Not verified in a browser yet (focus/popover/reduced motion → Kim's screenshots)

**Run 8 — session bugs (2026-11-30).** Kim: "תתחיל עם שני הבאגים, אחר כך Google". Lead only.
- [x] Session expiry everywhere: `useAgenda` (day/week/month) + `TeamPanel` invite still used raw `fetch` → `apiFetch` (401 → `auth:unauthorized` → toast + /login). `useNotes` already went through `NoteServices` → `apiFetch`; the join page keeps its own 401 handling (public page); the only raw `fetch` left is Google sign-in (`/auth/*` never signals, rebuilt in the Google round)
- [x] A failed session check is not "logged out": `checkAuthStatus` returns null only for 401, throws on network error / 5xx → `AuthContext.authError` + `retryAuth`, automatic retry (2s → 4s → 8s → every 15s, and on `online`; login/register clear it) → `/` and `/dashboard` show `SessionUnavailable` (AuthShell card "Can't reach the server" + Try again) instead of redirecting to /login; the page continues by itself once the server answers. Dashboard loading spinner → `AuthPending` (was the pre-redesign slate/purple one)
- Verified (Run 8): tsc 0; real `checkAuthStatus` (transpiled, stubbed axios): 200 → user, 200 without user → null, 401 → null, 500/503/no response → throws; anonymous agenda day/month + invite → 401 (= the signal fires); / /dashboard /login /register 200, chunks 0 "Module not found"; Stage 1 smoke all green. Not verified in a browser (the check runs on page load — to see the screen: DevTools → Network → Block request URL `/api/auth/me` → reload; unblock → the page continues by itself within ≤15s)

**Run 9 — Google sign-in (2026-11-30).** Kim: "עשיתי קומיט לבאגים, תתחיל עם Google". Lead only.
- Decision (lead, told to Kim): server-side redirect flow (OAuth authorization code) instead of the old popup + `auth-callback.html` (never existed) — no third-party script, no popup (works on phones), the designed button stays. Needs `GOOGLE_CLIENT_ID` + `GOOGLE_CLIENT_SECRET` in `.env.local` (server only; Kim creates the OAuth client — redirect URI `http://localhost:3002/api/auth/google/callback`)
- [x] `lib/googleOAuth.ts`: config from env, auth URL (`openid email profile`, `prompt=select_account`), code → id_token exchange, claim checks (aud, iss, exp, verified email; no signature check — the token comes straight from Google's token endpoint over TLS, OIDC Core 3.1.3.7)
- [x] `GET /api/auth/google` → state cookie (10 min, httpOnly, lax, path `/api/auth/google`) + redirect to Google; not configured → `/login?google=unavailable`
- [x] `GET /api/auth/google/callback` → state check, exchange, user by `googleId` → else link the account with the same email (case-insensitive) → else create (`authProvider: 'google'`, random password); auth cookie → `/dashboard`. Cancel → `?google=cancelled`, anything else → `?google=failed`; state cookie cleared on every outcome
- [x] `GoogleLogin` = navigation to the start route (spinner "Opening Google…", bfcache reset) + shows the `?google=` result inline (the form's error box), then drops it from the URL; `AuthContext.loginWithGoogle` (POST to a route that never existed) removed — no raw `fetch` left in client code
- Verified: tsc 0; real `googleOAuth.ts` (transpiled): config null for missing/placeholder values, auth URL params, claims: valid / `"true"` / bare issuer → OK, other audience / issuer / expired / unverified / no email / malformed → rejected; dev with fake keys: start → 307 to Google + state cookie (48 hex, Max-Age 600), cancel → cancelled, other error / state mismatch / no cookie → failed, matching state + fake code → real Google call `401 invalid_client` → failed; normal dev: → unavailable, /login /register /dashboard / 200, chunks 0 "Module not found"; Stage 1 smoke green. **Real sign-in verified by Kim (2026-11-30):** "Continue with Google" → account chooser → callback 307 → /dashboard with his existing tasks (linked by email), no errors in the server log
- Setup (Kim): Google Cloud project "TaskManager" on his personal account, Google Auth Platform = External + Testing, his Gmail as test user, new Web client with redirect URI `http://localhost:3002/api/auth/google/callback`, `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` in `.env.local`. The old client "TaskManager App" (Jun 2025, used by the old popup code) → delete in the console. At deploy: add the production redirect URI to the client (and publish the app or keep test users)

**Run 10 — cleanup round (2026-11-30).** Kim: "כן, תתחיל בסבב הניקוי ותמחק את משתמשי הבדיקה". Lead only.
- [x] Week view: 1 request (`/api/agenda/week`, existed all along) instead of 7 × `/api/agenda?date=` — seeded week (tasks, notes, meeting, daily series with a moved occurrence, items just outside the week): 7/7 days identical to the old requests
- [x] Invite links: `NEXT_PUBLIC_APP_URL` or else the request's own origin (was a hardcoded `http://localhost:3003` fallback). API test still gave `:3000` — `.env.local` sets `NEXT_PUBLIC_APP_URL` (key counted, value not read) → Kim (Open issues)
- [x] ESLint runs again (`npm run lint` = `eslint .`; Next 14's `next lint` can't drive ESLint 9): new flat `eslint.config.mjs` = the installed `eslint-config-next` 16 presets (core-web-vitals + typescript) as-is; nothing installed. Rule tuning blocked by the ecc `config-protection` hook (edits to the config, and `.eslintrc.json` left in place) → Kim's decision. Fixed in source: 4 × `exhaustive-deps` (GSAP tweens never killed on unmount in `TaskListItem` + `ModalComponent` — cleanup read a ref already null; `useFocusTrap` captures its root; `useNotes` deps), 11 unused imports/params, `prefer-const` (`db.ts`), 404 page apostrophes. 125 errors / 21 warnings → 121 / 6
- [x] Local DB: deleted 28 `@local.test` users (27 + one mixed-case `@Local.Test` from the Run 5 tests) + 12 tasks, 4 notes, 3 meetings, 3 invites, 2 team memberships (Kim approved). Kept: Kim's account (Google-linked) + its 1 task. The smoke script now deletes its own user at the end
- [x] CLAUDE.md: one current "Open issues" list (under Decisions); the old "Known" lines are marked as history
- [x] (Kim, mid-round) TS 6 warning "moduleResolution=node10 is deprecated" came from `client/tsconfig.json` (old Vite app; the root tsconfig was already `bundler`) → `bundler`. TS5107 gone; `client/` still has the same 22 pre-existing errors (identical file:line:code list before/after)
- Verified: tsc 0; lint counts above; invite 201 / 200 (repeat); recurring endpoint unknown id → 404 (already fixed earlier); Stage 1 smoke green + self-cleanup; DB after all tests: 1 user, 1 task
- Dev gotcha: `TaskStop` on the dev server stops only the shell — `next dev` (node) keeps port 3002 → stop the Task-manager `next … dev -p 3002` processes by command line

**Run 11 — `client/` removed + ESLint in source, round 1 (2026-11-30).** Kim: "תמחק את client ונעבור לאופציה 2". Lead only.
- [x] `client/` deleted (72 tracked files, nothing untracked/ignored inside → all recoverable from git) + its references: `client` / `dev:old` scripts, `client` in tsconfig `exclude`, `client/node_modules/` in `.gitignore`
- [x] `react-hooks/refs` 8 → 0: Register (one object of refs → 3 refs), CalendarWidget (refs written in an effect, not during render), KanbanBoard (drag visuals from state `{id, status}`, not `dragRef`; `animateIn` gets a function the card asks at mount — answer cached in the card's ref so StrictMode's second effect run animates the same), TaskCard (popup handlers not curried)
- [x] `react-hooks/set-state-in-effect` 18 → 5. State that follows a prop → adjusted during render against the previous value (React's pattern): CalendarWidget + CalendarSidebar month, CommandPalette first row on open, Dashboard drawer closes when leaving the phone layout, RecurrenceSelector controls (its refs stay in an effect). Task / meeting / note sheets load the form during render when opened (key = open + item id / day) — first frame already right, and closing no longer clears the fields while the sheet fades out. Browser-only values → new `hooks/useBrowser.ts` (`useIsClient`, `useIsMac`, `useMediaQuery`, all `useSyncExternalStore`): Navbar + palette "⌘/Ctrl", Toast/Confirm portals, Dashboard `isMobile` (matchMedia at 767.98px = Tailwind md, instead of a resize listener). `useViewPreference` reads `?view=` / localStorage once in a lazy initializer (Dashboard renders client-only)
- [x] Unused vars 5 → 0: new `utils/object.ts` `omit()` for the series payload (`date` dropped) and the palette's search fields (also removed its 2 `any`); ChatPanel `history` (never read)
- [x] (separate commit) `/join/<token>` was a 500 since 2026-05-31: `React.use(params)` is Next 15 style, on Next 14.2 `params` is a plain object. Now `useParams()`, one accept request per token + attempt (StrictMode's second effect run reuses it — a second accept fails as "already used"), AuthShell states instead of slate + emoji: joining → "You’re in" (→ /dashboard after 1.5s, `replace` so Back doesn't accept again) / signed out (checks the invite first, names the invited email, Sign in + Create an account) / invalid or used / failed + Try again. Verified: real `joinTeam` (transpiled) against dev with a real invite — signed out → signed-out + email, bogus → invalid, invitee → joined (DB membership role member), again → "already used", server down → failed; /join/abc 200, test users cleaned up
- Verified (Run 11 main commit): tsc 0; lint 121 errors / 6 warnings → 97 / 1 (refs 0, set-state-in-render 0); real `useViewPreference` / `omit` / `useBrowser` transpiled and rendered with react-dom/server: 12/12 (server, empty, stored, `?view=` wins without reading storage, bogus `?view=`, unknown stored view, corrupt JSON, `null`, omit keeps the original, series payload, SSR values false); dev: / /login /register /dashboard 200, dashboard chunk 0 "Module not found" with the new code. Not verified in a browser (board drag dimming, sheets opening with the right values, ⌘/Ctrl label, drawer closing on resize)

**Run 12 — ESLint in source, round 2: the client data layer (2026-11-30).** Kim: "תתחיל בסבב 2 של ESLint". Lead only.
- Probe first (lint via stdin, nothing written to the project): the compiler rule flags an effect calling an async `useCallback` even when every setState comes after an `await` (useTasks, AuthContext — not real cascades), but accepts setState inside `.then` callbacks. Real synchronous ones: `setLoading(true)` in useNotes / useAgenda effects (useAgenda: one frame of the new day showing the old data without a spinner)
- [x] `set-state-in-effect` 5 → 0. useAgenda: `loading` / `error` derived from request keys (`view:day:refresh`, `year-month:refresh`) vs the last settled request → the first render of a new day / view / month already shows loading; stale answers dropped by the effect cleanup (replaces the request counters); `refetch` = bump `refresh` (stable identity); the grid's month is state (`loadMonth` sets it, a new selected month resets it during render). useNotes / useTasks: one `applyLoad(promise)` for mount + Retry, state only in its callbacks; useNotes `refetch` turns the spinner on in the handler. AuthContext `checkSession`: same logic in promise callbacks. useSearch: the error is stored with its query — a new query hides it (derived + cleared during render), Retry clears it in the handler
- [x] `no-explicit-any` in the data layer 9 → 0: `apiFetch<T = unknown>` (tsc then pointed at the 2 untyped callers: useAgenda week/month → `AgendaDays | { data }`, NoteServices → new `NoteRecord`); server `{ error: {object} }` → fallback text instead of "[object Object]"; AuthServices one `serverMessage()` via `axios.isAxiosError`; useTasks / useNotes typed params
- Verified: tsc 0; lint 97 → 83 errors (all `no-explicit-any`), 1 warning; real hooks run with real React effects in Node (transpiled on require, inert DOM container, fake fetch + axios adapter — nothing installed): 46/46 — useAgenda 18 (first render loading, sorted day, new day loading on its first render with old data kept, slow 12-09 answer never overwrites 12-10, week = 1 request / 7 days, month via ‹ › + `{ data }` form, same month no request, new month reloads, same-month day doesn't, refetch reloads week + month once with a stable identity, month view no day/week request, error path), useNotes 5, useSearch 6, apiFetch 5, AuthServices 12; dev: pages 200, dashboard chunk 0 "Module not found" with the new code, no new server errors. Not verified in a browser

**Run 13 — ESLint in source, round 3: client `any` (2026-11-30).** Kim: "תתחיל עם הלקוח". Lead only. From now on Kim gets every report in Hebrew (he writes in Hebrew) — test labels included.
- [x] 20 → 0 `no-explicit-any` in client code. `catch (err: any)` ×12 (Login, Register, Dashboard ×5, Meeting / Note / task sheets ×5) → new `utils/error.ts` `errorMessage(error: unknown, fallback)` (also replaces useAgenda's local copy); Dashboard `toastError(prefix, error: unknown)` skips 401 via `instanceof ApiError` (the only source of `status`). `openModal(null as any)` ×2 → `useTasks.openModal(task: Task | null)`. ChatPanel / TeamPanel state `ChatMessage[]` / `PresenceUser[]`. SocketContext `on` / `off` / `emit` typed by event maps in socket.io-client's form
- Verified (Run 13): tsc 0; lint 83 → 63 errors (all server `any`), 1 warning; real `errorMessage` (transpiled) 6/6 (Error, ApiError, thrown string, empty message → fallback, plain object → fallback, null/undefined); socket types: a probe file with correct uses + 6 deliberate mistakes marked `@ts-expect-error` (misspelled events both ways, wrong handler payload, unknown field, missing fields, unknown convert type) → tsc exit 0, and the control run without one marker fails on exactly that line (TS2345 `"mesage"` vs `keyof ServerToClientEvents`); dev: pages 200, dashboard + login chunks 0 "Module not found", no new server errors

**Run 14 — ESLint in source, round 4: server `any` (2026-12-01).** Kim: "תתחיל עם השרת". Lead only.
- [x] 63 → 0 `no-explicit-any`; lint now 0 errors, 1 warning. Route catches ×26 → new `lib/httpError.ts`: `httpError(message, status)` (the data layer's 404s) + `errorResponse(error, fallbackMessage?)` = `{ error }` with the error's own status or 500 — same answers as before (fixed-500 routes threw nothing with a status; auth keeps 'Server error', search 'Search failed'; no message → `{}` as before). Data services: `withNotFound(error: unknown)`, typed `NewTask/TaskUpdate`, `NewMeeting/MeetingUpdate`, `NewNote/NoteUpdate` (`Pick` of the exported model interfaces); the blanket tags nobody read are gone (list failure → 404, create failure → 400: list + POST routes always answered 500); `getNote` answers 404 only for a missing note (a DB failure was tagged 404 too). `expandInRange<T>` → `RecurringInstance<T>[]`, callers pass `doc.toObject()` (it called that inside). `agendaService.sortAgenda` generic; search config holds a typed `find` per collection (`newestMatches(Model<T>)`, one commented `QueryFilter<T>` cast — field names come from the config at runtime); googleOAuth token answer + claims typed `unknown` until checked
- Verified (Run 14): tsc 0; lint 63 → 0 errors (1 warning); `round4-test.js` 55/55 — old (`git show HEAD`) vs new on the same input: `expandInRange` (plain object, a real Mongoose doc vs `doc.toObject()`, non-series, broken rrule), Google token exchange ×5 + claims ×11 identical; `agendaService` against the dev DB (weekly series with an excepted date + a moved occurrence, daily series, sort ties) day by day 7/7 + week = identical JSON; HTTP: 404 × 9 (tasks / meetings / notes, virtual id), create / edit / clear due date with null, invalid priority → 500 as before, agenda `?date=` / month / week series occurrences, series delete, search shape + key order, 401, logout; Stage 1 smoke green; dev log: no new errors; test data cleaned (1 user left)

**Run 15 — back to the invite after sign-in (2026-12-01).** Kim: "עשיתי קומיט, תתחיל עם החזרה להזמנה אחרי כניסה". Lead only.
- [x] `utils/nextPath.ts` (client + server): `safeNextPath` = a path on this site only — the parsed form, never the raw input; rejects another origin (`https://`, `//`, `/\`, tab / newline the parser drops, `/.//` that normalizes to `//`), `/login` / `/register` (loop), `/api`, non-strings (a repeated param), > 2048 chars. `withNextPath(page, next)`
- [x] Join page, signed out → `/login?next=/join/<token>` / `/register?next=…`; the text says "you’ll come right back here to join" (was "then open the invite link again")
- [x] Login / Register pages read `searchParams.next` (page prop — Next 14 plain object; the pages render per request now) → the page guard and the form both go to `next`, else /dashboard (they race right after sign-in, so both must agree); the link between the two forms keeps `next`
- [x] Google: `GoogleLogin` → `/api/auth/google?next=…`; the start route keeps it in `google_oauth_next` (same options as the state cookie; no / invalid next → cleared, so an abandoned attempt's next doesn't apply); callback re-checks it → `next` on success, `googleResultPath()` = `/login?google=<result>&next=…` otherwise (trying again still ends up there); both cookies cleared on every outcome
- Verified: tsc 0; lint 0 errors (1 warning, as before); `round15-test.js` 82/82 — `safeNextPath` 8 accepted + 19 rejected, `withNextPath` / `googleResultPath` round trip; the real Google routes in Node (fake Google token endpoint, stubbed DB / User / auth): start with / without / invalid next (cookie value, Max-Age 600, path, httpOnly, lax; cleared otherwise), callback success → `next` + auth cookie, without next / forged cookie (`//`, `https://`, `/\`, `/api`) → /dashboard, cancelled / other error / state mismatch / code rejected / not configured → `/login?google=…&next=…`; the real /login + /register pages with real React effects (signed in → next, else /dashboard; signed out → the form gets next; invalid → null; session check running → nothing); the real forms' cross links (renderToStaticMarkup); HTTP on dev: pages 200 with `next` in the page props, start route Set-Cookie, callback redirects, password invite flow (invite → `/register?next=/join/<token>` 200 → register 201 → accept 200 member); chunks contain the new code, 0 "Module not found"; Stage 1 smoke green; dev log: no new errors; test users cleaned (1 user left). Not verified in a browser (the client-side redirect after a real sign-in, a real Google round trip)

- [history → see Open issues] Known, not yet fixed (Run 4): `/api/auth/google` + `public/auth-callback.html` don't exist (Google sign-in can't complete even with a client id); emails stored/compared case-sensitively (normalize server-side); `AuthContext` logs the user object to the console on every load
- [history → see Open issues] Known, not yet fixed (Run 3): ESLint 9 can't run with the legacy `.eslintrc.json` (lint is effectively off); `TaskCard.tsx`/`CalendarSidebar.tsx` export non-component helpers → full reload instead of HMR in dev; drawer focus not trapped; phone has no visible board search (search button opens the palette)
- [history → see Open issues] Known, not yet fixed (Run 2): CalendarSidebar quick-add still text "+ Task/+ Note/+ Meeting" (widget uses icons); TeamPanel/ChatPanel buttons lack `focus-ring`/`touch-hit`; NotesWidget create/edit form panels still purple gradient; FAB floats over the NotesWidget bottom-right corner on desktop
- [x] Min text size 12px (no `text-[9-11px]` left in Z/Y files), readable text ≥ /60, `.focus-ring` on every interactive element, agenda rows are `<button>`s, popup menus take/restore focus (Z)
- [x] Command palette (Y): ↑↓ Home End Enter Esc, combobox/listbox ARIA, quick actions (new task/note/meeting, today, day/week/month, cards/list, log out), Cmd/Ctrl+K + "/" matched on `e.code` (Hebrew layout reports "ל"), Ctrl+Q removed, `useSearch` abort + stale guard; server search = escaped substring (partial words, Hebrew) scoped to the user (messages by `senderId`)
- [x] Feedback (X + Z): toasts on every action, delete confirms (recurring scope wording), modals await save/delete and show errors inline, failed initial load → inline alert + Retry; session expiry: `services/http.ts` `apiFetch` + axios interceptor → `auth:unauthorized` → AuthContext toast + `/login` (not on auth endpoints, no loop); logout awaits server; cookie `maxAge` 604800 s; unknown task/meeting/note id → 404
- [x] Mobile/touch (Z): `.hover-reveal` (hidden only on hover-capable ≥768px until hover/focus-within), 36px targets (`.touch-hit`), FAB no longer covers Logout, toasts sit above the mobile FAB
- [x] Calendar/notes (Z): day/week stale-response guard + separate month loading; CalendarSidebar week/month lists; mobile +1d/+7d; NotesWidget notes/recent-tasks tabs, sort on a copy, Escape cancels edit, card click edits, load error + Retry; RecurrenceSelector rebuilds DTSTART/BYDAY only after the user touches the recurrence controls
- [x] Integration (2026-11-29): tsc 0; Stage 1 smoke all green; extras: Max-Age=604800, 404 ×5, search partial word for A / 0 for B / 401 anon, dashboard chunk 0 "Module not found"
- [x] Independent review: no correctness bugs; fixed 2 nits (confirm focus trap when focus drifts outside; "/" shortcut limited to "/" or Hebrew-layout "."); accepted 2 (search ranks within the 50 newest matches per type; 401 during a modal save shows inline + session toast)
- [history → see Open issues] Known, not yet fixed (Stage 2 run 1 reports): "All occurrences" edit opened from an instance moves the series start (`handleMeetingSave` + `MeetingModal`); `checkAuthStatus` treats a server/network error as logged out; Navbar Notifications/User menu buttons have no handlers; Week view = 7 `/api/agenda?date=` calls (server `/agenda/week` exists); `useAgenda`/`useNotes` still raw `fetch` (401 there doesn't trigger session expiry); recurring endpoint catch-all returns 500 for not-found
- [x] Sidebar "Coming Soon" sections → **keep visible** (Kim, 2026-11-28: "לא צריך להסתיר כלום")

### Stage 3 — Social + insights (started 2026-12-02)
Kim's list: profiles (click a teammate's avatar → their profile, friend requests), DMs + group chats, a settings page, notifications that really work, the top-bar avatar opens a menu, a Charts page (task stats + graphs) in the nav. Kim: "אני רוצה שנתחיל לעבוד עם סוכנים נוספים" → parallel agents in waves, exclusive file ownership, same tree, agents never commit / install / build; lead integrates, verifies, runs an independent reviewer, Kim commits per wave.
- Run 15 check (Kim, browser): the invite flow worked (log: register 201 → accept 200; DB: the new account is a `TeamMember`). It looked broken because `TeamPanel` shows only socket presence (a stub → always "No one online right now"), never members. Also seen: Kim accepted his own first invite (→ "member" of his own team, no owner); every invite lands in one global workspace `default`
- Decisions (2026-12-02; key ideas Kim brought from earlier work — ideas only, nothing copied):
  1. **Live updates = polling a fingerprint**, no socket server, no install: `/api/pulse` answers a short hash of counts + newest timestamps of what the signed-in user may see; only a changed hash makes the client refetch; hidden tab = no requests (asks at once when visible again); one request at a time; the first answer is a baseline; an error keeps the old hash. Chat later fetches "messages after the last id". Online = `User.lastSeenAt` within the last 60 s
  2. **Teams: each user has their own team** (workspace id = the owner's user id — the sidebar already says "Personal workspace"); the inviter is its owner; a user can be in several teams. Ids come from the session: a team id sent by the browser is always checked against `TeamMember`
  3. **Invite: check first, burn only when the join happened**: an existing member — the inviter included — gets "You’re already in this team" and the invite stays pending; any signed-in account with the link may join (single use, 7 days)
  4. **Charts = hand-drawn SVG, no library**: `vectorEffect="non-scaling-stroke"`, number labels in HTML (SVG `<text>` stretches with the viewBox), no data → no line and no axis (a flat zero line is a false data point), a big number above each chart, time direction in one function (the UI is LTR today; Hebrew may come back)
  5. **Avatar = first letter on a per-user color** (`Array.from(name)[0]`, never `charAt` — a composite character isn't cut), the Google picture when there is one, **upload now**: the client resizes to 256 px, the server checks the file's bytes (not its name / type header), ≤ 5 MB, stored in MongoDB (no file storage needed → works after deploy too), DELETE removes it
- [x] Stage 0 (lead): `app/(app)/layout.tsx` = auth guard (moved from `dashboard/page.tsx`) + `PulseProvider` + `AppShell` (`components/layout/AppShell.tsx`: sidebar rail, phone drawer with focus trap, bottom nav, logout, `useAppShell()` → `openMenu`, `requestNewTask` / `registerNewTask` / `takePendingNewTask` (sidebar "New task" from another page → /dashboard opens the sheet on arrival), `setOpenTaskCount` (badge, published by the dashboard), `logout`); `app/dashboard` → `app/(app)/dashboard` (URL unchanged); sidebar + bottom nav items are routes — Dashboard (open-task badge; "Tasks" merged), Charts, Meetings, Chat, Spaces, Mail; the coming-soon sections are pages (`components/layout/ComingSoon.tsx`); `components/layout/PageContainer.tsx` = top bar + page paddings for every non-dashboard page; Dashboard keeps only the board + rail + its sheets / palette / FAB (Ctrl K stays dashboard-only); `Navbar` reads the user + menu from context, `NotificationsButton` in its own file; shared `components/ui/Avatar.tsx` (photo → letter on a per-user color, `Array.from` initial) + `types/user.ts` (`PublicUser`, `AVATAR_COLORS`) + `lib/publicUser.ts` (`toPublicUser`, never the email); `User` + `avatarColor`, `bio`, `lastSeenAt`, timestamps; `components/live/PulseProvider.tsx` stub; 11 icons (chart, trending-up, flame, settings, users, user-plus/-check/-minus, camera, send). Verified: tsc 0, lint 0 on the stage-0 files; dev: /dashboard /chat /meetings /spaces /mail / /login 200, chunks 0 "Module not found" with the new shell code. Not verified in a browser
- Wave 1 — ownership:
  - **A — account:** `components/common/{Navbar,Sidebar}.tsx` (after stage 0), new `components/account/**`, `app/(app)/settings/**`, `api/auth/me`, new `api/users/me/**` + `api/users/[id]/avatar`, `components/auth/AuthContext.tsx` (user fields only), `models/mongoDB/User.ts` + `lib/publicUser.ts` (after stage 0), new `models/mongoDB/Avatar.ts`
  - **B — charts:** `models/mongoDB/Task.ts`, `models/TaskAccessDataService.ts`, `api/tasks/**`, the `Task` interface in `types/types.ts` (`completedAt` only), new `api/stats/**`, `lib/services/statsService.ts`, `components/charts/**`, `app/(app)/charts/**`
  - **C — team, people, notifications:** `components/chat/TeamPanel.tsx`, `components/common/NotificationsButton.tsx`, `components/live/**`, `models/mongoDB/{Invite,TeamMember}.ts` + new `Friendship` / `Notification`, `api/teams/**`, `lib/services/teamService.ts`, `app/join/**`, new `api/{friends,notifications,pulse}/**` + `api/users/[id]/route.ts`, `app/(app)/u/**`, `types/social.ts`
- [x] **A — account:** avatar menu in the top bar on every breakpoint (`components/account/AccountMenu.tsx`: header with avatar / name / email, View profile → /u/<id>, Settings, Log out; WAI-ARIA menu button, same placement as the bell); sidebar me card = `<Avatar>` linking to your profile; `/settings` (photo upload / replace / remove resized to 256 px on the client, color picker = radio group over `AVATAR_COLORS` + "Use default", name ≤ 60, bio ≤ 280 with counter, one Save / Discard; Account: email, sign-in method, member since, change password — Google-created accounts see "You sign in with Google"); `AuthContext` user = `AuthUser` (id / name / email + the rest of `AccountUser`), `refreshUser()` / `updateUser()`, login / register fill the rest from /me in the background; `/api/auth/me` + `GET/PATCH /api/users/me`, `POST /api/users/me/password` (wrong current → 400, never 401), `POST/DELETE /api/users/me/avatar` (magic bytes JPEG / PNG / WebP, SVG refused, ≤ 5 MiB, declared Content-Length over the cap refused unread, chunked bodies drained — cancelling the stream crashed undici), `GET /api/users/[id]/avatar` (nosniff, CSP sandbox, CORP same-origin, private immutable + `?v=`); new `Avatar` model; `lib/publicUser.ts` + `AccountUser` / `toAccountUser` / `checkProfileName` / `checkProfileBio`
- [x] **B — charts:** `/charts` (`components/charts/**`): 4 tiles (completed this week vs last, completion rate, on time %, streak), "Over time" with a 7 d / 30 d / 12 w switch (Completed bars, Created vs completed lines; hover / tap / ← → Home End tooltip + live region, Chart / Table toggle), "Right now" (status segmented bar, open by priority with overdue / due today); hand-drawn SVG per decision 4, every color repeated by a text label (yellow / green and red / rose fail for color-blind readers); `Task.completedAt` set by a `pre('save')` hook (into done → now, out of done → null; old done tasks stay undated, counted in totals, left out of day series, footnote); `GET /api/stats?tz=<IANA>` (validated zone, local-day keys stepped in UTC so DST can't skip a day, on time = completion day ≤ due day, streak ends today or yesterday)
- [x] **C — team, people, notifications:** per-owner teams (`teamService`: `ensureOwnTeam`, invite workspace = inviter, accept = membership check → atomic claim → member row → release on failure; already a member → 409 `already_member`, invite stays pending; legacy 'default' invites join the inviter's team), `/api/teams/**` session-derived; `TeamPanel` = teammates (deduped, online first, green dot, links to /u/<id>, "3 teammates · 1 online"); `/u/[id]` (`components/people/**`: avatar, bio, member since, shared teams, Add friend / Request sent (Cancel) / Accept + Decline / Friends (Unfriend + confirm), Message disabled "Coming soon", own profile → Edit profile); visibility = self / teammates / friends / pending either way, anyone else the same 404 as a missing id; `Friendship` (pairKey unique, request to a stranger → 404, mutual request = accept, decline / cancel / unfriend delete) + `Notification` (friend_request / friend_accepted / team_joined) + `/api/friends/**`, `/api/notifications` (+ `/read`); bell with real items (inline Accept / Decline, Mark all as read, handled requests labelled); `/api/pulse` (always 200, `{ signedIn: false }` when signed out; sha256 → 16 chars over labelled sources; writes `lastSeenAt` ≤ every 30 s with `timestamps: false`) + `PulseProvider` (5 s while visible, hidden tab = no requests, one in flight, baseline, errors keep the hash) + `useLiveResource`; join page "You’re already in this team"; migration script for the 'default' data — **not run yet (needs Kim's OK)**: dry run = 3 invites → kim's team, kim → owner, קים קרול → member
- [x] Lead integration: pulse gets a `tasks` source (status counts, newest completedAt, open per priority, sum of open due dates — B's charts refresh when a task changes elsewhere; title edits don't move it) and a `people` source (self + teammates + friendship parties: count + newest `updatedAt` — a teammate's new name / photo shows up); dev restarted (cached schemas)
- [x] Independent review (2 read-only reviewers, server + client): no critical / high. Fixed: pulse missed profile edits (→ `people`); a photo was served to any signed-in user (→ the profile rule, same 404); the public invite check returned the full email (→ `k***@gmail.com`); the bell's feed reloaded on every page change (→ `components/live/NotificationsFeed.tsx`, one feed in the layout); focus fell to `<body>` after leaving the phone menu through a link (→ the drawer closes on the route change, `useFocusTrap` fallback = the new page's `main`); a pending "New task" could pop the sheet on a later visit (→ expires when the route isn't /dashboard); mark-as-read could flip back (→ reload after the POST); a stale /me answer could undo a just-saved profile (→ `localWritesRef`); a resize finishing after leaving Settings leaked an object URL (→ mounted guard). Checked and not a bug: Google sign-in only adds its picture when an account is first linked (later sign-ins find the user by googleId). Accepted: the sidebar badge keeps the last count on other pages (only the dashboard publishes it); Charts "overdue / due today" go stale at local midnight until something changes; a declined friend request can be re-sent at once (teammates only); notifications are never pruned
- Verified (wave 1): tsc 0; lint 0 errors (1 warning, as before); after the dev restart: C services 113/113, client 30/30, render 13/13, HTTP 64/64; A routes 100/100, UI 40/40, HTTP 42/42 (bio / color persist, createdAt present, stranger → photo 404); B stats 66/66 (a done task created over HTTP counts today); Stage 1 smoke green; /dashboard /charts /settings /u/<id> /chat /meetings /spaces /mail /login /register /join/x / 200, chunks 0 "Module not found"; dev log clean; DB after all tests: 2 users, 0 test data. B also rendered /charts in headless Chrome (the installed one, over the DevTools protocol — nothing installed) at 390 / 820 / 1440. **Not verified in a browser by Kim**
- [x] (after the wave 1 commit `d4dec1f`) 'default' → per-owner migration run: backup of `invites` + `teammembers` (EJSON) in `scratchpad/backups/`, `--apply` → `{ invites: 3, moved: 2 }` — kim = owner of his team, קים קרול = member, all 3 invites in kim's team; a second run finds nothing

### Stage 3 — overnight run (Kim, 2026-12-02 late): waves 2–5, autonomous
Kim: "תיקח את המשימה הזאת עכשיו אוטונומית ושאם יהיה דברים שצריך ליישר, תיישר. אני רוצה לחזור בבוקר ולראות שכל מה שיש לנו בסטטוסים הושלם". Same method (parallel agents, exclusive ownership, lead integrates + verifies + independent review). **Commits stay Kim's:** after each wave the lead stages it and records its tree (`git add -A` + `git write-tree` — an object, no commit, no ref moved) with a one-line message in `scratchpad/commit-plan.sh`; in the morning Kim runs it → one commit per wave, in order (`git read-tree <tree>` + `git commit -m …` for each). Not done overnight (Kim's call): removing the old `server/` folder and the unused `socket.io` / `socket.io-client` / `concurrently` dependencies (lock edits), `next/font`, password reset (email provider), deploy.

**Wave 2 — shared team board + status button + password rules.** Decisions (Kim, 2026-12-02):
- Roles owner / admin / member. Admins (and the owner) manage the team: rename it, promote members to admin and back ("he can make everyone admins"), remove people, set the permissions. Nobody changes or removes the owner; anyone else may leave
- Permissions per team (admin-set): members can edit team tasks — create / edit / move / complete — (default **on**: "all members can edit"), members can delete any team task (default **off**; a member may delete a task they created). The assignee may always change the status of a task assigned to them. One pure rule for server + client: `lib/teamPermissions.ts`
- Team task = a Task with `teamId` (= workspace id) + optional `assigneeId` (a member); `userId` = who created it. Personal tasks keep `teamId: null`
- Personal dashboard + agenda + Charts = "my work": personal tasks + team tasks assigned to me (Kim agreed to the recommendation, "maybe filter later"); a scope filter shows a whole team's tasks
- Spaces (sidebar item, coming soon until now) = my teams → `/spaces/<teamId>`: Board (shared tasks, same Cards / List / Board views), Members (roles, remove, invite), Settings (admins: name, permissions), Whiteboard (wave 4)
- Notifications: `task_assigned`, `team_role_changed`
- Status button on every task card (Kim: the › "Move to In progress" next to the "Change status" cycle made no sense): one labelled next step — To do [▶ Start] → In progress [✓ Complete] → Completed [↺ Reopen] → To do; the cycle button and the board's › go; ‹ "Move back to …" stays; the ring stays (done ↔ to do)
- Password rules (lead): at least 8 characters, at most 72 bytes (bcrypt ignores the rest), register + change password; existing passwords keep working (login doesn't check the rule)
- [x] Lead foundation: `types/team.ts`, `lib/teamPermissions.ts`, `TeamView` + `name` / `permissions`, `NotificationType` + `task_assigned` / `team_role_changed`, `Task.assigneeId` in the client type, `types/chat.ts` (wave 3 contract); password rules (`utils/passwordRules.ts`: 8+ characters, ≤ 72 bytes, register + change password + both forms — 7 chars → "Use at least 8 characters.", 37 Hebrew letters (74 bytes) → too long, login unchanged)
- Ownership — **S (server):** `models/mongoDB/{Task,TeamMember}.ts` + new `Team.ts`, `models/TaskAccessDataService.ts`, `api/tasks/**`, `api/teams/**` (except the invite accept flow's behaviour), `api/agenda/**`, `api/search` (task part), `api/stats`, `lib/services/{teamService,agendaService,statsService,pulseService,notificationService,friendService}.ts`, `types/social.ts`. **T (client):** `app/(app)/spaces/**`, new `components/spaces/**`, `components/dashboard/{Dashboard,TaskCard,TaskListItem,KanbanBoard,FilterChips,StatCards,TaskViewToggle}.tsx` + a shared board component, `components/modals/ModalComponent.tsx`, `hooks/useTasks.tsx`, task client services, `components/common/{Sidebar,NotificationsButton}.tsx`, `components/chat/TeamPanel.tsx`. **Lead:** password rules (`api/auth/register`, `api/users/me/password`, `components/auth/Register.tsx`, `components/account/AccountSection.tsx`, new `utils/passwordRules.ts`)

**Wave 3 — messaging (in parallel with wave 2).** Decisions (lead, under Kim's mandate):
- Conversations: `dm` (two people — friends or teammates; one per pair), `group` (named, created by anyone from friends / teammates; creator = admin who can rename / add / remove; anyone may leave), `team` (one per team, members = the team's members live — no sync)
- Transport per decision 1: the pulse carries a chat part (conversation count, newest message time, my unread count); an open thread polls "messages after the last id" every 3 s while visible; read state = each member's `lastReadAt`
- `/chat`: conversation list (unread badges, last message preview, new DM / new group) + thread (day separators, sender avatars, own messages on the right, Enter sends / Shift+Enter new line, optimistic send with retry, load older on scroll up); phone = list → thread; sidebar / bottom nav Chat badge = unread conversations; "Message" on a profile opens the DM; Team panel "Open chat" opens the team conversation
- Replaces the stub: `ChatPanel`, `MessageBubble`, `SocketContext`, `useSocket`, `api/socket`, `PresenceUser`, the duplicate `SocketProvider`; search's message bucket = messages in my conversations
- Ownership — **MS (server):** `models/mongoDB/Message.ts` (reshaped) + new `Conversation` model, new `api/chat/**`, new `lib/services/chatService.ts` (exports a pulse reader; the lead wires it into `pulseService`), `api/search` message part (coordinate: the lead merges if S also edits the route), `app/api/socket` (remove). **MC (client):** `app/(app)/chat/**`, new `components/chat/**` except `TeamPanel.tsx`, remove `ChatPanel` / `MessageBubble` / `contexts/SocketContext.tsx` / `hooks/useSocket.ts`, `components/people/ProfileView.tsx` (Message button), `app/layout.tsx` (drop the duplicate provider). Dashboard / TeamPanel / Sidebar / bottom-nav wiring: T wires to the contract (`/chat?with=<userId>`, `/chat/<conversationId>`, unread count from `GET /api/chat/unread`)

**Wave 4 — Whiteboard in Spaces** (Kim, 2026-12-02: drawings, sticky notes — an infinite whiteboard per team). Our own design. Decisions (lead): one board per team to start; elements stored one document each (sticky, text, rectangle, ellipse, line / arrow, freehand path) with a version and `updatedAt`; while the board is open it polls changes since its last sync every ~1.5 s (last write wins per element; no socket, no install); pan / zoom, toolbar, colors, select / move / resize / delete, local undo / redo, keyboard shortcuts, touch basics; permissions follow the team's (`membersCanEdit`). Server + client agent

**Wave 5 — open code issues:** Mongoose `ValidationError` / `CastError` → 400; `TaskCard.tsx` / `CalendarSidebar.tsx` non-component exports → own files (HMR); phone board search field; login / register answer the full account (no background /me); old `docs/` (≈35 files from before 2026-11-27, partly contradictory) marked as history with a pointer to CLAUDE.md (nothing deleted); anything the reviews leave open

**Backlog sweep (Kim, 2026-12-02: "you only listed my latest requests — check the whole status file").** Everything still open in this file and the old plans, and where it goes:
- Added to wave 3: **message → task / note** (the old stub had it — `chat:convert`, MessageBubble hover actions, Task.linkedMessageId): an action on each message creates a task or a note from it
- [x] **S done:** `Team` model (name ≤ 60, '' = never named → "<first name>’s team", permissions; every user always has their own team), roles incl. admin, `GET/PATCH /api/teams/[id]`, `PATCH/DELETE /api/teams/[id]/members/[userId]` (role / remove / leave → their assigned team tasks unassigned), invites to a team you own / admin; Task `assigneeId` + `updatedAt` (timestamps updatedAt only) + indexes; access in `TaskAccessDataService` (`myWorkTaskFilter`, `visibleTaskFilter`, edit vs status from Mongoose's modified paths — an assignee without edit rights can still complete; 404 for invisible, 403 for not allowed, 400 for shape); `GET /api/tasks?scope=mine|personal|team&teamId=`; agenda + stats = my work; notifications `task_assigned` / `team_role_changed` (+ `team_joined` also to the inviting admin); pulse covers every visible task (+ updatedAt), roles, team settings. Tests: S 136/136, routes 12/12, HTTP 48/48 after the restart; C 113/113 + 64/64 and B 66/66 still green (C's tests updated where behaviour changed: title edits now move the hash; everyone has a team)
- [x] **MS done:** `Conversation` (dm pairKey / team teamId unique partial indexes), `ConversationRead` (lastReadAt per user), `Message` reshaped and registered as model `ChatMessage` on the same `messages` collection (a fresh name avoids the cached schema), `api/chat/**` per `types/chat.ts` (+ convert to task / note with `linkedMessageId`), 403 "You can no longer message <name>" when a DM partner is no longer a friend / teammate, groups (admins, handover on leave, empty group deleted), team conversations follow TeamMember live, unread from `joinedAt` for team conversations, ~9 queries per list; search scoped (messages in my conversations, tasks = `visibleTaskFilter`); `api/socket` deleted. Tests 140/140 + HTTP 58/58. Lead: `Notification` enum + the two new types, `['chat', chatPulsePart]` wired into the pulse, dev restarted
- [x] **M done (wave 6, part 1):** `/meetings` = Upcoming (next / past 30 days grouped by day, Now / Ended only when an end time exists, row actions edit / +1d / +7d / delete — a row delete of a recurring occurrence deletes only it, the sheet has the scope picker) | Calendar (the rail's `MonthGrid`, meetings only, selected-day panel); `?view=calendar` / `?range=past`; `hooks/useMeetingActions.ts` = a faithful copy of the dashboard's meeting logic (the dashboard switches to it after T). Tests: days 47, hook 54 (real server), months 17, render 34, Chrome screenshots 32 (390 / 820 / 1440). Lead: `Meeting` gets `updatedAt` (timestamps updatedAt only) + a `meetings` pulse source (needs the next dev restart)
- [x] **T done:** status step button (Start / Complete / Reopen, accessible name with the destination; the cycle button and the board's › gone; ‹ always visible; compact board cards: ‹ + step + a ⋯ menu with Edit / Move to … / Delete), `components/dashboard/TaskBoard.tsx` (the shared board) + `TaskScopeSelect` (My tasks / Personal only / each team) + `taskScope.ts` (`taskAccess` = `canOnTeamTask`), team badge (My tasks) / assignee chip (team scopes), read-only cards and a read-only task sheet (the assignee keeps "Save status"), Team + Assignee fields in the sheet (new team tasks start unassigned), `useTasks(scope)` refetches on the pulse and drops stale answers, `/spaces` (cards: name, owner, role, avatars, open tasks) + `/spaces/[teamId]` (tabs Board / Members / Settings / Whiteboard ↔ `?tab=`; roles, remove, leave, invite with Copy link, settings switches), chat stub out of Dashboard, Chat unread badge (sidebar, rail dot, bottom nav — `hooks/useChatUnread.ts`), bell texts for the new types, TeamPanel "Open chat" → `/chat?team=<own team>`, icons play / rotate-ccw / more-horizontal / shield / crown / copy / pen-tool. Tests 87/87, HTTP 32/32, Chrome 50/50 + 37 screenshots (`scratchpad/agent-t/shots/`)
- [x] **MC done:** `/chat` (`app/(app)/chat/{layout,page,[id]/page}.tsx` + `components/chat/**`): list | thread from 1024 px, below that the URL decides (phone thread = a fixed screen above the bottom nav, top bar hidden); `useThreadMessages` (newest page, 3 s `?after=` poll while visible via raw fetch, `?before=` paging keeping the scroll, optimistic send with clientId + Retry / Discard, mark read, polite live region for incoming only, 404 → "Conversation not found"); day + sender grouping, safe linkify, "N new messages ↓"; message actions (Create task / Save as note / Copy text — keyboard roving, hover ⋯, long-press); New message / New group, Members / Rename / Add people / Leave; `/chat?with=` / `?team=`; touch devices: Enter = new line, the send button sends (phones have no Shift+Enter); ProfileView "Message" enabled; palette message results open the conversation; stub deleted (`ChatPanel`, `MessageBubble`, `SocketContext`, `useSocket`, the provider in `app/layout.tsx`, `ChatMessage` / `PresenceUser` types). Tests 47/47 + 76/76, Chrome flows + screenshots (`scratchpad/agent-mc/`). Left for wave 5: `ConfirmProvider` still the old purple card; the bottom nav's 70 px is hard-coded in ChatThread / ChatStart (→ a `--bottom-nav-h` CSS variable)
- [x] **W done (wave 4):** `Whiteboard` (`_id` = team, atomic `seq` per batch + a `pending` list so a reader's cursor never passes a batch still writing) + `WhiteboardElement` (soft delete, unique per board), `GET /api/whiteboards/[teamId]?since=` + `POST …/ops` (LWW per element, validation: finite bounded numbers, text ≤ 2000, ≤ 2000 points, ≤ 200 ops, ≤ 5000 live elements, 413 over 4 MB; edit = `canOnTeamTask(…, 'edit')`, strangers 404), `components/whiteboard/**` (SVG canvas, tools V H S T R O A L P, colors, select / marquee / move / resize / duplicate / front–back, text editing, local undo / redo, sync status, outline panel, shortcuts help, touch gestures; 1.5 s poll while visible, 300 ms flush + keepalive on hide, backoff when offline, remote updates never overwrite an element being edited), full-screen route `/spaces/[teamId]/whiteboard`; mounted by the lead in `TeamSpace` (replaces the placeholder). Tests 230/230 (server 77, sync 49, geometry 53, browser 35, touch + perf 16 — 2.3 ms script per drag move on 400 elements)
- [x] Independent reviews of waves 2–3 (server + client): no critical / high. Server fixes (lead): an admin's pending invites die with their admin rights (`acceptInvite` re-checks the inviter's role); index `{conversationId, createdAt, senderId}` for the per-pulse unread count; a team conversation counts unread from max(read marker, joinedAt) (leave + rejoin); `membersCanDelete` documented as "only while edit is on"; pulse `invites` source (pending invites of teams I run). Client fixes → agent F (session-expiry in the thread poll, picker focus, badge refresh after read, settings delete switch cleared when edit goes off, invite errors show the server message, repeated live-region announcements). Accepted: a race can leave a task assigned to someone who just left; the group size cap isn't atomic; sidebar "New task" on the Members / Settings tabs falls back to the dashboard
- [x] **F done:** the 6 client review fixes (thread poll: 401 → session-expiry event, 403 → the server's message; picker search focused after contacts load; `refreshChatUnread()` after a successful mark-read; settings: edit off clears delete, stored "edit off + delete on" loads as off; TeamPanel invite errors show the server's message; repeated identical announcements re-announced). Tests 39/39 + Chrome 31/31 (the same tests fail on the old code)
- [x] **Phase A verified (2026-12-02/03 night, after a dev restart):** tsc 0; ESLint 0 errors (1 warning, as before); every agent suite green — A 100 / 40 / 42, B 66, C 113 / 64 / 30 / 13, S 136 / 48 / 12, T 87 / 32, MS 140 / 58, MC 47 / 76, M 47 / 54 / 17 / 34, W 77 / 49 / 53, F 39; Stage 1 smoke green; /dashboard /charts /settings /spaces /spaces/<id> (+ ?tab=whiteboard, /whiteboard) /chat /chat/x /meetings /u/<id> /login /register /join/x / all 200, 0 "Module not found"; dev log clean; DB: 2 users, 0 test data (one orphan test Team row removed). Raw outputs in `scratchpad/phase-a-results/`. Staged + tree recorded in `scratchpad/commit-plan.sh` ("Phase A")
- Paused 2026-12-03 morning (usage limit) → **Kim committed Phase A as `213087a`**, then (2026-12-03, daytime) "תמשיך עם שלב B": X and L resumed with their context (their partial edits were intact in the tree), dev restarted by the lead
- **Phase B (running, 2026-12-03):** X = wave 5 (httpError 400s, CalendarSidebar helper split, phone search, login / register full account, taskService.ts removed + B's test ported, ConfirmProvider restyle, `--bottom-nav-h`, solo team conversations hidden, docs/ banners) and L = wave 7 (tags + task ↔ note / meeting links for personal tasks, tag filter, TaskCard helper split), plus **P** started at the same time on the parts that don't touch X's / L's files — owns `Dashboard.tsx`, `hooks/useMeetingActions.ts`, `store/**`, `hooks/useSearch.ts`, `CommandPalette.tsx`, `NotesWidget.tsx`, `NotificationsButton.tsx`, `ChartsView.tsx`, `TeamPanel.tsx`, `Whiteboard.tsx` (loading state): Dashboard → `useMeetingActions`, `next/dynamic` for the meeting / note / calendar sheets + palette (idle prefetch), Zustand → local state in `useSearch`, skeletons for text-only loading states (console.log: already 0). Left for after L: lazy-load `ModalComponent` in `TaskBoard`, skeletons in X's / L's files. Prod build baseline (HEAD `213087a`): /dashboard 214 kB First Load JS, /spaces/[teamId] 215, /meetings 159, /chat/[id] 145, /charts 144, shared 87.3 (`scratchpad/build-base.log`)
- [x] **X done (wave 5):** `errorResponse` → 400 for Mongoose `ValidationError` / `CastError` with one readable sentence (schema's own message kept; enum → "“bogus” isn’t a valid priority.", cast → "Invalid due date.", query cast → "Invalid id."; duplicate key / anything else as before); `components/modals/calendarAgenda.ts` (agenda helpers) → CalendarSidebar exports only components (Next's `isReactRefreshBoundary`: false → true); phone board search in Navbar (search button → a `role="search"` row inside the sticky bar: 16px field, "Search everything" → palette, ✕ / Escape close + clear + focus back; stays open while a filter is applied; tablet / desktop measure identical); login / register answer `toAccountUser` (deep-equal to /me; no background /me any more); `lib/services/taskService.ts` deleted (B's stats test ported to `rescheduleTask`); ConfirmProvider restyled (surface, `rounded-tm-lg`, `bg-grad`; danger = red-600 — white on tone-red is 3.8:1); `--bottom-nav-h: 70px` (the nav was 69.5 px on pages with an active item, 66.5 without → now 70 everywhere; chat frames pixel-identical, the whiteboard frame 4 px shorter so it ends at the nav); team conversations of a team you're alone in hidden from the list (`/chat?team=` still opens them); 27 docs/*.md got a "historical document" banner. Tests: errors 30, auth shape 25, solo team 22, HMR 14, UI (Chrome) 45 + every suite in the brief green (MC's 70px assertion updated on purpose; MS's leftover check tripped once by another agent's live test user → 140/140 alone). Lead: `getUnread` (the Chat badge) skips hidden solo-team conversations too (one TeamMember count; lead-b unread 11/11); AppShell / ToastProvider phone offsets → `var(--bottom-nav-h)` + 80 / 82 px (pixel-identical)
- [x] **L done (wave 7):** tags on any task (`components/tasks/tagRules.ts`, shared by server + input: NFC + trim + collapsed spaces, case-insensitive dedupe keeping the first spelling, 1–30 code points, no commas / control chars, ≤ 10; stored only when they differ — resending the same list isn't an edit; a team task's tags = 'edit'); tag input (combobox: Enter / comma / paste, Backspace, ✕, suggestions from the board's tags, typed-but-not-added text is added on save), pills (card 4 + "+N", board card 2, list row 3, color from the tag text — 7 tones, no lavender (team badge), tag icon so green ≠ "Completed"), board tag filter (portaled popover, search when > 8 tags, any-of, works with status chips + search, "Show all" clears; search matches tags); links for personal tasks only (≤ 20 notes + 1 meeting; someone else's / missing → the same 400; a recurring occurrence → the series id; a team task with links → 400; a deleted note / meeting shows nothing and drops off on the next save); task sheet Links section (inline note / meeting pickers), "Linked tasks" in the note / meeting sheets (`GET /api/tasks?linkedNote=` / `?linkedMeeting=`); TaskCard non-component exports → `components/tasks/{taskVisuals.ts,useTaskQuickActions.tsx}`. No schema change. Tests: pure + render 60, HTTP 56, Chrome 59 (390 / 820 / 1440), T 87 / 32, S 136 / 48, B 66, C 113. Decision (lead): the task sheet (`ModalComponent`) is NOT lazy-loaded — sheets stack by mount order, and a lazily mounted task sheet could land above the note / meeting sheet it opens. One L run saw kim's Team row appear mid-test: created lazily when kim opened the app (lastSeenAt 159 s earlier), not by a test
- [x] Server review of X + L (read-only, with HTTP probes): no critical / high / medium; links can't reach someone else's note / meeting, no existence leak, the personal-only rule holds on moves. Fixed (lead), both LOW: (1) tags drop zero-width / word-joiner / BOM and bidi embedding / override / isolate characters, C1 controls refused (ZWJ / ZWNJ kept) — `lead-b/tags-test` 11/11; (2) a solo team's conversation is hidden only while it has nothing unread (a teammate who wrote and then left no longer makes the message vanish) — so `getUnread` is back to counting everything and still matches the list (`lead-b/unread-test` 14/14); L 60 / 56, X solo team 22, MS http 58 green (MS services 139/140: its global "no test users left" check counted the client reviewer's live users)
- Client review of X + L (Chrome): no critical / high. MEDIUM → back to L: the tag input's blur-on-press fix fails on touch (pointerup fires before the tap's blur → a lost tap, and after a touch scroll the list stays open over Save); a save with stale note / meeting lists drops the task's links (`linkedNoteIds: []`). LOW → L: paste past 10 tags leaves uneditable text; focus to <body> after removing a tag-filter chip / "Clear" / unlinking with a picker open. LOW → X: the phone search field is 45 px wide at 320 px
- [x] Review fixes: **L** — the tag suggestion list is placed (before paint) so it never reaches past the sheet's content: opens down / up / capped by the room around the field → opening / closing never changes the sheet's scroll height, blur closes at once for mouse, touch, touch-scroll and keyboard (the pointer-timer approach removed; not portaled — the sheet is aria-modal); links are sent only when changed in this sheet (compared with the task as opened, not with the possibly stale lists) + each opening has its own request key (loading shows again); field read-only only when full AND empty; focus after removing a filter chip → next / previous chip / Tags button, after Clear → first checkbox / Done, after unlinking with a picker open → its search field; "Loading links…" skeleton. Chrome 87 (incl. real touch via `Input.dispatchTouchEvent`, a failed /api/notes refresh keeping all links), pure 62, HTTP 56, T 87. **X** — below 380 px "Search everything" is a 44 px icon button with the same name (field 136 px at 320, 115 at 390 unchanged); ChatThread bubble skeleton; AgendaSkeleton on the shared Skeleton (`motion-safe:`). UI 52, skeleton 8, MC 76 / 47, M 34, HMR 14
- [x] **P done (wave 6 rest):** Dashboard uses `useMeetingActions` (the hook was already identical to HEAD's inline handlers; old vs new Dashboard rendered side by side: same requests / toasts / confirms / refreshes, 29/29); `MeetingModal` / `NoteModal` / `CalendarModal` / `CommandPalette` code-split (`LazyDialog` in Dashboard.tsx: one `import()` map, idle prefetch — `requestIdleCallback`, 1.5 s timeout fallback —, mounts closed then opens so react-modal animates, stays mounted, an error boundary turns a failed chunk into a toast + retry on the next open; first open after prefetch 21–34 ms, cold 327–352 ms in dev; a first Ctrl K before the chunk arrives still opens the palette); the meeting / note sheets keep their item while fading out (the title no longer flips to "New …"); `<TaskBoard onOpenNote onOpenMeeting>` wired — note / meeting sheet on top of the task sheet, Escape → focus back to the link title (Chrome, warm + cold); Zustand removed (`useSearch` owns query / results / loading / error / retry; HEAD and new run through the same script); `components/ui/Skeleton.tsx` + skeletons in Notes, the bell panel, Charts (heights measured per breakpoint), TeamPanel (148 → 148 px), Whiteboard; FAB → `var(--bottom-nav-h)`; TeamPanel "Open chat" only when your own team has someone besides you. Tests: equivalence 29, lazy dialogs 17, search 33, skeleton render 28, Run 12 useSearch ported 46, M 34 / 54, T 87, Chrome 51 with 0 console errors (C's render test: TeamPanel loading expectation updated by the lead → 13/13). Needs Kim: remove the `zustand` dependency (package.json + 1 lock entry, 0 transitive) + its `optimizePackageImports` entry + the dead `@/store/*` tsconfig alias. Follow-ups sent to X (ChatThread skeleton, AgendaSkeleton `motion-safe:`) and L (TaskLinks skeleton)
- [x] Review of P's diff (Chrome on dev, chunks failed / held over CDP): no critical / high / medium — lazy dialogs (first Ctrl K with the chunk held, chunk failure → toast → recovery, stacking above the task sheet and the calendar, close animation, focus), the meeting hook (line by line vs HEAD), kept-on-close items ("New note" after an edit opens blank), skeletons, phone FAB (16 px above the nav). LOW fixed (lead): `useSearch` — after a failed search, typing a letter and deleting it found the old failed run under the same key → no loading, no error, "0 results" while the new request was out → the failed run is dropped together with its error (`agent-p/search-retype-test` 5/5; against the unfixed hook 3/5 — it catches the bug); search 33, Run 12 ported 46. Accepted (in HEAD too): Ctrl K within 300 ms of closing a sheet — react-modal hands focus back to the opener when the fade ends, taking it out of the palette input Lead: production `next build` baseline (HEAD, in a scratch copy) now, the same build of the final tree at the end; then a review of Phase B, a full run, the Phase B tree in `commit-plan.sh`, the report in Hebrew
- [x] **Phase B verified (2026-12-03):** tsc 0; ESLint 0 errors (1 warning, as before); full run (`scratchpad/phase-b-run.sh`, sequential) — A 100 / 39 / 42, B 66, C 113 / 30 / 13 / 64, F 39, M 47 / 54 / 17 / 34, MC 47 / 76, MS 140 / 58, S 136 / 12 / 48, T 87 / 32, W 53 / 77 / 49, X 30 / 25 / 22 / 14 / 8 / 52, L 62 / 56 / 87, P 29 / 17 / 33 / 5 / 28 / 46 / 51, lead 14 / 11; Stage 1 smoke green. T's t-test crashed once at a fixed 1 ms wait after `render` (pre-existing flake, P saw it in the baseline too) → it now waits for React's first render (5/5 runs green); T's http-test keeps its users for screenshots → the runner calls `agent-t/cleanup.js`. DB after: 2 users, 0 test data. Dev log: 3 compile errors mid-edit by agents (files compile now) + 3 Next dev "Failed to generate static paths … Unexpected end of JSON input" (a manifest read during a concurrent compile; the request itself answered 200). Production build of the final tree (scratch copy, dev untouched): ✓ compiled; /dashboard First Load 214 kB → 214 kB (page code 19.2 → 10.4 kB; its eager JS 666.8 → 665.1 KiB raw) while tags + links were added — the 4 lazy dialogs = 40.3 KiB raw / 14.3 KiB gzip moved out of the first load; /spaces/[teamId] 215 → 226 kB (the task sheet with tags + links, eager there as before), /meetings 159 → 163 (Linked tasks in the meeting sheet), others +0–1 kB; logs `scratchpad/build-{base,final}.log`. Staged for Kim (`git add -A`); message: `feat(stage3): task tags and links, phone board search, lazy-loaded dashboard dialogs, skeletons and cleanup (400s for invalid data, HMR splits, confirm restyle)` → **Kim committed `9b178f6`**. Stage 3 waves 1–7 all done in code
- Running in parallel since 2026-12-02 night: S, T (wave 2), MS, MC (wave 3), **W** (wave 4 — owns `models/mongoDB/{Whiteboard,WhiteboardElement}.ts`, `api/whiteboards/**`, `lib/services/whiteboardService.ts`, `types/whiteboard.ts`, `components/whiteboard/**`, `app/(app)/spaces/[teamId]/whiteboard/page.tsx`; the lead mounts `<Whiteboard teamId variant="tab" />` into T's tab slot) and **M** (the Meetings page — owns `app/(app)/meetings/**`, `components/meetings/**`, `hooks/useMeetingActions.ts` (a copy of the dashboard's meeting logic; the lead switches Dashboard to it later)). Waves 5, 6 (performance) and 7 start after T (same files)
- **Wave 6 — Meetings page + performance:** the sidebar's Meetings item becomes a real page (upcoming meetings list + the month / week calendar, reusing the rail's pieces); old Phase 3 "Performance & Polish" (never started): `React.lazy` for the sheets / palette / heavy pages, skeleton loaders where a spinner shows today, the Zustand store (used only by search now) audited or replaced by local state, a production `next build` size check, leftover `console.log`s
- **Wave 7 — links & tags** (old Phase 0 schema, never in the UI): Task `linkedNoteIds` / `linkedMeetingId` / `tags` — link a task to notes and a meeting from the task sheet, tags on tasks with a filter
- **Password reset by email (started 2026-12-19, lead only).** Kim opened a Resend account, `RESEND_API_KEY` is in `.env.local` (names may be listed, values never read). No package: one `fetch` to Resend's REST API
  - [x] Server: `PasswordReset` model (only the token's sha256, 30 min, single use), `lib/email.ts` + `lib/emailTemplates.ts`, `lib/services/passwordResetService.ts`, `POST /api/auth/password-reset` (same answer with or without an account; 1 email a minute, 5 an hour per account; a Google-created account gets "you sign in with Google"), `GET` / `POST /api/auth/password-reset/[token]`
  - [x] Client: "Forgot password?" in the password label row (as in the Sign In design), `/forgot-password`, `/reset-password/<token>` (signs in on success), `?next=` kept all the way
  - [x] Verified (2026-12-19): tsc 0, ESLint 0 errors; API 37/37 and headless Chrome 20/20 (390 / 820 / 1440) against a dev server whose Resend calls were captured locally; one real send accepted by Resend (to their test inbox `delivered@resend.dev`)
  - Until a domain is verified in Resend, emails only reach the address the Resend account was opened with. At deploy: verify a domain, set `EMAIL_FROM`, `RESEND_API_KEY` and `NEXT_PUBLIC_APP_URL` (production refuses to build links without it)
  - Known: sessions are 7-day tokens with no server-side record, so other signed-in devices stay signed in after a reset (same as changing the password in Settings)
- **Atlas → closed (Kim, 2026-12-19):** the leaked database user is deleted and the old cluster is paused and empty; production gets a new user / cluster with the password only in env vars
- **Old Google OAuth client → parked (Kim, 2026-12-19):** no reason to delete it now; if it ever happens, guide Kim through it on its own, not inside a list of tasks
- **Hebrew / RTL → decided (Kim, 2026-12-08):** the app becomes bilingual, English + Hebrew, switched by a button in the navbar. Plan pending Kim's go (see the reply of 2026-12-08); the `rtl-landing-scaffold` skill was evaluated: a scaffold for new Next 15 / Tailwind v4 marketing sites, not for converting this app — only its Hebrew font choice (Heebo) carries over
- **Needs Kim (not overnight):** what the sidebar's **Mail** section should become (or drop it — chat covers messages); deploy (hosting, DB, production Google redirect URI); ~~removing `server/` + `socket.io` / `socket.io-client` / `concurrently`~~ → done 2026-12-26; `next/font`; ~~merging this branch into `main`~~ → done 2026-12-26 (force-push, see Security under Open issues); the browser checks listed under Open issues
- Out of scope by Kim's call (personal build, product first): the old Phase 3 security list (rate limiting, HSTS / CSP headers, field encryption, audit logs, Sentry)

### Stage 4 — Projects in Spaces (started 2026-12-25)
Kim's go (2026-12-25): "כן, סטטוסים לכל פרויקט, תתחיל בבסיס" + run it autonomously while he's away, parallel agents after the foundation, everything recorded here. Commits stay Kim's: after each wave the lead stages it and records its tree (`git add -A` + `git write-tree`, no commit, no ref moved) with a one-line message in `scratchpad/commit-plan.sh`.
Kim (2026-12-24/25) shared screenshots of a project management tool as a reference — ideas only, our own design and code, nothing copied, the tool isn't named here. "כן, כמה פרויקטים בתוך ספייס, תתכנן". A team space holds several projects; each has an overview, milestones on a timeline, a live board (Milestones / Board / Table views) and tickets that open in a side drawer. Team tasks without a project stay on the team's Board as today.

**Decisions (lead defaults, told to Kim, can change)**
1. A project belongs to one team; every member of the team sees all its projects (no per-project members for now). Personal tasks never belong to a project
2. **Stages:** each project has its own ordered stages (name + color), each in one of three groups — To do / In progress / Done. A task's `status` = its stage's group, kept in sync by the server → the personal dashboard, Charts, filters, the step button and `completedAt` keep working unchanged. A status change from outside the project (step button, check ring, team board drag) → the first stage of that group, or the current stage if it's already in it. New project: Not started · In progress · In review · Done. At least one stage per group, ≤ 12
3. Permissions — one pure rule `canOnProject` in `lib/teamPermissions.ts`: create a project, edit its details and milestones = whoever may edit team tasks (`membersCanEdit`); stages, archive, delete = owner / admins. Tasks in a project follow the existing team task rules
4. Nothing disappears by surprise: deleting a project moves its tasks to the team board (project / milestone / stage cleared, status kept); deleting a milestone leaves its tasks without one; deleting a stage moves its tasks to the first stage of the same group. Archive = read-only, hidden from the list, restore any time
5. New task fields: `projectId`, `milestoneId`, `stageId`, `type` (task / feature / bug / improvement, default task), `effort` (XS–XL or none), `startDate`, `content` (rich text). `description` stays as the ticket's short summary. Due date stays date-only (the agenda matches by day); a time can come later. A task may move between projects of the same team (milestone cleared, stage mapped by group), never out of its team
6. Project details = description, color, lead (a member), start / target date, a free label / value list (company, contact, phone… whatever the team needs, ≤ 12) + links (label + http(s) / mailto, ≤ 10). Nothing client-specific in the schema
7. Milestone = name, description, optional start / end (end ≥ start; neither = "Undated"), order. Progress = done-group tasks / all its tasks; "current" = today within its dates, else the next upcoming one
8. The ticket opens as a side drawer (phone: full screen) for every project task, from anywhere (project page, team board, dashboard, palette); `?task=<id>` opens it from a link. Other tasks keep today's sheet for now
9. Content editor: **our own, no install** — `contentEditable` with a fixed set (paragraph, 3 heading sizes, bullet / numbered list, quote, bold / italic / underline, link), stored as our own JSON blocks (never HTML), checked on the server (block types, http(s) / mailto links only, ≤ 100 KB), rendered as React elements (no innerHTML); paste = plain text; saves on blur and after 1.5 s idle (Saving / Saved / Retry). A library (TipTap / Lexical) would be an install → only if Kim asks
10. Timeline, donut and bars hand-drawn like Charts (Stage 3 decision 4), no chart library; every color repeated by a text label
11. Live updates through the pulse: a `projects` source (projects + milestones of my teams: count + newest updatedAt); task changes are already covered

**Screens**
- Space tabs: **Projects** (first) · Board · Members · Settings · Whiteboard. Projects = cards (color, name, lead, progress bar + %, current milestone, open tasks, target date), New project, Show archived
- Team Board: every team task as today + a project badge on cards + a project filter (All / No project / each project)
- Project page `/spaces/[teamId]/projects/[projectId]`: breadcrumb Spaces / team / project, name + description, Project settings (drawer: details, links, stages editor, archive / delete)
  - Three cards: **Details** · **Summary (live)** — milestone(s) running now, in progress (top 5, newest change), recently done (top 5 by completedAt), recently added · **Progress** — milestone picker (All / each), donut % done, count per stage grouped by group, "17 of 24 done"
  - **Timeline:** a row per milestone (number, name, dates, length), bar start → end filled by % done, done = green + "Done", today line, zoom (weeks / months / quarters) + Jump to today, undated milestones as chips, New milestone; click → milestone sheet (edit / delete); drag to move / resize, the sheet being the keyboard / touch alternative; phone = horizontal scroll with a sticky names column
  - **Live board**, view in the URL (`?view=milestones|board|table`): **Milestones** = collapsible groups (dates, count, % done, current marked), Expand / Collapse all, "No milestone" last, "+ Add task" inside a group · **Board** = one column per stage (the Kanban generalized from 3 statuses to the project's stages), drag between stages · **Table** = Ticket (+ type), Stage, Priority, Effort, Milestone, Assignee, Start, Due — inline editing, sort by column, filters (All / Open / Done, milestone, assignee, tags, search), row checkboxes → bulk stage / milestone / assignee / priority / delete, Export CSV (built in the browser)
- Ticket drawer: title, summary, stage (grouped dropdown), priority, type, effort, milestone, assignee, start / due, tags, created / updated (and by whom), content editor, delete; Esc closes, focus back to what opened it

**Waves** (parallel agents, exclusive file ownership, same tree; agents never commit / install / build; the lead integrates, verifies, runs independent reviews; Kim commits per wave)
- P0 — lead foundation: `types/project.ts` (Project, Milestone, Stage, stage groups, task type, effort, content blocks, limits, default stages, the API shapes), `lib/projectRules.ts` (pure, client + server: stage list checks, stage ↔ status, milestone progress / current milestone, content checks, summary + progress figures), `canOnProject`, the new Task fields in the model + client type, icons; dev restart. API: `GET/POST /api/projects?teamId=`, `GET/PATCH/DELETE /api/projects/[id]` (PATCH `{ archived }` archives / restores), `GET/POST /api/projects/[id]/milestones`, `PATCH/DELETE …/milestones/[milestoneId]`, `POST …/milestones/order`, `GET /api/tasks?scope=project&projectId=`; a stranger gets the same 404 as a missing id
- [x] **P0 done (lead, 2026-12-25):** `types/project.ts` (shapes, limits, `DEFAULT_STAGES`, API shapes; ticket type field = `taskType` — `type` is the search results' discriminator), `lib/projectRules.ts` (field / stage / content checks, stage ↔ status, progress, milestone state / current, summary lists, `localTodayKey`), `canOnProject` (archived → only 'manage'), Task model + client type: `projectId`, `milestoneId`, `stageId`, `taskType`, `effort`, `startDate`, `content` (+ client `hasContent`) + index `projectId`, `taskScope` kind `project` (`/api/tasks?scope=project&projectId=`), `components/projects/projectVisuals.ts` (palette hex, type / group icons), `components/projects/projectWorkspace.ts` (the context PO provides and PT / PB / PD read: data, `can`, `taskAccess`, task / milestone / project actions, `ticket` + `openTicket` / `openNewTicket` / `closeTicket`), `components/ui/SideDrawer.tsx` (react-modal, own `side-drawer*` classes in globals.css: right panel 520 / 760 px, phone full screen, reduced motion fades), placeholders `projects/{timeline/ProjectTimeline,board/ProjectLiveBoard,ticket/TicketDrawer}.tsx`, 21 icons. Verified: tsc 0, ESLint 0 on the files, rules 59/59, model 7/7 (`scratchpad/lead-p0/`; `scratchpad/tools/ts-require.js` runs app TypeScript in Node for every agent's tests). Staged; tree `53314afed3a5aee4edf280012dcb3da43bcd7389` recorded in `scratchpad/commit-plan.sh` ("feat(projects): stage 4 foundation, project types and shared rules, task fields, side drawer")
- P1 — in parallel (**running since 2026-12-25**, 5 agents, dev server on :3002; Chrome ports PO 9301 / PT 9302 / PB 9303 / PD 9304; test users `@<agent>.p4.test`, each agent deletes its own). Extra ownership: PS also `api/tasks/**`, `pulseService`, and (content out of task answers only) `agendaService` / `api/agenda/**` / `api/search` / `searchService`; PO also `components/spaces/{TeamSpace,spacesUi}` (Projects = first + default tab), `hooks/useProjects.ts`, may only ADD optional fields to `projectWorkspace.ts` / exports to `projectVisuals.ts`; PD also `ticket/StandaloneTicketDrawer.tsx` ({ taskId, onClose }, for P2)
  - [x] **PS done:** `Project` / `Milestone` models, `projectService` (538 lines), `api/projects/**` (+ milestones, order), task fields in `TaskAccessDataService` (stage ↔ status both ways, moves inside a team, archived → 403 on any task change incl. quick reschedule, `scope=project`), lists without `content` + `hasContent` (tasks, agenda, search), pulse `projects` source, `teamService.removeMember` clears the leaver's `leadId`. Decisions: `archived=1` lists archived together with live ones; a team you're not in → 404 "Team not found"; a whole-task resend carrying the stored `stageId` / `milestoneId` counts as "not sent" when project / status changed (a board drag can't undo itself); `stageId` wins over `status` when both change; `taskType` / `effort` / `startDate` / `content` allowed on personal tasks too (start ≤ due not enforced); DELETE milestone → `{ ok, unassignedTasks }`; PATCH with nothing known → 400 "Nothing to change"; stage ids = 8 base64url chars. Tests: HTTP 197/197, pulse 17/17 (`scratchpad/agent-ps/`), tsc 0, ESLint 0; stage remap / project delete move `Task.updatedAt` (pulse sees them)
  - [x] **PO done:** Projects tab (first + default; cards: color, lead, progress bar + "2 of 7 done", open count, current milestone, target date; "Show archived" section; skeleton / empty / error + Try again; pulse refresh), New project drawer → the project page; `/spaces/[teamId]/projects/[projectId]`: breadcrumb, header, archived banner (Restore for admins), Details · Summary (Live) · Progress (SVG donut + stage rows, milestone picker incl. "No milestone", "No tasks yet" never 0%) — phone 1 col / tablet 2+1 / desktop 3; team / project missing → own cards (a wrong team id in the URL → redirected to the project's team); settings drawer (General, Details, Links, stages editor for admins — move up / down by keyboard, delete confirm says how many tasks move where; one Save, PATCH = changed fields only; archive / restore / delete after a confirm); `hooks/useProject.ts` fills the workspace contract (optimistic + revert with the server's sentence, `?task=` via replaceState), `hooks/useProjects.ts`; sidebar "New task" on the project page = new ticket. Decisions: Summary shows one list at a time (In progress / Recently done / Recently added switch with counts), running milestones above it (≤ 3) or else the next one. Tests: unit 57, hook 39, render 39, Chrome 68 (390 / 820 / 1440; caught + fixed a phone title squeezed to one letter per line), tsc 0, ESLint 0; test users cleaned
  - [x] **PB done:** `components/projects/board/**` (2349 lines): view switch Milestones / Board / Table (radio group, arrows / Home / End, `?view=` via replaceState keeping `?task=`); toolbar = search (title, summary, tags), All / Open / Done by stage group, milestone, assignee (Unassigned, me first), tags, Clear filters; **Milestones** = collapsible groups (dates, count, % done of all its tasks, "Now" / "Next up" / "Overdue" in text; collapsed state remembered per project), "No milestone" last, "Add task" per group; **Board** = a column per stage, native drag → `updateTask({ stageId })` (failure → toast + card back), "Move to…" menu with keyboard + focus following the card, "+" per column, phone scroll-snap columns; **Table** = sortable headers (`aria-sort`, empties last), inline edit (stage needs status right, the rest edit right; typed date saves on Enter / blur), row checkboxes + bulk stage / milestone / assignee / priority / delete (one by one, one summary toast naming failures, a 401 stops), Export CSV (BOM, RFC 4180, `'` before `= + - @`), sticky Ticket column on phones; archived = read-only (CSV stays). Tests: model 65, render 50, Chrome 74 (390 / 820 / 1440, real mouse drag checked on the server, downloaded CSV contents), tsc 0, ESLint 0; test data cleaned
  - [x] **PD done:** `components/projects/ticket/**` (drawer adapter, `TicketDrawerView` fed by a `TicketSource`, fields, `StandaloneTicketDrawer({ taskId | null, onClose, onTaskChange?, onTaskDelete? })` for P2 — loads task + project + team, refetches on the pulse) + `components/editor/**` (our own editor: `contentEditable` + the browser's editing commands so native undo works; B / I / U, link (Ctrl K inline field, unsafe addresses refused), H1–H3, bullet / numbered, quote, clear; `# ## ### - * 1. >` shortcuts; paste / drop = plain text; the DOM is read back into our blocks only — inline styles never read, Word / Google Docs markup dropped; saves 1.5 s after typing and on blur — Saving / Saved / Couldn't save + Retry; a change from elsewhere shows at once unless focused → "Updated elsewhere — show it"). Drawer: list data at once then the full task, "This task no longer exists", moved to another project → link; header type icon + project, Copy link (`?task=`), Delete (confirm, when allowed); each field saves on its own (title Enter / blur, summary blur; server error → toast + field back); assignee without edit right = Stage only (with a note), others read-only, archived read-only; Esc → focus back to the opener, unsaved text saved on close; new task defaults to the first To do stage (or the caller's stage / milestone), "Create task" disabled without a title, content sent with the create. Tests: unit 72, editor in Chrome 116 (every saved output passes `checkContent`; `javascript:`, `<script>`, `on*`, styles, Word / Docs paste never survive), standalone 26, real page in Chrome 59 (1440 / 820 / 390, every change checked against the API, archived, member without edit right), tsc 0, ESLint 0; test data cleaned
  - [x] **PT done:** `components/projects/timeline/**` (1934 lines): header (count · range · undated), Weeks / Months / Quarters zoom (32 / 8 / 2.5 px a day, default Months), Jump to today (instant under reduced motion), New milestone (edit right, ≤ 100); sticky names column (number, name, "Now", dates, length), bars filled by % done with the state in text beside them (Done green + check, Overdue red border, In progress), current row tinted, Today line, weekend bands, undated chips, empty state; milestone sheet (SideDrawer): name, description, start / end with the inline range message, progress by stage group, "Milestone N of M" + Move up / down, delete after a confirm naming its tasks, only changed fields sent, read-only explained (archived / no edit right), a milestone deleted elsewhere handled; drag (mouse / pen) to move or resize, whole days, 4 px threshold, Escape cancels, optimistic + snap back + toast; touch: tap = sheet, drag = scroll; keyboard: one row button (full label), Enter = sheet, ← / → a day (Shift = a week), one debounced PATCH, announced. Decisions: weeks start Monday, day maths in UTC on date keys, direction through Charts' `timeRunsRightToLeft()`, the row is the only tab stop (the bar mirrors its focus), a one-date milestone keeps its shape when moved, near-today dates drop the year. 100 milestones: 2651 DOM nodes, 3.6 ms a scroll step, 5.9 ms a drag move. Tests: scale 95, render 49, Chrome 51 (1440 / 820 / 390 touch, archived, a failed save leaves the server unchanged, 0 console errors); tsc 0, ESLint 0; test data cleaned. On phones a long name next to "Now" is cut ("Desi…" — full name in the label and the sheet). Timeline review started (read-only, Chrome 9307, users `@rv-t.p4.test`)
  - **PS (server):** `Project` + `Milestone` models, `lib/services/projectService.ts`, `api/projects/**`, the new fields in `TaskAccessDataService` (checks, stage ↔ status sync, moves inside a team, content), the project task scope, the pulse `projects` source
  - **PO (project shell + overview):** Projects tab + list + New project sheet, the project page (header, three cards, settings drawer with the stages editor), `hooks/useProject.ts` (project + milestones + tasks, pulse refresh); mounts PT / PB / PD's components
  - **PT (timeline):** `components/projects/timeline/**` + the milestone sheet
  - **PB (live board):** `components/projects/board/**` — Milestones view, stage Kanban, Table (inline edit, sort, filters, bulk, CSV)
  - **PD (ticket + editor):** `components/projects/ticket/**` (drawer, fields, autosave), `components/editor/**` (editor + read-only renderer), `?task=` opening
- P2 — lead + one agent: team Board badge + filter, project tasks open the drawer from the dashboard / palette / team board, dashboard cards show "team · project"; independent reviews (server + client), fixes, full run, production build size, Kim's commit
  - [x] (lead, during P1) Project names on boards: `hooks/useProjectLabels.ts` (one `GET /api/projects?teamId=&archived=1` per team, on the pulse; a failed team keeps what it had, a stale answer is dropped); `TaskCardMeta.project` → `ProjectBadge` (dot in the project color + name, "(archived)"); team board (Spaces) and the dashboard's team scope: badge + project picker after the filter chips (`ProjectFilterSelect`: All projects / No project / each project — live ones + archived ones still holding a task; a vanished pick = All; empty state names the project); "My tasks": the team badge reads "Team · Project" (names fetched only for teams with project tasks on the board). `lead-p2/labels-test` 21/21, tsc 0, ESLint 0
  - [x] (lead, PO's requests) bell "assigned you a task": the notification carries `projectId` → the ticket on its project page (`?task=`), else the team's Board tab (no tab now opens Projects); `useTasks` doesn't log the expected 404 of a missing project / team; the space route comment lists the Projects tab
  - [x] (lead) Project tasks open the ticket drawer everywhere: `useTasks.openModal` sends a task with `projectId` to `ticketTaskId` instead of the sheet (+ `closeTicket`, `applyTaskChange`) → the board card / list row / board card, the dashboard's calendar agenda and the palette all route through it; `TaskBoard` mounts PD's `StandaloneTicketDrawer` through `components/ui/LazyDialog.tsx` (moved out of Dashboard.tsx unchanged + `closedProps` / `prefetch` options; the drawer's chunk is prefetched only when the board holds project tasks); a save in the drawer updates the card at once and refreshes the agenda; Ctrl K inside a rich-text editor stays the editor's link shortcut (the palette's window listener skips `contentEditable`), "/" doesn't open the palette while a drawer is open; toasts move to the left edge on ≥ 768 px while a side drawer is open (`body:has(.side-drawer-overlay--after-open) .toast-stack`); the bell's data whitelist passes `projectId`. Checked, no change: TagInput's remove buttons already have `touch-hit` (36 px), its 42 px box focuses the input. `lead-p2/drawer-test` (Chrome on 9305) 35/35: card / palette / agenda → drawer (not the sheet), rename in the drawer → server + card, Ctrl K in the editor, Esc + focus back, personal task → sheet, team board badge + picker (Website / No project / All), phone full-screen drawer, 0 console errors, notification data; screenshots `lead-p2/shots/`
  - Independent reviews started (2026-12-25, read-only, own test users `@rv-s.p4.test` / `@rv-c.p4.test`, Chrome on 9306): server (projects / milestones / task fields / pulse / permissions / deletes / validation) and client (project page, board, drawer + editor, integration) — the timeline gets its own review when PT reports
  - [x] (lead, PB's requests) one "New task" per project page (the header's; the board adds in context: "+" per column, "Add task" per group, empty state); `useProject` writes `?task=` with `replaceState(null, …)` like the board's `?view=` — Next 14.2 treats a state carrying its own markers as an internal write and doesn't update `useSearchParams`; `app/icon.svg` (the sidebar's mark: tasks icon on the brand gradient) → `<link rel="icon">` on every page, no more `favicon.ico` 404 in the console
  - [x] **Server review** (read-only, HTTP + DB probes): no critical / high. Fixed (lead): MEDIUM — a task created / moved into a project or milestone while it was being deleted kept pointing at it, and a later PATCH with a stage / milestone on such a task answered 200 and dropped it → the deletes remove the project / milestone first and then clear its tasks, every create / placement change re-checks the project + milestone after saving (`settlePlacement`), a stored project that's gone is cleared on the next edit (a stage / milestone without a project → 400). The reviewer's race probe: 96 tries → 0 orphans (orphans before); `lead-p2/server-fixes-test` 18/18. LOW — link addresses (project links, content links) refuse direction marks / overrides / isolates, zero-width characters, the BOM and C1 controls (content keeps the text, drops such a link). Accepted: project / stage / milestone limits and two admins' concurrent stage edits aren't atomic (last save wins). Open: lists read each task twice for `hasContent` (fine at this size)
  - [x] **Client review** (read-only, Chrome): HIGH fixed — on the project page the ticket editor could go back to older text after a pause and the next keystroke saved over the newer text (the list kept the PATCH answer's content, so the drawer took it for the full task and stopped refreshing its own copy) → the source says when its list is the full task (`TicketSource.tasksAreFull`, the standalone drawer only), every save refreshes the drawer's copy, the editor drops a held-aside change once the stored value is back to its own. The reviewer's tests: 7 / 3 and 6 / 3 → 10 / 0 and 9 / 0. MEDIUM fixed — cards of an archived project on the team Board and "My tasks" offered every action and each failed with 403 → read-only (`NO_ACCESS`), 5 / 5. LOW fixed: a drawer reload that started before a save no longer shows the old values after it; focus after a failed stage move from the menu goes back to the card's "Move to…" (was `<body>`). Accepted: toasts overlap the full-screen phone drawer (they sit above its footer on purpose; dismissible) and a 760 px drawer on a ~820 px window; Esc / overlay discards a new project / new ticket / settings form without asking (as everywhere in the app); two quick edits of one field can show the older answer until the next refresh (the server keeps the right one); a card of an archived project keeps its actions until its project names arrive (same rule as a team that isn't loaded yet: the server refuses)
  - [x] **Timeline review** (read-only, Chrome, 7 time zones): HIGH fixed — a milestone dated 9999-12-01 (a normal date-field value) broke the project page for the whole team with no way back; far years stretched the grid to NaN / millions of px → planning dates (project start / target, milestone start / end) must fall in 2000–2099 (`PLAN_YEAR_MIN/MAX`, `checkDateKey` on the server, the project form and the milestone sheet + `min` / `max` on the date fields), and a stored date outside counts as no date on the timeline (`milestoneSpan`). MEDIUM fixed — the sheet compared with the live milestone, so saving a description sent back a teammate's old name and dates → compared with what the sheet opened with. LOW fixed: focus after deleting a milestone / chip or adding the first one goes to the new / a neighbouring row (was `<body>`); one save at a time per milestone (two quick moves can't land out of order); a keyboard move is announced once; the grid only grows while the page is open (per zoom), so a teammate moving a milestone earlier no longer shifts the view or a bar being dragged; Move up / down against an outdated list reloads it and says "try again". The reviewer's scripts after the fixes: sheet 9 / 1, interact 16 / 1, edges 17 / 3, range 1 / 1, brick 1 / 1 ×2 — every remaining FAIL is a check written to show the old behaviour (the server storing 9999 / 0100, two saves in flight at once, the grid shrinking back) or the test's own deliberate 404 / 400 in the console; API 35 / 0, date math 69 / 0 in each of 7 zones; PT's suites 95 / 49 / 51 unchanged. Accepted: the 100-milestone cap isn't atomic under simultaneous creates (as the other limits); a failed earlier save while a later one succeeded words its message by the older dates (not reproduced)
  - [x] **Stage 4 verified (2026-12-25):** tsc 0; ESLint 0 on every changed folder; full run (`scratchpad/stage4-run.sh`, sequential, dev :3002) — lead P0 59 / 7, PS 197 / 17, PO 57 / 39 / 39 / 68, PB 65 / 50 / 74, PD 73 / 116 / 26 / 59, PT 95 / 49 / 51, lead P2 21 / 35 / 5 / 18, regression smoke 46 (pages, sign-in, personal tasks, agenda, notes, meetings, search, stats, pulse, invite + join, team task + notification, chat, 401), the reviewers' editor 10 / 9 and race probes 2 / 1; 4 expectations updated on purpose (PB: the board's own "New task" removed; PD: the standalone source now says `tasksAreFull`) + 1 new check (a list that only carries content is still a summary). The Stage 3 suites are gone (Windows cleared the temp folder) — the smoke covers what Stage 4 touched. DB after: 2 users, 0 test data. Production build of the final tree (scratch copy, dev untouched): ✓ compiled; First Load /dashboard 214 → 219 kB (project names, badge, filter; the drawer is lazy), /spaces/[teamId] 226 → 244 (the Projects tab is the default), new /spaces/[teamId]/projects/[projectId] 219 kB (page 52.9), others +0–1; logs `scratchpad/build.log` (HEAD 8e1557e) / `build-p4.log`
  - [x] **Hebrew text in the new screens (2026-12-26, after Kim's browser screenshots):** 3 of the 4 suspected issues were real in the old markup and are fixed — (1) the "Team · Project" badge cut the start of a Hebrew project name ("דור" of "דור אלומיניום") → team and project are two parts of one badge, each truncating in its own direction (`dir="auto"`); (2) a Hebrew title with an English word read in the wrong order (card, list, board) → `dir="auto"` on the title (+ `w-fit` on cards, `text-left` in the list); (3) the project description sat 412–504 px right of the title → `w-fit`. Also `dir="auto"` on the project card name and the breadcrumb items (no difference for a short name; not measured for a long one). (4) the timeline names column cut off — not reproduced (0 px at 1024 / 1260 / 1440 / 2296 and 1260 at 150 % scaling, Weeks + Months, after Jump to today, scroll to end, wheel, sheet + Escape); no change. `lead-p2/verify-four.js` on Kim's dev :3000 (old state = the same element switched back in the test browser): 39 / 0, 0 console errors, test data cleaned; tsc 0, ESLint 0. Kim (2026-12-26): one commit for all of Stage 4 instead of the two-tree plan → **Kim committed `c389f4f`**
- Not in this stage (candidates for later): per-project members, a time on due dates, task dependencies, comments / activity on a ticket, project templates, file attachments

### Cleanup before bilingual (started 2026-12-26)
Kim (2026-12-26): "עשיתי פוש, תתחיל בניקוי" (`c389f4f` pushed). Lead only. Nothing installed; everything recoverable from git.
- [x] Deleted `server/` (old Express app, 33 tracked files incl. the leaked `config/default.json` — dead credentials, still in history; 0 untracked files; no app code imported from it; `git rm`) + the `"server"` script + `server/node_modules/` in `.gitignore` (the `server/config/default.json` line stays in the credentials section — protects a restore from history)
- [x] Dropped the unused `concurrently`, `socket.io`, `socket.io-client`, `zustand` (0 importers outside `server/`): `package.json`; `package-lock.json` by `scratchpad/cleanup/prune-lock.js` — its calculation reproduced the current lock first (552 entries: 0 unreached, 0 flag mismatches), then 4 root deps out, 40 entries nothing else reaches removed (socket.io / engine.io / ws / cors / cookie…, concurrently's yargs / rxjs / lodash / tree-kill…, zustand), 8 entries now only needed by dev tools flagged `dev` (chalk, ansi-styles, color-convert, color-name, has-flag, supports-color under chalk, escalade, is-fullwidth-code-point), 512 left, none of the 40 imported by app code; `next.config.js` `optimizePackageImports` → `['gsap']`; the dead `@/store/*` tsconfig alias. The packages stay in `node_modules` until the next install (unused). `eslint.config.mjs` keeps `'server/**'` in its ignores (harmless; config edits are blocked by the `config-protection` hook)
- [x] Verified: tsc 0; ESLint 0 errors (1 warning, as before); production build in a scratch copy (`scratchpad/build-clean`, node_modules = a junction made with PowerShell — Git Bash now turns `mklink`'s `/J` into a path; `.env.local` not copied): ✓ compiled, route table identical to Stage 4's (`build-p4.log` vs `build-clean.log`); smoke on Kim's dev :3000 (`lead-p2/smoke.js`, `review-p4-server/lib.js` now reads `BASE`) 46 / 0, test users cleaned → Kim committed + pushed

### GitHub cleanup + CI (2026-12-26)
Kim asked about Claude on GitHub (PR review, CI/CD); checking his PR #8 turned up the injected-code history (Security under Open issues). Kim's steps, one at a time: clean trunk force-pushed onto `main`, ruleset on `main`, all other branches deleted, the 2 Atlas alerts closed as revoked, local branches aligned to `main`.
- [x] Branch `chore/ci` (the first PR-only change): removed `.github/workflows/governance.yml` (0 runs ever) + `agents.yaml` (the old orchestrator lives in another repo; these only connected to it); new short PR template; `config.bat` dropped from `.gitignore`; new `.github/workflows/ci.yml` — on every PR and push to `main`: `npm ci --ignore-scripts` (on GitHub's runner), tsc, ESLint, `next build` with placeholder env; `contents: read`, no secrets, Node 24, `actions/checkout` v7.0.1 + `actions/setup-node` v7.2.0 pinned to commit SHAs (their `action.yml` checked for the inputs used)
- [x] Verified locally: YAML parses; lock in sync with package.json (15 + 7 deps); tsc 0; ESLint 0 errors (1 warning); production build in a scratch copy with MongoDB pointed at a dead port (as in CI): exit 0, 46 s, no connection errors
- [ ] Kim: commit, push `chore/ci`, open the PR → first CI run → merge → ruleset: add "Require status checks to pass" (the CI check)
- Options for Claude on PRs (docs checked 2026-12-26): local `/code-review <PR#>` (subscription usage; posting comments needs `gh`, not installed); `anthropics/claude-code-action` with a subscription token from `claude setup-token` (no API key; GitHub runner minutes); Claude Ship = Team / Enterprise only; `/code-review ultra` = 3 free, then ~$5–25. `/ship` / `/steward` commit and push on their own → against Kim's rule

### Stage 5 — Bilingual: English + Hebrew (planned 2026-12-26, approved by Kim the same day)
Kim (2026-12-26) on the decisions: glossary "Spaces זה מרחבים… מיילסטון אבן דרך, אסייני אחראי, צ'ארטס גרפים, whiteboard או לוח ציור או לוח תכנון" → Whiteboard = לוח תכנון (lead's pick: sticky notes + team planning; "לוח ציור" is one word away); neutral tone OK; Hebrew week starts Sunday, English stays Monday; Hebrew timeline + charts run right → left with the names column on the right — all as proposed below.
Kim (2026-12-08): the app becomes bilingual, switched by a button in the navbar; (2026-12-26) "עשיתי קומיט ופוש, תתחיל לתכנן את הדו־לשוניות".
Measured (2026-12-26): 151 UI files; ~1,500 English string literals in UI code + 233 text attributes (aria-label / placeholder / title) + 94 toasts / confirms; 97 server error sentences; the password-reset email; 200 physical-direction classes (`pl/pr/ml/mr/left/right/border-l/rounded-r/translate-x`…, 1 logical one); 51 date-format calls (48 hard-coded `'en-US'` / `'en-GB'`); left/right positioning in JS in 7 files (popovers, menus, timeline, whiteboard); 20 chevron icons; Inter + Plus Jakarta Sans have no Hebrew letters.

**Decisions (lead defaults, told to Kim, can change)**
1. **Our own i18n, no install:** dictionaries per area in `app/i18n/messages/{en,he}/<area>.ts`. English is the source of truth; Hebrew is typed against it, so tsc fails on a missing / extra key or a wrong parameter — a missing translation can't ship. Values are strings or functions (parameters, plurals through `Intl.PluralRules`). `useT()` on the client, `getT(locale)` on the server
2. **Where the language lives:** cookie `tm_locale` (1 year) + `User.locale` (`'en' | 'he'`). The root layout reads the cookie → `<html lang dir>` right on the first paint (the 3 static pages /dashboard /charts /meetings become per-request — negligible). First visit → the browser's `Accept-Language` (Hebrew first → he, else en); signing in → the account's saved language wins. Switching is instant (context + `document.documentElement` lang / dir + cookie + `PATCH /api/users/me`), no reload, no language in the URL
3. **The switch:** in the top bar on every breakpoint (shows the other language's own name: "עברית" / "English"), Settings → Language, and the corner of the sign-in / sign-up / forgot-password card
4. **RTL through CSS logical properties:** every physical class → logical (`ps / pe / ms / me / start / end / text-start / rounded-s / border-s`…, Tailwind 3.4 has them); `rtl:` only where logical isn't enough (direction icons `rtl:-scale-x-100`, slide animations, translate-x); JS positioning (popovers, menus) reads the direction; the side drawer opens from the end edge (right in English, left in Hebrew), toasts mirror; a check script → 0 physical classes outside a written exception list (safe-area insets are physical on purpose)
5. **User content keeps its own direction:** `dir="auto"` on every title, name, note, message, tag, description, comment (started 2026-12-26); the rich-text editor per block
6. **Fonts:** Heebo (Google Fonts `<link>`, as today — not an install) after Inter / Plus Jakarta Sans in the stacks → Latin letters look the same, Hebrew letters come from Heebo
7. **Dates / numbers / relative time** through one `utils/format.ts` (locale-aware `Intl`), no hard-coded `'en-US'`; digits stay Western. Known limit: `<input type="date">` shows the browser's own language
8. **Week start follows the language:** Hebrew → Sunday, English → Monday (today) — month grids, week agenda (`/api/agenda/week?weekStart=`), timeline Weeks zoom, Charts "this week" + the 12-week buckets
9. **Time direction in Hebrew = right → left** (Charts' `timeRunsRightToLeft()` + the project timeline): the names column sits on the right and time flows away from it; arrow keys follow what's on screen
10. **Server texts translated on the server:** API error sentences (`errorResponse`, `httpError`, routes, the Mongoose message map) by the request's `tm_locale` cookie; the password-reset email in the account's language; notifications are rendered on the client from type + data → translated there; the default team name ("Kim’s team" → "הצוות של קים") is built where it's shown
11. **Hebrew tone — neutral:** actions as nouns ("שמירה", "ביטול", "משימה חדשה"), messages impersonal ("לא הצלחנו לשמור. אפשר לנסות שוב"), no gendered imperatives; words for a task agree with "משימה" (פתוחה, הושלמה, באיחור). Stays English: the brand "Task Manager", shortcut labels (Ctrl K)
12. **Glossary (approved by Kim, 2026-12-26):** Dashboard לוח הבקרה · Tasks משימות · To do / In progress / Completed לביצוע / בתהליך / הושלמה · Urgent / High / Medium / Low דחופה / גבוהה / בינונית / נמוכה · Due date תאריך יעד · Overdue באיחור · Assignee אחראי · Unassigned ללא אחראי · Tags תגיות · Team צוות · Spaces מרחבים · Owner / Admin / Member בעלים / מנהל / חבר צוות · Project פרויקט · Milestone אבן דרך · Stage שלב · Board לוח · Table טבלה · Timeline ציר זמן · Meeting פגישה · Note פתק · Calendar יומן · Chat צ׳אט · Conversation שיחה · Group קבוצה · Friends חברים · Profile פרופיל · Settings הגדרות · Charts גרפים · Whiteboard לוח תכנון · Sign in / Sign up / Log out התחברות / הרשמה / התנתקות · Save / Cancel / Delete / Edit שמירה / ביטול / מחיקה / עריכה

**Waves** (parallel agents, exclusive file ownership, same tree; agents never commit / install / build; the lead integrates, verifies, runs independent reviews; Kim commits per wave)
- [ ] **L0 — lead foundation:** i18n core (provider, `useT`, `getT`, cookie, Accept-Language, `<html lang dir>`), `User.locale` + PATCH, the switch (top bar, Settings, auth card), a `common` dictionary (Save / Cancel / Delete, statuses, priorities, generic errors), `utils/format.ts`, Heebo, the direction-aware pieces of `globals.css` (drawer, toasts, overlays), the two check scripts (physical classes, English left in JSX); the top bar + sidebar converted end to end as the pattern the agents copy
- [ ] **L1 — 5 agents in parallel**, each: its strings → its dictionary files (en + he), logical classes, direction icons / JS positioning, its dates through `format.ts`, `dir="auto"` on user content, Chrome at 390 / 820 / 1440 in both languages with screenshots
  - **A — shell, auth, account, people, notifications:** `components/{layout,common,account,auth,people,live,ui}`, `app/(auth)/**`, `app/join/**`, `(app)/{settings,u}/**`, the coming-soon pages
  - **B — tasks, dashboard, calendar:** `components/{dashboard,tasks,modals}` (board, cards, list, task sheet, meeting / note sheets, calendar, palette, notes), `(app)/dashboard`
  - **C — chat, spaces, meetings, charts:** `components/{chat,spaces,meetings,charts}` + their routes (week start + time direction on the client for Charts)
  - **D — projects + editor:** `components/{projects,editor}` (page, board, table + CSV headers, timeline incl. direction, ticket drawer)
  - **E — server + whiteboard:** API / service sentences, `lib/httpError`, the email template, week start on the server (agenda week, stats), `components/whiteboard/**` (toolbar and panels only — the canvas isn't mirrored)
- [ ] **L2 — lead + reviewers:** dictionary index, independent reviews (RTL layout on every page in both languages; Hebrew wording against the glossary and tone), fixes, full run, production build (both dictionaries ship in the bundle unless the Hebrew one adds > ~15 kB gzip — then the inactive language loads on switch), Kim's commit
- Not in this stage: a third language, translating user content, per-user date-format settings

---

# 📜 History (before 2026-11-27) — reference only, NOT current status

Old documentation (≈35 files in `docs/`, partly contradictory; `docs/ACTION-PLAN.md` is from 2026-05-29):
- **[Testing Plan](./docs/testing/e2e-recurring-meetings.md)** — E2E test procedure for recurring meetings (10 phases)
- **[Security Checklist](./docs/security/checklist.md)** — Pre-commit security verification
- **[Architecture Phases](./docs/architecture/phases.md)** — Full Phase 0–4 plan and status
- **[Next.js Migration Plan](./docs/migration/nextjs-migration-plan.md)** — Detailed 14-day refactoring guide
- **[Migration Fixes](./docs/NEXTJS_MIGRATION_FIXES.md)** — Critical fixes for auth, UI duplication, socket.io (2026-05-31)

---

## ✅ Completed: Next.js Migration Fixes (2026-05-31)

### API Migration Status: COMPLETE ✅
**Date Completed:** 2026-05-31  
**Verification:** All CRUD operations tested and working  
**See:** [**Migration Fixes Complete Doc**](./docs/MIGRATION_FIXES_COMPLETE.md)

### 4 Critical API Fixes Applied
1. **useTasks.ts:38** — Fixed double `/api` path → `/api/api/tasks/` became `/api/tasks/` ✅
2. **useNotes.ts** — Removed hardcoded localhost:5000, added `/api` fallback ✅
3. **useAgenda.ts** — Removed hardcoded localhost:3000, added `/api` fallback ✅
4. **GoogleLogin.tsx** — Removed hardcoded localhost:5000, added `/api` fallback ✅

### Verification Results
✅ Task creation: POST /api/tasks → 201 Created  
✅ Task fetch: GET /api/tasks → 200 OK  
✅ Notes fetch: GET /api/notes → 200 OK  
✅ Agenda fetch: GET /api/agenda/day → 200 OK  
✅ All requests on relative `/api` paths (same origin)  
✅ No CORS errors  
✅ Single Next.js backend (no Express/Next.js dual routing)  
✅ Data persists to MongoDB correctly  

### Known Issues (Deferred to Phase 4)
⏸️ Task title not visible in card (UI rendering only, data is correct)  
⏸️ List view task visibility (display bug, API working)  
⏸️ Status counters not updating (display bug, API working)  
⏸️ Socket.io migration (deferred, chat feature isolated)

---

## History — Branch: `feature/calandar-b4`

### Goal
Add a full Calendar Hub: agenda display, quick-add, meeting/note modals, click-to-edit, sorting, and week view.

---

## Plan & Progress

### B1 — Server Foundation ✅ (committed)
- [x] Meeting model (title, date, startTime, endTime, description)
- [x] `/api/agenda?date=` endpoint (returns tasks + notes + meetings for a day)
- [x] Note model: add optional `date` field

### B2 — Calendar Daily Hub ✅ (committed)
- [x] AgendaData / Meeting types in `types.ts`
- [x] `useAgenda` hook — fetches day agenda, exposes `agenda`, `loading`, `isEmpty`, `refetch`
- [x] CalendarWidget: agenda list (meetings → tasks → notes)
- [x] CalendarWidget: Quick-Add buttons (Task / Note / Meeting)
- [x] MeetingModal (create mode)
- [x] NoteModal extended with date field

### B3 — Agenda Item Click Actions ✅ (committed)
- [x] Meeting items clickable → MeetingModal in edit mode (prefill + delete)
- [x] Note items clickable → NoteModal in edit mode (prefill + delete)
- [x] Task items clickable → existing ModalComponent (edit mode)
- [x] Quick-add clears edit state (no stale data)
- [x] All edits/deletes trigger `refetch` + NotesWidget refresh

### B4 — Week View
- [x] **B4a** — Agenda sorting (committed)
  - Meetings: by startTime, no-time → end
  - Tasks: by priority (urgent → high → medium → low → none)
  - Notes: by createdAt descending
- [x] **B4b** — `useAgenda` week logic ✅ (committed & pushed)
  - `AgendaView = 'day' | 'week'` type
  - `WeekAgendaDay { date, label, agenda }` type
  - `getWeekDays()` → Mon–Sun array
  - `fetchWeekAgenda()` → Promise.all over 7 days, each day sorted
  - `weekAgenda` state, `isEmpty` and `refetch` handle both modes
- [x] **B4c** — CalendarWidget week view UI ✅ (committed & pushed)
  - Added Day/Week toggle buttons above agenda list
  - Destructured `agendaView`, `onAgendaViewChange`, `weekAgenda` in component
  - Extracted `renderAgendaItems(AgendaData)` helper (reuses all click handlers)
  - Week view: grouped Mon–Sun sections, empty days are skipped (only days with items shown)
  - Day view: unchanged flat list using `renderAgendaItems`
  - Dashboard: added `agendaView` state, updated `useAgenda` call, wired both CalendarWidget instances

---

## Constraints (all steps)
- No backend changes after B1
- No layout/responsive changes (breakpoints/grid/overflow) as part of B4
- Keep API contract as-is
- Do NOT modify `sortAgenda` in `useAgenda.tsx`
- `Dashboard.tsx` changes allowed ONLY for wiring state/props (no layout tweaks)

---

## Files Touched
| File | Status |
|---|---|
| `server/models/Meeting.js` | B1 done |
| `server/routes/agenda.js` | B1 done |
| `client/src/types/types.ts` | B6 done |
| `client/src/hooks/useAgenda.tsx` | B6 done |
| `client/src/components/dashboard/CalendarWidget.tsx` | B6 done |
| `client/src/components/dashboard/Dashboard.tsx` | B6 wiring done |
| `client/src/components/modals/MeetingModal.tsx` | B3 done |
| `client/src/components/modals/NoteModal.tsx` | B3 done |

---

---

## Upcoming Roadmap — Phase B: Calendar Hub Expansion

### B5 — Calendar Navigation ✅ (committed)
- [x] `handlePrev` / `handleNext` — moves ±1 day (Day mode) or ±7 days (Week mode)
- [x] `handleToday` — resets `selectedDate` to today
- [x] Nav row rendered above Day/Week toggle; labels change contextually ("Prev Day" / "Prev Week")
- [x] `useEffect` syncs `currentMonth`/`currentYear` grid state when `selectedDate` crosses a month boundary
- [x] All wired through existing `onDateSelect` prop — zero changes to `Dashboard.tsx`

### B6 — Month Calendar ✅ (done)
- [x] `AgendaView` extended to `'day' | 'week' | 'month'`
- [x] `getMonthDays()` + `fetchMonthAgenda()` in `useAgenda` (Promise.all over ~28–31 days)
- [x] `monthAgenda` state, `isEmpty` and `refetch` handle all three modes
- [x] `buildMonthMap()` in CalendarWidget — maps day numbers → AgendaData for current month
- [x] Neon event dots (purple=meeting, blue=task, yellow=note) visible in all views (Day/Week/Month)
- [x] Single click → update `selectedDate`, stay in current view; double-click / dot-click → switch to Day view
- [x] Prev/Next in Month view navigates ±1 month; labels update contextually
- [x] Day toggle added alongside Day | Week
- [x] Day view & Month single-click preview use `renderGroupedAgendaItems` with futuristic category separators (glowing `h-px` lines + spaced-out caps labels)

### B7 — Quick Reschedule ✅ (done)
- [x] `TaskCard`: 📅 button added to inline actions row → portal dropdown with "Tomorrow" (+1 day) and "Next Week" (+7 days); calls `onQuickUpdate(id, { dueDate })`
- [x] `TaskListItem`: same 📅 button added to `InlineActions` component (both desktop and mobile); same portal
- [x] `CalendarWidget`: `onMeetingReschedule` prop added; meeting items in both `renderAgendaItems` and `renderGroupedAgendaItems` show hover-reveal `+1d` / `+7d` pill buttons
- [x] `Dashboard`: `handleMeetingReschedule` → `editMeeting(id, { date })` + `refetchAgenda()`; wired to both desktop and mobile CalendarWidget instances
- [x] No backend changes — reuses existing `PATCH /tasks/:id` and `PATCH /meetings/:id`

### B8 — Recurring Meetings
- [ ] Handled in `feature/architecture-v2` — RRULE standard, see vivid-finding-aurora.md Phase 2

### B9 — Global Search
- [ ] Handled in `feature/architecture-v2` — unified /search endpoint + SearchDropdown, see vivid-finding-aurora.md Phase 2

> Note: B10 (Task Search) is already implemented and working in the dashboard.

---

## History — Branch: `feature/architecture-v2`

### Goal
Architectural upgrade — Zustand state, unified schema, real-time chat, GSAP animations, recurring meetings, global search. Full blueprint in `~/.claude/plans/vivid-finding-aurora.md`.

### Phase 0 — Foundation ✅ (2026-04-14, not yet committed)
- [x] Zustand 5.0.12 — `client/src/store/useAppStore.ts` (4 slices: tasks, notes, agenda, UI)
- [x] DB schema extended — cross-link fields + text indexes on Task, Note, Meeting models
- [x] `GET /agenda/month?year=&month=` — single query replaces ~30 parallel day calls
- [x] `GET /search?q=&types=&limit=` — parallel MongoDB $text search across all 3 collections
- [x] NoteServices migrated from fetch → axios (VITE_API_URL, withCredentials)
- [x] MongoDB cluster migrated → `taskmanagerclusterv2.l9xc3t6.mongodb.net`
- [x] Live verified: /search returns tasks + notes + meetings with score/snippet/type fields ✅

### Phase 1 — Parallel Streams ✅ (2026-04-15, not yet committed)
- [x] Stream A: GSAP — animations.ts presets, TaskCard/TaskListItem/CalendarWidget/ModalComponent wired
- [x] Stream B: socket.io — chatHandler, presenceHandler, Message model, MessageRouter, httpServer wrap, useSocket hook, TeamPanel, ChatPanel
- [x] Stream C: chat:convert → creates Task or Note, broadcasts task:converted, MessageBubble hover actions
- [x] vite-env.d.ts added — fixes import.meta.env TS errors globally

### Phase 1 — Stream B+C Extensions ✅ (2026-04-15, staged)
- [x] SocketContext singleton — `client/src/contexts/SocketContext.tsx`; SocketProvider owns one socket instance, `useSocket.ts` is now a re-export shim; eliminates double-socket bug
- [x] ChatPanel fix — `currentUserId` now from `useAuth()` (was empty string placeholder); own messages render correctly
- [x] chatHandler fix — `socket.join('general')` fires before event handlers (no dropped first message); `teamId:'default'` on Task created via chat:convert; double-convert guard
- [x] Invite system — `server/models/mongoDB/Invite.js` (UUID token, 7-day TTL); `server/routes/TeamsRouter.js` (POST /teams/invite with duplicate guard, GET /teams/invite/:token); mounted at `/teams`
- [x] TeamPanel invite UI — toggle form, email input, POST /teams/invite, displays inviteUrl on success
- [x] Task teamId — `server/models/mongoDB/Task.js` adds `teamId` field (String, default null) for workspace-scoped tasks
- [x] Dashboard wrapped with `<SocketProvider>` — all children share one socket connection

### Phase 2 — B9 Command Palette + Invite Flow ✅ (2026-04-21, staged)
- [x] `SearchResults` type in `types.ts` — typed buckets for task/note/meeting/message results with snippet + score
- [x] `useSearch.ts` — debounced 300ms axios hook (min 2 chars), writes to Zustand `searchResults` + `searchLoading`
- [x] `CommandPalette.tsx` — CMD+K / Ctrl+Q modal; glass panel; results grouped by type; GSAP `staggerEnter` on result change; click opens correct modal; ESC + backdrop close
- [x] `Dashboard.tsx` — global `keydown` listener (Cmd+K + Ctrl+Q fallback for Windows); `<CommandPalette>` mounted with all modal open callbacks
- [x] Message text index — `Message.js` indexed on `text + senderName`; messages added as 4th bucket in `/search`
- [x] `TeamMember.js` (NEW) — userId + workspaceId + role, unique compound index
- [x] `TeamsRouter.js` — `POST /teams/invite/:token/accept`: validates token, marks accepted, upserts TeamMember record
- [x] `JoinPage.tsx` (NEW) — `/join/:token` public route: validates invite, auto-accepts if logged in, shows register/login flow if not
- [x] `AppRouter.tsx` — `/join/:token` route wired to JoinPage

### Phase 2 — B8 Recurring Meetings ✅ (commit: 588865e, 2026-05-30, COMMITTED)
- [x] `server/models/mongoDB/Meeting.js` — `exceptedDates: [String]` field added
- [x] `server/utils/rruleExpander.js` (NEW) — `expandInRange`, `toDateStr`, `extractRrulePart`, `buildRrule`; wraps `rrule` npm package
- [x] `server/routes/AgendaRouter.js` — day + month routes rewritten: excludes `isRecurringBase` from regular query, expands virtual instances via `expandInRange` and merges
- [x] `server/routes/MeetingRouter.js` — POST passes `rrule` + sets `isRecurringBase`; new `PATCH /:id/recurring` endpoint (scope: this|following × action: edit|delete)
- [x] `server/models/MeetingAccessDataService.js` — `editMeeting` handles `rrule`, `isRecurringBase`, `exceptedDates` fields
- [x] `client/src/types/types.ts` — `Meeting` extended with `rrule`, `recurringId`, `isRecurringBase`, `isRecurringInstance`, `exceptedDates`; added `RecurrenceFreq` + `RecurringEditScope` types
- [x] `client/src/components/modals/RecurrenceSelector.tsx` (NEW) — None/Daily/Weekly/Monthly picker; weekly day-of-week pills; monthly read-only label; builds/parses full DTSTART+RRULE strings
- [x] `client/src/components/MeetingModal.tsx` — RecurrenceSelector integrated; scope picker (This occurrence | This & following | All occurrences) shown when editing recurring; date locked for scoped edits; ↻ Recurring badge in header
- [x] `client/src/services/MeetingServices.js` — `editRecurringMeeting(baseId, { scope, action, date, data })` added
- [x] `client/src/components/dashboard/Dashboard.tsx` — `handleMeetingSave` + `handleMeetingDelete` updated: route to `/recurring` endpoint for scoped edits, extract base ID from virtual instances via `recurringId`
- [x] `client/src/components/dashboard/CalendarWidget.tsx` — ↻ badge on recurring meetings in both `renderAgendaItems` and `renderGroupedAgendaItems`
- [x] Calendar modal UI refactored: `CalendarSidebar.tsx` (minimal sidebar) + `CalendarModal.tsx` (80vw full calendar); proper cell borders; professional UX

### Phase 3 — Performance Hardening
- [ ] React.lazy modals, skeleton loaders, Zustand selector audit, bundle < 400kb

---

## History — Next.js Migration (feature/nextjs-migration) — claimed "PHASE 3 COMPLETE" (see reality check at top)

### Phase 3 — Backend API Migration ✅ Implementation Complete (2026-06-02)

**Status:** All 54+ files created, build passing, dev server running

- [x] **2a:** Create App Router Structure — Pages, layouts, 26 API routes, stub components
- [x] Configuration: next.config.js, tsconfig.json, tailwind.config.js, .env files
- [x] Library files: auth.ts, db.ts, middleware.ts, utils.ts
- [x] Hooks: useAuth, useAgenda, useSearch, useSocket
- [x] State: Zustand store with 4 slices
- [x] Testing: Manual verification of routes, styling, responsive layout
- [x] Documentation: Phase 2a completion document created

**Next: Phase 2b — Migrate Components**

## History — Component Migration (Phase 2b)

### Goal
Migrate to **Next.js 14 + TypeScript** with improved architecture, file-based routing, server components, and better developer experience. See [`docs/migration/nextjs-migration-plan.md`](./docs/migration/nextjs-migration-plan.md) for detailed 14-day plan.

### Phase 1 — Preparation ✅ (2026-05-31, COMPLETE)

**1a: Create Staging Branch** ✅
- Created branch `feature/nextjs-migration` from `feature/architecture-v2`

**1b: Initialize Next.js Project** ✅
- Installed Next.js 14.2.35 + TypeScript + Tailwind + ESLint
- Created `next.config.js` with bundle optimization for zustand, gsap, socket.io-client
- Set up `tsconfig.json` with path aliases (@/components, @/hooks, @/types, @/store, @/utils, @/services)
- Created `app/` directory with `layout.tsx`, `page.tsx`, `globals.css`

**1c: Set Up Environment Variables** ✅
- Created `.env.local` for local development (NEXT_PUBLIC_API_URL, MONGODB_URI, JWT_SECRET, OAuth creds)
- Created `.env.production` for Vercel deployment

**1d: Install Dependencies** ✅
- Installed: zustand, socket.io-client, gsap, rrule, uuid, axios
- Baseline build verified: ✅ Working (87.4 kB First Load JS, 0 hydration errors)

### Phase 2b — Component Migration ✅ (2026-05-31, COMPLETE)

**Status:** All 23+ components migrated from Vite to Next.js

- [x] 6 parallel agent streams migrated all components
- [x] Auth: Login, Register, GoogleLogin
- [x] Modals: ModalComponent, MeetingModal, NoteModal, RecurrenceSelector, CommandPalette, CalendarModal, CalendarSidebar, SimpleCalendarGrid
- [x] Dashboard: TaskCard, TaskListItem, CalendarWidget, Dashboard (replaced stub), NotesWidget
- [x] Chat: ChatPanel, MessageBubble, TeamPanel
- [x] All imports updated to `@/` aliases
- [x] `'use client'` directives added
- [x] Zustand store wiring complete
- [x] All styling preserved (task-glass, pro-glass, pro-card-gradient)
- [x] All GSAP animations intact

### Phase 2c — API Client Layer ✅ (2026-05-31, COMPLETE)

**Status:** Comprehensive axios client layer created

- [x] `lib/api.ts` — 7 API namespaces, 31 total methods
  - authApi (register, login, logout, getMe)
  - tasksApi (getAll, getOne, create, update, delete, quickReschedule)
  - meetingsApi (getAll, getOne, create, update, updateRecurring, delete, quickReschedule)
  - notesApi (getAll, getOne, create, update, delete)
  - agendaApi (getDay, getWeek, getMonth)
  - searchApi (search with type filtering)
  - teamsApi (getAll, createInvite, validateInvite, acceptInvite, getMembers)
- [x] Proper error handling & type safety
- [x] Credentials enabled for auth
- [x] Environment variable config

### Phase 3a — Auth Routes ✅ (2026-05-31, COMPLETE)

**Status:** Full authentication implementation with MongoDB

- [x] `POST /api/auth/register` — Create user accounts
- [x] `POST /api/auth/login` — Authenticate & return JWT
- [x] `POST /api/auth/logout` — Clear session
- [x] `lib/services/authService.ts` — Password hashing, token management
- [x] bcryptjs (10 salt rounds), JWT (7-day expiry), HTTP-only cookies, CSRF protection

### Phase 3b — Task Routes ✅ (2026-05-31, COMPLETE)

**Status:** Full task CRUD with authorization

- [x] `GET /api/tasks`, `POST /api/tasks`
- [x] `GET /api/tasks/[id]`, `PATCH /api/tasks/[id]`, `DELETE /api/tasks/[id]`
- [x] `PATCH /api/tasks/[id]/quick-reschedule`
- [x] `lib/services/taskService.ts` — 6 service methods with ownership verification

### Phase 3c — Meeting Routes ✅ (2026-05-31, COMPLETE)

**Status:** Full meeting CRUD + recurring meeting support

- [x] `GET /api/meetings`, `POST /api/meetings`
- [x] `GET /api/meetings/[id]`, `PATCH /api/meetings/[id]`, `DELETE /api/meetings/[id]`
- [x] `PATCH /api/meetings/[id]/recurring` — Scoped edit/delete (this/following/all)
- [x] `lib/services/meetingService.ts` — Recurring logic
- [x] `lib/utils/rruleExpander.ts` — RRULE expansion

### Phase 3d — Note Routes ✅ (2026-05-31, COMPLETE)

**Status:** Full note CRUD with calendar linking

- [x] `GET /api/notes`, `POST /api/notes`
- [x] `GET /api/notes/[id]`, `PATCH /api/notes/[id]`, `DELETE /api/notes/[id]`
- [x] `lib/services/noteService.ts` — Full CRUD
- [x] Sorted by createdAt descending, calendar linking support

### Phase 3e — Agenda Routes ✅ (2026-05-31, COMPLETE)

**Status:** Agenda aggregation with recurring expansion & sorting

- [x] `GET /api/agenda/day?date=YYYY-MM-DD` — Single day
- [x] `GET /api/agenda/week?date=YYYY-MM-DD` — 7-day week (Mon-Sun)
- [x] `GET /api/agenda/month?year=YYYY&month=MM` — Full month
- [x] `lib/services/agendaService.ts` — Aggregation with sorting
- [x] Recurring meeting expansion, proper sorting: meetings by time, tasks by priority, notes by date

### Phase 3f — Search + Teams Routes ✅ (2026-05-31, COMPLETE)

**Status:** Global search & team management

- [x] `GET /api/search?q=&types=&limit=` — Global text search
- [x] `GET /api/teams`, `POST /api/teams/invite`, `POST /api/teams/invite/[token]/accept`, `GET /api/teams/members`
- [x] `lib/services/searchService.ts` — MongoDB text search
- [x] `lib/services/teamService.ts` — Invite management
- [x] UUID tokens with 7-day TTL, idempotent operations

### Documentation ✅ (2026-05-31, COMPLETE)

**Status:** All documentation reorganized and comprehensive

- [x] `docs/migration/` — Migration planning & completion tracking
- [x] `docs/implementation/` — Detailed implementation guides (7 files: 3a-3f + PHASE_3_COMPLETION_INDEX)
- [x] `docs/api-reference/` — Quick API endpoint references
- [x] `docs/DOCUMENTATION_ORGANIZATION.md` — Guide to folder structure
- [x] Documentation properly organized by folder & purpose

### Phase 4 — Evaluation & Deployment (Days 9–14)

- [ ] Performance audit (bundle size, LCP, FCP)
- [ ] Database: keep MongoDB or evaluate Supabase
- [ ] Security review & compliance
- [ ] Deploy to Vercel staging, then production
- [ ] Decommission old Vite build

---

## Files Touched (Phase 0)
| File | Change |
|---|---|
| `server/models/mongoDB/Task.js` | Cross-link fields + text index |
| `server/models/mongoDB/Note.js` | Cross-link fields + text index |
| `server/models/mongoDB/Meeting.js` | Cross-link fields + rrule fields + text index |
| `server/routes/AgendaRouter.js` | Added GET /agenda/month |
| `server/routes/SearchRouter.js` | NEW — unified text search |
| `server/index.js` | Mount SearchRouter at /search |
| `server/DB/mongoDB/connectToAtlas.js` | New cluster URL + appName |
| `server/config/default.json` | New DB credentials |
| `client/src/store/useAppStore.ts` | NEW — Zustand store (4 slices) |
| `client/src/services/NoteServices.js` | fetch → axios migration |

---

## Completed Branch: `feature/tasks-ui-refactor`

### Goal
Modernize task card UI to match the CalendarWidget's pro-glass aesthetic, add inline hover actions, and communicate task priority through functional color.

### Pass 1 — Glass layer, typography hierarchy, layout fix ✅ (committed)
- [x] `.task-glass` utility in `App.css` — `rgba(255,255,255,0.05)` bg, `blur(12px)`, `rgba(255,255,255,0.1)` border; hover brightens bg + border
- [x] `TaskCard`: replaced opaque slate bg with `task-glass`; removed hover scale (was clipping); deep shadow glow on hover; done-card opacity 55%; done title white/35 strikethrough; description white/50; meta row white/40
- [x] `TaskListItem`: same `task-glass` base; title `font-semibold`; done title white/35 strikethrough; description white/50; meta row white/40 — desktop and mobile layouts
- [x] `Dashboard`: added `overflow-y-auto scrollbar-hide` to right sidebar so NotesWidget is reachable after CalendarWidget grew

### Pass 2 — Inline hover actions ✅ (committed)
- [x] Removed old `⋮` popup portal menu from both components
- [x] `TaskCard`: inline ✓ / ✏️ / 🗑️ row — `opacity-0 md:group-hover:opacity-100`, always visible on mobile
- [x] `TaskListItem`: `<InlineActions alwaysVisible>` component — same reveal pattern
- [x] Status toggle upgraded to 3-way cycle: `todo → in-progress → done → todo`
- [x] `hover:-translate-y-1` lift with deep shadow on both card types

### Pass 3 — Functional color / priority glow ✅ (committed)
- [x] `getPriorityCardStyle()` in both components — border + box-shadow glow driven by priority
  - urgent: red glow `rgba(220,38,38,0.35)` + `border-red-500/40`
  - high: orange glow `rgba(249,115,22,0.3)` + `border-orange-500/35`
  - medium: blue glow `rgba(96,165,250,0.25)` + `border-blue-400/30`
- [x] All glows suppressed when `status === 'done'`

### Files Touched
| File | Change |
|---|---|
| `client/src/App.css` | Added `.task-glass` utility |
| `client/src/components/dashboard/TaskCard.tsx` | All 3 passes |
| `client/src/components/dashboard/TaskListItem.tsx` | All 3 passes |
| `client/src/components/dashboard/Dashboard.tsx` | Pass 1 sidebar scroll fix |

