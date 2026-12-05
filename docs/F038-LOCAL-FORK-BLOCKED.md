# LOCAL FORK - F-038 environment blocked (3 December 2026)

Status: STOPPED, not a completed rehearsal. Safe code: `F038_PUBLIC_READ_PREFLIGHT_BLOCKED`. Stage: `environment.public_rpc_preflight`; fixture: not started.

Anvil native `--version` ran and reported 1.7.1, commit `4072e48705af9d93e3c0f6e29e93b5e9a40caed8`. The owner-supplied SHA-256 values of Anvil, package.json and package-lock.json all match. No package files were modified. Anvil binding/fork startup has not been demonstrated in this sandbox.

A read-only preflight using the existing `approvedRpc` was attempted against `https://rpc-test.qday.info`, with broadcasting disabled, at most two attempts, 8-second attempt timeouts and an 18-second per-read deadline. The first logical read, `eth_chainId`, failed without a successful response. No chain ID or pinned header was verified in this attempt. This does not establish a QDay outage or a particular DNS cause.

Requested fork pin: block **4161683** (`0x3f8093`). A fresh canonical block hash was not obtained, so it is not claimed as verified today. All evidence remains LOCAL FORK and public benchmark results remain null.

| Fixture | Status | Local gas used |
| --- | --- | --- |
| S01/A | Not run | null |
| S01/B | Not run | null |
| S01/C | Not run | null |
| S03/A | Not run | null |
| S03/B | Not run | null |
| S03/C | Not run | null |

The full, pre-broadcast interruption/resume and post-broadcast interruption/resume rehearsals were NOT run. No throwaway accounts were generated, no keystore was opened, and no impersonation, funding, signature, broadcast, deployment or transfer occurred locally or publicly. AUD 0 additional spending; no commit, install or publication. The latest contract/Node/fork suites were not rerun because the explicit environment stop condition was reached.

F-037 and F-039 finding details were not present in the workspace's review notes. They were requested from the owner; their correction is not claimed here. The existing tier host builds `approvedRpc` for the public endpoint and has no reviewed local-fork CLI mode. **Do not run `run-tier.mjs` as a fork rehearsal:** starting Anvil does not redirect that host. A guarded loopback transport, rehearsal-only account custody and interruption harness still require implementation/review once the environment and exact findings are available.

## Commands actually executed

- `Get-FileHash` for the owner-installed package manifests and Anvil executable.
- `anvil.exe --version`.
- Node read-only preflight: `approvedRpc({publicRpcApproved:true,broadcastApproved:false,retryPolicy:{attempts:2,timeoutMs:8000,deadlineMs:18000,backoffMs:200}})`, then `eth_chainId`, followed conditionally by `eth_getBlockByNumber(["0x3f8093",false])`. The conditional header read was not reached.
- `anvil.exe --help`, to check the diagnostic launch flags below. This version supports `--quiet`, not `--silent`.

The original failure is retained at `docs/evidence/f038-environment-20261203.json`; it is not overwritten by this report.

## Owner-run diagnostics and fork startup only

These commands have been checked against the installed Anvil help and reviewed here for their scope. They have **not** been executed in a working owner terminal or independently reviewed as a full rehearsal harness. They do not run the tier host, sign or fund an account. Do not substitute a public execution command.

Terminal 1, normal owner PowerShell:

