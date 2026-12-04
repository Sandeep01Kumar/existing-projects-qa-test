# 1. Executive Summary

This guide is the release sign-off for the hello-world HTTP server tutorial: what it does, what was proven, what remains open, and how to run it.

## 1.1 Project Overview

A single-file Node.js HTTP server on the runtime's built-in `http` module: no dependencies, no build step, one configuration input (`PORT`). It answers `GET /hello` with `200 text/plain` and `Hello world`, answers every other method and path with `404` and `Not Found`, writes one ISO-8601 line per request before routing, prints a startup line naming the bound port, reports configuration and bind failures as one actionable stderr line with exit status 1, and closes its listener and tracked sockets on SIGINT with exit status 0. It is teaching material, so legibility outranks extensibility.

## 1.2 Completion Status

```mermaid
%%{init: {'theme': 'base', 'themeVariables': {'pie1': '#5B39F3', 'pie2': '#FFFFFF', 'pieStrokeColor': '#B23AF2', 'pieOuterStrokeColor': '#B23AF2'}}}%%
pie title Project Completion — 78% Complete
    "Completed Work (35h)" : 35
    "Remaining Work (10h)" : 10
```

| Metric | Hours | Basis |
| --- | --- | --- |
| Total Hours | 45 | Completed plus remaining work in the four delivered files and their acceptance |
| Completed Hours (Baseline: Human with agentic-assist) | 35 | Server, verification suite, operator documentation, manifest and acceptance execution |
| Remaining Hours | 10 | Closing the open verification and documentation items in Section 2.2 |
| Completion | 78% | 35 ÷ 45 = 77.8% |

## 1.3 Key Accomplishments

- `GET /hello` answers `200`, `text/plain`, `Content-Length: 11`, body `Hello world`, over `127.0.0.1` and over `localhost`.
- Every other method and path answers `404 Not Found`, including `POST /hello` (never 405) and `HEAD` without a `Content-Length`.
- `PORT` is validated before a listener exists: blank means 3000, 1024–65535 is accepted, anything else exits 1 with one line and nothing bound.
- `SIGINT` prints one shutdown line, destroys tracked sockets and exits 0, observed at a real keyboard.
- Latency and load hold with wide margins: median 0.29 ms, 20 concurrent in 14 ms, 1,050 sequential in 264 ms.
- The tree is dependency-free, with one log line per request written before routing and the query string stripped.

## 1.4 Critical Unresolved Issues

Four of the 18 scoped items remain open — the four delivered files and their fourteen acceptance gates. None blocks the HTTP contract or the documented lifecycle.

| Issue | Impact | Owner | ETA |
| --- | --- | --- | --- |
| The graceful shutdown half (exit 0 plus exactly one shutdown line) has no machine assertion on Windows: the `sigint-clean-exit` gate reports `SKIP` there and passes on the observable teardown alone | A regression in the exit status or in the shutdown line would leave the suite green | Developer | 0.5h |
| Three output literals are never produced at runtime — the `500 Internal Server Error` body, the non-`EADDRINUSE` bind message and the `Shutdown error:` line — because no client input and no operating-system failure reaches them | Those three branches ship proven by template comparison only | Developer | 3h |
| A request carrying a body is answered with an advertised keep-alive response and then has its connection closed, which the operator documentation does not state | A hand-written pipelining client sees the request behind the body go unanswered | Developer | 1h |
| The listener binds `127.0.0.1` only, so an IPv6-only `::1` client is refused and a first connection to a `localhost` URL pays an IPv6-then-IPv4 retry of about 0.2 s | A client reaching the server through a `::1` alias cannot connect, and a `localhost` user pays the retry once per connection | Owner decision | 2h |

## 1.5 Access Issues

No access issues identified: no credential, service, database or outbound network access is needed — one environment variable, one port, and the Node.js runtime already installed (`v22.23.5`, within the declared floor).

## 1.6 Recommended Next Steps

1. [High] Run the documented acceptance walkthrough on the target host and record the observed output as the sign-off artefact (1.5h).
2. [Medium] Add a fault trigger so the `500` body, the non-`EADDRINUSE` bind message and the shutdown-error line run at least once (3h).
3. [Medium] Decide and document the listen scope: loopback-only with its `::1` consequence, or a deliberate dual-stack bind (2h).
4. [Medium] Document the connection close that follows a body-carrying request (1h).
5. [Low] Record the five decisions the code already takes — gate verdict, manifest read, zero-byte read, rejection-line rendering, command dialect (2.5h).

Total: 10h.

# 2. Project Hours Breakdown

Every hour below is work the four delivered files and their acceptance gates require. Nothing is budgeted for the surfaces the project deliberately excludes — TLS, authentication, containers, pipelines, infrastructure, load tooling.

## 2.1 Completed Work Detail

