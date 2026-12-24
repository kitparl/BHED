# Architecture · one small VPS

## Deployment shape

One multi-stage image. One unprivileged Node 24 process serves the compiled React/Vite PWA, Fastify JSON API and a WebSocket path, backed by one private PostgreSQL 17 instance for BHED. Caddy on the host terminates HTTPS. One origin, no CORS requirement. No Redis, Kafka, hosted AI, proprietary SDK or Kubernetes. Do not change the running LifeOS stack. Keep the first deployment within the headroom actually measured on the shared 2 vCPU, 4 GB host. Avoid building on a busy VPS if measurements show memory pressure.

## Package ownership

| Boundary | Owns | May depend on |
|---|---|---|
| packages/engine | Pure transitions, typed events, replay, rule traces, projections, fixed random seeds | TypeScript and small pure utilities only |
| packages/contracts | Runtime request/response schemas, error codes and event envelopes | Shared validation library |
| packages/content | Versioned definitions, author data, public projection and manifest | Engine types, contracts |
| packages/solver | Witness search, equivalence, budget proof and daily candidate filtering | Engine and private content, excluded from web bundles |
| packages/i18n | Typed keys, parameters, locale formatting and parity tests | Contracts and string resources |
| packages/ui | Accessible input primitives, focus, motion tokens, scene components | React, tokens, i18n, view models |
| apps/web | Routes, game controller, UI adapters, IndexedDB, network and service worker | Engine, contracts, public content, ui, i18n |
| apps/server | Auth, game sessions, scoring, rooms, exports, migrations, repositories, static hosting | Engine, contracts, solver, content and SQL driver |
| tools | CI checks, fixtures, release reports and local data generation | Public package exports, never imported by runtime |

Use narrow public entry points and automated import boundary checks. Keep PostgreSQL, clocks, rendering and network outside domain logic. Separate content data from mechanics. Keep UI-only hover and pointer state local. Avoid an abstraction for each puzzle. Extract once repeated semantics are understood. Share a timeline, selection model, undo reducer, view projection, rule inspector, hint drawer and scene chrome. Prefer composition over inheritance. Avoid a giant universal JSON interpreter.

## Core contract

```ts
type Step<S, E> = Readonly<{ state: S, events: readonly E[] }>
interface Puzzle<S, A, C, E, V> {
  initial(config: C, seed: string): S
  legal(state: S, action: A): boolean
  step(state: S, action: A): Step<S, E>
  inspect(state: S): V
  outcome(state: S): 'open' | 'miss' | 'clear'
}
```

Create one typed registry by mechanic ID and engine version. Pair each entry with separate runtime validators, public projection, renderer, input bindings, solver and test cases. Use an exhaustive discriminated union and never cast untrusted JSON to a domain type. Inspect returns semantic keys and values, never markup. Inject clocks and randomness. No reading time during replay. Keep ordering stable across browsers. Use exact integer math for fractions and currency. Never serialize functions in content. Keep event schemas versioned and immutable.

## Example trace

A tile press dispatches DraftPick. The local controller immediately projects new ghost destinations, updates accessible output, and saves a user-scoped draft. A Split freezes selections and creates an attempt ID. The server loads the pinned board, replays validated actions, computes the result, updates attempts, account state, ledger and stats in one transaction. The response carries semantic trace events, revision and grants. Animate from events independently. A retry reuses the same operation ID until acknowledged. On a conflict return both revision numbers and offer reload or a local practice copy.

## Authoring and design discipline

Use strict TypeScript, noImplicitReturns, noUncheckedIndexedAccess, exactOptionalPropertyTypes, lint for floating promises and exhaustive switches. Prefer named functions and semantic files near their feature. Use a single source for tokens, settings, navigation and locale keys. Apply DRY to behavior and schemas, not incidental similar markup. Add comments for invariants, algorithm complexity and tradeoffs. Document significant decisions. Keep repository, transport and presentation dependencies injectable at boundaries. Prefer established accessible components and narrowly scoped dependencies with licenses. No unreviewed generated code, dynamic eval, remote runtime scripts or global mutable account state.
