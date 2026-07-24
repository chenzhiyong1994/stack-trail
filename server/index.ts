import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runCoach, type CoachRequest } from "./ai-adapter.js";

const app = express();
const port = Number(process.env.PORT ?? 8787);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

app.use(express.json({ limit: "256kb" }));

app.get("/api/health", (_request, response) => {
  response.json({ ok: true, aiConfigured: Boolean(process.env.AI_API_KEY && process.env.AI_MODEL) });
});

app.post("/api/coach", async (request, response) => {
  const body = request.body as Partial<CoachRequest>;
  if (!body.mode || !body.context) {
    response.status(400).json({ error: "mode and context are required" });
    return;
  }
  response.json(await runCoach(body as CoachRequest));
});

if (process.env.NODE_ENV === "production") {
  app.use(express.static(path.join(root, "dist")));
  app.get("*path", (_request, response) => response.sendFile(path.join(root, "dist", "index.html")));
}

app.listen(port, () => {
  console.log(`Stack Trail server listening on http://localhost:${port}`);
});
