<#
.SYNOPSIS
  Headless release train for the agent-data-tools Worker: bump pins, test, PR, CI, merge, staging proofs, guarded
  production deploy, live checks, tag (MCP Registry republish), IndexNow, and once-a-day directory registrations.

.DESCRIPTION
  Run on a branch that already holds the change, from the worktree root:
    pwsh scripts/release.ps1 -Version 1.48.0 -MessageFile notes.md [-ProofPath /weather?city=London] [-Dry] [-Resume]
  -MessageFile is the commit message and PR body (first line = title); it must end with the Co-Authored-By trailer.
  -Dry stops after the local checks. -Resume re-reads the newest run log for this version and skips the steps it
  already completed, so a partial run can continue (an existing PR or tag is detected either way).
  Every step is logged to $DataDir\runs\v<Version>-<utc>.json; wallet keys never appear anywhere.
  Payments on staging use the faucet test wallet; nothing here pays on mainnet or registers more than once a day.
#>
param(
  [Parameter(Mandatory)][string]$Version,
  [Parameter(Mandatory)][string]$MessageFile,
  # Staging proofs default to a $0.002 tool: the faucet-funded test wallet pays every proof (4 per release), and at $0.01 it ran
  # dry after a day of releases (22 Oct 2026). Pass -ProofPath to prove a changed tool's own route.
  [string]$ProofPath = '/btc-fees',
  [string]$StagingOrigin = 'https://agent-data-tools-staging.revmesh2074.workers.dev',
  [string]$Origin = 'https://agent-data-tools.revmesh2074.workers.dev',
  # The installed @agentcash/discovery entry point for the read-only discovery check. Empty: looked for by
  # FindDiscoveryDist below (21 Nov 2026: this used to be one hard-coded npx cache folder name, which is a hash that
  # changes with the package spec, so the check could silently stop running or run whatever sat in that folder).
  [string]$DiscoveryDist = '',
  # The exact agentcash CLI version for the x402scan registration, for example -AgentcashVersion 1.2.3. Empty runs the
  # newest published version, as before; give a version to run the same code on every release.
  [string]$AgentcashVersion = '',
  [string]$DataDir = "$env:LOCALAPPDATA\agent-data-tools\release",
  [switch]$Dry,
  [switch]$Resume,
  [switch]$SkipSmoke,
  # The release train (train-delta.ps1) has already run the full suite on this exact tree, and CI runs it again on the
  # PR, so a third local run only costs about four minutes.
  [switch]$SkipTests
)
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $false
if ($Version -notmatch '^\d+\.\d+\.\d+$') { throw "Version must be x.y.z" }
if ($AgentcashVersion -and $AgentcashVersion -notmatch '^\d+\.\d+\.\d+$') { throw "AgentcashVersion must be an exact version x.y.z" }
if (-not (Test-Path $MessageFile)) { throw "MessageFile not found: $MessageFile" }
$Repo = Split-Path -Parent $PSScriptRoot
Set-Location $Repo
New-Item -ItemType Directory -Force (Join-Path $DataDir 'runs') | Out-Null

