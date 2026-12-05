# Worked examples

The paths, code, and commands below belong to fictional projects. Each example shows the hunks needed to review one implementation decision.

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
        API-->>Form: Created
        Note over Form: Close form
    else Write fails
        Store-->>API: Write failed
        API-->>Form: Retryable error
        Note over Form: Keep the selected file and show the error
    end
```

The upload form currently closes before the file store confirms the write. Keeping it open after a failed write lets the user retry with the same file.

### Diffs

```diff
# src/server/uploads.ts:42
-  void fileStore.write(file)
-  return json({ accepted: true }, { status: 202 })
+  try {
+    const id = await fileStore.write(file)
+    return json({ id }, { status: 201 })
+  } catch {
+    return json({ retryable: true }, { status: 503 })
+  }
```

```diff
# src/client/upload-form.ts:28
 async function submit(file: File) {
-  void upload(file)
+  const result = await upload(file)
+  if (!result.ok) {
+    setError("Upload failed. Try again.")
+    return
+  }
   closeForm()
 }
```

Update the success-response fixture from `{ accepted: true }` with HTTP 202 to `{ id: "file-1" }` with HTTP 201 at `tests/fixtures/upload.ts:8` and `tests/upload-form.test.ts:19`.

### Verify

Run `pnpm exec vitest run tests/upload-api.test.ts tests/upload-form.test.ts`. Delay the file-store response and confirm the form stays open. Reject the write and confirm the selected file remains available for retry. Resolve the next write and confirm the form closes after receiving the file ID.

## Choose the next step when resuming an import

### Context

```text
Open import
├─ No checkpoint → start at row 1
├─ Unfinished    → resume at the next row
└─ Complete      → open the summary
```

### Diffs

```diff
# src/import/open.ts:16
-  return startImport({ row: 1 })
+  if (checkpoint?.complete) return openSummary(checkpoint.importId)
+  return startImport({ row: (checkpoint?.lastSavedRow ?? 0) + 1 })
```

### Verify

Run `pnpm exec vitest run tests/import-open.test.ts`. With no checkpoint, expect row 1. With row 6 saved, expect row 7. With a complete checkpoint, expect the summary and zero calls to `startImport`.

## Show more recent files by default

### Context

| Setting                       | Before         | After           |
| ----------------------------- | -------------- | --------------- |
| Recent files shown by default | 5 newest files | 10 newest files |

### Diffs

```diff
# src/recent-files.ts:12
-const DEFAULT_PAGE_SIZE = 5
+const DEFAULT_PAGE_SIZE = 10
```

### Verify

Run `pnpm exec vitest run tests/recent-files.test.ts`. With 12 available files and no page size supplied, expect the 10 newest files. With an explicit page size of 3, expect 3 files in the same order.
