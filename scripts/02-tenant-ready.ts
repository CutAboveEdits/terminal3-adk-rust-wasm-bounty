import { writeFile, mkdir } from "fs/promises";
import path from "path";
import { connectWithFallback } from "./lib/client.js";

async function main() {
  console.log("=== 02 TenantClient ready ===");
  const { tenant, tenantDid, env, nodeUrl } = await connectWithFallback();

  // SDK v3: me() lives on tenant.tenant namespace (not tenant.me)
  const me = await tenant.tenant.me();
  console.log("tenant.tenant.me() =>", me);
  console.log("TenantClient ready for", tenantDid);

  const evidenceDir = path.join(process.cwd(), "evidence");
  await mkdir(evidenceDir, { recursive: true });
  await writeFile(
    path.join(evidenceDir, "02-tenant-ready.txt"),
    [
      "# TenantClient proof",
      `timestamp: ${new Date().toISOString()}`,
      `environment: ${env}`,
      `nodeUrl: ${nodeUrl}`,
      `tenantDid: ${tenantDid}`,
      `me: ${JSON.stringify(me, null, 2)}`,
      "status: OK",
    ].join("\n"),
    "utf8",
  );
  console.log("Wrote evidence/02-tenant-ready.txt");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
