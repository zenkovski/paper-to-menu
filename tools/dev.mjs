// Zkušební server: node --env-file=.env tools/dev.mjs  -> http://localhost:3939/#k=<PRISTUP z .env>
import http from "node:http"; import { readFile } from "node:fs/promises"; import path from "node:path";
process.env.DATA_DIR ||= ".tmp/data";
const S = path.resolve("site"), T = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".jpg": "image/jpeg", ".webmanifest": "application/manifest+json" };
http.createServer(async (q, r) => {
  const u = new URL(q.url, "http://localhost:3939");
  try {
    if (/^\/api\/\w+$/.test(u.pathname)) {
      const b = []; for await (const c of q) b.push(c);
      const m = await import("../site" + u.pathname + ".js");
      const o = await m[q.method](new Request(u, { method: q.method, headers: q.headers, body: b.length ? Buffer.concat(b) : undefined }));
      r.writeHead(o.status, Object.fromEntries(o.headers)); return r.end(Buffer.from(await o.arrayBuffer()));
    }
    const f = path.join(S, ["/", "/tisk"].includes(u.pathname) ? "index.html" : u.pathname); if (!f.startsWith(S)) throw 0;
    const d = await readFile(f); r.writeHead(200, { "Content-Type": T[path.extname(f)] || "application/octet-stream" }); r.end(d);
  } catch (e) { if (e.stack && e.code !== "ENOENT") console.error(e); r.writeHead(404); r.end(); }
}).listen(+process.env.PORT || 3939, "127.0.0.1");
