# 1. Executive Summary

This guide is the release sign-off for the hello-world HTTP server tutorial: what it is, what was proven, what remains open, and how to run it.

## 1.1 Project Overview

The tree is three files at the repository root and nothing else: `server.js` (214 lines), `README.md` (230 lines) and `package.json` (13 lines). One process serves one port, offering two HTTP contracts — `GET /hello` → `200 text/plain` with `Hello world`, and every other method and path → `404 text/plain` with `Not Found` — and it reads exactly one setting, `PORT`. There is no dependency, no build step, no lockfile and no artefact outside those three files.

`server.js` is one CommonJS module: `'use strict'`, a single `require('http')`, seven module constants (`server.js:5-11`), four module bindings — `server`, `shuttingDown` and `forceCloseTimer`, declared `let` at `server.js:14-16`, and `const port`, resolved at `server.js:196` — seven functions — `resolvePort`, `escapeUnprintable` (`server.js:54-62`), `logRequest`, `sendText`, `handleRequest`, `onServerError`, `shutdown` — and the startup block that wires them in order. Startup resolves `PORT` before any socket work, so a rejected value exits 1 with one stderr line and nothing bound. SIGINT teardown writes `Shutting down server on SIGINT` and then, once the listener has closed, `Server closed`, and the close callback sets exit status 0 for every close it receives (`server.js:165-169`); the two bind-failure paths write their own stderr line and leave status 1 (`server.js:131-140`). The listener passes no host to `server.listen`, so it binds every interface: the product defines no host setting, and `README.md` frames the server as a local learning tool.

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
- `PORT` is validated before a listener exists: unset, empty and whitespace-only mean 3000; `abc`, `3000.5`, `65536`, `65535x`, `0`, `-1`, `80` and `1023` each exit 1 with empty stdout and the one stderr line `Invalid PORT value "<raw value>". Set PORT to an integer between 1024 and 65535, or unset it to use 3000.`, which quotes the value it read, with every character outside printable ASCII written `\xNN` (or `\uNNNN` above the byte range), so a value carrying a control character still produces exactly one line.
- One `<ISO-8601 timestamp> <METHOD> <request target>` line is written per request before routing, so a not-found request and a `HEAD` are logged too.
- A held port is reported rather than thrown: the second instance exits 1 with one stderr line while the first keeps answering.
- `SIGINT` prints `Shutting down server on SIGINT` then `Server closed`, leaves stderr empty, exits 0 and releases the port.
- A client that connects and sends nothing does not hold the stop open: the one-second grace expires, whatever is still connected is dropped and the close completes, so both shutdown lines appear and the process exits 0.
- Latency and load hold with a wide margin: ten samples from 0.000451 s to 0.001065 s, every one below 0.010 s; five 200-request bursts at 20-way parallelism each reported `200 200`.
- Memory plateaus rather than grows: 50,096 KB before the first burst, then 58,148, 58,516, 58,928, 59,080 and 59,344 KB after bursts one to five — one rise as the process warms up, then about 1,200 KB of drift while a thousand requests are served.
- The tree is dependency-free: `node --check server.js` exits 0, the only `require` is `http`, there is no `eval`, `Function`, `vm`, `fs`, `path`, `child_process`, `https` or `fetch`, no request value reaches a response write, and `grep -c 'console\.' server.js` reports 7.
- The listener answers on every interface: `ss -ltnp` reports `*:<port>` and the server answered on the host's non-loopback address.

## 1.4 Critical Unresolved Issues

No issue blocks release. Three conditions bound what the evidence proves, and each is a property of the observation rather than of the code.

| Condition | Impact | Recorded in |
| --- | --- | --- |
| Latency and RSS are host observations: ten samples from 0.000451 s to 0.001065 s, and a resident set that settles between 50,096 KB and 59,344 KB, describe this machine | A busier or throttled host reports higher latency and a different memory curve; what the code guarantees is that the handler performs no I/O and retains nothing per request | Sections 3 and 4 |
| The declared floor `>=18.0.0` is covered by construction and was executed on `v22.23.5`: the two version-sensitive calls, `closeIdleConnections` and `closeAllConnections`, are each feature-detected behind a `typeof` guard (`server.js:177-179`, `server.js:187-192`) | The 18.0.0 path is reasoned from those guards rather than observed on an 18.0.0 runtime | Section 5.1 |
| The non-`EADDRINUSE` bind line, `Cannot start server on port <PORT>: <CODE> <message>`, has no trigger the program's own settings can reach: the 1024–65535 check refuses every value that would produce an operating-system permission failure, and every run recorded here executed as uid 0. It has been captured twice by inducing the refusal from outside the program — `EACCES` on port 5000 under a preload shim that makes the kernel refuse every bind, quoted in `README.md:202-207` as `Cannot start server on port 5000: EACCES listen EACCES: permission denied 0.0.0.0:5000` with empty stdout and exit 1, and `EMFILE` on port 30650 under `bash -c 'ulimit -n 21; exec env PORT=30650 node server.js'`, which printed `Cannot start server on port 30650: EMFILE listen EMFILE: too many open files 0.0.0.0:30650`, one stderr line, empty stdout, exit 1 and no stack trace | The branch is proven by two induced runs rather than by an unaided one: an operator sees it only where the operating system refuses a bind the range check permits | Section 4 |

