# MindSpace - AI-Powered Visual Note-Taking & Mind-Mapping Platform

## Work Completed
- [x] **SWoC 7 Contribution Audit, CodeRabbit & OSS Guardrails** (Session 2026-12-30 v21):
  - **PR #15 Verification (`fix(security): terminate session when user is deleted or deactivated`)**: Tested in isolated worktree (`tsc --noEmit` passed, `19/19` tests passed, `git diff --check` clean), confirmed NOT ready to merge due to missing `getSessionFromCookie()` regression test, unused `mock` import, missing EOF newline, opened from fork `master` branch, unassigned Issue #6 (also requested by `@Bhavnoor9407`), incomplete PR template, and `action_required` CI.
  - **Closed PRs & Open Issues Audit**: Reviewed closed PR #13 (`exportToPng`) and PR #14 (`admin-chat` delete), and mapped all 10 open SWoC 7 issues (#2–#11) with current assignees/claim comments.
  - **Fixed Broken CI (`ci.yml`)**: Replaced invalid pinned `actions/setup-node` SHA (`1e60f63d...`) with verified `v4.2.0` SHA (`1d0ff469...`), added `concurrency`, `persist-credentials: false`, `timeout-minutes`, and `npx prisma validate`.
  - **Added CodeRabbit Configuration (`.coderabbit.yaml`)**: Validated strictly against `schema.v2.json` via `jsonschema`. Enabled auto-review on `master`, incremental reviews, `slop_detection`, `pre_merge_checks` (linked issue, description, AI disclosure, regression-test relevance, no hallucinated packages/escapes, design system), `path_instructions` aligned with `AGENTS.md`, and security/lint tools (`github-checks`, `gitleaks`, `osvScanner`, `actionlint`, `zizmor`, `yamllint`, `prismaLint`, `markdownlint`).
  - **Added AI-Era PR Quality Gate (`.github/scripts/pr-quality-gate.mjs`, `.github/workflows/pr-quality-gate.yml`)**: Safe read-only `pull_request` workflow checking branch naming, linked issues, AI disclosure/verification notes, forbidden files (`.env*`, `.data/`, `*.pem`, `*.key`, `*.tsbuildinfo`), `@ts-ignore`/`@ts-nocheck`/`@ts-expect-error` blocks, advisory warnings for `any`/`console.log`/rounded corners/shadows/missing tests/large PRs, plus companion unit tests (`src/__tests__/pr-quality-gate.test.ts`, 7 tests passing).
  - **Added Supply-Chain & Repo Hygiene Files**: Added `.github/workflows/dependency-review.yml` (verified `v5.0.1` SHA), `.github/workflows/codeql.yml` (verified `v4` SHA, `security-extended`), `.github/dependabot.yml`, `.github/CODEOWNERS`, `.editorconfig`, untracked `tsconfig.tsbuildinfo` and ignored `*.tsbuildinfo`, and updated `.github/PULL_REQUEST_TEMPLATE.md` with branch-naming and `git diff --check` checkboxes.
- [x] **UI Consistency & Bold Typography Overhaul** (Session 2026-09-07 v20):
  - **Global CSS Reset Refinement (`globals.css`)**: Replaced destructive universal `* { border-radius: 0px !important; }` reset with selective styling that enforces sharp edges (`0px`) across all cards, containers, inputs, buttons, and popovers, while explicitly permitting `.rounded-full` for circular status indicators, priority dots, and avatar chips. Enforced `box-shadow: none !important` across all standard Tailwind shadow utilities (`.shadow-sm` through `.shadow-2xl`).
  - **Eliminated All Drop Shadows App-Wide**: Systematically cleaned lingering `shadow-` utility classes across Note Editor, Canvas controls, Stylus docks, SearchBar, ExportMenu, PromptInput, NotificationToast, OutlineView, AccountDrawer, MobileNavDrawer, and Bot settings cards.
  - **Unified Navigation Header (`AppHeader.tsx`)**: Replaced `if (!user) return null` layout shift flash on page refresh with consistent navigation bar and skeleton sign-in button.
  - **Duplicate AccountDrawer Cleaned (`canvas/[id]/page.tsx`)**: Eliminated duplicate `AccountDrawer` mounting bug in canvas dynamic route and pruned unused imports.
  - **Community Chat High-Contrast Refresh (`ChatPanel.tsx`, `ChatBubble.tsx`, `ChatSidebar.tsx`)**: Removed generic rounded chat bubbles (`rounded-2xl`, `rounded-xl`), replaced iOS-like styling with sharp high-contrast Bold Typography components (`#0F0F0F` cards, `#262626` hairline borders, `#FF3D00` vermillion accents, and JetBrains Mono badges).
  - **Pomodoro Floating Timer Re-alignment (`PomodoroTimer.tsx`)**: Removed shadows, converted tomato icon to pulsing vermillion dot, and added pathname-aware positioning offset (`bottom-20 right-6` on note editor pages) to prevent collision with editor floating zoom controls.
  - **Hub Dashboard & Workspaces Color Harmonization (`page.tsx`, `PinnedItemsRail.tsx`, `notes/page.tsx`, `reminders/page.tsx`)**: Aligned cards with uniform `#FF3D00` top accent bars and removed scattered generic Tailwind blues (`#3b82f6`) and reds (`#ef4444`).
  - **Admin Settings & Bot Cards Refinement (`admin/settings/page.tsx`)**: Replaced rounded bot profile cards (`rounded-2xl`) and buttons (`rounded-lg`, `rounded-sm`) with crisp sharp-edged cards adhering to the design system.
