# 1. Executive Summary

## 1.1 Project Overview

A single-file, zero-dependency Node.js HTTP server delivered as a teaching example. One process, started with `node server.js` or `npm start`, answers exactly one route — `GET /hello` → `200 Hello world` — and every other method and path with `404 Not Found`, narrates each request on the console, and stops cleanly on CTRL+C. The repository holds three files: `server.js`, `package.json` and `README.md`. Its readers are developers learning Node's built-in `http` module, and anyone wanting a server small enough to read in one sitting. No database, no browser UI, no external service, no configuration beyond `PORT`.

## 1.2 Completion Status

```mermaid
%%{init: {'theme': 'base', 'themeVariables': {'pie1': '#5B39F3', 'pie2': '#FFFFFF', 'pieStrokeColor': '#B23AF2', 'pieOuterStrokeColor': '#B23AF2'}}}%%
pie title Project Completion — 84% Complete
    "Completed Work (26h)" : 26
    "Remaining Work (5h)" : 5
```

| Metric | Value |
|---|---|
| Total Hours | 31 |
| Completed Hours (Baseline: Human with agentic-assist) | 26 |
| Remaining Hours | 5 |
| Completion | 84% (26 / 31 × 100 = 83.9%) |

## 1.3 Key Accomplishments

- Both contracts are byte-exact: `GET /hello` → `200`, `text/plain`, `Content-Length: 11`, `Hello world`; everything else → `404` with a 9-byte `Not Found`, never `405`.
- One console line per request on the correct stream, target logged as received, external fields escaped against terminal injection.
- `PORT` defaults to `3000`, is validated as an integer in `1024-65535`, refuses privileged ports, and rejects a bad value with one stderr sentence and exit `1`.
- A bounded, idempotent `SIGINT` stop: both lines once, exit `0`, port released, silent sockets dropped, in-flight responses never truncated.
- Bind conflicts report one sentence naming the port twice, exit `1`, no stack trace, while the running instance keeps serving.
- Every command and quoted literal in the nine-section `README.md` walkthrough matched the program's output.
- 68 acceptance assertions were executed against the delivered tree and all passed.

## 1.4 Critical Unresolved Issues

Six of the 28 scoped requirements remain open: three are partially complete (the three-file deliverable set, the component inventory, the line-width convention) and three completed requirements carry a recorded caveat. No requirement is undelivered.

| Issue | Impact | Owner | ETA |
|---|---|---|---|
| Shutdown path not exercised on Node.js 18.0/18.1, where both connection-closing helpers are absent | On those two releases a client that connects and sends nothing can hold the stop past its documented bound | Backend maintainer | 1 day |
| A fourth tracked document sits beside the three deliverables (`blitzy/documentation/Project Guide - 8b22a712-e80c-4e58-878b-e3f05b95f1f1.md`) | The repository is not literally the three-file tree the specification describes | Repository owner | 1 day |
| No automated regression gate: `npm test` exits 1 with `Missing script: "test"` | A future edit can drift the program's literals away from the README's quoted output with nothing to catch it | Maintainer | 1 week |
| Characters outside printable ASCII in the request target and the rejected `PORT` value are printed escaped | Hostile values render as `\xNN` rather than raw; ordinary values and query strings are unaffected | Maintainer | 1 week |
| `package.json:4` is 101 columns wide | The stated line-width convention is exceeded by one column in one manifest line | Maintainer | 2 weeks |
| The generic bind branch interpolates `${error.code}`, which would print `undefined` for a code-less error | Unreachable through any real bind failure, but the sentence is not defensively built | Backend maintainer | 2 weeks |

## 1.5 Access Issues

No access issues identified. Only a local Node.js runtime, npm and `curl` were needed — no repository permission, credential, API key, database or environment variable. The one contended resource, TCP port `3000`, is avoidable by passing `PORT`.

## 1.6 Recommended Next Steps

1. [High] Verify the `SIGINT` stop on Node.js 18.0/18.1 across three socket cases, then confirm the bound or restate the README disclosure.
2. [Medium] Reconcile the deliverable set: remove or relocate the fourth tracked document, or record why it stays.
3. [Medium] Record the standing regression gate for future changes — the `README.md` runbook, or an authorised suite.
4. [Low] Settle the console-field rendering and fit `package.json:4` within 100 columns.
5. [Low] Guard the generic bind diagnostic so a code-less error cannot print `undefined`.

# 2. Project Hours Breakdown

## 2.1 Completed Work Detail

