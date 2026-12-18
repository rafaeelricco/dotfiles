# Shared library: async

## RemoteData

One `RemoteData<E, T>` from `@lib/remote-data`, never loading and error flags, holds a read or write with a request
lifecycle: `NotAsked()` before it runs, `Loading()` while it runs, then `Failed(error)` or `Ready(value)`. A successful
empty list is `Ready([])`. `.map` and `.chain` act on `Ready` and keep the other states; `.chain` takes a function that
returns a `RemoteData`. Rendering it: [pages](../front-end/pages.md#render).

## Future

`Future<E, T>` from `@lib/future` is lazy, cancellable async work. Nothing runs until `.fork(onError, onSuccess)`, which
returns a `Cancel`.

- `Future.create`'s body returns its cleanup when the work can stop; `Future.createUncancellable` is for work that
  can't.
- `Future.attemptP(() => op())` lifts a promise producer and can't cancel it: the promise keeps running. It is typed
  `Future<Error, T>` but rejects with whatever the promise rejected with, so `.mapRej` it when that can be something
  other than an `Error` (`describe` for text). Pass the producer as is, never an `async` wrapper that only awaits it.
- `Future.resolve(value)` and `Future.reject(error)` lift a plain value, and `Future.fromResult(result)` lifts a
  `Result`.
- Compose with `.map`, and `.chain` for a step that depends on the last; `.mapRej` translates a rejection,
  `.bimap(onError, onSuccess)` does both, and `.chainRej` recovers with a new `Future`.
- Independent work runs together: `Future.concurrently({ … })` into one named object, `Future.mapConcurrently(fn, items)`
  over a list with no concurrency limit, `Future.parallel(limit, futures)` with one. `Future.race` with a rejecting
  timer makes a timeout, and `Future.bracket(acquire, release, use)` releases a resource after success, failure or
  cancellation.
- Fork at the owner of the work's lifetime and keep the cancel where a newer run or a cleanup can call it, so a late
  result never lands after its owner ended or replaced it. The app's owners:
  [app architecture](../front-end/architecture.md#architecture).
- At a promise boundary, `.promise((failure) => failure)` keeps the typed rejection.
