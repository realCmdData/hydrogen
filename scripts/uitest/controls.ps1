# Lists the browser's controls whose name starts with the given text, as
# "left top width height|name" in screen pixels, through UI Automation, which
# works while the desktop is locked.
#   powershell -File controls.ps1 <pid> <start of name>
param([int]$ProcessId, [string]$Name)
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
$automation = [System.Windows.Automation.AutomationElement]
$byProcess = New-Object System.Windows.Automation.PropertyCondition($automation::ProcessIdProperty, $ProcessId)
# Chrome builds its accessibility tree on the first request, so ask again.
foreach ($try in 1..5) {
    $found = foreach ($window in $automation::RootElement.FindAll('Children', $byProcess)) {
        foreach ($item in $window.FindAll('Descendants', [System.Windows.Automation.Condition]::TrueCondition)) {
            $now = $item.Current
            # The page's own elements are not the browser's controls.
            if ($now.FrameworkId -eq 'Chrome' -and $now.ClassName -and $now.Name.StartsWith($Name) -and -not $now.IsOffscreen) {
                $r = $now.BoundingRectangle
                '{0} {1} {2} {3}|{4}|{5}' -f [int]$r.X, [int]$r.Y, [int]$r.Width, [int]$r.Height, $now.Name, $now.ClassName
            }
        }
    }
    if ($found) { $found; exit 0 }
    Start-Sleep -Milliseconds 400
}
'absent'
