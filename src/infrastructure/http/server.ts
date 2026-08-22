import express from "express"
import cors from "cors"
import helmet from "helmet"
import compression from "compression"
import http from "http"
import { WebSocketServer, WebSocket } from "ws";
import { TelemetryPayload } from "../../domain/telemetry.types.ts"
import { telemetryRouter } from "./routes/telemetry.routes.ts"
import os from "os"

const app = express();
export const server = http.createServer(app);

// 2. Attach WebSocket Server to the HTTP Server
const wss = new WebSocketServer({ server });

wss.on("connection", (ws: WebSocket) => {
  console.log(`[WebSocket] Client connected. Total active: ${wss.clients.size}`);

  ws.send(JSON.stringify({ type: "INIT", message: "Connected to Telemetry Bridge" }));

  ws.on("close", () => {
    console.log(`[WebSocket] Client disconnected. Total active: ${wss.clients.size}`);
  });

  ws.on("error", (err) => {
    console.error("[WebSocket] Client error:", err);
  });
});

// Helper function to broadcast incoming data to all connected browsers
export function broadcast(payload: TelemetryPayload) {
  const messageString = JSON.stringify(payload);

  wss.clients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(messageString);
    }
  });
}

app.use(cors({
  origin: ["localhost:5173"],
  credentials: true
}))

app.use(compression({
  threshold: 1024,
  filter: (req, res) => {
    if (req.headers["x-no-compression"]){
      return false;
    }
    return compression.filter(req, res);
  }
}));

app.use(express.json({
  limit: "5mb",
  inflate: true,
  strict: true
}))

app.use(helmet());

app.use("/api/telemetry", telemetryRouter)

app.get("/health", (req, res) => {
  const containerId = os.hostname();
  console.log(`[HTTP] Health check on ${containerId}`)
  res.send("Health OK");
});

