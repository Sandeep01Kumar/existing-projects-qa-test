# Node.js hello-world HTTP server

A minimal, dependency-free HTTP server built on Node.js's own `http` module. The whole server is one file, `server.js`, and it exposes exactly one endpoint: `GET /hello` answers `Hello world`, and every other request is answered with `404` and the body `Not Found`. There is no framework, no middleware, no routing library, no build step and nothing to install — the source is the tutorial, so every behaviour the server has is written out in one readable file.

Start it in one terminal:

```powershell
node server.js
```

Then ask it for the greeting from a second terminal:

```powershell
curl.exe http://localhost:3000/hello
Hello world
```

## Prerequisites

Node.js **18.0.0 or newer**. That is the minimum, not a recommendation: the code uses no API newer than Node.js 18.0.0, so every newer release runs it unchanged.

```powershell
node --version
v22.23.5
```

Anything at or above `v18.0.0` will do. `npm` ships with Node.js and is used here only to run the two scripts in `package.json`:

```powershell
npm --version
10.9.9
```

The commands in this document are shown for Windows PowerShell, where the HTTP client is `curl.exe`. The same steps work in a POSIX shell (`bash`, `zsh`, WSL): `curl` for `curl.exe`, `PORT=3000 node server.js` for `$env:PORT='3000'; node server.js`, `echo $?` for `echo $LASTEXITCODE`, `ss -ltn 'sport = :3000'` (or `lsof -iTCP:3000 -sTCP:LISTEN`) for `Get-NetTCPConnection -State Listen -LocalPort 3000`, `/dev/null` for `NUL`, and `ps -o rss= -p <pid>` for `(Get-Process -Id <pid>).WorkingSet64`.

## Installation

Nothing to install. The server has no dependencies at all: no `npm install` step, no lockfile, no build. Node.js already ships the `http` module the server is built on, so having these files and a supported Node.js is the entire setup.

## Running the server

From the project root, either entry point works. Run the server directly:

```powershell
node server.js
Server listening on port 3000
```

Or run the npm script, which runs the same command:

```powershell
npm start

> nodejs-tutorial-hello-world@1.0.0 start
> node server.js

Server listening on port 3000
```

`npm start` does exactly what `node server.js` does: it runs the command in `scripts.start` in `package.json`, which is `node server.js`. The process stays in the foreground and serves requests until you interrupt it, and the startup line names the port it actually bound — 3000 unless you set `PORT`.

The listener binds the IPv4 loopback address `127.0.0.1`, so the server is reachable as `localhost` or `127.0.0.1` on this machine and not from another machine, and an IPv6-only client that connects to `::1` is not served.

On a machine whose `localhost` resolves to `::1` first — the Windows default — a new connection to a `localhost` URL has that IPv6 attempt refused and is retried on `127.0.0.1`. The request still succeeds, but the retry costs a fraction of a second once per new connection — about 0.2 s on the machine this was measured on, against 1-2 ms for the same request sent to `127.0.0.1` — so name `127.0.0.1` in latency-sensitive checks, or pass `-4` to `curl.exe`, which resolves `localhost` to IPv4 only and removes the retry.

## Configuration: `PORT`

`PORT` is the only configuration input, and it is read once at startup.

| | |
|---|---|
| Variable | `PORT` |
| Default | `3000` — used when `PORT` is unset, empty, or only whitespace |
| Accepted | A whole number from `1024` to `65535`, written as digits only; surrounding whitespace is trimmed |
| Rejected | Anything else: other text, decimals, exponents, hex numbers, and values outside the range |

A rejected value writes one line to stderr, exits with status `1`, and binds nothing — the server never starts, so no port is taken and no startup line is printed. The value is quoted exactly as it was exported, surrounding spaces included, except that control characters are rendered as `\xNN` escapes — which is what keeps the message to that one line, since a raw line feed would split it and an escape byte would drive the terminal.

Choose a different port:

```powershell
$env:PORT='8080'; node server.js
Server listening on port 8080
```

Rejected values, with the exit status the shell reports:

```powershell
$env:PORT='abc'; node server.js
Invalid PORT value "abc": expected an integer between 1024 and 65535.
echo $LASTEXITCODE
1
```

