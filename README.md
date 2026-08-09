# Terminal3 ADK Rust WASM TEE Bounty

**Terminal3 ADK testnet integration**, `@terminal3/t3n-sdk` **v3 DX bug audit**, and a custom **WIT Rust WASM** sealed agent vault on the T3N TEE runtime. Engineered by [ShuMuz Labs](https://shumuzlabs.com) / [Muzamil Imam](https://muzamilimam.com) for the [Superteam Earn listing](https://superteam.fun/earn/listing/ai-id) (LOL ventures / Terminal3).

## What is this Terminal3 ADK repository?

This repository is a complete, reproducible Terminal3 Agent Developer Kit (ADK) onboarding package: SSO claim → handshake/authenticate → `TenantClient` → register the official `z-tenant-flight` WASM component → deploy and invoke a custom `sealed-agent-vault` WIT contract (`wasm32-wasip2`) with real TEE execution proofs and a documented SDK v3 developer-experience audit.

## Results (this run)

| Step | Status | Evidence |
|------|--------|----------|
| SSO claim + API key | Done | Screenshot (Google Doc) |
| Quickstart auth | OK | [`evidence/01-quickstart.txt`](evidence/01-quickstart.txt) |
| TenantClient ready | OK | [`evidence/02-tenant-ready.txt`](evidence/02-tenant-ready.txt) |
| Register `z-tenant-flight` | OK · contract_id **570** | [`evidence/03-register-flight.txt`](evidence/03-register-flight.txt) |
| Register + maps `sealed-vault` | OK · contract_id **571** | [`evidence/04-register-vault.txt`](evidence/04-register-vault.txt) |
| Invoke vault `init` + `release` | OK | [`evidence/05-invoke-vault.txt`](evidence/05-invoke-vault.txt) |
| DX / bug audit | OK | [`evidence/06-dx-audit.txt`](evidence/06-dx-audit.txt) |

**Authenticated DID:** `did:t3n:f3a4c642955d4a144cc04917a0c80f7391428844`  
**Node:** `https://cn-api.sg.testnet.t3n.terminal3.io`  
**SDK:** `@terminal3/t3n-sdk@3.17.0` · Node `v24.11.1` · Windows

## Terminal3 ADK testnet architecture and WIT specification

T3N TEE contracts are Rust crates compiled to **WASM components** (`wasm32-wasip2`) that export a `contracts` WIT interface and import host capabilities such as `tenant-context`, `logging`, and `kv-store`. Registration uses `tenant.contracts.register({ tail, version, wasm })`; private maps use `z:<tid>:<tail>` names with explicit readers/writers ACLs. This repo follows the official [Quickstart](https://docs.terminal3.io/developers/adk/get-started/quickstart) and [write-contract](https://docs.terminal3.io/developers/adk/get-started/walkthrough/write-contract) docs — not ad-hoc `extern "C"` modules.

## Developer experience (DX) and SDK v3 bug audit

Against `@terminal3/t3n-sdk@3.17.0` we reproduced docs/API drift (`tenant.me` vs `tenant.tenant.me`), missing `package.json` exports (`ERR_PACKAGE_PATH_NOT_EXPORTED`), and heavy SDK obfuscation that hurts stack traces. Community `unsafe_trust_server` handshake failures were **not** reproduced on v3.17.0 in this environment. Full notes: [`evidence/06-dx-audit.txt`](evidence/06-dx-audit.txt) and [`SUBMISSION.md`](SUBMISSION.md).

## Custom sealed agent vault (`wasm32-wasip2`)

The bonus contract stores agent task state in `z:<tid>:agent-state` inside the TEE and releases escrowed token counts only when `expected_task_hash` matches. Exports: `init-vault`, `release-if-ready`. Source: [`contracts/sealed-agent-vault/`](contracts/sealed-agent-vault/). Verified invoke: **100 tokens released**, status `COMPLETED`.

## How do I reproduce the TEE contract registration?

### Prerequisites

- Node.js **20+** (20/22/24 recommended)
- Rust + `wasm32-wasip2` target
- T3N API key from [go.terminal3.io/adk-community](https://go.terminal3.io/adk-community) (shown once)

```bash
rustup target add wasm32-wasip2
cp .env.example .env   # paste T3N_API_KEY — never commit .env
npm install
```

### Run

```bash
npm run 01   # handshake → authenticate
npm run 02   # TenantClient (tenant.tenant.me)

cd contracts/z-tenant-flight && cargo build --target wasm32-wasip2 --release && cd ../..
npm run 03   # register flight → contract_id 570 (first run)

cd contracts/sealed-agent-vault && cargo build --target wasm32-wasip2 --release && cd ../..
npm run 04   # register vault + maps → contract_id 571 (first run)
npm run 05   # init-vault + release-if-ready
npm run 06   # DX audit harness
```

## Project layout

```
scripts/                      # TypeScript runners (01–06)
contracts/z-tenant-flight/    # Official reference WIT contract (baseline)
contracts/sealed-agent-vault/ # Bonus custom WIT vault (kv-store only)
evidence/                     # Redacted run logs (no API keys)
SUBMISSION.md                 # Copy into your public Google Doc
llms.txt                      # Curated map for AI/agent ingestion
```

## FAQ

### Which SDK version should I use for this bounty?

Use `@terminal3/t3n-sdk` **v3** (this repo pins `3.17.0`). Sponsor Ian Chong asked builders to prefer SDK v3 while a handshake fix was rolling out.

### Why does `tenant.me()` fail?

On SDK 3.17.0 the method is `tenant.tenant.me()`. Calling `tenant.me()` throws `TypeError: tenant.me is not a function` even though older docs show the shorter form.

### Do sandbox and testnet use different nodes?

In this run both `setEnvironment("sandbox")` and `setEnvironment("testnet")` resolved to `https://cn-api.sg.testnet.t3n.terminal3.io`. Prefer the environment that matches your claim page; keep `baseUrl: getNodeUrl()` on `TenantClient`.

### Are API keys in this repository?

No. Keys live only in a gitignored `.env`. Evidence files contain DID and contract IDs, never private keys.

### Is the flight Duffel book flow required to pass?

Build + register of `z-tenant-flight` satisfies the baseline Rust walkthrough. Full Duffel invoke needs agent/user keys and egress grants. End-to-end TEE execute is proven on the custom sealed vault instead.

### What WASM target do TEE contracts use?

Official ADK contracts use `wasm32-wasip2` WIT components (`crate-type = ["cdylib", "lib"]`), not bare `wasm32-unknown-unknown` `extern "C"` modules.

## Docs and listing

- [Superteam bounty](https://superteam.fun/earn/listing/ai-id)
- [Claim credits / Agent Developer Kit](https://terminal3.io/products/agent-developer-kit)
- [ADK Quickstart](https://docs.terminal3.io/developers/adk/get-started/quickstart)
- [Reference flight contract](https://github.com/Terminal-3/z-tenant-flight)
- Submission draft (Google Doc source): [`SUBMISSION.md`](SUBMISSION.md)

---

## Maintainer & Engineering Architecture

This repository, SDK v3 audit, and custom Rust WASM TEE contract were engineered as part of the **Terminal3 ADK Developer Onboarding & DX Audit**.

- **Lead Engineer:** [Muzamil Imam](https://muzamilimam.com)
- **Superteam Builder Profile:** [superteam.fun/earn/t/muzamil](https://superteam.fun/earn/t/muzamil)
- **Digital Agency & AI Innovation Lab:** [ShuMuz Labs](https://shumuzlabs.com)
- **Core Focus:** Autonomous Agent Architectures, TEE Smart Contracts, and Web3 Infrastructure.

> Need custom Web3, Rust WASM, or TEE agent solutions? View our portfolio at [shumuzlabs.com](https://shumuzlabs.com) or connect on [Superteam Earn](https://superteam.fun/earn/t/muzamil).