## 1.5 Access Issues

No access issues identified: no credential, service, database or outbound network access is needed — one environment variable, one port, and the Node.js runtime already installed (`v22.23.5`, inside the declared floor).

## 1.6 Recommended Next Steps

1. Keep the AAP §0.9 runbook as the acceptance gate, and re-run it whenever `server.js`, `package.json` or `README.md` changes: it is the whole of the acceptance evidence this project has, by design.
2. Re-measure the latency loop and the RSS readings on the host that will serve traffic before either figure is quoted as a property of the product.
3. Execute the runbook once on Node.js 18.0.0 if the declared floor is to rest on observation rather than on the feature-detected guards.
4. The generic bind line has since been captured under two induced refusals (Section 1.4); record it against an operator-side operating-system failure if one is seen on a deployment host, which remains the only unaided way that branch is reached.

# 2. Project Hours Breakdown

Every hour below is work the three delivered files and their acceptance require. Nothing is budgeted for the surfaces the project deliberately excludes — TLS, authentication, containers, pipelines, infrastructure, load tooling.

## 2.1 Completed Work Detail

| Component | Hours | Description |
| --- | --- | --- |
| `server.js` — application runtime | 11 | 214-line single CommonJS module: port resolution and rejection, pathname derivation, request logging, the single plain-text response writer, the route table holding `GET /hello`, the fixed 404, bind-failure reporting, and the guarded SIGINT teardown with its feature-detected release of idle connections, bounded by a one-second grace that drops whatever is still connected. |
| `package.json` — manifest | 0.5 | The seven fixed metadata values, the `start` script, the `>=18.0.0` engines floor, and the deliberate absence of dependency sections, a `type` field and a lockfile. |
| `README.md` — operator documentation | 5 | 230 lines covering purpose, prerequisites, dependency-free installation, both launch commands, the `PORT` rule, the request transcripts with their byte counts, expected console output with all seven console lines and the escaping they apply to non-printable input, shutdown, the port-in-use diagnostic, the generic bind-failure sentence, and the latency loop. |
| Acceptance execution of the AAP §0.9 runbook | 3.5 | Running every functional, configuration, performance and source-inspection check against the delivered tree, launching through `npm start`, signalling the process, and capturing every transcript this guide quotes. |
| **Total** | **20** | Matches Completed Hours in Section 1.2. |

## 2.2 Remaining Work Detail

No work remains in scope. Every requirement AAP §0.8.1 lists is delivered by one of the three files and observed against the delivered tree, and the acceptance runbook of AAP §0.9 passes in full. The three conditions of Section 1.4 are recorded below with no hours against them, because no change to the code closes any of them — each is a limit of what one host can observe.

| Remaining Item | Hours | Note |
| --- | --- | --- |
| Latency and RSS as host observations | 0 | Re-measure on the serving host; the code contributes no I/O and no per-request retention, which is all it can guarantee |
| The `>=18.0.0` floor executed on an 18.0.0 runtime | 0 | Covered by construction through the `closeIdleConnections` and `closeAllConnections` guards; execution was on `v22.23.5` |
| The generic bind line reached by an operating-system failure | 0 | Reached twice under a refusal induced from outside the program — a preload shim on 5000 and a lowered file-descriptor limit on 30650 — and never by a setting the program exposes; Section 1.4 records both runs |
| **Total** | **0** | Matches Remaining Hours in Section 1.2 and the remaining-hours row in Section 7. |

# 3. Verification Results

The project ships no automated test file and no test runner. An automated test directory, a test file or a test-runner package is recorded as out of scope in AAP §0.8.2, so adding one is out of scope too; the acceptance gate is the AAP §0.9 `curl` and shell runbook, which `README.md` reproduces in its Testing, Configuration and Latency check sections. Every row below is that runbook executed against the delivered tree on Node.js `v22.23.5` with npm `11.21.3`, and each result is what the command printed. The rows were re-executed for this record against servers started on ports 30646 and 30647, which is the port each command below names. The two rows that bind the default port 3000 were not repeated on this host, where port 3000 is shared with other work and cannot be partitioned: their port resolution was re-verified here without binding the socket — with `PORT` unset and with a whitespace-only value the program resolves 3000 — and the readiness line they quote is the delivery's own observation of this same handler from a run made when the default port was free.