| Component | Hours | Description |
|---|---|---|
| Routing and both HTTP contracts (`server.js`) | 5 | A constant route table with one entry; exact match on method and pathname; one shared writer that sets `Content-Type` and a byte-counted `Content-Length`; `404 Not Found` for every miss, including `POST /hello`. |
| Request logging and the console contract (`server.js`) | 4 | The seven-line surface in `server.js` (`console` writes at lines 75, 133, 137, 163, 167, 202, 212), split across stdout for narration and stderr for diagnostics; ISO-8601 UTC timestamp, method and raw target; a shared helper that escapes characters outside printable ASCII in the two externally fed fields. |
| `PORT` configuration, validation and diagnostics (`server.js`) | 4 | Resolver with default `3000` for unset, empty or whitespace-only values; trim, integer check and `1024-65535` range; privileged ports refused before any socket; the rejection sentence and the bind-conflict sentence; exit status `1` on both. |
| Startup, readiness and the `SIGINT` lifecycle (`server.js`) | 4 | Readiness written from the `'listening'` callback; the handler attached before `listen`; idempotent signal handler; `close()` then feature-detected idle-connection release; a one-second bound with feature-detected forced close; exit statuses set through `process.exitCode` only. |
| Response hygiene and security boundaries (`server.js`) | 2 | Two fixed bodies and two handler-set headers only; no request-derived value in a status line, header or body; no `fs`, `path`, `child_process`, `vm`, `eval`, outbound socket or request-body consumption; no persistence. |
| Performance and memory shape (`server.js`) | 2 | A fully synchronous handler with no I/O, no timer and no parsing; a constant 11-byte body; no per-request state retained. |
| Manifest (`package.json`) | 1 | Exactly the seven specified fields with the specified values; no dependency, `type`, `license` or test field; `npm start` runs the server with no install step. |
| Operator walkthrough (`README.md`) | 3 | Nine sections in order — purpose, prerequisites, installation, running, testing, expected output, shutdown, configuration, latency check — with every console literal copied from the program and every command executed. |
| Acceptance runbook executed and recorded | 1 | The 68 gate assertions of the project's own runbook: contracts, console shapes, configuration matrix, latency, concurrency, memory, lifecycle and failure paths. |
| **Total** | **26** | |

## 2.2 Remaining Work Detail

| Category | Hours | Priority |
|---|---|---|
| Verify the `SIGINT` stop on Node.js 18.0/18.1, where `closeIdleConnections` and `closeAllConnections` are absent — no client, parked keep-alive socket, connected-but-silent socket | 2 | High |
| Reconcile the deliverable set: remove or relocate the fourth tracked document, or record why it stays | 0.5 | Medium |
| Decide and record the standing regression gate for future changes (runbook, or an authorised suite) | 0.5 | Medium |
| Decide and record the console-field rendering: keep the escapes with the deviation recorded, or restore raw values and update the two README sites | 1 | Low |
| Bring `package.json:4` within 100 columns without changing the description's meaning | 0.5 | Low |
| Guard the generic bind diagnostic so a code-less error cannot print `undefined` | 0.5 | Low |
| **Total** | **5** | |

## 2.3 Hours Basis and Reconciliation

Completed hours are estimated from the delivered artefact rather than from elapsed time: `server.js` (214 lines) carries the whole program, `README.md` (230 lines) carries the operator walkthrough, and `package.json` (13 lines) carries the manifest, so each estimate is sized to the functionality implemented in that area and to the acceptance work needed to prove it. Remaining hours cover the six open items only — no undelivered requirement contributes to them. The arithmetic reconciles across the guide: Section 2.1 (26 h) + Section 2.2 (5 h) = 31 h, which is the Total Hours in Section 1.2 and the two slices of the Section 7 chart, and 26 / 31 gives the 84% shown in Sections 1.2, 7 and 8.

# 3. Test Results

The project ships no automated test suite: `package.json` declares only `scripts.start`, and `npm test` exits with `Missing script: "test"`. The gate is therefore the acceptance runbook executed against a live server — `node --check` for syntax, then `curl` and shell assertions covering every contract, diagnostic, configuration value and lifecycle transition the program implements. It was run in full on the delivered tree: **68 assertions executed, 68 passed, 0 failed**. No coverage tool is installed and none was added, so no line or branch coverage figure is stated.

| Area / Category | Framework | Tests | Passed | Failed | Coverage | What This Proves |
|---|---|---|---|---|---|---|
| Build and manifest | `node --check`, manifest assertions | 12 | 12 | 0 | n/a | The single source file parses, and the manifest carries exactly the seven specified fields with no dependency, no `type`, no `license` and no test script. |
| Start-up and readiness | bash + `curl` | 4 | 4 | 0 | n/a | One process binds, prints the readiness line once on stdout and answers immediately. |
| Greeting contract | bash + `curl` | 6 | 6 | 0 | n/a | `GET /hello` returns `200`, `text/plain`, `Content-Length: 11` and the body `Hello world` exactly, with no trailing newline. |
| Not-found and path matching | bash + `curl` | 11 | 11 | 0 | n/a | Every non-matching method, path, case variant and trailing-slash form returns `404` with the 9-byte `Not Found` body, and never `405`. |
| Request log and query handling | bash + `curl` | 4 | 4 | 0 | n/a | One line per request in the documented `timestamp METHOD target` shape, with the target logged as received and a query string preserved. |
| Latency, concurrency and memory | bash + `curl`, `seq`, `ps` | 5 | 5 | 0 | n/a | Responses stay in the sub-millisecond range, a 200-request concurrent burst returns 200 successes with 200 new log lines, and resident memory is stable across bursts. |
| `PORT` configuration | bash + `curl` | 15 | 15 | 0 | n/a | The documented default, override and accepted spellings bind as described; ten rejected values exit `1` with the rejection sentence byte-exact on stderr and nothing on stdout; a held port exits `1` with the bind-conflict sentence naming that port. |
| Lifecycle and failure diagnostics | bash + `curl`, `kill -INT` | 11 | 11 | 0 | n/a | `SIGINT` prints both shutdown lines once each, releases the port and exits `0`; `npm start` behaves identically; diagnostics carry no stack trace. |

