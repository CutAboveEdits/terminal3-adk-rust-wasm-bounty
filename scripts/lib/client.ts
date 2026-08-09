import "dotenv/config";
import {
  T3nClient,
  TenantClient,
  setEnvironment,
  loadWasmComponent,
  eth_get_address,
  metamask_sign,
  createEthAuthInput,
  getNodeUrl,
} from "@terminal3/t3n-sdk";

export type T3nEnv = "sandbox" | "testnet" | "production";

export function requireApiKey(): string {
  const key = process.env.T3N_API_KEY;
  if (!key) {
    throw new Error("T3N_API_KEY missing. Copy .env.example → .env and paste your key.");
  }
  return key;
}

export async function connect(
  env: T3nEnv = (process.env.T3N_ENV as T3nEnv) || "sandbox",
) {
  setEnvironment(env);
  const apiKey = requireApiKey();
  const wasmComponent = await loadWasmComponent();
  const address = eth_get_address(apiKey);

  const t3n = new T3nClient({
    wasmComponent,
    handlers: {
      EthSign: metamask_sign(address, undefined, apiKey),
    },
  });

  await t3n.handshake();
  const did = await t3n.authenticate(createEthAuthInput(address));
  const tenantDid = did.value;

  const tenant = new TenantClient({
    t3n,
    baseUrl: getNodeUrl(),
    tenantDid,
  });

  return { t3n, tenant, tenantDid, address, env, nodeUrl: getNodeUrl() };
}

/** Try sandbox first, then testnet (community reports env-specific handshake issues). */
export async function connectWithFallback() {
  const forced = process.env.T3N_ENV as T3nEnv | undefined;
  const order: T3nEnv[] = forced ? [forced] : ["sandbox", "testnet"];
  const errors: string[] = [];

  for (const env of order) {
    try {
      console.log(`[connect] trying environment=${env}…`);
      const session = await connect(env);
      console.log(`[connect] ok environment=${env} node=${session.nodeUrl}`);
      return session;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.warn(`[connect] failed environment=${env}: ${msg}`);
      errors.push(`${env}: ${msg}`);
    }
  }

  throw new Error(`All environments failed:\n${errors.join("\n")}`);
}

export function tenantIdFromDid(tenantDid: string): string {
  return tenantDid.slice("did:t3n:".length);
}
