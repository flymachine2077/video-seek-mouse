const http = require('http');
const fs = require('fs');
const path = require('path');

const LOG = path.join(__dirname, 'log.jsonl');
const PAGE = path.join(__dirname, 'page.html');
const VIDEO_PAGE = path.join(__dirname, 'video-test.html');
const EXT_ONLY_PAGE = path.join(__dirname, 'ext-only.html');
const CLEAN_PAGE = path.join(__dirname, 'clean.html');
const IFRAME_TOP_PAGE = path.join(__dirname, 'iframe-top.html');
const PLAIN_PAGE = path.join(__dirname, 'plain.html');
const CONTENT_JS = path.join(__dirname, '..', 'extension', 'content.js');
const SAMPLE_MP4 = path.join(__dirname, 'sample.mp4');
const PORT = 8765;

function readLog() {
  if (!fs.existsSync(LOG)) return [];
  return fs.readFileSync(LOG, 'utf8').split('\n').filter(Boolean).map((l) => {
    try { return JSON.parse(l); } catch (e) { return { raw: l }; }
  });
}

const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://127.0.0.1');
  if (u.pathname === '/t') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
    res.end(fs.readFileSync(PAGE));
    return;
  }
  if (u.pathname === '/video-test') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
    res.end(fs.readFileSync(VIDEO_PAGE));
    return;
  }
  if (u.pathname === '/ext-only') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
    res.end(fs.readFileSync(EXT_ONLY_PAGE));
    return;
  }
  if (u.pathname === '/clean') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
    res.end(fs.readFileSync(CLEAN_PAGE));
    return;
  }
  if (u.pathname === '/iframe-top') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
    res.end(fs.readFileSync(IFRAME_TOP_PAGE));
    return;
  }
  if (u.pathname === '/plain') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
    res.end(fs.readFileSync(PLAIN_PAGE));
    return;
  }
  if (u.pathname === '/content.js') {
    res.writeHead(200, { 'content-type': 'application/javascript; charset=utf-8', 'cache-control': 'no-store' });
    res.end(fs.readFileSync(CONTENT_JS));
    return;
  }
  if (u.pathname === '/sample.mp4') {
    const stat = fs.statSync(SAMPLE_MP4);
    const range = req.headers.range;
    if (range) {
      const m = /bytes=(\d*)-(\d*)/.exec(range) || [];
      const start = m[1] ? parseInt(m[1], 10) : 0;
      let end = m[2] ? parseInt(m[2], 10) : stat.size - 1;
      if (isNaN(end) || end >= stat.size) end = stat.size - 1;
      res.writeHead(206, {
        'content-range': `bytes ${start}-${end}/${stat.size}`,
        'accept-ranges': 'bytes',
        'content-length': end - start + 1,
        'content-type': 'video/mp4',
        'cache-control': 'no-store',
      });
      fs.createReadStream(SAMPLE_MP4, { start, end }).pipe(res);
    } else {
      res.writeHead(200, {
        'content-length': stat.size,
        'accept-ranges': 'bytes',
        'content-type': 'video/mp4',
        'cache-control': 'no-store',
      });
      fs.createReadStream(SAMPLE_MP4).pipe(res);
    }
    return;
  }
  if (u.pathname === '/log' && req.method === 'POST') {
    let body = '';
    req.on('data', (d) => { body += d; if (body.length > 8192) req.destroy(); });
    req.on('end', () => {
      try {
        const o = JSON.parse(body);
        o._recv = Date.now();
        fs.appendFileSync(LOG, JSON.stringify(o) + '\n');
      } catch (e) {}
      res.writeHead(204, { 'cache-control': 'no-store' });
      res.end();
    });
    return;
  }
  if (u.pathname === '/reset') {
    fs.writeFileSync(LOG, '');
    res.writeHead(200, { 'content-type': 'text/plain' });
    res.end('ok');
    return;
  }
  if (u.pathname === '/log') {
    res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(JSON.stringify(readLog()));
    return;
  }
  res.writeHead(404);
  res.end();
});

server.listen(PORT, '127.0.0.1', () => console.log('sidebtn test server listening on ' + PORT));