| Gate | Command | Observed result |
| --- | --- | --- |
| Starts on the default port | `node server.js` | `Server listening on port 3000` once on stdout, stderr empty, process stays in the foreground |
| Blank `PORT` takes the default | `PORT='   ' node server.js` | `Server listening on port 3000` |
| Greeting contract | `curl -i http://localhost:30646/hello` | `HTTP/1.1 200 OK`, `Content-Type: text/plain`, `Content-Length: 11`, body `Hello world` |
| Greeting body is byte-exact | `curl -s -o /dev/null -w '%{size_download}\n' http://localhost:30646/hello` | `11` |
| Unknown path | `curl -i http://localhost:30646/invalid` | `HTTP/1.1 404 Not Found`, `Content-Length: 9`, body `Not Found` |
| The method participates in the match | `curl -i -X POST http://localhost:30646/hello` | `HTTP/1.1 404 Not Found`, `Content-Length: 9`, body `Not Found` — not a `405` and not a `200` |
| Exact matching only | `curl -s -o /dev/null -w '%{http_code} %{size_download}\n' http://localhost:30646/Hello`, then the same command for `/hello/` | `404 9` for each |
| Query string ignored for matching | `curl -s -o /dev/null -w '%{http_code} %{size_download}\n' 'http://localhost:30646/hello?name=x'` | `200 11` |
| HEAD framing | `curl -I http://localhost:30646/hello` | `HTTP/1.1 404 Not Found`, `Content-Length: 9`, no body |
| No internal detail in a response | `curl -i http://localhost:30646/invalid` and `curl -i -X POST http://localhost:30646/hello` | the handler sets `Content-Type` and `Content-Length` only, the runtime adds `Date`, `Connection` and `Keep-Alive`, and the body is the 9 bytes `Not Found` — no path echo, stack frame, version or error code |
| Every request logged in the fixed shape | the four §0.9 requests against one captured stdout — `curl -i /hello`, the byte-size `curl` for `/hello`, `curl -i /invalid` and `curl -i -X POST /hello` — then `grep -Ec '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\.[0-9]{3}Z [A-Z]+ /[a-z]+$' server.log` | `4`, one line per request in issue order — `GET /hello`, `GET /hello`, `GET /invalid`, `POST /hello` — in a 7-line capture that holds only those four request lines, the startup line and the two shutdown lines |
| `PORT` overrides the default | `PORT=30646 node server.js`, then `curl -s -o /dev/null -w '%{http_code} %{size_download}\n' http://localhost:30646/hello` | `Server listening on port 30646`; `200 11` |
| `npm start` runs the same program | `PORT=30646 npm start` | npm's banner — `> nodejs-tutorial-hello-world@1.0.0 start`, `> node server.js` — then `Server listening on port 30646` |
| An invalid `PORT` is rejected before a socket exists | `PORT=abc node server.js; echo $?`, and the same for `3000.5`, `65536`, `65535x`, `0`, `-1`, `80` and `1023` | exit `1`, stdout empty, one stderr line: `Invalid PORT value "abc". Set PORT to an integer between 1024 and 65535, or unset it to use 3000.` |
| A control character stays on one line | `PORT=$'ab\tc' node server.js`, with a literal tab in the value | exit `1`, stdout empty and exactly one stderr line, `Invalid PORT value "ab\x09c". Set PORT to an integer between 1024 and 65535, or unset it to use 3000.` — the tab written `\x09`, so the diagnostic stays one line |
| A held port is reported, not thrown | `PORT=30646 node server.js` started while a first instance already holds 30646 | exit `1`, stderr `Cannot bind to port 30646: address already in use. Stop the process using port 30646 or start on a different port, e.g. PORT=3001 npm start.`, no stack trace; the first instance kept answering |
| Clean shutdown on `SIGINT` | `kill -INT <pid>`, then a connect attempt on the released port | stdout gained `Shutting down server on SIGINT` then `Server closed`, stderr empty, exit status `0`, and the later connect failed |
| Latency budget | `for i in $(seq 1 10); do curl -s -o /dev/null -w '%{time_total}\n' http://localhost:30646/hello; done` | ten values from 0.000451 to 0.001065, every one below `0.010` |
| Concurrent requests | `seq 1 200 \| xargs -P 20 -I{} curl -s -o /dev/null -w '%{http_code}\n' http://localhost:30646/hello \| sort \| uniq -c` | `200 200` — 200 responses, all status 200 — on each of five runs, with the process still serving afterwards |
| Memory plateau | `ps -o rss= -p <pid>` before the first burst and after each of five | 50,096 KB before; 58,148, 58,516, 58,928, 59,080 and 59,344 KB after bursts one to five |
| Manifest fields | `node -e "const p=require('./package.json');console.log(p.name,p.version,p.main,p.scripts.start,p.engines.node,p.keywords.join(','))"` | `nodejs-tutorial-hello-world 1.0.0 server.js node server.js >=18.0.0 nodejs,tutorial,http,server,beginner`; no dependency fields exist, and there is no `test` entry under `scripts` |
| Syntax gate | `node --check server.js` | exit `0` |
| Dependency boundary | `grep -nE 'require\(' server.js` | one match, `const http = require('http');` |
| No dynamic evaluation, filesystem, spawn or outbound-network API | `grep -nE -e 'eval\(' -e 'new Function' -e "'vm'" -e "'fs'" -e "'path'" -e "'child_process'" -e "'https'" -e 'fetch\(' server.js` | no match |
| No request value reaches a response write | `grep -nE -e 'res\.write\(.*req\.' -e 'res\.end\(.*req\.' server.js` | no match; both `end()` arguments are module constants |
| Every console line is accounted for | `grep -c 'console\.' server.js` | `7`, matching the seven lines of Section 4.1 |
| Bind scope | `ss -ltnp` while listening on 30646, then `curl -s -o /dev/null -w '%{http_code} %{size_download}\n' http://<host address>:30646/hello` | `LISTEN … *:30646`, and `200 11` from the host's own non-loopback address |

