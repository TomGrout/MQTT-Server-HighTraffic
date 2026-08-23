-- 1. Wipe the broken table
DROP TABLE IF EXISTS traffic_telemetry CASCADE;

-- 2. Recreate with ALL required columns
CREATE TABLE traffic_telemetry (
    recorded_at TIMESTAMPTZ NOT NULL,
    source TEXT NOT NULL,
    fps REAL,
    total_inbound INT,     -- Restored
    total_outbound INT,    -- Restored
    track_id INT,
    vehicle_class TEXT,
    direction TEXT,
    confidence REAL
);

-- 3. Re-enable TimescaleDB and Compression
SELECT create_hypertable('traffic_telemetry', 'recorded_at', chunk_time_interval => INTERVAL '1 day');
ALTER TABLE traffic_telemetry SET (timescaledb.compress, timescaledb.compress_segmentby = 'source, vehicle_class');
SELECT add_compression_policy('traffic_telemetry', INTERVAL '7 days');


-- PART 2 run these one by one after steps 1-3

-- 15 Minute Aggregation
CREATE MATERIALIZED VIEW traffic_15m WITH (timescaledb.continuous) AS
SELECT source, time_bucket('15 minutes', recorded_at) AS bucket, vehicle_class, direction, COUNT(*) as count
FROM traffic_telemetry GROUP BY source, bucket, vehicle_class, direction;

-- 1 Hour Aggregation
CREATE MATERIALIZED VIEW traffic_1h WITH (timescaledb.continuous) AS
SELECT source, time_bucket('1 hour', recorded_at) AS bucket, vehicle_class, direction, COUNT(*) as count
FROM traffic_telemetry GROUP BY source, bucket, vehicle_class, direction;

-- 1 Day Aggregation
CREATE MATERIALIZED VIEW traffic_1d WITH (timescaledb.continuous) AS
SELECT source, time_bucket('1 day', recorded_at) AS bucket, vehicle_class, direction, COUNT(*) as count
FROM traffic_telemetry GROUP BY source, bucket, vehicle_class, direction;

-- 1 Week Aggregation
CREATE MATERIALIZED VIEW traffic_1w WITH (timescaledb.continuous) AS
SELECT source, time_bucket('1 week', recorded_at) AS bucket, vehicle_class, direction, COUNT(*) as count
FROM traffic_telemetry GROUP BY source, bucket, vehicle_class, direction;


-- part 3 materialized view SCHEDULERS
SELECT add_continuous_aggregate_policy('traffic_15m', start_offset => NULL, end_offset => INTERVAL '1 minute', schedule_interval => INTERVAL '1 minute');
SELECT add_continuous_aggregate_policy('traffic_1h',  start_offset => NULL, end_offset => INTERVAL '1 hour', schedule_interval => INTERVAL '1 hour');
SELECT add_continuous_aggregate_policy('traffic_1d',  start_offset => NULL, end_offset => INTERVAL '1 day', schedule_interval => INTERVAL '1 hour');
SELECT add_continuous_aggregate_policy('traffic_1w', start_offset => NULL, end_offset => INTERVAL '1 day', schedule_interval => INTERVAL '1 day');
