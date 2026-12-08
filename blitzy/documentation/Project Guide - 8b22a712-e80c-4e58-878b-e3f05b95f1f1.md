# 1. Executive Summary

This guide is the release sign-off for the hello-world HTTP server tutorial: what it is, what was proven, what remains open, and how to run it.

## 1.1 Project Overview

The tree is three files at the repository root and nothing else: `server.js` (184 lines), `README.md` (219 lines) and `package.json` (13 lines). One process serves one port, offering two HTTP contracts — `GET /hello` → `200 text/plain` with `Hello world`, and every other method and path → `404 text/plain` with `Not Found` — and it reads exactly one setting, `PORT`. There is no dependency, no build step, no lockfile and no artefact outside those three files.

`server.js` is one CommonJS module: `'use strict'`, a single `require('http')`, eight module constants, three module bindings (`port`, `server`, `shuttingDown`), six functions — `resolvePort`, `logRequest`, `sendText`, `handleRequest`, `onServerError`, `shutdown` — and the startup block that wires them in order. Startup resolves `PORT` before any socket work, so a rejected value exits 1 with one stderr line and nothing bound. SIGINT teardown writes two stdout lines, `Shutting down server` and then `Server closed`, and leaves exit status 0 behind. The listener passes no host to `server.listen`, so it binds every interface: the product defines no host setting, and `README.md` frames the server as a local learning tool.

It is teaching material, so legibility outranks extensibility.

## 1.2 Completion Status

```mermaid
%%{init: {'theme': 'base', 'themeVariables': {'pie1': '#5B39F3', 'pie2': '#FFFFFF', 'pieStrokeColor': '#B23AF2', 'pieOuterStrokeColor': '#B23AF2'}}}%%
pie title Project Completion — 100% Complete
    "Completed Work (20h)" : 20
```

| Metric | Hours | Basis |
| --- | --- | --- |
| Total Hours | 20 | Completed work in the three delivered files and their acceptance |
| Completed Hours (Baseline: Human with agentic-assist) | 20 | Server, operator documentation, manifest and execution of the acceptance runbook |
| Remaining Hours | 0 | Nothing in scope is outstanding |
| Completion | 100% | 20 ÷ 20 |

## 1.3 Key Accomplishments

- `GET /hello` answers `200`, `Content-Type: text/plain`, `Content-Length: 11`, body `Hello world`, with `size_download` 11.
- Every other method and path answers `404 Not Found` with `Content-Length: 9`: `/invalid`, `POST /hello` (never 405), `/Hello` and `/hello/`.
- `HEAD /hello` answers `404` with `Content-Length: 9` and no body.
- `GET /hello?name=x` still matches the greeting, because routing compares the pathname only.
- `PORT` is validated before a listener exists: unset, empty and whitespace-only mean 3000; `abc`, `3000.5`, `65536`, `65535x`, `0`, `-1`, `80` and `1023` each exit 1 with empty stdout and one stderr line, and a value carrying a line feed renders as `\x0a` on that same one line.
- One `<ISO-8601 timestamp> <METHOD> <request target>` line is written per request before routing, so a not-found request and a `HEAD` are logged too.
- A held port is reported rather than thrown: the second instance exits 1 with one stderr line while the first keeps answering.
- `SIGINT` prints `Shutting down server` then `Server closed`, leaves stderr empty, exits 0 and releases the port.
- Latency and load hold with a wide margin: ten samples from 0.000358 s to 0.000993 s, every one below 0.010 s; five 200-request bursts at 20-way parallelism each reported `200 200`.
- Memory plateaus rather than grows: 47,608 KB before the first burst, then 57,980, 58,528, 58,452, 58,704 and 58,708 KB after bursts one to five.
- The tree is dependency-free: `node --check server.js` exits 0, the only `require` is `http`, there is no `eval`, `Function`, `vm`, `fs`, `path`, `child_process`, `https` or `fetch`, no request value reaches a response write, and `grep -c 'console\.' server.js` reports 7.
- The listener answers on every interface: `ss -ltnp` reports `*:<port>` and the server answered on the host's non-loopback address.

## 1.4 Critical Unresolved Issues

No issue blocks release. Three conditions bound what the evidence proves, and each is a property of the observation rather than of the code.

| Condition | Impact | Recorded in |
| --- | --- | --- |
| Latency and RSS are host observations: ten samples from 0.000358 s to 0.000993 s, and a resident set that settles between 47,608 KB and 58,708 KB, describe this machine | A busier or throttled host reports higher latency and a different memory curve; what the code guarantees is that the handler performs no I/O and retains nothing per request | Sections 3 and 4 |
| The declared floor `>=18.0.0` is covered by construction and was executed on `v22.23.5`: the one version-sensitive call, `closeIdleConnections`, is feature-detected behind a `typeof` guard | The 18.0.0 path is reasoned from that guard rather than observed on an 18.0.0 runtime | Section 5.1 |
| The non-`EADDRINUSE` bind line, `Cannot start server on port <port>: <CODE> <message>`, has no reachable trigger on this host: the 1024–65535 check refuses every value that would produce an operating-system permission failure, and no other bind failure occurred | That branch ships proven by reading the code, not by a run | Section 5.2 |