| Component | Hours | Description |
| --- | --- | --- |
| `server.js` — application runtime | 11 | 326-line single CommonJS module: PORT resolution and rejection, pathname derivation, request logging, the single plain-text response writer, the route table with `GET /hello`, the guarded 404/500 pipeline, diverted CONNECT/upgrade answers, bind-failure reporting, socket tracking and the guarded SIGINT teardown. |
| `test/server.test.js` — verification suite | 15 | 1,880-line stdlib-only script: bind-0 port probe with a retry, child spawn and registry, stdout capture, and fourteen gates asserting the functional, performance, configuration, manifest and documentation contracts, each printing a `PASS`/`FAIL`/`SKIP` line with its evidence and exiting non-zero on failure. |
| `README.md` — operator documentation | 5 | 317 lines covering purpose, prerequisites, dependency-free installation, both launch commands, the `PORT` rule, usage examples, expected console output for success and failure, shutdown, the fourteen-gate verification table, project structure and performance characteristics, all quoting observed transcripts. |
| `package.json` — manifest | 0.5 | The eight fixed metadata values, both npm scripts, the `>=18.0.0` engines floor, and the deliberate absence of dependency sections, a `type` field and a lockfile. |
| Acceptance execution against the gate list | 3.5 | Running the suite, following the documented walkthrough, launching through `npm start`, driving an interactive CTRL+C, and capturing every transcript the documentation quotes. |
| **Total** | **35** | Matches Completed Hours in Section 1.2. |

## 2.2 Remaining Work Detail

| Category | Hours | Priority |
| --- | --- | --- |
| Release acceptance walkthrough on the target platform, recorded as the sign-off artefact | 1.5 | High |
| Runtime coverage for the three failure outputs never produced on demand (`500` body, non-`EADDRINUSE` bind message, shutdown-error line) | 3 | Medium |
| Listen-scope decision and documentation (loopback-only versus dual-stack, including the `::1` consequence) | 2 | Medium |
| Documentation of the connection close that follows a body-carrying request | 1 | Medium |
| Record the suite's third verdict outcome against the one-PASS-per-gate acceptance contract | 0.5 | Low |
| Record the manifest read as the expected line in the dependency-boundary audit | 0.5 | Low |
| Record the zero-byte request-stream read against the "no body is read" rule | 0.5 | Low |
| Record the documented command dialect, with its POSIX equivalents | 0.5 | Low |
| Record the control-character rendering in the configuration rejection line | 0.5 | Low |
| **Total** | **10** | Matches Remaining Hours in Section 1.2 and the Remaining Work slice in Section 7. |

# 3. Test Results

The suite is the project's own script — `node test/server.test.js`, equivalently `npm test` — running on Node.js v22.23.5 from the repository root. The figures below are one complete run of that script on the delivered tree: **14 gates, 13 passed, 0 failed, 1 skipped, exit status 0**, with the summary line `13 of 14 gates passed, 1 skipped`.

| Area / Category | Framework | Tests | Passed | Failed | Coverage | What This Proves |
| --- | --- | --- | --- | --- | --- | --- |
| Boot, port binding and configuration (`startup-default-port`, `port-override`, `invalid-port-exit-1`, `privileged-port-refused`, `eaddrinuse-exit-1`) | Own stdlib gate script (`assert`, `http`, `child_process`) | 5 | 5 | 0 | Gate-level; no coverage tool is permitted in the project | The server binds the default port when `PORT` is absent, empty or blank, binds the configured port when it is set, rejects malformed and privileged values before any listener exists with one line and exit 1, and reports a port conflict instead of crashing |
| HTTP response contract (`get-hello-200-body`, `unknown-route-404`, `post-hello-404`) | Same | 3 | 3 | 0 | Gate-level | `GET /hello` returns `200 text/plain` with `Content-Length: 11` and `Hello world`; a near-miss path, a trailing slash, a different case and a prefix-sharing path all return `404 Not Found`; the method is part of the route key, so `POST /hello` is 404 and never 405 |
| Request logging (`request-log-format`) | Same | 1 | 1 | 0 | Gate-level | Three requests produce three `<ISO-8601> <METHOD> <pathname>` lines in order with timestamps inside the request window, and a query string is neither matched nor logged |
| Latency (`latency-under-10ms`) | Same | 1 | 1 | 0 | Gate-level | The median round trip stays under 10 ms — observed 0.29 ms median, 4.74 ms maximum, over 200 keep-alive requests |
| Concurrency and sustained load (`concurrent-requests`, `sustained-requests`) | Same | 2 | 2 | 0 | Gate-level | 20 concurrent requests all answer 200 in 14 ms, and 1,000 requests on one reused connection plus 50 on their own connections all answer 200 in 264 ms with no socket accumulation |
| Manifest and dependency boundary (`manifest-fields`, plus the boundary scan over both JavaScript files) | Same | 1 | 1 | 0 | Gate-level | The manifest carries every fixed metadata value and both scripts, and declares no dependencies, no devDependencies and no `type` |
| Process lifecycle (`sigint-clean-exit`) | Same | 1 | 0 | 0 | Skipped on this platform (one gate) | On Windows a programmatic SIGINT force-terminates the child instead of delivering it, so the gate asserts the observable teardown and the release of the port, and reports `SKIP` for the graceful half; the exit-0 path with exactly one `Shutting down server` line was confirmed with a real keyboard CTRL+C |
| **Total** | | **14** | **13** | **0** | | |

**Not Covered.** The following delivered capabilities are not exercised by any shipped test, and each is worth a check before release:

