# Worked examples

Each plan uses a fictional project. The first three show how to review a design
from its structure and contracts. The last three cover individual behavior changes.

## Group conversations by feature

### Context

```text
src/features/conversations/       (new)
├── conversations.ts              # Types and pure selectors
├── conversations.store.ts        # Selection and loading state
├── conversations.adapter.ts      # API requests
└── conversations.tsx             # List and selected thread
```

The list and thread currently keep separate copies of the selected conversation.

### Changes

| Current location                                          | Destination                                                            |
| --------------------------------------------------------- | ---------------------------------------------------------------------- |
| `src/types/conversation.ts` and `src/selectors/thread.ts` | Merge into `conversations.ts`                                          |
| `src/api/conversations.ts`                                | Move to `conversations.adapter.ts`                                     |
| `src/hooks/useSelection.ts`                               | Move the selected ID into the new `conversations.store.ts`             |
| `src/settings/conversations.tsx`                          | Move to `conversations.tsx` and derive the thread from the selected ID |
| `src/hooks/useSelectionSync.ts`                           | Delete once both views read the same ID                                |

```mermaid
flowchart LR
    View[conversations.tsx] --> Store[conversations.store.ts]
    Store --> Model[conversations.ts]
    Store --> Adapter[conversations.adapter.ts]
```

Update the Settings import at `src/settings/window.tsx:12`. Keep the route unchanged.

### Verify

Run `pnpm typecheck` to catch stale imports. Open Settings, select a conversation
and refresh the list. The selection and thread must still agree without a sync hook.

## Model editor saves as state transitions

### Context

```mermaid
stateDiagram-v2
    [*] --> editing
    editing --> saving: save
    saving --> editing: saved
    saving --> failed: rejected
    failed --> saving: retry
```

Independent flags let the editor report a failed save while a retry is in progress.

### Changes

Replace the flags in `src/editor/state.ts:9` with one state and a pure transition.

```ts
type State =
  | { status: "editing"; draft: Draft }
  | { status: "saving"; draft: Draft }
  | { status: "failed"; draft: Draft; error: string };

type Event = { type: "save" } | { type: "saved" } | { type: "rejected"; error: string } | { type: "retry" };

type Effect = { type: "persist"; draft: Draft };

function transition(state: State, event: Event): [State, Effect[]];
function canRetry(state: State): boolean;
```

Entering `saving` emits one `persist` effect. Ignore events outside the diagram.
At `src/editor/store.ts:24`, run the effect and dispatch `saved` or `rejected`.

### Verify

Run `pnpm exec vitest run tests/editor.test.ts`. Two saves before a response must
produce one write. A rejection must preserve the draft and enable retry. Retrying
must clear the error and write the same draft exactly once more.

## Narrow backend query dependencies

### Context

| Query          | Current dependency | Proposed dependencies |
| -------------- | ------------------ | --------------------- |
| `listMeetings` | `LibraryReads`     | `listings`            |
| `meetingNotes` | `LibraryReads`     | `findNotes`           |

### Changes

Give each query its own contract. Both keep the authenticated owner's ID explicit.

**`src/meetings/query/listMeetings.ts:8`**

```ts
type Listings = (owner: UserId) => Promise<MeetingSummary[]>;

function listMeetings(listings: Listings, owner: UserId): Promise<MeetingSummary[]>;
```

**`src/meetings/query/meetingNotes.ts:11`**

```ts
type FindNotes = (owner: UserId, id: MeetingId) => Promise<Notes | null>;

function meetingNotes(findNotes: FindNotes, owner: UserId, id: MeetingId): Promise<Notes | null>;
```

At `src/app/queries.ts:18`, pass each query only its lookup. Take `owner` from the
authenticated session. Both lookups must filter by owner before returning data.
Delete `src/meetings/LibraryReads.ts` after migrating both callers and their test doubles.

### Verify

Run `pnpm typecheck` and `pnpm exec vitest run tests/meeting-queries.test.ts`.
Each query must work with its single lookup. Another owner's meetings must stay
out of the list and their notes must return the same `null` as a missing meeting.

## Wait for the file store before confirming an upload

### Context

```mermaid
sequenceDiagram
    participant Form as Upload form
    participant API as Upload API
    participant Store as File store
    Form->>API: Submit file
    API->>Store: Write file
    alt Write succeeds
        Store-->>API: File ID
        API-->>Form: 201 Created with file ID
        Note over Form: Close form
    else Store unavailable before write
        Store-->>API: File not written
        API-->>Form: 503 Retryable error
        Note over Form: Keep the file selected and offer retry
    end
```

### Changes

- At `src/server/uploads.ts:42`, replace the immediate HTTP 202 response with a wait for the write result. Mark the failure retryable only when the store confirms no write occurred.
- At `src/client/upload-form.ts:28`, disable duplicate submissions while waiting and close only on HTTP 201 with a file ID.
- Update the success fixture at `tests/fixtures/upload.ts:8` and its assertion at `tests/upload-form.test.ts:19`.

### Verify

Run `pnpm exec vitest run tests/upload-api.test.ts tests/upload-form.test.ts`.
Delay the write and confirm the form stays open. Simulate an unavailable store,
retry with the same file and confirm the form closes only after receiving its ID.

## Choose the next step when resuming an import

### Context

| Checkpoint | Next action                     | Example             |
| ---------- | ------------------------------- | ------------------- |
| None       | Start at the first row          | Row 1               |
| Unfinished | Resume after the last saved row | Row 6 saved → row 7 |
| Complete   | Open the summary                | No import started   |

### Changes

At `src/import/open.ts:16`, replace the unconditional call to `startImport` with
a checkpoint lookup. Check completion before calculating a row. If the lookup
fails, show the error and leave the import untouched.

### Verify

Run `pnpm exec vitest run tests/import-open.test.ts` for all three rows and a
failed lookup. Confirm that no saved row is processed twice.

## Show more recent files by default

### Context

| Setting                        | Before | After |
| ------------------------------ | ------ | ----- |
| Default number of recent files | 5      | 10    |

### Changes

**`src/recent-files.ts:12`**

```diff
-const DEFAULT_PAGE_SIZE = 5
+const DEFAULT_PAGE_SIZE = 10
```

### Verify

Run `pnpm exec vitest run tests/recent-files.test.ts`. With 12 available files
and no page size supplied, expect the 10 newest files. With an explicit page
size of 3, expect 3 files in the same order.