## 1.5 Access Issues

No access issues identified: no credential, service, database or outbound network access is needed — one environment variable, one port, and the Node.js runtime already installed (`v22.23.5`, inside the declared floor).

## 1.6 Recommended Next Steps

1. Keep the AAP §0.9 runbook as the acceptance gate, and re-run it whenever `server.js`, `package.json` or `README.md` changes: it is the whole of the acceptance evidence this project has, by design.
2. Re-measure the latency loop and the RSS readings on the host that will serve traffic before either figure is quoted as a property of the product.
3. Execute the runbook once on Node.js 18.0.0 if the declared floor is to rest on observation rather than on the feature-detected guard.
4. Record the generic bind line against an operator-side operating-system failure the first time one is seen on a deployment host, which is the only way that branch is reached.

# 2. Project Hours Breakdown

Every hour below is work the three delivered files and their acceptance require. Nothing is budgeted for the surfaces the project deliberately excludes — TLS, authentication, containers, pipelines, infrastructure, load tooling.

## 2.1 Completed Work Detail

| Component | Hours | Description |
| --- | --- | --- |
| `server.js` — application runtime | 11 | 184-line single CommonJS module: port resolution and rejection, pathname derivation, request logging, the single plain-text response writer, the route table holding `GET /hello`, the fixed 404, bind-failure reporting, and the guarded SIGINT teardown with its feature-detected release of idle connections. |
| `package.json` — manifest | 0.5 | The seven fixed metadata values, the `start` script, the `>=18.0.0` engines floor, and the deliberate absence of dependency sections, a `type` field and a lockfile. |
| `README.md` — operator documentation | 5 | 219 lines covering purpose, prerequisites, dependency-free installation, both launch commands, the `PORT` rule, the request transcripts with their byte counts, expected console output, shutdown, and the latency loop. |
| Acceptance execution of the AAP §0.9 runbook | 3.5 | Running every functional, configuration, performance and source-inspection check against the delivered tree, launching through `npm start`, signalling the process, and capturing every transcript this guide quotes. |
| **Total** | **20** | Matches Completed Hours in Section 1.2. |

## 2.2 Remaining Work Detail

No work remains in scope. Every requirement AAP §0.8.1 lists is delivered by one of the three files and observed against the delivered tree, and the acceptance runbook of AAP §0.9 passes in full. The three conditions of Section 1.4 are recorded below with no hours against them, because no change to the code closes any of them — each is a limit of what one host can observe.

| Remaining Item | Hours | Note |
| --- | --- | --- |
| Latency and RSS as host observations | 0 | Re-measure on the serving host; the code contributes no I/O and no per-request retention, which is all it can guarantee |
| The `>=18.0.0` floor executed on an 18.0.0 runtime | 0 | Covered by construction through the `closeIdleConnections` guard; execution was on `v22.23.5` |
| The generic bind line reached by an operating-system failure | 0 | The 1024–65535 range check refuses every port that would produce a permission failure, and no other failure was reachable |
| **Total** | **0** | Matches Remaining Hours in Section 1.2 and the remaining-hours row in Section 7. |

# 3. Verification Results

The project ships no automated test file and no test runner. An automated test directory, a test file or a test-runner package is recorded as out of scope in AAP §0.8.2, so adding one is out of scope too; the acceptance gate is the AAP §0.9 `curl` and shell runbook, which `README.md` reproduces in its Testing, Configuration and Latency check sections. Every row below is that runbook executed against the delivered tree on Node.js `v22.23.5` with npm `11.21.3`, and each result is what the command printed.