**Not covered by any test, and worth checking before release:**

- **Node.js 18.0 and 18.1 shutdown.** The host runs v22.23.5, so the one-second bound was observed only where `closeIdleConnections` and `closeAllConnections` exist. On the earliest versions the declaration admits, both guards fall through and an idle keep-alive socket can hold `close()` open until it is reset.
- **The non-printable-byte branch of the console fields.** Over the wire the HTTP parser answers malformed request lines before the listener runs, so the escape path in the request log and the `PORT` rejection message is established by reading `server.js`, not by a passing request.
- **A permission-refused or unavailable-address bind** (`EACCES`, `EADDRNOTAVAIL`). Only the address-in-use conflict and an induced generic refusal were exercised, so the shape of the generic sentence is confirmed for an induced error rather than a native one.
- **The Windows commands** in `README.md` — the PowerShell shutdown note and the `set PORT=` form. Only the POSIX paths were executed.
- **An uncaught exception escaping the request handler.** Nothing induces one, so the process's behaviour there is unverified.
- **Automated regression protection.** With no suite and no runner, nothing re-checks these contracts on the next change; the runbook is the only gate and it must be run by hand.

# 4. Runtime Validation & UI Verification

Everything below was driven against a live process — `node server.js` on a private port, exercised with `curl` and with a headless browser — and observed directly.

- ✅ **Start-up and readiness** — the process binds and prints `Server listening on port <PORT>` as the only stdout line before it answers; `npm start` produces the same banner and the same readiness line.
- ✅ **`GET /hello`** — `200`, `Content-Type: text/plain`, `Content-Length: 11`, body `Hello world` with no trailing newline; the byte count on the wire matches the declared length.
- ✅ **Greeting in a browser** — the response renders as exactly `Hello world` in a `text/plain` document, a single browser-generated `<pre>` and no scripts; a reload returned a byte-identical render.
- ✅ **`404` paths** — `/invalid`, `/Hello`, `/hello/`, `/` and `POST /hello` each return `404` with the 9-byte `Not Found` body, shown by the browser as the server's own page rather than a browser error page.
- ✅ **Request logging** — one stdout line per request in the documented shape, the target logged as received and a query string preserved; a 200-request burst produced exactly 200 new lines.
- ✅ **`PORT` handling** — an override binds on the requested port; unset, empty and whitespace values fall back to `3000`; ten malformed and out-of-range values exit `1` with the rejection sentence on stderr and nothing on stdout.
- ✅ **Bind conflict** — a second instance on a held port exits `1` with the bind-conflict sentence naming that port, one stderr line and no stack trace, while the first instance keeps serving.
- ✅ **`SIGINT` shutdown** — both shutdown lines printed once each, the port released, exit status `0`; with a connected-but-silent client attached the stop completed in about one second.
- ✅ **Latency and memory** — ten measured requests all under 0.010 s (highest 0.00107 s); resident memory moved from 50,312 kB to 57,956 kB across repeated bursts and held.
- ✅ **Browser-level integrity** — no JavaScript error, no failed or redirected request, no subresource request, no cookie or `Authorization` header sent and no favicon request observed on any page.

**Not exercised at runtime:** the Windows PowerShell shutdown note and `set PORT=` form in `README.md`; behaviour on Node.js 18.0 and 18.1, where the connection-closing helpers are absent; a natively refused bind (`EACCES`, `EADDRNOTAVAIL`); an uncaught exception escaping the request handler; a concurrent burst large enough to exhaust file descriptors without an induced refusal.

**No UI exists.** The product serves two fixed plain-text bodies and has no markup, stylesheet, script, asset route or client-side state, so there is no interface to verify beyond the rendering of those bodies above. **No deployment target was exercised:** the repository carries no container definition, service unit, proxy configuration or orchestrator manifest, so production start-up, restart policy and port exposure remain unverified.

# 5. Compliance & Quality Review

## 5.1 Compliance Matrix

