import { writeFileSync } from "node:fs";
import { createServer } from "vite";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
const token = randomUUID();
let done;
const finished = new Promise((resolve) => {
  done = resolve;
});
const server = await createServer({
  server: { port: 1420, strictPort: true, host: "127.0.0.1", watch: null },
  plugins: [
    {
      name: "native-report",
      enforce: "pre",
      transform(code, id) {
        if (id.replaceAll("\\", "/").endsWith("/tests/native.ts"))
          return code
            .replace(
              "store.load(restored);",
              'store.load(restored);await fetch("/' +
                token +
                '",{method:"POST",body:JSON.stringify({lines:restored.lines,peaks:a.peaks,duration:a.duration})});',
            )
            .replace(
              "document.title = s;",
              'document.title = s;if(/^(PASS|FAIL)/.test(s)) fetch("/' +
                token +
                '",{method:"POST",body:s});',
            );
      },
      configureServer(vite) {
        vite.middlewares.use("/" + token, (req, res) => {
          let body = "";
          req.setEncoding("utf8");
          req.on("data", (s) => (body += s));
          req.on("end", () => {
            res.end();
            if (body.startsWith("{"))
              writeFileSync(".local/studio-fixture.json", body);
            else done(body);
          });
        });
      },
    },
  ],
});
await server.listen();
const app = spawn("src-tauri/target/debug/karaflow.exe", [], {
  windowsHide: true,
  env: {
    ...process.env,
    STUDIO_SMOKE: "1",
    STUDIO_SONG: "0",
    STUDIO_MULTILINGUAL: "0",
    HF_HUB_OFFLINE: "1",
  },
});
const timer = setTimeout(() => done("FAIL timed out"), 180000);
app.on("exit", () => done("FAIL early exit"));
try {
  const report = await finished;
  console.log(report);
  if (!report.startsWith("PASS")) process.exitCode = 1;
} finally {
  clearTimeout(timer);
  app.kill();
  await server.close();
}