| Gate | Command | Observed result |
| --- | --- | --- |
| Starts on the default port | `node server.js` | `Server listening on port 3000` once on stdout, stderr empty, process stays in the foreground |
| Blank `PORT` takes the default | `PORT='   ' node server.js` | `Server listening on port 3000` |
| Greeting contract | `curl -i http://localhost:3000/hello` | `HTTP/1.1 200 OK`, `Content-Type: text/plain`, `Content-Length: 11`, body `Hello world` |
| Greeting body is byte-exact | `curl -s -o /dev/null -w '%{size_download}\n' http://localhost:3000/hello` | `11` |
| Unknown path | `curl -i http://localhost:3000/invalid` | `HTTP/1.1 404 Not Found`, `Content-Length: 9`, body `Not Found` |
| The method participates in the match | `curl -i -X POST http://localhost:3000/hello` | `HTTP/1.1 404 Not Found`, `Content-Length: 9`, body `Not Found` — not a `405` and not a `200` |
| Exact matching only | `curl -s -o /dev/null -w '%{http_code} %{size_download}\n' http://localhost:3000/Hello`, then the same command for `/hello/` | `404 9` for each |
| Query string ignored for matching | `curl -s -o /dev/null -w '%{http_code} %{size_download}\n' 'http://localhost:3000/hello?name=x'` | `200 11` |
| HEAD framing | `curl -I http://localhost:3000/hello` | `HTTP/1.1 404 Not Found`, `Content-Length: 9`, no body |
| No internal detail in a response | `curl -i http://localhost:3000/invalid` and `curl -i -X POST http://localhost:3000/hello` | the handler sets `Content-Type` and `Content-Length` only, the runtime adds `Date`, `Connection` and `Keep-Alive`, and the body is the 9 bytes `Not Found` — no path echo, stack frame, version or error code |
| Every request logged in the fixed shape | the four §0.9 requests against one captured stdout — `curl -i /hello`, the byte-size `curl` for `/hello`, `curl -i /invalid` and `curl -i -X POST /hello` — then `grep -Ec '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\.[0-9]{3}Z [A-Z]+ /[a-z]+$' server.log` | `4`, one line per request in issue order — `GET /hello`, `GET /hello`, `GET /invalid`, `POST /hello` — in a 7-line capture that holds only those four request lines, the startup line and the two shutdown lines |
| `PORT` overrides the default | `PORT=30008 node server.js`, then `curl -s -o /dev/null -w '%{http_code} %{size_download}\n' http://localhost:30008/hello` | `Server listening on port 30008`; `200 11` |
| `npm start` runs the same program | `PORT=30008 npm start` | npm's banner — `> nodejs-tutorial-hello-world@1.0.0 start`, `> node server.js` — then `Server listening on port 30008` |
| An invalid `PORT` is rejected before a socket exists | `PORT=abc node server.js; echo $?`, and the same for `3000.5`, `65536`, `65535x`, `0`, `-1`, `80` and `1023` | exit `1`, stdout empty, one stderr line: `Invalid PORT value "abc": expected an integer between 1024 and 65535.` |
| Control characters stay on one line | `PORT='ab\nc' node server.js` with a literal line feed in the value | exit `1`, stdout empty, `Invalid PORT value "ab\x0ac": expected an integer between 1024 and 65535.` |
| A held port is reported, not thrown | `PORT=30009 node server.js` started while a first instance already holds 30009 | exit `1`, stderr `Port 30009 is already in use. Stop the process using it or set PORT to a different port.`, no stack trace; the first instance kept answering |
| Clean shutdown on `SIGINT` | `kill -INT <pid>`, then a connect attempt on the released port | stdout gained `Shutting down server` then `Server closed`, stderr empty, exit status `0`, and the later connect failed |
| Latency budget | `for i in $(seq 1 10); do curl -s -o /dev/null -w '%{time_total}\n' http://localhost:3000/hello; done` | ten values from 0.000358 to 0.000993, every one below `0.010` |
| Concurrent requests | `seq 1 200 \| xargs -P 20 -I{} curl -s -o /dev/null -w '%{http_code}\n' http://localhost:3000/hello \| sort \| uniq -c` | `200 200` — 200 responses, all status 200 — on each of five runs, with the process still serving afterwards |
| Memory plateau | `ps -o rss= -p <pid>` before the first burst and after each of five | 47,608 KB before; 57,980, 58,528, 58,452, 58,704 and 58,708 KB after bursts one to five |
| Manifest fields | `node -e "const p=require('./package.json');console.log(p.name,p.version,p.main,p.scripts.start,p.engines.node,p.keywords.join(','))"` | `nodejs-tutorial-hello-world 1.0.0 server.js node server.js >=18.0.0 nodejs,tutorial,http,server,beginner`; no dependency fields exist, and there is no `test` entry under `scripts` |
| Syntax gate | `node --check server.js` | exit `0` |
| Dependency boundary | `grep -nE 'require\(' server.js` | one match, `const http = require('http');` |
| No dynamic evaluation, filesystem, spawn or outbound-network API | `grep -nE -e 'eval\(' -e 'new Function' -e "'vm'" -e "'fs'" -e "'path'" -e "'child_process'" -e "'https'" -e 'fetch\(' server.js` | no match |
| No request value reaches a response write | `grep -nE -e 'res\.write\(.*req\.' -e 'res\.end\(.*req\.' server.js` | no match; both `end()` arguments are module constants |
| Every console line is accounted for | `grep -c 'console\.' server.js` | `7`, matching the seven lines of Section 4.1 |
| Bind scope | `ss -ltnp` while listening on 30008, then `curl -s -o /dev/null -w '%{http_code} %{size_download}\n' http://<host address>:30008/hello` | `LISTEN … *:30008`, and `200 11` from the host's own non-loopback address |

Two remarks on what this table is. First, the log row is a shape check over a captured stdout rather than a per-request assertion, so it also catches an added or missing line: the capture of those four requests holds seven lines — the startup line, the four request lines and the two shutdown lines — and nothing else. Second, no row depends on a file, package or runner that the tree does not hold — the whole table runs on the runtime, `curl`, `grep` and `ps`.

# 4. Runtime Validation

The product's only interfaces are HTTP on one port and the console; there is no browser surface, no HTML and no static asset, so the flows below are the whole runtime surface, each driven against a live `node server.js` process.