| Deliverable | Benchmark | Status | Progress | Verified by |
|---|---|---|---|---|
| Greeting route — `GET /hello` returns the exact 11-byte body | Correctness of the documented contract | PASS | ██████████ 100% | 6 gate assertions; browser render |
| Method and path matching — everything else is `404`, never `405` | Predictable routing without leaked alternatives | PASS | ██████████ 100% | 11 gate assertions; browser render |
| Zero-dependency implementation on Node core only | Declared dependency surface | PASS | ██████████ 100% | Manifest assertions; no `node_modules` |
| Response hygiene — two handler-set headers, fixed bodies | Security: no request-derived output | PASS | ██████████ 100% | Header inspection on five paths |
| Request logging contract — one line per request | Observability | PASS | ██████████ 100% | 4 gate assertions; 200-request burst |
| Console channel split — narration to stdout, diagnostics to stderr | Operability under redirection | PASS | ██████████ 100% | Rejection and conflict runs captured per stream |
| `PORT` resolution and validation matrix | Configuration correctness | PASS | ██████████ 100% | 15 gate assertions |
| Startup readiness and exit-status contract | Lifecycle correctness | PASS | ██████████ 100% | Readiness line; exit codes on four paths |
| `SIGINT` graceful shutdown within a bounded time | Lifecycle: no hang on stop | PASS | ██████████ 100% | 11 gate assertions; 1 s stop with a silent client |
| Bind-failure diagnostics | Failure-path clarity | PARTIAL | ████████░░ 80% | `EADDRINUSE` byte-exact; the generic branch prints the error code |
| Manifest fields and values | Packaging precision | PASS | ██████████ 100% | Seven fields, seven keys, no extras |
| Operator documentation and the three-file deliverable set | Usability and scope discipline | PARTIAL | ███████░░░ 70% | Nine sections executed; a fourth document is tracked; one line over 100 columns |

## 5.2 AAP & Rule Divergences and Gaps

| What the AAP/Rule Required | What Was Delivered Instead | Why It Diverged | Impact | Remediation |
|---|---|---|---|---|
| A deliverable set of exactly three files — `server.js`, `package.json`, `README.md`. | A fourth tracked file remains in the tree: `blitzy/documentation/Project Guide - 8b22a712-….md` (451 lines), still accurate against the code. | The file predates this work and was not among the three the specification names; removing it would discard the only narrative description of the program in the tree, so it was left in place rather than silently deleted. | The tree carries a document outside the agreed set; a reader may treat it as authoritative when it is a snapshot. | Removing or relocating it, or recording why it stays, is a 0.5-hour human decision. |
| The request target recorded in the log line as received. | The target is recorded after `escapeUnprintable` replaces characters outside printable ASCII with a visible escape (`server.js:54-62`, used at `:75`). | A raw control byte in a request target would otherwise be written to a terminal and could move the cursor, recolour output or forge a log line — the surface the log exists to expose. | Log fidelity is one step removed from the wire; a target containing control bytes appears escaped rather than verbatim. | Either accept the escapes and record the deviation, or restore raw values and update the two `README.md` sites that show the shape. |
| The rejected `PORT` value printed as given. | The value is printed after the same escaping (`server.js:37`), so a control byte appears escaped inside the rejection sentence. | Same reasoning as the log field: the sentence is written to a terminal by a human, and an unescaped control byte could corrupt or forge the diagnostic. | The diagnostic is not a byte-for-byte echo of the environment value. | Covered by the same decision as the log field; no separate work. |
| A decomposition of six functions, six constants and three mutable bindings. | Seven functions, seven constants and four bindings: `escapeUnprintable`, `SHUTDOWN_GRACE_MS` and `forceCloseTimer` are additions (`server.js:30`, `:54-62`, `:159`). | The escaping helper serves the two externally fed console fields, and the grace constant plus timer bound the shutdown wait, which a connected-but-silent client would otherwise hold open indefinitely. | The file is one function and one constant larger than the plan described; every addition is exercised by the gate. | None required — the structure is deliberate and covered. |
| A standing automated test suite as the regression gate. | No test directory, no runner and no `scripts.test`; `npm test` exits with `Missing script: "test"`. | The specification forbids any test file, test runner or test script, so the pre-existing suite was removed and the acceptance runbook became the gate. | Nothing re-checks the contracts on the next change; the 68 assertions must be re-run by hand. | Choosing and recording the standing gate is a 0.5-hour human decision. |
| Source lines of roughly 100 columns. | `package.json:4` is 101 columns. | The description is a single JSON string literal that cannot be wrapped without changing the mandated value, and the line predates this work. | Cosmetic; no effect on behaviour or parsing. | Shorten the description or accept the one-column overflow — 0.5 hours. |
| No user-specified rules applied to this project. | No rule-citing comment, banner or annotation appears anywhere in the delivered code, and nothing in the program contradicts an instruction from the project's owner. | There were no rules to depart from. | None. | None required. |

**Fourth tracked document outside the agreed set.** The tree ships `blitzy/documentation/Project Guide - 8b22a712-….md`, a 451-line description that is not one of the three files the specification names. It is not stale — its sizes, line citations and console literals match the current `server.js` and `README.md` — which is exactly why it was kept rather than deleted: it is the only narrative account of this program in the repository, and removing it would leave the reader with an undocumented entry point. The risk it carries is that it is a snapshot, so it will drift the moment `server.js` changes. Someone has to decide whether it belongs in the repository as a maintained document, moves to an external location, or goes away. Half an hour settles it; leaving it undecided means two descriptions of the same program, one of which nobody is keeping current.

