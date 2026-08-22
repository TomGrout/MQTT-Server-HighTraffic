import { server } from "./infrastructure/http/server.ts"
import { startMqttSub, batcher } from "./infrastructure/mqtt/subscriber.ts"
import "dotenv/config";

server.listen(5000, "0.0.0.0", () => {
    console.log("Server listening on port 5000");

});

const mqttClient = startMqttSub();

async function gracefulShutdown(signal: string) {
    console.log("Shutting down...");

    if (mqttClient) {
        mqttClient.end();
        console.log("MQTT client disconnected")
    }

    batcher.stop();
    await batcher.flush("SHUTDOWN");

    server.close(() => {
        console.log("HTTP+WebSocket server closed")
        process.exit(0);
    });
}

process.on("SIGINT", () => gracefulShutdown("SIGINT"));
process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));