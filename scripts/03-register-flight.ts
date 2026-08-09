import { readFile, writeFile, mkdir } from "fs/promises";
import path from "path";
import { connectWithFallback, tenantIdFromDid } from "./lib/client.js";

const CONTRACT_TAIL = "travel-contracts";
const CONTRACT_VERSION = process.env.FLIGHT_CONTRACT_VERSION || "0.1.0";

async function main() {
  console.log("=== 03 Register z-tenant-flight WASM ===");
  const wasmPath = path.join(
    process.cwd(),
    "contracts",
    "z-tenant-flight",
    "target",
    "wasm32-wasip2",
    "release",
    "z_tenant_flight.wasm",
  );

  const wasmBytes = await readFile(wasmPath);
  console.log(`Loaded WASM (${wasmBytes.byteLength} bytes) from ${wasmPath}`);

  const { tenant, tenantDid, env, nodeUrl } = await connectWithFallback();
  await tenant.tenant.me();

  const result = await tenant.contracts.register({
    tail: CONTRACT_TAIL,
    version: CONTRACT_VERSION,
    wasm: wasmBytes,
  });

  const contractId = result.contract_id;
  const scriptName = `z:${tenantIdFromDid(tenantDid)}:${CONTRACT_TAIL}`;
  console.log(`registered ${scriptName} as contract id ${contractId}`);
  console.log("register result:", result);

  const evidenceDir = path.join(process.cwd(), "evidence");
  await mkdir(evidenceDir, { recursive: true });
  await writeFile(
    path.join(evidenceDir, "03-register-flight.txt"),
    [
      "# Flight contract registration",
      `timestamp: ${new Date().toISOString()}`,
      `environment: ${env}`,
      `nodeUrl: ${nodeUrl}`,
      `tenantDid: ${tenantDid}`,
      `tail: ${CONTRACT_TAIL}`,
      `version: ${CONTRACT_VERSION}`,
      `scriptName: ${scriptName}`,
      `contractId: ${contractId}`,
      `wasmBytes: ${wasmBytes.byteLength}`,
      `result: ${JSON.stringify(result, null, 2)}`,
      "status: OK",
    ].join("\n"),
    "utf8",
  );
  console.log("Wrote evidence/03-register-flight.txt");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