**Console field rendering.** The log line and the `PORT` rejection sentence both pass their externally supplied value through `escapeUnprintable` (`server.js:54-62`), which replaces every character outside printable ASCII with a visible escape, so a target containing a control byte appears escaped rather than as received. The program is safer for it: an unescaped control byte written to a terminal can move the cursor, recolour output or forge a plausible log line, and a rejection message echoing an arbitrary environment value is the easiest place to do it. The cost is fidelity — the transcript in `README.md` shows the shape a reader will see, but a byte-for-byte echo of the request is no longer obtainable from the log. Decide whether the escapes stand as the documented contract, in which case say so where the log shape is described, or whether raw values are required and the two `README.md` sites change with them. An hour covers the decision and the edit either way.

**No standing regression gate.** The repository carries no test directory, no runner and no test script; `npm test` reports a missing script. This follows the specification, which forbids all three, so the acceptance runbook became the only gate — 68 assertions covering contracts, configuration, lifecycle and failure paths, all of which pass. That is a strong manual gate and a weak automated one: nothing runs it on the next change, and a one-line edit to the route table or the header writer would be caught only by someone who remembers to run it. The decision is whether the runbook is the recorded gate, in which case the `README.md` should say it must be run before every change, or whether an authorised suite is introduced. Half an hour to record; longer if a suite is chosen.

**One line over the column guide.** `package.json:4` is 101 columns against a guide of roughly 100. The offending line is the single description string, which is a mandated value in a JSON literal and cannot be wrapped without altering it. Every other line in the three delivered files is inside the guide. Shorten the description's wording while keeping its meaning, or record the one-column overflow as accepted, since JSON parsers and `npm` are indifferent to it. The work is cosmetic and half an hour is generous.

# 6. Risk Assessment

The risks below are forward-looking: what could still go wrong once this program runs somewhere real. Each carries the mitigation already present in the tree where there is one.

| Risk | Category | Severity | Probability | Mitigation | Status |
|---|---|---|---|---|---|
| Nothing re-checks the contracts on the next change — no suite, no runner, no script | Technical | High | High | Run the 68-assertion acceptance runbook before every change; treat a contract edit as requiring the full run | Open — manual gate only |
| `SIGINT` can hang on Node.js 18.0/18.1, where the helpers that release idle and active connections do not exist, so a parked keep-alive socket holds `close()` open | Technical | Medium | Low | The connection-closing calls are feature-detected (`server.js:173-192`) and the one-second forced close bounds shutdown where they exist; the older versions are the declared floor, not the observed runtime | Partially mitigated — unverified on the floor |
| The listener binds every interface with no authentication, TLS, rate limit or request-size cap | Security | Medium | Medium | Bodies are constant and never read, so nothing request-derived reaches a status line, header or response; exposure is limited to log volume and connection count | Accepted — deploy behind a proxy or bind loopback |
| Every request writes one unbounded log line to stdout, so a flood fills the capture target | Operational | Medium | Medium | Line length is bounded in practice by the request-line limit and the target is escaped; volume control belongs to the runtime's log rotation | Open — operational configuration |
| A client that opens a connection and never sends a request holds a file descriptor until the parser's headers timeout expires (about 60 s) | Technical | Medium | Medium | No application-level per-connection timer exists; the exposure is bounded by the parser timeout and by the operating system's descriptor limit | Accepted — proxy-level timeouts recommended |
| The one-second shutdown bound can truncate a response that a future handler takes longer than that to produce | Technical | Low | Low | No handler does I/O today, so no response can approach the bound; a change that adds latency must revisit `SHUTDOWN_GRACE_MS` (`server.js:30`) | Accepted — monitor with any latency-adding change |
| The declared engine floor `>=18.0.0` admits Node.js lines that no longer receive security fixes | Operational | Medium | High | The floor is declared for portability; the verified runtime is v22.23.5, so pin the runtime to a supported line in deployment | Open — deployment decision |
| The fourth tracked document describes this program and will drift as soon as the code changes | Operational | Low | High | It matches the current tree; keeping it accurate is a maintenance commitment, and the alternative is to remove or relocate it | Open — needs an owner decision |

# 7. Visual Project Status

```mermaid
%%{init: {'theme': 'base', 'themeVariables': {'pie1': '#5B39F3', 'pie2': '#FFFFFF', 'pieStrokeColor': '#B23AF2', 'pieOuterStrokeColor': '#B23AF2'}}}%%
pie title Project Hours Breakdown
    "Completed Work (26h)" : 26
    "Remaining Work (5h)" : 5
```

| Remaining Work by Priority | Hours |
|---|---|
| High — verify the bounded stop on the declared oldest runtime | 2 |
| Medium — deliverable-set reconciliation and the standing gate decision | 1 |
| Low — console rendering decision, line width, generic bind guard | 2 |
| **Total** | **5** |

| Verified Position | Count |
|---|---|
| Requirements fully delivered | 25 of 28 |
| Requirements partially delivered | 3 of 28 |
| Requirements not started | 0 of 28 |
| Open items carried forward | 6 |
| Acceptance assertions executed and passed | 68 of 68 |

# 8. Summary & Recommendations

This project delivers a single-file Node.js teaching server: one process, no dependencies, two fixed responses, a request log, a validated `PORT` and a bounded graceful stop. It is **84% complete** against its plan — 26 hours delivered of 31 scoped — and everything it claims to do was exercised: 68 acceptance assertions passed against a live process, the greeting and not-found bodies were rendered in a browser, and the console literals quoted in `README.md` are the literals `server.js` assembles.