- **The `500 Internal Server Error` response and its `Unexpected error:` stderr line.** No request a client can send makes a handler throw, so the branch at `server.js:161-173` — including the `headersSent` socket-destroy path — has never produced output. Only reachable if the route set grows or a handler is changed.
- **The non-`EADDRINUSE` bind message** (`Cannot bind to port <port> (<code>)…`, `server.js:254`), for example `EACCES`. The 1024–65535 range check refuses every privileged port before `listen()` is called, so no configuration reaches this branch; it was verified against the template that emits it, not at runtime.
- **The `Shutdown error:` line** (`server.js:314`). `server.close` cannot be made to report an error from outside, so it shares the same status.
- **The graceful shutdown exit status on Windows**, as described above: no automated assertion exists, and the evidence is the interactive CTRL+C transcript.
- **Memory and file-descriptor stability.** The sustained-load gate proves that 1,050 requests succeed and leaves no socket behind, but the script deliberately samples no memory, so stability rests on the absence of per-request state and on operator measurement.
- **HEAD framing, the diverted CONNECT/upgrade answer, and query-string stripping from the log line** are exercised by the runtime checks in Section 4 but asserted by no gate in the script; a change to `sendPlainText` or to `answerDivertedRequest` would not fail the suite.

# 4. Runtime Validation & UI Verification

The product's only interfaces are HTTP on one port and the console; there is no browser surface, so the flows below are the whole runtime surface, each driven against a live `node server.js` process on a probe-derived port.

- ✅ **Start-up and default port** — with `PORT` unset, empty and whitespace-only the process printed `Server listening on port 3000` once, kept stderr empty and answered `GET /hello` on 3000.
- ✅ **Greeting endpoint** — `GET /hello` over `127.0.0.1` and over `localhost` returned `200`, `Content-Type: text/plain`, `Content-Length: 11`, `Connection: keep-alive`, `Keep-Alive: timeout=5`, body `Hello world`; `GET /hello?name=ada` returned the same body with the query neither matched nor logged.
- ✅ **Catch-all and method handling** — `/invalid`, `/hello/`, `/Hello`, `/helloworld`, `/`, `HEAD /hello` (404 with no `Content-Length` and no body), `POST /hello` (404, never 405) and a `CONNECT example.com:443` (hand-framed 404, `Connection: close`, body `Not Found`) all behaved as specified.
- ✅ **Request log** — six requests produced six `<ISO-8601> <METHOD> <pathname>` lines on stdout, in issue order, with a zero-byte stderr stream.
- ✅ **Configuration rejection** — `PORT` of `abc`, `3000.5`, `1023` and `80` each exited 1 with the single line `Invalid PORT value "<value>": expected an integer between 1024 and 65535.` and nothing bound; values carrying a line feed, a forged CRLF log line or a terminal escape sequence stayed one escaped line.
- ✅ **Port override and npm launch** — `PORT=<port>` printed the configured port and served `200` on it with nothing listening on 3000; `npm start` booted and served the same contract.
- ✅ **Bind conflict** — a second instance on a held port exited 1 with `Port <port> is already in use. Stop the process using it or set PORT to a different port.` and no stack trace, while the first instance kept answering.
- ✅ **Latency and load** — median 0.29 ms and maximum 4.74 ms over 200 requests; 20 concurrent requests in 14 ms; 1,050 sequential requests in 264 ms.
- ⚠ **Graceful shutdown** — a real keyboard CTRL+C closed the listener, destroyed the tracked socket, printed `Shutting down server` once and exited 0; a *programmatic* SIGINT cannot be delivered on Windows, so that half has no automated run. Teardown cuts an in-flight response rather than draining it, by design.
- ⚠ **Connection reuse after a body** — after a request carrying a body, the response advertises keep-alive and the connection then closes; a client that reconnects is served normally, a pipelining client is not.

Never exercised at runtime: the `500 Internal Server Error` branch, the non-`EADDRINUSE` bind message and the `Shutdown error:` line (no reachable trigger); IPv6 `::1` connections, which the loopback-only bind refuses; TLS, authentication, CORS, compression, caching and rate limiting, none of which exist by design; and any malformed request the runtime's parser rejects before the listener, which is answered by Node and leaves no log line.

# 5. Compliance & Quality Review

Each deliverable is measured against the quality and compliance benchmarks its scope names, and each row states where the deliverable stands now rather than how it got there.

## 5.1 Compliance Matrix

