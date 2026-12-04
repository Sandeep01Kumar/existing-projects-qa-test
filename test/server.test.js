const http = require('http');
const assert = require('assert');
const { spawn } = require('child_process');

// The project root, resolved without the path module: this script requires no module beyond
// http, assert and child_process, and the manifest gate reads package.json as data rather
// than loading one for it.
const projectRoot = __dirname + '/..';

// The fixed values the whole suite shares, starting with the exact output the server is
// contracted to produce: each literal lives here once, so a gate compares against the same
// string the server prints rather than retyping it. There is no constant for the 500 body and
// no gate for it either - nothing a client can send makes a handler throw, so that status is
// unreachable from outside and a constant would be dead code.
const STARTUP_PREFIX = 'Server listening on port ';
const SHUTDOWN_LINE = 'Shutting down server';
const HELLO_BODY = 'Hello world';
const NOT_FOUND_BODY = 'Not Found';
const PLAIN_TEXT = 'text/plain';
const DEFAULT_PORT = 3000;
// The target the default-port absence probe sends: unique to that probe, so the request is
// identifiable in the server's own request log and an answer on the default port can be
// attributed to the server under test rather than to whoever else holds it.
const DEFAULT_PORT_PROBE_PATH = '/port-override-default-port-probe';
// The highest port the accepted range allows: the invalid-port gate observes that it is accepted.
const MAX_PORT = 65535;
// Field 2 is any HTTP token, not only an upper-case word: the contract is the method exactly
// as req.method reports it, so a lowercase or hyphenated token such as M-SEARCH is valid too.
const REQUEST_LOG_PATTERN =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z [!#$%&'*+\-.^_`|~0-9A-Za-z]+ \/\S*$/m;

const STARTUP_TIMEOUT_MS = 5000;
const EXIT_TIMEOUT_MS = 5000;
const STOP_TIMEOUT_MS = 5000;
const REQUEST_TIMEOUT_MS = 5000;
const PROBE_TIMEOUT_MS = 5000;
const OUTPUT_POLL_INTERVAL_MS = 20;
// The request log line for a probe is written before the response, so this wait exists only for
// the latency of the child's stdout pipe and never for the request itself.
const ATTRIBUTION_TIMEOUT_MS = 2000;
const DEFAULT_PORT_ATTEMPTS = 3;
const FREE_PORT_ATTEMPTS = 2;

// The host variables a spawned server may inherit: the paths and the temporary directory the
// runtime needs to start on this platform. Nothing else is passed on, so a credential or a
// token held by the harness's own shell never reaches the application process, and PORT is
// supplied deliberately rather than inherited.
const CHILD_ENV_KEYS = new Set([
  'PATH', 'PATHEXT', 'SYSTEMROOT', 'WINDIR', 'TEMP', 'TMP', 'COMSPEC', 'HOME'
]);

// How far outside the window in which a request was issued its logged timestamp may fall and
// still be accepted: the child stamps the line when it writes it, a moment after the parent
// sent the request, and toISOString() carries whole milliseconds.
const TIMESTAMP_TOLERANCE_MS = 5000;

const LATENCY_SAMPLES = 200;
const LATENCY_BUDGET_MS = 10;
const CONCURRENT_REQUESTS = 20;
const CONCURRENT_BUDGET_MS = 1000;
const SUSTAINED_REQUESTS = 1000;
// The trailing block of the sustained run, each request on its own connection, so connection
// churn and the server's socket tracking are exercised instead of one socket being reused.
const SUSTAINED_FRESH_CONNECTION_REQUESTS = 50;

const failures = [];

// Gates that reported a contract this platform cannot observe. A skip is not a failure - the
// run still exits 0 - but it is named in the summary, so a green run never claims coverage of
// a contract nothing here established.
const skipped = [];

// Every child spawned and not yet closed. A run must never end with one of them alive: the
// default-port gate's child would hold 3000 for the next run.
const liveChildren = new Set();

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
 * Collects the complete request-log lines a captured stream holds.
 *
 * Only a complete line counts. A line still arriving is never a line yet: the pattern's
 * trailing `$` also matches the end of the captured text, so a chunk boundary in the middle of
 * a line would otherwise be counted as a match. A caller polling this count therefore never
 * sees a half-received line.
 *
 * @param {string} text The captured stdout.
 * @returns {string[]} One entry per complete line matching the request-log format.
 */
function logLines(text) {
  const lines = text.split('\n');

  // Text whose capture does not end with a newline leaves a line still arriving as its last
  // element; that element becomes a line once the capture continues past its own newline.
  if (lines[lines.length - 1] !== '') {
    lines.pop();
  }

  return lines.filter((line) => REQUEST_LOG_PATTERN.test(line));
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
 * Renders a PORT value the way the server quotes it on stderr.
 *
 * Every printable character is kept exactly as it was exported, with no trimming and no
 * requoting, so a server that printed a normalised copy would fail here rather than have this
 * helper reproduce its departure. Control characters are the one exception: the operator is
 * promised one plain-text line, so each C0 or C1 character is rendered as an \xNN escape,
 * which is what the server prints too.
 *
 * @param {number|string} value The raw PORT value as exported.
 * @returns {string} The value as the server quotes it.
 */
function quotedPortValue(value) {
  return String(value).replace(
    /[\u0000-\u001F\u007F-\u009F]/g,
    (character) => `\\x${character.charCodeAt(0).toString(16).padStart(2, '0')}`
  );
}

/**
 * Renders the message the server prints for a rejected PORT value.
 *
 * The value is quoted exactly as it was exported, padding included, with only the control
 * characters escaped, so the comparison is against the line an operator reads.
 *
 * @param {number|string} value The raw PORT value as exported.
 * @returns {string} The exact stderr line.
 */
function invalidPortMessage(value) {
  return (
    `Invalid PORT value "${quotedPortValue(value)}": ` +
    'expected an integer between 1024 and 65535.'
  );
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
 * Renders a server handle's captured state for a diagnostic message.
 *
 * Used where a message is built outside spawnServer's own closure, so a report of what an
 * attempt printed never has to be reconstructed from nothing.
 *
 * @param {object|null} handle The server handle, or null when there is none.
 * @returns {string} stdout, stderr and the observed exit, escaped onto one line.
 */
function describeHandle(handle) {
  if (handle === null) {
    return 'no attempt produced a handle';
  }

  return `stdout ${JSON.stringify(handle.stdout)}, stderr ${JSON.stringify(handle.stderr)}, ` +
    `exit ${describeExit(handle.exit)}`;
}

/**
 * Reports whether a handle's child ended on a bind conflict for a port.
 *
 * The observed exit code is required together with the message, so an unrelated edit to the
 * server's bind-conflict text disables a retry visibly rather than silently, and a child that
 * printed the line and kept running is never mistaken for one that lost the port.
 *
 * @param {object} handle The server handle.
 * @param {number|string} port The port the child was asked to bind.
 * @returns {boolean} True when the child exited 1 carrying the bind-conflict line.
 */
function exitedOnBindConflict(handle, port) {
  return handle.exit !== null && handle.exit.code === 1 &&
    handle.stderr.includes(bindConflictMessage(port));
}

/**
 * Runs one gate, prints exactly one PASS, SKIP or FAIL line for it, and records the outcome.
 *
 * A gate returns its note as a string, which makes it a PASS, or a { verdict: 'SKIP', reason }
 * object, which makes it a SKIP: a contract this platform cannot observe is named rather than
 * claimed, and a skip is never a failure. A gate that throws fails itself; it never takes the
 * suite down with it.
 *
 * @param {string} id The gate id, printed verbatim.
 * @param {function(): (string|{verdict: string, reason: string}|Promise<object|string>)} gate
 *   The gate; it returns an optional note line or lines, or a SKIP verdict whose reason is the
 *   one sentence saying why the contract could not be established on this platform.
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

  if (note !== null && typeof note === 'object' && note.verdict === 'SKIP') {
    skipped.push(id);
    console.log(`SKIP ${id}: ${oneLine(note.reason)}`);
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
 * @returns {Promise<number>} The freed port; rejects when the probe cannot settle.
 */
function probeFreePort() {
  return new Promise((resolve, reject) => {
    const probe = http.createServer();
    let timer = null;
    let settled = false;

    // Both callbacks this wait installs can fail to fire - the listen callback if the bind
    // never completes, the close callback if the socket does not close - so the timer is the
    // only path that ends it when neither fires, and without one the run would hang with no
    // FAIL line.
    const finish = (error, port) => {
      if (settled) {
        return;
      }

      settled = true;
      clearTimeout(timer);

      if (error) {
        reject(error);
        return;
      }

      resolve(port);
    };

    timer = setTimeout(() => {
      finish(new Error(`the port probe did not settle within ${PROBE_TIMEOUT_MS} ms`));

      // Closing keeps a listening handle from outliving the rejection; the close error, if
      // any, cannot change an outcome that has already been reported.
      if (probe.listening) {
        probe.close(() => {});
      }
    }, PROBE_TIMEOUT_MS);

    probe.on('error', (error) => {
      finish(error);
    });

    probe.listen(0, () => {
      const port = probe.address().port;

      probe.close((error) => {
        if (error) {
          finish(error);
          return;
        }

        try {
          assert.ok(port >= 1024, `probe derived port ${port}, below the configured range`);
        } catch (assertionError) {
          finish(assertionError);
          return;
        }

        finish(null, port);
      });
    });
  });
}

/**
 * Reports whether a port can be bound right now, by binding and releasing it.
 *
 * A bind rather than a connection: a port another process holds answers EADDRINUSE here,
 * while a port nobody is listening on is reported free. A gate uses it only to decide whether
 * a specific port can be tried on this host at all.
 *
 * @param {number} port The port to test.
 * @returns {Promise<boolean>} True when the probe bound the port and released it again.
 */
function probePortFree(port) {
  return new Promise((resolve) => {
    const probe = http.createServer();
    let timer = null;
    let settled = false;

    // Bounded like every other wait here: a probe that never reports back ends as "not free"
    // rather than leaving the run hanging with no FAIL line.
    const finish = (free) => {
      if (settled) {
        return;
      }

      settled = true;
      clearTimeout(timer);
      resolve(free);
    };

    timer = setTimeout(() => {
      finish(false);

      if (probe.listening) {
        probe.close(() => {});
      }
    }, PROBE_TIMEOUT_MS);

    probe.on('error', () => {
      finish(false);
    });

    probe.listen(port, () => {
      probe.close((error) => {
        finish(!error);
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
 * @param {{port?: number|string, omitPort?: boolean}} [options] Exactly one of port, the
 *   PORT value to export, or omitPort, to spawn with PORT absent from the environment.
 * @returns {object} A handle exposing child, stdout, stderr, exit,
 *   waitForOutput(predicate, timeoutMs), waitForExit(timeoutMs) and stop().
 * @throws {Error} When neither port nor omitPort is supplied, or when both are.
 */
function spawnServer(options) {
  const settings = options === undefined ? {} : options;
  const hasPort = settings.port !== undefined;
  const omitsPort = Boolean(settings.omitPort);

  // Called with neither, the helper would export the literal string "undefined" as PORT, and
  // the server's exit 1 would read as a server defect rather than as a misuse of the helper.
  if (hasPort === omitsPort) {
    throw new Error(
      'spawnServer accepts exactly one of { port } or { omitPort: true }, received ' +
      `${hasPort ? 'both' : 'neither'}`
    );
  }

  const env = {};

  // Windows environment names are case-insensitive, so keys are compared upper-cased: a variable
  // spelled systemRoot or Path on this host still matches the allowlist, and every other one -
  // PORT above all, which the caller sets itself - is dropped rather than inherited.
  for (const key of Object.keys(process.env)) {
    if (CHILD_ENV_KEYS.has(key.toUpperCase())) {
      env[key] = process.env[key];
    }
  }

  if (!omitsPort) {
    env.PORT = String(settings.port);
  }

  const child = spawn(process.execPath, ['server.js'], {
    cwd: projectRoot,
    env,
    stdio: ['ignore', 'pipe', 'pipe']
  });

  liveChildren.add(child);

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
    liveChildren.delete(child);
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
          reject(new Error(
            `the server ended (${describeExit(state.exit)}) before that output; ${describeState()}`
          ));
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
      const conflicted = exitedOnBindConflict(handle, port);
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
 * A refused or reset connection is the proof of release; any other failure - above all the
 * request guard's own timeout, raised when something accepts the connection and never
 * answers - is a failure to establish the claim rather than evidence for it.
 *
 * @param {number} port The port to check.
 * @returns {Promise<void>} Resolves when the connection is refused.
 * @throws {Error} When the port still answers, or when release could not be established.
 */
async function assertPortReleased(port) {
  try {
    await request(port, { path: '/hello' });
  } catch (error) {
    if (error.code === 'ECONNREFUSED' || error.code === 'ECONNRESET') {
      return;
    }

    throw new Error(`port ${port} could not be shown released: ${oneLine(error.message)}`);
  }

  throw new Error(`port ${port} still accepts connections after the server stopped`);
}

/**
 * Asserts that nothing accepts connections on a port the server was not asked to use.
 *
 * A refused or reset connection is the proof of silence; a response is the failure this exists
 * to catch, and any other failure means the silence could not be established, not that it holds.
 * A response alone says nothing about which process gave it, so the request carries a target
 * unique to the probe: a server that received it has that target in its own request log, and
 * that line is what attributes the answer.
 *
 * @param {number} port The port that must not answer.
 * @param {string} path The request target, chosen so the request is identifiable in the
 *   server's own request log.
 * @returns {Promise<void>} Resolves when the connection is refused.
 * @throws {Error} When the port answers, or when its silence could not be established.
 */
async function assertNothingListening(port, path) {
  try {
    await request(port, { path });
  } catch (error) {
    if (error.code === 'ECONNREFUSED' || error.code === 'ECONNRESET') {
      return;
    }

    throw new Error(
      `nothing listening on port ${port} could not be established: ${oneLine(error.message)}`
    );
  }

  throw new Error(
    `port ${port} answered a request although the server was configured for another port`
  );
}

/**
 * Reports whether the server under test logged a request to a path.
 *
 * An answer on a port the server was not configured for says nothing about which process gave
 * it; a request the server logged does, because the server writes its log line before it routes
 * and a request it never received leaves no line. The wait is bounded because the response
 * follows the log line: it covers the child's stdout pipe, not the request.
 *
 * @param {object} handle The server handle.
 * @param {string} path The request target the probe sent.
 * @returns {Promise<boolean>} True when the line appeared, false when it did not.
 * @throws {Error} When the server ended while the log line was awaited.
 */
async function loggedRequestTo(handle, path) {
  try {
    await handle.waitForOutput(
      (stdout) => logLines(stdout).some((line) => line.endsWith(' ' + path)),
      ATTRIBUTION_TIMEOUT_MS
    );
  } catch (error) {
    // A server that died during the observation is its own failure rather than an
    // unobservable port, so its end is reported instead of being retried as contention.
    if (handle.exit !== null) {
      throw error;
    }

    return false;
  }

  return true;
}

/**
 * Observes that nothing listens on the default port while the server runs on another one.
 *
 * Port 3000 is shared with every other checkout on this host, so a process that takes it
 * between the attempts would otherwise be indistinguishable from a server that also bound it.
 * Each answer is therefore attributed through the server's own request log: an answer the
 * server logged is its own and stays the failure it is, while an answer it did not log came
 * from another process and the same absence is observed again.
 *
 * @param {object} handle The running server, spawned with a port other than the default.
 * @returns {Promise<string>} The note line for the gate's third observation.
 * @throws {Error} When the server itself answered on the default port, or ended meanwhile.
 */
async function observeDefaultPortSilence(handle) {
  let lastReason = null;

  for (let attempt = 1; attempt <= DEFAULT_PORT_ATTEMPTS; attempt += 1) {
    try {
      await assertNothingListening(DEFAULT_PORT, DEFAULT_PORT_PROBE_PATH);

      return `nothing listens on port ${DEFAULT_PORT}`;
    } catch (error) {
      if (await loggedRequestTo(handle, DEFAULT_PORT_PROBE_PATH)) {
        throw error;
      }

      lastReason = oneLine(error.message);
    }

    if (attempt < DEFAULT_PORT_ATTEMPTS) {
      await sleep(200);
    }
  }

  // What the script observed, not what it guessed: nothing here knows which process holds the
  // port, so the holder is named as unidentifiable rather than charged to the server.
  return `the "nothing listens on ${DEFAULT_PORT}" half could not be observed on this host: ` +
    `${lastReason} on each of ${DEFAULT_PORT_ATTEMPTS} attempts, none of which the server under ` +
    'test logged, so another process on this shared host may hold the port - which one is not ' +
    'identifiable from here';
}

/**
 * Observes one default-port variant: which port the server binds when PORT carries no value.
 *
 * Port 3000 is bound by design - the gate exists to prove the default is 3000, so the port
 * cannot be arbitrary - and it is contacted rather than only reported: a server that printed
 * the literal while binding elsewhere fails here. This host is shared with other checkouts,
 * so a transient collision is retried on the same default; a persistent one is a FAIL that
 * reports what every attempt printed, never a silent skip and never a cause the script did
 * not observe.
 *
 * @param {string} label How the variant is named in the note.
 * @param {{port?: number|string, omitPort?: boolean}} settings What spawnServer is given: the
 *   PORT value the variant exports, or omitPort to spawn with PORT absent.
 * @returns {Promise<string>} A note describing the observation.
 */
async function observeDefaultPort(label, settings) {
  let lastHandle = null;
  let lastFailure = null;

  for (let attempt = 1; attempt <= DEFAULT_PORT_ATTEMPTS; attempt += 1) {
    const handle = spawnServer(settings);
    let note = null;
    let failure = null;

    lastHandle = handle;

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

      // The startup line alone cannot tell a server that prints the default port from one that
      // binds somewhere else, so the listening child is contacted on that port. A foreign
      // holder of 3000 would have produced the bind-conflict line instead of a startup line.
      const response = await request(DEFAULT_PORT, { path: '/hello' });

      assert.strictEqual(
        response.statusCode,
        200,
        `GET /hello on port ${DEFAULT_PORT} answered ${response.statusCode}`
      );
      assert.strictEqual(
        response.body,
        HELLO_BODY,
        `GET /hello on port ${DEFAULT_PORT} body was ${JSON.stringify(response.body)}`
      );

      note = `${label}: printed "${startupLine(DEFAULT_PORT)}" once, stderr empty, still ` +
        `listening, and GET /hello on port ${DEFAULT_PORT} answered 200 ` +
        `${JSON.stringify(HELLO_BODY)}`;
    } catch (error) {
      failure = error;
    }

    const conflicted = exitedOnBindConflict(handle, DEFAULT_PORT);
    await handle.stop();

    if (note !== null) {
      return note;
    }

    if (!conflicted) {
      throw failure;
    }

    lastFailure = failure;
    await sleep(200);
  }

  // What the script observed, not what it guessed: nothing here knows which process holds
  // 3000, so the message reports the attempts and leaves the captured output attached.
  throw new Error(
    `${label}: port ${DEFAULT_PORT} was not free for ${DEFAULT_PORT_ATTEMPTS} attempts: each ` +
    `attempt printed ${JSON.stringify(bindConflictMessage(DEFAULT_PORT))} (last attempt: ` +
    `${describeHandle(lastHandle)}, last failure: ` +
    `${lastFailure === null ? 'none' : oneLine(lastFailure.message)})`
  );
}

/**
 * Gate startup-default-port: the server binds 3000 whenever PORT carries no value.
 *
 * The default rule covers three inputs, so all three are observed: PORT absent from the
 * environment, PORT set to an empty string, and PORT set to whitespace only. Each variant runs
 * the same observation and the note names each one, so a server that defaulted only the unset
 * case fails here.
 *
 * @returns {Promise<string>} One note line per variant observed.
 */
async function gateStartupDefaultPort() {
  const variants = [
    ['PORT unset', { omitPort: true }],
    ['PORT empty', { port: '' }],
    ['PORT whitespace-only', { port: '   ' }]
  ];
  const notes = [];

  for (const variant of variants) {
    notes.push(await observeDefaultPort(variant[0], variant[1]));
  }

  return notes.join('\n');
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
 * Gate unknown-route-404: a path that is not exactly /hello answers 404 Not Found.
 *
 * The paths cover what exact, case-sensitive, non-prefix matching rejects: an unrelated path, a
 * trailing slash, a different case, and a longer path sharing the prefix. A matcher built on
 * startsWith('/hello') or on a case-insensitive comparison answers 200 to one of them, so the
 * gate pins the matching rule itself rather than the status of a single unknown path.
 *
 * @returns {Promise<string>} A note describing the responses.
 */
async function gateUnknownRoute404() {
  const { handle, port } = await startServerOnFreePort();
  const paths = ['/invalid', '/hello/', '/Hello', '/helloworld'];

  try {
    for (const path of paths) {
      const response = await request(port, { path });

      assert.strictEqual(response.statusCode, 404, `${path} answered ${response.statusCode}`);
      assert.strictEqual(
        response.headers['content-type'],
        PLAIN_TEXT,
        `${path} Content-Type was ${JSON.stringify(response.headers['content-type'])}`
      );
      // 9 bytes proves the body carries no trailing newline.
      assert.strictEqual(
        response.headers['content-length'],
        '9',
        `${path} Content-Length was ${JSON.stringify(response.headers['content-length'])}`
      );
      assert.strictEqual(
        response.body,
        NOT_FOUND_BODY,
        `${path} body was ${JSON.stringify(response.body)}`
      );
    }

    return `404, Content-Type ${PLAIN_TEXT}, body ${JSON.stringify(NOT_FOUND_BODY)} for ` +
      paths.join(', ');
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
 * The first request carries a query string, which pins the pathname the whole gate depends on:
 * a server that routed or logged the raw req.url answers 404 there, or logs /hello?x=1.
 *
 * Each line's timestamp must also fall inside the window the requests were issued in, widened
 * by a small tolerance, so a hardcoded constant - which fits the pattern for every request -
 * fails here. A stamp taken once at process start falls inside that tolerance, so it is not
 * caught; the window's job is to stop a value that never came from the request's own clock.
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
    // The window the requests are issued in, read immediately before the first and immediately
    // after the last, so each logged timestamp can be held to it rather than to its shape alone.
    const issuedFromMs = Date.now();

    // One at a time, so the three lines are ordered by construction rather than by timing.
    const hello = await request(port, { path: '/hello?x=1' });

    assert.strictEqual(hello.statusCode, 200, `GET /hello?x=1 answered ${hello.statusCode}`);
    assert.strictEqual(
      hello.body,
      HELLO_BODY,
      `GET /hello?x=1 body was ${JSON.stringify(hello.body)}`
    );

    await request(port, { path: '/invalid' });
    await request(port, { method: 'POST', path: '/hello' });

    const issuedToMs = Date.now();

    // The lines the predicate accepted are the lines that get asserted: re-reading the stream
    // afterwards asserts on a later state than the one the wait settled on.
    let accepted = null;

    await handle.waitForOutput((stdout) => {
      const lines = logLines(stdout);

      if (lines.length !== 3) {
        return false;
      }

      accepted = lines;
      return true;
    });

    assert.notStrictEqual(
      accepted,
      null,
      'no three-line request log was accepted to assert on'
    );

    const fields = accepted.map((line) => line.replace(/^\S+ /, ''));
    assert.deepStrictEqual(
      fields,
      ['GET /hello', 'GET /invalid', 'POST /hello'],
      `logged fields were ${JSON.stringify(fields)}`
    );

    const windowFromMs = issuedFromMs - TIMESTAMP_TOLERANCE_MS;
    const windowToMs = issuedToMs + TIMESTAMP_TOLERANCE_MS;

    for (const line of accepted) {
      // The leading 24 characters are toISOString()'s fixed-length output, which the pattern
      // above has already accepted as the right shape; this holds them to the request window.
      const timestamp = line.slice(0, 24);
      const parsedMs = Date.parse(timestamp);

      assert.ok(
        Number.isFinite(parsedMs),
        `logged timestamp ${JSON.stringify(timestamp)} in ${JSON.stringify(line)} is not a date`
      );
      assert.ok(
        parsedMs >= windowFromMs && parsedMs <= windowToMs,
        `logged timestamp ${JSON.stringify(timestamp)} in ${JSON.stringify(line)} is outside ` +
        `the request window ${windowFromMs}-${windowToMs}`
      );
    }

    return `three lines, in order: ${fields.join(' | ')}, timestamps inside the request ` +
      'window (the query string in the first request was neither matched nor logged)';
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
 * once - with the socket still open, and reports PASS. Windows cannot deliver SIGINT to a
 * child process: child.kill('SIGINT') force-terminates it, so the handler never runs and no
 * exit code is observable there. Rather than claim a contract the run never established,
 * win32 asserts the teardown it can observe - the process is gone and the port is released -
 * and reports SKIP, naming the interactive CTRL+C check the README documents as the place the
 * graceful path is verified: start the server in a shell, press CTRL+C, and it prints
 * "Shutting down server" once and exits 0. Only the verdict differs: a teardown assertion
 * that fails still fails the gate.
 *
 * @returns {Promise<string|{verdict: string, reason: string}>} A note describing what was
 *   observed, or, on a platform that cannot deliver the signal, the SKIP verdict and its
 *   reason.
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

    // The teardown is asserted before the verdict is claimed, so a server that survives its
    // own SIGINT or leaves its port behind fails this gate rather than being reported skipped.
    await assertPortReleased(port);

    return {
      verdict: 'SKIP',
      reason: 'the graceful path (exit code 0 plus the shutdown line) is not observable on ' +
        'win32: a programmatic SIGINT force-terminates the child instead of being delivered, ' +
        'so the gate asserted the observable teardown and port release instead, and the ' +
        'graceful path is the interactive CTRL+C check the README documents'
    };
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
 * The measurement approximates the property rather than settling it: the twenty-request run
 * describes this host as much as the code. The load half of "handles concurrent requests
 * without blocking" rests on the handlers being synchronous and non-blocking, because a real
 * load test would need a third-party tool the dependency boundary forbids.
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
 * Gate sustained-requests: a long sequential run stays correct on reused and fresh connections.
 *
 * The run is in two parts: 1,000 requests over one keep-alive connection, then 50 more, each on
 * its own connection. The second part is what exercises connection churn and the server's socket
 * tracking, which adds an entry per connection and removes it when the connection closes - one
 * reused socket cannot show that registry accumulating, so it says nothing about it.
 *
 * RSS is deliberately not sampled: reading a process's memory needs a module the boundary
 * excludes, so memory is observed by hand rather than here.
 *
 * @returns {Promise<string>} A note reporting the split and the elapsed time.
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

    // Each of these opens and closes its own connection, so the server sees the socket registry
    // grow and shrink rather than one long-lived entry.
    for (let index = 0; index < SUSTAINED_FRESH_CONNECTION_REQUESTS; index += 1) {
      const response = await request(port, { path: '/hello' });

      assert.strictEqual(
        response.statusCode,
        200,
        `fresh-connection request ${index + 1} answered ${response.statusCode}`
      );
      assert.strictEqual(
        response.body,
        HELLO_BODY,
        `fresh-connection request ${index + 1} body was ${JSON.stringify(response.body)}`
      );
    }

    const elapsedMs = Date.now() - startedAt;

    return `${SUSTAINED_REQUESTS} sequential requests on one reused connection, then ` +
      `${SUSTAINED_FRESH_CONNECTION_REQUESTS} each on its own connection, all 200 ` +
      `${JSON.stringify(HELLO_BODY)}, in ${elapsedMs} ms; one reused connection cannot show the ` +
      'socket registry accumulating, and RSS is deliberately not sampled';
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
 * startup line names the configured port and never the default, GET /hello answers 200
 * Hello world on that port, and nothing listens on the default port - and a bind conflict
 * on the probed port is retried once on a newly probed one.
 *
 * The third observation is attributed rather than assumed. The probe carries a request target
 * unique to it, so an answer on 3000 is evidence about the server under test only when the
 * server logged that request: an answer from another checkout's process on this shared host is
 * retried and, if it persists, named as an unobservable half rather than charged to the server,
 * while a server that really binds 3000 logs the request and fails here deterministically.
 *
 * @returns {Promise<string>} A note describing the startup line, the response and the default port.
 */
async function gatePortOverride() {
  const { handle, port } = await startServerOnFreePort();

  try {
    // Facts the startup wait does not establish: the run was silent on stderr, and the override
    // used a port that is not the default one the absence assertion below relies on.
    assert.notStrictEqual(port, DEFAULT_PORT, `the probed port was the default ${DEFAULT_PORT}`);
    assert.strictEqual(handle.stderr, '', `stderr was not empty: ${JSON.stringify(handle.stderr)}`);
    assert.strictEqual(
      countLines(handle.stdout, startupLine(DEFAULT_PORT)),
      0,
      `the startup line named the default: ${JSON.stringify(handle.stdout)}`
    );

    const response = await request(port, { path: '/hello' });

    assert.strictEqual(response.statusCode, 200, `status was ${response.statusCode}`);
    assert.strictEqual(response.body, HELLO_BODY, `body was ${JSON.stringify(response.body)}`);

    // The absence of a default-port startup line does not exclude a server that binds 3000 as
    // well, so the port itself is contacted while the server runs on the configured one, and the
    // answer is attributed through the server's own request log.
    const defaultPortObservation = await observeDefaultPortSilence(handle);

    return `"${startupLine(port)}" once and no startup line for ${DEFAULT_PORT}, stderr ` +
      `empty, GET /hello answered 200 on port ${port}, and ${defaultPortObservation}`;
  } finally {
    await handle.stop();
  }
}

/**
 * Gate invalid-port-exit-1: a rejected PORT value is reported and nothing is bound.
 *
 * The values cover each shape the range rule rejects: text that is not numeric at all, a
 * decimal, exponent and hexadecimal notation, a digit string with a trailing word, the one
 * port above the ceiling, and the values below the floor including 0 and a negative. The
 * ceiling itself has to be accepted, so the boundary is observed from both sides: those
 * rejections here, and 65535's acceptance in observeHighestPort below.
 *
 * Each message is counted as an exact line rather than searched for inside stderr, so a
 * duplicated line fails here, and a stack frame in stderr fails it too: a rejected
 * configuration value is one actionable message, never an uncaught exception.
 *
 * Values carrying control characters are asserted byte for byte as well. A line feed or a
 * carriage return and line feed would otherwise split the message over two stderr lines, and
 * the second could pass for a request-log record, while an escape byte would drive the
 * operator's terminal. The value is still quoted as exported, with only those characters
 * rendered as \xNN escapes, so a rejected PORT stays one plain-text line.
 *
 * @returns {Promise<string>} A note listing the rejected values.
 */
async function gateInvalidPortExit1() {
  const values = ['abc', '3000.5', '65536', '0', '-1', '3e3', '0x10', '3000abc'];

  for (const value of values) {
    const handle = spawnServer({ port: value });

    try {
      const exit = await handle.waitForExit(EXIT_TIMEOUT_MS);

      assert.strictEqual(exit.code, 1, `PORT="${value}" exited with ${describeExit(exit)}`);
      assert.strictEqual(
        countLines(handle.stderr, invalidPortMessage(value)),
        1,
        `PORT="${value}" printed ${JSON.stringify(handle.stderr)}`
      );

      const stackLines = handle.stderr.split('\n').filter((line) => /^\s+at /.test(line));
      assert.deepStrictEqual(
        stackLines,
        [],
        `PORT="${value}" stderr carried a stack trace: ${JSON.stringify(handle.stderr)}`
      );

      assert.ok(
        !handle.stdout.includes(STARTUP_PREFIX),
        `PORT="${value}" printed a startup line: ${JSON.stringify(handle.stdout)}`
      );
    } finally {
      await handle.stop();
    }
  }

  const controlValues = [
    '2010x\nFAKE LINE',
    '2010x\r\n2026-12-03T00:00:00.000Z GET /admin',
    '\u001b[31m2010x\u001b[0m',
  ];

  for (const value of controlValues) {
    const handle = spawnServer({ port: value });
    const label = `PORT=${JSON.stringify(value)}`;

    try {
      const exit = await handle.waitForExit(EXIT_TIMEOUT_MS);

      assert.strictEqual(exit.code, 1, `${label} exited with ${describeExit(exit)}`);
      assert.strictEqual(
        handle.stderr,
        `${invalidPortMessage(value)}\n`,
        `${label} printed ${JSON.stringify(handle.stderr)}`
      );

      // The message's own terminator is the only control byte it may carry.
      assert.ok(
        !/[\u0000-\u001f\u007f-\u009f]/.test(handle.stderr.slice(0, -1)),
        `${label} printed a raw control character: ${JSON.stringify(handle.stderr)}`
      );
      assert.ok(
        !handle.stdout.includes(STARTUP_PREFIX),
        `${label} printed a startup line: ${JSON.stringify(handle.stdout)}`
      );
    } finally {
      await handle.stop();
    }
  }

  const quoted = values.map((value) => `"${value}"`).join(', ');
  const escaped = controlValues.map((value) => `"${quotedPortValue(value)}"`).join(', ');
  const rejected = `rejected ${quoted} with exit 1, exactly one configuration message line, ` +
    'no stack trace and no startup line';
  const escapedNote = `rejected ${escaped} the same way with the control characters escaped ` +
    'as \\xNN, so stderr stays one plain-text line';

  return `${rejected}; ${escapedNote}; ${await observeHighestPort()}`;
}

/**
 * Observes that the highest port the range allows is accepted rather than rejected.
 *
 * A rejection binds nothing, so the values above cost no port, but the acceptance at the
 * boundary has to bind something: 65535 is probed first, and a host where it is already held
 * - or where another process takes it between the probe and the bind - reports the boundary as
 * unobserved rather than failing a server that never had the chance to listen.
 *
 * @returns {Promise<string>} A note describing the observation.
 */
async function observeHighestPort() {
  if (!(await probePortFree(MAX_PORT))) {
    return `port ${MAX_PORT} was in use on this host before it could be tried, so the upper ` +
      'bound of the accepted range was not observed';
  }

  const handle = spawnServer({ port: MAX_PORT });

  try {
    await handle.waitForOutput((stdout) => countLines(stdout, startupLine(MAX_PORT)) === 1);

    const response = await request(MAX_PORT, { path: '/hello' });

    assert.strictEqual(
      response.statusCode,
      200,
      `GET /hello on port ${MAX_PORT} answered ${response.statusCode}`
    );
    assert.strictEqual(
      response.body,
      HELLO_BODY,
      `GET /hello on port ${MAX_PORT} body was ${JSON.stringify(response.body)}`
    );

    return `port ${MAX_PORT} was accepted: it printed "${startupLine(MAX_PORT)}" once and ` +
      `answered 200 ${JSON.stringify(HELLO_BODY)}`;
  } catch (error) {
    // The port was free when it was probed, so a bind conflict now is another process arriving
    // between the probe and this child, not a defect in the server.
    if (exitedOnBindConflict(handle, MAX_PORT)) {
      return `port ${MAX_PORT} was taken by another process after it was probed, so the upper ` +
        'bound of the accepted range was not observed';
    }

    throw error;
  } finally {
    await handle.stop();
  }
}

/**
 * Gate privileged-port-refused: no configuration puts the server on a privileged port.
 *
 * The rejection is the range check, not the operating system's permission: the server never
 * reaches listen(), which is why stderr carries no EACCES whatever the process may do.
 *
 * The message is counted as an exact line and stack frames are excluded, as in the invalid-port
 * gate: a privileged value is refused the same way any other out-of-range value is.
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
      assert.strictEqual(
        countLines(handle.stderr, invalidPortMessage(value)),
        1,
        `PORT="${value}" printed ${JSON.stringify(handle.stderr)}`
      );

      const stackLines = handle.stderr.split('\n').filter((line) => /^\s+at /.test(line));
      assert.deepStrictEqual(
        stackLines,
        [],
        `PORT="${value}" stderr carried a stack trace: ${JSON.stringify(handle.stderr)}`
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

  return `refused ${quoted} before listening, each with exactly one configuration message ` +
    'line, no stack trace and no EACCES';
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

  // The first server is closed last. That it terminated at all is asserted here, because a child
  // left alive would hold the port for the rest of the run; what it exits with is not this gate's
  // contract - sigint-clean-exit owns the graceful path - so asserting a code here would report a
  // shutdown regression as a bind-conflict failure.
  const { exit: serverAExit } = await sendSigint(serverA, EXIT_TIMEOUT_MS);
  await serverA.stop();

  if (failure !== null) {
    throw failure;
  }

  if (serverAExit === null) {
    throw new Error(`the first server was still running ${EXIT_TIMEOUT_MS} ms after SIGINT`);
  }

  return note;
}

/**
 * Gate manifest-fields: the manifest carries the required metadata and no dependencies.
 *
 * The manifest is read by requiring it, so Node's own loader parses the JSON and the gate
 * compares the values the file holds; requiring a repository file adds no module and no
 * dependency to the three this script loads. A read that fails names the manifest's path.
 *
 * @returns {string} A note listing the checked fields.
 */
function gateManifestFields() {
  const manifestPath = projectRoot + '/package.json';
  let manifest;

  try {
    manifest = require('../package.json');
  } catch (error) {
    throw new Error(`could not read the manifest at ${manifestPath}: ${oneLine(error.message)}`);
  }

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
  assert.strictEqual(manifest.scripts.test, 'node test/server.test.js', 'scripts.test was wrong');
  assert.strictEqual(manifest.engines.node, '>=18.0.0', 'engines.node was wrong');
  assert.deepStrictEqual(
    manifest.keywords,
    ['nodejs', 'tutorial', 'http', 'server', 'beginner'],
    `keywords were ${JSON.stringify(manifest.keywords)}`
  );

  assert.strictEqual(manifest.dependencies, undefined, 'dependencies must be absent');
  assert.strictEqual(manifest.devDependencies, undefined, 'devDependencies must be absent');
  assert.strictEqual(manifest.type, undefined, 'type must be absent so CommonJS is implied');

  return 'name, version, description, main, scripts.start, scripts.test, engines.node and ' +
    'keywords match; no dependencies, devDependencies or type';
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
 * Ends every child a gate spawned that is still running.
 *
 * A run that ends with a child alive leaves a server.js holding its port behind, and for the
 * default-port gate's child that port is 3000, so the registry is drained on every exit path.
 * A child that already ended cannot be signalled; the guard keeps a failed kill from masking
 * the exit it runs on.
 *
 * @returns {void}
 */
function killLiveChildren() {
  for (const child of liveChildren) {
    try {
      child.kill('SIGKILL');
    } catch {
      // Nothing is left to release for a child that cannot be signalled.
    }
  }

  liveChildren.clear();
}

/**
 * Writes the closing summary and exits once it has been flushed.
 *
 * The exit is deliberate rather than left to the event loop: a handle a gate failed to
 * release must not turn a finished run into an indefinite hang. Exiting from the write
 * callback keeps a piped stdout from truncating the summary.
 *
 * @param {string[]} lines The summary lines, written in order.
 * @param {number} code The exit code to end the run with.
 * @returns {void}
 */
function exitAfterSummary(lines, code) {
  process.exitCode = code;

  process.stdout.write(`${lines.join('\n')}\n`, () => {
    process.exit(code);
  });
}

/**
 * Runs every gate in order and reports the outcome.
 *
 * Gates run one after another: each starts and stops its own server, so a failing gate
 * leaves no shared state and no running process for the next one to inherit.
 *
 * A passed gate is one that was actually asserted. A skipped gate is counted separately and
 * named on its own line, so the summary never reads as coverage the run does not have, and it
 * does not make the run fail: the platform cannot observe that contract, which is not a defect
 * in the server. Any failure is named and makes the run exit 1.
 *
 * @returns {Promise<void>} Resolves once the summary has been written and the exit requested.
 */
async function run() {
  for (const gate of gates) {
    await runGate(gate[0], gate[1]);
  }

  const passed = gates.length - failures.length - skipped.length;
  const lines = [
    skipped.length === 0
      ? `${passed} of ${gates.length} gates passed`
      : `${passed} of ${gates.length} gates passed, ${skipped.length} skipped`
  ];

  // Named rather than folded into the count: a reader of a green run has to see which
  // contracts rest on a check this platform cannot run.
  if (skipped.length > 0) {
    lines.push(`skipped gates: ${skipped.join(', ')}`);
  }

  if (failures.length > 0) {
    lines.push(`failed gates: ${failures.join(', ')}`);
  }

  exitAfterSummary(lines, failures.length > 0 ? 1 : 0);
}

// A run that is interrupted must not leave a server behind, and a run that finishes must end
// with its summary written rather than waiting on a handle a gate forgot to close.
process.once('exit', killLiveChildren);
process.once('SIGINT', () => {
  killLiveChildren();
  process.exit(130);
});

run().catch((error) => {
  const line = `Test suite aborted: ${oneLine(error.message)}`;

  process.exitCode = 1;
  process.stderr.write(`${line}\n`, () => {
    process.exit(1);
  });
});
