const http = require('http');
const assert = require('assert');
const { spawn } = require('child_process');

// The project root, resolved without the path module: this script may require nothing
// beyond http, assert and child_process.
const projectRoot = __dirname + '/..';

// The exact output the server is contracted to produce. Each literal lives here once, so
// a gate compares against the same string the server prints rather than retyping it.
const STARTUP_PREFIX = 'Server listening on port ';
const SHUTDOWN_LINE = 'Shutting down server';
const HELLO_BODY = 'Hello world';
const NOT_FOUND_BODY = 'Not Found';

// No constant for the 500 body and no gate for it: nothing a client can send makes a handler
// throw, so that status is unreachable from outside and a constant would be dead code.
const PLAIN_TEXT = 'text/plain';
const DEFAULT_PORT = 3000;
const REQUEST_LOG_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z [A-Z]+ \/\S*$/m;

const STARTUP_TIMEOUT_MS = 5000;
const EXIT_TIMEOUT_MS = 5000;
const STOP_TIMEOUT_MS = 5000;
const REQUEST_TIMEOUT_MS = 5000;
const OUTPUT_POLL_INTERVAL_MS = 20;
const DEFAULT_PORT_ATTEMPTS = 3;
const FREE_PORT_ATTEMPTS = 2;

const LATENCY_SAMPLES = 200;
const LATENCY_BUDGET_MS = 10;
const CONCURRENT_REQUESTS = 20;
const CONCURRENT_BUDGET_MS = 1000;
const SUSTAINED_REQUESTS = 1000;

const failures = [];

/**
 * Waits for a number of milliseconds.
 *
 * @param {number} ms The delay in milliseconds.
 * @returns {Promise<void>} Resolves after the delay.
 */
function sleep(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * Returns the median of a sample, averaging the two middle values of an even count.
 *
 * @param {number[]} values The samples to summarise; the array is not mutated.
 * @returns {number} The median sample.
 */
function median(values) {
  const sorted = values.slice().sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);

  if (sorted.length % 2 === 0) {
    return (sorted[middle - 1] + sorted[middle]) / 2;
  }

  return sorted[middle];
}

/**
 * Counts the lines of a captured stream that equal a literal exactly.
 *
 * A line comparison rather than a substring search, so a startup line for port 30001
 * is never counted as the startup line for port 3000.
 *
 * @param {string} text The captured output.
 * @param {string} expected The exact line to count.
 * @returns {number} How many lines are exactly that line.
 */
function countLines(text, expected) {
  return text.split('\n').filter((line) => line === expected).length;
}

/**
 * Collects the request-log lines a captured stream holds.
 *
 * @param {string} text The captured stdout.
 * @returns {string[]} One entry per line matching the request-log format.
 */
function logLines(text) {
  return text.split('\n').filter((line) => REQUEST_LOG_PATTERN.test(line));
}

/**
 * Renders the startup line the server prints for a port.
 *
 * @param {number|string} port The port the server bound.
 * @returns {string} The exact startup line.
 */
function startupLine(port) {
  return STARTUP_PREFIX + port;
}

/**
 * Renders the message the server prints for a rejected PORT value.
 *
 * @param {number|string} value The raw PORT value as exported.
 * @returns {string} The exact stderr line.
 */
function invalidPortMessage(value) {
  // The server quotes the value exactly as it received it, padding included, so the
  // expected line is rendered from the raw value rather than from a trimmed copy.
  return `Invalid PORT value "${String(value)}": expected an integer between 1024 and 65535.`;
}

/**
 * Renders the message the server prints when the port is already taken.
 *
 * @param {number|string} port The port that could not be bound.
 * @returns {string} The exact stderr line.
 */
function bindConflictMessage(port) {
  return `Port ${port} is already in use. Stop the process using it or set PORT to a different port.`;
}

/**
 * Renders an observed exit for a message.
 *
 * @param {{code: number|null, signal: string|null}|null} exit The observed exit, or null.
 * @returns {string} A single-line description.
 */
function describeExit(exit) {
  if (exit === null) {
    return 'still running';
  }

  return `code ${exit.code}, signal ${exit.signal}`;
}

/**
 * Collapses text to one line, so a gate's FAIL line stays a single line.
 *
 * @param {string} text The text to collapse.
 * @returns {string} The collapsed text.
 */
function oneLine(text) {
  return String(text).replace(/\s+/g, ' ').trim();
}

/**
 * Runs one gate, prints exactly one PASS or FAIL line for it, and records any failure.
 *
 * A gate that throws fails itself; it never takes the suite down with it.
 *
 * @param {string} id The gate id, printed verbatim.
 * @param {function(): (string|Promise<string>)} gate The gate; it returns an optional note.
 * @returns {Promise<void>} Resolves once the result is printed.
 */