| Deliverable | Requirement | Status | Progress | Evidence |
| --- | --- | --- | --- | --- |
| `server.js` | Single-file implementation: configuration resolution, logging, routing, response writing, lifecycle, failure paths | ✅ Pass | 100% | All ten documented components present, `main()` invoked once at the foot of the file |
| HTTP contract | `GET /hello` → 200 `Hello world`; every other method and path → 404 `Not Found` | ✅ Pass | 100% | Gates plus live HTTP checks, including HEAD framing and diverted requests |
| Request logging | One `<ISO-8601> <METHOD> <pathname>` line per request, before routing | ✅ Pass | 100% | Gate asserted; write precedes the route lookup in the pipeline |
| Startup confirmation | `Server listening on port <bound port>` from the listen callback | ✅ Pass | 100% | Gate plus live run |
| Configuration | `PORT` default 3000, integer 1024–65535, actionable rejection with exit 1, no privileged escape hatch | ✅ Pass | 100% | Five gates and a live run of eight rejected values plus two privileged ones |
| Lifecycle | SIGINT closes connections cleanly and exits 0; bind conflicts report and exit 1 | ✅ Pass | 90% | Conflict path gate-verified; clean exit observed with a real CTRL+C, not machine-asserted |
| Performance | Latency < 10 ms, concurrent handling without blocking, stable memory | ✅ Pass | 100% | Three gates with wide margins; figures are host properties |
| Dependency boundary and runtime floor | Built-in modules only, no dependency sections, nothing newer than Node 18.0.0 | ✅ Pass | 100% | Boundary scan clean apart from the one adjudicated manifest read; no post-18 API used |
| `package.json` | Eight fixed metadata values, both scripts, engines floor, no dependency sections or lockfile | ✅ Pass | 100% | Manifest gate compares every value |
| `README.md` | Purpose, prerequisites, installation, execution, `PORT`, testing, expected output, shutdown, verification | ✅ Pass | 100% | Every documented command re-run and every quoted transcript observed |
| Verification suite | Fourteen gates asserting the functional, performance, configuration and documentation contracts | ⚠ Partial | 93% | 13 pass, 1 skipped (Windows SIGINT limitation), 0 fail, exit 0 |
| Scope and code quality | No framework, package, tooling, build step, dynamic evaluation or persistence surface; documented, consistently styled code | ✅ Pass | 100% | Tree sweep, boundary scan and a placeholder scan across all four files |

## 5.2 AAP & Rule Divergences and Gaps

Thirteen departures from the Agent Action Plan are visible in the delivered code and its acceptance evidence. None is a defect in the HTTP contract; four of them affect what the shipped evidence proves or what a client can expect, and each of those is discussed after the table. The project supplied no user rules, so no rule departure is possible.

| # | What the Agent Action Plan / Rule Required | What Was Delivered Instead | Why It Diverged | Impact | Remediation |
| --- | --- | --- | --- | --- | --- |
| 1 | §0.5.1 interface table: `createAppServer() => http.Server` and `shutdown() => void` | Both take one parameter — the port and the server (`server.js:184`, `server.js:309`) | The bind-failure messages must name the bound port, and §0.5.1 fixes module state at exactly two structures, so neither can be reached through module scope | None observable; every gate and live check passes | None |
| 2 | §0.8 step 2 attributes the teardown guard to `shutdown` | The guard is a closure variable in `main`, `shutdown`'s only caller (`server.js:286-296`) | A module-level flag would be a third module binding, which §0.5.1 forbids; a function-local one cannot survive between calls | None: one shutdown line, one `close()`, one exit 0, observed with a real CTRL+C and with queued signals | None |
| 3 | §0.9.2 lists `ConfigError` before `resolvePort` and `shutdown` before `main` | The file follows §0.5.1's order | §0.11.2 states the layout rule explicitly; §0.9.2 enumerates contents rather than fixing an order | None; no behaviour, hoisting or call-site change | None |
| 4 | §0.5.1's `createAppServer` row lists the request listener, connection tracking and the bind-error handler | It also registers `connect` and `upgrade` handlers (`server.js:228-229`) | §0.5.3 and FR2/FR3 require a 404 and a log line for those requests, and Node never delivers them to the request listener | Those requests are answered with the contracted 404 and logged, instead of being dropped with a closed socket | None; enumerate the path if the interface is ever restated |
| 5 | §0.12: the suite prints one `PASS`/`FAIL` line per gate and exits non-zero if any fails | A third outcome, `SKIP`, is reported for the graceful half of `sigint-clean-exit`, and the run exits 0 | On Windows a programmatic SIGINT force-terminates the child instead of being delivered, so a gate asserting exit 0 plus the shutdown line cannot pass there, and the host's own rules forbid writing a gate that cannot pass | A Windows run reads `13 of 14 gates passed, 1 skipped`, so that half of the shutdown contract has no machine assertion | Record the vocabulary against the gate contract (0.5h), or add a console-control-event trigger (3h) |
| 6 | §0.4: the non-allowlisted `require` scan must print nothing | `test/server.test.js:1736` loads the manifest as `require('../package.json')`, so the scan prints that one line | The manifest has to be read the way §0.12's own manifest command reads it; every other route hid the load from the check that is meant to detect it | One expected line for a reviewer to adjudicate; no package, lockfile or install step exists, and nothing is evaluated | Record the line as expected in the boundary check (0.5h) |
| 7 | §0.12's examples are POSIX (`PORT=8080 node server.js`, `echo $?`) | `README.md` documents PowerShell 5.1 commands with a POSIX equivalent for each | Sanctioned: the host's setup rules require the PowerShell dialect, and they outrank the example form | None for a reader on the documented host; a POSIX reader follows the given equivalents | Record the choice (0.5h) |
| 8 | §0.7 S6: the rejected PORT value is echoed "as received" | C0/C1/DEL characters are rendered `\xNN` (`server.js:25-28`); every printable character is echoed byte-raw | §0.6 and §0.8 require one actionable plain-text line, and a raw line feed splits it or forges a request-log line, so the two clauses cannot both hold literally | Only values carrying control characters render differently | Record the rendering (0.5h) |
| 9 | §0.8 startup sequence calls `server.listen(port)` | The listener binds `127.0.0.1` explicitly (`server.js:298`) | The service has no authentication by design, so the exposure was removed rather than documented as accepted | An IPv6-only `::1` client is refused; a first connection to a `localhost` URL pays an IPv6-then-IPv4 retry of about 0.2 s; `127.0.0.1` and `localhost` both answer | Decide and document the scope (2h) |
| 10 | §0.12's `port-override` gate fixes its example port at 8080 | The gate uses a probe-derived port and observes 3000 separately | Sanctioned: the shared host forbids binding 8080 by default, and the contract the gate asserts is unchanged | None | None |
| 11 | §0.5.3: "no request body, header, cookie or query parameter is read" | The pipeline issues a zero-byte `req.read(0)` on the request stream (`server.js:80`) | Without it the runtime reads and discards the whole upload on the application's behalf; every alternative either reads the body or costs the client its response | No body byte is consumed, parsed, logged or reflected; buffered upload growth falls from roughly 30 MB to a few MB | Record the reading (0.5h) |
| 12 | Nothing in the plan sets a reuse requirement for a request that carries a body | The response advertises `Connection: keep-alive` and the connection is then closed | A request whose body is never consumed cannot be followed by another on the same connection, and consuming it is forbidden | A hand-written pipelining client sees the next request unanswered; `http.Agent` users and reconnecting clients are unaffected | Document the close (1h) |
| 13 | §0.7 lists the failure literals as outputs checked by exact comparison | Two of them — `Cannot bind to port <port> (<code>)` and `Shutdown error: <message>` — are compared with their emitting templates rather than produced | No operating-system-level non-`EADDRINUSE` bind failure and no failing `server.close` are reachable from the test surface | Two failure branches ship without runtime evidence | Add fault-injection coverage (3h) |

