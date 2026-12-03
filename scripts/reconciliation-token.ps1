param(
  [Parameter(Mandatory = $true)]
  [ValidateSet('get-or-create')]
  [string]$Mode
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

$directory = Join-Path $env:LOCALAPPDATA 'AgentDataTools'
$path = Join-Path $directory 'credit-reconciliation-token.dpapi'
[System.IO.Directory]::CreateDirectory($directory) | Out-Null

$random = [byte[]]::new(32)
$secure = $null
$pointer = [IntPtr]::Zero
try {
  if ([System.IO.File]::Exists($path)) {
    $encrypted = [System.IO.File]::ReadAllText($path)
    $secure = ConvertTo-SecureString -String $encrypted
  } else {
    [System.Security.Cryptography.RandomNumberGenerator]::Fill($random)
    $token = [Convert]::ToBase64String($random).TrimEnd('=').Replace('+', '-').Replace('/', '_')
    $secure = ConvertTo-SecureString -String $token -AsPlainText -Force
    $encrypted = ConvertFrom-SecureString -SecureString $secure
    $stream = [System.IO.File]::Open($path, [System.IO.FileMode]::CreateNew, [System.IO.FileAccess]::Write, [System.IO.FileShare]::None)
    try {
      $bytes = [System.Text.Encoding]::UTF8.GetBytes($encrypted)
      $stream.Write($bytes, 0, $bytes.Length)
      $stream.Flush($true)
      [Array]::Clear($bytes, 0, $bytes.Length)
    } finally {
      $stream.Dispose()
    }
  }

  $pointer = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
  [System.Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
} finally {
  if ($pointer -ne [IntPtr]::Zero) {
    [System.Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
  }
  if ($secure) {
    $secure.Dispose()
  }
  [System.Security.Cryptography.CryptographicOperations]::ZeroMemory($random)
}