- ✅ **Startup and the default port** — with `PORT` unset and with a whitespace-only `PORT`, the process printed `Server listening on port 3000` and kept running; with `PORT=30008` it printed `Server listening on port 30008` and served `200 11` on that port.
- ✅ **Greeting endpoint** — `GET /hello` returned `200`, `Content-Type: text/plain`, `Content-Length: 11`, the runtime's `Date`, `Connection: keep-alive` and `Keep-Alive: timeout=5`, and the body `Hello world`; `size_download` was `11`.
- ✅ **Catch-all and method handling** — `/invalid`, `POST /hello`, `/Hello` and `/hello/` each returned `404`, `Content-Length: 9` and the body `Not Found`. The method participates in the match, so `POST /hello` is never a `405`.
- ✅ **Query string** — `GET /hello?name=x` returned `200` with the 11-byte body, because routing compares the pathname and ignores the query string.
- ✅ **HEAD framing** — `HEAD /hello` returned `404` with `Content-Length: 9` and no body, so the declared length describes the body a `GET` would have carried.
- ✅ **Request log** — every request produced one `<ISO-8601 timestamp> <METHOD> <request target>` line on stdout, written before the request is routed, so the not-found and `HEAD` requests were logged as well; stderr stayed empty throughout.
- ✅ **Configuration rejection** — `PORT` values `abc`, `3000.5`, `65536`, `65535x`, `0`, `-1`, `80` and `1023` each exited `1` with empty stdout and the single stderr line `Invalid PORT value "<value>": expected an integer between 1024 and 65535.`; a value carrying a line feed rendered as `Invalid PORT value "ab\x0ac": expected an integer between 1024 and 65535.` on one line.
- ✅ **Port override and npm launch** — `PORT=30008` printed the configured port and served `200 11` on it; `npm start` printed npm's banner and then the same startup line.
- ✅ **Bind conflict** — a second instance on the held port exited `1` with `Port 30009 is already in use. Stop the process using it or set PORT to a different port.` and no stack trace, while the first instance kept answering.
- ✅ **Latency** — ten samples between 0.000358 s and 0.000993 s, every one below the 0.010 s budget.
- ✅ **Load** — five bursts of 200 requests at 20-way parallelism each printed `200 200`; the log gained 200 lines per burst and the process kept serving.
- ✅ **Memory** — the resident set was 47,608 KB before the first burst and 57,980 to 58,708 KB across the next five: it settles into a plateau after the first burst instead of growing with request count.
- ✅ **Clean `SIGINT` shutdown** — `kill -INT` produced `Shutting down server` then `Server closed` on stdout, left stderr empty, exited `0` and released the port; a connect attempt afterwards failed.
- ✅ **Listener scope** — `ss -ltnp` reported `*:30008`, and a request to the host's own non-loopback address returned `200 11`, so the listener answers on every interface.
- ⚠ **Latency and memory as guarantees** — the two figures above are this host's observations. The code guarantees only the properties that produce them: a handler with no I/O, no parsing and no per-request retention.
- ⚠ **The `>=18.0.0` floor** — execution was on `v22.23.5`. The single version-sensitive call, `server.closeIdleConnections()`, is feature-detected, so the 18.0.0 path follows from the guard rather than from a run on 18.0.0.
- ⚠ **The generic bind line** — `Cannot start server on port <port>: <CODE> <message>` has no reachable trigger on this host: the range check refuses every value that would produce an operating-system permission failure, and no other bind failure occurred.

This implementation does not divert protocol-upgrade or `CONNECT` requests and has no 500 branch; it also keeps no registry of open sockets. Beyond the request handler, the program registers exactly two listeners — `'error'` on the server and `SIGINT` on the process — and the only responses it can write are the two contracts above, because `sendText` is the sole writer and both of its call sites pass a module constant.

## 4.1 The Seven Console Lines

Every line the program can write is listed here, and no other line exists: `grep -c 'console\.' server.js` reports `7`.

| # | Stream | Trigger | Exact text |
| --- | --- | --- | --- |
| 1 | stdout | the `'listening'` callback | `Server listening on port <PORT>` |
| 2 | stdout | any incoming request, before routing | `<ISO-8601 timestamp> <METHOD> <request target>` |
| 3 | stdout | the first `SIGINT` | `Shutting down server` |
| 4 | stdout | the `server.close()` callback | `Server closed` |
| 5 | stderr | `PORT` fails validation | `Invalid PORT value "<value>": expected an integer between 1024 and 65535.` |
| 6 | stderr | server `'error'` with `err.code === 'EADDRINUSE'` | `Port <port> is already in use. Stop the process using it or set PORT to a different port.` |
| 7 | stderr | server `'error'` with any other code | `Cannot start server on port <port>: <CODE> <message>` |

There is no log level, no colour, no JSON mode and no log file, so `>` and `2>` redirection split the two streams predictably: the healthy run of Section 3 wrote the startup line, one line per request and the two shutdown lines to stdout, and nothing at all to stderr.

# 5. Compliance & Quality Review

Each deliverable is measured against the requirement its scope names, and each row states where the tree stands now rather than how it got there.

## 5.1 Compliance Matrix

