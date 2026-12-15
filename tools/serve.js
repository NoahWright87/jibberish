import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
createServer(async (req, res) => {
  const path = new URL(req.url, "http://localhost").pathname;
  if (!/^\/[a-zA-Z0-9./-]*$/.test(path) || path.includes(".."))
    return res.writeHead(400).end();
  try {
    const data = await readFile("." + (path === "/" ? "/index.html" : path));
    res.setHeader(
      "Content-Type",
      path.endsWith(".js")
        ? "text/javascript"
        : path.endsWith(".css")
          ? "text/css"
          : "text/html",
    );
    res.end(data);
  } catch {
    res.writeHead(404).end();
  }
}).listen(8080, "127.0.0.1", () => console.log("http://127.0.0.1:8080"));
