//! Sealed Agent Vault — TEE contract that stores agent task state in tenant KV
//! and releases escrowed token counts only when the expected task hash matches.
#![warn(clippy::style)]
#![cfg_attr(not(target_arch = "wasm32"), allow(dead_code))]

extern crate alloc;

use alloc::format;
use alloc::string::{String, ToString};
use alloc::vec::Vec;

use serde::{Deserialize, Serialize};

pub const CONTRACT_VERSION: &str = "0.1.0";
const STATE_KEY: &[u8] = b"vault_state";

wit_bindgen::generate!({
    world: "sealed-agent-vault",
    path: "wit",
    additional_derives: [
        serde::Deserialize,
        serde::Serialize,
    ],
    generate_all,
});

#[derive(Serialize, Deserialize, Debug, Clone)]
struct VaultState {
    agent_did: String,
    task_hash: String,
    tokens_escrowed: u64,
    execution_status: String,
}

#[derive(Deserialize, Debug)]
struct InitInput {
    agent_did: String,
    task_hash: String,
    tokens_escrowed: u64,
}

#[derive(Deserialize, Debug)]
struct ReleaseInput {
    expected_task_hash: String,
    #[serde(default)]
    mark_completed: bool,
}

struct Component;

fn map_name(tail: &str) -> Result<String, String> {
    use crate::host::tenant::tenant_context;
    let tid = tenant_context::tenant_did();
    Ok(format!("z:{}:{}", hex::encode(&tid), tail))
}

fn init_vault_inner(input: &[u8]) -> Result<Vec<u8>, String> {
    use crate::host::interfaces::{kv_store, logging};

    let req: InitInput =
        serde_json::from_slice(input).map_err(|e| format!("init-vault: bad json: {e}"))?;
    if req.task_hash.is_empty() {
        return Err("init-vault: task_hash required".into());
    }

    let state = VaultState {
        agent_did: req.agent_did,
        task_hash: req.task_hash,
        tokens_escrowed: req.tokens_escrowed,
        execution_status: "PENDING".into(),
    };

    let map = map_name("agent-state")?;
    let bytes = serde_json::to_vec(&state).map_err(|e| e.to_string())?;
    kv_store::put(&map, STATE_KEY, &bytes).map_err(|e| format!("kv put: {e}"))?;
    let _ = logging::info("sealed-agent-vault: state written");

    let out = serde_json::json!({
        "status": "SUCCESS",
        "agent_did": state.agent_did,
        "task_hash": state.task_hash,
        "tokens_escrowed": state.tokens_escrowed,
        "execution_status": state.execution_status,
        "contract_version": CONTRACT_VERSION,
    });
    serde_json::to_vec(&out).map_err(|e| e.to_string())
}

fn release_if_ready_inner(input: &[u8]) -> Result<Vec<u8>, String> {
    use crate::host::interfaces::{kv_store, logging};

    let req: ReleaseInput =
        serde_json::from_slice(input).map_err(|e| format!("release-if-ready: bad json: {e}"))?;

    let map = map_name("agent-state")?;
    let bytes = kv_store::get(&map, STATE_KEY)
        .map_err(|e| format!("kv get: {e}"))?
        .ok_or("vault_state not found — call init-vault first")?;

    let mut state: VaultState =
        serde_json::from_slice(&bytes).map_err(|e| format!("corrupt vault state: {e}"))?;

    if state.task_hash != req.expected_task_hash {
        return Err(format!(
            "task hash mismatch: expected {}, sealed {}",
            req.expected_task_hash, state.task_hash
        ));
    }

    let tokens_released = state.tokens_escrowed;
    if req.mark_completed {
        state.execution_status = "COMPLETED".into();
        let updated = serde_json::to_vec(&state).map_err(|e| e.to_string())?;
        kv_store::put(&map, STATE_KEY, &updated).map_err(|e| format!("kv put: {e}"))?;
    }

    let _ = logging::info("sealed-agent-vault: release authorized");

    let out = serde_json::json!({
        "status": "SUCCESS",
        "tokens_released": tokens_released,
        "execution_status": state.execution_status,
        "task_hash": state.task_hash,
        "agent_did": state.agent_did,
        "contract_version": CONTRACT_VERSION,
    });
    serde_json::to_vec(&out).map_err(|e| e.to_string())
}

#[cfg(target_arch = "wasm32")]
impl exports::z::sealed_agent_vault::contracts::Guest for Component {
    fn init_vault(
        req: exports::z::sealed_agent_vault::contracts::GenericInput,
    ) -> Result<Vec<u8>, String> {
        let input = req.input.ok_or("init-vault: missing input")?;
        init_vault_inner(&input)
    }

    fn release_if_ready(
        req: exports::z::sealed_agent_vault::contracts::GenericInput,
    ) -> Result<Vec<u8>, String> {
        let input = req.input.ok_or("release-if-ready: missing input")?;
        release_if_ready_inner(&input)
    }
}

#[cfg(target_arch = "wasm32")]
export!(Component);

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_init() {
        let raw = br#"{"agent_did":"did:t3n:abc","task_hash":"0x1","tokens_escrowed":10}"#;
        let v: InitInput = serde_json::from_slice(raw).unwrap();
        assert_eq!(v.tokens_escrowed, 10);
    }
}
