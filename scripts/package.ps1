$ErrorActionPreference='Stop'
Set-Location "$PSScriptRoot\.."
# CredRead dynamically imports win32timezone for LastWritten on existing entries.
& .venv\Scripts\python.exe -m PyInstaller --noconfirm --clean --onedir --console --name pixel-engine --specpath build --distpath src-tauri\engine-build --hidden-import win32timezone --collect-submodules winrt --collect-data tzdata backend\main.py
if ($LASTEXITCODE) { throw 'Python bundling failed' }
& .\src-tauri\engine-build\pixel-engine\pixel-engine.exe --check-vault
if ($LASTEXITCODE) { throw 'Frozen engine credential check failed' }
$engine = Join-Path (Get-Location) 'src-tauri\engine'
if (Test-Path -LiteralPath $engine) {
  if ((Resolve-Path -LiteralPath $engine).Path -ne "$((Get-Location).Path)\src-tauri\engine") { throw 'Unexpected output path' }
  Remove-Item -LiteralPath $engine -Recurse -Force
}
Rename-Item -LiteralPath "$PSScriptRoot\..\src-tauri\engine-build\pixel-engine" -NewName 'engine'
Move-Item -LiteralPath "$PSScriptRoot\..\src-tauri\engine-build\engine" -Destination $engine
$examples = New-Item -ItemType Directory -Path (Join-Path $engine 'examples') -Force
Get-ChildItem -LiteralPath "$PSScriptRoot\..\examples" -Filter '*.py' | Copy-Item -Destination $examples.FullName
Copy-Item -LiteralPath "$PSScriptRoot\..\README.md" -Destination $engine
& npm.cmd run tauri -- build
if ($LASTEXITCODE) { throw 'Desktop build failed' }