async function runGate(id, gate) {
  let note;

  try {
    note = await gate();
  } catch (error) {
    failures.push(id);
    console.log(`FAIL ${id}: ${oneLine(error.message)}`);
    return;
  }

  console.log(`PASS ${id}`);

  if (note) {
    for (const line of String(note).split('\n')) {
      console.log(`  ${line}`);
    }
  }
}

/**
 * Binds and releases an ephemeral port, so a gate has a port that is free right now.
 *
 * The port is read from the runtime rather than guessed, and checked against the range
 * the server accepts, because a probed port below 1024 could never be configured.
 *
 * @returns {Promise<number>} The freed port.
 */
function probeFreePort() {
  return new Promise((resolve, reject) => {
    const probe = http.createServer();

    probe.on('error', reject);

    probe.listen(0, () => {
      const port = probe.address().port;

      probe.close((error) => {
        if (error) {
          reject(error);
          return;
        }

        try {
          assert.ok(port >= 1024, `probe derived port ${port}, below the configured range`);
        } catch (assertionError) {
          reject(assertionError);
          return;
        }

        resolve(port);
      });
    });
  });
}

/**
 * Issues one HTTP request against the server and reads the whole response.
 *
 * Only the response is read; nothing is ever sent in a request body and no request
 * header is inspected, which matches how the server is written.
 *
 * @param {number} port The port the server listens on.
 * @param {{method?: string, path?: string, agent?: http.Agent|false}} [options] Method,
 *   request target and connection pooling; by default a request opens its own connection.
 * @returns {Promise<{statusCode: number, headers: object, body: string}>} The response.
 */
function request(port, options) {
  const settings = options === undefined ? {} : options;
  const method = settings.method === undefined ? 'GET' : settings.method;
  const path = settings.path === undefined ? '/' : settings.path;
  const agent = settings.agent === undefined ? false : settings.agent;

  return new Promise((resolve, reject) => {
    let settled = false;
    let guard = null;

    const finish = (error, response) => {
      if (settled) {
        return;
      }

      settled = true;
      clearTimeout(guard);

      if (error) {
        reject(error);
        return;
      }

      resolve(response);
    };

    const req = http.request({ host: '127.0.0.1', port, method, path, agent }, (res) => {
      let body = '';

      res.setEncoding('utf8');
      res.on('data', (chunk) => {
        body += chunk;
      });
      res.on('end', () => {
        finish(null, { statusCode: res.statusCode, headers: res.headers, body });
      });
      res.on('error', (error) => {
        finish(error);
      });
    });

    guard = setTimeout(() => {
      req.destroy();
      finish(new Error(`${method} ${path} on port ${port} produced no response`));
    }, REQUEST_TIMEOUT_MS);

    req.on('error', (error) => {
      finish(error);
    });
    req.end();
  });
}

/**
 * Spawns `node server.js` from the project root and captures everything it prints.
 *
 * The child's stdout and stderr are consumed as they arrive instead of being left
 * attached to a slow pipe, so the request log never becomes the cost a latency gate
 * measures, and a gate polls the accumulated text rather than reading it once.
 *
 * @param {{port?: number|string, omitPort?: boolean}} [options] The PORT value to export,
 *   or omitPort to spawn with PORT removed from the environment.
 * @returns {object} A handle exposing child, stdout, stderr, exit,
 *   waitForOutput(predicate, timeoutMs), waitForExit(timeoutMs) and stop().
 */
