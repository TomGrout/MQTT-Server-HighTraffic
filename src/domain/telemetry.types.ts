export type VehicleClass = "person" | "bicycle" | "car" | "motorcycle" | "bus" | "truck" | "unknown" | "test"
export type Direction = "inbound" | "outbound"

export interface CrossingEvent {
    track_id: number;
    class: VehicleClass;
    direction: Direction;
    confidence: number;
}

export interface TrafficTotals {
    inbound: number;
    outbound: number;
}

export interface TelemetryPayload {
    source: string;
    timestamp: number;
    fps: number;
    events: CrossingEvent[];
    totals: TrafficTotals;
}