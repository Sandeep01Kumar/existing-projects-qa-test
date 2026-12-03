# Node.js hello-world HTTP server

A minimal, dependency-free HTTP server built on Node.js's own `http` module. The whole server is one file, `server.js`, and it exposes exactly one endpoint: `GET /hello` answers `Hello world`, and every other request is answered with `404` and the body `Not Found`. There is no framework, no middleware, no routing library, no build step and nothing to install — the source is the tutorial, so every behaviour the server has is written out in one readable file.

Start it in one terminal:

```bash
node server.js
```

Then ask it for the greeting from a second terminal:

```bash
curl.exe http://localhost:3000/hello
Hello world
```

## Prerequisites

Node.js **18.0.0 or newer**. That is the minimum, not a recommendation: the code uses no API newer than Node.js 18.0.0, so every newer release runs it unchanged.

```bash
node --version
v22.23.5
```

Anything at or above `v18.0.0` will do. `npm` ships with Node.js and is used here only to run the two scripts in `package.json`:

```bash
npm --version
10.9.9
```

The commands in this document are shown for Windows PowerShell, where the HTTP client is `curl.exe`. The same steps work in a POSIX shell (`bash`, `zsh`, WSL) with `curl` for `curl.exe`, `PORT=3000 node server.js` for `$env:PORT='3000'; node server.js`, and `echo $?` for `echo $LASTEXITCODE`.

## Installation

Nothing to install. The server has no dependencies at all: no `npm install` step, no lockfile, no build. Node.js already ships the `http` module the server is built on, so having these files and a supported Node.js is the entire setup.

## Running the server

From the project root, either entry point works. Run the server directly:

```bash
node server.js
Server listening on port 3000
```

Or run the npm script, which runs the same command:

```bash
npm start

> nodejs-tutorial-hello-world@1.0.0 start
> node server.js

Server listening on port 3000
```

`npm start` does exactly what `node server.js` does: it runs the command in `scripts.start` in `package.json`, which is `node server.js`. The process stays in the foreground and serves requests until you interrupt it, and the startup line names the port it actually bound — 3000 unless you set `PORT`.

## Configuration: `PORT`

`PORT` is the only configuration input, and it is read once at startup.

| | |
|---|---|
| Variable | `PORT` |
| Default | `3000` — used when `PORT` is unset, empty, or only whitespace |
| Accepted | A whole number from `1024` to `65535`, written as digits only; surrounding whitespace is trimmed |
| Rejected | Anything else: other text, decimals, exponents, hex numbers, and values outside the range |

A rejected value writes one line to stderr, exits with status `1`, and binds nothing — the server never starts, so no port is taken and no startup line is printed.

Choose a different port:

```bash
$env:PORT='8080'; node server.js
Server listening on port 8080
```

Rejected values, with the exit status the shell reports:

```bash
$env:PORT='abc'; node server.js
Invalid PORT value "abc": expected an integer between 1024 and 65535.
echo $LASTEXITCODE
1
```

A decimal and a privileged port are rejected the same way:

```bash
$env:PORT='3000.5'; node server.js
Invalid PORT value "3000.5": expected an integer between 1024 and 65535.
$env:PORT='80'; node server.js
Invalid PORT value "80": expected an integer between 1024 and 65535.
```

Ports below `1024` — including `80` — are refused by that same range check, before any bind is attempted. No flag, argument or other environment variable widens the range, so the server cannot be put on a privileged port by configuration.

## Usage

Once the server is listening, requests are plain HTTP. Each transcript below shows the status line, `Content-Type` and `Content-Length` that curl printed; curl also prints `Date`, `Connection` and `Keep-Alive` headers, which differ between runs and are left out here.

`GET /hello` answers the fixed greeting:

```bash
curl.exe -i http://localhost:3000/hello
HTTP/1.1 200 OK
Content-Type: text/plain
Content-Length: 11

Hello world
```

A query string changes nothing — the path is matched without it:

```bash
curl.exe -i 'http://localhost:3000/hello?name=ada'
HTTP/1.1 200 OK
Content-Type: text/plain
Content-Length: 11

Hello world
```

Any other path is a 404:

```bash
curl.exe -i http://localhost:3000/invalid
HTTP/1.1 404 Not Found
Content-Type: text/plain
Content-Length: 9

Not Found
```

The method is part of the route, so `POST /hello` is an unknown route rather than a "method not allowed" answer — there is no `405`:

```bash
curl.exe -i -X POST http://localhost:3000/hello
HTTP/1.1 404 Not Found
Content-Type: text/plain
Content-Length: 9

Not Found
```

Matching is exact: no trailing-slash tolerance and no case-insensitivity.

```bash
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

```bash
node server.js
Port 3000 is already in use. Stop the process using it or set PORT to a different port.
echo $LASTEXITCODE
1
```

That line goes to stderr and replaces an uncaught exception: no stack trace is printed, nothing is served, and the process exits `1`.

## Shutdown

Press CTRL+C in the terminal running the server. It receives SIGINT, prints `Shutting down server` once, stops accepting connections, closes the connections it has open, releases the port, and exits with status `0`:

```bash
node server.js
Server listening on port 3000
2026-12-03T13:16:39.906Z GET /hello
Shutting down server
echo $LASTEXITCODE
0
```

A request still in flight at that moment is cut rather than drained, which is what keeps the exit immediate instead of waiting on a client that may never close. SIGINT is the only signal handled, and configuration, bind and shutdown failures are the only paths that exit `1`.

Some Windows console hosts do not echo a `^C` marker when the foreground process handles the interrupt; the `Shutting down server` line is what confirms the signal arrived. To check the port was released:

```bash
Get-NetTCPConnection -State Listen -LocalPort 3000 -ErrorAction SilentlyContinue
```

It prints nothing once the server has stopped.

## Verification

The project ships a dependency-free verification script that starts the server, drives real HTTP requests against it, checks the exit codes above and interrupts it.

```bash
node test/server.test.js
PASS startup-default-port
  printed "Server listening on port 3000" once, stderr empty, still listening
PASS get-hello-200-body
  200, Content-Type text/plain, Content-Length 11, body "Hello world"
PASS unknown-route-404
  404, Content-Type text/plain, body "Not Found"
PASS post-hello-404
  POST /hello answered 404 "Not Found", not 405
PASS request-log-format
  three lines, in order: GET /hello | GET /invalid | POST /hello
... one PASS or FAIL line per remaining gate ...
14 of 14 gates passed
```

`npm test` runs the same script through `scripts.test`. It prints one `PASS` or `FAIL` line per gate, follows it with a note describing what it observed, ends with the count, and exits non-zero if any gate failed. It needs no framework, no install and no configuration, and it asserts the server's external behaviour only — it never imports the application's internals.

| Gate | What it asserts |
|---|---|
| `startup-default-port` | With `PORT` absent, the server binds 3000, prints the startup line once and leaves stderr empty |
| `get-hello-200-body` | `GET /hello` answers 200, `text/plain`, `Content-Length: 11`, body `Hello world` |
| `unknown-route-404` | An unknown path answers 404 with `Not Found` |
| `post-hello-404` | `POST /hello` answers 404, not 405 |
| `request-log-format` | Three requests produce three log lines, in order, in the documented format |
| `sigint-clean-exit` | Interrupting the server ends it instead of leaving it holding the port |
| `latency-under-10ms` | The median `/hello` round trip stays under 10 ms over 200 samples |
| `concurrent-requests` | 20 concurrent requests are all answered 200 within one second |
| `sustained-requests` | 1000 sequential requests are all answered 200 |
| `port-override` | A configured `PORT` is the port bound, and the startup line names it |
| `invalid-port-exit-1` | `abc` and `3000.5` exit 1 with the configuration message and no startup line |
| `privileged-port-refused` | `80` and `1023` are refused before listening, with no bind attempt |
| `eaddrinuse-exit-1` | A port conflict exits 1 with the actionable message and no stack trace |
| `manifest-fields` | `package.json` carries the required metadata and no dependency sections |

The port each gate that needs a working server uses is derived at runtime from a probe, not guessed; `startup-default-port` binds the default 3000 by design, and the invalid and privileged port gates never bind at all. On Windows a signal cannot be delivered to a child process, so `sigint-clean-exit` reports that platform limitation and asserts the teardown it can observe; there the graceful path is the interactive CTRL+C check in the previous section, which prints `Shutting down server` once and exits `0`.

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

```bash
curl.exe -s -o NUL -w '%{time_total}\n' http://localhost:3000/hello
```

Resident memory before and after a burst of requests, replacing `<pid>` with the server's process id:

```bash
(Get-Process -Id <pid>).WorkingSet64
```

On a POSIX host the same check is `ps -o rss= -p <pid>`.

## Node.js version note

The code targets the API available at Node.js 18.0.0, and newer runtimes run it unchanged.