A decimal and a privileged port are rejected the same way:

```powershell
$env:PORT='3000.5'; node server.js
Invalid PORT value "3000.5": expected an integer between 1024 and 65535.
$env:PORT='80'; node server.js
Invalid PORT value "80": expected an integer between 1024 and 65535.
```

Ports below `1024` — including `80` — are refused by that same range check, before any bind is attempted. No flag, argument or other environment variable widens the range, so the server cannot be put on a privileged port by configuration.

## Usage

Once the server is listening, requests are plain HTTP. Each transcript below shows the status line, `Content-Type` and `Content-Length` that curl printed; curl also prints `Date`, `Connection` and `Keep-Alive` headers, which differ between runs and are left out here.

`GET /hello` answers the fixed greeting:

```powershell
curl.exe -i http://localhost:3000/hello
HTTP/1.1 200 OK
Content-Type: text/plain
Content-Length: 11

Hello world
```

A query string changes nothing — the path is matched without it:

```powershell
curl.exe -i 'http://localhost:3000/hello?name=ada'
HTTP/1.1 200 OK
Content-Type: text/plain
Content-Length: 11

Hello world
```

Any other path is a 404:

```powershell
curl.exe -i http://localhost:3000/invalid
HTTP/1.1 404 Not Found
Content-Type: text/plain
Content-Length: 9

Not Found
```

The method is part of the route, so `POST /hello` is an unknown route rather than a "method not allowed" answer — there is no `405`:

```powershell
curl.exe -i -X POST http://localhost:3000/hello
HTTP/1.1 404 Not Found
Content-Type: text/plain
Content-Length: 9

Not Found
```

Matching is exact: no trailing-slash tolerance and no case-insensitivity.

```powershell
curl.exe -i http://localhost:3000/hello/
HTTP/1.1 404 Not Found
Content-Type: text/plain
Content-Length: 9

Not Found
```

`/Hello` and `/helloworld` receive that same 404.

## Expected console output

**Startup**, printed once the listening socket is bound:

```text
Server listening on port 3000
```

**One line per request**, written before the request is routed, so a request for an unknown path is logged too:

```text
Server listening on port 3000
2026-12-03T13:09:21.250Z GET /hello
2026-12-03T13:09:21.299Z GET /invalid
2026-12-03T13:09:21.321Z POST /hello
```

The three fields are an ISO-8601 timestamp in UTC from `toISOString()` (millisecond precision, `Z` suffix), the HTTP method as the runtime reports it (upper case for the standard methods), and the pathname alone — a query string is not logged, because the path is logged exactly as it was matched.

**Shutdown**, printed once when you press CTRL+C: `Shutting down server`, described in the next section.

**Failure**: the port is already taken, so a second server cannot bind it.

```powershell
node server.js
Port 3000 is already in use. Stop the process using it or set PORT to a different port.
echo $LASTEXITCODE
1
```

That line goes to stderr and replaces an uncaught exception: no stack trace is printed, nothing is served, and the process exits `1`.

**A handler that throws** answers `500` with the body `Internal Server Error`; the error detail stays on stderr as `Unexpected error: <message>` followed by the stack, and the server keeps serving — no message, stack or path appears in a response.

**Other bind and shutdown failures** go to stderr and exit `1`, exactly as the bind conflict above does:

```text
Cannot bind to port <port> (<code>). Choose a different port with PORT.
Shutdown error: <message>
```

The first of the two replaces the in-use message when a bind fails with any other code, `EACCES` for example; the second is printed when the listener cannot close during shutdown. Both are the line shapes the server prints, with the values it observed filled in.

**HEAD**: a `HEAD /hello` request receives `404 Not Found` with `Content-Type: text/plain` and no body on the wire — the method is part of the route, so no handler matches, and the runtime omits `Content-Length` because it sends no body bytes.

## Shutdown

Press CTRL+C in the terminal running the server. It receives SIGINT, prints `Shutting down server` once, stops accepting connections, closes the connections it has open, releases the port, and exits with status `0`:

```powershell
node server.js
Server listening on port 3000
2026-12-03T13:16:39.906Z GET /hello
Shutting down server
echo $LASTEXITCODE
0
```