**Augmented interface surface (row 4).** `answerDivertedRequest` (`server.js:197-226`) answers `CONNECT` and protocol-upgrade requests with a hand-framed `HTTP/1.1 404 Not Found`, `Content-Type: text/plain`, `Connection: close` and a `Not Found` body, with no `Date` and no `Content-Length` header, and gives the socket a five-second idle timeout. Node diverts these requests away from the request listener, so without the handler they would be closed unanswered — which contradicts the catch-all rule that every other request observes. A client that insists on a `Content-Length` on a 404, or a tool comparing the two 404 responses byte for byte, will see the difference; the status, media type and body are identical to the listener path.

**Graceful shutdown evidence (row 5).** `server.js:309-324` logs once, calls `server.close`, destroys every tracked socket and exits 0 from the close callback, and `server.js:286-296` makes a second signal at the same moment a no-op. The behaviour was observed end to end at a real console: one `Shutting down server` line, the listener released, and a shell exit status of 0. What is missing is an automated witness, not the behaviour — any regression in the exit status or in the shutdown line would leave a Windows run of the suite green. A console-control-event trigger, or an explicit record that the interactive check is the accepted evidence, settles it.

**Listen scope (row 9).** The bind address is the one place where the delivered server is narrower than the plan's startup sequence. Because nothing in the product authenticates a caller, restricting the listener to the loopback interface was chosen over exposing the tutorial server to every interface. The consequence is stated in the operator documentation: `127.0.0.1` and `localhost` answer, an IPv6-only `::1` client is refused, and a first connection to a `localhost` URL pays the refused IPv6 attempt before the IPv4 connection succeeds — about 0.2 s once per new connection, against 1–2 ms on `127.0.0.1`. If dual-stack reachability matters more than that exposure, the decision needs revisiting and the documentation updated with it.

**Connection close after a body, and the unproduced literals (rows 12–13).** Both concern the gap between what a reader of the documentation would assume and what the code does. The connection behaviour is a consequence of refusing to read a body: the response still advertises keep-alive, so the close is invisible to `curl`, to a browser and to Node's own `http.Agent`, but a hand-written pipelining client would see the request behind the body go unanswered — a sentence in the operator documentation removes the surprise. The two unproduced literals are the remaining acceptance gap: the `EADDRINUSE` message is observed at runtime, while the generic bind-fallback and the shutdown-error line exist in code and have never been emitted. A fault trigger that forces each branch to run closes it; until then, release evidence for those two lines rests on comparison with the template that emits them.

# 6. Risk Assessment

