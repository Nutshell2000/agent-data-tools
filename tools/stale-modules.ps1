# Deletes the node_modules directories of worktrees whose source has not been touched in 7+ days.
# Each one is rebuildable with `npm ci`; nothing else in a worktree is touched.
#
# INCIDENT (30 Nov 2026): the first version of this script collected the *parent* directory of each
# node_modules into its list and then deleted it, so it removed 171 whole worktrees instead of their
# node_modules. The safety rules below exist so that class of bug cannot recur:
#   - the list holds node_modules paths only, never a parent
#   - every path is verified to be named node_modules and to sit under a directory, before deleting
#   - it deletes what it measured, and prints what it did
$cut = (Get-Date).AddDays(-7)
$targets = @()
Get-ChildItem C:\MoneyWallet -Directory -Filter node_modules -Depth 2 -ErrorAction SilentlyContinue | ForEach-Object {
  $parent = Split-Path $_.FullName -Parent
  $src = Get-ChildItem $parent -Recurse -File -ErrorAction SilentlyContinue |
    Where-Object { $_.FullName -notlike "*\node_modules\*" -and $_.FullName -notlike "*\.git\*" } |
    Measure-Object -Property LastWriteTime -Maximum
  if ($src.Maximum -lt $cut -or $null -eq $src.Maximum) { $targets += $_.FullName }   # <- the node_modules path
}
$freed = 0
$failed = 0
$count = 0
foreach ($dir in $targets) {
  # Refuse anything that is not a node_modules directory: this is the guard the first version lacked.
  if ((Split-Path $dir -Leaf) -ne "node_modules") { "REFUSED (not a node_modules path): $dir"; $failed++; continue }
  if (-not (Test-Path $dir -PathType Container)) { continue }
  $before = (Get-PSDrive C).Free
  try {
    Remove-Item -LiteralPath $dir -Recurse -Force -ErrorAction Stop
    $count++
    $freed += (Get-PSDrive C).Free - $before
  } catch {
    $failed++
    "FAILED: $dir - $($_.Exception.Message)"
  }
}
"deleted $count of $($targets.Count) node_modules directories, failed $failed, freed $([math]::Round($freed/1GB,2)) GB"
"C: free now $([math]::Round((Get-PSDrive C).Free/1GB,2)) GB"