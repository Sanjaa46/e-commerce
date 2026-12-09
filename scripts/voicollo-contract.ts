/*
 * Cuts the OpenAPI document of Voicollo's Public API down to the operations this site
 * calls, with every schema they reach, into docs/voicollo-public-api.json: the contract
 * tests/unit/public-api.test.ts holds the client to (D-071). Run it again with the new
 * document whenever the API changes, then run the tests:
 *
 *   pnpm voicollo-contract path/to/openapi.json
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

/** The operations lib/voicollo/public-api.ts calls. */
export const USED = [
  ["/public-api/v1/products/bulk", "post"],
  ["/public-api/v1/faq", "put"],
  ["/public-api/v1/customers", "post"],
  ["/public-api/v1/orders/{order_id}", "patch"],
] as const;

type Doc = {
  openapi: string;
  info: Record<string, unknown>;
  paths: Record<string, Record<string, unknown>>;
  components: { schemas: Record<string, unknown>; securitySchemes?: Record<string, unknown> };
};

function refsIn(value: unknown, into: Set<string>): Set<string> {
  if (Array.isArray(value)) for (const v of value) refsIn(v, into);
  else if (value && typeof value === "object")
    for (const [k, v] of Object.entries(value)) {
      if (k === "$ref" && typeof v === "string") into.add(v.replace("#/components/schemas/", ""));
      else refsIn(v, into);
    }
  return into;
}

export function excerpt(doc: Doc, source: string): Record<string, unknown> {
  const paths: Doc["paths"] = {};
  for (const [route, method] of USED) {
    const operation = doc.paths[route]?.[method];
    if (!operation) throw new Error(`The document has no ${method.toUpperCase()} ${route}`);
    (paths[route] ??= {})[method] = operation;
  }
  const names = refsIn(paths, new Set());
  for (let grew = true; grew;) {
    grew = false;
    for (const name of [...names]) {
      const schema = doc.components.schemas[name];
      if (!schema) throw new Error(`The document has no schema ${name}`);
      for (const ref of refsIn(schema, new Set()))
        if (!names.has(ref)) {
          names.add(ref);
          grew = true;
        }
    }
  }
  const schemas = Object.fromEntries([...names].sort().map((n) => [n, doc.components.schemas[n]]));
  return {
    openapi: doc.openapi,
    info: doc.info,
    "x-tal-excerpt": `Only the operations the site calls, cut from ${source} by scripts/voicollo-contract.ts (D-071).`,
    paths,
    components: { schemas, securitySchemes: doc.components.securitySchemes ?? {} },
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  const input = process.argv[2];
  if (!input) {
    console.error("Usage: pnpm voicollo-contract path/to/openapi.json");
    process.exit(1);
  }
  const doc = JSON.parse(readFileSync(input, "utf8")) as Doc;
  const source = `Voicollo's OpenAPI document "${String(doc.info.title)}" ${String(doc.info.version)}`;
  const out = path.join(process.cwd(), "docs", "voicollo-public-api.json");
  writeFileSync(out, `${JSON.stringify(excerpt(doc, source), null, 2)}\n`);
  console.log(`Wrote ${path.relative(process.cwd(), out)}: ${USED.length} operations.`);
}