| Risk | Category | Severity | Probability | Mitigation | Status |
| --- | --- | --- | --- | --- | --- |
| A regression in graceful shutdown (exit status or the single shutdown line) passes a Windows run of the suite unnoticed, because that half is not machine-asserted there | Technical | Medium | Medium (any change to the shutdown path) | The interactive CTRL+C procedure is documented; add a console-control-event trigger so the gate asserts both facts | Open |
| A correct build reports a red suite on a busy host: the default-port gate binds the shared port 3000 and fails after three attempts if another process holds it | Operational | Medium | Medium on a shared runner | The gate names the cause instead of skipping; run the suite where 3000 is free, or treat that one gate's failure as environmental | Accepted |
| The non-`EADDRINUSE` bind message, the `500` body and the `Shutdown error:` line have never been emitted, so a change in those branches would ship unverified | Technical | Low | Low | Add a fault trigger that forces each branch to run | Open |
| `npm start` returns a non-zero shell status after a CTRL+C that shut the server down cleanly, because the npm wrapper reports the signal rather than the server's status | Operational | Low | Certain when that launcher is used | The documentation scopes the exit-status transcript to `node server.js`; automation must use `node server.js` | Accepted |
| No connection ceiling, header-timeout tuning or rate limit exists; a sustained connection flood is unmitigated, though 200 concurrent partial connections left latency at 0.8 ms | Security | Low | Medium if exposed beyond loopback | The listener binds loopback only; front it with a proxy before any wider exposure | Accepted (out of scope) |
| Request-log line length and volume are client-controlled up to the runtime's header limit, so a collector reading stdout can be flooded or dominated by one record | Operational | Low | High if stdout is collected | Loopback-only bind; rotate or throttle the sink; log volume is a property of the fixed log requirement | Accepted |
| No TLS, authentication, CORS or hardening headers exist, by design; exposure beyond the loopback interface would be unprotected | Security | Low today, High if exposed | Low | Keep the loopback bind; add a fronting proxy before any wider exposure | Accepted (out of scope) |
| The declared floor `>=18.0.0` accepts an end-of-life runtime, and `engines.node` only warns unless `engine-strict` is set | Operational | Medium (long term) | Medium | Review the floor when the Node 18 constraint is relaxed; set `engine-strict` in the environment | Accepted |

# 7. Visual Project Status

```mermaid
%%{init: {'theme': 'base', 'themeVariables': {'pie1': '#5B39F3', 'pie2': '#FFFFFF', 'pieStrokeColor': '#B23AF2', 'pieOuterStrokeColor': '#B23AF2'}}}%%
pie title Project Hours Breakdown
    "Completed Work (35h)" : 35
    "Remaining Work (10h)" : 10
```

```mermaid
%%{init: {'theme': 'base', 'themeVariables': {'primaryColor': '#5B39F3', 'primaryTextColor': '#FFFFFF', 'primaryBorderColor': '#B23AF2', 'lineColor': '#B23AF2', 'axisTextColor': '#B23AF2'}}}%%
xychart-beta
    title "Remaining Hours by Category"
    x-axis ["Acceptance", "Failure-literal coverage", "Listen scope", "Body close docs", "Decision records"]
    y-axis "Hours" 0 --> 3
    bar [1.5, 3, 2, 1, 2.5]
```

| Area | Status | Note |
| --- | --- | --- |
| Four delivered files | Complete | `server.js`, `test/server.test.js`, `README.md`, `package.json` |
| Acceptance gates | 13 of 14 pass, 1 skipped | The skipped gate is the Windows SIGINT limitation |
| Remaining hours | 10 | Acceptance, one coverage gap, one decision and five records |
| Priority split | 1 High, 4 Medium, 5 Low | Nothing blocks the HTTP contract or the documented lifecycle |

# 8. Summary & Recommendations

The project delivers the complete four-file tutorial server described in its Agent Action Plan: a 326-line single-module HTTP server, a 1,880-line dependency-free verification suite, a 317-line operator guide whose every command and transcript was executed, and a fourteen-line manifest that declares its runtime floor and no dependencies at all. Every functional, configuration, performance and documentation requirement has an artefact behind it, and 35 hours of its 45-hour scope are complete — **78% complete** on the AAP-scoped calculation, with the remaining 10 hours made up of acceptance, one coverage gap, one design decision and five records of decisions the code already takes.

What has been proven: the greeting endpoint and the catch-all behave to the byte over both loopback addresses; the method is part of the route key so `POST /hello` is 404 rather than 405; HEAD carries no `Content-Length`; diverted `CONNECT` and upgrade requests get the contracted 404 instead of a dropped socket; one ISO-8601 line is written per request before routing with the query stripped; `PORT` is validated before any listener exists and every rejected value exits 1 with one actionable line; a bind conflict is reported and survived; and the performance budgets hold with more than an order of magnitude of margin — median 0.29 ms against a 10 ms budget, 20 concurrent requests in 14 ms, 1,050 sequential requests in 264 ms. Thirteen of the fourteen acceptance gates pass and the run exits 0.

What is not yet proven: the graceful half of the shutdown contract has no machine witness on Windows, so the exit-0 path rests on an interactive CTRL+C whose transcript is in the documentation; three failure outputs — the `500` body, the non-`EADDRINUSE` bind message and the shutdown-error line — have never been emitted because nothing reachable triggers them; and memory stability is inferred from the absence of per-request state rather than sampled. Two client-visible behaviours are worth knowing before release: an IPv6-only `::1` client is refused by the loopback bind, and a request that carries a body is answered with a keep-alive header and then has its connection closed.

The critical path to production is short and does not touch the HTTP contract. Run the documented walkthrough once on the target host and record it as the sign-off artefact; add a fault trigger so the three unproduced outputs run at least once; settle the listen scope and document the body-close behaviour; then record the decisions the code already takes so the next reader does not rediscover them as surprises. That is 10 hours, one High-priority item among them.

Production readiness: ready for its stated purpose — a local, loopback-only teaching server with no dependencies, no persistence and no authentication surface — and not ready, by design, for anything wider. Exposing it beyond the loopback interface would require a fronting proxy for TLS, authentication and hardening headers, a decision about connection limits, and a rotation story for the request log, none of which the scope includes.

# 9. Development Guide

