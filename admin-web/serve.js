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
  "/ui.js": ["ui.js", "text/javascript; charset=utf-8"],
  "/survey.js": ["survey.js", "text/javascript; charset=utf-8"],
  "/survey-questions.js": ["survey-questions.js", "text/javascript; charset=utf-8"],
  "/favicon.png": ["../assets/favicon.png", "image/png"],
  // the app's own fonts, from its installed packages
  "/fonts/regular.ttf": ["../node_modules/@expo-google-fonts/barlow/400Regular/Barlow_400Regular.ttf", "font/ttf"],
  "/fonts/semibold.ttf": ["../node_modules/@expo-google-fonts/barlow/600SemiBold/Barlow_600SemiBold.ttf", "font/ttf"],
  "/fonts/bold.ttf": ["../node_modules/@expo-google-fonts/barlow/700Bold/Barlow_700Bold.ttf", "font/ttf"],
  "/fonts/title.ttf": ["../node_modules/@expo-google-fonts/barlow-condensed/800ExtraBold_Italic/BarlowCondensed_800ExtraBold_Italic.ttf", "font/ttf"],
};

http
  .createServer((req, res) => {
    const hit = FILES[req.url.split("?")[0]];
    if (!hit) {
      res.writeHead(404).end("Not found");
      return;
    }
    fs.readFile(path.join(__dirname, hit[0]), (err, file) => {
      if (err) return res.writeHead(404).end("Not found");
      res.writeHead(200, { "content-type": hit[1], "cache-control": "no-store" }).end(file);
    });
  })
  .listen(PORT, "127.0.0.1", () => console.log(`Admin website: http://localhost:${PORT}`));
