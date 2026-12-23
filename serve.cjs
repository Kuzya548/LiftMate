const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const types = {
  '.html':'text/html; charset=utf-8','.css':'text/css',
  '.mjs':'text/javascript','.js':'text/javascript',
  '.wasm':'application/wasm',
  '.png':'image/png','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'
};

function serve() {
  return http.createServer((request,response) => {
    const url = new URL(request.url,'http://localhost');
    const name = url.pathname === '/' ? '/index.html' : url.pathname;
    const type = types[path.extname(name)];
    if (!type || !/^\/(?:src\/|icons\/|assets\/)?[a-zA-Z0-9.-]+$/.test(name)) {
      response.writeHead(404).end();
      return;
    }
    fs.readFile(path.join(__dirname,name),(error,content) => {
      if (error) return response.writeHead(404).end();
      response.writeHead(200,{'Content-Type':type, 'Cache-Control':'no-cache'});
      response.end(content);
    });
  });
}
module.exports = serve;
if (require.main === module) {
  const port = Number(process.env.PORT || 8080);
  serve().listen(port,'127.0.0.1',() => console.log(`http://127.0.0.1:${port}/`));
}
