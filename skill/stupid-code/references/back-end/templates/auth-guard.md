# Template: auth guards

Read [templates](index.md) first.

## Auth guards

Implement [caller, guards and proofs](../auth.md#guards) in `common/auth/policy.ts`.

```ts
/*
Endpoint guards. A guard reads only the caller and returns the proof its handler receives, or why it denies.
*/

export { type Caller, type SignedIn, type Denied, type Guard, type ProofOf, Auth };

import { type UserActor } from "@lib/actor";
import { type Failure, failure } from "@lib/error";
import { type Id } from "@lib/id";
import { type Result, Success, Failure as Failed } from "@lib/result";

type SignedIn = { readonly type: "signedIn"; readonly actor: UserActor; readonly session: Id<"Session"> };
type Caller = { readonly type: "anonymous" } | SignedIn;

type Denied = Failure<"unauthenticated">;
type Guard<Proof> = (caller: Caller) => Result<Denied, Proof>;
type ProofOf<G> = G extends Guard<infer Proof> ? Proof : never;

const publicAccess = (): Guard<{ readonly caller: Caller }> => caller => Success({ caller });

const authenticated = (): Guard<SignedIn> => caller =>
  caller.type === "signedIn" ? Success(caller) : Failed(failure("unauthenticated"));

const Auth = { public: publicAccess, authenticated };
```

`common/auth/guardRequest.ts` runs the pipeline ([auth](../auth.md#one-guard-pipeline)). Every command, query and stream
request goes through it, and no handler is called around it.

```ts
/*
Resolves the caller from the Bearer header and runs the endpoint's guard. A missing, malformed or unknown token is an
anonymous caller. A failed renewal is logged and the request goes on.
*/

export { type Sessions, guardRequest };

import { Future } from "@lib/future";
import { type Id } from "@lib/id";
import { type Maybe, Nothing, fromOptional } from "@lib/maybe";
import { type Caller, type Denied, type Guard, type SignedIn } from "@be/common/auth/policy";

type Sessions = {
  find: (token: string) => Future<StoreFailure, Maybe<SignedIn>>;
  renewIfDue: (session: Id<"Session">) => Future<StoreFailure, null>;
};

const anonymous: Caller = { type: "anonymous" };

const denials: Record<Denied["type"], { status: 401 | 403; message: string }> = {
  unauthenticated: { status: 401, message: "Sign in to continue." },
};

const guardRequest = <Proof>(
  authorization: string | undefined,
  sessions: Sessions,
  guard: Guard<Proof>,
): Future<Response, Proof> =>
  bearerToken(authorization)
    .maybe(Future.resolve<StoreFailure, Maybe<SignedIn>>(Nothing()), sessions.find)
    .mapRej(serverError("session lookup"))
    .chain(found => found.maybe(Future.resolve<Response, Caller>(anonymous), caller => renewed(sessions, caller)))
    .chain(caller => Future.fromResult(guard(caller)).mapRej(deniedReply));

const bearerToken = (header: string | undefined): Maybe<string> =>
  fromOptional(/^Bearer ([A-Za-z0-9_-]+)$/.exec(header ?? "")?.[1]);

const renewed = (sessions: Sessions, caller: SignedIn): Future<Response, Caller> =>
  sessions
    .renewIfDue(caller.session)
    .chainRej(error => Future.resolve(log.warn("session renewal", error)))
    .map(() => caller);

const deniedReply = (denied: Denied): Response =>
  json({
    status: denials[denied.type].status,
    content: { error: { message: denials[denied.type].message, details: denied } },
  });
```

The first privileged endpoint adds these together, in one change ([auth](../auth.md#privileges)): the privilege type,
the role mapping, `privileges` on `SignedIn`, the `forbidden` denial and its 403, and the guards below. `anyOf` comes
only with the second privilege. Its proof is a union the handler narrows.

```ts
type Privilege = "manageUsers";
const privilegesOf: Record<Role, readonly Privilege[]> = { admin: ["manageUsers"], member: [] };

type Denied = Failure<"unauthenticated"> | Failure<"forbidden">; // denials gains `forbidden: { status: 403, … }`
type Privileged<P extends Privilege> = SignedIn & { readonly privilege: P };

const privileged =
  <P extends Privilege>(privilege: P): Guard<Privileged<P>> =>
  caller =>
    authenticated()(caller).chain(signedIn =>
      signedIn.privileges.includes(privilege) ? Success({ ...signedIn, privilege }) : Failed(failure("forbidden")),
    );

const anyOf =
  <Proofs extends unknown[]>(...guards: { [K in keyof Proofs]: Guard<Proofs[K]> }): Guard<Proofs[number]> =>
  caller =>
    guards.reduce<Result<Denied, Proofs[number]>>(
      (tried, guard) =>
        tried.either(
          () => guard(caller),
          () => tried,
        ), // first allow wins, else the last denial
      Failed(failure("forbidden")),
    );

const Auth = { public: publicAccess, authenticated, privileged, anyOf };
```