A request still in flight at that moment is cut rather than drained, which is what keeps the exit immediate instead of waiting on a client that may never close. SIGINT is the only signal handled, and configuration, bind and shutdown failures are the only paths that exit `1`.

That `$LASTEXITCODE` is the server process's own status, from `node server.js`. `npm start` reports its own status for the script it wraps, so interrupting it with CTRL+C leaves the shell at `1` even though the server shut down exactly as described; start the server directly when you want to observe the server's own exit code.

Some Windows console hosts do not echo a `^C` marker when the foreground process handles the interrupt; the `Shutting down server` line is what confirms the signal arrived. To check the port was released:

```powershell
Get-NetTCPConnection -State Listen -LocalPort 3000 -ErrorAction SilentlyContinue
```

It prints nothing once the server has stopped.

## Verification

The project ships a dependency-free verification script that starts the server, drives real HTTP requests against it, checks the configuration and bind exit codes above, and interrupts it — on Windows the interrupted child cannot report its own exit code, which is why the graceful shutdown status is covered by the interactive CTRL+C check above, not here.

```powershell
node test/server.test.js
PASS startup-default-port
  PORT unset: printed "Server listening on port 3000" once, stderr empty, still listening, and GET /hello on port 3000 answered 200 "Hello world"
  PORT empty: printed "Server listening on port 3000" once, stderr empty, still listening, and GET /hello on port 3000 answered 200 "Hello world"
  PORT whitespace-only: printed "Server listening on port 3000" once, stderr empty, still listening, and GET /hello on port 3000 answered 200 "Hello world"
PASS get-hello-200-body
  200, Content-Type text/plain, Content-Length 11, body "Hello world"
PASS unknown-route-404
  404, Content-Type text/plain, body "Not Found" for /invalid, /hello/, /Hello, /helloworld
PASS post-hello-404
  POST /hello answered 404 "Not Found", not 405
PASS request-log-format
  three lines, in order: GET /hello | GET /invalid | POST /hello, timestamps inside the request window (the query string in the first request was neither matched nor logged)
SKIP sigint-clean-exit: the graceful path (exit code 0 plus the shutdown line) is not observable on win32: a programmatic SIGINT force-terminates the child instead of being delivered, so the gate asserted the observable teardown and port release instead, and the graceful path is the interactive CTRL+C check the README documents
... one PASS, FAIL or SKIP line per remaining gate ...
13 of 14 gates passed, 1 skipped
skipped gates: sigint-clean-exit
```

`npm test` runs the same script through `scripts.test`. It prints one `PASS`, `SKIP` or `FAIL` line per gate: a passing gate is followed by an indented note describing what it observed, a skipped one names on its own line why it could not observe what it would have to, and a failing gate carries its reason on that line, as `FAIL <gate id>: <reason>`. It ends with the count and exits non-zero only if a gate failed. A gate reports `SKIP` when the platform cannot deliver what it would have to observe: on Windows a programmatic SIGINT force-terminates the server, so `sigint-clean-exit` skips the graceful exit code and shutdown line there and asserts the teardown and port release it can see, leaving the graceful path to the interactive CTRL+C check above. A green run therefore never claims coverage it does not have: where one of a gate's observations depends on the host, the gate's own note says which part it could not make, as `port-override` does for the default port when another process on this shared host holds 3000 and the server under test logged no request there. It needs no framework, no install and no configuration, and it asserts the server's external behaviour only — it never imports the application's internals.

