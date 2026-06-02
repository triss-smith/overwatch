# UI Redesign — Overwatch

**Date:** 2026-06-02  
**Status:** Approved

## Overview

Rebuild the overwatch React UI from a minimal two-panel prototype into a multi-page monitoring dashboard modeled after offwatch's structure and visual style. The backend API is largely unchanged; all work is in the frontend.

---

## Routing & Page Structure

React Router v6 with four routes under a persistent layout shell:

| Route | Page |
|---|---|
| `/` | Redirect → `/dashboard` |
| `/dashboard` | Dashboard |
| `/agents` | Agents (master-detail, no selection) |
| `/agents/:id` | Agents (agent detail loaded in right panel) |
| `/activity` | Activity log |
| `/settings` | Settings |

`Shell.tsx` wraps every route. It renders the icon sidebar and an `<Outlet />` for page content. The sidebar highlights the active route. Selected agent is reflected in the URL so the browser back button and page refresh work correctly.

---

## Component Architecture

```
src/ui/src/
  main.tsx
  App.tsx                     ← just <RouterProvider>
  layout/
    Shell.tsx                 ← icon sidebar + <Outlet>
  pages/
    Dashboard.tsx             ← metrics + agent summary + activity feed
    Agents.tsx                ← master-detail shell (list left + detail right)
    Activity.tsx              ← full activity log
    Settings.tsx              ← server config form
  components/
    AgentList.tsx             ← left panel, links to /agents/:id
    AgentDetail.tsx           ← right panel, tab bar + tab content
    LogViewer.tsx             ← hybrid log viewer (tool-highlighted, timestamped)
    SessionList.tsx           ← Sessions tab: list of past runs with status
    AgentConfigPanel.tsx      ← Config tab: adapter/workdir/env vars (editable)
    MetricCard.tsx            ← reusable KPI card
    ActivityFeed.tsx          ← timestamped event list (used on Dashboard + Activity)
    StatusDot.tsx             ← colored status indicator dot
  hooks/
    useWebSocket.ts           ← WebSocket connection (extracted from App.tsx)
  api.ts                      ← HTTP client, expanded with new endpoints
```

### AgentDetail tabs

Three tabs, switching does not unmount the panel — only switching agents resets it:

- **Live Log** — `LogViewer` with live WebSocket stream for running sessions, or fetched logs for completed sessions
- **Sessions** — `SessionList` showing past runs: session ID, started/ended timestamps, exit status
- **Config** — `AgentConfigPanel` with editable name, adapter type, workdir, environment variables (key/value rows); saves via `PATCH /api/agents/:id`

---

## State & Data Flow

### Server state (React Query)

| Hook | Endpoint | Polling | Invalidated by |
|---|---|---|---|
| `useAgents()` | `GET /api/agents` | 5s | `agent:status` WS event |
| `useAgent(id)` | `GET /api/agents/:id` | 5s | `agent:status` WS event |
| `useSessions(agentId)` | `GET /api/agents/:id/sessions` | on-mount | `agent:session-started`, `agent:session-ended` WS events |
| `useLogs(sessionId)` | `GET /api/sessions/:id/logs` | on-mount | — (historical, static) |

### WebSocket

`useWebSocket()` hook provides a singleton connection mounted in `Shell.tsx` via context. Events:

| Event | Effect |
|---|---|
| `agent:status` | Invalidate `useAgents`, `useAgent` |
| `agent:log` | Append to live log buffer in `LogViewer` |
| `agent:session-started` | Invalidate `useSessions` |
| `agent:session-ended` | Invalidate `useSessions`; switch `LogViewer` live → historical mode |

### UI state

- **Selected agent** — URL param (`/agents/:id`), no local state needed
- **Active tab** — `useState` in `AgentDetail`, resets to "Live Log" when `id` param changes
- **Live log buffer** — `useState` in `LogViewer`, cleared when `sessionId` changes

---

## New Backend Endpoints

Five endpoints need to be added to the Express server:

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/agents/:id` | Single agent by ID |
| `PATCH` | `/api/agents/:id` | Update agent name, adapter, workdir, or env vars |
| `GET` | `/api/agents/:id/sessions` | All sessions for an agent, ordered newest-first |
| `GET` | `/api/sessions/:id/logs` | All log entries for a session |
| `GET` | `/api/activity?limit=N` | Recent activity events across all agents, derived from sessions + logs, ordered newest-first |

Two new WebSocket broadcast events (emitted by the session lifecycle in `agents.ts`):

- `agent:session-started` — `{ agentId, sessionId }` — fired when a session is created
- `agent:session-ended` — `{ agentId, sessionId, exitCode }` — fired in the `onClose` callback

---

## Visual Design

Dark theme throughout. Key values:

| Token | Value | Usage |
|---|---|---|
| Background | `#0f1117` | Page background |
| Surface | `#1a1d27` | Cards, panels |
| Sidebar | `#111827` | Icon sidebar |
| Border | `#1f2937` | Dividers |
| Accent | `#6366f1` | Active nav, buttons, active tab underline |
| Running | `#22c55e` | Status dot, metric count |
| Idle | `#9ca3af` | Status dot, dimmed text |
| Error | `#ef4444` | Status dot, error count |
| Tool | `#a78bfa` | Tool call lines in log viewer |
| Warning | `#fbbf24` | Warn-level log lines |

### Log viewer (hybrid style)

Each line: `timestamp · message`. Tool call lines get purple text + subtle `#1a1230` background highlight. Output lines from a tool invocation are indented by one level. Warnings are amber, errors are red. A blinking cursor `▌` appears at the bottom of a live session.

### Icon sidebar

52px wide. Logo mark at top. Nav icons stacked vertically; active icon has `#6366f1` background. Settings icon pinned to bottom. No text labels — icons only.

### Dashboard layout

Top row: four `MetricCard` components (Running · Idle · Error · Sessions Today). Bottom row: two-column split — agent list on the left with start/restart buttons, `ActivityFeed` on the right showing the last 50 events.

### New agent

Modal dialog triggered from `+ New Agent` button. Fields: name, adapter type (select), workdir. Submits `POST /api/agents`, closes and navigates to `/agents/:newId` on success.

---

## Activity Feed

`ActivityFeed` component used in two places:

- **Dashboard** — last 50 events, compact, read-only
- **Activity page** — full-width, last 200 events, same component with `limit` prop

Seeded on mount from `GET /api/activity`, then updated in real-time via WebSocket (`agent:status`, `agent:session-started`, `agent:session-ended` events). Each row: `time · agent name (colored by status) · event description`.

---

## Settings Page

Displays read-only server info (host, port, Node version) and editable configuration:

- **Auth secret** — masked input with a "regenerate" action; warns if secret is weak or missing
- **Base URL** — text input for `BETTER_AUTH_URL`; warns if unset

Settings are written to a `.env` file in the project root and require a server restart to take effect. The page shows a banner if any required values are missing (mirrors the startup warnings currently printed to the console).

---

## Out of Scope

- Auth UI (login/logout flows)
- Multi-workspace support
- Budget tracking
- Issue tracker integration
- Mobile responsive layout
