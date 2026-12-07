<#
.SYNOPSIS
  A private PostgreSQL + PostGIS instance for local development on Windows.

.DESCRIPTION
  Uses the PostgreSQL binaries already installed on this machine to run a
  SEPARATE database instance that belongs to this project:

    - its own data folder under %LOCALAPPDATA%\jaldrishti-dev (not in the repo)
    - its own port (5433), listening on 127.0.0.1 only
    - PostGIS loaded from the official PostGIS bundle, extracted to a user
      folder (PostgreSQL 18 can load extensions from outside its install
      folder), so no administrator rights are needed

  It never connects to, reads or changes any other PostgreSQL server on the
  machine.

  This is for development only. Production should use a managed or properly
  administered PostgreSQL server with PostGIS installed; set DATABASE_URL in
  backend\.env to point at it. With Docker, `docker compose up -d db` in the
  backend folder is the simpler route (see docker-compose.yml).

.PARAMETER Action
  setup   Download PostGIS (checksum verified), create the instance and database,
          and write DATABASE_URL to backend\.env if it is not already there.
  start   Start the instance.
  stop    Stop the instance.
  status  Show whether it is running.
#>
param([ValidateSet('setup', 'start', 'stop', 'status')][string]$Action = 'status')

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

$PgMajor = '18'
$Root = Join-Path $env:LOCALAPPDATA 'jaldrishti-dev'
$PgBin = "C:\Program Files\PostgreSQL\$PgMajor\bin"
if (-not (Test-Path "$PgBin\pg_ctl.exe")) {
  $LocalPgBin = Join-Path $Root 'pgsql\bin'
  if (Test-Path "$LocalPgBin\pg_ctl.exe") { $PgBin = $LocalPgBin }
}
$Data = Join-Path $Root 'pgdata'
$Log = Join-Path $Root 'postgres.log'
$Port = 5433
$DbUser = 'jaldrishti'
$DbName = 'jaldrishti'
$BundleName = 'postgis-bundle-pg18-3.7.0x64'
$BundleUrl = "https://download.osgeo.org/postgis/windows/pg18/$BundleName.zip"
$Bundle = Join-Path $Root "postgis\$BundleName"
$EnvFile = Join-Path (Split-Path $PSScriptRoot -Parent) '.env'

if (-not (Test-Path "$PgBin\pg_ctl.exe")) { throw "PostgreSQL $PgMajor was not found at $PgBin." }

function Set-PostgisEnvironment {
  # PostGIS needs its companion libraries (GEOS, PROJ, GDAL) and their data files.
  $env:PATH = "$Bundle\bin;$env:PATH"
  $env:PROJ_DATA = "$Bundle\share\contrib\postgis-3.7\proj"
  $env:PROJ_LIB = $env:PROJ_DATA
  $env:GDAL_DATA = "$Bundle\gdal-data"
}

function Test-Running {
  & "$PgBin\pg_ctl.exe" status -D $Data *> $null
  return $LASTEXITCODE -eq 0
}

function Start-Instance {
  if (Test-Running) { "Already running on port $Port."; return }
  Set-PostgisEnvironment
  # Launched as a detached process: the server must not inherit this script's
  # output handles, or the script would never return.
  $start = Start-Process -FilePath "$PgBin\pg_ctl.exe" -WindowStyle Hidden -PassThru `
    -ArgumentList 'start', '-D', "`"$Data`"", '-l', "`"$Log`"", '-w', '-t', '60'
  $start.WaitForExit()
  if (-not (Test-Running)) { throw "The database did not start. See $Log" }
  "Started on 127.0.0.1:$Port."
}