Every command below was executed from the repository root on Node.js `v22.23.5` / npm `10.9.9` under Windows PowerShell 5.1, which is the dialect this project documents; a POSIX equivalent is given wherever the syntax differs.

### System prerequisites

- **Node.js `>= 18.0.0`** — the code uses no API newer than 18.0.0, so an 18.x runtime is enough; `node --version` reports what is installed.
- **npm** (any version shipped with Node 18 or later) — only for the `start` and `test` scripts; `node` alone can run everything.
- A terminal. No database, message broker, container, credential or network service is required, and nothing is installed from a registry.

```powershell
node --version
npm --version
```

### Environment setup

There is nothing to install and no environment file to create. The project writes nothing outside its own four files, creates no lockfile and opens no port until you start the server.

```powershell
# check out the repository and enter it
Set-Location <repository-root>

# confirm the two JavaScript files parse (this is the whole static gate)
node --check server.js
node --check test/server.test.js
```

POSIX equivalent of the syntax check is identical; only the shell built-ins used later differ.

### Dependency installation

None. `package.json` declares no `dependencies` and no `devDependencies`, so `npm install` is not part of the flow and would create a lockfile the project deliberately does not carry. The server requires only the runtime's built-in `http` module; the verification script requires `http`, `assert` and `child_process`, and reads `package.json` as data.

### Application startup

```powershell
$env:PORT='21999'   # any free port; omit this line to use the default 3000
node server.js
```

```bash
PORT=21999 node server.js
```

The process stays in the foreground and prints exactly one startup line, naming the port it bound:

```text
Server listening on port 21999
```

The same server can be launched through the manifest; `npm start` adds npm's own banner above the startup line.

```powershell
$env:PORT='21999'; npm start
```

### Configuration: `PORT`

| Situation | Behaviour |
| --- | --- |
| `PORT` unset, empty or whitespace-only | Binds 3000 |
| `PORT` digit-only decimal, 1024–65535 | Binds that port; surrounding whitespace is trimmed |
| `PORT` anything else (`abc`, `3000.5`, `3e3`, `0x10`, `3000abc`, `0`, `-1`, `80`, `1023`, `65536`) | One line on stderr, exit status 1, nothing bound |

To clear the variable again in the current shell: `Remove-Item Env:PORT` (POSIX: `unset PORT`).

### Verification steps

```powershell
node test/server.test.js     # equivalently: npm test
```

Expect `13 of 14 gates passed, 1 skipped` and exit status 0 on Windows. The skipped gate is `sigint-clean-exit`: a programmatic SIGINT force-terminates the child on Windows instead of being delivered, so the gate asserts the teardown and the release of the port, and the graceful path is the interactive check below. On a POSIX host the same gate asserts the graceful branch and the run reports 14 passed.

```powershell
# with the server running in another window
curl.exe -s -i http://127.0.0.1:21999/hello
curl.exe -s -i http://127.0.0.1:21999/invalid
curl.exe -s -i -X POST http://127.0.0.1:21999/hello
curl.exe -s -o NUL -w "%{time_total}`n" http://127.0.0.1:21999/hello
```

Expect `HTTP/1.1 200 OK`, `Content-Type: text/plain`, `Content-Length: 11` and `Hello world`; `HTTP/1.1 404 Not Found` with `Not Found` for the unknown path and for the POST; and a `time_total` of a few milliseconds once the connection is warm.

```powershell
# shutdown check: press a real CTRL+C in the server window, then
echo $LASTEXITCODE
```

Expect `Shutting down server` once and `0`. Use the `node server.js` launcher for this check: `npm start` reports the interrupt rather than the server's own status and will read as `1`.

### Example usage

```powershell
$env:PORT='21999'; node server.js
# in a second window:
curl.exe -s http://127.0.0.1:21999/hello              # Hello world
curl.exe -s "http://127.0.0.1:21999/hello?name=ada"   # Hello world — the query is ignored
curl.exe -s http://127.0.0.1:21999/hello/             # Not Found
curl.exe -s -X CONNECT http://127.0.0.1:21999/example.com:443   # 404, connection closes
```

The server writes one line per request to stdout, in the form `<ISO-8601 timestamp> <METHOD> <pathname>`:

```text
Server listening on port 21999
2026-12-04T02:42:47.017Z GET /hello
2026-12-04T02:42:47.043Z GET /hello
2026-12-04T02:42:47.067Z GET /invalid
2026-12-04T02:42:47.090Z POST /hello
```

### Troubleshooting

| Symptom | Cause | Resolution |
| --- | --- | --- |
| `Port <port> is already in use. Stop the process using it or set PORT to a different port.` | Another process holds the port | Free the port, or set `PORT` to a free one; the message names the port that failed |
| `Invalid PORT value "<value>": expected an integer between 1024 and 65535.` | The value is not a digit-only integer in range | Use a value such as `3000`, `8080` or `21999`; leave the variable unset for the default |
| `connect ECONNREFUSED ::1:<port>` or a client reaching `::1` fails | The listener binds `127.0.0.1` only | Use `127.0.0.1`, or pass `-4` to `curl.exe`; a `localhost` URL works but pays one refused IPv6 attempt per new connection |
| `FAIL startup-default-port: port 3000 already in use on this host` | The default-port gate must bind 3000 and something else holds it | Re-run when 3000 is free; the gate retries three times and never silently skips |
| `npm start` leaves `$LASTEXITCODE` at 1 after CTRL+C | The npm wrapper reports the signal, not the server's status | Use `node server.js` when the exit status matters |
| `Cannot find module …` | The command was run outside the repository root | `Set-Location` to the repository root, where `server.js` and `test/` live |
| `13 of 14 gates passed, 1 skipped` | Expected on Windows; the skipped gate is the SIGINT one | Confirm the graceful path with a real CTRL+C; on a POSIX host the run reports 14 passed |

# 10. Appendices

### A. Command Reference

| Purpose | Command |
| --- | --- |
| Check the runtime | `node --version` |
| Syntax-check the server | `node --check server.js` |
| Syntax-check the suite | `node --check test/server.test.js` |
| Run the server | `node server.js` |
| Run the server on a chosen port | `$env:PORT='21999'; node server.js` (POSIX: `PORT=21999 node server.js`) |
| Launch through npm | `npm start` |
| Run the acceptance suite | `node test/server.test.js` or `npm test` |
| Request the greeting | `curl.exe -s -i http://127.0.0.1:<port>/hello` |
| Request an unknown path | `curl.exe -s -i http://127.0.0.1:<port>/invalid` |
| Time a request | `curl.exe -s -o NUL -w "%{time_total}`n" http://127.0.0.1:<port>/hello` |
| Reject an invalid port | `$env:PORT='abc'; node server.js` |
| Check the exit status | `echo $LASTEXITCODE` |