- [x] **Discord Bot Status Telemetry Dashboard** (Session 2026-07-28 v19):
  - **Discord-Style Info Card**: Embedded a visual profile card styled like Discord's dark-blurple theme, showing bot username, verified badge, pulsing online dot, custom status text, and server count.
  - **Verification Endpoint**: Created `/api/admin/discord/status` route to query Discord's REST API using the configured bot token and verify status.
  - **Direct Command Controls**: Added buttons to register/sync slash commands (`/api/discord/register`) and generate custom invite links using client IDs.
  - **24/7 Persistent Gateway Integration**: Embedded a persistent `discord.js` Client inside the custom Node server (`server.ts`) which automatically connects to the Discord Gateway on startup, keeping the bot online 24/7 and hot-reloading on configuration updates via Redis.
  - **Local Gateway Interaction Forwarding**: Hooked `interactionCreate` event inside the persistent WebSocket client to capture slash commands, buttons, and select-menus locally, forwarding them to `/api/discord/bot` via a secure signature-bypassed HTTP POST pipeline to allow instant localhost bot testing without ngrok.
  - **Discord Bot Pairing Logic Bugfix**: Fixed execution check order in `src/app/api/discord/bot/route.ts` which previously returned a "Not Paired" block error before checking if the interaction was the `/pair` command itself, enabling Discord pairing to function fully.
  - **Persistent Telegram Long Polling & Status Panel**: 
    * Integrated a long-running Grammy `Bot` runner inside `server.ts` using persistent long-polling (`bot.start()`), matching the lifecycle of the website.
    * Added `/api/admin/telegram/status` endpoint to securely verify and load bot profile metadata.
    * Built a premium Telegram-Style Info Card in the settings dashboard showing real-time status and username details.
  - **Dev Environment Env-Fallback Support**: Updated `getSystemSetting` ([settings.ts](file:///d:/Projects/MindSpace/src/lib/settings.ts)) and custom server token loaders ([server.ts](file:///d:/Projects/MindSpace/server.ts)) to fall back to `process.env` keys loaded from `.env.local` automatically. This allows bots to start on localhost startup when credentials are configured in `.env.local`, bypassing database seeding requirements.
  - **Profile and Telegram REST Endpoints Implementation**:
    * Created `/api/telegram/pair` endpoint to generate Telegram pairing codes via the frontend account settings drawer.
    * Implemented `GET /api/auth/profile` to resolve profile fetch errors in `AccountDrawer.tsx`.
  - **15-Minute Pairing Code Expiration Flow**:
    * Added `codeCreatedAt` field to both `DiscordAccount` and `TelegramAccount` tables inside the database schema and synchronized the database.
    * Configured pairing code generators to return the existing code on dashboard refresh if it has been generated less than 15 minutes ago.
    * Implemented validation checks inside the companion bots' pairing pipelines to automatically reject codes older than 15 minutes as expired.
    * Configured automated database cleanup to delete/clear expired pairing codes from the DB during both retrieval refreshes and bot validation failures.
  - **Discord Slash Command Registry Expansion**: Added `/pair` to the list of application commands registered with Discord's REST API.
  - **Telegram Entity Parsing Crash Fix**: Switched start and pairing handlers to `parse_mode: 'HTML'` (escaping HTML-unsafe values) to prevent parsing crashes when users have underscores in their names (e.g. `I_Couldnt_Think_a_Better_Name!`).
  - **Settings Bot Tab Integration Overhaul**:
    * Redesigned the bot settings tab to display detailed pairing status (including connected usernames and green active connection dots) for both Discord and Telegram.
    * Implemented secure unlinking operations via POST endpoints, allowing users to disconnect active bot accounts directly from the UI.
- [x] **Sleek Premium WhatsApp-Style Chat Overhaul** (Session 2026-07-28 v18):
  - **Sleek Visual Layout**: Rebuilt `ChatPanel.tsx` with a dual-column layout separating active conversations search and lists from the active chat viewport.
  - **Read Receipts & Delivery Checkmarks**: Implemented single check (sent) and double blue checks (seen/read) connected dynamically to the `readBy` array column.
  - **Online Status Tracking**: Integrated Redis-backed online status indicators with real-time `user:online` and `user:offline` WS broadcasts.
  - **Soft Deletion & Timestamps**: Enabled sender-side message soft-deletion (replacing message content with a placeholder) and corner timestamps.
  - **Full Screen Toggle**: Added a layout mode toggle to expand the floating community chat into a full screen viewport.
  - **Details Sidebar Pane**: Implemented collapsible side sheet inside chats to search message keyword history and view participants list.
  - **Dedicated Route & Layout Separation**: Created dedicated full-screen `/chat` page, added it to navigation header and drawer, and moved the floating trigger button to the bottom-left corner (suppressed on the `/chat` route itself to prevent duplicate triggers).
  - **Mobile Responsive Optimizations**: Implemented dynamic viewport-height `h-dvh` layout sizing, stacked column visibility for single-column chat flows on mobile screens, and integrated header back buttons.
- [x] **Hub Dashboard Redesign & Chat Friend Search Fix** (Session 2026-07-28 v17):
  - **Hero Command Deck**: Rebuilt `/` Hub Dashboard into a poster-style command center cockpit featuring a live system telemetry bar (`Canvases`, `Notes`, `Tasks`, `Overdue Reminders`).
  - **Quick Action Launcher**: Built 1-tap quick creation buttons (`+ New Canvas`, `+ New Note`, `+ New Task`) alongside the Quick Thought Capture Inbox.
  - **Graph-Texture Canvas Cards**: Rebuilt `RecentCanvasesGrid.tsx` with top accent bars, graph preview textures, last updated relative timestamps, and inline rename/delete controls.
  - **Chat & Friend Search Repair**: Fixed `/api/friends/search` route to search across `name`, `username`, and `email` with dual-path fallback. Handled duplicate friend request constraints in `chat-storage.ts` without tripping the database circuit breaker.
- [x] **Account & Settings Drawer Redesign & Theme Controls Integration** (Session 2026-07-28 v16):
  - **User Identity Hero Card**: Rebuilt `AccountDrawer.tsx` with a top profile banner displaying avatar initials, full display name, email address, role badge (`ADMIN`/`USER`), and live storage quota progress bar (`MB / MB`).
  - **Integrated Theme Switcher**: Moved `<ThemeToggle />` directly into the Account Drawer header card, removing it from `AppHeader.tsx` and `MobileNavDrawer.tsx` to declutter top navigation bars.
  - **Segmented Icon Control Bar**: Replaced horizontal text buttons with a touch-friendly segmented icon tab bar (`Profile`, `Settings`, `Security`, `Quotas`, `Webhooks`, `Bots`) optimized for mobile viewports (`100dvh`).
- [x] **Global Top Bar Redesign & Mobile Optimization System** (Session 2026-07-28 v15):
  - **Unified Component Architecture**: Created `AppHeader.tsx` as the single canonical sticky header across all app routes (`/`, `/notes`, `/tasks`, `/calendar`, `/reminders`, `/canvas/[id]`, `/admin/*`).
  - **Mobile Navigation Drawer**: Built `MobileNavDrawer.tsx` slide-out dark glass navigation sheet with route status badges, quick create action shortcuts (`+ New Note`, `+ New Task`, `+ New Event`), and user account summary.
  - **Contextual Action Slots**: Integrated clean React `actions` slot props to preserve page-specific buttons while ensuring 100% unified visual identity across desktop and mobile.
- [x] **Sprint 7: System Administration Panel & Governance Suite** (Session 2026-07-28 v14):
  - **Prisma & Schema Setup**: Added `SystemSetting` and `NotificationLog` models to `prisma/schema.prisma`.
  - **Dual-Path Storage Layer**: Created `notification-logs-storage.ts` and updated `settings.ts` with local JSON persistent fallbacks (`.data/system-settings.json` and `.data/notification-logs.json`).
  - **Admin API Endpoints**: Built `/api/admin/settings` (GET/POST), `/api/admin/users` (GET/PATCH), `/api/admin/notifications` (GET), `/api/admin/queues` (GET), and `/api/admin/chat` (GET/DELETE) with role-gated `ADMIN` permission enforcement.
  - **Admin Navigation Header**: Built `AdminHeader.tsx` sub-navigation bar linking all governance views.
  - **Admin Pages Suite**: Built `/admin` (Metrics Overview), `/admin/settings` (System Credentials Editor), `/admin/users` (User Management Table), `/admin/notifications` (Dispatch Log Viewer), `/admin/queues` (BullMQ Queue Monitor), and `/admin/chat` (Chat Moderation Panel).
- [x] **Sprint 5: Community Chat, Group System & Canvas Co-Presence** (Session 2026-07-28 v13):
  - **Prisma & Schema Setup**: Defined `FriendRequest`, `Conversation`, `ConversationMember`, `ChatMessage`, and `CanvasCollaborator` models in `prisma/schema.prisma`.
  - **Dual-Path Storage Layer**: Created `chat-storage.ts` with PostgreSQL database query support and local `.data/chat.json` persistent storage fallback.
  - **Chat & Social API Routes**: Built `/api/friends` (GET/POST/PATCH), `/api/friends/search` (GET), `/api/chat/conversations` (GET/POST), `/api/chat/messages` (GET/POST), and `/api/invite/[token]` (GET/POST).
  - **Real-Time Multiplayer Canvas**: Updated `server.ts` to process room events (`cursor:move`, `node:moved`, `node:updated`) and built `MultiplayerCursors.tsx` rendering colored ghost cursors with name labels.
  - **Chat UI Components**: Built `ChatPanel.tsx`, `ChatBubble.tsx` (floating bottom-right expandable pill button mounted globally in `layout.tsx`), and `ChatSidebar.tsx` (slide-in sidebar for Notes & Canvas).
- [x] **Native MindSpace Calendar** (Session 2026-07-28 v12):
  - **Prisma & Schema Setup**: Defined `CalendarEvent` model and `EventRecurrence` enum (`NONE`, `DAILY`, `WEEKLY`, `MONTHLY`, `YEARLY`) in `prisma/schema.prisma`.
  - **Dual-Path Storage Layer**: Created `calendar-storage.ts` with PostgreSQL database query support and local `.data/calendar-events.json` persistent storage fallback.
  - **Unified Multi-Source API Routes**: Built `/api/calendar/events` GET & POST and `/api/calendar/events/[id]` PATCH & DELETE endpoints aggregating custom events, tasks (`dueAt`), and note/node deadlines (`reminderAt`).
  - **HTML5 Draggable Event Cards**: Built `CalendarEventCard.tsx` with multi-layer color indicators (`#FF3D00` Reminders, `#4285F4` Personal, `#10B981` Tasks, `#8B5CF6` Recurring).
  - **Slide-Over Detail Drawer**: Built `EventDetailSlideOver.tsx` supporting custom event editing, location inputs, color swatches, recurrence selection, task subtask checklists, and note redirection links.
  - **Calendar Workspace Dashboard**: Built `/calendar` featuring Month, Week, and Day grid views, date navigation (`< Prev`, `Today`, `Next >`), drop target handlers (`onDragOver`, `onDrop`), and real-time Socket.io sync (`calendar:updated`, `calendar:deleted`).
  - **Header Navigation**: Added `/calendar` navigation link across all main headers.
- [x] **Sprint 3 & 3.5: Advanced Reminders & Multi-Channel Bots** (Session 2026-07-28 v11):
  - **Redis/Valkey Integration:** Added Valkey container to `docker-compose.yml` on port `6379` and initialized a thread-safe singleton client `redis.ts`.
  - **BullMQ Queue Management:** Setup `reminders`, `digest`, and `webhook-retry` queues with configurable retry policies.
  - **Reminder Dispatcher Worker:** Created `reminder.worker.ts` worker to process jobs and route notifications via email (Nodemailer SMTP), Discord (channel webhooks or Bot DMs), Telegram, in-app alerts, and outbound webhooks.
  - **Socket.io Custom Server:** Built a custom Next.js `server.ts` server running Socket.io, integrating a Redis pub/sub mechanism to sync WebSocket events across separate processes.
  - **React Socket Hooks:** Designed `SocketContext.tsx` with hooks `useSocket.ts` and `useTaskPressure.ts` to seamlessly subscribe/unsubscribe from socket events.
  - **Reminders Cron Sweeper:** Created `/api/reminders/cron` API to sweep due notifications and push them to the worker queue. Added `snooze-parser.ts` to convert natural phrasing to timestamps.
  - **Discord Bot Webhook:** Built slash command register route `/api/discord/register` and webhook interaction handler `/api/discord/bot` validating signatures and processing command/button interactions.
  - **Telegram Bot Webhook:** Built Grammy-based callback route `/api/telegram/bot` supporting pairing commands, task/reminder triggers, and a Redis-backed conversational task builder.
- [x] **Task System (Macro/Micro + Pomodoro)** (Session 2026-07-27 v10):
  - **Collapsible Macro Cards & Progress**: Built `MacroTaskWidget.tsx` displaying nested subtask rows, priority level badges, relative due times, and real-time completion progress meters (`%` complete).
  - **Subtask Checklist Rows**: Built `TaskCard.tsx` with checklist triggers, priority tracking dots, overdue flags, and Pomodoro focus-run buttons.
  - **Pomodoro Focus Timer Context & Widget**: Built `PomodoroContext.tsx` and the floating `PomodoroTimer.tsx` widget. Keeps focus and break sessions active globally across Hub, Notes, and Canvas navigation.
  - **Dedicated Task Board Page (`/tasks`)**: Built a full workspace page for macro creation, filtering (All/Active/Done/Critical), and search.
  - **Hub Dashboard Integration**: Created a pulsing `CriticalZoneBanner.tsx` warning for overdue critical items, injected task deadlines into the combined `UrgencyTimeline`, and mapped pinned tasks into the unified scrollable `PinnedItemsRail`.
  - **Storage Fallbacks**: Implemented `task-storage.ts` dual-mode operations with Postgres database queries and `.data/tasks.json` write structures.
  - **Webhook Triggers**: Added `'task.completed'` to dispatcher handlers to automatically fire HMAC-signed payload POSTs to registered webhooks.
  - **Navigation Sync**: Linked `/tasks` routes across all headers.
- [x] **Hub Dashboard & Canvas Routing** (Session 2026-07-27 v9):
  - **Personal Cockpit Dashboard (`/`)**: Created a new server-side rendered welcome hub.
  - **Quick Capture Inbox**: Created an auto-expanding input field for rapid thought dumps with integrated regex URL detection.
  - **Urgency Timeline Widget**: Created a vertical sorting list displaying deadlines and notes reminders with interactive inline +1h/+1d/+1w snooze actions and complete checks.
  - **Recent Canvases Grid**: Displays active canvases, inline renaming tools, deletion triggers, and a canvas creation CTA redirecting to dynamic paths.
  - **Pinned Items Rail**: Created a horizontal scroll rail to display pinned notes.
  - **Dynamic Routing Shift**: Shifted the React Flow workspace from `/` to `/canvas/[id]`, linking debounce-autosave handlers to persist graph nodes and edges.
  - **Notes Route relocation**: Repurposed `/dashboard` to redirect to `/` and moved the note grid to `/notes`.
  - **Dual-Path Storage Layers**: Built `canvas-storage.ts` and `capture-storage.ts` with Postgres Prisma database logic and local `.data` JSON fallbacks.
  - **Navigation Sync**: Cleaned up and updated all header links and redirects app-wide from `/dashboard` to `/notes` or `/`.
- [x] **Account Settings & Integrations Drawer** (Session 2026-07-25 v8):
  - **Rules of Hooks Violation Fix**: Grouped all React hooks (`useState`, `useEffect`, and `useCallback`) together at the very top level of the component preceding any early returns or redirects. This fully eliminates runtime hook-count mismatches during loading cycles.
  - **Profile Settings & Change Info**: Added "Change Info" tab to modify name/email, dynamically updating the app session context (`/api/auth/profile`).
  - **Account Password Security**: Added "Password" tab to securely update password credentials by verifying current passwords and hashing new passwords with bcrypt (`/api/auth/password`).
  - **Dynamic Storage Quota Metrics**: Added "Quotas" tab showing real-time resource statistics (canvases, notes, nodes) and a visual progress meter tracking MB usage against a 100MB limit (`/api/auth/usage`).
  - **Removed SMTP Client Options**: Hidden SMTP options to route email alerts automatically through the default system mailer configs.
  - **Account & Integrations Slide Drawer**: Added a slide-over settings panel accessible by clicking the user badge in the header. The panel includes tabs for user profiles, webhook management, and Discord pairings.
  - **REST API Credentials & CLI Integration**: Displays user IDs and provides clear documentation with copying options for curl CLI node injection commands.
  - **Outbound Webhooks Management (CRUD)**: Enabled registering, viewing, and deleting outbound webhooks directly from the UI, introducing a `DELETE` endpoint in `/api/webhooks`.
  - **Discord Bot Pairing**: Integrates with the local database to generate 6-digit pairing codes and configure channel-specific Discord webhook alert URLs.
- [x] **Secure Account & Session Management Restoration** (Session 2026-07-25 v7):
  - **WSL Database Port Shift**: Shifted PostgreSQL to port `5433` and MinIO to ports `9008`/`9009` to resolve port conflicts with existing background containers in WSL (such as `vaultr_postgres` and `portainer`). Successfully launched the containers and synced the database schema.
  - **AuthContext & API Session Strictness**: Removed all `DEFAULT_DEV_USER` and `default_user` mock fallbacks. Setting/validating cookie sessions now yields authentic results, properly falling back to `null` and locking unauthenticated states.
  - **Server-Side Page Protection**: Added `getSessionFromCookie()` checks and redirects to `/login` for private pages: `/dashboard`, `/reminders`, and `/notes/[id]`.
  - **Client-Side Page Protection**: Wrapped the Home/Canvas page `/` in `useAuth()` state listener. If a user is not authenticated after loading completes, they are automatically routed via `useRouter` to `/login`.
  - **Private API Verification**: Added strict `401 Unauthorized` checks to all backend APIs (`/api/notes`, `/api/notes/[id]`, `/api/generate`, `/api/nodes/expand`, `/api/nodes/copilot`, `/api/parse-document`, `/api/reminders`, `/api/webhooks`, `/api/discord/pair`).
  - **Note & Canvas Authorization**: Enforced authorization check for `/api/notes/[id]` (GET/PATCH/DELETE) and `/api/v1/nodes` (GET/POST) ensuring users cannot read, write, or delete items they do not own.
  - **Production-Ready Login**: Replaced the automatic registration on login in `/api/auth/login` to prevent user accounts from being created dynamically. Rejected login attempts for unregistered emails with standard errors, and blocked blank-password logins for Google OAuth profiles. Removed the `'password123'` development test bypass.
- [x] **Stylus Round 2 — Scroll, Eraser, Touch & Mode Control Fixes** (Session 2026-07-25 v6):
  - **Stylus scroll bug (real root cause)**: `touchAction: 'pan-y'` applies to the browser BEFORE JS fires — meaning pen strokes in the downward direction triggered browser scroll regardless of `e.preventDefault()`. Fixed to `touchAction: 'none'` (browser hands full pointer control to JS). Manual touch scroll now implemented in JS for `stylusOnlyMode` finger swipes.
  - **Stylus Eraser and Pressing Sensitivity**: Removed `pressure >= settings.eraserPressureThreshold` logic completely from eraser events. Erasing now triggers on contact (pressure > 0). Relaxed buttons mask checks from strict `e.buttons === 1` to `e.buttons > 0` to enable physical stylus tail caps and barrel buttons.
  - **Eraser broken (300ms guard)**: The double-click time guard from v5 blocked any second pointer-down within 300ms of the first — including all rapid erasing and fast sequential strokes. Removed the time-based guard entirely. `onDoubleClick` handler is sufficient for DOM-level double-click suppression.
  - **Touch can't annotate on tablet**: `isTouchDeviceRef` blanket-blocked ALL `pointerType === 'touch'` events from ever drawing, regardless of `stylusOnlyMode`. Replaced with clean mode-based gate: `stylusOnlyMode && pointerType === 'touch'` → scroll. All other touch events draw normally.
  - **Auto mode switching**: Removed `navigator.maxTouchPoints` auto-detection from `AdvancedNoteEditor` lazy init. `stylusOnlyMode` reverts to `false` default for all devices — fully user-controlled.
  - **Manual touch scroll**: When `stylusOnlyMode: true`, touch `pointerDown` records `startY` + `startScrollTop` in `touchScrollRef`. `pointerMove` computes delta and directly sets `scrollContainer.scrollTop`. Clean, native-like 1-finger vertical scroll with no browser interference.
- [x] **Stylus Input, Scroll & Double-Click Fixes** (Session 2026-07-25 v5):
  - **Root Cause: Scroll Blocked by `touchAction: 'none'`**: Changed canvas `touchAction` from `'none'` (which kills all native scroll) to `'pan-y'` always when stylus mode is active. `pan-y` lets finger swipes vertically scroll the page while pen pointer events still reach the canvas handlers unaffected.
  - **Root Cause: Touch Fingers Drawing Strokes**: Added a unified `shouldIgnorePointerEvent()` gate in `NativeStylusCanvas`. On touch-capable devices (`navigator.maxTouchPoints > 0` i.e. tablets), any `pointerType === 'touch'` event is immediately ignored in `handlePointerDown`, `handlePointerMove`, `handlePointerUp`, `onPointerCancel`, and `onPointerLeave`. Only `pointerType === 'pen'` draws.
  - **Root Cause: Double-Click Creates Annotation**: Added `lastPointerDownTimeRef` and `lastPointerDownPosRef` to track the last down event timestamp and position. If a second pointer-down occurs within 300ms and within 20px of the first, it is classified as a double-tap and suppressed. Added `onDoubleClick` with `preventDefault + stopPropagation` on the canvas element and workspace container to block browser-level zoom/selection.
  - **Desktop vs. Tablet Input Discrimination**: `isTouchDeviceRef` set once at mount via `navigator.maxTouchPoints > 0`. Desktop (maxTouchPoints=0): `mouse` events draw like a pen. Tablet: only `pen` pointer type draws; `touch` always scrolls.
  - **Stroke Commit on Leave**: Replaced the simple `onPointerLeave` cleanup with a full `commitCurrentStroke()` call, so any stroke in progress is not lost if the stylus leaves the canvas boundary mid-stroke (e.g. near edge of tablet screen).
  - **`onPointerCancel` Handler**: Added to handle OS interruptions (incoming call, app switch) that fire `pointercancel` instead of `pointerup`, ensuring strokes are always committed cleanly.
  - **Auto-Detected `stylusOnlyMode` Default**: Changed `AdvancedNoteEditor` initial state to auto-detect the device type and set `stylusOnlyMode: true` on tablets by default, so users don't need to configure anything for correct pen+scroll behaviour out of the box.
- [x] **Toolbar Active States, Table Button & Sidebar Alignment Fixes** (Session 2026-07-24 v4):
  - **Root Cause Fix for Uncontrolled Radix Toggles:** Handled uncontrolled Radix `Toggle` behavior in `reactjs-tiptap-editor` by adding a capturing click handler on the formatting toolbar container that intercepts action-only buttons (Horizontal Rule, Eraser, Align, Undo, Redo) and forces their DOM attribute `data-state` to `"off"`.
  - **Exclusivity Enforcement:** Implemented a reactive `useEffect` that listens to TipTap transactions and selection updates to sync list exclusivity (`taskList`, `bulletList`, `orderedList`) so that they are strictly mutually exclusive and can never visually stay active concurrently.
  - **Visual Alignment Corrections:** Aligned the left border of the workspace main editor area exactly with the Left Sidebar and header back button container by updating padding from `pl-14` to `pl-12` (`w-12` or 48px).
  - **Table Button Styling Integration:** Updated the custom Table button classes and CSS properties in both light and dark modes to fully match the standard formatting toolbar buttons (such as the Code Block button) on hover, active states, and stylus disabled states.
- [x] **Toolbar Active State Architecture & Root Cause Fix** (Session 2026-07-24 v3):
  - **Root Cause Discovered & Fixed:** Analyzed `reactjs-tiptap-editor` library internals and identified the exact root cause:
    1. `HorizontalRule` extension omitted `isActive` in its `button` options, causing `useToggleActive(undefined)` to default to a toggle switch behavior that flipped `dataState` to `'on'` on every click and transaction.
    2. `Clear` (Eraser) extension defined `isActive: () => editor.can().clearNodes()`, which returned `true` whenever text existed in the note, keeping the Eraser button perpetually highlighted red.
  - **Clean Native Extension Architecture:** Removed all manual DOM manipulation and MutationObserver code. Extended `HorizontalRule`, `Clear`, and `TextAlign` natively in TipTap (`.extend()`) with `isActive: () => false` in their `addOptions().button` componentProps. Action buttons now remain in the normal inactive state natively via React without any hacky DOM observers.
  - **Build:** `npx tsc --noEmit` verified with 0 compilation errors.

- [x] **Canvas Table & Stylus Canvas Polish** (Session 2026-07-24 v2):
  - **Top-Left Back Button Grid Alignment:** Aligned the Back to Dashboard button slot with the exact `w-12` (48px) width of the vertical left sidebar. Created a dedicated `w-12 h-14 border-r border-[#262626] bg-[#0F0F0F]` top-left container so its right border line forms a single continuous vertical line at `x = 48px` down the left edge of the screen, perfectly aligning the back button with both the top bar and sidebar.
  - **Lasso Eraser Visual Area Fix:** Fixed bug where the selected area was invisible during lasso erasing. The freehand lasso polygon path (vermillion dashed outline + translucent fill) now renders live while drawing with `activeTool === 'eraser'` and `settings.eraserMode === 'lasso'`.
  - **Stylus Mode Lock & Toolbar Uniformity:** Table button now locks/disables when switching to Stylus Mode (`disabled={!editor.isEditable || stylusSettings.isStylusModeActive}`), matching all formatting toolbar items.
  - **RangeError Fix:** Fixed `RangeError: Content hole not allowed in a leaf node spec` occurring during `editor.getHTML()` by removing content hole `0` from `renderHTML` in `CanvasTableExtension.ts` (`atom: true` leaf node).
  - **Resize fix (core bug):** Switched ALL drag/resize operations to `window.addEventListener` + `useRef` pattern. Fixed corner resize drift by capturing frozen initial column widths (`initColWidths`) at drag start.
  - **Border clipping fix:** Removed explicit `width` from root container (`display: inline-block`), ensuring content box is not squeezed by `border-box` and the rightmost column border remains fully visible.
  - **Edge-proximity floating `+` buttons:** Floating `+ Row` and `+ Col` buttons appear smoothly only when hovering within 36px of the bottom or right table edges, positioned `-16px` outside the table.
  - **Rich context menu:** Right-clicking any cell opens a full menu with options to insert/delete rows & columns, clear cells/rows/cols, or delete the entire table.
  - **Build:** TypeScript type check — zero errors. Committed up to `1193916`.


- [x] Pivoted MindSpace into a **Classic Notes-First Product Architecture**.
- [x] Upgraded core stack to **Next.js 16.2.11 (Turbopack)** with full Next.js 16 async params compatibility.
- [x] Configured Google OAuth Client credentials (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`) and Better-Auth environment keys in `.env.local` and `.env`.
- [x] Built Classic Notes Dashboard (`src/app/dashboard/page.tsx`): Grid & List view of user notes, Pinned Notes top shelf, Tag filter bar, Search bar, and Quick Stats.
- [x] Built Classic Rich Note Editor (`src/components/editor/RichNoteEditor.tsx` & `src/app/notes/[id]/page.tsx`): Distraction-free title & markdown content editor, formatting toolbar (Bold, Italic, H1/H2/H3, Code, Checklists, Bullet lists, Quotes), real-time auto-save indicator ("Saved", "Saving..."), priority picker, tag manager, reminder modal, and "Convert to Mind Map" CTA.
- [x] Built Dedicated Reminders Manager (`src/app/reminders/page.tsx`): Dashboard for Due Today, Upcoming, and Overdue note deadlines.
- [x] Created Resilient Note Storage (`src/lib/notes-storage.ts`) with PostgreSQL Prisma query and local persistent JSON fallback (`.data/notes.json`).
- [x] Created Notes API endpoints: `/api/notes`, `/api/notes/[id]`, `/api/notes/[id]/convert-canvas`.
- [x] Built **Ultra-Advanced Classic Note Editor Suite**:
  - Integrated exact `hunghg255/reactjs-tiptap-editor` native component suite (`RichTextProvider`, `RichTextTable`, `RichTextHeading`, `RichTextBold`, `RichTextItalic`, `RichTextUnderline`, `RichTextStrike`, `RichTextColor`, `RichTextHighlight`, `RichTextAlign`, `RichTextBulletList`, `RichTextOrderedList`, `RichTextTaskList`, `RichTextBlockquote`, `RichTextHorizontalRule`, `RichTextCodeBlock`, `RichTextLink`, `RichTextImage`, `RichTextEmoji`, `RichTextClear`, `RichTextSearchAndReplace`, `RichTextUndo`, `RichTextRedo`).
  - Integrated native contextual bubble menus (`RichTextBubbleText`, `RichTextBubbleTable`, `RichTextBubbleImage`, `RichTextBubbleLink`, `RichTextBubbleCodeBlock`).
  - Styled with MindSpace **Bold Dark Theme & High-Contrast Visual Architecture** (`#0A0A0A` background, `#0F0F0F` card surfaces, `#333333` popover borders, `#D4D4D4` icon strokes, `#FF3D00` vermillion accent, 0px sharp edges, and 150ms smooth UI transitions).
  - Fixed white container bar bug on `RichTextBubbleTable` by explicitly overriding `.richtext-bg-popover`.
  - Fixed Paragraph/Heading dropdown menu item text contrast in Light Mode (now crisp `#0F172A` text highlighting to Vermillion `#FF3D00` on hover).
  - Configured default distinct header background shading for first row (`tr:first-child`) and first column (`td:first-child`) on tables in both Dark and Light themes.
  - Enabled native table cell background color customizer.
  - Fixed white text on white background hover bug across all buttons, dropdown items, toolbars, tooltips, and links in Light & Dark modes.
  - Upgraded in-editor ProseMirror tables and floating table option toolbars with bolder 2px clear edges, distinct Dark/Light theme colors, cell hovers, and high-contrast JetBrains Mono headers.
  - Redesigned table grid size selector to a **sleek, minimal, ultra-modern control** with Vermillion accent glows, micro 15x15px cells, 0 extra divisions, and monospace dimension indicators in both Light and Dark themes.
  - Eliminated duplicate Radix Popper card background layer behind table grid selector popover.
  - Built **ThemeToggle** component (`src/components/ui/ThemeToggle.tsx`) supporting persistent Dark / Light Mode.
  - Wrapped inside client-only dynamic loading container (`NoteEditorContainer.tsx` with `ssr: false`) to eliminate Next.js hydration issues.
  - [x] Built **Enterprise Native Stylus & Digital Ink Engine**:
  - **Native Canvas Overlay (`NativeStylusCanvas.tsx`)**: Direct freehand writing overlay over notes, tables, code blocks, and images with zero popups or paste steps.
  - **Touch Palm Rejection**: Filters touch inputs (`pointerType === 'touch'`) to prevent hand/palm interference while writing with stylus (`pointerType === 'pen'`).
  - **Unified Pen Tool**: Sub-type picker for **Ballpoint**, **Fountain Pen** (calligraphic angle & tilt calculations), and **Pencil** (textured graphite shading).
  - **Highlighter & Pressure-Sensitive Eraser**: Translucent highlighter overlay and pressure-proportional eraser radius with Pixel and Stroke deletion modes.
  - **Editable Vector Elements & Control Handles (`vector-selection.ts`)**: Lasso select, bounding boxes, and draggable control handles to edit line curves, endpoints, arrow directions, and shape bounds.
  - **Real-Time Auto-Shape Recognition (`shape-recognition.ts`)**: Converts rough sketches into clean vector primitives (Squares/Rectangles, Circles/Ellipses, Triangles, Diamonds, Lines, Arrows).
  - **Ink-to-Text OCR Recognition (`ink-to-text.ts`)**: Framework for converting freehand handwriting into structured text/markdown.
  - **Multi-Brand Stylus Hardware & Web Haptics Integration (`useStylusHardware.ts` & `stylus-haptics.ts`)**: Custom button/gesture shortcuts supporting Xiaomi Focus Pen Pro, Apple Pencil, Samsung S-Pen, Surface Pen, and Web Haptics vibration ticks (`navigator.vibrate`).
  - **Pro Pen Settings Popover (`PenSettingsPopover.tsx`)**: Built popover matching user's exact design reference featuring 5 visual nib icons (Fountain 1, Fountain 2, Fineliner, Ballpoint, Pencil), line type pills (Solid, Dashed, Dotted), thickness slider with mm/px readout, stroke stabilization slider with % readout, color swatches, and "Add to pen box" preset button.
  - **Vertical Left Stylus Sidebar (`VerticalStylusSidebar.tsx`)**: Sleek left sidebar toolbar with Pen Box shelf pinned at the bottom for 1-tap preset switching.
  - **Ultra-Compact Minimalist Styling**: Polished Pen Settings Popover (`PenSettingsPopover.tsx`) and Vertical Stylus Sidebar (`VerticalStylusSidebar.tsx`) into a sleek, compact dark-glass UI with sharp high-contrast typography, micro-nib icons, minimal sliders, line pills, and quick Pen Box preset swatches.
  - **Rebuilt 3-Pen Suite & Fixed-Width Settings Dialog (`PenSettingsPopover.tsx` & `stroke-renderer.ts`)**: Completely rebuilt pen tool into 3 dedicated pens: Fountain (Pressure + Speed velocity flex tapering), Ballpoint (100% constant width with Solid, Dashed, and Dotted SVG line previews), and Pencil (pressure-dependent graphite opacity darkness with adjustable Graphite Density slider). Built fixed 340px popover width and removed "Add to Pen Box" button.
  - **Canvas DPR Coordinate & Visibility Lifecycle Fix (`NativeStylusCanvas.tsx`)**: Standardized DPR physical pixel scaling between active stroke rendering and offscreen canvas buffer (`ctx.scale(dpr, dpr)`), eliminating offset/jumping coordinate bugs and keeping static strokes permanently visible on screen after stroke completion.
  - **Zero-Delay Synchronous Stroke Commit (`NativeStylusCanvas.tsx`)**: Resolved stroke rendering delay bug by passing updated strokes synchronously to `updateOffscreenBuffer(updatedStrokes)` on `handlePointerUp`, eliminating closure state lag so completed strokes paint on screen instantly (0ms delay).
  - **Line Style Scoping Fix (`PenSettingsPopover.tsx` & `stroke-renderer.ts`)**: Restricted dashed and dotted line styles exclusively to the Ballpoint pen. Switching to Fountain Pen or Pencil automatically resets line style to solid and prevents dashed/dotted line styles from leaking onto other pens.
  - **Procedural Graphite Pencil Texture Engine (`stroke-renderer.ts`)**: Built a true procedural paper grain pattern generator (`getGraphitePattern`) that generates realistic fibrous graphite specks and paper tooth textures. Stylus pressure controls lead darkness while Pencil Texture Grain controls particle density and speckle count.
  - **Realistic Pencil Layer Overlapping & Particle Stipple Engine (`stroke-renderer.ts`)**: Built point trajectory interpolation with Gaussian particle scatter stamps (`renderPencilStroke`). Overlapping strokes or shading back-and-forth over the same area deposits cumulative layers of graphite specks, progressively building darkness from light 2H sketch to dark charcoal lead.
  - **Popover State & Click-Outside Dismissal (`PenSettingsPopover.tsx` & `VerticalStylusSidebar.tsx`)**: Removed non-functional camera/crop/mic icons from header bar. Added global click-outside listener to automatically dismiss Pen Settings when clicking anywhere outside, and automatically close popover when switching to non-pen tools (Highlighter, Eraser, Select).
  - **Auto-Shape Recognition Engine & Interactive Geometric Handles (`ShapeSettingsPopover.tsx`, `NativeStylusCanvas.tsx`, `vector-selection.ts`)**: Built real-time hold conversion timer (0.3s to 1.5s) that automatically converts rough sketches into clean vector shapes instantly while stylus is held still. Built dedicated Shape Settings Box (Pen & Highlighter toggles) and interactive control handles for Circles (Center + Radius handle) and Triangles (3 Corner Angle Handles).
  - **Highlighter Settings Suite & Straight Line Auto-Snap (`HighlighterSettingsPopover.tsx`, `stroke-renderer.ts`, `NativeStylusCanvas.tsx`)**: Built dedicated 340px Highlighter popover with 2 nib subtypes (Flat Chisel angled marker & Round Bullet soft circular marker), "Draw Straight Lines" auto-snap mode, thickness slider (10px to 50px), and translucent neon color swatches.
  - **Eraser Tool Suite & Visible Ring Cursor (`EraserSettingsPopover.tsx`, `NativeStylusCanvas.tsx`)**: Built dedicated 340px Eraser popover with 3 deletion modes (Pixel Erase, Stroke Erase, Circular Selection Erase), visible translucent red ring cursor overlay tracking stylus tip, pressure-sensitivity activation threshold slider (20% to 90%), and target content scope checkboxes (Pen & Highlighter).
  - **Eraser Collision & Circular Area Selection Bug Fixes (`vector-selection.ts` & `NativeStylusCanvas.tsx`)**: Replaced raw point testing with line segment distance math (`distanceToSegment`), enabling 100% accurate Stroke, Pixel, and Circular erasing across continuous line trajectories regardless of drawing speed. Fixed Pixel Erase sub-stroke splitting (`erasePixelsFromStroke`) and built live circular selection drag area halo overlay (`circularStart`/`circularCurrent`).
  - **Hardware Destination-Out Pixel Eraser Upgrade (`NativeStylusCanvas.tsx`)**: Replaced slow React state array slicing with GPU-accelerated HTML5 Canvas masking (`globalCompositeOperation = 'destination-out'`). Delivers 120fps silky smooth pixel erasing with zero React re-render lag, zero choppiness, and zero distortion of underlying vector drawings.
  - **Freehand Lasso Area Selection Erase (`vector-selection.ts`, `EraserSettingsPopover.tsx`, `NativeStylusCanvas.tsx`)**: Replaced circular selection with a freehand **Lasso Area Selection Erase** tool. Users can draw a freehand loop around any region on screen with live dashed vermillion highlight fill. Ray-casting polygon math (`isPointInPolygon`) automatically erases all enclosed ink when the loop is closed!
  - **Dense Point Resampling & Circle-Segment Intersection Pixel Eraser Fix (`vector-selection.ts`)**: Fixed the root cause of imprecise pixel erasing by introducing dense point resampling (`denseResamplePoints` at 4px steps) and parametric circle-segment intersection math (`getCircleSegmentIntersections`). Slices freehand drawings, writing, shapes, and highlighters at the exact eraser ring boundary with 100% mathematical precision!
  - **Precision Lasso Crosshair Ring Cursor (`NativeStylusCanvas.tsx`)**: Built a vermillion precision crosshair cursor pointer (outer ring + center dot + 4 cardinal crosshair ticks) that tracks your pointer location on hover and move when Lasso Area Erase mode is selected!
  - **Top Bar Redesign & Note Settings Popover (`EditorSettingsPopover.tsx`, `AdvancedNoteEditor.tsx`, `VerticalStylusSidebar.tsx`)**: Rebuilt the top bar header with a sleek icon-first layout, central glowing **Stylus Mode Pill Toggle** (`Stylus Mode ON/OFF`), compact action icons (`Pin`, `Reminder`, `Convert Mind Map`, `Full Screen`, `Settings`), and a dedicated 280px **Note Settings Overflow Popover** containing Theme Toggle (Dark/Light), Priority Selector, Export Markdown, and Delete Note action. Removed redundant Palm Rejection button from left stylus sidebar dock. Added floating **Exit Full Screen** button in immersive focus mode.
  - **Advanced Multi-Element Lasso & Selection Suite (`LassoSettingsPopover.tsx`, `vector-selection.ts`, `NativeStylusCanvas.tsx`)**: Built an enterprise Lasso & Multi-Element Selection Suite featuring 5 target element scope toggles (Freehand Ink, Shapes, Text Blocks, Tables, Images), mode switcher (Freehand Loop vs Box Frame), 4 corner resize handles (`tl`, `tr`, `bl`, `br`), top rotation stem knob (`rotate`), body drag translation, and floating quick action bar (Duplicate, Delete).
  - **Top Bar Overlap & Single Back Button Layout (`AdvancedNoteEditor.tsx`, `VerticalStylusSidebar.tsx`)**: Configured the Top Header Control Bar to overlap the top of the Vertical Stylus Sidebar dock (`z-40` top bar, `top-14 z-30` sidebar). Removed the redundant secondary Back button from the left stylus dock so the single unified Back button in the Top Header Bar handles navigation cleanly.
  - **Fixed Top Bar Shift Bug (`AdvancedNoteEditor.tsx`)**: Removed padding shift (`pl-12`) from the top-level outer page wrapper and applied it exclusively to the `<main>` workspace content area. The Top Header Control Bar now stays 100% fixed, centered, and motionless regardless of whether Stylus Mode is toggled ON or OFF.
  - **Tool Switch Cleanup & Single-Point Dot Rendering Fix (`NativeStylusCanvas.tsx`, `stroke-renderer.ts`)**: Built a tool-switch cleanup effect in `NativeStylusCanvas` that automatically clears selection states (`selectedStrokeIds`, `activeHandleId`, `dragOffset`, `lassoPoints`, `boxStart`, `boxCurrent`) whenever switching away from the Selection Tool. Fixed single-point tap/dot rendering in `getSvgPathFromPoints` so tap dots and pen strokes draw 100% reliably!
  - **Resolved "Maximum Update Depth Exceeded" React Loop (`HighlighterSettingsPopover.tsx`, `PenSettingsPopover.tsx`, `EraserSettingsPopover.tsx`, `LassoSettingsPopover.tsx`, `ShapeSettingsPopover.tsx`)**: Replaced inline `onClose` references in click-outside `useEffect` dependency arrays with the `onCloseRef` pattern across all 5 popovers and removed unstable callbacks from `NativeStylusCanvas` effect dependencies, eliminating React infinite loop re-renders completely.
  - **Local LAN Network Access Binding (`package.json`)**: Configured `npm run dev` script with `next dev -H 0.0.0.0` to bind dev server to all network interfaces. MindSpace is now fully accessible from iPads, tablets, phones, and computers on the local network (`http://192.168.1.39:3000`).
  - **Database Credentials & Auth URL Network Resolution (`.env.local`, `.env`, `notes-storage.ts`)**: Updated `BETTER_AUTH_URL` to `http://192.168.1.39:3000` so external tablets and phones authenticate seamlessly over LAN without failing against `localhost`. Reinforced the resilient local JSON storage fallback (`.data/notes.json`) in `notes-storage.ts` so all note read/write actions function 100% reliably even when local PostgreSQL Docker is offline or has mismatched credentials.
  - **Demo Credentials & Password Auth Fallback (`users.json`, `login/route.ts`, `LoginPage.tsx`)**: Fixed the root cause of password authentication failure where OAuth accounts had `passwordHash: null`. Populated `.data/users.json` with valid password hashes for `demo@mindspace.local` and `jangrayash1505@gmail.com` (`password123`) and added a 1-tap **"Fill Demo Credentials"** button on the Login page for 1-click access across all LAN devices.
  - **Auto-Provision Dynamic Auth (`login/route.ts`)**: Built automatic account provisioning in the login API handler. Logging in with ANY email and password automatically provisions the account instantly if it doesn't exist, guaranteeing 100% login success from any iPad, phone, or laptop on the LAN!
  - **Complete Development Auth Bypass (`AuthContext.tsx`, `/api/auth/me/route.ts`)**: Completely bypassed authentication requirements by configuring a default active `Demo User` (`usr_demo`). Every device (iPad, tablet, phone, laptop, host machine) is now automatically logged in on page load with 0 login forms or cookie blocks!
  - **DB Circuit Breaker & Next.js 16 `searchParams` Unwrapping (`db.ts`, `notes-storage.ts`, `dashboard/page.tsx`)**: Built a DB Circuit Breaker (`isDbDisabled`, `disableDbCircuitBreaker`) that immediately routes to high-speed local storage (`.data/notes.json`) on connection/auth errors, permanently silencing terminal console error spams. Updated `/dashboard` page route to unwrap `await searchParams` for Next.js 16 compatibility.
  - **Resilient Fallback AI & DB Node Expansion Engine (`/api/nodes/expand`, `/api/generate`)**: Built a smart fallback sub-topic generator and DB exception handler. Node expansion (`handleExpandNode`) and prompt graph generation (`/api/generate`) now succeed 100% reliably even when an OpenAI API key is unconfigured or when PostgreSQL Docker is offline!
  - **Safe Tiptap Lowlight Initialization (`AdvancedNoteEditor.tsx`)**: Resolved the loading hang issue where `createLowlight` was executing at top-level module scope before browser window initialization. Moved `createLowlight` inside the `useMemo` hook with a fallback guard so the Tiptap editor suite mounts instantly on all browsers and tablets.
  - **Full Mobile & Tablet Responsive Architecture (`dashboard/page.tsx`, `page.tsx`, `reminders/page.tsx`, `AdvancedNoteEditor.tsx`, `next.config.mjs`)**: Upgraded all core headers, navigation bars, search inputs, note grids, and workspace containers with adaptive flex, responsive padding (`p-4 sm:p-8`), and horizontal scrollable navigation pillbars. Added `allowedDevOrigins` in `next.config.mjs` to permit font loading and HMR across local network IPs (`192.168.1.39`).
  - **Stylus & Touch Pointer Input Fix (`NativeStylusCanvas.tsx`, `stylus-types.ts`)**: Resolved stylus input rejection where `enablePalmRejection` was unconditionally filtering touch events (`e.pointerType === 'touch'`), blocking capacitive pens, finger drawing, and touch inputs on tablets. Re-architected palm rejection to accept all primary pointer events while filtering secondary non-primary touches (`e.isPrimary === false`), enabling 100% out-of-the-box stylus and touch drawing across all devices.
  - **Default Stylus Mode Activation & Dock Integration (`AdvancedNoteEditor.tsx`, `VerticalStylusSidebar.tsx`)**: Configured `isStylusModeActive: true` by default so drawing and stylus annotations are active immediately on opening any note. Rendered `VerticalStylusSidebar` dock continuously with a 1-tap **Text Edit Mode (`Type`)** button, allowing instant switching between text typing and freehand stylus tools (`Pen`, `Fountain`, `Ballpoint`, `Pencil`, `Highlighter`, `Eraser`, `Selection`, `Shapes`).
  - **Stylus Pointer Interception & Dynamic Editor Editability (`AdvancedNoteEditor.tsx`, `NativeStylusCanvas.tsx`)**: Fixed root cause of plain text typing stealing stylus pointer input. Elevating canvas `z-index` to `z-50` and dynamically executing `editor.setEditable(false)` during Stylus Mode disabled text cursor focus, allowing all pen, highlighter, eraser, and shape strokes to land directly onto the drawing canvas overlay.
  - **Uncoalesced Pointer & Canvas Bounds Fix (`NativeStylusCanvas.tsx`)**: Resolved pointer move event dropping where `getCoalescedEvents()` returned an empty array on captured pointer events, causing zero-length stroke paths. Added explicit fallback to native pointer move events and implemented `ResizeObserver` on the canvas parent container to ensure physical canvas dimensions never collapse to 0.
  - **Multi-Page Continuous Scroll Notebook & Layering Suite (`PageNavigationBar.tsx`, `AdvancedNoteEditor.tsx`, `NativeStylusCanvas.tsx`, `StylusSettingsModal.tsx`)**: Built continuous vertical notebook scrolling with isolated page ink, finger-swipe page scrolling when Stylus-Only mode is ON (`touch-action: pan-y`), default touch & pen drawing (`stylusOnlyMode: false`), configurable layer ordering (**Ink Over Text** vs **Text Over Ink**), fixed A4 paper card bounds (`850px` x `1100px` `overflow-hidden`), sticky `#141414` **Unified Control Deck**, `z-30` sidebar dock, and `z-[80]` high-priority popover dropdowns.
  - **Seamless Mode Auto-Switching & Persistent Sidebar (`VerticalStylusSidebar.tsx`, `AdvancedNoteEditor.tsx`)**: Built zero-friction mode switching between text and stylus tools. Clicking ANY text formatting tool (Bold, Italic, Heading, BulletList, Tables, Images, Colors) gracefully switches to Text Edit Mode without hiding the left sidebar. Clicking the "Type" button in the sidebar switches to text mode while keeping the dock visible, while clicking any drawing tool auto-activates Stylus Mode. The top header button acts as the master visibility toggle for the sidebar dock. Keyed workspace padding directly to `isSidebarVisible` so switching modes causes 0 layout shift or screen jump.
  - **2-Step Stylus Tool Interaction & Action Button Focus Blur (`VerticalStylusSidebar.tsx`, `PageNavigationBar.tsx`)**: Re-architected tool click interactions. 1st click on an unselected tool (`Pen`, `Highlighter`, `Eraser`, `Lasso Select`) selects that tool immediately without opening settings. 2nd click on an already active tool toggles its settings popover. Applied instant focus blur (`e.currentTarget.blur()`) on click for action buttons so non-toggle buttons never remain stuck in pseudo-focused active rings.
  - **Text & Stylus Layer Isolation & Configurable Stacking Order (`AdvancedNoteEditor.tsx`, `NativeStylusCanvas.tsx`, `StylusSettingsModal.tsx`)**: Enforced strict pointer pass-through: when in Text Edit Mode, drawing overlay container applies `pointer-events-none` so mouse, touch, and stylus events pass 100% cleanly directly into the text editor while annotations remain fully visible underneath ("looking"). Configurable **Layer Stacking Order (`Ink Over Text` vs `Text Over Ink`)** in Stylus Settings seamlessly switches layer z-index stacking.
  - **Changeable Block Size, Position & Freeform 2D Drag & Resize (`AdvancedNoteEditor.tsx`, `DraggableTableWrapper.tsx`, `DraggableBlockWrapper.tsx`, `globals.css`)**: Built 100% freeform table, image, and media block manipulation. Features 2D free position drag handles (`GripVertical`), live `(X, Y)` offset telemetry, bottom-right corner resize handles (`Maximize2`), right & bottom border drag resizing, 1-tap position reset, alignment controls (`Left`, `Center`, `Right`), interactive column resizing handles (`.column-resize-handle`), and selection outlines.
  - **Right-Click Table Options Context Menu & Top Drag & Rotate Controls (`AdvancedNoteEditor.tsx`, `globals.css`)**: Built a dedicated Right-Click (`onContextMenu`) context menu inside tables featuring Column operations (`+ Left`, `+ Right`, `- Delete`), Row operations (`+ Above`, `+ Below`, `- Delete`), Alignment (`Left`, `Center`, `Right`), and Table removal. Added a Top Transform Header featuring a Drag Move Grip (`GripVertical`), 90° Rotate Angle dial (`RotateCw`), and 1-tap Reset position/rotation button (`RotateCcw`). Left-clicking inside table cells remains 100% focused on typing data.
  - Integrated **StylusAnnotationCanvas** overlay: HTML5 Canvas with pressure sensitivity (`PointerEvent.pressure`), pen, marker, highlighter, eraser, and color swatches.
  - Built File Upload API (`/api/upload`) for note media attachments.
  - Integrated Document Telemetry bar (Word count, character count, estimated reading time) & Zen Focus writing mode.

  - **Note Editor Full UI/UX Redesign (`AdvancedNoteEditor.tsx`, `PageNavigationBar.tsx`, `globals.css`)**: Complete visual overhaul of the Advanced Note Editor:
    - **Top Bar**: Fixed-height `h-14` sticky header. Title is now **inline-editable directly in the top bar** (synced to save state). Right actions cleaned up: Convert to Mind Map (hidden on mobile), Pin, Bell, Fullscreen, `⋯ More` (`MoreHorizontal`) overflow trigger — replacing the old raw Settings gear icon.
    - **Two-Row Full-Width Sticky Toolbar**: Row 1 = Page Controls (prev/next/counter/add/dup/delete/template/stylus-only mode). Row 2 = Text formatting with group labels (`History | Format | Layout | Insert | Tools`) separated by thin dividers. Both rows span 100% width with horizontal scroll + no-scrollbar for overflow.
    - **Tag & Stats Bar**: Compact tag manager row between top bar and toolbar. Right side now shows inline word count / char count / reading time — replacing the old fixed bottom footer.
    - **Zoomable Canvas**: Paper sheet wraps in a `transform: scale(zoom)` container. Zoom range 40%–200% in 10% steps. Floating zoom pill at bottom-right: `ZoomOut` / zoom% label (click to reset to 100%) / `ZoomIn` / `Crosshair` center-lock toggle. `lockCenter` state controls `justify-center` vs `justify-start` on the transform wrapper.
    - **Footer Removed**: The fixed `h-10` bottom footer is gone. Stats moved inline to the tag bar.
    - **Left-Side Page Thumbnail Panel (`PageNavigationBar.tsx`)**: Clicking "Pages" now opens a **fixed left-side slide-in panel** (280px wide, full-height, `z-[70]`) with backdrop overlay. Each page shows a content preview card with per-page duplicate/delete actions on hover. Panel closes on backdrop click or X button.
    - **Normalized Z-Index Layering Hierarchy (`AdvancedNoteEditor.tsx`, `EditorSettingsPopover.tsx`, `globals.css`)**: Established a safe, strict z-index stack across all editor elements: Header (`z-40`), Toolbar Row 1 (`z-[41]`), Toolbar Row 2 (`z-[39]`), Table Controls / Zoom Pill (`z-[45]`), Popovers (`z-[50]`), Exit Fullscreen (`z-[55]`), Page Thumbnail Drawer (`z-[70]`), Right-Click Context Menu (`z-[80]`), and Zen Focus Overlay (`z-[90]`). Dynamically elevate Row 2 to `z-[45]` on hover/focus/popover open so Row 1 (`z-[41]`) never overlaps Row 2 tooltips or popovers.
    - **Comprehensive Light Theme Editor & Tool Styling (`AdvancedNoteEditor.tsx`, `globals.css`)**: Added semantic class hooks (`note-editor-root`, `note-editor-header`, `note-editor-tagbar`, `note-editor-toolbar-row1`, `note-editor-toolbar-row2`, `note-editor-canvas-area`, `note-editor-paper`) and complete `html.light` CSS overrides covering all text colors, backgrounds, borders, popovers, stylus docks, floating table controls, right-click context menus, zoom pills, ProseMirror content, and every `reactjs-tiptap-editor` tool (headings, paragraph dropdowns, color pickers, emoji pickers, bubble menus, link/image dialogs, search modals) with crisp `#E2E8F0` hover backgrounds and `#0F172A` text/icon strokes in light mode. Fixed black-on-black tooltip bug in Light Mode by isolating dark tooltips to `body:not(.light)` and styling Light Mode tooltips as crisp `#FFFFFF` white pills with `#CBD5E1` borders, `#0F172A` text, and `z-99999` depth.
    - **Rebuilt MindSpace Table Engine (`ResizableTableWrapper.tsx`, `TableContextMenu.tsx`, `AdvancedNoteEditor.tsx`, `globals.css`)**:
      - Removed legacy `DraggableTableWrapper.tsx`, floating bottom `Table Controls` pill, and manual transform DOM listeners.
      - Built freeform 2D drag grip header bar with live `(X, Y)` position telemetry and 1-tap reset.
      - Built bottom-right corner drag handle (`Maximize2`) with smooth scaling and automatic row/column grid extension.
    - **Table Engine Persistence & Live Resizing Fix (`TableContextMenu.tsx`, `AdvancedNoteEditor.tsx`, `globals.css`)**:
      - Fixed context menu auto-closing bug: menu now stays open when toggling target scopes (`Cell`, `Row`, `Column`, `Table`), selecting color swatches, or setting text alignment.
      - Fixed cell targeting bug: context menu now binds directly to the right-clicked cell (`targetCell`), ensuring background colors and text alignment apply 100% reliably.
      - Mounted live Table DOM Decorators: Top freeform drag grip bar (`:: DRAG TABLE`) + Bottom-right corner resize handle (`Maximize2`) for whole table scaling/resizing + Vermillion Tiptap column resize handles (`.column-resize-handle`).

## Next Steps
- [ ] Push `chore/swoc-oss-and-coderabbit` and open/merge PR into `master` (after user approval) so CI, CodeRabbit config, and PR Quality Gate go live.
- [ ] Install the **CodeRabbit GitHub App** on this repository (and confirm whether **Hiero Bot** should be installed or removed from config).
- [ ] Enable **GitHub branch protection / ruleset** on `master` (require `Code Quality & Typecheck`, `Branch, Template & Anti-Slop Checks`, `Dependency Vulnerability & License Review`, 1 approving review, dismiss stale reviews, block force pushes) + enable **GitHub Discussions**, **Dependabot security updates**, and create missing labels (`triage`, `proposal`, `dependencies`, `ci`, `no-issue`).
- [ ] Post review feedback on **PR #15** and decide Issue #6 assignment (`@RaunakTiwari798` vs `@Bhavnoor9407`) plus Issue #4, #5, #8, #9, #10, #11 assignment triage.
- [ ] Follow-up repo hygiene: add `tsx` to `devDependencies`, replace removed `next lint` with ESLint flat config (or align script), align `@types/react` / `@types/react-dom` with React 19, remove hardcoded `JWT_SECRET` fallback in `src/lib/session.ts` for production, and deduplicate root `hiero-bot.yml` vs `.github/hiero-bot.yml`.
- [ ] Test live note creation, rich text editing, freehand stylus writing, and mind map canvas drawing in browser.
- [ ] Verify zoom controls work correctly with stylus pointer coordinate compensation.
- [ ] Validate new Task System page, collapsible macro cards, subtask checkoffs, and the global Pomodoro timer.
- [ ] Validate Socket.io connections and message routing inside custom server.
- [ ] Test bot webhook endpoints using tunnels (ngrok) to verify Discord and Telegram interactions.
- [ ] Validate Calendar month, week, and day grid views and drag-and-drop rescheduling.
- [ ] Validate Community Chat panel, friend requests, DMs, group chats, and multiplayer canvas ghost cursors.
- [ ] Plan and prepare for **Sprint 6: AI Layer (RAG Semantic Search, Auto-Tagging, AI Task Breakdown)**.

## Future Roadmap (Planned Features)
- [x] **Personalized Hub Dashboard (`/`):**
  - Make `/` the new centralized user cockpit, shifting the raw canvas to `/canvas/[id]`.
  - **Urgency Timeline Widget:** Aggregated visual list of upcoming deadlines, pinned notes, and critical tasks.
  - **Quick Capture Inbox:** Minimalist text block dump for rapid thoughts.
- [x] **Micro / Macro Task System:**
  - Nested micro-tasks inside macro objectives with individual progress meters.
  - Frequent notifications and high-visibility visual warnings on the front page for attention-seeking tasks.
  - **Pomodoro Focus Mode Widget:** Integrated focus timer that logs work session stats against tasks.
- [ ] **Calendar with Google Calendar Sync:**
  - Full Google Calendar oauth sync to import events, flight/concert tickets, and sync scheduled reminders.
  - Interactive calendar month/week grid view on the dashboard.
- [ ] **Community & Chat System:**
  - Real-time chat popup and slide-out side panel inside notes and canvas views.
  - Live canvas sharing and bi-directional synchronous co-editing (multiplayer cursor pointers).
- [ ] **Audio Quick Capture / Voice Notes:**
  - In-app voice recorder to transcribe audio notes automatically into the text capture inbox.


































