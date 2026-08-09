import { writeFile, mkdir } from "fs/promises";
import path from "path";
import { connectWithFallback } from "./lib/client.js";

async function main() {
  console.log("=== 01 Quickstart: handshake → authenticate ===");
  const { tenantDid, address, env, nodeUrl } = await connectWithFallback();

  console.log("Connected as:", tenantDid);
  console.log("Derived address:", address);
  console.log("Environment:", env);
  console.log("Node URL:", nodeUrl);

  const evidenceDir = path.join(process.cwd(), "evidence");
  await mkdir(evidenceDir, { recursive: true });
  const log = [
    "# Quickstart proof",
    `timestamp: ${new Date().toISOString()}`,
    `environment: ${env}`,
    `nodeUrl: ${nodeUrl}`,
    `tenantDid: ${tenantDid}`,
    `address: ${address}`,
    "status: OK",
  ].join("\n");
  await writeFile(path.join(evidenceDir, "01-quickstart.txt"), log, "utf8");
  console.log("Wrote evidence/01-quickstart.txt");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
