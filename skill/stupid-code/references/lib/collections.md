# Shared library: collections

## Collections

- `List<T>` from `@lib/list` is an immutable sequence for code that prepends often: `List.cons(item, list)` is constant
  time. Build with `cons` and one `.reverse()`, or `List.from(array)`; appending in a loop is quadratic. `.head()`
  returns a `Maybe`.
- `TreeMap` from `@lib/tree-map` when iteration must follow key order. Its comparator returns a negative number, zero
  or a positive number. `stringMap<T>()` takes string keys, `TreeMap.new_<Id<"User">, T>()` keys with `.compare()`.
- `TreeMap` is mutable: `.set`, `.remove` and `.setEntries` change the receiver, so never share one across state
  snapshots; use `ImmutableTreeMap`, whose updates return a new map. On both, `unionWith`, `difference` and
  `intersectionWith` return a new map and leave the receiver alone: keep the result.
- `.has(key)` is O(log n), so never `.values().includes()`. `.get(key)` returns a `Maybe`.