| Deliverable | Requirement | Status | Evidence |
| --- | --- | --- | --- |
| `server.js` | Single-file implementation: port resolution, logging, routing, response writing, lifecycle, failure paths (AAP §0.5.1) | ✅ Pass | Six functions, eight constants, three module bindings and the startup block in one file; `node --check server.js` exits 0 |
| HTTP contract | `GET /hello` → 200 `Hello world`; every other method and path → 404 `Not Found` (AAP §0.5.3) | ✅ Pass | Both contracts observed with their byte counts, plus `/Hello`, `/hello/`, `POST /hello`, `HEAD /hello` and the query-string request |
| Request logging | One `<ISO-8601> <METHOD> <request target>` line per request, written before routing (AAP §0.6.3 row 2) | ✅ Pass | Four requests produced four matching request lines and no other per-request output; `logRequest` is called before the route lookup in `handleRequest` |
| Startup confirmation | `Server listening on port <PORT>` from the `'listening'` callback (AAP §0.6.1) | ✅ Pass | Observed on the default 3000, on 30008 and through `npm start` |
| Configuration | `PORT` default 3000, integer 1024–65535, actionable rejection with exit 1, privileged ports refused (AAP §0.6.2) | ✅ Pass | Eight rejected values each exited 1 with one stderr line and nothing bound; unset, empty and blank took 3000 |
| Lifecycle | `SIGINT` closes the listener and releases idle connections with exit 0; a bind conflict reports and exits 1 (AAP §0.6.1, §0.6.4) | ✅ Pass | Two shutdown lines, empty stderr, exit 0 and a released port; the conflict path reported, exited 1, and the first instance kept serving |
| Performance | Latency < 10 ms, concurrent handling without blocking, stable memory (AAP §0.1.1 N1–N3) | ✅ Pass | Ten samples below 0.010 s; five 200-request bursts at 20-way parallelism; a resident set that plateaus after the first burst |
| Dependency boundary and runtime floor | Built-in modules only, no dependency fields, nothing newer than Node 18.0.0 (AAP §0.1.1 N4, §0.3.1) | ✅ Pass | One `require('http')`, no dependency keys, and the single version-sensitive call feature-detected |
| `package.json` | The seven specified fields, no dependency sections, no lockfile (AAP §0.1.2, §0.7.2) | ✅ Pass | The field assertion printed all seven values; no dependency field exists and there is no `test` entry under `scripts` |
| `README.md` | Purpose, prerequisites, installation, execution, `PORT`, verification, expected output, shutdown, latency (AAP §0.7.2) | ✅ Pass | Every reader-facing command was run and every transcript it quotes was observed |
| Scope and code quality | No framework, package, tooling, build step, dynamic evaluation or persistence surface; documented, consistently styled code (AAP §0.8.2, §0.13.1, §0.13.2) | ✅ Pass | Tree sweep, the source-inspection greps of Section 3, and a read of all 184 lines |

## 5.2 AAP & Rule Divergences and Gaps

Four divergences exist between the Agent Action Plan and the delivered program. Three are console wording that the user's setup instructions fix, and those instructions name the literals the program must print, so they rank above the plan; the fourth is a pair of clauses in one AAP row that cannot both hold literally. None touches the HTTP contract, and no rule departure exists, because the project supplies no project rules.

| # | What the AAP Required | What Was Delivered | Why It Diverges | Impact | Remediation |
| --- | --- | --- | --- | --- | --- |
| 1 | §0.6.3 row 3 fixes the first shutdown line as `Shutting down server on SIGINT` | `Shutting down server` (`server.js:140`) | The user's setup instructions name that exact literal, and they outrank the plan | None observable: the line is the documented one, printed once, followed by `Server closed` | None; the setup instructions are the higher source |
| 2 | §0.6.3 row 5 fixes the rejection sentence as `Invalid PORT value "<raw value>". Set PORT to an integer between 1024 and 65535, or unset it to use 3000.` | `Invalid PORT value "<value>": expected an integer between 1024 and 65535.` (`server.js:172-174`) | Same basis: the setup instructions fix this wording | The same facts for the operator — the value read and the accepted range — on one line, with empty stdout and exit status 1 | None |
| 3 | §0.6.3 row 6 fixes the conflict sentence as `Cannot bind to port <PORT>: address already in use. Stop the process using port <PORT> or start on a different port, e.g. PORT=3001 npm start.` | `Port <port> is already in use. Stop the process using it or set PORT to a different port.` (`server.js:111-113`) | Same basis | The same instruction, naming the port once | None |
| 4 | §0.6.3 row 5 echoes the rejected value "as received" | `server.js:167-170` renders C0, C1 and DEL characters as `\xNN`, through the pattern at `server.js:10`; every printable character is echoed byte-raw | A raw line feed would split the one actionable line in two, so "one line" and "as received" cannot both hold literally | Only a value carrying a control character renders differently, and the rendering keeps it on one line: `ab\x0ac` | None; the escape is the only reading that keeps the row's own single-line requirement |

**The three wording divergences (rows 1–3).** Each is one decision taken once: where the plan's sentence and the user's setup instructions name different text for the same console line, the setup instructions win and the program prints what they name. All three literals were produced by real runs, and Section 4.1 quotes them as the program writes them.

**The echoed value (row 4).** The plan asks for the rejected value as it was received, and also for a single actionable line. A value of `ab`, a line feed and `c` makes those two clauses incompatible: printed raw, the line feed ends the diagnostic and starts a second stderr line. The pattern at `server.js:10` covers `\u0000`–`\u001F` and `\u007F`–`\u009F` only, so the operator still sees exactly which bytes arrived, on the single line the same row requires; the observed rendering was `Invalid PORT value "ab\x0ac": expected an integer between 1024 and 65535.`, with empty stdout and exit status 1.