Two remarks on what this table is. First, the log row is a shape check over a captured stdout rather than a per-request assertion, so it also catches an added or missing line: the capture of those four requests holds seven lines — the startup line, the four request lines and the two shutdown lines — and nothing else. Second, no row depends on a file, package or runner that the tree does not hold — the whole table runs on the runtime, `curl`, `grep` and `ps`.

# 4. Runtime Validation

The product's only interfaces are HTTP on one port and the console; there is no browser surface, no HTML and no static asset, so the flows below are the whole runtime surface, each driven against a live `node server.js` process.

- ✅ **Startup and the default port** — with `PORT` unset and with a whitespace-only `PORT`, the process printed `Server listening on port 3000` and kept running, which is the delivery's observation from a run made when the default port was free; with `PORT=30646` it printed `Server listening on port 30646` and served `200 11` on that port.
- ✅ **Greeting endpoint** — `GET /hello` returned `200`, `Content-Type: text/plain`, `Content-Length: 11`, the runtime's `Date`, `Connection: keep-alive` and `Keep-Alive: timeout=5`, and the body `Hello world`; `size_download` was `11`.
- ✅ **Catch-all and method handling** — `/invalid`, `POST /hello`, `/Hello` and `/hello/` each returned `404`, `Content-Length: 9` and the body `Not Found`. The method participates in the match, so `POST /hello` is never a `405`.
- ✅ **Query string** — `GET /hello?name=x` returned `200` with the 11-byte body, because routing compares the pathname and ignores the query string.
- ✅ **HEAD framing** — `HEAD /hello` returned `404` with `Content-Length: 9` and no body, so the declared length describes the body a `GET` would have carried.
- ✅ **Request log** — every request produced one `<ISO-8601 timestamp> <METHOD> <request target>` line on stdout, written before the request is routed, so the not-found and `HEAD` requests were logged as well; stderr stayed empty throughout.
- ✅ **Configuration rejection** — `PORT` values `abc`, `3000.5`, `65536`, `65535x`, `0`, `-1`, `80` and `1023` each exited `1` with empty stdout and the one stderr line `Invalid PORT value "<raw value>". Set PORT to an integer between 1024 and 65535, or unset it to use 3000.`, quoting the value it read; a value carrying a literal tab produced exactly one such line, with the tab written `\x09`.
- ✅ **Port override and npm launch** — `PORT=30646` printed the configured port and served `200 11` on it; `PORT=30646 npm start` printed npm's banner and then the same startup line.
- ✅ **Bind conflict** — a second instance on the held port exited `1` with `Cannot bind to port 30646: address already in use. Stop the process using port 30646 or start on a different port, e.g. PORT=3001 npm start.` and no stack trace, while the first instance kept answering.
- ✅ **Latency** — ten samples between 0.000451 s and 0.001065 s, every one below the 0.010 s budget.
- ✅ **Load** — five bursts of 200 requests at 20-way parallelism each printed `200 200`; the log gained 200 request lines per burst and the process kept serving.
- ✅ **Memory** — the resident set was 50,096 KB before the first burst and 58,148 to 59,344 KB across the next five: it rises once as the process warms up and then holds within about 1,200 KB instead of growing with request count.
- ✅ **Clean `SIGINT` shutdown** — `kill -INT` produced `Shutting down server on SIGINT` then `Server closed` on stdout, left stderr empty, exited `0` and released the port; a connect attempt afterwards failed.
- ✅ **Bounded stop with a silent client** — a client that connected and sent nothing no longer holds the stop open: the one-second grace expired, whatever was still connected was dropped, and the run printed both shutdown lines and exited `0`.
- ✅ **Listener scope** — `ss -ltnp` reported `*:30646`, and a request to the host's own non-loopback address returned `200 11`, so the listener answers on every interface.
- ⚠ **Latency and memory as guarantees** — the two figures above are this host's observations. The code guarantees only the properties that produce them: a handler with no I/O, no parsing and no per-request retention.
- ⚠ **The `>=18.0.0` floor** — execution was on `v22.23.5`. The two version-sensitive calls, `server.closeIdleConnections()` and `server.closeAllConnections()`, are each feature-detected, so the 18.0.0 path follows from those guards rather than from a run on 18.0.0.
- ⚠ **The generic bind line** — `Cannot start server on port <PORT>: <CODE> <message>` has no trigger the program's own settings can reach: the range check refuses every value that would produce an operating-system permission failure, and every run recorded here executed as uid 0. It was captured twice by inducing the refusal from outside the program — `EACCES` on port 5000 under a preload shim that makes the kernel refuse every bind (`Cannot start server on port 5000: EACCES listen EACCES: permission denied 0.0.0.0:5000`, empty stdout, exit 1: the run `README.md:202-207` quotes), and `EMFILE` on port 30650 under `bash -c 'ulimit -n 21; exec env PORT=30650 node server.js'` (`Cannot start server on port 30650: EMFILE listen EMFILE: too many open files 0.0.0.0:30650`, one stderr line, empty stdout, exit 1, no stack trace). No setting this program exposes produces either refusal unaided.

