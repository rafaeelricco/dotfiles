# Agent tracing

Assumes: server-side agents whose model-call library takes tracer callbacks and, like the hosted trace service's SDK,
can also trace by itself from an environment switch; the trace vendor ships agent skills for its SDK and CLI.

Load one matching vendor skill at a time for SDK or CLI usage. Use its TypeScript examples with the server’s installed
SDK version and follow this skill’s code conventions.

## Setup

- Tracing is an optional integration ([services](services.md#integrations)): a `Maybe` of the masked client and the
  destination. The destination is parsed with the rest of the [environment](services.md#environment) into the SDK's
  own validated type and passed to the tracer in code, so no variable the SDK reads itself can redirect tracing or
  silently stop it.
- Every model call takes the masked tracer from that value, and none on `Nothing`. Keep the libraries' own tracing
  switch in the environment off: with it on, they add an unmasked default tracer to any call without one; with it off,
  a forgotten tracer only loses the trace.
- At shutdown, one flush awaits pending tracer callbacks, then the client's queued batches, because the libraries' own
  flush drains only their default client.
- Tracing never changes what a run can do: the mask, not a smaller run, keeps private data out.

## Privacy

- Before upload, the mask replaces tool results, private prompt blocks, user content in tool-call arguments and inline
  images with a placeholder. The run tree, tool names, other arguments, model text, token usage and errors stay
  visible, so a trace still shows what happened. Streamed token events bypass the mask.
- Delimited prompt blocks are named from a closed set. An exhaustive table marks each name private or traced, so a new
  name does not compile until classified; an opt-in list would upload a new name, or a typo, in clear
  ([functions](../functions.md#default-swallows-new-states)). The mask builds its pattern from the private entries,
  and one helper writes every block's tags, so they always match it.
- A verbose mode that prints raw prompts bypasses the mask: use it only for local debugging.
- Ask before copying trace content into a dataset, file or commit: traces keep the user content the mask leaves
  visible.

## Runs and evaluations

- Name each traced run by its agent or step. Where a reader must link a product run to its trace, add the product's
  own run id as metadata. Add no label that is the same on every run in the destination: it filters nothing.
- Agent evaluations: [testing](testing.md#evals).
