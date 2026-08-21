// src/application/batcher.ts
import { batchInsertManyTelemetry } from "../infrastructure/database/telemetryRepository.ts";
import type { ValidatedTelemetry } from "./validators.ts";
import fs from "fs";

export class TelemetryBatcher {
  private buffer: ValidatedTelemetry[] = [];
  private readonly MAX_SIZE: number;
  private timer: NodeJS.Timeout;

  // mutex to prevent connection pool being overrun
  private isFlushing = false;

  // metrics
  public stats = { received: 0, written: 0, failed: 0};
  private metricsTicker: NodeJS.Timeout;
  private timeElapsed = 0;
  private readonly csvPath = "/home/tom/Projects/Object-Detection/Webcam-Inference-Realtime/graph_db_metrics.csv";

  constructor(maxSize = 10000, flushIntervalMs = 2000) {
    this.MAX_SIZE = maxSize;
    
    // fs.writeFileSync(this.csvPath, "Time,Received,Written,Buffer,DropRate\n");

    // Set up the N-second time threshold
    this.timer = setInterval(() => {
      this.flush("TIMEOUT");
    }, flushIntervalMs);

    // print live stats
    this.metricsTicker = setInterval(() => {
      this.timeElapsed += 2;

      const dropRate = this.stats.received > 0 ? 
      (((this.stats.received - this.stats.written - this.buffer.length) / this.stats.received) *100).toFixed(2)
      : "0.00";

      process.stdout.write(
        `\r[METRICS] Recv: ${this.stats.received} | Disk: ${this.stats.written} | Buffer: ${this.buffer.length} | Missing: ${dropRate}%   `
      );
      // const csvRow = `${this.timeElapsed},${this.stats.received},${this.stats.written},${this.buffer.length},${dropRate}\n`;
      // fs.appendFile(this.csvPath, csvRow, (err) => {
      //   if (err) console.error("\n[Error] Failed to write CSV", err);
      // });
 
    }, flushIntervalMs);
  }

  /**
   * Called every time a valid MQTT message arrives
   */
  public add(payload: ValidatedTelemetry) {
    this.stats.received++;
    this.buffer.push(payload);

    // Trigger flush if we hit the N-records size threshold and not already flushing
    if (this.buffer.length >= this.MAX_SIZE && !this.isFlushing) {
      this.flush("MAX_SIZE");
    }
  }

  /**
   * Executes the database write and resets the buffer
   */
  public async flush(reason: "TIMEOUT" | "MAX_SIZE" | "SHUTDOWN") {
    if (this.buffer.length === 0 || this.isFlushing) return;

    this.isFlushing = true;
    // 1. Swap the buffer instantly so new messages can keep arriving
    const batchToProcess = this.buffer;
    this.buffer = []; 

    console.log(`[Batcher] Flushing ${batchToProcess.length} messages to DB. Reason: ${reason}`);

    // 2. Write to PostgreSQL asynchronously
    try {
      await batchInsertManyTelemetry(batchToProcess);
      this.stats.written += batchToProcess.length;
    } 
    catch (err) {
      this.stats.failed += batchToProcess.length;
      console.error("[Batcher] Database write failed!", err);
      this.buffer = [...batchToProcess, ...this.buffer];
    } 
    finally {
      this.isFlushing = false;

      if (this.buffer.length >= this.MAX_SIZE) {
        setImmediate(() => this.flush("MAX_SIZE"));
      }
    }
  }

  /**
   * Cleans up the timer (useful for graceful shutdown)
   */
  public stop() {
    clearInterval(this.timer);
    clearInterval(this.metricsTicker);
    console.log(`\n\n[FINAL] Received: ${this.stats.received} | Written: ${this.stats.written}`);
  }
}