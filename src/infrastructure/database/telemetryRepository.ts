import type { ValidatedTelemetry } from "../../app/validators.ts"
import { dbPool } from "./pool.ts"

// ValidatedTelemetry -> column arrays -> single SQL execution
// Postgres UNNEST makes 9 parameter arrays into table rows

export interface TelemetryQueryFilters {
  source?: string;
  vehicleClass?: string;
  from?: string;
  to?: string;
  bucket?: string;
}

export async function batchInsertManyTelemetry(payloads: ValidatedTelemetry[]): Promise<void> {
  if (payloads.length === 0) return;

  const colRecordedAt: Date[] = [];
  const colSource: string[] = [];
  const colFps: number[] = [];
  const colTotalInbound: number[] = [];
  const colTotalOutbound: number[] = [];
  const colTrackId: (number | null)[] = [];
  const colVehicleClass: (string | null)[] = [];
  const colDirection: (string | null)[] = [];
  const colConfidence: (number | null)[] = [];

  // Loop through all buffered MQTT messages
  for (const payload of payloads) {
    const recordedAt = new Date(payload.timestamp * 1000);

    if (!payload.events || payload.events.length === 0) {
      colRecordedAt.push(recordedAt);
      colSource.push(payload.source);
      colFps.push(payload.fps);
      colTotalInbound.push(payload.totals.inbound);
      colTotalOutbound.push(payload.totals.outbound);
      colTrackId.push(null);
      colVehicleClass.push(null);
      colDirection.push(null);
      colConfidence.push(null);
    } else {
      for (const event of payload.events) {
        colRecordedAt.push(recordedAt);
        colSource.push(payload.source);
        colFps.push(payload.fps);
        colTotalInbound.push(payload.totals.inbound);
        colTotalOutbound.push(payload.totals.outbound);
        colTrackId.push(event.track_id);
        colVehicleClass.push(event.class);
        colDirection.push(event.direction);
        colConfidence.push(event.confidence);
      }
    }
  }

  const query = `
    INSERT INTO traffic_telemetry (
      recorded_at, source, fps, total_inbound, total_outbound, 
      track_id, vehicle_class, direction, confidence
    )
    SELECT * FROM UNNEST(
      $1::timestamptz[], $2::text[], $3::real[], $4::integer[], $5::integer[],
      $6::integer[], $7::text[], $8::text[], $9::real[]
    )
  `;

  const values = [
    colRecordedAt, colSource, colFps, colTotalInbound, colTotalOutbound,
    colTrackId, colVehicleClass, colDirection, colConfidence
  ];

  const client = await dbPool.connect();
  try {
    await client.query(query, values);
  } finally {
    client.release();
  }
}

// get all cams snapshot stats
export async function getLatestCameraSnapshots() {
  const query = `
    SELECT DISTINCT ON (source)
      source, recorded_at, fps, totals
    FROM traffic_telemetry
    ORDER BY source, recorded_at DESC;
  `;
  const { rows } = await dbPool.query(query);
  return rows;
}

// time bucket aggregation (timescaledb time_bucket)
export async function getAggregatedTelemetry(filters: TelemetryQueryFilters) {
  const window = filters.bucket || "1 hour"; 
  const params: any[] = [];
  let paramIndex = 1;
  let whereClauses: string[] = [];

  // 1. Smart Routing: Raw table for recent data (instant), Views for history
  const isRaw = window === "15 minutes" || window === "1 hour";
  const tableName = isRaw ? "traffic_telemetry" : (window === "1 day" ? "traffic_15m" : "traffic_1h");
  const timeCol = isRaw ? "recorded_at" : "bucket";
  
  // Raw table uses COUNT(*), Views use SUM(count)
  const aggFunc = isRaw ? "COUNT(*)" : "SUM(count)";

  // 2. ENFORCE THE TIME WINDOW (This fixes the 450k bug)
  whereClauses.push(`${timeCol} >= NOW() - INTERVAL '${window}'`);

  if (filters.source && filters.source !== "AllCameras") {
    whereClauses.push(`source = $${paramIndex++}`);
    params.push(filters.source);
  }

  const whereSql = `WHERE ` + whereClauses.join(" AND ");

  // 3. Postgres does the heavy grouping, returning exactly one row per vehicle class
  const query = `
    SELECT 
      vehicle_class,
      ${aggFunc}::int AS total_count
    FROM ${tableName}
    ${whereSql}
    GROUP BY vehicle_class
    ORDER BY total_count DESC
  `;

  const { rows } = await dbPool.query(query, params);
  return rows;
}

// paginated raw crossing events
export async function getRawEvents(source?: string, limit = 100, offset = 0) {
  const params: any[] = [limit, offset];
  let whereClause = "";

  if (source) {
    whereClause = "WHERE source = $3";
    params.push(source);
  }

  const query = `
    SELECT
      id, source, recorded_at, fps, events, totals
    FROM traffic_telemetry
    ${whereClause}
    ORDER BY recorded_at DESC
    LIMIT $1 OFFSET $2;
  `;

  const { rows } = await dbPool.query(query, params);
  return rows;
}