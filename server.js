const http = require('http');

const routes = new Map([['GET /hello', handleHello]]);

const openSockets = new Set();

/**
 * Resolves the single configuration value the server exposes.
 *
 * @param {string|null|undefined} rawValue The raw PORT value, as read from process.env.PORT.
 * @returns {number} The validated port, or 3000 when the value is unset or blank.
 * @throws {ConfigError} When the value is not a digit-only integer within 1024-65535.
 */
function resolvePort(rawValue) {
  const received = rawValue === undefined || rawValue === null ? '' : String(rawValue);
  const trimmed = received.trim();

  if (trimmed === '') {
    return 3000;
  }

  const port = /^[0-9]+$/.test(trimmed) ? Number(trimmed) : NaN;

  if (!Number.isInteger(port) || port < 1024 || port > 65535) {
    const rendered = received.replace(
      /[\u0000-\u001F\u007F-\u009F]/g,
      (character) => `\\x${character.charCodeAt(0).toString(16).padStart(2, '0')}`
    );

    throw new ConfigError(
      `Invalid PORT value "${rendered}": expected an integer between 1024 and 65535.`
    );
  }

  return port;
}

/**
 * Marks a rejected PORT value so main() can print the actionable message and exit 1
 * instead of treating it as an unexpected runtime fault.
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
 * Extracts the pathname from a request target.
 *
 * @param {string} rawUrl The request target as reported by req.url.
 * @returns {string} Everything before the first "?", with no decoding or normalisation.
 */
function getPathname(rawUrl) {
  return rawUrl.split('?')[0];
}

/**
 * Keeps an unread request body out of this process's memory and off a connection that
 * cannot carry it. The zero-byte read marks the message as being read, which stops the
 * runtime reading and discarding the upload on the request's behalf once the response is
 * written; none of the body's bytes are read here. When the request has not finished
 * arriving by then — its body is not fully received, which is also true of a small body
 * the parser has not completed — the connection is closed rather than reused: a body left
 * unconsumed cannot be followed by another request on the same connection, and closing
 * stops the rest of the upload being read and sends the client a clean close instead of a
 * reset that would cost it the response.
 *
 * @param {http.IncomingMessage} req The incoming request.
 * @param {http.ServerResponse} res The response the request is answered with.
 * @returns {void}
 */
function refuseUnreadBody(req, res) {
  const { socket } = req;

  req.read(0);

  res.once('finish', () => {
    if (req.complete || socket.destroyed) {
      return;
    }

    socket.pause();
    socket.end();
  });
}

/**
 * Writes one request line to stdout before the request is answered, and before the
 * route lookup in handleRequest.
 *
 * @param {string} method The HTTP method as reported by req.method.
 * @param {string} pathname The pathname derived from the request target.
 * @returns {void}
 */
function logRequest(method, pathname) {
  console.log(`${new Date().toISOString()} ${method} ${pathname}`);
}

/**
 * Writes a plain-text response through a ServerResponse. Every response handleRequest
 * produces goes through here exactly once, which is what keeps a request path from
 * writing twice; the diverted-request answer frames its own response instead, because
 * the 'connect' and 'upgrade' events hand over a bare socket rather than a response.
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
 * Runs the request pipeline: derive the pathname, log the request, then route it to a
 * handler, answer 404, or answer a generic 500 when something throws and the headers are
 * still unsent (the socket is destroyed otherwise).
 *
 * @param {http.IncomingMessage} req The incoming request.
 * @param {http.ServerResponse} res The response to write.
 * @returns {void}
 */
function handleRequest(req, res) {
  try {
    const pathname = getPathname(req.url);

    logRequest(req.method, pathname);

    // The request body is never read, so it must not be left for the runtime to read and
    // discard: an upload nobody consumes would otherwise show up in this process's memory.
    // This also drops a connection whose body has not been fully received when the response
    // is done, since no further request can be parsed on it.
    refuseUnreadBody(req, res);

    const handler = routes.get(`${req.method} ${pathname}`);

    if (handler) {
      handler(req, res);
      return;
    }

    sendPlainText(res, 404, 'Not Found');
  } catch (error) {
    const detail = error instanceof Error ? error : new Error(String(error));

    console.error(`Unexpected error: ${detail.message}`);
    console.error(detail.stack);

    if (res.headersSent) {
      res.destroy();
      return;
    }

    sendPlainText(res, 500, 'Internal Server Error');
  }
}

/**
 * Builds the HTTP server: the request listener, the answer to requests Node
 * diverts away from that listener, socket tracking for shutdown, and the
 * bind-failure reporter.
 *
 * @param {number} port The port the server is expected to bind, named in bind-failure messages.
 * @returns {http.Server} The configured server, not yet listening.
 */
function createAppServer(port) {
  const server = http.createServer(handleRequest);

  /**
   * Answers a CONNECT or protocol-upgrade request, which Node diverts from the request
   * listener: without a listener it would close the socket unanswered. It is logged like
   * every other request, its 404 is framed by hand because no Content-Length is set, so
   * "Connection: close" delimits the body, and the socket is destroyed if it stays idle.
   *
   * @param {http.IncomingMessage} req The diverted request; only its method and url are read.
   * @param {import('net').Socket} socket The connection to answer and close.
   * @returns {void}
   */
  const answerDivertedRequest = (req, socket) => {
    socket.on('error', () => {
      socket.destroy();
    });

    try {
      logRequest(req.method, getPathname(req.url));

      socket.setTimeout(5000, () => {
        socket.destroy();
      });

      const response = [
        'HTTP/1.1 404 Not Found',
        'Content-Type: text/plain',
        'Connection: close',
        '',
        'Not Found',
      ].join('\r\n');

      socket.end(response);
    } catch (error) {
      const detail = error instanceof Error ? error : new Error(String(error));

      console.error(`Unexpected error: ${detail.message}`);
      console.error(detail.stack);

      socket.destroy();
    }
  };

  server.on('connect', answerDivertedRequest);
  server.on('upgrade', answerDivertedRequest);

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
      process.stderr.write(
        `Port ${port} is already in use.` +
          ' Stop the process using it or set PORT to a different port.\n',
        () => process.exit(1)
      );
      return;
    }

    const reason = error.code === undefined ? error.message : error.code;
    process.stderr.write(
      `Cannot bind to port ${port} (${reason}). Choose a different port with PORT.\n`,
      () => process.exit(1)
    );
  });

  return server;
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
    if (error instanceof ConfigError) {
      console.error(error.message);
    } else {
      console.error(error instanceof Error ? error.stack : String(error));
    }

    process.exitCode = 1;
    return;
  }

  const server = createAppServer(port);

  // A second CTRL+C while teardown runs must not repeat the log line or re-run close().
  let shuttingDown = false;

  process.on('SIGINT', () => {
    if (shuttingDown) {
      return;
    }

    shuttingDown = true;

    shutdown(server);
  });

  server.listen(port, '127.0.0.1', () => {
    console.log(`Server listening on port ${server.address().port}`);
  });
}

/**
 * Stops accepting connections, closes every open socket and exits the process.
 *
 * @param {http.Server} server The server to close.
 * @returns {void}
 */
function shutdown(server) {
  console.log('Shutting down server');

  server.close((error) => {
    if (error) {
      process.stderr.write(`Shutdown error: ${error.message}\n`, () => process.exit(1));
      return;
    }

    process.exit(0);
  });

  for (const socket of openSockets) {
    socket.destroy();
  }
}

main();