This implementation does not divert protocol-upgrade or `CONNECT` requests and has no 500 branch; it also keeps no registry of open sockets. Beyond the request handler, the program registers exactly two listeners — `'error'` on the server and `SIGINT` on the process — and the only responses it can write are the two contracts above, because `sendText` is the sole writer and both of its call sites pass a module constant.

## 4.1 The Seven Console Lines

Every line the program can write is listed here, and no other line exists: `grep -c 'console\.' server.js` reports `7`.

| # | Stream | Trigger | Exact text |
| --- | --- | --- | --- |
| 1 | stdout | the `'listening'` callback | `Server listening on port <PORT>` |
| 2 | stdout | any incoming request, before routing | `<ISO-8601 timestamp> <METHOD> <request target>` |
| 3 | stdout | the first `SIGINT` | `Shutting down server on SIGINT` |
| 4 | stdout | the `server.close()` callback, on every close (`server.js:165-169`) | `Server closed` |
| 5 | stderr | `PORT` fails validation | `Invalid PORT value "<raw value>". Set PORT to an integer between 1024 and 65535, or unset it to use 3000.` |
| 6 | stderr | server `'error'` with `err.code === 'EADDRINUSE'` | `Cannot bind to port <PORT>: address already in use. Stop the process using port <PORT> or start on a different port, e.g. PORT=3001 npm start.` |
| 7 | stderr | server `'error'` with any other code | `Cannot start server on port <PORT>: <CODE> <message>` |

There is no log level, no colour, no JSON mode and no log file, so `>` and `2>` redirection split the two streams predictably: the healthy run of Section 3 wrote the startup line, one line per request and the two shutdown lines to stdout, and nothing at all to stderr.

Two details make the table exact rather than approximate. Row 2 records the request target as the client sent it, query string included, because the line reports what arrived while routing is what narrows it to the pathname; a character outside printable ASCII is written as an escape instead — `\xNN` for a byte, `\uNNNN` above that range — so a client cannot break or drive the line it is printed on (`escapeUnprintable` at `server.js:54-62`, called from `logRequest` at `server.js:74-76`, which is the rule `README.md:130` states for readers). Row 5 quotes the rejected value through the same helper (`server.js:201-204`): an ordinary value reads exactly as it was set, and a value carrying a control character is written `\xNN`, so the diagnostic still occupies exactly one line. Row 4 is the `server.close()` callback (`server.js:165-169`), which writes `Server closed` and sets `process.exitCode = 0` on every close it receives, so no close outcome suppresses the line. What still leaves a non-zero status is the bind-failure paths (`server.js:131-140`): `EADDRINUSE` and any other bind error each report one stderr line and exit 1, and only a `SIGINT` arriving in the sub-millisecond window after that error line is written would end the process at 0 instead.

# 5. Compliance & Quality Review

Each deliverable is measured against the requirement its scope names, and each row states where the tree stands now rather than how it got there.

## 5.1 Compliance Matrix

| Deliverable | Requirement | Status | Evidence |
| --- | --- | --- | --- |
| `server.js` | Single-file implementation: port resolution, logging, routing, response writing, lifecycle, failure paths (AAP §0.5.1) | ✅ Pass | Seven functions — `resolvePort`, `escapeUnprintable`, `logRequest`, `sendText`, `handleRequest`, `onServerError`, `shutdown` — seven constants, four module bindings (`port` as a `const` at `server.js:196`) and the startup block in one file; `node --check server.js` exits 0 |
| HTTP contract | `GET /hello` → 200 `Hello world`; every other method and path → 404 `Not Found` (AAP §0.5.3) | ✅ Pass | Both contracts observed with their byte counts, plus `/Hello`, `/hello/`, `POST /hello`, `HEAD /hello` and the query-string request |
| Request logging | One `<ISO-8601> <METHOD> <request target>` line per request, written before routing (AAP §0.6.3 row 2) | ✅ Pass | Four requests produced four matching request lines and no other per-request output; `logRequest` is called before the route lookup in `handleRequest` |
| Startup confirmation | `Server listening on port <PORT>` from the `'listening'` callback (AAP §0.6.1) | ✅ Pass | Observed on the default 3000, on 30646 and through `npm start` |
| Configuration | `PORT` default 3000, integer 1024–65535, actionable rejection with exit 1, privileged ports refused (AAP §0.6.2) | ✅ Pass | Eight rejected values each exited 1 with one stderr line and nothing bound; unset, empty and blank took 3000 |
| Lifecycle | `SIGINT` closes the listener and releases idle connections with exit 0; a bind conflict reports and exits 1 (AAP §0.6.1, §0.6.4) | ✅ Pass | Two shutdown lines, empty stderr, exit 0 and a released port, including with a client that connected and sent nothing, where the one-second grace bounded the stop; the conflict path reported, exited 1, and the first instance kept serving |
| Performance | Latency < 10 ms, concurrent handling without blocking, stable memory (AAP §0.1.1 N1–N3) | ✅ Pass | Ten samples below 0.010 s; five 200-request bursts at 20-way parallelism; a resident set that plateaus after the first burst |
| Dependency boundary and runtime floor | Built-in modules only, no dependency fields, nothing newer than Node 18.0.0 (AAP §0.1.1 N4, §0.3.1) | ✅ Pass | One `require('http')`, no dependency keys, and both version-sensitive calls feature-detected |
| `package.json` | The seven specified fields, no dependency sections, no lockfile (AAP §0.1.2, §0.7.2) | ✅ Pass | The field assertion printed all seven values; no dependency field exists and there is no `test` entry under `scripts` |
| `README.md` | Purpose, prerequisites, installation, execution, `PORT`, verification, expected output, shutdown, latency (AAP §0.7.2) | ✅ Pass | Every reader-facing command was run and every transcript it quotes was observed; all seven console lines of Section 4.1 are defined there, the non-`EADDRINUSE` bind sentence included (`README.md:202-207`), together with the `\xNN`/`\uNNNN` rendering the two externally fed fields apply (`README.md:130`) |
| Scope and code quality | No framework, package, tooling, build step, dynamic evaluation or persistence surface; documented, consistently styled code (AAP §0.8.2, §0.13.1, §0.13.2) | ✅ Pass | Tree sweep, the source-inspection greps of Section 3, and a read of all 214 lines |

