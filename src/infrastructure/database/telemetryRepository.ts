import type { ValidatedTelemetry } from "../../app/validators.ts"
import { dbPool } from "./pool.ts"

// ValidatedTelemetry -> column arrays -> single SQL execution
// Postgres UNNEST makes 9 parameter arrays intp table rows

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
      $1::timestamptz[], $2::varchar[], $3::real[], $4::integer[], $5::integer[],
      $6::integer[], $7::varchar[], $8::varchar[], $9::real[]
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