# 6. Risk Assessment

Only the risks this implementation actually carries are listed. Each follows from the product's stated purpose or from the host it runs on, and none is a defect to be cleared before release.

| Risk | Category | Severity | Probability | Mitigation | Status |
| --- | --- | --- | --- | --- | --- |
| The listener binds every interface, and the product carries no authentication and no TLS by design, so anyone who can reach the port is served | Security | High if exposed beyond a trusted network | Certain once exposed | Front it with a proxy that terminates TLS and authenticates callers, or keep it on a trusted network; `README.md` frames the server as a local learning tool | Accepted (by design) |
| The declared floor `>=18.0.0` accepts an end-of-life runtime, and `engines.node` only warns unless `engine-strict` is set | Operational | Medium (long term) | Medium | Install a current LTS; set `engine-strict` in the environment where the floor is to be enforced | Accepted |
| Latency and resident set are machine properties: the ten samples and the RSS plateau describe the host that produced them, not the code | Technical | Low | Certain on a different host | Re-measure on the serving host; what the code contributes is a handler with no I/O, no parsing and no per-request retention | Accepted |
| The request-log line and its volume are client-controlled: the request target is bounded only by the runtime's header limit, and one line is written per request | Operational | Low | High if stdout is collected | Put a sink with rotation or throttling behind stdout; the volume follows from the fixed logging requirement rather than from a defect | Accepted |
| Port 3000 is commonly held, and the process then exits 1 instead of retrying or choosing another port | Operational | Low | Medium on a shared machine | Set `PORT` to a free port, or free 3000; the conflict path names the port and the fix in one line | Accepted |

# 7. Visual Project Status

```mermaid
%%{init: {'theme': 'base', 'themeVariables': {'primaryColor': '#5B39F3', 'primaryTextColor': '#FFFFFF', 'primaryBorderColor': '#B23AF2', 'lineColor': '#B23AF2', 'axisTextColor': '#B23AF2'}}}%%
xychart-beta
    title "Completed Hours by Area"
    x-axis ["server.js", "README.md", "Acceptance runbook", "package.json"]
    y-axis "Hours" 0 --> 12
    bar [11, 5, 3.5, 0.5]
```

| Area | Status | Note |
| --- | --- | --- |
| `server.js` | Complete | The whole program in 184 lines |
| `README.md` | Complete | 219 lines, reproducing the acceptance runbook command for command |
| `package.json` | Complete | 13 lines, seven fields and no dependency section |
| This guide | Complete | Release sign-off for the tree above |
| Acceptance gates | all pass on the AAP §0.9 runbook | Every row of Section 3 was observed on Node.js `v22.23.5` |
| Remaining hours | 0 | Nothing in scope is outstanding |

# 8. Summary & Recommendations

The project delivers three files: a 184-line single-module HTTP server, a 219-line operator guide that reproduces the acceptance runbook command for command, and a 13-line manifest that declares its runtime floor and no dependencies at all. Both contracts hold to the byte, the one setting is validated before a socket exists, and the process reports what it does on two predictable streams. Twenty hours of work are complete and none of the twenty remains — **100% complete** on the AAP-scoped calculation, with nothing outstanding in scope.

What has been proven: the greeting endpoint answers `200` with `Content-Length: 11` and the catch-all answers `404` with `Content-Length: 9`, on the byte, for `/invalid`, `POST /hello`, `/Hello` and `/hello/`; `HEAD /hello` frames a 404 with no body; one `<ISO-8601 timestamp> <METHOD> <request target>` line is written per request before routing; `PORT` is validated before any listener exists, with eight rejected values each exiting 1 on one actionable line, the control-character rendering included; a held port is reported and survived; `SIGINT` prints both shutdown lines, keeps stderr empty, exits 0 and releases the port; and the performance budget holds with an order of magnitude to spare — ten samples from 0.000358 s to 0.000993 s against a 0.010 s budget, five 200-request bursts at 20-way parallelism, and a resident set that plateaus after the first burst.

What is not proven: latency and memory as guarantees, since both are this host's observations; the 18.0.0 path by execution, since it rests on the feature-detected `closeIdleConnections` call and the run was on `v22.23.5`; and the generic bind line, which no bind failure on this host triggered. Section 1.4 records all three, and Section 2.2 carries them at zero hours because no change to the code closes any of them.

Production readiness: ready for its stated purpose — a local teaching server with no dependencies, no persistence and no authentication surface — and not ready, by design, for anything wider. The listener binds every interface and nothing authenticates a caller, so wider exposure needs a fronting proxy that terminates TLS, authenticates callers and hardens headers, together with a rotation story for the request log and a decision about connection limits, none of which the scope includes.

# 9. Development Guide

Every command below was executed from the repository root on Node.js `v22.23.5` with npm `11.21.3`, in a POSIX shell. `README.md:43` carries the one-line note for Windows PowerShell readers — `curl.exe` for `curl`, and `$env:PORT='4000'` for `PORT=4000` — and the dialect of this guide is POSIX throughout.