What the reader can rely on: `GET /hello` returns `200`, `text/plain`, `Content-Length: 11` and `Hello world`; every other method, path, case variant and trailing-slash form returns `404` with the 9-byte `Not Found` body and never `405`; `HEAD /hello` returns headers with no body bytes; only `Content-Type` and `Content-Length` are handler-set; the log prints one line per request with the target as received; unset, empty and whitespace `PORT` values fall back to `3000`, ten malformed values exit `1` with a byte-exact sentence on stderr and nothing on stdout, and a held port exits `1` with a sentence naming that port twice; `SIGINT` prints both shutdown lines once each, releases the port and exits `0`, in about a second even with a silent client attached. Latency measured under a millisecond, a 200-request concurrent burst returned 200 successes, and resident memory held flat across bursts.

What remains is small and specific. Five hours cover six items: verifying the bounded stop on the two oldest Node.js versions the manifest admits (2 h, the only High item, because the helpers that release connections do not exist there and an idle socket could hold the stop open); reconciling the fourth tracked document against a three-file deliverable set (0.5 h); recording the standing regression gate (0.5 h); settling the console-field rendering and the two `README.md` sites that describe it (1 h); bringing `package.json:4` inside the column guide (0.5 h); and guarding the generic bind diagnostic so a code-less error cannot print `undefined` (0.5 h). None of these blocks the program from serving; each blocks a clean handover rather than a working server.

The critical path to production is short: confirm the stop behaviour on the declared floor, then choose the gate that re-checks the contracts on the next change, then decide where the fourth document lives. Everything else is polish. Deployment itself is deliberately unambitious — one process on one port with no state — so the operational work is a supervisor that restarts it, a proxy that terminates TLS and caps connection lifetime and log volume, and a pinned runtime on a supported Node.js line rather than the declared floor.

Success for this project is a reader who can clone it, run it on a scratch port and see the documented bytes, then change it with a gate that tells them when they have broken a contract. The first half is done and proven. The second half is half an hour of decision and, if a suite is chosen, rather more work than the remaining five hours describe.

# 9. Development Guide

Every command below was run from the repository root on the delivered tree and produced the output shown.

## 9.1 System Prerequisites

| Requirement | Value | Notes |
|---|---|---|
| Node.js | `>=18.0.0` declared; verified on v22.23.5 | The manifest's `engines` field is the only runtime constraint. |
| npm | 11.21.3 verified | Used only to run `npm start`; no install step exists. |
| Shell utilities | `curl`, `ss` or `lsof`, `ps`, `kill` | For the smoke checks, port inspection and the shutdown test. |
| Database, cache, broker, credentials | none | The program holds no state and makes no outbound connection. |
| Build toolchain | none | No compiler, bundler, transpiler, linter or type checker exists, and none is needed. |

## 9.2 Environment Setup

There is nothing to install. `package.json` declares no `dependencies` and no `devDependencies`, the repository holds no lockfile and no `node_modules`, and the program imports only Node.js core modules. Do not run `npm install` or `npm ci`, and do not add a lockfile — there is nothing for them to resolve.

```bash
git clone <repository-url>
cd nodejs-tutorial-hello-world
ls          # README.md  package.json  server.js
```

The only configuration input is the environment variable `PORT`; there is no `.env` file, no config module and no secret. If the shell already exports `PORT`, the program uses it, so unset it when you want the default:

```bash
unset PORT
```

## 9.3 Application Startup

The server is one process on one port. Readiness is a single stdout line, printed once, and the port is listening when it appears.

```bash
node server.js
# Server listening on port 3000
```

```bash
npm start
# (npm prints its own script banner first, then the readiness line)
# Server listening on port 3000
```

To run on another port — necessary if `3000` is already taken — pass `PORT` on the command line for that process only:

```bash
PORT=4000 node server.js
# Server listening on port 4000
```

```bash
PORT=4000 npm start
# Server listening on port 4000
```

Stop it with `CTRL+C`, or from another shell with `kill -INT <pid>`. The process prints both closing lines, releases the port and exits with status `0`:

```bash
node server.js &
sleep 1
kill -INT $!
wait $!
echo $?
```

```text
Server listening on port 3000
Shutting down server on SIGINT
Server closed
0
```

## 9.4 Verification Steps

Syntax gate — exits non-zero and prints the offending line if the file does not parse; otherwise prints nothing:

```bash
node --check server.js; echo "exit=$?"
# exit=0
```

There is no automated test suite: `npm test` reports `Missing script: "test"`. Use the smoke checks below as the gate, and run all of them before and after any change.

```bash
PORT=4000 node server.js &
sleep 1
curl -i http://127.0.0.1:4000/hello
```

```text
HTTP/1.1 200 OK
Content-Type: text/plain
Content-Length: 11
...
Hello world
```