```powershell
& {
    $ErrorActionPreference = 'Stop'
    $safePayRoot = 'C:\Users\<user>\Documents\Codex\2026-11-26\new-chat-2'
    Set-Location -LiteralPath $safePayRoot
    $safePayAnvil = Join-Path $safePayRoot 'tools\toolchain\node_modules\@foundry-rs\anvil-win32-amd64\bin\anvil.exe'
    $safePayExpected = @{
        'tools\toolchain\package-lock.json' = '1b9b0a919fce13265c77c79822c3666907f114d8f3159cc762ea7fb1896113d3'
        'tools\toolchain\package.json' = 'fc24e3f7005872a75e29519eaa9de1883e7dc6c4eba62bca40ae96e497e8699f'
        'tools\toolchain\node_modules\@foundry-rs\anvil-win32-amd64\bin\anvil.exe' = '5c2217d266135a6fbe5faaccccb1e9eb2ddc1d06f8aabeef5fdb16d9846e4880'
    }
    foreach ($safePayRelative in $safePayExpected.Keys) {
        $safePayActual = (Get-FileHash -LiteralPath (Join-Path $safePayRoot $safePayRelative) -Algorithm SHA256).Hash.ToLowerInvariant()
        if ($safePayActual -ne $safePayExpected[$safePayRelative]) { throw 'SafePay toolchain hash mismatch; stop.' }
    }
    & $safePayAnvil --version
    if ($LASTEXITCODE -ne 0) { throw 'Anvil version check failed; stop.' }
    $safePayUpstream = 'https://rpc-test.qday.info'
    $safePayChain = Invoke-RestMethod -Uri $safePayUpstream -Method Post -ContentType 'application/json' -Body '{"jsonrpc":"2.0","id":1,"method":"eth_chainId","params":[]}' -TimeoutSec 20
    if ($safePayChain.error -or $safePayChain.result -ne '0xabe5') { throw 'Wrong or unreadable upstream chain; stop.' }
    $safePayPin = Invoke-RestMethod -Uri $safePayUpstream -Method Post -ContentType 'application/json' -Body '{"jsonrpc":"2.0","id":2,"method":"eth_getBlockByNumber","params":["0x3f8093",false]}' -TimeoutSec 20
    if ($safePayPin.error -or $safePayPin.result.number -ne '0x3f8093' -or $safePayPin.result.hash -notmatch '^0x[0-9a-fA-F]{64}$') { throw 'Pinned header unavailable; stop.' }
    [pscustomobject]@{ label='LOCAL FORK'; upstreamChain=$safePayChain.result; pinnedBlock=$safePayPin.result.number; pinnedHash=$safePayPin.result.hash } | ConvertTo-Json -Compress
    & $safePayAnvil --host 127.0.0.1 --port 18545 --chain-id 44005 --fork-url $safePayUpstream --fork-block-number 4161683 --block-time 1 --accounts 0 --no-storage-caching --retries 1 --timeout 15000 --quiet
    if ($LASTEXITCODE -ne 0) { throw 'Anvil fork startup failed; retain the error and stop.' }
}
```

This remains in the foreground until Ctrl+C. It binds only 127.0.0.1, forks the fixed block and mines at one-second intervals. `--accounts 0` disables generated dev accounts and `--quiet` avoids startup/account logging. No persistent fork cache is requested. No private-key or mnemonic flag is supplied. Do not add `--config-out`, traces, a public bind address or a private key. The upstream is only Anvil's fork state source; no transaction-sending command is included.

Terminal 2, once Anvil is running, read-only local check:

```powershell
& {
    $ErrorActionPreference = 'Stop'
    $safePayLocal = 'http://127.0.0.1:18545'
    $safePayLocalChain = Invoke-RestMethod -Uri $safePayLocal -Method Post -ContentType 'application/json' -Body '{"jsonrpc":"2.0","id":3,"method":"eth_chainId","params":[]}' -TimeoutSec 10
    $safePayLocalPin = Invoke-RestMethod -Uri $safePayLocal -Method Post -ContentType 'application/json' -Body '{"jsonrpc":"2.0","id":4,"method":"eth_getBlockByNumber","params":["0x3f8093",false]}' -TimeoutSec 10
    if ($safePayLocalChain.error -or $safePayLocalChain.result -ne '0xabe5' -or $safePayLocalPin.error -or $safePayLocalPin.result.number -ne '0x3f8093' -or $safePayLocalPin.result.hash -notmatch '^0x[0-9a-fA-F]{64}$') { throw 'Local fork identity check failed; stop.' }
    [pscustomobject]@{ label='LOCAL FORK'; localChain=$safePayLocalChain.result; pinnedBlock=$safePayLocalPin.result.number; pinnedHash=$safePayLocalPin.result.hash } | ConvertTo-Json -Compress
}
```

The two pinned hashes must match. Send only the safe JSON outputs or the error code. Do not send secrets, account passwords, keys or signed transaction bytes. Stop the fork with Ctrl+C after collecting the diagnostics. A successful identity check would unblock environment review; it is not evidence that any tier or resume path works and does not authorise public signing or transfers.