## 5.2 AAP & Rule Divergences and Gaps

Four divergences exist between the Agent Action Plan and the delivered program, and each is deliberate: one adds the shared helper the two externally fed console fields use, one renders those two fields as escapes where the plan words them as raw, one bounds a wait the plan leaves open, and the fourth is the plan's own column convention being kept. None changes the HTTP contract, the number of console lines or the configuration surface, and no rule departure exists, because the project supplies no project rules.

| # | What the AAP Required | What Was Delivered | Why It Diverges | Impact | Remediation |
| --- | --- | --- | --- | --- | --- |
| 1 | §0.5.1: the program decomposes into "one constants block, six named functions and a startup block" | Seven named functions; the addition is `escapeUnprintable` (`server.js:54-62`), called from `logRequest` and from the invalid-`PORT` diagnostic | Two fields can carry text the program did not compose itself, and one documented helper neutralises both; an inline copy of the escapement in each sink would be worse for a file meant to be read | No behaviour change to routing, responses or the number of console lines; the helper is 20 lines including its docstring | None |
| 2 | §0.6.3 row 2 words `<request-target>` as `req.url` received, and §0.6.2 has the rejection quote the `raw value` | Both fields write a character outside printable ASCII as `\xNN`, or `\uNNNN` above the byte range (`server.js:74-76`, `server.js:201-204`) | A request target or a `PORT` value can carry a control character or a terminal escape sequence, and AAP §0.3.2's operator boundary requires that neither can break or forge the console line | Ordinary values, query strings and percent-encoded input are recorded exactly as the AAP words them; a control character appears escaped, on the one line it belongs to | None |
| 3 | §0.5.1's inventory: six module constants, with `port`, `server` and `shuttingDown` as the only module-level bindings | Seven constants and four bindings — `SHUTDOWN_GRACE_MS = 1000` and `forceCloseTimer` are added (`server.js:9`, `server.js:16`) | A client that connects and never sends a request is neither idle nor in flight, so `close()` waits on it indefinitely; bounding that wait needs one timer constant and one timer binding, and the plan admits no other mechanism | Seven constants and four bindings instead of six and three; the request pipeline, the console-line table and the configuration surface are untouched | None |
| 4 | §0.13.1: lines under roughly 100 columns | The §0.6.3 row 5 and row 6 sentences are assembled by string concatenation (`server.js:132-135`, `server.js:201-204`) | The column convention is being met rather than departed from: both sentences are quoted in full and no `server.js` line exceeds that width | None | None |

**The shared helper (row 1).** `escapeUnprintable` renders a value the program did not compose itself, and it is the only place that does: every character outside printable ASCII becomes `\xNN`, or `\uNNNN` when its code is above `0xff` so each escape stays self-delimiting, while printable text passes through untouched. Both callers — the request log and the invalid-`PORT` diagnostic — pass their value through it and keep their own field order, separators and sentence text, so the shape of the console contract is unchanged.

**The escaped fields (row 2).** The AAP words both fields as raw, and they are recorded as raw for every value a well-behaved client or operator produces: `/hello?name=x` logs exactly that, and `PORT=abc` quotes `abc`. What changes is a character that would otherwise break the line or drive the terminal — a tab, a newline, an ESC — which is written `\x09`, `\x0a` or `\x1b`. The field still records what was read, the process still writes the same seven lines, and `README.md:130` states the same rule for readers.