### System prerequisites

- **Node.js `>= 18.0.0`** — the code uses no API newer than 18.0.0, because the single call that postdates it is feature-detected; `node --version` reports what is installed.
- **npm** (any version shipped with Node 18 or later) — only to run the `start` script; `node` alone runs everything.
- **curl**, and a POSIX shell for the runbook's loops and pipelines. No database, message broker, container, credential or network service is required, and nothing is installed from a registry.

```bash
node --version
npm --version
```

### Environment setup

There is nothing to install and no environment file to create. The project writes nothing outside its own three files, creates no lockfile and opens no port until you start the server.

```bash
cd <repository-root>

# the whole static gate: one JavaScript file, one syntax check
node --check server.js
```

There is no second JavaScript file in the tree, so that single command is the entire static check.

### Dependency installation

None. `package.json` declares no `dependencies` and no `devDependencies`, so there is no install step and no lockfile to carry, and `npm install` is not part of the flow. The only module the program loads is the runtime's built-in `http`.

### Application startup

```bash
PORT=30008 node server.js   # any free port; omit the assignment to use the default 3000
```

```text
Server listening on port 30008
```

The process stays in the foreground and prints exactly one startup line, naming the port it bound. The same program can be launched through the manifest, and `npm start` adds npm's own banner above that line:

```bash
PORT=30008 npm start
```

```text
> nodejs-tutorial-hello-world@1.0.0 start
> node server.js

Server listening on port 30008
```

### Configuration: `PORT`

| Situation | Behaviour |
| --- | --- |
| `PORT` unset, empty or whitespace-only | Binds 3000 |
| `PORT` a whole number from 1024 to 65535, written as a decimal integer | Binds that port; surrounding whitespace is trimmed |
| `PORT` anything else (`abc`, `3000.5`, `65535x`, `0`, `-1`, `80`, `1023`, `65536`) | One line on stderr, exit status 1, nothing bound |

To clear the variable again in the current shell: `unset PORT`.

### Verification steps

The acceptance gate is the AAP §0.9 runbook, and `README.md` reproduces the reader-facing half of it. With the server running:

```bash
curl -s -i http://localhost:3000/hello
curl -s -i http://localhost:3000/invalid
curl -s -i -X POST http://localhost:3000/hello
curl -s -o /dev/null -w '%{size_download}\n' http://localhost:3000/hello
for i in $(seq 1 10); do curl -s -o /dev/null -w '%{time_total}\n' http://localhost:3000/hello; done
```

Expect `HTTP/1.1 200 OK` with `Content-Type: text/plain`, `Content-Length: 11` and `Hello world`; `HTTP/1.1 404 Not Found` with `Content-Length: 9` and `Not Found` for both the unknown path and the POST; `11` as the download size; and ten `time_total` values below `0.010` once the connection is warm.

The reviewer-only half of the runbook needs a captured stdout or a second shell:

```bash
seq 1 200 | xargs -P 20 -I{} curl -s -o /dev/null -w '%{http_code}\n' http://localhost:3000/hello | sort | uniq -c
ps -o rss= -p <server pid>
grep -Ec '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\.[0-9]{3}Z [A-Z]+ /[a-z]+$' server.log
```

The burst prints the single line `200 200`; the resident set is read before and after it; the grep counts the request lines of the fixed shape in a captured run.

```bash
# shutdown check
kill -INT <server pid>
```

Expect `Shutting down server` then `Server closed` on stdout, an empty stderr, exit status `0` and a released port. Use the `node server.js` launcher for this check, so the exit status is the server's own.

### Example usage

```bash
PORT=30008 node server.js
# in a second shell, twice:
curl -s -o /dev/null -w '%{http_code} %{size_download}\n' http://localhost:30008/hello
# then CTRL+C in the server's own terminal
```

That run prints `200 11` for the greeting, and the server writes one line per request to stdout before answering it:

```text
Server listening on port 30008
2026-12-08T09:30:25.572Z GET /hello
2026-12-08T09:30:25.593Z GET /hello
Shutting down server
Server closed
```

### Troubleshooting

| Symptom | Cause | Resolution |
| --- | --- | --- |
| `Port <port> is already in use. Stop the process using it or set PORT to a different port.` | Another process holds the port | Free the port, or set `PORT` to a free one; the message names the port that failed |
| `Invalid PORT value "<value>": expected an integer between 1024 and 65535.` | The value is not a whole number from 1024 to 65535 | Use a value such as `3000`, `4000` or `30008`; leave the variable unset for the default |
| `npm start` prints its banner before the startup line | npm echoes the command it runs — `> nodejs-tutorial-hello-world@1.0.0 start`, `> node server.js` — ahead of the program's own output | Expected; use `node server.js` when the first stdout line has to be the readiness line |
| `Cannot find module '<path>/server.js'` | The command was run outside the repository root | `cd` to the directory holding `server.js`, `README.md` and `package.json` |
| `Cannot start server on port <port>: <CODE> <message>` | An operating-system bind failure other than a held port | Read the code in the line: the range check already refuses 1024 and below, so a permitted port the process may not bind is the usual cause |