function spawnServer(options) {
  const settings = options === undefined ? {} : options;
  const env = { ...process.env };

  if (settings.omitPort) {
    delete env.PORT;
  } else {
    env.PORT = String(settings.port);
  }

  const child = spawn(process.execPath, ['server.js'], {
    cwd: projectRoot,
    env,
    stdio: ['ignore', 'pipe', 'pipe']
  });

  const state = { stdout: '', stderr: '', exit: null, spawnError: null };
  const closeWaiters = new Set();

  child.stdout.setEncoding('utf8');
  child.stderr.setEncoding('utf8');
  child.stdout.on('data', (chunk) => {
    state.stdout += chunk;
  });
  child.stderr.on('data', (chunk) => {
    state.stderr += chunk;
  });

  // 'close' rather than 'exit': it fires once the child's stdio has closed too, so the
  // captured output is complete before a gate asserts on it.
  child.once('close', (code, signal) => {
    state.exit = { code, signal };

    for (const waiter of Array.from(closeWaiters)) {
      waiter(state.exit);
    }

    closeWaiters.clear();
  });

  child.once('error', (error) => {
    state.spawnError = error;
  });

  /**
   * Describes the captured state for a failure message.
   *
   * @returns {string} stdout and stderr, escaped onto one line.
   */
  function describeState() {
    return `stdout ${JSON.stringify(state.stdout)}, stderr ${JSON.stringify(state.stderr)}`;
  }

  /**
   * Waits until the captured output satisfies a predicate.
   *
   * @param {function(string, string): boolean} predicate Receives stdout and stderr.
   * @param {number} [timeoutMs] How long to poll before failing.
   * @returns {Promise<void>} Resolves when the predicate holds.
   */
  function waitForOutput(predicate, timeoutMs) {
    const limit = timeoutMs === undefined ? STARTUP_TIMEOUT_MS : timeoutMs;

    return new Promise((resolve, reject) => {
      const startedAt = Date.now();

      (function poll() {
        if (state.spawnError !== null) {
          reject(state.spawnError);
          return;
        }

        if (predicate(state.stdout, state.stderr)) {
          resolve();
          return;
        }

        if (state.exit !== null) {
          reject(new Error(`the server ended (${describeExit(state.exit)}) before that output`));
          return;
        }

        if (Date.now() - startedAt >= limit) {
          reject(new Error(`no expected output within ${limit} ms; ${describeState()}`));
          return;
        }

        setTimeout(poll, OUTPUT_POLL_INTERVAL_MS);
      })();
    });
  }

  /**
   * Waits for the child to end and its stdio to close.
   *
   * @param {number} [timeoutMs] How long to wait before failing.
   * @returns {Promise<{code: number|null, signal: string|null}>} The observed exit.
   */
  function waitForExit(timeoutMs) {
    const limit = timeoutMs === undefined ? EXIT_TIMEOUT_MS : timeoutMs;

    if (state.spawnError !== null) {
      return Promise.reject(state.spawnError);
    }

    if (state.exit !== null) {
      return Promise.resolve(state.exit);
    }

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        closeWaiters.delete(onClose);
        reject(new Error(`the server was still running ${limit} ms after it was told to stop`));
      }, limit);

      function onClose(exit) {
        clearTimeout(timer);
        resolve(exit);
      }

      closeWaiters.add(onClose);
    });
  }

  /**
   * Ends the child if it is still running, so no server outlives its gate.
   *
   * Never rejects: cleanup must not mask the failure that made cleanup necessary.
   *
   * @returns {Promise<{code: number|null, signal: string|null}|null>} The exit, or null.
   */
  async function stop() {
    if (state.exit !== null) {
      return state.exit;
    }

    child.kill('SIGKILL');

    try {
      return await waitForExit(STOP_TIMEOUT_MS);
    } catch {
      return state.exit;
    }
  }

  return {
    child,
    get stdout() {
      return state.stdout;
    },
    get stderr() {
      return state.stderr;
    },
    get exit() {
      return state.exit;
    },
    waitForOutput,
    waitForExit,
    stop
  };
}

/**
 * Starts the server on a probed free port and waits for its startup line.
 *
 * A bind conflict on the first attempt means another process took the port in the window
 * between the probe closing and the child binding, so the retry probes a new port;
 * retrying the lost value would fail identically.
 *
 * @returns {Promise<{handle: object, port: number}>} The running server and its port.
 */
async function startServerOnFreePort() {
  let lastError = null;

  for (let attempt = 1; attempt <= FREE_PORT_ATTEMPTS; attempt += 1) {
    const port = await probeFreePort();
    const handle = spawnServer({ port });

    try {
      await handle.waitForOutput((stdout) => countLines(stdout, startupLine(port)) === 1);
      return { handle, port };
    } catch (error) {
      lastError = error;
      const conflicted = handle.stderr.includes(bindConflictMessage(port));
      await handle.stop();

      if (!conflicted) {
        throw error;
      }
    }
  }

  throw lastError;
}

/**
 * Asks the server to shut down with SIGINT and waits for it to end.
 *
 * On Windows a signal cannot be delivered to a child process: child.kill('SIGINT')
 * force-terminates it, so the server's handler never runs and no exit code is observable.
 * This is a property of the platform, not of the server - which is why the gate that
 * asserts the graceful path asserts it where the signal is delivered, and the graceful
 * path itself is documented as an interactive CTRL+C check.
 *
 * @param {object} handle The server handle.
 * @param {number} timeoutMs How long to wait for the exit.
 * @returns {Promise<{exit: {code: number|null, signal: string|null}|null, elapsedMs: number}>}
 *   The observed exit, or null when the server was still running at the timeout.
 */