**The bounded stop (row 3).** `server.close()` stops accepting immediately and lets in-flight requests finish, and `closeIdleConnections()` releases the sockets parked in keep-alive. A socket that connected but never sent a request is neither of those, so the close callback would never run and the process would never exit. The one-second grace closes that gap: an unref'd timer calls `closeAllConnections()` when the runtime provides it, the close then finishes, and both shutdown lines appear. Both APIs arrived in v18.2.0, so each sits behind its own `typeof` check and an 18.0 or 18.1 release skips that cleanup rather than failing.

**The concatenated sentences (row 4).** The two long diagnostics are the only places where an AAP sentence cannot fit the column convention in one literal, so each is split across two adjacent string literals. The operator reads one line; the source keeps the width.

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
| `server.js` | Complete | The whole program in 214 lines |
| `README.md` | Complete | 230 lines, reproducing the acceptance runbook command for command |
| `package.json` | Complete | 13 lines, seven fields and no dependency section |
| This guide | Complete | Release sign-off for the tree above |
| Acceptance gates | all pass on the AAP §0.9 runbook | Every row of Section 3 was observed on Node.js `v22.23.5`, the two default-port rows by the delivery's own run because port 3000 is held on this host |
| Remaining hours | 0 | Nothing in scope is outstanding |

# 8. Summary & Recommendations

The project delivers three files: a 214-line single-module HTTP server, a 230-line operator guide that reproduces the acceptance runbook command for command, and a 13-line manifest that declares its runtime floor and no dependencies at all. Both contracts hold to the byte, the one setting is validated before a socket exists, and the process reports what it does on two predictable streams. Twenty hours of work are complete and none of the twenty remains — **100% complete** on the AAP-scoped calculation, with nothing outstanding in scope.

What has been proven: the greeting endpoint answers `200` with `Content-Length: 11` and the catch-all answers `404` with `Content-Length: 9`, on the byte, for `/invalid`, `POST /hello`, `/Hello` and `/hello/`; `HEAD /hello` frames a 404 with no body; one `<ISO-8601 timestamp> <METHOD> <request target>` line is written per request before routing; `PORT` is validated before any listener exists, with eight rejected values each exiting 1 on one actionable line that quotes the value it read, every character outside printable ASCII escaped; a held port is reported and survived; `SIGINT` prints both shutdown lines, keeps stderr empty, exits 0 and releases the port; and the performance budget holds with an order of magnitude to spare — ten samples from 0.000451 s to 0.001065 s against a 0.010 s budget, five 200-request bursts at 20-way parallelism, and a resident set that plateaus after the first burst.

What is not proven: latency and memory as guarantees, since both are this host's observations; the 18.0.0 path by execution, since it rests on the feature-detected `closeIdleConnections` and `closeAllConnections` calls and the run was on `v22.23.5`; and the generic bind line under an unaided operating-system refusal, since both of its captures were induced from outside the program. Section 1.4 records all three, and Section 2.2 carries them at zero hours because no change to the code closes any of them.

Production readiness: ready for its stated purpose — a local teaching server with no dependencies, no persistence and no authentication surface — and not ready, by design, for anything wider. The listener binds every interface and nothing authenticates a caller, so wider exposure needs a fronting proxy that terminates TLS, authenticates callers and hardens headers, together with a rotation story for the request log and a decision about connection limits, none of which the scope includes.

# 9. Development Guide

Every command below was executed from the repository root on Node.js `v22.23.5` with npm `11.21.3`, in a POSIX shell, with `PORT` set to a free port on the machine that ran it — `30646` in the transcripts that follow, and any free port behaves the same. `README.md:43` carries the one-line note for Windows PowerShell readers — `curl.exe` for `curl`, and `$env:PORT='4000'` for `PORT=4000` — and the dialect of this guide is POSIX throughout.

### System prerequisites

- **Node.js `>= 18.0.0`** — the code uses no API newer than 18.0.0, because the two calls that postdate it are each feature-detected, so an 18.0 or 18.1 release skips that connection cleanup instead of failing; `node --version` reports what is installed.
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
PORT=30646 node server.js   # any free port; omit the assignment to use the default 3000
```

```text
Server listening on port 30646
```

The process stays in the foreground and prints exactly one startup line, naming the port it bound. The same program can be launched through the manifest, and `npm start` adds npm's own banner above that line:

```bash
PORT=30646 npm start
```

```text
> nodejs-tutorial-hello-world@1.0.0 start
> node server.js

