import { readFile, writeFile, mkdir } from "fs/promises";
import path from "path";
import { connectWithFallback, tenantIdFromDid } from "./lib/client.js";

const CONTRACT_TAIL = "sealed-vault";
const CONTRACT_VERSION = process.env.VAULT_CONTRACT_VERSION || "0.1.0";

async function main() {
  console.log("=== 04 Register sealed-agent-vault WASM ===");
  const wasmPath = path.join(
    process.cwd(),
    "contracts",
    "sealed-agent-vault",
    "target",
    "wasm32-wasip2",
    "release",
    "sealed_agent_vault.wasm",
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
  const scriptName = result.name || `z:${tenantIdFromDid(tenantDid)}:${CONTRACT_TAIL}`;
  console.log(`registered ${scriptName} as contract id ${contractId}`);

  // Create maps with ACL for this contract (idempotent if already exists)
  for (const tail of ["secrets", "agent-state"] as const) {
    try {
      await tenant.maps.create({
        tail,
        visibility: "private",
        writers: { only: [contractId] },
        readers: { only: [contractId] },
      });
      console.log(`map created: ${tail}`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (msg.toLowerCase().includes("already exists") || msg.includes("map already exists")) {
        console.log(`map already exists (ok): ${tail}`);
        try {
          // SDK signature: maps.update(tail, patch)
          await tenant.maps.update(tail, {
            writers: { only: [contractId] },
            readers: { only: [contractId] },
          });
          console.log(`map ACL updated: ${tail}`);
        } catch (updateErr) {
          console.warn(`map ACL update skipped for ${tail}:`, updateErr);
        }
      } else {
        throw e;
      }
    }
  }

  const evidenceDir = path.join(process.cwd(), "evidence");
  await mkdir(evidenceDir, { recursive: true });
  await writeFile(
    path.join(evidenceDir, "04-register-vault.txt"),
    [
      "# Sealed vault registration + maps",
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
      "maps: secrets, agent-state",
      "status: OK",
    ].join("\n"),
    "utf8",
  );

  // Persist contract id for invoke script
  await writeFile(
    path.join(evidenceDir, "vault-meta.json"),
    JSON.stringify(
      { contractId, scriptName, version: CONTRACT_VERSION, tenantDid, env },
      null,
      2,
    ),
    "utf8",
  );
  console.log("Wrote evidence/04-register-vault.txt and vault-meta.json");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
