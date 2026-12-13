// Helpers for building JSON Schema.
import type { JsonSchema } from "./kinds/kind.ts";

/** JSON Schema's if/then: where `condition` holds, `schema` must hold too. */
export function ifThen(condition: JsonSchema, schema: JsonSchema): JsonSchema {
  return {
    if: condition,
    // Owner-permitted exception (2026-12-10): `then` is JSON Schema's if/then
    // keyword, which picks the schema that applies; this object is never awaited.
    // biome-ignore lint/suspicious/noThenProperty: JSON Schema's if/then keyword, not a thenable
    then: schema,
  };
}