async function sendSigint(handle, timeoutMs) {
  const startedAt = Date.now();

  if (handle.exit === null) {
    handle.child.kill('SIGINT');
  }

  let exit = null;

  try {
    exit = await handle.waitForExit(timeoutMs);
  } catch {
    exit = null;
  }

  return { exit, elapsedMs: Date.now() - startedAt };
}

/**
 * Asserts nothing accepts connections on a port any more.
 *
 * @param {number} port The port to check.
 * @returns {Promise<void>} Resolves when the connection is refused.
 */
async function assertPortReleased(port) {
  try {
    await request(port, { path: '/hello' });
  } catch {
    return;
  }

  throw new Error(`port ${port} still accepts connections after the server stopped`);
}

/**
 * Gate startup-default-port: with PORT absent from the environment the server binds 3000.
 *
 * Port 3000 is bound by design - the gate exists to prove the default is 3000, so the port
 * cannot be arbitrary. This host is shared with other checkouts, so a transient collision
 * is retried on the same default; a persistent one is a FAIL naming the cause, never a
 * silent skip.
 *
 * @returns {Promise<string>} A note describing the observation.
 */
async function gateStartupDefaultPort() {
  for (let attempt = 1; attempt <= DEFAULT_PORT_ATTEMPTS; attempt += 1) {
    const handle = spawnServer({ omitPort: true });
    let note = null;
    let failure = null;

    try {
      await handle.waitForOutput((stdout) => countLines(stdout, startupLine(DEFAULT_PORT)) === 1);

      if (handle.exit !== null) {
        throw new Error(`the server exited instead of listening (${describeExit(handle.exit)})`);
      }

      assert.strictEqual(handle.stderr, '', `stderr was not empty: ${JSON.stringify(handle.stderr)}`);
      assert.strictEqual(
        countLines(handle.stdout, startupLine(DEFAULT_PORT)),
        1,
        `startup lines were ${JSON.stringify(handle.stdout)}`
      );

      note = `printed "${startupLine(DEFAULT_PORT)}" once, stderr empty, still listening`;
    } catch (error) {
      failure = error;
    }

    const conflicted = handle.stderr.includes(bindConflictMessage(DEFAULT_PORT));
    await handle.stop();

    if (note !== null) {
      return note;
    }

    if (!conflicted) {
      throw failure;
    }

    await sleep(200);
  }

  throw new Error(`port ${DEFAULT_PORT} already in use on this host`);
}

/**
 * Gate get-hello-200-body: GET /hello answers 200 with the fixed greeting.
 *
 * @returns {Promise<string>} A note describing the response.
 */
async function gateGetHello200Body() {
  const { handle, port } = await startServerOnFreePort();

  try {
    const response = await request(port, { path: '/hello' });

    assert.strictEqual(response.statusCode, 200, `status was ${response.statusCode}`);
    assert.strictEqual(
      response.headers['content-type'],
      PLAIN_TEXT,
      `Content-Type was ${JSON.stringify(response.headers['content-type'])}`
    );
    assert.strictEqual(
      response.headers['content-length'],
      '11',
      `Content-Length was ${JSON.stringify(response.headers['content-length'])}`
    );
    assert.strictEqual(response.body, HELLO_BODY, `body was ${JSON.stringify(response.body)}`);

    return `200, Content-Type ${PLAIN_TEXT}, Content-Length 11, body ${JSON.stringify(HELLO_BODY)}`;
  } finally {
    await handle.stop();
  }
}

/**
 * Gate unknown-route-404: an undefined path answers 404 with the fixed not-found body.
 *
 * @returns {Promise<string>} A note describing the response.
 */
async function gateUnknownRoute404() {
  const { handle, port } = await startServerOnFreePort();

  try {
    const response = await request(port, { path: '/invalid' });

    assert.strictEqual(response.statusCode, 404, `status was ${response.statusCode}`);
    assert.strictEqual(
      response.headers['content-type'],
      PLAIN_TEXT,
      `Content-Type was ${JSON.stringify(response.headers['content-type'])}`
    );
    // 9 bytes proves the body carries no trailing newline.
    assert.strictEqual(
      response.headers['content-length'],
      '9',
      `Content-Length was ${JSON.stringify(response.headers['content-length'])}`
    );
    assert.strictEqual(response.body, NOT_FOUND_BODY, `body was ${JSON.stringify(response.body)}`);

    return `404, Content-Type ${PLAIN_TEXT}, body ${JSON.stringify(NOT_FOUND_BODY)}`;
  } finally {
    await handle.stop();
  }
}

