# Hydrogen machine setup, the part that needs admin rights. Safe to run again.
#   Dev Drive on G:, startup task that reattaches it, 7-Zip,
#   Visual Studio 2026 Community, Windows SDK debugging tools.
# Used instead of Helium's devutils\setup.ps1, which also changes global Git settings.
#Requires -RunAsAdministrator

$ErrorActionPreference = 'Stop'
$vhd = 'G:\devdrive.vhdx'
$maxMB = 200GB / 1MB

# Same list as helium-windows .config\helium.vsconfig at tag 0.22.5.1.
$components = @(
    'Microsoft.VisualStudio.Workload.NativeDesktop'
    'Microsoft.VisualStudio.Component.VC.Tools.x86.x64'
    'Microsoft.VisualStudio.Component.VC.ATL'
    'Microsoft.VisualStudio.Component.VC.ATLMFC'
    'Microsoft.VisualStudio.Component.Windows11SDK.28000'
)

function Install-Package($id, [string[]]$extra = @()) {
    winget install -e --id $id --source winget --accept-package-agreements `
        --accept-source-agreements --disable-interactivity @extra
    if ($LASTEXITCODE -ne 0) { throw "winget install $id failed with exit code $LASTEXITCODE" }
}

function Find-VisualStudio {
    $vswhere = "${env:ProgramFiles(x86)}\Microsoft Visual Studio\Installer\vswhere.exe"
    if (Test-Path $vswhere) {
        & $vswhere -latest -products * -version '[18.0,19.0)' -requires $components -property installationPath
    }
}

Start-Transcript "$PSScriptRoot\setup-machine.log" -Force | Out-Null
try {
    Write-Host '==> Dev Drive'
    if (-not (Test-Path $vhd)) {
        "create vdisk file=`"$vhd`" maximum=$maxMB type=expandable" | diskpart
        if ($LASTEXITCODE -ne 0 -or -not (Test-Path $vhd)) { throw "diskpart couldn't create $vhd" }
    }
    if (-not (Get-DiskImage -ImagePath $vhd).Attached) { Mount-DiskImage -ImagePath $vhd | Out-Null }
    $disk = @(Get-DiskImage -ImagePath $vhd | Get-Disk)
    # Never initialize or format anything but the new virtual disk.
    if ($disk.Count -ne 1 -or $disk[0].BusType -ne 'File Backed Virtual') {
        throw "Couldn't identify the virtual disk behind $vhd; nothing was formatted"
    }
    if ($disk[0].PartitionStyle -eq 'RAW') {
        Initialize-Disk -Number $disk[0].Number -PartitionStyle GPT
        $partition = New-Partition -DiskNumber $disk[0].Number -UseMaximumSize -AssignDriveLetter
        Format-Volume -Partition $partition -DevDrive -FileSystem ReFS `
            -NewFileSystemLabel 'Hydrogen Dev' -Confirm:$false | Out-Null
    }
    $volume = Get-Partition -DiskNumber $disk[0].Number | Where-Object DriveLetter |
        Get-Volume | Where-Object FileSystemType -eq 'ReFS'
    if (-not $volume) { throw "$vhd is attached but has no ReFS volume with a drive letter" }

    Write-Host '==> Startup task'
    $action = New-ScheduledTaskAction -Execute "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe" `
        -Argument "-NoProfile -Command `"Mount-DiskImage -ImagePath '$vhd'`""
    Register-ScheduledTask -TaskName 'Attach Hydrogen Dev Drive' -Action $action `
        -Trigger (New-ScheduledTaskTrigger -AtStartup) -User 'SYSTEM' -RunLevel Highest -Force | Out-Null

    Write-Host '==> 7-Zip'
    if (-not (Test-Path "$env:ProgramFiles\7-Zip\7z.exe")) { Install-Package '7zip.7zip' }

    Write-Host '==> Visual Studio 2026 Community (this takes a while)'
    if (-not (Find-VisualStudio)) {
        $adds = ($components | ForEach-Object { "--add $_" }) -join ' '
        Install-Package 'Microsoft.VisualStudio.Community' `
            @('--override', "--passive --wait --norestart --includeRecommended $adds")
        if (-not (Find-VisualStudio)) { throw 'Visual Studio is missing required components (reboot and rerun?)' }
    }

    Write-Host '==> Windows SDK debugging tools'
    $dbghelp = "${env:ProgramFiles(x86)}\Windows Kits\10\Debuggers\x64\dbghelp.dll"
    if (-not (Test-Path $dbghelp)) {
        $dir = New-Item -ItemType Directory "$env:TEMP\hydrogen-sdk-$([guid]::NewGuid())"
        $installer = "$dir\winsdksetup.exe"
        [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
        # Same installer link as Helium's setup.ps1.
        Invoke-WebRequest -UseBasicParsing -OutFile $installer 'https://go.microsoft.com/fwlink/?linkid=2370315'
        $signature = Get-AuthenticodeSignature $installer
        if ($signature.Status -ne 'Valid' -or
            $signature.SignerCertificate.Subject -notmatch 'O=Microsoft Corporation') {
            throw "$installer is not validly signed by Microsoft"
        }
        $process = Start-Process $installer -Wait -PassThru `
            -ArgumentList '/features', 'OptionId.WindowsDesktopDebuggers', '/quiet', '/norestart'
        Remove-Item $dir -Recurse -Force
        if ($process.ExitCode -notin 0, 3010) { throw "SDK installer failed with exit code $($process.ExitCode)" }
        if (-not (Test-Path $dbghelp)) { throw "$dbghelp is still missing" }
    }

    Write-Host "SETUP OK. Dev Drive: $($volume.DriveLetter):"
} catch {
    Write-Host "SETUP FAILED: $_"
    exit 1
} finally {
    Stop-Transcript | Out-Null
}