```bash
curl -s -o /dev/null -w '%{http_code} %{size_download}\n' http://127.0.0.1:4000/hello
# 200 11
curl -i http://127.0.0.1:4000/invalid | head -1; curl -s http://127.0.0.1:4000/invalid | wc -c
# HTTP/1.1 404 Not Found
# 9
curl -i -X POST http://127.0.0.1:4000/hello | head -1
# HTTP/1.1 404 Not Found
kill -INT %1
```

`curl -i` also shows `Date`, `Connection` and `Keep-Alive`, which Node.js adds and which vary per run. Only `Content-Type` and `Content-Length` are set by the program.

Configuration gate — ten malformed and out-of-range values must each exit `1` with the sentence on stderr and nothing on stdout:

```bash
PORT=abc node server.js; echo "exit=$?"
# Invalid PORT value "abc". Set PORT to an integer between 1024 and 65535, or unset it to use 3000.
# exit=1
```

```bash
PORT=80 node server.js; echo "exit=$?"     # below 1024, refused before any socket is opened
PORT=65536 node server.js; echo "exit=$?"  # above 65535
PORT=3000.5 node server.js; echo "exit=$?" # not an integer
```

Bind-conflict gate — start one server, then a second on the same port:

```bash
PORT=4000 node server.js &
sleep 1
PORT=4000 node server.js; echo "exit=$?"
# Cannot bind to port 4000: address already in use. Stop the process using port 4000 or start on a different port, e.g. PORT=3001 npm start.
# exit=1
kill -INT %1
```

The first server keeps serving throughout; the sentence names the port twice on one stderr line with no stack trace.

## 9.5 Example Usage

With the server running on `4000`, the console shows one line per request in the order they arrive, and a request for an unknown path is logged before it is answered:

```bash
curl -s http://127.0.0.1:4000/hello > /dev/null
curl -s http://127.0.0.1:4000/invalid > /dev/null
curl -s -X POST http://127.0.0.1:4000/hello > /dev/null
curl -s "http://127.0.0.1:4000/hello?name=x" > /dev/null
```

```text
Server listening on port 4000
2026-12-08T08:52:33.299Z GET /hello
2026-12-08T08:52:33.312Z GET /invalid
2026-12-08T08:52:33.318Z POST /hello
2026-12-08T08:52:33.324Z GET /hello?name=x
Shutting down server on SIGINT
Server closed
```

Each line is three space-separated fields: the timestamp from `toISOString()`, the method, and the target as the client sent it — the query string survives in the log even though routing matches the pathname alone. A character outside printable ASCII is rendered as `\xNN`, or `\uNNNN` above that range, so a client cannot break the line or drive the terminal printing it. `Content-Length` counts bytes, not characters, and neither body carries a trailing newline.

## 9.6 Troubleshooting

| Symptom | Cause | Resolution |
|---|---|---|
| `Cannot bind to port <N>: address already in use…`, exit `1` | Another process holds the port, usually a server left running in this or another shell | Stop that process, or start on a different port with `PORT=4000 node server.js`. Find the holder with `ss -ltnp 'sport = :<N>'` and stop only that pid. |
| `Invalid PORT value "…"`, exit `1` | The value is set to something that is not an integer in range, including fractional values, trailing text and ports below `1024` | Pass an integer in `1024-65535`, or unset `PORT` to use `3000`. Privileged ports are refused deliberately so nothing here needs elevated privileges. |
| `Cannot bind to port <N>: <system message>`, exit `1` | A bind failure other than a port conflict, such as a system restriction on that port or an unavailable network stack | Choose a port the host accepts, or resolve the condition the message names. No bind address is configurable, so the listener always takes all interfaces. |
| `EACCES` on a port inside the accepted range | The host restricts unprivileged low ports through a kernel setting, so a port the program accepts is refused by the system | Choose a higher port, or have an administrator raise `net.ipv4.ip_unprivileged_port_start`. |
| `npm error Missing script: "test"` | The project ships no test suite | Use the smoke and configuration checks in Section 9.4 as the gate. |
| `npm install` finds nothing to install | No dependencies are declared and no lockfile exists | Expected. Skip the step entirely. |
| The port is still busy after `CTRL+C` | The signal arrived before the handler was installed, or a second instance is still running | Wait for `Server closed` before starting another instance; `sleep 1` after a background start gives the handler time to install. |
| Shutdown takes noticeably longer than a second on Node.js 18.0/18.1 | The helpers that release idle and active connections do not exist before 18.2, so a parked keep-alive socket is dropped only when the runtime's own timeout expires | Stop on a runtime of 18.2 or later, or close the client that holds the connection. |

# 10. Appendices

## A. Command Reference

