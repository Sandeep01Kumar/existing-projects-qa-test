# Node.js hello-world HTTP server

A minimal HTTP server built on the `http` module that ships with Node.js, with no dependencies at all. The whole program is one file, `server.js`, and it answers exactly one route: `GET /hello` returns `200` with the body `Hello world`, and every other method and path returns `404` with the body `Not Found`. There is no framework, no middleware, no routing library, no build step and nothing to install.

It is a local learning tool, meant to be read as much as run: every behaviour the server has is written out in that one file, so you can trace a request from the socket to the response by scrolling.

## Prerequisites

Node.js **18.0.0 or newer**:

```bash
node --version
```

That prints a version such as `v22.23.5`. Anything at or above `v18.0.0` runs the server. The shutdown path is the only place that reaches for APIs newer than that floor — `server.closeIdleConnections()` and `server.closeAllConnections()`, both added in `v18.2.0` — and each one sits behind a `typeof` check, so an 18.0 or 18.1 release skips that connection cleanup instead of failing. Node.js 18 is itself past end-of-life ([Node.js releases](https://nodejs.org/en/about/previous-releases)), so a current LTS — v22 or newer — is what to install.

## Installation

None. There are no packages, no `npm install` step, no lockfile and no build, because the server is built only on modules that ship with Node.js. `server.js`, `package.json`, this `README.md` and a supported Node.js are the entire setup.

## Running

From the project root, start the server directly:

```bash
node server.js
```

Or through the npm script, which runs that same command:

```bash
npm start
```

Either way, the line the server prints once its socket is bound is:

```text
Server listening on port 3000
```

The process then stays in the foreground, answering requests, until you interrupt it — see [Shutdown](#shutdown). The number in that line is the port it actually bound: `3000` unless `PORT` says otherwise, as described under [Configuration](#configuration).

The commands in this document are written for a POSIX shell. On Windows PowerShell, use `curl.exe` where you see `curl`, and set the port with `$env:PORT='4000'` instead of `PORT=4000`.

## Testing

With the server running, the greeting is one request:

```bash
curl http://localhost:3000/hello
```

```text
Hello world
```

The body carries no trailing newline, so your prompt comes back on the same line. Add `-i` to see the status line and headers the server sends:

```bash
curl -i http://localhost:3000/hello
```

```text
HTTP/1.1 200 OK
Content-Type: text/plain
Content-Length: 11

Hello world
```

Any other path gets the fixed `404`:

```bash
curl -i http://localhost:3000/invalid
```

```text
HTTP/1.1 404 Not Found
Content-Type: text/plain
Content-Length: 9

Not Found
```

The method is part of the route, so the same path with another method is a `404` as well — there is no `405`:

```bash
curl -i -X POST http://localhost:3000/hello
```

```text
HTTP/1.1 404 Not Found
Content-Type: text/plain
Content-Length: 9

Not Found
```

Matching ignores the query string, so this is answered exactly as `/hello` was — though the console keeps the query string, as [Expected output](#expected-output) shows:

```bash
curl -i 'http://localhost:3000/hello?name=x'
```

```text
HTTP/1.1 200 OK
Content-Type: text/plain
Content-Length: 11

Hello world
```

The transcripts show the headers the server sets. curl also prints `Date`, `Connection` and `Keep-Alive`, which the runtime adds and which differ from run to run, so they are left out here.

## Expected output

The server's console while the five requests above were made, in order. It opens with the startup line, then one line per request — written before the request is routed, so a request for an unknown path is logged too — and ends with the two shutdown lines from the next section:

```text
Server listening on port 3000
2026-12-08T08:52:33.299Z GET /hello
2026-12-08T08:52:33.306Z GET /hello
2026-12-08T08:52:33.312Z GET /invalid
2026-12-08T08:52:33.318Z POST /hello
2026-12-08T08:52:33.324Z GET /hello?name=x
Shutting down server on SIGINT
Server closed
```

Each request line is three fields separated by single spaces: an ISO-8601 timestamp in UTC from `toISOString()`, with millisecond precision and a `Z` suffix; the HTTP method as the runtime reports it, upper case for the standard methods; and the request target exactly as the client sent it. The target is logged as it arrived, so the last of the five requests, made for `/hello?name=x`, keeps its query string in the log even though routing matches the pathname component alone. A character that is not printable ASCII is written as an escape — `\xNN` for a byte, `\uNNNN` above that range — so a client cannot break the line or drive the terminal it is printed on.

## Shutdown

Press CTRL+C in the terminal running the server, or send the same signal from another shell with `kill -INT <pid>`. The server prints `Shutting down server on SIGINT` once, stops accepting connections, releases the port and exits with status `0`:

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

The `0` is the server's own exit status, and the port is free once it has printed `Server closed`. That block starts a server of its own on port `3000`, so run it in a shell where nothing is already listening there — stop the server you started under [Running](#running) with CTRL+C first, or the new process reports the port as taken instead. The `sleep 1` only gives the process time to install its signal handler before the signal arrives; pressing CTRL+C in the foreground needs no such wait. A second CTRL+C while the shutdown is in progress adds nothing — the handler runs once, so those two lines appear once.

A client that connected but never sent a request does not hold the shutdown open: after a one-second grace period for anything already in flight, the server drops whatever connections remain and completes the stop as described.

## Configuration

`PORT` is the only setting, and it is read once at startup. There is no host setting either: the listener takes a port and nothing else, so it binds every interface and a request from another machine on the same network reaches it as readily as one from `localhost`. Nothing in front of it authenticates or filters a request, which is why it is meant for local study.

| | |
|---|---|
| Variable | `PORT` |
| Default | `3000` — used when `PORT` is unset, empty, or only whitespace |
| Accepted | A whole number from `1024` to `65535`; surrounding whitespace is trimmed |
| Rejected | Anything that is not a whole number in that range — other text, and decimals — or that falls outside it |

Choose another port — this starts a server in the foreground on `4000`, so stop it with CTRL+C when you are done:

```bash
PORT=4000 node server.js
```

```text
Server listening on port 4000
```

A rejected value writes one line to stderr, exits with status `1` and binds nothing, so no port is taken and no startup line is printed:

```bash
PORT=abc node server.js
echo $?
```

```text
Invalid PORT value "abc". Set PORT to an integer between 1024 and 65535, or unset it to use 3000.
1
```

`3000.5`, `0`, `80`, `65535x` and `65536` are rejected the same way, each quoting the value it read. Ports below `1024` — `80` among them — are refused by that same range check before any bind is attempted, and no flag, argument or other environment variable widens the range, so the server cannot be moved onto a privileged port by configuration.

If the port is already taken, the server says so and exits `1` instead of printing a stack trace. Start a server on `3000` again with the command from [Running](#running) — [Shutdown](#shutdown) stopped the one you had — then start a second one in another shell:

```bash
node server.js
echo $?
```

```text
Cannot bind to port 3000: address already in use. Stop the process using port 3000 or start on a different port, e.g. PORT=3001 npm start.
1
```

A bind that fails for any reason other than the port being taken follows the same reporting path: one line on stderr, exit status `1`, no port taken, no startup line and no retry, whether the operating system refused the port with `EACCES` or the requested address is not available, which the runtime reports as `EADDRNOTAVAIL`. That line is the port, then the runtime's error code, then the runtime's own message, space separated — `Cannot start server on port <PORT>: <ERR_CODE> <error message>` — and the code appears twice because that message opens with `listen <CODE>:`. A refusal of this kind comes from the operating system rather than from anything a reader sets up, so there is no command to show alongside it: a run that hit one on `5000` printed this.

```text
Cannot start server on port 5000: EACCES listen EACCES: permission denied 0.0.0.0:5000
1
```

## Latency check

The loop measures a server that is already answering, so leave the one from [Running](#running) listening on `3000` and run the loop from a second shell. Ten requests to the greeting, each reporting its total time in seconds:

```bash
for i in $(seq 1 10); do curl -s -o /dev/null -w '%{time_total}\n' http://localhost:3000/hello; done
```

```text
0.000650
0.000756
0.000738
0.000968
0.000713
0.001312
0.000385
0.000374
0.000481
0.000421
```

On an otherwise idle machine over loopback each value should be below `0.010`. The handler does no I/O, no parsing and no work beyond one route comparison and one response write, which is what keeps it there. The figure is connection plus handler time as curl measures it, so it is an observation about a machine rather than a guarantee: a busy or throttled host will report more.
