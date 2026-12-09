import { readFileSync } from "node:fs";
import path from "node:path";

/*
 * Voicollo's Public API contract (docs/voicollo-public-api.json, D-071) and a checker for the
 * part of JSON Schema it uses. The checker answers the way FastAPI's 422 does, `{ loc, msg, type }`
 * per mistake, so a local stand-in can refuse what Voicollo refuses: an unknown field
 * (`additionalProperties: false`) turns down the whole request, not one row.
 */

type Schema = {
  $ref?: string;
  anyOf?: Schema[];
  type?: "object" | "array" | "string" | "integer" | "number" | "boolean" | "null";
  enum?: unknown[];
  format?: string;
  properties?: Record<string, Schema>;
  required?: string[];
  additionalProperties?: boolean | Schema;
  items?: Schema;
  minItems?: number;
  maxItems?: number;
  minLength?: number;
  maxLength?: number;
  minimum?: number;
  maximum?: number;
};
type Operation = {
  parameters?: { name: string; in: string; required?: boolean; schema: Schema }[];
  requestBody?: { content: { "application/json": { schema: Schema } } };
  responses: Record<string, { content?: { "application/json": { schema: Schema } } }>;
};
export type Contract = {
  info: { title: string; version: string };
  paths: Record<string, Record<string, Operation>>;
  components: { schemas: Record<string, Schema> };
};
export type Violation = { loc: (string | number)[]; msg: string; type: string };

export const contract = JSON.parse(
  readFileSync(path.join(process.cwd(), "docs", "voicollo-public-api.json"), "utf8"),
) as Contract;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function resolve(schema: Schema): Schema {
  if (!schema.$ref) return schema;
  const name = schema.$ref.replace("#/components/schemas/", "");
  const found = contract.components.schemas[name];
  if (!found) throw new Error(`No schema ${name} in the contract`);
  return found;
}

function typeOk(type: Schema["type"], value: unknown): boolean {
  switch (type) {
    case "object":
      return typeof value === "object" && value !== null && !Array.isArray(value);
    case "array":
      return Array.isArray(value);
    case "string":
      return typeof value === "string";
    case "integer":
      return Number.isInteger(value);
    case "number":
      return typeof value === "number" && Number.isFinite(value);
    case "boolean":
      return typeof value === "boolean";
    case "null":
      return value === null;
    default:
      return true;
  }
}

const TYPE_MSG: Record<string, [string, string]> = {
  object: ["dict_type", "Input should be a valid dictionary"],
  array: ["list_type", "Input should be a valid list"],
  string: ["string_type", "Input should be a valid string"],
  integer: ["int_type", "Input should be a valid integer"],
  number: ["float_type", "Input should be a valid number"],
  boolean: ["bool_type", "Input should be a valid boolean"],
  null: ["none_required", "Input should be None"],
};