/**
 * Gate post-hello-404: the method is part of the route key, so POST /hello is a miss.
 *
 * Strict equality on 404 also settles that no 405 exists - a method-aware error taxonomy
 * would answer POST /hello with 405 and fail here.
 *
 * @returns {Promise<string>} A note describing the response.
 */
async function gatePostHello404() {
  const { handle, port } = await startServerOnFreePort();

  try {
    const response = await request(port, { method: 'POST', path: '/hello' });

    assert.strictEqual(response.statusCode, 404, `status was ${response.statusCode}`);
    assert.strictEqual(
      response.headers['content-type'],
      PLAIN_TEXT,
      `Content-Type was ${JSON.stringify(response.headers['content-type'])}`
    );
    assert.strictEqual(response.body, NOT_FOUND_BODY, `body was ${JSON.stringify(response.body)}`);

    return `POST /hello answered 404 ${JSON.stringify(NOT_FOUND_BODY)}, not 405`;
  } finally {
    await handle.stop();
  }
}

/**
 * Gate request-log-format: every request produces one ISO-8601 method path line.
 *
 * The "logged before routing" half of the requirement cannot be settled here: the child's
 * piped stdout reaches this process asynchronously, so the line's position relative to the
 * route decision is not observable. It is settled by inspection of handleRequest.
 *
 * @returns {Promise<string>} A note describing the logged lines.
 */
async function gateRequestLogFormat() {
  const { handle, port } = await startServerOnFreePort();

  try {
    // One at a time, so the three lines are ordered by construction rather than by timing.
    await request(port, { path: '/hello' });
    await request(port, { path: '/invalid' });
    await request(port, { method: 'POST', path: '/hello' });

    await handle.waitForOutput((stdout) => logLines(stdout).length === 3);

    const lines = logLines(handle.stdout);
    assert.strictEqual(
      lines.length,
      3,
      `expected 3 request-log lines, found ${lines.length}: ${JSON.stringify(lines)}`
    );

    const fields = lines.map((line) => line.replace(/^\S+ /, ''));
    assert.deepStrictEqual(
      fields,
      ['GET /hello', 'GET /invalid', 'POST /hello'],
      `logged fields were ${JSON.stringify(fields)}`
    );

    return `three lines, in order: ${fields.join(' | ')}`;
  } finally {
    await handle.stop();
  }
}

/**
 * Gate sigint-clean-exit: SIGINT stops the server instead of leaving it holding the port.
 *
 * An idle keep-alive socket is left open on purpose: server.close() alone would wait for it,
 * so this is where the tracked-socket teardown is observed. Where the platform delivers the
 * signal the gate asserts the whole contract - exit code 0 and the shutdown line exactly
 * once - with the socket still open. Windows cannot deliver SIGINT to a child process:
 * child.kill('SIGINT') force-terminates it, so the handler never runs and no exit code is
 * observable; there the gate asserts the teardown it can observe, and the graceful path is
 * the interactive CTRL+C check: start the server in a shell, press CTRL+C, and it prints
 * "Shutting down server" once and exits 0.
 *
 * @returns {Promise<string>} A note describing what was observed.
 */
async function gateSigintCleanExit() {
  const { handle, port } = await startServerOnFreePort();
  const agent = new http.Agent({ keepAlive: true, maxSockets: 1 });

  try {
    const response = await request(port, { path: '/hello', agent });
    assert.strictEqual(response.statusCode, 200, `status was ${response.statusCode}`);

    // Wait for the request to be logged, so shutdown is not racing a request still in flight.
    await handle.waitForOutput((stdout) => logLines(stdout).length === 1);

    const { exit, elapsedMs } = await sendSigint(handle, EXIT_TIMEOUT_MS);

    if (exit === null) {
      throw new Error(`the server was still running ${EXIT_TIMEOUT_MS} ms after SIGINT`);
    }

    if (exit.code === 0) {
      const shutdownLines = countLines(handle.stdout, SHUTDOWN_LINE);
      assert.strictEqual(
        shutdownLines,
        1,
        `"${SHUTDOWN_LINE}" was printed ${shutdownLines} times`
      );
      return `exit 0 in ${elapsedMs} ms with an idle keep-alive socket open; ` +
        `"${SHUTDOWN_LINE}" printed once`;
    }

    if (process.platform !== 'win32') {
      throw new Error(`expected exit code 0 on SIGINT, observed ${describeExit(exit)}`);
    }

    await assertPortReleased(port);

    return 'Windows cannot deliver SIGINT to a child process, so the handler never ran and\n' +
      'exit 0 is not observable here; the graceful path is the interactive check, where\n' +
      'CTRL+C prints "Shutting down server" once and the shell reports exit code 0';
  } finally {
    agent.destroy();
    await handle.stop();
  }
}