| Gate | What it asserts |
|---|---|
| `startup-default-port` | With `PORT` absent, empty or whitespace-only, the server binds 3000, prints the startup line once, leaves stderr empty and answers `GET /hello` on port 3000 |
| `get-hello-200-body` | `GET /hello` answers 200, `text/plain`, `Content-Length: 11`, body `Hello world` |
| `unknown-route-404` | An unrelated path, a trailing slash, a different case and a longer prefix-sharing path each answer 404 with `Not Found` |
| `post-hello-404` | `POST /hello` answers 404, not 405 |
| `request-log-format` | A query string is neither matched nor logged, three requests produce three log lines in order, and every logged timestamp falls inside the window the requests were issued in |
| `sigint-clean-exit` | Interrupting the server ends it and releases the port; where the platform delivers SIGINT it also asserts exit code 0 and the shutdown line once, and on Windows it reports `SKIP` for that graceful half |
| `latency-under-10ms` | The median `/hello` round trip stays under 10 ms over 200 samples |
| `concurrent-requests` | 20 concurrent requests are all answered 200 within one second |
| `sustained-requests` | 1000 sequential requests on one reused connection, then 50 each on its own connection, are all answered 200 |
| `port-override` | A configured `PORT` is the port bound and the startup line names it, and nothing listens on 3000 while it runs: the probe carries a target unique to it, so an answer on 3000 counts against the server only when the server logged that request, and an answer it did not log is retried and then reported as an unobservable half on this shared host |
| `invalid-port-exit-1` | `abc`, `3000.5`, `65536`, `0`, `-1`, `3e3`, `0x10` and `3000abc` exit 1 with exactly one configuration message line and no startup line, while `65535` is accepted. A value carrying a line feed, a CRLF that forges a request-log line, or a terminal escape sequence draws that same exit 1, one message line and no startup line, its control characters rendered as `\xNN` so stderr stays one plain-text line: the quoted values read `2010x\x0aFAKE LINE`, `2010x\x0d\x0a2026-12-03T00:00:00.000Z GET /admin` and `\x1b[31m2010x\x1b[0m` |
| `privileged-port-refused` | `80` and `1023` are refused before listening, with no bind attempt and no stack trace |
| `eaddrinuse-exit-1` | A port conflict exits 1 with the actionable message and no stack trace |
| `manifest-fields` | `package.json` carries the required metadata and no dependency sections |

The port each gate that needs a working server uses is derived at runtime from a probe, not guessed; `startup-default-port` binds the default 3000 by design, and the rejected values of the invalid and privileged port gates bind nothing at all, although the invalid-port gate also tries the accepted upper bound 65535 when it is free. `port-override` contacts port 3000 with a request target unique to the gate and attributes the answer through the server's own request log, which the server writes before it routes each request, so a server that really binds the default port as well still fails the gate, while another process holding 3000 on this shared host is reported as an unobservable half rather than as a server defect. On Windows a signal cannot be delivered to a child process, so `sigint-clean-exit` prints a `SKIP` line naming that limitation, asserts the teardown and port release it can observe, and is counted as skipped rather than passed, while the run still exits `0`; there the graceful path is the interactive CTRL+C check in the previous section, which prints `Shutting down server` once and exits `0`.

## Project structure

```text
/
├── server.js           # Entire application: configuration, logging, routing, responses, shutdown
├── package.json        # npm metadata, the start and test scripts, and the Node.js version floor
├── README.md           # This document
└── test/
    └── server.test.js  # Dependency-free verification script
```

## Performance characteristics

- `/hello` is expected to answer in < 10ms on ordinary hardware: the handler does one map lookup and one response write, with no I/O, no parsing and no allocation beyond the response itself.
- Concurrent requests are served without blocking one another, because every handler is synchronous and finishes without waiting.
- Memory stays flat under repeated requests, because nothing is retained per request — no history, no cache, no buffer.

Measurement depends on the machine, so treat these as properties of the design rather than guarantees. Elapsed time for a single request, including client start-up and therefore indicative only:

```powershell
curl.exe -s -o NUL -w '%{time_total}\n' http://127.0.0.1:3000/hello
```

The same request through `http://localhost:3000/hello` also answers `Hello world`, but on a host whose `localhost` resolves to `::1` first it pays the refused IPv6 attempt described under Running the server above before it is retried on `127.0.0.1` — about 0.2 s on the machine this was measured on, against 1-2 ms for the address above. That cost belongs to the connection rather than to the request — keep-alive pays it once per connection, and the nine requests after the first on one `localhost` connection each answered in about a millisecond or less here — so what this one-liner reports is mostly connect time, not handler latency.

Resident memory before and after a burst of requests, replacing `<pid>` with the server's process id:

```powershell
(Get-Process -Id <pid>).WorkingSet64
```

On a POSIX host the same check is `ps -o rss= -p <pid>`.

## Node.js version note

The code targets the API available at Node.js 18.0.0, and newer runtimes run it unchanged.
