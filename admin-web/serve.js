// Serves the admin website on this computer only: npm run admin
const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = Number(process.env.PORT) || 5500;
const FILES = {
  "/": ["index.html", "text/html; charset=utf-8"],
  "/index.html": ["index.html", "text/html; charset=utf-8"],
  "/style.css": ["style.css", "text/css; charset=utf-8"],
  "/app.js": ["app.js", "text/javascript; charset=utf-8"],
  "/survey-questions.js": ["survey-questions.js", "text/javascript; charset=utf-8"],
};

http
  .createServer((req, res) => {
    const hit = FILES[req.url.split("?")[0]];
    if (!hit) {
      res.writeHead(404).end("Not found");
      return;
    }
    res.writeHead(200, { "content-type": hit[1], "cache-control": "no-store" });
    fs.createReadStream(path.join(__dirname, hit[0])).pipe(res);
  })
  .listen(PORT, "127.0.0.1", () => console.log(`Admin website: http://localhost:${PORT}`));