# ---- run log and step runner ---------------------------------------------------------------------------------------
$runFile = Join-Path $DataDir "runs\v$Version-$((Get-Date).ToUniversalTime().ToString('yyyyMMdd-HHmmss')).json"
$state = [ordered]@{ version = $Version; startedAt = (Get-Date).ToUniversalTime().ToString('o'); steps = @() }
$done = @{}
if ($Resume) {
  $prev = Get-ChildItem (Join-Path $DataDir 'runs') -Filter "v$Version-*.json" | Sort-Object Name | Select-Object -Last 1
  if ($prev) { foreach ($s in (Get-Content $prev.FullName -Raw | ConvertFrom-Json).steps) { if ($s.ok) { $done[$s.name] = $true } }; Write-Host "Resuming from $($prev.Name); done: $($done.Keys -join ', ')" }
  else { Write-Host "No earlier run log for $Version under $DataDir\runs; starting from the first step (every step is safe to repeat)." -ForegroundColor Yellow }
}
function Save { $state | ConvertTo-Json -Depth 5 | Set-Content -Encoding utf8 $runFile }
function Step([string]$Name, [scriptblock]$Run, [string]$Expect = '', [switch]$Optional) {
  if ($done[$Name]) {
    # Carried into this run's log too, so a resume of a resume still knows what is done.
    $state.steps += [ordered]@{ name = $Name; startedAt = (Get-Date).ToUniversalTime().ToString('o'); ms = 0; exitCode = 0; ok = $true; tail = '(done in a previous run)' }; Save
    Write-Host "[skip] $Name (done in a previous run)" -ForegroundColor DarkGray; return $null
  }
  Write-Host "`n==> $Name" -ForegroundColor Cyan
  $t = Get-Date; $global:LASTEXITCODE = 0
  $out = (& $Run 2>&1 | ForEach-Object { "$_" }) -join "`n"
  $code = $LASTEXITCODE
  $ok = ($code -eq 0) -and ($Expect -eq '' -or $out -match $Expect)
  $state.steps += [ordered]@{ name = $Name; startedAt = $t.ToUniversalTime().ToString('o'); ms = [int]((Get-Date) - $t).TotalMilliseconds; exitCode = $code; ok = $ok; tail = ($out -split "`n" | Select-Object -Last 12) -join "`n" }
  Save
  if (-not $ok) {
    if ($Optional) { Write-Host "[warn] $Name failed (exit $code); continuing" -ForegroundColor Yellow; Write-Host $out; return $out }
    Write-Host $out; throw "step failed: $Name (exit $code$(if ($Expect) { ", expected /$Expect/" }))"
  }
  Write-Host (($out -split "`n" | Select-Object -Last 3) -join "`n")
  return $out
}
function RevertGenerated { git diff --ignore-cr-at-eol --quiet -- src/lib/output-validators.generated.ts; if ($LASTEXITCODE -eq 0) { git checkout -- src/lib/output-validators.generated.ts } }
function WaitFor([string]$What, [scriptblock]$Done, [int]$CapMinutes = 20) {
  $until = (Get-Date).AddMinutes($CapMinutes)
  while ((Get-Date) -lt $until) { $r = & $Done; if ($r -eq 'ok') { return }; if ($r -eq 'fail') { throw "$What failed" }; Start-Sleep 20 }
  throw "${What}: still pending after $CapMinutes minutes"
}