switch ($Action) {
  'status' {
    if (-not (Test-Path $Data)) { 'Not set up. Run: .\scripts\dev_database.ps1 setup'; break }
    if (Test-Running) { "Running on 127.0.0.1:$Port (data in $Data)." } else { 'Stopped.' }
  }

  'start' {
    if (-not (Test-Path $Data)) { throw 'Not set up. Run: .\scripts\dev_database.ps1 setup' }
    Start-Instance
  }

  'stop' {
    if (Test-Running) { & "$PgBin\pg_ctl.exe" stop -D $Data -m fast -w | Out-Null; 'Stopped.' } else { 'Not running.' }
  }

  'setup' {
    New-Item -ItemType Directory -Force (Join-Path $Root 'download') | Out-Null

    # 1. PostGIS, from the PostGIS project's own download site, verified against its published checksum.
    if (-not (Test-Path "$Bundle\share\extension\postgis.control")) {
      $zip = Join-Path $Root "download\$BundleName.zip"
      if (-not (Test-Path $zip)) { Invoke-WebRequest $BundleUrl -OutFile $zip -UseBasicParsing -UserAgent 'Mozilla/5.0' }
      $published = (Invoke-WebRequest "$BundleUrl.md5" -UseBasicParsing -UserAgent 'Mozilla/5.0').Content
      if ($published -is [byte[]]) { $published = [Text.Encoding]::ASCII.GetString($published) }
      $expected = $published.Trim().Split()[0].ToLower()
      $actual = (Get-FileHash $zip -Algorithm MD5).Hash.ToLower()
      if ($expected -ne $actual) { throw "Checksum mismatch for $zip. Delete it and run setup again." }
      Expand-Archive $zip -DestinationPath (Join-Path $Root 'postgis') -Force
      'PostGIS downloaded and verified.'
    }

    # 2. The instance, with a generated password that is only ever written to backend\.env.
    $created = $false
    if (-not (Test-Path (Join-Path $Data 'PG_VERSION'))) {
      $bytes = New-Object byte[] 24
      [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
      $password = [Convert]::ToBase64String($bytes).Replace('+', 'A').Replace('/', 'b').Replace('=', '')
      $pwFile = Join-Path $Root 'pw.tmp'
      [IO.File]::WriteAllText($pwFile, $password)
      try {
        & "$PgBin\initdb.exe" -D $Data -U $DbUser --pwfile=$pwFile --auth=scram-sha-256 --encoding=UTF8 --locale=C | Out-Null
        if ($LASTEXITCODE -ne 0) { throw 'initdb failed.' }
      } finally { Remove-Item $pwFile -Force -ErrorAction SilentlyContinue }

      $extensionPath = ($Bundle -replace '\\', '/')
      Add-Content (Join-Path $Data 'postgresql.conf') @"

# --- JalDrishti development instance ---
port = $Port
listen_addresses = '127.0.0.1'
extension_control_path = '$extensionPath/share;`$system'
dynamic_library_path = '$extensionPath/lib;`$libdir'
"@
      $created = $true
      'Database instance created.'
    }

    Start-Instance

    # 3. The database and the PostGIS extension.
    if ($created) {
      $env:PGPASSWORD = $password
      try {
        & "$PgBin\createdb.exe" -h 127.0.0.1 -p $Port -U $DbUser $DbName
        & "$PgBin\createdb.exe" -h 127.0.0.1 -p $Port -U $DbUser "${DbName}_test"
        foreach ($database in $DbName, "${DbName}_test") {
          & "$PgBin\psql.exe" -h 127.0.0.1 -p $Port -U $DbUser -d $database -v ON_ERROR_STOP=1 -qc 'CREATE EXTENSION IF NOT EXISTS postgis' | Out-Null
          if ($LASTEXITCODE -ne 0) { throw "Could not enable PostGIS in $database." }
        }
        & "$PgBin\psql.exe" -h 127.0.0.1 -p $Port -U $DbUser -d $DbName -Atc 'SELECT postgis_full_version()'
      } finally { Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue }

      # 4. Connection settings for the backend. Never printed; .env is ignored by git.
      $lines = @(
        "DATABASE_URL=postgresql+psycopg://${DbUser}:${password}@127.0.0.1:${Port}/${DbName}"
        "TEST_DATABASE_URL=postgresql+psycopg://${DbUser}:${password}@127.0.0.1:${Port}/${DbName}_test"
      )
      $existing = if (Test-Path $EnvFile) { Get-Content $EnvFile | Where-Object { $_ -notmatch '^(TEST_)?DATABASE_URL=' } } else { @() }
      [IO.File]::WriteAllLines($EnvFile, [string[]](@($existing) + $lines))
      "Connection settings written to $EnvFile"
    }
    'Ready.'
  }
}
