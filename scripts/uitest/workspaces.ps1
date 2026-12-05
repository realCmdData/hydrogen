# UI Automation steps of workspaces.py, which works while the desktop is locked.
#   powershell -File workspaces.ps1 <pid> place|invoke <name>
# place: prints the bounds of the named control and of the window, "x y w h | X Y W H".
# invoke: presses the named control.
param([int]$ProcessId, [string]$Action, [string]$Name)
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
$automation = [System.Windows.Automation.AutomationElement]
$byProcess = New-Object System.Windows.Automation.PropertyCondition($automation::ProcessIdProperty, $ProcessId)
$byName = New-Object System.Windows.Automation.PropertyCondition($automation::NameProperty, $Name)
foreach ($window in $automation::RootElement.FindAll('Children', $byProcess)) {
    $item = $window.FindFirst('Descendants', $byName)
    if (-not $item -or $item.Current.IsOffscreen) { continue }
    if ($Action -eq 'invoke') {
        $item.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke()
        'invoked'
    } else {
        $r = $item.Current.BoundingRectangle
        $w = $window.Current.BoundingRectangle
        '{0} {1} {2} {3} | {4} {5} {6} {7}' -f $r.X, $r.Y, $r.Width, $r.Height, $w.X, $w.Y, $w.Width, $w.Height
    }
    exit 0
}
'absent'
exit 1