Server listening on port 30646
```

### Configuration: `PORT`

| Situation | Behaviour |
| --- | --- |
| `PORT` unset, empty or whitespace-only | Binds 3000 |
| `PORT` a value that converts to a whole number from 1024 to 65535, after surrounding whitespace is trimmed | Binds that port; the number conversion is what decides, so a padded `3000` is accepted and `3000.5` is not |
| `PORT` anything else (`abc`, `3000.5`, `65535x`, `0`, `-1`, `80`, `1023`, `65536`) | One line on stderr, exit status 1, nothing bound |

To clear the variable again in the current shell: `unset PORT`.

### Verification steps

The acceptance gate is the AAP §0.9 runbook, and `README.md` reproduces the reader-facing half of it. With the server running:

```bash
curl -s -i http://localhost:30646/hello
curl -s -i http://localhost:30646/invalid
curl -s -i -X POST http://localhost:30646/hello
curl -s -o /dev/null -w '%{size_download}\n' http://localhost:30646/hello
for i in $(seq 1 10); do curl -s -o /dev/null -w '%{time_total}\n' http://localhost:30646/hello; done
```

Expect `HTTP/1.1 200 OK` with `Content-Type: text/plain`, `Content-Length: 11` and `Hello world`; `HTTP/1.1 404 Not Found` with `Content-Length: 9` and `Not Found` for both the unknown path and the POST; `11` as the download size; and ten `time_total` values below `0.010` once the connection is warm.

The reviewer-only half of the runbook needs a captured stdout or a second shell:

```bash
seq 1 200 | xargs -P 20 -I{} curl -s -o /dev/null -w '%{http_code}\n' http://localhost:30646/hello | sort | uniq -c
ps -o rss= -p <server pid>
grep -Ec '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\.[0-9]{3}Z [A-Z]+ /[a-z]+$' server.log
```

The burst prints the single line `200 200`; the resident set is read before and after it; the grep counts the request lines of the fixed shape in a captured run.

```bash
# shutdown check
kill -INT <server pid>
```

Expect `Shutting down server on SIGINT` then `Server closed` on stdout, an empty stderr, exit status `0` and a released port. Use the `node server.js` launcher for this check, so the exit status is the server's own.

### Example usage

```bash
PORT=30646 node server.js
# in a second shell, twice:
curl -s -o /dev/null -w '%{http_code} %{size_download}\n' http://localhost:30646/hello
# then stop it: CTRL+C in the server's own terminal, or kill -INT <pid>
```

That run prints `200 11` both times for the greeting, and the server writes one line per request to stdout before answering it:

```text
Server listening on port 30646
2026-12-08T10:06:38.484Z GET /hello
2026-12-08T10:06:38.492Z GET /hello
Shutting down server on SIGINT
Server closed
```

### Troubleshooting

| Symptom | Cause | Resolution |
| --- | --- | --- |
| `Cannot bind to port <PORT>: address already in use. Stop the process using port <PORT> or start on a different port, e.g. PORT=3001 npm start.` | Another process holds the port | Free the port, or set `PORT` to a free one; the message names the port that failed |
| `Invalid PORT value "<raw value>". Set PORT to an integer between 1024 and 65535, or unset it to use 3000.` | The value does not convert to a whole number from 1024 to 65535 | Use a value such as `3000`, `4000` or `30008`; leave the variable unset for the default |
| `npm start` prints its banner before the startup line | npm echoes the command it runs — `> nodejs-tutorial-hello-world@1.0.0 start`, `> node server.js` — ahead of the program's own output | Expected; use `node server.js` when the first stdout line has to be the readiness line |
| `Cannot find module '<path>/server.js'` | The command was run outside the repository root | `cd` to the directory holding `server.js`, `README.md` and `package.json` |
| `Cannot start server on port <PORT>: <CODE> <message>` | An operating-system bind failure other than a held port | Read the code in the line: the range check already refuses 1024 and below, so a permitted port the process may not bind is the usual cause |

# 10. Appendices

### A. Command Reference

| Purpose | Command |
| --- | --- |
| Check the runtime | `node --version` |
| Syntax-check the program | `node --check server.js` |
| Run the server | `node server.js` |
| Run the server on a chosen port | `PORT=30646 node server.js` |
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
| `server.js` | Entire application: port resolution, logging, routing, responses, lifecycle | 214 lines |
| `README.md` | Purpose, prerequisites, run, configure, verify, troubleshoot | 230 lines |
| `package.json` | Manifest: metadata, `start` script, engines floor | 13 lines |
| `blitzy/documentation/Project Guide - 8b22a712-e80c-4e58-878b-e3f05b95f1f1.md` | This release sign-off | 451 lines |

### D. Technology Versions

| Component | Version | Note |
| --- | --- | --- |
| Node.js (runtime) | `>=18.0.0` declared; `v22.23.5` observed | The two APIs the program uses that postdate 18.0.0, `server.closeIdleConnections()` and `server.closeAllConnections()`, are each feature-detected, so the floor holds by construction |
| npm | `11.21.3` observed | Used only to run the `start` script |
| `http` | Bundled with Node.js | The only module the program loads |
| Third-party packages | None | No dependencies, no devDependencies, no lockfile |

### E. Environment Variable Reference

| Variable | Required | Default | Accepted values | Effect of an invalid value |
| --- | --- | --- | --- | --- |
| `PORT` | No | `3000` | A value that converts to a whole number from 1024 to 65535 after surrounding whitespace is trimmed; empty or blank means unset | One line on stderr naming the value, exit status 1, nothing bound |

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
| Feature detection | The `typeof server.closeIdleConnections === 'function'` and `typeof server.closeAllConnections === 'function'` tests that keep the release of idle and remaining sockets safe on runtimes older than v18.2.0 |
| AAP-scoped completion | Completed hours divided by completed plus remaining hours for the three delivered files and their acceptance |
