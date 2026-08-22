import { TelemetryValidator } from "../../app/validators.ts";
import { TelemetryBatcher } from "../../app/batcher.ts";
import { TelemetryPayload } from "../../domain/telemetry.types.ts"
import { broadcast } from "../http/server.ts"
import mqtt from "mqtt"
import "dotenv/config"

const MQTT_BROKER = process.env.MQTT_BROKER || "mqtt://broker.emqx.io:1883";
const MQTT_TOPIC = "$share/backend_cluster/dalby/traffic/#";

// Initialize batcher
export const batcher = new TelemetryBatcher();

export function startMqttSub(){
  const mqttClient = mqtt.connect(MQTT_BROKER, {
    clientId: `backend_bridge_${Math.random().toString(16).substring(2, 8)}`,
    clean: true,
    reconnectPeriod: 2000,
  });
  console.log("\n\n\nBROKER = ", MQTT_BROKER, "\n\n\n")


  mqttClient.on("connect", () => {
    console.log(`[MQTT] Connected to broker: ${MQTT_BROKER}`);
    mqttClient.subscribe(MQTT_TOPIC, { qos: 0 }, (err) => {
      if (err) {
        console.error(`[MQTT] Subscription failed:`, err);
      } else {
        console.log(`[MQTT] Subscribed to topic: ${MQTT_TOPIC}`);
      }
    });
  });




  mqttClient.on("message", (topic: string, message: Buffer) => {
    try {
      const rawPayload = JSON.parse(message.toString());

      // 1. Validate payload in nanoseconds
      if (TelemetryValidator.Check(rawPayload)) {
        const validPayload = rawPayload as TelemetryPayload;

        // console.log("Payload Validated");
        
        // 2. Add to in-memory queue (does not block!)
        batcher.add(rawPayload);
        
        // 3. Broadcast over WebSocket for live dashboard UI
        broadcast(validPayload);
        
      } else {
        console.warn("Invalid Edge Payload Dropped", topic);
      }
      // console.log(rawPayload);
    } catch (err) {
      console.error("Non-JSON MQTT message received");
    } 
    
  });

  mqttClient.on("error", (err) => {
    console.error("[MQTT] Client error:", err);
  });

  mqttClient.on("reconnect", () => {
    console.log("[MQTT] Reconnecting to broker...");
  });

  return mqttClient;
}
