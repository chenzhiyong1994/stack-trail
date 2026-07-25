import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runCoach, type CoachContext, type CoachMode, type CoachRequest } from "./ai-adapter.js";

const port = Number(process.env.PORT ?? 8787);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const coachModes = new Set<CoachMode>(["question", "example", "rubric", "next"]);
const contextKeys: Array<Exclude<keyof CoachContext, "rubric">> = [
  "project",
  "stage",
  "task",
  "artifact",
  "rationale",
  "aiContribution",
  "evidence",
];

function parseCoachRequest(value: unknown): CoachRequest | null {
  if (!value || typeof value !== "object") return null;
  const body = value as Record<string, unknown>;
  if (!coachModes.has(body.mode as CoachMode) || !body.context || typeof body.context !== "object") return null;
  const context = body.context as Record<string, unknown>;
  if (contextKeys.some((key) => typeof context[key] !== "string")) return null;
  if (!Array.isArray(context.rubric) || context.rubric.some((item) => typeof item !== "string")) return null;
  return {
    mode: body.mode as CoachMode,
    context: {
      project: context.project as string,
      stage: context.stage as string,
      task: context.task as string,
      artifact: context.artifact as string,
      rationale: context.rationale as string,
      aiContribution: context.aiContribution as string,
      evidence: context.evidence as string,
      rubric: context.rubric as string[],
    },
  };
}

export function createApp(options: { production?: boolean } = {}) {
  const app = express();
  const production = options.production ?? process.env.NODE_ENV === "production";

  app.disable("x-powered-by");
  app.use((_request, response, next) => {
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader("X-Frame-Options", "DENY");
    response.setHeader("Cross-Origin-Opener-Policy", "same-origin");
    response.setHeader("Referrer-Policy", "no-referrer");
    response.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    response.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'",
    );
    next();
  });
  app.use("/api", (_request, response, next) => {
    response.setHeader("Cache-Control", "no-store");
    next();
  });
  app.use(express.json({ limit: "64kb" }));

  app.get("/api/health", (_request, response) => {
    response.json({ ok: true, aiConfigured: Boolean(process.env.AI_API_KEY && process.env.AI_MODEL) });
  });

  app.post("/api/coach", async (request, response) => {
    const parsed = parseCoachRequest(request.body);
    if (!parsed) {
      response.status(400).json({ error: "invalid coach request" });
      return;
    }
    response.json(await runCoach(parsed));
  });

  app.all("/api/*path", (_request, response) => {
    response.status(404).json({ error: "api route not found" });
  });

  if (production) {
    app.use(express.static(path.join(root, "dist"), {
      index: false,
      setHeaders: (response, filePath) => {
        response.setHeader(
          "Cache-Control",
          filePath.includes(`${path.sep}assets${path.sep}`)
            ? "public, max-age=31536000, immutable"
            : "no-cache",
        );
      },
    }));
    app.get("*path", (_request, response) => {
      response.setHeader("Cache-Control", "no-cache");
      response.sendFile(path.join(root, "dist", "index.html"));
    });
  }

  app.use((error: unknown, _request: express.Request, response: express.Response, next: express.NextFunction) => {
    const failure = error as { type?: string };
    if (failure.type === "entity.too.large") {
      response.status(413).json({ error: "request body too large" });
      return;
    }
    if (failure.type === "entity.parse.failed") {
      response.status(400).json({ error: "invalid json" });
      return;
    }
    next(error);
  });

  return app;
}

const isMainModule = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMainModule) {
  createApp().listen(port, () => {
    console.log(`Stack Trail server listening on http://localhost:${port}`);
  });
}
