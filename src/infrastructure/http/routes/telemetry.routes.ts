import { Router, Request, Response } from "express"
import { getLatestCameraSnapshots,
  getAggregatedTelemetry,
  getRawEvents
} from "../../database/telemetryRepository.ts";

export const telemetryRouter = Router();

// get api/telemetry/cameras
// returns current snapshot & totals
telemetryRouter.get("/cameras", async (req: Request, res: Response) => {
    try {
        const data = await getLatestCameraSnapshots();
        res.json({ success: true, count: data.length, data });
    }
    catch (error) {
        console.log("[API Error] /cameras failed: ", error);
        res.status(500).json({ success: false, error: "internal server error"});
    }
});

// get api/telemetry/stats
// query params: source, from, to, bucket e.g '15 minutes', '1 hour', '1 day'
telemetryRouter.get("/stats", async (req: Request, res: Response) => {
    try {
        const { source, vehicleClass, from, to, bucket } = req.query;

        const data = await getAggregatedTelemetry({
            source: source ? String(source) : undefined,
            vehicleClass: vehicleClass ? String(vehicleClass) : undefined,
            from: from ? String(from) : undefined,
            to: to ? String(to) : undefined, 
            bucket: bucket ? String(bucket) : "1 hour", 
        });

        res.json({ success: true, count: data.length, data });
    }
    catch (error) {
        console.error("[API Error] /stats failed: ", error);
        res.status(500).json({ success: false, error: "Internal server error"});
    }
});

// get api/telemetry/events
// query params: source, limit(max 500), offset
telemetryRouter.get("/events", async (req: Request, res: Response) => {
    try {
        const source = req.query.source ? String(req.query.source) : undefined;
        const limit = Math.min(Number(req.query.limit) || 100, 500);
        const offset = Number(req.query.offset) || 0;

        const data = await getRawEvents(source, limit, offset);
        res.json({ success: true, limit, offset, count: data.length, data });
    }
    catch (error) {
        console.error("[API Error] /events failed: ", error);
        res.status(500).json({ success: false, error: "Internal server error"});
    }
});