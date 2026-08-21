// src/app/validators
import { Type, Static } from "@sinclair/typebox"
import { TypeCompiler } from "@sinclair/typebox/compiler"

// schema 
export const TelemetrySchema = Type.Object({
  timestamp: Type.Number(),
  source: Type.String({ minLength: 1}),
  fps: Type.Number(),
  totals: Type.Object({
    inbound: Type.Integer({ minimum : 0}),
    outbound: Type.Integer({ minimum : 0})
  }),
  events: Type.Array(
    Type.Object({
      track_id: Type.Integer({ minimum: 1}),
      class: Type.Union([
        Type.Literal("person"),
        Type.Literal("bicycle"),
        Type.Literal("car"),
        Type.Literal("motorcycle"),
        Type.Literal("bus"),
        Type.Literal("truck"),
        Type.Literal("unknown"),
        Type.Literal("test")
      ]),
      direction: Type.Union([
        Type.Literal("inbound"),
        Type.Literal("outbound")
      ]),
      confidence: Type.Number({ minimum:0, maximum: 1}),
    })
  )
});

// use ts type
export type ValidatedTelemetry = Static<typeof TelemetrySchema>;

// compile validator once at startup
export const TelemetryValidator = TypeCompiler.Compile(TelemetrySchema);
