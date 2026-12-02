# Chooses an item of an open menu of a browser by its name, through UI
# Automation, which works while the desktop is locked.
#   powershell -File menuitem.ps1 <pid> <name>   (a name ending in * matches its start)
param([int]$ProcessId, [string]$Name)
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
$automation = [System.Windows.Automation.AutomationElement]
$byProcess = New-Object System.Windows.Automation.PropertyCondition($automation::ProcessIdProperty, $ProcessId)
$byName = New-Object System.Windows.Automation.PropertyCondition($automation::NameProperty, $Name)
# Chrome builds its accessibility tree on the first request, so ask again.
foreach ($try in 1..20) {
    foreach ($window in $automation::RootElement.FindAll('Children', $byProcess)) {
        if ($Name.EndsWith('*')) {
            $item = $window.FindAll('Descendants', [System.Windows.Automation.Condition]::TrueCondition) |
                Where-Object { $_.Current.Name.StartsWith($Name.TrimEnd('*')) } | Select-Object -First 1
        } else {
            $item = $window.FindFirst('Descendants', $byName)
        }
        if ($item) {
            $submenu = $null
            if ($item.TryGetCurrentPattern([System.Windows.Automation.ExpandCollapsePattern]::Pattern, [ref]$submenu)) {
                $submenu.Expand()
            } else {
                $item.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke()
            }
            "chose $Name"
            exit 0
        }
    }
    Start-Sleep -Milliseconds 300
}
Write-Error "no menu item named $Name"
exit 1