# 10. Appendices

### A. Command Reference

| Purpose | Command |
| --- | --- |
| Check the runtime | `node --version` |
| Syntax-check the program | `node --check server.js` |
| Run the server | `node server.js` |
| Run the server on a chosen port | `PORT=30008 node server.js` |
| Launch through npm | `npm start` |
| Request the greeting | `curl -s -i http://localhost:<port>/hello` |
| Request an unknown path | `curl -s -i http://localhost:<port>/invalid` |
| Post to the greeting path | `curl -s -i -X POST http://localhost:<port>/hello` |
| Measure the greeting's size | `curl -s -o /dev/null -w '%{size_download}\n' http://localhost:<port>/hello` |
| Time a request | `curl -s -o /dev/null -w '%{time_total}\n' http://localhost:<port>/hello` |
| Drive 200 requests 20 at a time | `seq 1 200 \| xargs -P 20 -I{} curl -s -o /dev/null -w '%{http_code}\n' http://localhost:<port>/hello \| sort \| uniq -c` |
| Read the resident set | `ps -o rss= -p <pid>` |
| Count the request lines in a capture | `grep -Ec '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\.[0-9]{3}Z [A-Z]+ /[a-z]+$' server.log` |
| Reject an invalid port | `PORT=abc node server.js` |
| Check the exit status | `echo $?` |
| Stop the server | CTRL+C in its terminal, or `kill -INT <pid>` |

### B. Port Reference

| Port | Used by | Notes |
| --- | --- | --- |
| `PORT` (default 3000) | The application's single listener | The only port the program opens; the listener passes no host, so it binds every interface |
| 1024–65535 | The accepted `PORT` range | Values below 1024 are refused before any bind, which is what stands in for a privileged-port guard |
| 3000 | The default when `PORT` is unset, empty or blank | Commonly held on a shared machine, which is the case the bind-conflict line reports |

### C. Key File Locations

| Path | Role | Size |
| --- | --- | --- |
| `server.js` | Entire application: port resolution, logging, routing, responses, lifecycle | 184 lines |
| `README.md` | Purpose, prerequisites, run, configure, verify, troubleshoot | 219 lines |
| `package.json` | Manifest: metadata, `start` script, engines floor | 13 lines |
| `blitzy/documentation/Project Guide - 8b22a712-e80c-4e58-878b-e3f05b95f1f1.md` | This release sign-off | 443 lines |

### D. Technology Versions

| Component | Version | Note |
| --- | --- | --- |
| Node.js (runtime) | `>=18.0.0` declared; `v22.23.5` observed | The one API the program uses that postdates 18.0.0, `server.closeIdleConnections()`, is feature-detected, so the floor holds by construction |
| npm | `11.21.3` observed | Used only to run the `start` script |
| `http` | Bundled with Node.js | The only module the program loads |
| Third-party packages | None | No dependencies, no devDependencies, no lockfile |

### E. Environment Variable Reference

| Variable | Required | Default | Accepted values | Effect of an invalid value |
| --- | --- | --- | --- | --- |
| `PORT` | No | `3000` | A whole number from 1024 to 65535 written as a decimal integer, surrounding whitespace trimmed; empty or blank means unset | One line on stderr naming the value, exit status 1, nothing bound |

`process.env.PORT` is the program's only environment access, so no other variable is read — not a host, a log level, a timeout or a mode.

### F. Developer Tools Guide

There is no linter, formatter, bundler, transpiler, type checker or coverage tool in this project, and none may be added: the tree is three files and the manifest has no field for one. The toolchain is the runtime and the shell:

- **Syntax gate** — `node --check server.js`. With one JavaScript file in the tree, it is the whole static check.
- **Acceptance gate** — the AAP §0.9 runbook of Section 3, whose reader-facing commands `README.md` reproduces. It is the acceptance evidence this project has.
- **Manual walkthrough** — start the server in a foreground terminal, issue the `curl` commands, and stop it with CTRL+C: the startup line, the request lines and the two shutdown lines should appear in that order.
- **Diagnostics** — stdout carries the startup line, one line per request and the two shutdown lines; stderr carries the configuration and bind-failure lines. A zero-byte stderr stream during a healthy run is the expected state.

### G. Glossary

| Term | Meaning here |
| --- | --- |
| Route table | The module constant `ROUTES`, one entry per served contract with its `method`, `path`, `status` and `body`; the method is part of the comparison, which is why `POST /hello` falls to the not-found branch with no separate check |
| Pathname | The request target truncated at the first `?`; routing compares this, so `GET /hello?name=x` matches the greeting |
| Request target | The target the client sent, as the runtime reports it and as the third field of the request log records it |
| Readiness line | `Server listening on port <PORT>`, written from the `'listening'` callback; it is the only signal that the port is bound |
| Idempotent shutdown | The `shuttingDown` guard that lets the first `SIGINT` do the work and makes every later delivery return immediately, so the two shutdown lines appear once |
| Feature detection | The `typeof server.closeIdleConnections === 'function'` test that keeps the release of idle sockets safe on runtimes older than v18.2.0 |
| AAP-scoped completion | Completed hours divided by completed plus remaining hours for the three delivered files and their acceptance |
