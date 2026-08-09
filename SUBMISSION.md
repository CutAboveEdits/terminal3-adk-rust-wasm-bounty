# Terminal3 ADK Testnet Onboarding & DX Audit

**Bounty:** [Create Agent ID, claim free tokens, & deploy first RUST contract](https://superteam.fun/earn/listing/ai-id)  
**Sponsor:** LOL ventures / Terminal3  
**Submitted by:** [Muzamil Imam](https://muzamilimam.com) · [Superteam Earn profile](https://superteam.fun/earn/t/muzamil) · [ShuMuz Labs](https://shumuzlabs.com)  
**GitHub repo:** _[paste public repo URL after push — expected: terminal3-adk-rust-wasm-bounty]_  
**Agent DID:** `did:t3n:f3a4c642955d4a144cc04917a0c80f7391428844`  
**SDK:** `@terminal3/t3n-sdk@3.17.0` (v3 as requested by sponsor Ian Chong)  
**Environment:** Node v24.11.1 · Windows · node URL `https://cn-api.sg.testnet.t3n.terminal3.io`

---

## 1. Executive summary

Completed official ADK Quickstart + Rust WASM walkthrough on T3N sandbox/testnet, registered the reference `z-tenant-flight` contract, and shipped a **custom sealed agent vault** TEE contract with successful `init-vault` / `release-if-ready` execution. Also delivered a developer-experience audit against real SDK runtime behavior. Engineered by [Muzamil Imam](https://muzamilimam.com) at [ShuMuz Labs](https://shumuzlabs.com) ([Superteam builder](https://superteam.fun/earn/t/muzamil)).

| Deliverable | Result |
|-------------|--------|
| SSO + API key claim | Complete |
| `handshake` → `authenticate` | DID resolved |
| Flight WASM register | contract_id **570** |
| Custom vault WASM register | contract_id **571** |
| Vault invoke | SUCCESS (100 tokens released) |
| Bug / DX report | See §3 |

---

## 2. Quickstart & walkthrough proof

### 2.1 Claim (SSO)

1. Signed up at [go.terminal3.io/adk-community](https://go.terminal3.io/adk-community) / [Agent Developer Kit](https://terminal3.io/products/agent-developer-kit).
2. Saved API key (once-only) and claim-page DID.
3. **Screenshot:** paste “You're in!” claim modal here (redact API key if sharing publicly; DID may remain).

### 2.2 Authenticated session

```
Connected as: did:t3n:f3a4c642955d4a144cc04917a0c80f7391428844
Environment: sandbox
Node URL: https://cn-api.sg.testnet.t3n.terminal3.io
```

Claim-page DID matched `authenticate()` output (good — docs warn never to hardcode/derive DID).

**Screenshot / log:** `evidence/01-quickstart.txt`

### 2.3 TenantClient

```
tenant.tenant.me() => status: active, label: testnet-dev, max_contracts: 10, …
```

**Note:** Docs currently show `tenant.me()`; SDK 3.17.0 requires `tenant.tenant.me()` (see bug §3.3).

**Log:** `evidence/02-tenant-ready.txt`

### 2.4 Baseline Rust contract (`z-tenant-flight`)

- Built with `cargo build --target wasm32-wasip2 --release` (201,132 bytes).
- Registered as `z:f3a4c642955d4a144cc04917a0c80f7391428844:travel-contracts`
- **contract_id: 570**

Full Duffel search/book invoke was not required for bounty proof (needs agent/user keys + egress grants + Duffel secret). Baseline requirement satisfied via **build + register**. End-to-end TEE execute demonstrated on the custom vault (§4).

**Log:** `evidence/03-register-flight.txt`

---

## 3. Developer Experience (DX) & bug audit

Environment: Node v24.11.1, win32 x64, `@terminal3/t3n-sdk@3.17.0`. Full capture: `evidence/06-dx-audit.txt`.

### 3.1 Published package obfuscation — **Observed**

**Symptom:** `dist/index.js` / `index.esm.js` are heavily obfuscated (~1.1MB, 3 lines, hex-encoded string tables).  
**Impact:** Stack traces and runtime errors are hard to map to documented APIs; community reports of “minified names / runtime-built strings” match this packaging.  
**Suggestion:** Ship a non-obfuscated `development` build or source maps for sandbox; keep production pack for GA.

### 3.2 `package.json` not in exports map — **Reproduced**

```
Error [ERR_PACKAGE_PATH_NOT_EXPORTED]: Package subpath './package.json'
is not defined by "exports" in @terminal3/t3n-sdk/package.json
```

**Repro:** `require.resolve("@terminal3/t3n-sdk/package.json")` under NodeNext/tsx.  
**Workaround:** resolve main entry, then read `../package.json`.  
**Suggestion:** add `"./package.json": "./package.json"` to `exports`.

### 3.3 Docs API drift: `tenant.me()` — **Reproduced**

```
TypeError: tenant.me is not a function
```

**Expected (docs):** `await tenant.me()`  
**Actual (SDK 3.17.0):** `await tenant.tenant.me()`  
**Suggestion:** Update [set-up-dev-env](https://docs.terminal3.io/developers/adk/get-started/prerequisites/set-up-dev-env) samples.

### 3.4 Handshake `unsafe_trust_server` — **Not reproduced (v3.17.0)**

Community reports on the Superteam listing (handshake fails with `unsafe_trust_server` undefined). On 2026-08-09 with SDK **v3.17.0**, both `sandbox` and `testnet` completed `handshake()` + `authenticate()` successfully. Aligns with sponsor note to use SDK v3 / Tuesday fix window.

### 3.5 ESM / bundler guidance — **Observed**

Plain `"type": "module"` + `tsx` works. Docs correctly warn Vite/Next/Turbopack can break WASM component loading — recommend unbundled Node scripts for first bring-up (as this repo does).

### 3.6 Environment alias clarity — **Observed**

`setEnvironment("sandbox")` and `setEnvironment("testnet")` both resolved to the same node URL (`cn-api.sg.testnet.t3n.terminal3.io`). Document aliases so builders know whether “sandbox” is a separate cluster.

### 3.7 Other gotchas confirmed useful

- Always pass `baseUrl: getNodeUrl()` to `TenantClient` (common-errors docs).
- Prefer Node 20+ despite `engines.node: >=18`.
- Contract re-register requires a **higher** semver.
- Map `readers` ACL must be set explicitly or KV reads deny.

---

## 4. Bonus: Sealed Agent Vault (custom Rust WASM)

### Concept

Hardware-isolated TEE state manager for AI agents: escrow a token amount against a task hash; release only when the agent presents the matching hash. Demonstrates `host:interfaces/kv-store` + `host:tenant/tenant-context` without external HTTP.

### Architecture

```
Agent / TS script
    │  executeAndDecode(init-vault | release-if-ready)
    ▼
T3N TEE node
    │  runs sealed_agent_vault.wasm (WIT component)
    ▼
z:<tid>:agent-state  (private KV map, ACL = contract_id)
```

### Source

- [`contracts/sealed-agent-vault/src/lib.rs`](contracts/sealed-agent-vault/src/lib.rs)
- [`contracts/sealed-agent-vault/wit/world.wit`](contracts/sealed-agent-vault/wit/world.wit)

### On-chain registration

- Script: `z:f3a4c642955d4a144cc04917a0c80f7391428844:sealed-vault`
- Version: `0.1.0`
- **contract_id: 571**
- Maps created: `secrets`, `agent-state` (readers/writers = contract 571)

### Execution proof

**init-vault**

```json
{
  "status": "SUCCESS",
  "execution_status": "PENDING",
  "task_hash": "0x9f8ac32d_bounty_demo_task",
  "tokens_escrowed": 100,
  "contract_version": "0.1.0"
}
```

**release-if-ready**

```json
{
  "status": "SUCCESS",
  "execution_status": "COMPLETED",
  "task_hash": "0x9f8ac32d_bounty_demo_task",
  "tokens_released": 100,
  "contract_version": "0.1.0"
}
```

**Log:** `evidence/05-invoke-vault.txt`  
**Screenshots:** paste terminal outputs for `npm run 04` and `npm run 05` here.

### Why this matters for Terminal3

Shows a realistic agentic pattern (task attestation → payment/release) that stays inside the TEE, uses proper WIT/host capabilities, and avoids leaking secrets into prompt context — aligned with Terminal3’s identity + confidential compute positioning ([About](https://docs.terminal3.io/intro/about-t3)).

---

## 5. Reproduction commands

```bash
cp .env.example .env   # set T3N_API_KEY
npm install
rustup target add wasm32-wasip2
npm run 01 && npm run 02
(cd contracts/z-tenant-flight && cargo build --target wasm32-wasip2 --release)
npm run 03
(cd contracts/sealed-agent-vault && cargo build --target wasm32-wasip2 --release)
npm run 04 && npm run 05 && npm run 06
```

---

## 6. Links

- Listing: https://superteam.fun/earn/listing/ai-id  
- Claim: https://go.terminal3.io/adk-community  
- Docs Quickstart: https://docs.terminal3.io/developers/adk/get-started/quickstart  
- Product: https://terminal3.io/products/agent-developer-kit  
- Reference contract: https://github.com/Terminal-3/z-tenant-flight  

---

## Maintainer & Engineering Architecture

This repository, SDK v3 audit, and custom Rust WASM TEE contract were engineered as part of the **Terminal3 ADK Developer Onboarding & DX Audit**.

- **Lead Engineer:** [Muzamil Imam](https://muzamilimam.com)
- **Superteam Builder Profile:** [superteam.fun/earn/t/muzamil](https://superteam.fun/earn/t/muzamil)
- **Digital Agency & AI Innovation Lab:** [ShuMuz Labs](https://shumuzlabs.com)
- **Core Focus:** Autonomous Agent Architectures, TEE Smart Contracts, and Web3 Infrastructure.

> Need custom Web3, Rust WASM, or TEE agent solutions? View our portfolio at [shumuzlabs.com](https://shumuzlabs.com) or connect on [Superteam Earn](https://superteam.fun/earn/t/muzamil).
