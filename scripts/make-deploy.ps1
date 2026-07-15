$ErrorActionPreference = 'Stop'

$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$stage = Join-Path $root '.deploy-staging'
$archive = Join-Path $root 'kanthub-deploy.tar.gz'

function Remove-DeployPath($path) {
  if (-not (Test-Path -LiteralPath $path)) {
    return
  }
  $resolved = (Resolve-Path -LiteralPath $path).Path
  if (-not $resolved.StartsWith($root, [StringComparison]::OrdinalIgnoreCase)) {
    throw "Refusing to remove path outside project: $resolved"
  }
  Remove-Item -LiteralPath $resolved -Recurse -Force
}

Remove-DeployPath $stage
if (Test-Path -LiteralPath $archive) {
  Remove-Item -LiteralPath $archive -Force
}

New-Item -ItemType Directory -Path $stage | Out-Null

$items = @(
  '.env.example',
  'Caddyfile',
  'DEPLOY.md',
  'deploy',
  'index.html',
  'package-lock.json',
  'package.json',
  'public',
  'scripts',
  'server',
  'src',
  'tsconfig.json',
  'tsconfig.node.json',
  'tsconfig.server.json',
  'vite.config.ts',
  'vitest.config.ts',
  'vitest.server.config.ts'
)

foreach ($item in $items) {
  $source = Join-Path $root $item
  if (Test-Path -LiteralPath $source) {
    Copy-Item -LiteralPath $source -Destination $stage -Recurse -Force
  }
}

tar -czf $archive -C $stage .
Remove-DeployPath $stage

$sizeMb = [Math]::Round((Get-Item -LiteralPath $archive).Length / 1MB, 2)
Write-Host "Created $archive ($sizeMb MB)"
