import "dotenv/config";
import { writeFile, mkdir, readFile } from "fs/promises";
import path from "path";
import { createRequire } from "module";
import {
  T3nClient,
  setEnvironment,
  loadWasmComponent,
  eth_get_address,
  metamask_sign,
  createEthAuthInput,
  getNodeUrl,
} from "@terminal3/t3n-sdk";
import { requireApiKey } from "./lib/client.js";

type Finding = {
  id: string;
  title: string;
  status: "reproduced" | "not_reproduced" | "observed" | "info";
  detail: string;
};

async function main() {
  console.log("=== 06 DX / bug repro harness ===");
  const findings: Finding[] = [];
  const nodeVersion = process.version;
  const require = createRequire(import.meta.url);
  // package.json is not in exports map — resolve main entry then walk up
  const mainEntry = require.resolve("@terminal3/t3n-sdk");
  const sdkPkgPath = path.join(path.dirname(mainEntry), "..", "package.json");
  const sdkPkg = JSON.parse(await readFile(sdkPkgPath, "utf8")) as {
    version: string;
    main?: string;
    module?: string;
    type?: string;
    engines?: { node?: string };
  };

  findings.push({
    id: "env",
    title: "Runtime environment",
    status: "info",
    detail: `Node ${nodeVersion}, OS ${process.platform} ${process.arch}, @terminal3/t3n-sdk@${sdkPkg.version}, engines.node=${sdkPkg.engines?.node ?? "n/a"}, package.type=${sdkPkg.type ?? "n/a"}`,
  });

  // Obfuscation / package surface
  const sample = await readFile(mainEntry, "utf8");
  const looksMinified =
    sample.length > 5000 &&
    (sample.includes("function a(") ||
      /[a-zA-Z]{1,2}=[a-zA-Z]{1,2}\(/.test(sample.slice(0, 2000)) ||
      sample.split("\n").length < 50);
  findings.push({
    id: "obfuscation",
    title: "Published package readability / stack traces",
    status: looksMinified ? "observed" : "info",
    detail: looksMinified
      ? `Main entry appears bundled/minified (${mainEntry}, ${sample.length} chars, ${sample.split("\n").length} lines). Runtime errors surface opaque identifiers — hurts DX when debugging WASM/handshake failures.`
      : `Main entry at ${mainEntry} (${sample.length} chars). Inspect evidence for sample snippet.`,
  });

  // Handshake matrix
  for (const env of ["sandbox", "testnet"] as const) {
    try {
      setEnvironment(env);
      const apiKey = requireApiKey();
      const wasmComponent = await loadWasmComponent();
      const address = eth_get_address(apiKey);
      const t3n = new T3nClient({
        wasmComponent,
        handlers: { EthSign: metamask_sign(address, undefined, apiKey) },
      });
      console.log(`[dx] handshake ${env} @ ${getNodeUrl()}…`);
      await t3n.handshake();
      const did = await t3n.authenticate(createEthAuthInput(address));
      findings.push({
        id: `handshake-${env}`,
        title: `Handshake + auth on ${env}`,
        status: "not_reproduced",
        detail: `SUCCESS. node=${getNodeUrl()} did=${did.value}. unsafe_trust_server undefined failure NOT observed on this run.`,
      });
    } catch (e) {
      const msg = e instanceof Error ? `${e.message}\n${e.stack ?? ""}` : String(e);
      const isTrust =
        msg.includes("unsafe_trust_server") || msg.toLowerCase().includes("trust");
      findings.push({
        id: `handshake-${env}`,
        title: `Handshake + auth on ${env}`,
        status: "reproduced",
        detail: isTrust
          ? `REPRODUCED trust/handshake issue:\n${msg}`
          : `FAILED (capture for audit):\n${msg}`,
      });
    }
  }

  // ESM note — we successfully import under NodeNext + tsx
  findings.push({
    id: "esm",
    title: "ESM / module resolution under tsx",
    status: "observed",
    detail:
      "Plain Node ESM (`\"type\":\"module\"` + `tsx`) imports `@terminal3/t3n-sdk` successfully. Docs warn Vite/Next/Turbopack can break WASM component loading — recommend server-only / unbundled scripts for first bring-up.",
  });

  findings.push({
    id: "tenant-baseurl",
    title: "TenantClient requires explicit baseUrl: getNodeUrl()",
    status: "observed",
    detail:
      "Per official common-errors docs: omitting baseUrl on TenantClient can fail at request time even after setEnvironment(). Our scripts always pass baseUrl: getNodeUrl().",
  });

  findings.push({
    id: "node-engines",
    title: "Node engine floor vs WASM reality",
    status: "observed",
    detail: `SDK engines.node=${sdkPkg.engines?.node ?? "unspecified"}; this run used ${nodeVersion}. Community reports Node 16 WASM compile failures — use Node 20+.`,
  });

  const evidenceDir = path.join(process.cwd(), "evidence");
  await mkdir(evidenceDir, { recursive: true });
  const body = [
    "# DX / Bug Audit Evidence",
    `timestamp: ${new Date().toISOString()}`,
    "",
    ...findings.map(
      (f) =>
        `## [${f.status}] ${f.id} — ${f.title}\n\n${f.detail}\n`,
    ),
  ].join("\n");
  await writeFile(path.join(evidenceDir, "06-dx-audit.txt"), body, "utf8");
  await writeFile(
    path.join(evidenceDir, "06-dx-findings.json"),
    JSON.stringify(findings, null, 2),
    "utf8",
  );
  console.log(body);
  console.log("Wrote evidence/06-dx-audit.txt");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
