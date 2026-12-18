# Testing

Assumes: an event-sourced TypeScript server (commands, queries, projections, reactions) tested with Vitest and
`node:assert/strict`, whose event store, read store and event delivery run as containers.

## Tiers

- The fast suite (unit and regression tiers) uses no real database.
- Use a dedicated integration config to drive real HTTP and database connections inside a throwaway full stack.
  Remove the project and volumes on exit to isolate dev data. Publish no host ports so dev and test stacks can coexist.
- The quality check is lint, typecheck, build and the fast suite under the coverage gate.

## Writing a test

- Use Vitest's `describe`/`test`, not a custom runner, and assert with `node:assert/strict`.
- Assert an outcome against its whole expected value with `deepEqual`. Never stringify a typed value to search it: the
  pattern matches anywhere in the text and depends on key order.
- Call auth guards and handlers directly, as functions. A guard is a pure function of the caller.
- Unwrap a handler's `Future` with the shared pair of helpers, one for the resolved value and one for the rejection,
  so every test unwraps the same way.
- Test the endpoint registration mechanism once, on a fixture API with one command and one query. The typed
  implementation map already checks the real registry, and a test that copies it is one more list every new endpoint
  must update.

## Memory twins

Each dependency has an in-memory twin.

- The memory event database implements the event store's database over an array and wires its own store transaction,
  so commands emit and read through the real event-sourcing code and only persistence is replaced. Use a fresh one per
  test, shared by every handler call in that test.
- Credential-store twins (sessions, one-time codes) are plain maps with no hashing, attempt limit or expiry. Those
  rules are tested against the real stores, in the integration suite or their own unit tests.
- A twin keeps its state in the interface's own types, never in a flag beside a status
  ([types](../types.md#impossible-combinations)). To reach a branch the real store reaches through time or key
  rotation, a test sets that state directly; expiry that the interface reports as absence is reached by deleting the
  record.
- A twin whose real store emits events records the same events, so query tests read the stream.
- An outside service is simulated by a shared stub at its seam (`fetch` for an HTTP provider), and each seam is tested
  on its own.

## Caller fixtures

- One shared fixture per auth guard holds the request context a handler receives once that guard allowed it. Its proof
  is exactly the guard's success value ([auth](auth.md)), so tests spread the fixture unchanged and never build a proof
  by hand.
- The signed-in fixture holds a live session: opened for the test user in the memory session store and carrying its
  token. The request pipeline builds a signed-in caller only from a token, so a session without one lets sign-out and
  session-list tests pass on a state production never reaches.
- The command fixture adds the stores a command handler receives. A public command, such as sign-in, spreads the
  anonymous fixture.

## Handler rejections

Call the handler with the memory twins, unwrap the rejection, and assert the whole rejected response and that nothing
was emitted.

The HTTP adapters are tested once, one layer up: a decode failure answers 400, a guard denial 401, and a handler
rejection's status and body reach the response verbatim.

For an owner-scoped command, try a different authenticated user and a missing aggregate. Expect the
same refusal and no new events. Then check that the owner succeeds and a repeat emits nothing.

## Atomic writes

In the integration suite, fail the event append after a sealed-secret deletion. Read both stores from
a fresh transaction and assert the row remains and the stream is unchanged. Verify a successful retry
removes the row and appends exactly one secret-free event.

## Stream handlers

A stream handler sends progress through its emit callback and settles its `Future` with the terminal event. Call it
with an emit that records, fork it, and assert the recorded events and the settled value, covering both terminal
events (`done`, `failed`) and the abort path. Drive the socket layer with a real WebSocket client against the mounted
sockets, or call the socket handler with a fake peer.

## Projections and queries

- Unit-test a projection handler on a memory event store and a memory read store, covering every branch of the rebuild
  rule in [consumers](consumers.md#per-aggregate-read-models-rebuild-from-the-stream): skip, rebuild a missing, older
  or undecodable document, and retry.
- The integration suite drives it through real event delivery: matching versions, redelivery, delivery credentials,
  recovery, and pause and resume.
- Test a query over a stand-in read model: ordering, every state, each consistency level, and a version floor the event
  store does not reach ([queries](queries.md)). The integration suite pauses event delivery and drives the same cases
  through the API.
- The shared projection route has its own tests, with a stand-in projection that accepts one event. Pass its
  `project` as a lazy `Future` that records whether it ran, so a test sees when the route skipped it.

## Reactions

Drive a reaction through the reaction boundary with a recording queue and a transactional receipt fixture. Check the
first enqueue, a duplicate, a superseded decision, and a failed enqueue followed by redelivery. A failed transaction
rolls back its receipt.

For [external effects](consumers.md#external-effects), interrupt the worker after the provider accepts
the request and before local completion. With provider deduplication, assert two attempts reuse one
key and produce one effect. Without it, exercise the chosen duplicate or reconciliation policy.

## Evals

Model evals run on the eval platform. A case is a row of plain data: the input, and what the answer must do as values
of a closed union of checks, judged by one function with a case per variant. Add a check variant, and its case in that
function, only when none fits. Code that never calls a model is not an eval: unit-test it.

## Coverage gate

The coverage gate covers a listed set of critical sources, not the whole tree: security code (auth, users, crypto,
CORS, external sign-in), the shared command, query, projection and delivery boundaries, event sourcing, database
access, and `@lib/id`, which derives every persisted stream id. A change to a listed file needs unit tests that reach
lines 80, statements 80, functions 80 and branches 70. A new domain joins the list when its logic is as load-bearing
as auth. Each reaction controller joins it, because a reaction's effect is never replayed, so no rebuild repairs a
wrong one. Coverage over every source and mutation testing are informational, outside the gate.

## Bug fixes

A bug fix ships with a regression test that fails before the fix. Reproduce the failure in the regression tier first,
keep its fixture isolated, share reusable setup through the shared test support, then run the regression tier and the
quality check.

## Before a pull request

Run the quality check before opening a pull request that changes the server, and the integration suite when a change
touches event store, read store or event delivery behavior.
