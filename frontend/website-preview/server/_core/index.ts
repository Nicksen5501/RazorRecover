import "dotenv/config";
import express from "express";
import { createServer } from "http";
import net from "net";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { registerOAuthRoutes } from "./oauth";
import { registerStorageProxy } from "./storageProxy";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { serveStatic, setupVite } from "./vite";
import { sdk } from "./sdk";
import { listRecoveryCases } from "../db";
import { invokeLLM } from "./llm";

function isPortAvailable(port: number): Promise<boolean> {
  return new Promise(resolve => {
    const server = net.createServer();
    server.listen(port, () => {
      server.close(() => resolve(true));
    });
    server.on("error", () => resolve(false));
  });
}

async function findAvailablePort(startPort: number = 3000): Promise<number> {
  for (let port = startPort; port < startPort + 20; port++) {
    if (await isPortAvailable(port)) {
      return port;
    }
  }
  throw new Error(`No available port found starting from ${startPort}`);
}

async function startServer() {
  const app = express();
  app.post("/api/copilot", express.json(), async (req, res) => {
    try {
      const user = await sdk.authenticateRequest(req);
      if (!user) return res.status(401).json({ error: "Sign in to use RazorRecover Copilot." });
      const authHeader = req.headers.authorization;
      const authToken =
        typeof authHeader === "string" && authHeader.startsWith("Bearer ")
          ? authHeader.slice(7).trim() || null
          : null;
      const message = typeof req.body?.message === "string" ? req.body.message.trim().slice(0, 1200) : "";
      if (!message) return res.status(400).json({ error: "A question is required." });
      
      const { fetchFastAPICases, askFastAPICopilot } = await import("../fastapiClient");
      const cases = await fetchFastAPICases(authToken);
      const active = cases.filter(item => !["RECOVERED", "STOPPED", "EXPIRED"].includes(item.status));
      const recovered = cases.filter(item => item.status === "RECOVERED");
      const totalValue = cases.reduce((sum, item) => sum + item.amount, 0);
      const recoveredValue = recovered.reduce((sum, item) => sum + item.amount, 0);

      let answer = "";
      try {
        const pyRes = await askFastAPICopilot(message, authToken);
        if (pyRes.success && pyRes.answer) {
          answer = pyRes.answer;
        }
      } catch (err) {
        console.error("FastAPI copilot fallback to local LLM context", err);
      }

      if (!answer) {
        const context = { totalCases: cases.length, activeCases: active.length, recoveredCases: recovered.length, totalFailedAmount: totalValue, recoveredAmount: recoveredValue, recoveryRate: cases.length ? Math.round((recovered.length / cases.length) * 100) : 0, cases: cases.slice(0, 40).map(item => ({ id: item.id, customerName: item.customerName, amount: item.amount, reason: item.declineReason, recoverability: item.recoverability, status: item.status, recommendedAction: item.recommendedAction })) };
        try {
          const result = await invokeLLM({ model: "gpt-5-mini", maxTokens: 700, messages: [
            { role: "system", content: "You are RazorRecover Copilot, an expert recovery operations analyst. Answer only from the merchant context supplied below. Be concise, operational, and explain the evidence behind recommendations. Never invent metrics or cases. If the context is empty, say that live merchant data is unavailable. Merchant context JSON: " + JSON.stringify(context) },
            { role: "user", content: message },
          ] });
          const content = result.choices[0]?.message?.content;
          if (typeof content === "string" && content.trim()) answer = content.trim();
        } catch (error) {
          console.error("Copilot LLM request failed", error);
          answer = cases.length ? `I found ${cases.length} recovery cases with ${active.length} still active. Ask me about prioritization, failure reasons, recovery rate, or a specific case for a deeper explanation.` : "Your workspace has no connected recovery records yet. Sign in with a merchant workspace or seed demo data to ask operational questions.";
        }
      }

      const relatedCases = cases.slice().sort((a, b) => b.recoverability - a.recoverability || b.amount - a.amount).slice(0, 5).map(item => ({ id: item.id, customerName: item.customerName, amount: item.amount, reason: item.declineReason, score: item.recoverability }));
      const relatedAnalytics = [{ label: "Recovered revenue", value: `₹${Math.round(recoveredValue / 100).toLocaleString("en-IN")}`, detail: `${recovered.length} recovered cases` }, { label: "Active recovery", value: String(active.length), detail: `${Math.round((active.length / Math.max(cases.length, 1)) * 100)}% of case volume` }, { label: "Recovery rate", value: `${cases.length ? Math.round((recovered.length / cases.length) * 100) : 0}%`, detail: "Based on current cases" }];
      return res.json({ answer, relatedCases, relatedAnalytics });
    } catch (error) {
      console.error("Copilot authentication failed", error);
      return res.status(401).json({ error: "Sign in to use RazorRecover Copilot." });
    }
  });
  const server = createServer(app);
  // Configure body parser with larger size limit for file uploads
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));
  registerStorageProxy(app);
  registerOAuthRoutes(app);
  // tRPC API
  app.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext,
    })
  );
  // development mode uses Vite, production mode uses static files
  if (process.env.NODE_ENV === "development") {
    await setupVite(app, server);
  } else {
    serveStatic(app);
  }

  const preferredPort = parseInt(process.env.PORT || "3000");
  const port = await findAvailablePort(preferredPort);

  if (port !== preferredPort) {
    console.log(`Port ${preferredPort} is busy, using port ${port} instead`);
  }

  server.listen(port, () => {
    console.log(`Server running on http://localhost:${port}/`);
  });
}

startServer().catch(console.error);