/**
 * Gate latency-under-10ms: the median round trip for GET /hello stays under the budget.
 *
 * Sampled in this process over one keep-alive connection, so the figure describes handler
 * latency rather than connection setup - and it characterises this host as much as the
 * code: another machine, or a loaded one, moves it without any change to the server.
 *
 * @returns {Promise<string>} A note reporting the median and the maximum.
 */
async function gateLatencyUnder10ms() {
  const { handle, port } = await startServerOnFreePort();
  const agent = new http.Agent({ keepAlive: true, maxSockets: 1 });

  try {
    const samples = [];

    for (let index = 0; index < LATENCY_SAMPLES; index += 1) {
      const startedAt = process.hrtime.bigint();
      const response = await request(port, { path: '/hello', agent });
      const elapsedMs = Number(process.hrtime.bigint() - startedAt) / 1e6;

      assert.strictEqual(
        response.statusCode,
        200,
        `sample ${index + 1} answered ${response.statusCode}`
      );
      assert.strictEqual(
        response.body,
        HELLO_BODY,
        `sample ${index + 1} body was ${JSON.stringify(response.body)}`
      );

      samples.push(elapsedMs);
    }

    const medianMs = median(samples);
    const maxMs = Math.max(...samples);

    assert.ok(
      medianMs < LATENCY_BUDGET_MS,
      `median ${medianMs.toFixed(2)} ms is not under ${LATENCY_BUDGET_MS} ms`
    );

    return `median ${medianMs.toFixed(2)} ms, max ${maxMs.toFixed(2)} ms ` +
      `over ${LATENCY_SAMPLES} keep-alive requests`;
  } finally {
    agent.destroy();
    await handle.stop();
  }
}

/**
 * Gate concurrent-requests: requests issued together are all answered correctly.
 *
 * Every request opens its own connection here, so the gate exercises twenty sockets the
 * server must serve without any one of them waiting on another.
 *
 * @returns {Promise<string>} A note reporting the wall time.
 */
async function gateConcurrentRequests() {
  const { handle, port } = await startServerOnFreePort();

  try {
    const startedAt = Date.now();
    const responses = await Promise.all(
      Array.from({ length: CONCURRENT_REQUESTS }, () => request(port, { path: '/hello' }))
    );
    const elapsedMs = Date.now() - startedAt;

    for (const response of responses) {
      assert.strictEqual(
        response.statusCode,
        200,
        `a concurrent request answered ${response.statusCode}`
      );
      assert.strictEqual(
        response.body,
        HELLO_BODY,
        `a concurrent body was ${JSON.stringify(response.body)}`
      );
    }

    assert.ok(
      elapsedMs < CONCURRENT_BUDGET_MS,
      `${CONCURRENT_REQUESTS} concurrent requests took ${elapsedMs} ms`
    );

    return `${CONCURRENT_REQUESTS} concurrent requests, all 200 ${JSON.stringify(HELLO_BODY)}, ` +
      `in ${elapsedMs} ms`;
  } finally {
    await handle.stop();
  }
}

/**
 * Gate sustained-requests: a long sequential run stays correct on one connection.
 *
 * RSS is deliberately not sampled: reading a process's memory needs a module the boundary
 * excludes, so memory is observed by hand rather than here.
 *
 * @returns {Promise<string>} A note reporting the elapsed time.
 */
async function gateSustainedRequests() {
  const { handle, port } = await startServerOnFreePort();
  const agent = new http.Agent({ keepAlive: true, maxSockets: 1 });

  try {
    const startedAt = Date.now();

    for (let index = 0; index < SUSTAINED_REQUESTS; index += 1) {
      const response = await request(port, { path: '/hello', agent });

      assert.strictEqual(
        response.statusCode,
        200,
        `request ${index + 1} answered ${response.statusCode}`
      );
      assert.strictEqual(
        response.body,
        HELLO_BODY,
        `request ${index + 1} body was ${JSON.stringify(response.body)}`
      );
    }

    const elapsedMs = Date.now() - startedAt;

    return `${SUSTAINED_REQUESTS} sequential requests, all 200, in ${elapsedMs} ms on one socket`;
  } finally {
    agent.destroy();
    await handle.stop();
  }
}