function check(raw: Schema, value: unknown, loc: (string | number)[]): Violation[] {
  const s = resolve(raw);
  if (s.anyOf) {
    const tries = s.anyOf.map((branch) => check(branch, value, loc));
    if (tries.some((t) => t.length === 0)) return [];
    // Report against the branch of the value's own type, as Pydantic does for `X | None`.
    const own = s.anyOf.findIndex((branch) => resolve(branch).type !== "null" && typeOk(resolve(branch).type, value));
    return tries[own >= 0 ? own : 0]!;
  }
  if (s.type && !typeOk(s.type, value)) {
    const [type, msg] = TYPE_MSG[s.type]!;
    return [{ loc, msg, type }];
  }
  if (s.enum && !s.enum.includes(value))
    return [{ loc, msg: `Input should be ${s.enum.map((e) => `'${String(e)}'`).join(", ")}`, type: "enum" }];
  const out: Violation[] = [];
  if (typeof value === "string") {
    const length = [...value].length;
    if (s.minLength !== undefined && length < s.minLength)
      out.push({ loc, msg: `String should have at least ${s.minLength} character`, type: "string_too_short" });
    if (s.maxLength !== undefined && length > s.maxLength)
      out.push({ loc, msg: `String should have at most ${s.maxLength} characters`, type: "string_too_long" });
    if (s.format === "uuid" && !UUID.test(value))
      out.push({ loc, msg: "Input should be a valid UUID", type: "uuid_parsing" });
  }
  if (typeof value === "number") {
    if (s.minimum !== undefined && value < s.minimum)
      out.push({ loc, msg: `Input should be greater than or equal to ${s.minimum}`, type: "greater_than_equal" });
    if (s.maximum !== undefined && value > s.maximum)
      out.push({ loc, msg: `Input should be less than or equal to ${s.maximum}`, type: "less_than_equal" });
  }
  if (Array.isArray(value)) {
    if (s.minItems !== undefined && value.length < s.minItems)
      out.push({ loc, msg: `List should have at least ${s.minItems} item, not ${value.length}`, type: "too_short" });
    if (s.maxItems !== undefined && value.length > s.maxItems)
      out.push({ loc, msg: `List should have at most ${s.maxItems} items, not ${value.length}`, type: "too_long" });
    if (s.items) value.forEach((item, i) => out.push(...check(s.items!, item, [...loc, i])));
  }
  if (s.type === "object" && typeOk("object", value)) {
    const object = value as Record<string, unknown>;
    for (const name of s.required ?? [])
      if (!(name in object)) out.push({ loc: [...loc, name], msg: "Field required", type: "missing" });
    for (const [name, field] of Object.entries(object)) {
      const known = s.properties?.[name];
      if (known) out.push(...check(known, field, [...loc, name]));
      else if (s.additionalProperties === false)
        out.push({ loc: [...loc, name], msg: "Extra inputs are not permitted", type: "extra_forbidden" });
      else if (typeof s.additionalProperties === "object")
        out.push(...check(s.additionalProperties, field, [...loc, name]));
    }
  }
  return out;
}

/** The mistakes in `value` against one of the contract's schemas; none means Voicollo takes it. */
export function validate(schema: string, value: unknown, loc: (string | number)[] = ["body"]): Violation[] {
  return check({ $ref: `#/components/schemas/${schema}` }, value, loc);
}

/** The operation a method and path name in the contract, with its path parameters, or null. */
export function findOperation(
  method: string,
  pathname: string,
): { route: string; operation: Operation; params: Record<string, string> } | null {
  for (const [route, operations] of Object.entries(contract.paths)) {
    const operation = operations[method.toLowerCase()];
    if (!operation) continue;
    const names: string[] = [];
    const pattern = new RegExp(
      `^${route.replace(/[.*+?^$()|[\]\\]/g, "\\$&").replace(/\{(\w+)\}/g, (_, n: string) => (names.push(n), "([^/]+)"))}$`,
    );
    const match = pattern.exec(pathname);
    if (match)
      return {
        route,
        operation,
        params: Object.fromEntries(names.map((n, i) => [n, decodeURIComponent(match[i + 1]!)])),
      };
  }
  return null;
}

/** What FastAPI would refuse in a request to an operation: its path parameters and its JSON body. */
export function requestViolations(found: NonNullable<ReturnType<typeof findOperation>>, body: unknown): Violation[] {
  const out: Violation[] = [];
  for (const p of found.operation.parameters ?? [])
    if (p.in === "path") out.push(...check(p.schema, found.params[p.name], ["path", p.name]));
  const schema = found.operation.requestBody?.content["application/json"].schema;
  if (schema) out.push(...check(schema, body, ["body"]));
  return out;
}

/** The schema name of an operation's answer for a status, e.g. `BulkOut` for 200. */
export function responseSchema(found: NonNullable<ReturnType<typeof findOperation>>, status: number): string | null {
  const ref = found.operation.responses[String(status)]?.content?.["application/json"].schema.$ref;
  return ref ? ref.replace("#/components/schemas/", "") : null;
}
