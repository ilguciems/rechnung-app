# Notifications backlog: server-side storage

Deferred decision: keep notifications in the browser's `localStorage` today, move
them to the server per user later. Nothing here is implemented yet — this file
records the analysis, the recommended variant and the open product questions.

## Current state

- [`store/notifications.ts`](../store/notifications.ts) — `atomWithStorage("app-notifications", [])`
  holds at most 30 already-rendered entries (`title`, `description`, `time`, `isRead`) per browser
  profile. Language is frozen into the stored strings.
- [`app/realtime-notifications.tsx`](../app/realtime-notifications.tsx) — listens to the Ably channel
  `org-<id>`, skips the actor (`clientId === userId`), translates the event name via `next-intl` and
  prepends the item. Anything that happens while the tab is closed is lost.
- [`app/components/Header/components/NotificationBell.tsx`](../app/components/Header/components/NotificationBell.tsx)
  — marks all items read on open and offers "clear all" only. No per-item delete.
- Events are published inline with `Ably.Rest` in 9 route files (11 `.publish()` calls), and almost
  every route already writes `logActivity` ([`lib/activity-log.ts`](../lib/activity-log.ts)) with the
  actor, organisation and `metadata` (number, type, reminder level, …).

## Recommended variant: per-user rows

A dedicated `Notification` table, one row per recipient:

```prisma
model Notification {
  id             String            @id @default(cuid())
  userId         String // recipient
  organizationId String
  type           NotificationType // INVOICE_CREATED, INVOICE_PAID, STORNO_CREATED, …
  data           Json // { actorName, number, level, action }
  createdAt      DateTime          @default(now())
  readAt         DateTime?

  @@index([userId, createdAt(sort: Desc)])
  @@index([userId, readAt])
}
```

- Written synchronously in the same request as the mutation that triggered it (no queue, no worker).
- Fan-out: `createMany` for every organisation member except the actor — parity with the current
  `clientId === userId` skip. Teams here are 1–5 people, so row counts are tiny.
- Structured `type` + `data`; the client renders the text with `next-intl` as today, so the language
  is no longer frozen into storage.
- Store only meaningful events: created, deleted, paid, refunded, dispatched, email sent, storno.
  Downloads and reminder downloads are noise for an inbox.
- Retention: cap the newest 30–50 rows per user on insert (no cron needed anywhere); optionally also
  prune older rows in [`app/api/maintenance/cleanup/route.ts`](../app/api/maintenance/cleanup/route.ts)
  when a scheduler is configured.
- Legacy `localStorage` entries are ignored / dropped on rollout.

### Rejected alternative: derive from `activity_log`

`activity_log` already records most events but has no recipient, its `metadata` is heterogeneous and
clearing only maps to a watermark. Mapping effort is close to the dedicated table with less
flexibility, so the dedicated table wins.

### Cheaper partial alternative: Ably history

Ably persistence/rewind could backfill missed messages on connect without a table, but only within
the plan's history window, without per-user read state across devices and without per-user deletion.

## API and client shape

| Endpoint | Behaviour |
| --- | --- |
| `GET /api/notifications` | latest N and `unreadCount` for the session user |
| `PATCH /api/notifications/read` | mark all of the user's rows read (`readAt = now`) |
| `DELETE /api/notifications` | delete all rows of the user |

- Session-scoped ACL like every other route; zod/`validateQuery` conventions.
- Client: `useNotifications` hook (TanStack Query key `["notifications"]`), `NotificationBell` reads
  server data and calls the read/clear endpoints; `RealtimeNotifications` only invalidates
  `["notifications"]` and shows the toast. `notificationsAtom`/`atomWithStorage` go away.
- Optional cleanup: a `lib/ably.ts` helper replacing the duplicated `new Ably.Rest(...)` publishes,
  next to `notifyOrganization({ organizationId, actorId, type, data })` in `lib/notifications.ts`.

## Serverless notes

- No long-lived process assumptions: rows are written in the mutation request itself, Ably is used
  through its REST client server-side, Postgres/Prisma is the same stack (Neon/Supabase on Vercel).
- Vercel needs `prisma migrate deploy` in the build step; the migration is additive.
- Retention by cap-on-insert works without any cron; Vercel Cron plus the existing `CRON_SECRET`
  guard is an optional addition.

## Work breakdown

| Step | Estimate |
| --- | --- |
| Prisma model + additive migration | 0.5 d |
| `lib/notifications.ts` fan-out helper, call sites in ~8 routes, optional `lib/ably.ts` | 0.5–1 d |
| Three API routes + route tests | 0.5 d |
| Client hook, `NotificationBell`, simplified `RealtimeNotifications` | 0.5–1 d |
| UI/route tests, e2e optional, docs | 0.5–1 d |
| **Total** | **~2.5–4 d** |

## Open product questions

1. Keep download / reminder-download events in the inbox, or only the meaningful ones above?
2. Cap at 30 or 50 rows per user?
3. Per-item delete — not in the UI today; add later together with the inbox, or keep "clear all"?