# Which new (untracked) files a release commit may take (21 Nov 2026, safety audit). The commit used `git add -A`, which
# publishes every file in the folder that .gitignore does not name: a key or token file left there would have gone to
# the public repository. Now: every change to a tracked file is staged, and a new file is staged only when it sits in a
# folder the repository already tracks and its name does not look like a key, token, wallet or environment file. A new
# file at the top of the folder is never taken automatically: commit it on the branch yourself before the release.
# Returns @{ add = <paths to stage>; left = <paths left out> }.
$SecretLikeFile = '(?i)(^|/)\.env|\.dev\.vars|\.(pem|key|p12|pfx|keystore|jks)$|(^|/)id_(rsa|dsa|ecdsa|ed25519)|wallet[^/]*\.json$|credentials?[^/]*\.json$|service-account[^/]*\.json$|(^|/)\.[^/]*(token|secret|wallet|credential|key)'
function SelectNewFiles([string[]]$Untracked, [string[]]$TrackedFolders) {
  $add = @(); $left = @()
  foreach ($f in $Untracked) {
    $path = "$f".Trim().Replace('\', '/')
    if (-not $path) { continue }
    $folder = ($path -split '/')[0]
    if ($path -notmatch '/' -or $TrackedFolders -cnotcontains $folder -or $path -match $SecretLikeFile) { $left += $path } else { $add += $path }
  }
  return @{ add = $add; left = $left }
}
function StageRelease {
  git add -u
  $folders = @(git ls-tree -d --name-only HEAD)
  $untracked = @(git -c core.quotepath=off ls-files --others --exclude-standard)
  $picked = SelectNewFiles $untracked $folders
  # 21 Nov 2026: a new file that cannot be staged stops the step. Before, the next git command reset the exit code and
  # the release went on without the file (a new test file left out is a check that never runs).
  foreach ($f in $picked.add) { git add -- $f; if ($LASTEXITCODE -ne 0) { throw "could not stage the new file $f" } }
  if ($picked.left.Count) {
    Write-Host "[warn] $($picked.left.Count) new file(s) were NOT added to the release commit (top-level, in a folder the repository does not track, or named like a secret). Commit the ones that belong on the branch yourself:" -ForegroundColor Yellow
    foreach ($f in $picked.left) { Write-Host "         $f" -ForegroundColor Yellow }
  }
}

# The @agentcash/discovery entry point for the optional discovery check, or $null with the reason printed. Looked for,
# in this order: the -DiscoveryDist argument, the AGENTCASH_DISCOVERY_DIST environment variable, this checkout's
# node_modules, the operator's own install beside the release data, and last the npx cache (any folder name; the
# highest version found there).
function FindDiscoveryDist {
  $tail = 'node_modules\@agentcash\discovery\dist\index.js'
  if ($DiscoveryDist) {
    if (Test-Path $DiscoveryDist) { return (Resolve-Path $DiscoveryDist).Path }
    Write-Host "[warn] discovery check skipped: -DiscoveryDist '$DiscoveryDist' does not exist" -ForegroundColor Yellow; return $null
  }
  if ($env:AGENTCASH_DISCOVERY_DIST) {
    if (Test-Path $env:AGENTCASH_DISCOVERY_DIST) { return (Resolve-Path $env:AGENTCASH_DISCOVERY_DIST).Path }
    Write-Host "[warn] discovery check skipped: AGENTCASH_DISCOVERY_DIST '$($env:AGENTCASH_DISCOVERY_DIST)' does not exist" -ForegroundColor Yellow; return $null
  }
  $looked = @((Join-Path $Repo $tail), (Join-Path $env:LOCALAPPDATA "agent-data-tools\agentcash-discovery\$tail"))
  foreach ($candidate in $looked) { if (Test-Path $candidate) { return $candidate } }
  $cache = Join-Path $env:LOCALAPPDATA 'npm-cache\_npx'
  $inCache = @(if (Test-Path $cache) { Get-ChildItem $cache -Directory | ForEach-Object { Join-Path $_.FullName $tail } | Where-Object { Test-Path $_ } | Sort-Object { try { [version](PackageVersionOf $_) } catch { [version]'0.0' } } -Descending })
  if ($inCache.Count) {
    Write-Host "[warn] discovery check uses a copy from the npx cache (not a version you installed on purpose): $($inCache[0])" -ForegroundColor Yellow
    return $inCache[0]
  }
  Write-Host "[warn] discovery check skipped: @agentcash/discovery was not found. Looked at: $(($looked + "$cache\*\$tail") -join '; '). Install an exact version (npm install --prefix `"$env:LOCALAPPDATA\agent-data-tools\agentcash-discovery`" @agentcash/discovery@<version>) or pass -DiscoveryDist." -ForegroundColor Yellow
  return $null
}
function PackageVersionOf([string]$EntryPoint) {
  try { return (Get-Content (Join-Path (Split-Path -Parent (Split-Path -Parent $EntryPoint)) 'package.json') -Raw | ConvertFrom-Json).version } catch { return 'unknown' }
}

# ---- 0. preconditions ---------------------------------------------------------------------------------------------
Step 'auth' { gh auth status 2>&1 | Select-Object -First 2; npx wrangler whoami 2>&1 | Select-String 'logged in|Account' | Select-Object -First 1 } 'Logged in|logged in'
# The staging proofs pay from .test-wallet.json in THIS worktree. pay-test.mjs would otherwise create a fresh, unfunded
# wallet here and every proof would fail with insufficient_balance; copy the funded one in, and tell pay-test to refuse
# a missing file rather than invent one.
# The funded wallet lives in the sibling checkout x402-canonical (or wherever ADT_TEST_WALLET points).
$WalletSource = if ($env:ADT_TEST_WALLET) { $env:ADT_TEST_WALLET } else { Join-Path (Split-Path (Split-Path $PSScriptRoot -Parent) -Parent) 'x402-canonical\.test-wallet.json' }
Step 'wallet' {
  if (-not (Test-Path '.test-wallet.json')) {
    if (-not (Test-Path $WalletSource)) { throw "no .test-wallet.json here and none at $WalletSource" }
    Copy-Item $WalletSource '.test-wallet.json'; "copied the funded test wallet from $WalletSource"
  } else { 'test wallet present' }
  $env:PAY_TEST_REQUIRE_WALLET = '1'
  "wallet address: $(node scripts/pay-test.mjs address)"
}
# The branch under release. A resumed run may start on a detached checkout (the train detaches onto main after the
# merge), so the branch is remembered in the run log and read back from it.
$branch = "$(git branch --show-current)".Trim()
if ($Resume -and -not $branch -and $prev) { $branch = "$((Get-Content $prev.FullName -Raw | ConvertFrom-Json).branch)".Trim() }
if (-not $branch -or $branch -eq 'main') { throw "run on a feature branch, not '$branch'" }
$state.branch = $branch; Save

# ---- 1. sync with main, bump, local checks --------------------------------------------------------------------------
# A release that merged while this branch was cut moved the same pin lines (version, tool count, contract baseline), so
# the PR would not merge. Set our pins to main's first, so the pin lines are identical and the merge is clean, then merge
# and re-bump below. Taking whole pin files from main is not safe: on 22 Oct 2026 that dropped this branch's edits to
# src/discovery.ts (category rules for new tools) because the file also carries MCP_SERVER_VERSION. Only the generated
# contract baseline may be taken from main, because update:mcp-contract rebuilds it. Any other conflict stops the run.
$Regenerated = @('scripts/mcp-contract-baseline.json', 'src/data/page-lastmod.generated.ts')
Step 'sync-main' {
  git fetch -q origin
  $mainVersion = ([regex]'"version":\s*"(\d+\.\d+\.\d+)"').Match("$(git show origin/main:server.json)").Groups[1].Value
  $mainCount = ([regex]'assert\.equal\(ENDPOINTS\.length,(\d+)\)').Match("$(git show origin/main:tests/families.test.cjs)").Groups[1].Value
  if (-not $mainVersion -or -not $mainCount) { throw "could not read main's version/count pins" }
  node scripts/bump-version.mjs $mainVersion --count $mainCount 2>&1 | Out-String | Select-Object -Last 1
  if ($LASTEXITCODE -ne 0) { throw "could not set the pins to main's $mainVersion / $mainCount" }
  if ("$(git status --porcelain)".Trim()) { git commit -q -am "Pins set to main's $mainVersion / $mainCount tools for the merge (release.ps1)" }
  git merge --no-edit origin/main 2>&1 | Out-String | Select-Object -Last 1
  $conflicts = @(git diff --name-only --diff-filter=U)
  if ($conflicts) {
    $other = $conflicts | Where-Object { $_ -notin $Regenerated }
    if ($other) { git merge --abort; throw "conflicts with origin/main: $($other -join ', ')" }
    foreach ($f in $conflicts) { git checkout --theirs -- $f; git add $f }
    git commit -q -m "Merge origin/main (generated baseline taken from main; rebuilt by release.ps1)"
    "merged origin/main; regenerated files taken from main: $($conflicts -join ', ')"
  } else { "merged origin/main ($mainVersion / $mainCount tools) cleanly" }
  $global:LASTEXITCODE = 0
}
Step 'bump' { node scripts/bump-version.mjs $Version }
# Sitemap <lastmod> from git history (needs a full clone; on failure the old dates stay and the step only warns).
Step 'page-lastmod' { node scripts/build-page-lastmod.mjs } 'page-lastmod' -Optional
# Idempotent: a restarted run finds the baseline already at this version, and the update script refuses a same-version
# update, so check first and update only when the baseline differs.
# A rerun after a source change (a fixed example, 1.54.0) finds the baseline already at this version but stale; the updater
# refuses a same-version update, so start again from main's baseline (the only file the train may take from main).
Step 'update:mcp-contract' {
  npm run check:mcp-contract 2>&1 | Out-Null
  if ($LASTEXITCODE -eq 0) { $global:LASTEXITCODE = 0; "contract baseline already matches $Version"; return }
  $out = (npm run update:mcp-contract 2>&1 | ForEach-Object { "$_" }) -join "`n"
  if ($LASTEXITCODE -ne 0 -and $out -match 'must increase beyond baseline') { git checkout origin/main -- scripts/mcp-contract-baseline.json; npm run update:mcp-contract } else { $out }
} 'contract baseline'
# The full suite starts many Miniflare workers; a file-level flake (every test green, the file red) happens about once
# in ten runs, so one rerun is allowed. A real failure fails twice.
if (-not $SkipTests) { Step 'test' { $first = (npm test 2>&1 | ForEach-Object { "$_" }); if ($LASTEXITCODE -eq 0) { $first } else { Write-Host '[retry] npm test failed once; running again' -ForegroundColor Yellow; npm test } } 'fail 0' } else { Write-Host '[skip] test (-SkipTests: the train ran the suite on this tree; CI runs it on the PR)' -ForegroundColor Yellow }
Step 'check:mcp-contract' { npm run check:mcp-contract } 'matches version'
Step 'tsc' { npx tsc --noEmit -p . }
# Every paid tool on exactly its published example, live upstreams, paywall off (about a minute). The Bazaar listing payment
# and a buyer's first call use that example, so a failing one is a listing lost (/calc/loan in 1.51.0). -SkipSmoke only when
# an outside source is down and the release does not touch that tool.
#   A real release runs it after the PR is open, while CI works (about two minutes saved); a dry run runs it here.
function SmokeExamples {
  # 21 Nov 2026: through the wrapper, which restarts the run when the local runtime ends mid-run (exit code 0xC0000409 on
  # the release machine, twice that day) and continues with the tools not yet checked. A failing example still fails.
  if (-not $SkipSmoke) { $null = Step 'smoke:examples' { node scripts/smoke-examples-supervised.mjs --retry } ' 0 fail;' } else { Write-Host '[skip] smoke:examples (-SkipSmoke)' -ForegroundColor Yellow }
  RevertGenerated
}
if ($Dry) { SmokeExamples } else { RevertGenerated }
if ($Dry) { Write-Host "`nDry run complete: pins bumped and checks green; nothing committed." -ForegroundColor Green; exit 0 }

# ---- 2. PR, CI, merge ----------------------------------------------------------------------------------------------
$title = (Get-Content $MessageFile -TotalCount 1).Trim()
$existing = gh pr list --head $branch --state all --json number,state,mergeCommit 2>$null | ConvertFrom-Json
$pr = $existing | Where-Object { $_.state -eq 'OPEN' } | Select-Object -First 1
$merged = $existing | Where-Object { $_.state -eq 'MERGED' } | Select-Object -First 1
if (-not $merged) {
  if (-not $pr) {
    Step 'commit+push' { StageRelease; if (git diff --cached --name-only) { git commit -q -F $MessageFile }; git push -q -u origin $branch; 'pushed' } 'pushed'
    $created = Step 'pr-create' { gh pr create --base main --head $branch --title $title --body-file $MessageFile } 'pull/\d+'
    $pr = [pscustomobject]@{ number = [int]([regex]::Match($created, 'pull/(\d+)').Groups[1].Value) }
  }
  Write-Host "PR #$($pr.number)"
  # Smoke runs on the pushed feature branch while CI checks the PR; a failure stops the release before the merge.
  SmokeExamples
  WaitFor "PR #$($pr.number) checks" {
    $checks = gh pr checks $pr.number --json name,bucket 2>$null | ConvertFrom-Json
    if (-not $checks) { return 'wait' }
    if ($checks | Where-Object { $_.bucket -in 'fail', 'cancel' }) { return 'fail' }
    if ($checks | Where-Object { $_.bucket -eq 'pending' }) { return 'wait' }
    'ok'
  }
  Step 'merge' { gh pr merge $pr.number --squash; 'merged' } 'merged'
}
# 16 Nov 2026: 1.206.0 was resumed with its PR already open, so commit+push was skipped and sync-main's pin edits stayed in the
# tree; this checkout then failed quietly, and the run waited 20 minutes for CI on its own local pin commit. After the merge
# nothing local is needed: drop it, detach at main, and stop if HEAD is not main.
Step 'checkout-main' { git fetch -q origin; git reset -q --hard; git checkout -q --detach origin/main; if ((git rev-parse HEAD) -ne (git rev-parse origin/main)) { throw 'could not check out origin/main after the merge' }; git rev-parse HEAD }
$sha = (git rev-parse HEAD).Trim()
# The deploy guard (scripts/deploy-production.mjs) wants a completed, successful run of mcp-contract.yml for this exact
# commit, so wait for that workflow by name: on 22 Oct 2026 a resumed run passed this wait on another workflow's run and
# the guard then refused ("No successful clean-install CI run for this exact commit").
# GitHub sometimes starts no push run for a merge commit (1.50.3 on 22 Oct waited 20 minutes for nothing); after three
# minutes without a run, start the workflow on main by hand once (workflow_dispatch runs on main's head, this commit).
$ciWaitStart = Get-Date; $script:ciDispatched = $false
WaitFor "main CI (mcp-contract.yml) for $($sha.Substring(0,7))" {
  $runs = gh run list --repo Nutshell2000/agent-data-tools --workflow mcp-contract.yml --commit $sha --json status,conclusion 2>$null | ConvertFrom-Json
  if (-not $runs) {
    if (-not $script:ciDispatched -and ((Get-Date) - $ciWaitStart).TotalMinutes -ge 3) {
      Write-Host "[retry] no CI run for $($sha.Substring(0,7)) after 3 minutes; starting mcp-contract.yml on main" -ForegroundColor Yellow
      gh workflow run mcp-contract.yml --repo Nutshell2000/agent-data-tools --ref main 2>&1 | Out-Null
      $script:ciDispatched = $true
    }
    return 'wait'
  }
  if ($runs | Where-Object { $_.status -eq 'completed' -and $_.conclusion -eq 'success' }) { return 'ok' }
  if ($runs | Where-Object { $_.status -eq 'completed' -and $_.conclusion -ne 'success' }) { return 'fail' }
  'wait'
}

# ---- 3. staging proofs ---------------------------------------------------------------------------------------------
$settled = '"success":true|settle:\s+(?!none|no )\S'
# The testnet facilitator sometimes answers one proof with a transient refusal (insufficient_balance while the wallet
# holds funds): a proof gets one retry after a short wait; two refusals abort before production.
function Proof([string]$Name, [string[]]$ProofArgs) {
  # Not `$Args`: inside the step's scriptblock that name is PowerShell's own automatic variable (empty), which ran the
  # proofs without arguments on the 1.48.1 release.
  $script:proofArgs = $ProofArgs
  # The testnet facilitator's relayer wallet gets stuck now and then ("nonce lower than the current nonce",
  # "replacement transaction underpriced" on 22 Oct 2026, both its side). Four tries over two minutes still stopped the
  # 1.62.0 and 1.63.0 trains on 24 Oct, and a resume a few minutes later settled, so wait up to about eight minutes.
  Step $Name {
    $waits = @(8, 30, 60, 120, 240)
    for ($try = 0; ; $try++) {
      $out = (node scripts/pay-test.mjs @script:proofArgs 2>&1 | ForEach-Object { "$_" })
      if (($out -join "`n") -match $settled -or $try -ge $waits.Count) { $out; break }
      Write-Host "[retry] $Name did not settle; retrying in $($waits[$try]) s" -ForegroundColor Yellow; Write-Host (($out | Select-Object -Last 3) -join "`n")
      Start-Sleep $waits[$try]
    }
  } $settled
}
Step 'staging-deploy' { npx wrangler deploy -c wrangler.staging.jsonc } 'Current Version ID'
RevertGenerated
Proof 'proof-v2' @("$StagingOrigin$ProofPath")
Proof 'proof-v1' @("$StagingOrigin$ProofPath", '--v1')
Proof 'proof-mcp' @($StagingOrigin, '--mcp', 'btc_fees')
Proof 'proof-mpp-evm' @("$StagingOrigin/btc-fees", '--mpp-evm')

# ---- 4. production -------------------------------------------------------------------------------------------------
$liveVersion = (Invoke-RestMethod "$Origin/.well-known/mcp/server-card.json" -TimeoutSec 60).serverInfo.version
if ($liveVersion -eq $Version) { Write-Host "production already runs $Version" -ForegroundColor DarkGray }
else {
  $list = (npx wrangler deployments list --name agent-data-tools-core 2>&1 | Out-String)
  $uuid = ([regex]::Matches($list, '\(100%\)\s+([0-9a-f-]{36})') | Select-Object -Last 1).Groups[1].Value
  if (-not $uuid) { throw "could not read the live deployment uuid" }
  # The guard reads GitHub's run list, which can lag the CI wait above by a minute; give it three tries.
  $deploy = Step 'deploy-production' {
    for ($try = 1; ; $try++) {
      $out = (npm run deploy:production -- --expected-version $uuid --keep-assets 2>&1 | ForEach-Object { "$_" })
      if (($out -join "`n") -notmatch 'No successful clean-install CI run' -or $try -ge 3) { $out; break }
      Write-Host "[retry] the guard does not see the CI run yet; retrying in 60 s" -ForegroundColor Yellow; Start-Sleep 60
    }
  } '"ok":true'
  RevertGenerated
  $state.productionVersion = ([regex]::Match($deploy, 'Current Version ID:\s*([0-9a-f-]{36})')).Groups[1].Value; Save
  Write-Host "production version $($state.productionVersion)"
}

# ---- 5. live checks, tag, index ------------------------------------------------------------------------------------
# Right after a deploy a few probes can hit a cold isolate and read an empty body (12 of 181 on the 1.48.4 run; all passed
# 90 s later). One retry after 30 s; a second miss fails the run.
Step 'check:live' { $first = (npm run check:live 2>&1 | ForEach-Object { "$_" }); if (($first -join "`n") -match '(\d+)/\1 ready') { $first } else { Write-Host '[retry] check:live not all ready; retrying in 30 s' -ForegroundColor Yellow; Write-Host (($first | Select-String 'FAIL|ready') -join "`n"); Start-Sleep 30; npm run check:live } } '(\d+)/\1 ready'
RevertGenerated
# Every deploy of the core retires the quotes the front holds (their fingerprint carries the version). Ask for them again
# now, most-bought tools first, so router probes are answered by the front and not by a cold core. Unpaid GETs only.
Step 'warm-quotes' { node scripts/warm-quotes.mjs $Origin } 'warm-quotes: warmed' -Optional
$discoveryEntry = FindDiscoveryDist
if ($discoveryEntry) { Write-Host "discovery check with @agentcash/discovery $(PackageVersionOf $discoveryEntry) at $discoveryEntry"; Step 'agentcash-discovery-check' { node scripts/check-agent-discovery.mjs $discoveryEntry } '"readable402":true' -Optional }
if (-not (git ls-remote --tags origin "refs/tags/v$Version")) { Step 'tag' { git tag "v$Version" origin/main; git push -q origin "v$Version"; 'tagged' } 'tagged' } else { Write-Host "tag v$Version exists" }
Step 'indexnow' { node scripts/indexnow.mjs --changed-since 'origin/main~1' } 'IndexNow' -Optional
$state.reliability = Step 'reliability' { node scripts/reliability-line.mjs $Origin } -Optional; Save

# ---- 6. directory registrations, once per UTC day -------------------------------------------------------------------
$stampFile = Join-Path $DataDir 'registrations.json'
$stamps = if (Test-Path $stampFile) { Get-Content $stampFile -Raw | ConvertFrom-Json -AsHashtable } else { @{} }
$today = (Get-Date).ToUniversalTime().ToString('yyyy-MM-dd')
function Once([string]$Registry, [scriptblock]$Run, [string]$Expect = '') {
  if ($stamps[$Registry] -eq $today) { Write-Host "[skip] $Registry registered today" -ForegroundColor DarkGray; return }
  $out = Step "register-$Registry" $Run $Expect -Optional
  if ($out -ne $null -and ($Expect -eq '' -or $out -match $Expect)) { $stamps[$Registry] = $today; $stamps | ConvertTo-Json | Set-Content -Encoding utf8 $stampFile }
}
# The stock agentcash CLI aborts after 30 s, but x402scan takes about 3 minutes to probe 570+ tools, so every
# registration from 22 to 26 Oct timed out and AgentCash search never indexed the catalog. A local copy with the
# fetch timeout raised to 15 min (DEFAULT_USER_FETCH_TIMEOUT = 9e5) is used when present.
$agentcashLong = Join-Path $env:LOCALAPPDATA 'agent-data-tools\agentcash-long\node_modules\agentcash\dist\esm\index.js'
# 21 Nov 2026 (safety audit): without a version npx downloads and runs whatever is newest on this machine, which holds
# the deploy and repository credentials. -AgentcashVersion runs one exact version; without it the call is as before.
$agentcashSpec = if ($AgentcashVersion) { "agentcash@$AgentcashVersion" } else { 'agentcash' }
if (-not (Test-Path $agentcashLong) -and -not $AgentcashVersion) { Write-Host '[warn] x402scan registration runs the newest agentcash from npm (no version given); pass -AgentcashVersion x.y.z to pin it' -ForegroundColor Yellow }
# 21 Nov 2026: the local long-timeout copy wins over -AgentcashVersion (the line below), which nothing said: an operator
# who named a version would believe that version ran. Say which copy runs; the choice itself is unchanged.
if ((Test-Path $agentcashLong) -and $AgentcashVersion) {
  $localAgentcash = try { (Get-Content (Join-Path (Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $agentcashLong))) 'package.json') -Raw | ConvertFrom-Json).version } catch { 'unknown' }
  Write-Host "[warn] -AgentcashVersion $AgentcashVersion is not used: the local long-timeout copy of agentcash (version $localAgentcash) runs the x402scan registration. Update or remove that copy to run the version you named." -ForegroundColor Yellow
}
Once 'x402scan' { if (Test-Path $agentcashLong) { node $agentcashLong register $Origin } else { npx --yes $agentcashSpec register $Origin } } '"success":\s*true'
Once 'agent402' { (Invoke-RestMethod -Method Post 'https://agent402.tools/api/index/register' -ContentType 'application/json' -Body (@{ origin = $Origin } | ConvertTo-Json) -TimeoutSec 120 | ConvertTo-Json -Compress -Depth 2) } '"listed":\s*true'
Once 'zero' { node scripts/register-zero.mjs $Origin } '-> 20\d'
Once '402index' { $dry = node scripts/register-402index.mjs --dry 2>&1 | Out-String; $dry; if ($dry -match '(\d+) to register' -and [int]$Matches[1] -gt 0) { Start-Process node -ArgumentList 'scripts/register-402index.mjs' -WorkingDirectory $Repo -WindowStyle Hidden; "started background registration of $($Matches[1]) paths" } } 'to register'

$state.finishedAt = (Get-Date).ToUniversalTime().ToString('o'); Save
Write-Host "`nRelease $Version complete. Log: $runFile" -ForegroundColor Green
