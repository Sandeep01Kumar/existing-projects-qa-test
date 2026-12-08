'use strict';

const http = require('http');

const DEFAULT_PORT = 3000;
const MIN_PORT = 1024;
const MAX_PORT = 65535;
const CONTENT_TYPE = 'text/plain';
const DIGITS_ONLY = /^[0-9]+$/;
const CONTROL_CHARACTERS = /[\u0000-\u001F\u007F-\u009F]/g;
const ROUTES = [{ method: 'GET', path: '/hello', status: 200, body: 'Hello world' }];
const NOT_FOUND = { status: 404, body: 'Not Found' };

let port;
let server;
let shuttingDown = false;

/**
 * Resolves the single configuration value the server exposes.
 *
 * The value is trimmed and must then be digits only, so a form such as `3e3` is rejected rather
 * than silently converted to the port it denotes.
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

  const candidate = DIGITS_ONLY.test(trimmed) ? Number(trimmed) : NaN;

  if (!Number.isInteger(candidate) || candidate < MIN_PORT || candidate > MAX_PORT) {
    return null;
  }

  return candidate;
}

/**
 * Writes one request line to stdout before the request is answered and before it is routed.
 *
 * The path is the one that was matched, so a query string is neither logged nor routed.
 *
 * @param {http.IncomingMessage} req The incoming request.
 * @param {string} pathname The pathname derived from the request target.
 * @returns {void}
 */
function logRequest(req, pathname) {
  console.log(`${new Date().toISOString()} ${req.method} ${pathname}`);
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
 * Runs the request pipeline: derive the pathname, log the request, then answer the route that
 * matches both method and path, or the fixed not-found response.
 *
 * @param {http.IncomingMessage} req The incoming request.
 * @param {http.ServerResponse} res The response to write.
 * @returns {void}
 */
function handleRequest(req, res) {
  const pathname = req.url.split('?')[0];

  logRequest(req, pathname);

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
 * The bind-conflict wording is part of the documented contract and is asserted by the
 * verification script, so it is kept verbatim.
 *
 * @param {NodeJS.ErrnoException} error The error the server reported.
 * @returns {void}
 */
function onServerError(error) {
  if (error.code === 'EADDRINUSE') {
    console.error(
      `Port ${port} is already in use. Stop the process using it or set PORT to a different port.`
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
 * Stops the server on SIGINT: stops accepting connections, releases the ones already parked,
 * then reports the close and leaves the process exiting with status 0.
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

  console.log('Shutting down server');

  server.close(() => {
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
}

const rawPortValue = process.env.PORT;

port = resolvePort(rawPortValue);

if (port === null) {
  // The value is quoted as it was exported, with control characters the one exception: a raw line
  // feed would split the diagnostic over two stderr lines and an escape byte would drive the
  // operator's terminal, so those are rendered as \xNN escapes. The wording itself is part of the
  // documented contract and is asserted by the verification script, so it is kept verbatim.
  const quotedValue = String(rawPortValue).replace(
    CONTROL_CHARACTERS,
    (character) => `\\x${character.charCodeAt(0).toString(16).padStart(2, '0')}`
  );

  console.error(
    `Invalid PORT value "${quotedValue}": expected an integer between 1024 and 65535.`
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