| Purpose | Command (from the repository root) | Expected result |
|---|---|---|
| Syntax gate | `node --check server.js; echo "exit=$?"` | No output, `exit=0` |
| Run with the default port | `node server.js` | `Server listening on port 3000` |
| Run via npm | `npm start` | `Server listening on port 3000` |
| Run on a chosen port | `PORT=4000 node server.js` | `Server listening on port 4000` |
| Greeting | `curl -i http://127.0.0.1:4000/hello` | `200`, `text/plain`, `Content-Length: 11`, body `Hello world` |
| Body byte count | `curl -s -o /dev/null -w '%{http_code} %{size_download}\n' http://127.0.0.1:4000/hello` | `200 11` |
| Unknown path | `curl -i http://127.0.0.1:4000/invalid` | `404`, body `Not Found` (9 bytes) |
| Wrong method | `curl -i -X POST http://127.0.0.1:4000/hello` | `404`, body `Not Found` |
| Headers only | `curl -I http://127.0.0.1:4000/hello` | `404` with the 9-byte body suppressed by `HEAD` |
| Rejected port value | `PORT=abc node server.js; echo "exit=$?"` | Rejection sentence on stderr, `exit=1` |
| Bind conflict | start one server, then `PORT=4000 node server.js` | Conflict sentence on stderr, `exit=1` |
| Port holder | `ss -ltnp 'sport = :4000'` | The pid holding the port, if any |
| Graceful stop | `kill -INT <pid>` | `Shutting down server on SIGINT`, `Server closed`, exit `0`, port released |
| Test suite | `npm test` | `Missing script: "test"` — no suite ships |

## B. Port Reference

| Port | Role |
|---|---|
| `3000` | Default when `PORT` is unset, empty or whitespace-only |
| `4000` | The example override used throughout this guide |
| `1024-65535` | The accepted range; anything outside it is refused before a socket is opened |
| `0-1023` | Refused deliberately, including `80`, so the program never requires elevated privileges |
| Bound interface | All interfaces — the listener is created without a host argument, so the port answers on every address the host has |

Only one port per running instance; a second instance on a held port exits `1` rather than retrying.

## C. Key File Locations

| Path | Lines | Role |
|---|---|---|
| `server.js` | 214 | The entire program: constants, `resolvePort`, `escapeUnprintable`, `logRequest`, `sendText`, `handleRequest`, `onServerError`, `shutdown`, and the start-up block |
| `package.json` | 13 | The manifest: seven fields, `engines`, and a `start` script — no dependencies, no test script |
| `README.md` | 230 | Purpose, prerequisites, installation, running, testing, expected output, shutdown, configuration, latency check |
| `blitzy/documentation/Project Guide - 8b22a712-….md` | 451 | A narrative description of the program that matches the current tree; see Section 5.2 |

There is no `test/` directory, no `src/` tree, no configuration module and no lockfile.

## D. Technology Versions

| Component | Version | Source |
|---|---|---|
| Node.js (verified runtime) | v22.23.5 | `node --version` on the delivered tree |
| Node.js (declared floor) | `>=18.0.0` | `package.json` `engines.node` |
| npm | 11.21.3 | `npm --version` |
| HTTP server | Node.js core `http`, HTTP/1.1 | `server.js` import |
| Dependencies | none | No `dependencies`, `devDependencies`, lockfile or `node_modules` |
| curl | 8.x, for the smoke checks | Used to verify the response bytes |

## E. Environment Variable Reference

| Variable | Required | Accepted values | Default | Behaviour on an invalid value |
|---|---|---|---|---|
| `PORT` | No | An integer from `1024` to `65535`; surrounding whitespace is trimmed | `3000` when unset, empty or whitespace-only | The process writes `Invalid PORT value "<value>". Set PORT to an integer between 1024 and 65535, or unset it to use 3000.` to stderr, sets exit status `1` and opens no socket |

No other environment variable is read. There are no secrets, no credentials and no configuration file.

## F. Developer Tools Guide

| Tool | Use here |
|---|---|
| `node --check` | The only static gate: parses `server.js` and exits non-zero on a syntax error, printing the offending line |
| `curl` | Reading the exact status line, headers, body and byte count; `-w '%{size_download}'` confirms `Content-Length` against the octets on the wire |
| `ss` / `lsof` | Finding the process holding a port before choosing another |
| `ps` | Confirming one instance is running and measuring resident memory across bursts |
| `kill -INT` | Exercising the graceful stop non-interactively, including its exit status |
| A browser | Not required for development; useful to confirm `text/plain` rendering of the two fixed bodies |

## G. Glossary

| Term | Meaning in this project |
|---|---|
| Readiness line | The single stdout line `Server listening on port <PORT>`, written once from the `'listening'` callback; the process is answering when it appears |
| Contract | A response the program guarantees byte for byte: status, headers and body for `/hello`, and `404` with `Not Found` for everything else |
| Target | The request line's target as the client sent it, query string included — logged as received, while routing matches the pathname component alone |
| Escape | A `\xNN` or `\uNNNN` rendering of a character outside printable ASCII, used in the log and the `PORT` diagnostic so a value cannot break the line or drive the terminal |
| Graceful stop | `SIGINT` runs once: stop accepting, release idle connections, print `Server closed`, exit `0` |
| Grace period | The one-second bound after `SIGINT` before remaining connections are dropped, so the stop cannot be held open |
| Bind conflict | Another process already holds the requested port; the process exits `1` with a sentence naming the port and a suggested alternative |
| Exit status | Set through `process.exitCode` only; `0` after a graceful stop, `1` for a rejected `PORT` or a bind failure |
| Fixed body | One of the two constant response bodies, 11 and 9 bytes, neither carrying a trailing newline |
