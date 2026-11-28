# Prints "shown" if the browser has a control of this name on screen, through UI
# Automation, which works while the desktop is locked.
#   powershell -File findname.ps1 <pid> <name>
param([int]$ProcessId, [string]$Name)
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
$automation = [System.Windows.Automation.AutomationElement]
$byProcess = New-Object System.Windows.Automation.PropertyCondition($automation::ProcessIdProperty, $ProcessId)
$byName = New-Object System.Windows.Automation.PropertyCondition($automation::NameProperty, $Name)
foreach ($window in $automation::RootElement.FindAll('Children', $byProcess)) {
    $item = $window.FindFirst('Descendants', $byName)
    if ($item -and -not $item.Current.IsOffscreen) {
        'shown'
        exit 0
    }
}
'absent'
