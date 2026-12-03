const http = require('http');

const routes = new Map([['GET /hello', handleHello]]);

const openSockets = new Set();

let shuttingDown = false;

/**
 * Reports a rejected PORT value so main() can print the actionable message and
 * exit 1 instead of treating it as an unexpected runtime fault.
 */
class ConfigError extends Error {
  /**
   * @param {string} message Actionable description of the rejected configuration value.
   */
  constructor(message) {
    super(message);
    this.name = 'ConfigError';
  }
}

/**
 * Resolves the single configuration value the server exposes.
 *
 * @param {string|null|undefined} rawValue The raw PORT value, as read from process.env.PORT.
 * @returns {number} The validated port, or 3000 when the value is unset or blank.
 * @throws {ConfigError} When the value is not a digit-only integer within 1024-65535.
 */
function resolvePort(rawValue) {
  const trimmed = rawValue === undefined || rawValue === null ? '' : String(rawValue).trim();

  if (trimmed === '') {
    return 3000;
  }

  const port = /^[0-9]+$/.test(trimmed) ? Number(trimmed) : NaN;

  if (!Number.isInteger(port) || port < 1024 || port > 65535) {
    throw new ConfigError(
      `Invalid PORT value "${trimmed}": expected an integer between 1024 and 65535.`
    );
  }

  return port;
}

/**
 * Extracts the pathname from a request target.
 *
 * @param {string} rawUrl The request target as reported by req.url.
 * @returns {string} Everything before the first "?", with no decoding or normalisation.
 */
function getPathname(rawUrl) {
  return rawUrl.split('?')[0];
}

/**
 * Writes one request line to stdout, before the request is routed.
 *
 * @param {string} method The HTTP method as reported by req.method.
 * @param {string} pathname The pathname the request will be routed on.
 * @returns {void}
 */
function logRequest(method, pathname) {
  console.log(`${new Date().toISOString()} ${method} ${pathname}`);
}

/**
 * Writes a plain-text response. This is the only place a response is written,
 * which is what keeps any request path from writing twice.
 *
 * @param {http.ServerResponse} res The response to write.
 * @param {number} statusCode The HTTP status code to send.
 * @param {string} body The response body, sent without a trailing newline.
 * @returns {void}
 */
function sendPlainText(res, statusCode, body) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'text/plain');
  res.end(body);
}

/**
 * Answers GET /hello.
 *
 * @param {http.IncomingMessage} req The incoming request.
 * @param {http.ServerResponse} res The response to write.
 * @returns {void}
 */
function handleHello(req, res) {
  sendPlainText(res, 200, 'Hello world');
}

/**
 * Runs the request pipeline: derive the pathname, log the request, then route
 * it to a handler, answer 404, or answer a generic 500 when something throws.
 *
 * @param {http.IncomingMessage} req The incoming request.
 * @param {http.ServerResponse} res The response to write.
 * @returns {void}
 */
function handleRequest(req, res) {
  try {
    const pathname = getPathname(req.url);

    logRequest(req.method, pathname);

    const handler = routes.get(`${req.method} ${pathname}`);

    if (handler) {
      handler(req, res);
      return;
    }

    sendPlainText(res, 404, 'Not Found');
  } catch (error) {
    console.error(`Unexpected error: ${error.message}`);
    console.error(error.stack);

    if (res.headersSent) {
      res.destroy();
      return;
    }

    sendPlainText(res, 500, 'Internal Server Error');
  }
}

/**
 * Builds the HTTP server: the request listener, socket tracking for shutdown,
 * and the bind-failure reporter.
 *
 * @param {number} port The port the server is expected to bind, named in bind-failure messages.
 * @returns {http.Server} The configured server, not yet listening.
 */
function createAppServer(port) {
  const server = http.createServer(handleRequest);

  // An idle keep-alive socket holds server.close() open, and the helpers that
  // close such sockets postdate the Node 18.0.0 floor, so every socket is tracked
  // here and destroyed by shutdown().
  server.on('connection', (socket) => {
    openSockets.add(socket);

    socket.on('close', () => {
      openSockets.delete(socket);
    });
  });

  server.on('error', (error) => {
    if (error.code === 'EADDRINUSE') {
      console.error(
        `Port ${port} is already in use. Stop the process using it or set PORT to a different port.`
      );
      process.exit(1);
      return;
    }

    const reason = error.code === undefined ? error.message : error.code;
    console.error(`Cannot bind to port ${port} (${reason}). Choose a different port with PORT.`);
    process.exit(1);
  });

  return server;
}

/**
 * Stops accepting connections, closes every open socket and exits the process.
 *
 * @param {http.Server} server The server to close.
 * @returns {void}
 */
function shutdown(server) {
  // A second CTRL+C while teardown runs must not repeat the log line or re-run close().
  if (shuttingDown) {
    return;
  }

  shuttingDown = true;

  console.log('Shutting down server');

  server.close((error) => {
    if (error) {
      console.error(`Shutdown error: ${error.message}`);
      process.exit(1);
      return;
    }

    process.exit(0);
  });

  for (const socket of openSockets) {
    socket.destroy();
  }
}

/**
 * Reads and validates PORT, starts the server and registers the SIGINT handler.
 *
 * @returns {void}
 */
function main() {
  let port;

  try {
    port = resolvePort(process.env.PORT);
  } catch (error) {
    console.error(error.message);
    process.exit(1);
    return;
  }

  const server = createAppServer(port);

  process.on('SIGINT', () => {
    shutdown(server);
  });

  server.listen(port, () => {
    console.log(`Server listening on port ${server.address().port}`);
  });
}

main();
