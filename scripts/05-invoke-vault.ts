import { readFile, writeFile, mkdir } from "fs/promises";
import path from "path";
import { getScriptVersion, getNodeUrl } from "@terminal3/t3n-sdk";
import { connectWithFallback, tenantIdFromDid } from "./lib/client.js";

const CONTRACT_TAIL = "sealed-vault";

async function main() {
  console.log("=== 05 Invoke sealed-agent-vault ===");
  const { t3n, tenantDid, env, nodeUrl } = await connectWithFallback();

  const scriptName = `z:${tenantIdFromDid(tenantDid)}:${CONTRACT_TAIL}`;
  const scriptVersion = await getScriptVersion(getNodeUrl(), scriptName);
  console.log("script:", scriptName, "version:", scriptVersion);

  const taskHash = "0x9f8ac32d_bounty_demo_task";

  console.log("Calling init-vault…");
  const initResult = await t3n.executeAndDecode({
    script_name: scriptName,
    script_version: scriptVersion,
    function_name: "init-vault",
    input: {
      agent_did: tenantDid,
      task_hash: taskHash,
      tokens_escrowed: 100,
    },
  });
  console.log("init-vault =>", JSON.stringify(initResult, null, 2));

  console.log("Calling release-if-ready…");
  const releaseResult = await t3n.executeAndDecode({
    script_name: scriptName,
    script_version: scriptVersion,
    function_name: "release-if-ready",
    input: {
      expected_task_hash: taskHash,
      mark_completed: true,
    },
  });
  console.log("release-if-ready =>", JSON.stringify(releaseResult, null, 2));

  const evidenceDir = path.join(process.cwd(), "evidence");
  await mkdir(evidenceDir, { recursive: true });
  await writeFile(
    path.join(evidenceDir, "05-invoke-vault.txt"),
    [
      "# Sealed vault invoke proof",
      `timestamp: ${new Date().toISOString()}`,
      `environment: ${env}`,
      `nodeUrl: ${nodeUrl}`,
      `tenantDid: ${tenantDid}`,
      `scriptName: ${scriptName}`,
      `scriptVersion: ${scriptVersion}`,
      `initResult: ${JSON.stringify(initResult, null, 2)}`,
      `releaseResult: ${JSON.stringify(releaseResult, null, 2)}`,
      "status: OK",
    ].join("\n"),
    "utf8",
  );
  console.log("Wrote evidence/05-invoke-vault.txt");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
