CREATE SCHEMA Traffic

CREATE TABLE traffic_telemetry
(
    recorded_at TIMESTAMPTZ NOT NULL,
    source VARCHAR(32) NOT NULL,
    fps REAL,
    track_id INT NOT NULL,
    vehicle_class VARCHAR(16) NOT NULL,
    direction VARCHAR(8) NOT NULL,
    confidence REAL,
    total_inbound INT,
    total_outbound INT
);


-- index for time series, track min/max of physical disk blocks
CREATE INDEX idx_traffic_time_brin
ON traffic_telemetry USING brin (recorded_at);


-- partial btree ignores empty rows
CREATE INDEX idx_traffic_class_dir
ON traffic_telemetry (vehicle_class, direction) 
WHERE vehicle_class IS NOT NULL;
