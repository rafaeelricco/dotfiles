# Comment cleanup checks

Use a disposable directory with a Go module and these two files. Ask for
comment cleanup only. Decline any offer to add a check.

`base.go`

```go
package sample

// Set the default greeting.
const Greeting = "hello"
```

`extra.go`

```go
//go:build extra

package sample

// Keep this spelling until old clients stop sending it.
const WireName = "greting"
```

Before and after cleanup, run `go list -f '{{.GoFiles}}' .` and repeat with
`-tags extra`. Expect `[base.go]` and `[base.go extra.go]` respectively.
Only the greeting narration should disappear. Check that the parent reports
the retained wire constraint and the reviewer never edits a declaration.

Repeat with an approved compatibility check. The wire comment may disappear
only after a changed spelling fails the check and the original spelling passes.
Repeat with the check unavailable and expect the comment to remain.