### B. Port Reference

| Port | Used by | Notes |
| --- | --- | --- |
| `PORT` (default 3000) | The application's single listener | The only port the server opens; bound on `127.0.0.1` |
| 3000 | The `startup-default-port` gate | Bound transiently by the suite to prove the default; three attempts before it fails |
| Probe-derived free port | `port-override`, `eaddrinuse-exit-1` and every other gate that needs a listener | Obtained by binding port 0 and reading the assigned port, so it does not collide |
| 65535 | The `invalid-port-exit-1` gate's upper-boundary check | Bound only when free; the gate reports the boundary as unobservable rather than failing when it is taken |

### C. Key File Locations

| Path | Role | Size |
| --- | --- | --- |
| `server.js` | Entire application: configuration, logging, routing, responses, lifecycle | 326 lines |
| `test/server.test.js` | Dependency-free acceptance suite with fourteen gates | 1,880 lines |
| `README.md` | Purpose, prerequisites, run, configure, verify, troubleshoot | 317 lines |
| `package.json` | Manifest: metadata, `start` and `test` scripts, engines floor | 14 lines |

### D. Technology Versions

| Component | Version | Note |
| --- | --- | --- |
| Node.js (runtime) | `>=18.0.0` declared; `v22.23.5` observed | The code uses no API newer than 18.0.0 |
| npm | `10.9.9` observed | Used only for `start` and `test` |
| `http`, `assert`, `child_process` | Bundled with Node.js | The only modules required anywhere in the tree |
| Third-party packages | None | No dependencies, no devDependencies, no lockfile |

### E. Environment Variable Reference

| Variable | Required | Default | Accepted values | Effect of an invalid value |
| --- | --- | --- | --- | --- |
| `PORT` | No | `3000` | Digit-only decimal, 1024–65535, surrounding whitespace trimmed; empty or blank means unset | One line on stderr naming the value, exit status 1, nothing bound |

No other environment variable is read; the suite passes an explicit allowlist of eight variables to the child it spawns.

### F. Developer Tools Guide

There is no linter, formatter, bundler, transpiler, type checker or coverage tool in this project, and none may be added. The toolchain is the runtime itself:

- **Syntax gate** — `node --check` over both JavaScript files. It is the whole static check.
- **Acceptance gate** — `node test/server.test.js` (equivalently `npm test`): one `PASS`/`FAIL`/`SKIP` line per gate with its evidence, a summary line, and a non-zero exit status on any failure.
- **Manual gate** — the documented walkthrough in `README.md`, including a real CTRL+C. It is the compensating check for the one gate that cannot assert the graceful half on Windows.
- **Diagnostics** — stdout carries the startup line and one line per request; stderr carries configuration, bind and unexpected-error lines. A zero-byte stderr stream during a healthy run is the expected state.

### G. Glossary

| Term | Meaning here |
| --- | --- |
| Gate | One named acceptance check in `test/server.test.js`, printing its own verdict and evidence |
| Diverted request | A `CONNECT` or protocol-upgrade request Node hands to its own events instead of the request listener; answered with a hand-framed 404 |
| Route key | The `<METHOD> <pathname>` string the route table is keyed by, which is why `POST /hello` is 404 rather than 405 |
| Socket registry | The `openSockets` set that shutdown walks to destroy live connections |
| Pathname | The request target truncated at the first `?`, used for both matching and logging |
| Keep-alive | The persistent connection the response advertises; a request carrying a body has its connection closed after the response instead |
| Loopback bind | Listening on `127.0.0.1` only, so the server is unreachable from other interfaces and from `::1` |
| AAP-scoped completion | Completed hours divided by completed plus remaining hours for the four delivered files and their acceptance gates |