/**
 * Gate port-override: an explicitly configured PORT is the port the server binds.
 *
 * The port is probed rather than fixed at the example value the documentation uses: this
 * host serves many checkouts at once, so a fixed port would collide with another run and
 * fail a server that is behaving correctly. The contract asserted is the same one - the
 * startup line names the configured port, never the default - and a bind conflict on the
 * probed port is retried once on a newly probed one.
 *
 * @returns {Promise<string>} A note describing the startup line and the response.
 */
async function gatePortOverride() {
  const { handle, port } = await startServerOnFreePort();

  try {
    assert.strictEqual(
      countLines(handle.stdout, startupLine(port)),
      1,
      `startup line was ${JSON.stringify(handle.stdout)}`
    );
    assert.strictEqual(
      countLines(handle.stdout, startupLine(DEFAULT_PORT)),
      0,
      `the startup line named the default: ${JSON.stringify(handle.stdout)}`
    );

    const response = await request(port, { path: '/hello' });

    assert.strictEqual(response.statusCode, 200, `status was ${response.statusCode}`);
    assert.strictEqual(response.body, HELLO_BODY, `body was ${JSON.stringify(response.body)}`);

    return `"${startupLine(port)}" once, and GET /hello answered 200 on that port`;
  } finally {
    await handle.stop();
  }
}

/**
 * Gate invalid-port-exit-1: a rejected PORT value is reported and nothing is bound.
 *
 * @returns {Promise<string>} A note listing the rejected values.
 */
async function gateInvalidPortExit1() {
  const values = ['abc', '3000.5'];

  for (const value of values) {
    const handle = spawnServer({ port: value });

    try {
      const exit = await handle.waitForExit(EXIT_TIMEOUT_MS);

      assert.strictEqual(exit.code, 1, `PORT="${value}" exited with ${describeExit(exit)}`);
      assert.ok(
        handle.stderr.includes(invalidPortMessage(value)),
        `PORT="${value}" printed ${JSON.stringify(handle.stderr)}`
      );
      assert.ok(
        !handle.stdout.includes(STARTUP_PREFIX),
        `PORT="${value}" printed a startup line: ${JSON.stringify(handle.stdout)}`
      );
    } finally {
      await handle.stop();
    }
  }

  const quoted = values.map((value) => `"${value}"`).join(' and ');

  return `rejected ${quoted} with exit 1, the configuration message and no startup line`;
}

/**
 * Gate privileged-port-refused: no configuration puts the server on a privileged port.
 *
 * The rejection is the range check, not the operating system's permission: the server never
 * reaches listen(), which is why stderr carries no EACCES whatever the process may do.
 *
 * @returns {Promise<string>} A note listing the rejected values.
 */
async function gatePrivilegedPortRefused() {
  const values = ['80', '1023'];

  for (const value of values) {
    const handle = spawnServer({ port: value });

    try {
      const exit = await handle.waitForExit(EXIT_TIMEOUT_MS);

      assert.strictEqual(exit.code, 1, `PORT="${value}" exited with ${describeExit(exit)}`);
      assert.ok(
        handle.stderr.includes(invalidPortMessage(value)),
        `PORT="${value}" printed ${JSON.stringify(handle.stderr)}`
      );
      assert.ok(
        !handle.stdout.includes(STARTUP_PREFIX),
        `PORT="${value}" printed a startup line: ${JSON.stringify(handle.stdout)}`
      );
      assert.ok(
        !handle.stderr.includes('EACCES'),
        `PORT="${value}" reached a bind attempt: ${JSON.stringify(handle.stderr)}`
      );
    } finally {
      await handle.stop();
    }
  }

  const quoted = values.map((value) => `"${value}"`).join(' and ');

  return `refused ${quoted} before listening and with no EACCES`;
}

/**
 * Gate eaddrinuse-exit-1: a taken port is reported as a message, not as a crash.
 *
 * The first server keeps the port for the whole gate; the second must exit 1 carrying the
 * bind-conflict message and no stack trace, which is the difference between a handled error
 * and an uncaught exception.
 *
 * @returns {Promise<string>} A note describing the second server's failure.
 */
