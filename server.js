'use strict';

const http = require('http');

const DEFAULT_PORT = 3000;
const MIN_PORT = 1024;
const MAX_PORT = 65535;
const CONTENT_TYPE = 'text/plain';
const SHUTDOWN_GRACE_MS = 1000;
const ROUTES = [{ method: 'GET', path: '/hello', status: 200, body: 'Hello world' }];
const NOT_FOUND = { status: 404, body: 'Not Found' };

let port;
let server;
let shuttingDown = false;
let forceCloseTimer = null;

/**
 * Resolves the single configuration value the server exposes.
 *
 * The value is trimmed and must then convert to a whole number in MIN_PORT..MAX_PORT, so a padded
 * value such as ` 3000 ` is accepted while `3000.5` and `65536` are refused.
 *
 * @param {string|null|undefined} rawValue The raw PORT value, as read from process.env.PORT.
 * @returns {number|null} The validated port, DEFAULT_PORT when the value is unset or blank, or
 *   null when the value is anything but a whole number in MIN_PORT..MAX_PORT.
 */
function resolvePort(rawValue) {
  const trimmed = rawValue === undefined || rawValue === null ? '' : String(rawValue).trim();

  if (trimmed === '') {
    return DEFAULT_PORT;
  }

  const candidate = Number(trimmed);

  if (!Number.isInteger(candidate) || candidate < MIN_PORT || candidate > MAX_PORT) {
    return null;
  }

  return candidate;
}

/**
 * Writes one request line to stdout before the request is answered and before it is routed.
 *
 * The target is written exactly as it arrived, query string included, because the line records
 * what the client sent while routing is what narrows it to the pathname.
 *
 * @param {http.IncomingMessage} req The incoming request.
 * @returns {void}
 */
function logRequest(req) {
  console.log(`${new Date().toISOString()} ${req.method} ${req.url}`);
}

/**
 * Writes a plain-text response. The declared length is counted in bytes rather than characters,
 * because Content-Length describes the octets on the wire.
 *
 * @param {http.ServerResponse} res The response to write.
 * @param {number} statusCode The HTTP status code to send.
 * @param {string} body The response body, sent without a trailing newline.
 * @returns {void}
 */
function sendText(res, statusCode, body) {
  res.writeHead(statusCode, {
    'Content-Type': CONTENT_TYPE,
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

/**
 * Runs the request pipeline: log the request, derive the pathname, then answer the route that
 * matches both method and path, or the fixed not-found response.
 *
 * @param {http.IncomingMessage} req The incoming request.
 * @param {http.ServerResponse} res The response to write.
 * @returns {void}
 */
function handleRequest(req, res) {
  logRequest(req);

  const pathname = req.url.split('?')[0];

  const route = ROUTES.find(
    (candidate) => candidate.method === req.method && candidate.path === pathname
  );

  if (route) {
    sendText(res, route.status, route.body);
    return;
  }

  sendText(res, NOT_FOUND.status, NOT_FOUND.body);
}

/**
 * Reports a bind failure as one actionable line on stderr and leaves the process exiting with
 * status 1.
 *
 * The bind-conflict sentence is part of the documented contract — README.md quotes it — so an
 * operator reads a sentence rather than a stack trace.
 *
 * @param {NodeJS.ErrnoException} error The error the server reported.
 * @returns {void}
 */
function onServerError(error) {
  if (error.code === 'EADDRINUSE') {
    console.error(
      `Cannot bind to port ${port}: address already in use. Stop the process using port ${port} ` +
        'or start on a different port, e.g. PORT=3001 npm start.'
    );
  } else {
    console.error(`Cannot start server on port ${port}: ${error.code} ${error.message}`);
  }

  process.exitCode = 1;

  if (server.listening) {
    server.close();
  }
}

/**
 * Stops the server on SIGINT: stops accepting connections, releases the ones parked in keep-alive
 * or never used, then reports the close and leaves the process exiting with status 0.
 *
 * A second delivery returns immediately, so the lines below are written once.
 *
 * @returns {void}
 */
function shutdown() {
  if (shuttingDown) {
    return;
  }

  shuttingDown = true;

  console.log('Shutting down server on SIGINT');

  server.close((closeError) => {
    clearTimeout(forceCloseTimer);

    // A close that reported an error did not shut the listener down, so it is not narrated as a
    // clean stop and it does not overwrite the non-zero status a failed bind already set.
    if (closeError) {
      process.exitCode = 1;
      return;
    }

    console.log('Server closed');
    process.exitCode = 0;
  });

  // closeIdleConnections() arrived in v18.2.0 while the floor here is v18.0.0, so it is detected
  // rather than assumed. It runs after close() because that order avoids a race with a
  // connection arriving between the two calls, and it is what releases sockets parked in
  // keep-alive instead of waiting out the runtime's idle timeout. Nothing here terminates the
  // process directly, because an immediate exit would risk truncating these lines before they
  // flush; the exit status is set through process.exitCode and the event loop drains on its own.
  if (typeof server.closeIdleConnections === 'function') {
    server.closeIdleConnections();
  }

  // A client that connects without ever sending a request is neither mid-response nor idle in the
  // runtime's sense, so close() waits on its socket indefinitely and the callback above never
  // runs. The deadline bounds that wait: whatever is still connected when it expires is torn down,
  // which lets the close finish. closeAllConnections() arrived in v18.2.0 alongside the call
  // above, so it is detected the same way, and the timer is unref'd so it cannot itself keep the
  // process alive.
  forceCloseTimer = setTimeout(() => {
    if (typeof server.closeAllConnections === 'function') {
      server.closeAllConnections();
    }
  }, SHUTDOWN_GRACE_MS);
  forceCloseTimer.unref();
}

const rawPortValue = process.env.PORT;

port = resolvePort(rawPortValue);

if (port === null) {
  // The value is quoted exactly as it was read, so the operator sees what the process saw.
  console.error(
    `Invalid PORT value "${rawPortValue}". Set PORT to an integer between 1024 and 65535, ` +
      'or unset it to use 3000.'
  );
  process.exitCode = 1;
} else {
  server = http.createServer(handleRequest);
  server.on('error', onServerError);
  process.on('SIGINT', shutdown);

  server.listen(port, () => {
    console.log(`Server listening on port ${port}`);
  });
}
