// Minimal static file server for Playwright tests
// Serves index.html at '/'
// Serves files under node_modules/ and tests/ directly

const http = require('http')
const fs = require('fs')
const path = require('path')

const PORT = require('./package.json').config.aui.port || 4432
const ROOT = __dirname

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
}

function send(res, status, body, type = 'text/plain; charset=utf-8') {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-cache' })
  res.end(body)
}

function serveFile(res, absPath) {
  fs.readFile(absPath, (err, data) => {
    if (err) {
      if (err.code === 'ENOENT') return send(res, 404, 'Not Found')
      return send(res, 500, 'Server Error')
    }
    const ext = path.extname(absPath)
    send(res, 200, data, MIME[ext] || 'application/octet-stream')
  })
}

const server = http.createServer((req, res) => {
  try {
    const urlPath = decodeURIComponent((req.url || '/').split('?')[0])
    if (urlPath === '/' || urlPath === '/index.html') {
      return serveFile(res, path.join(ROOT, 'index.html'))
    }

    // prevent path traversal
    const safe = (p) => path.normalize(p).replace(/^([/\\])*\.+/, '')

    // Serve node_modules and tests files
    if (urlPath.startsWith('/node_modules/')) {
      const p = path.join(ROOT, safe(urlPath))
      return serveFile(res, p)
    }
    if (urlPath.startsWith('/tests/')) {
      const p = path.join(ROOT, safe(urlPath))
      return serveFile(res, p)
    }

    // Fallback 404
    return send(res, 404, 'Not Found')
  } catch (e) {
    return send(res, 500, 'Server Error')
  }
})

server.listen(PORT, '127.0.0.1', () => {
  console.log(`[aui-test] server listening on http://127.0.0.1:${PORT}`)
})