async function gateEaddrinuseExit1() {
  const { handle: serverA, port } = await startServerOnFreePort();
  let serverB = null;
  let failure = null;
  let note = '';

  try {
    serverB = spawnServer({ port });

    const exit = await serverB.waitForExit(EXIT_TIMEOUT_MS);

    assert.strictEqual(exit.code, 1, `the second server exited with ${describeExit(exit)}`);
    assert.ok(
      serverB.stderr.includes(bindConflictMessage(port)),
      `stderr was ${JSON.stringify(serverB.stderr)}`
    );

    const stackLines = serverB.stderr.split('\n').filter((line) => /^\s+at /.test(line));
    assert.deepStrictEqual(
      stackLines,
      [],
      `stderr carried a stack trace: ${JSON.stringify(serverB.stderr)}`
    );

    note = `second server exited 1 with ${JSON.stringify(bindConflictMessage(port))} ` +
      'and no stack trace';
  } catch (error) {
    failure = error;
  }

  if (serverB !== null) {
    await serverB.stop();
  }

  // The first server is closed last; its SIGINT path is asserted by the sigint gate above.
  const { exit: serverAExit } = await sendSigint(serverA, EXIT_TIMEOUT_MS);
  await serverA.stop();

  if (failure !== null) {
    throw failure;
  }

  if (serverAExit === null) {
    throw new Error(`the first server was still running ${EXIT_TIMEOUT_MS} ms after SIGINT`);
  }

  if (serverAExit.code !== 0 && process.platform !== 'win32') {
    throw new Error(`the first server exited with ${describeExit(serverAExit)}, expected code 0`);
  }

  return note;
}

/**
 * Gate manifest-fields: the manifest carries the required metadata and no dependencies.
 *
 * This is the single documented exception to the three-module boundary: requiring the JSON
 * manifest lets Node's own loader parse it, so reading it adds no module and no dependency.
 *
 * @returns {string} A note listing the checked fields.
 */
function gateManifestFields() {
  const manifest = require('../package.json');

  assert.ok(manifest.scripts !== null && typeof manifest.scripts === 'object', 'scripts absent');
  assert.ok(manifest.engines !== null && typeof manifest.engines === 'object', 'engines absent');

  assert.strictEqual(manifest.name, 'nodejs-tutorial-hello-world', `name was ${manifest.name}`);
  assert.strictEqual(manifest.version, '1.0.0', `version was ${manifest.version}`);
  assert.strictEqual(
    manifest.description,
    'Minimal Node.js HTTP server tutorial demonstrating single endpoint implementation',
    `description was ${manifest.description}`
  );
  assert.strictEqual(manifest.main, 'server.js', `main was ${manifest.main}`);
  assert.strictEqual(manifest.scripts.start, 'node server.js', 'scripts.start was wrong');
  assert.strictEqual(manifest.engines.node, '>=18.0.0', 'engines.node was wrong');
  assert.deepStrictEqual(
    manifest.keywords,
    ['nodejs', 'tutorial', 'http', 'server', 'beginner'],
    `keywords were ${JSON.stringify(manifest.keywords)}`
  );

  assert.strictEqual(manifest.dependencies, undefined, 'dependencies must be absent');
  assert.strictEqual(manifest.devDependencies, undefined, 'devDependencies must be absent');
  assert.strictEqual(manifest.type, undefined, 'type must be absent so CommonJS is implied');

  return 'name, version, description, main, scripts.start, engines.node and keywords match; ' +
    'no dependencies, devDependencies or type';
}

const gates = [
  ['startup-default-port', gateStartupDefaultPort],
  ['get-hello-200-body', gateGetHello200Body],
  ['unknown-route-404', gateUnknownRoute404],
  ['post-hello-404', gatePostHello404],
  ['request-log-format', gateRequestLogFormat],
  ['sigint-clean-exit', gateSigintCleanExit],
  ['latency-under-10ms', gateLatencyUnder10ms],
  ['concurrent-requests', gateConcurrentRequests],
  ['sustained-requests', gateSustainedRequests],
  ['port-override', gatePortOverride],
  ['invalid-port-exit-1', gateInvalidPortExit1],
  ['privileged-port-refused', gatePrivilegedPortRefused],
  ['eaddrinuse-exit-1', gateEaddrinuseExit1],
  ['manifest-fields', gateManifestFields]
];

/**
 * Runs every gate in order and reports the outcome.
 *
 * Gates run one after another: each starts and stops its own server, so a failing gate
 * leaves no shared state and no running process for the next one to inherit.
 *
 * @returns {Promise<void>} Resolves once the summary line is printed.
 */
async function run() {
  for (const gate of gates) {
    await runGate(gate[0], gate[1]);
  }

  const passed = gates.length - failures.length;

  console.log(`${passed} of ${gates.length} gates passed`);

  if (failures.length > 0) {
    console.log(`failed gates: ${failures.join(', ')}`);
    process.exitCode = 1;
    return;
  }

  process.exitCode = 0;
}

run().catch((error) => {
  console.error(`Test suite aborted: ${oneLine(error.message)}`);
  process.exitCode = 1;
});
