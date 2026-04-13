param(
  [string]$GatewayUrl = 'http://localhost:3000',
  [string]$AdminEmail = 'admin@marher.com',
  [string]$AdminPassword = '$p4$ww0rD1234',
  [string]$FallbackPassword = 'Admin@12345',
  [string]$SupportEmail = 'support@marher.com',
  [string]$SupportPassword = '$p4$ww0rD1234'
)

$ErrorActionPreference = 'Stop'
$failures = 0

function Write-Result {
  param(
    [string]$Name,
    [bool]$Ok,
    [string]$Detail = ''
  )

  if ($Ok) {
    Write-Host "[PASS] $Name $Detail" -ForegroundColor Green
  } else {
    Write-Host "[FAIL] $Name $Detail" -ForegroundColor Red
    $script:failures++
  }
}

function Invoke-Json {
  param(
    [string]$Method,
    [string]$Uri,
    [object]$Body = $null,
    [hashtable]$Headers = @{},
    [int]$TimeoutSec = 20
  )

  $params = @{
    Method = $Method
    Uri = $Uri
    Headers = $Headers
    TimeoutSec = $TimeoutSec
  }

  if ($null -ne $Body) {
    $params.ContentType = 'application/json'
    $params.Body = ($Body | ConvertTo-Json -Depth 8)
  }

  try {
    $resp = Invoke-RestMethod @params
    return @{
      ok = $true
      status = 200
      body = $resp
      error = $null
    }
  } catch {
    $statusCode = 0
    $errorBody = $null

    if ($_.Exception.Response) {
      try { $statusCode = [int]$_.Exception.Response.StatusCode.value__ } catch {}
      try {
        $reader = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream())
        $raw = $reader.ReadToEnd()
        if ($raw) {
          try { $errorBody = $raw | ConvertFrom-Json } catch { $errorBody = $raw }
        }
      } catch {}
    }

    return @{
      ok = $false
      status = $statusCode
      body = $null
      error = $errorBody
    }
  }
}

Write-Host '=== SMOKE TEST ERP ===' -ForegroundColor Cyan

$stamp = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()

$health = Invoke-Json -Method GET -Uri "$GatewayUrl/health"
Write-Result -Name 'Gateway health' -Ok ($health.ok -and $health.body.intOpCode -eq 'SxGW200') -Detail "(status=$($health.status), op=$($health.body.intOpCode))"

$adminLogin = Invoke-Json -Method POST -Uri "$GatewayUrl/users-ms/auth/login" -Body @{
  email = $AdminEmail
  password = $AdminPassword
}

if (-not $adminLogin.ok) {
  $adminLogin = Invoke-Json -Method POST -Uri "$GatewayUrl/users-ms/auth/login" -Body @{
    email = $AdminEmail
    password = $FallbackPassword
  }
}

if (-not $adminLogin.ok) {
  $bootstrapAdminEmail = "smoke-admin-$stamp@marher.com"
  $bootstrapAdminPassword = 'SmokeAdmin@12345'
  $bootstrapAdminRegister = Invoke-Json -Method POST -Uri "$GatewayUrl/users-ms/auth/register" -Body @{
    email = $bootstrapAdminEmail
    username = "smokeadmin$stamp"
    password = $bootstrapAdminPassword
  }

  Write-Result -Name 'Bootstrap admin register' -Ok ($bootstrapAdminRegister.ok) -Detail "(status=$($bootstrapAdminRegister.status), op=$($bootstrapAdminRegister.body.intOpCode))"

  if ($bootstrapAdminRegister.ok) {
    $adminLogin = Invoke-Json -Method POST -Uri "$GatewayUrl/users-ms/auth/login" -Body @{
      email = $bootstrapAdminEmail
      password = $bootstrapAdminPassword
    }
  }
}

$adminToken = $null
if ($adminLogin.ok -and $adminLogin.body.data -and $adminLogin.body.data[0].token) {
  $adminToken = $adminLogin.body.data[0].token
}

Write-Result -Name 'Admin login by gateway' -Ok ($adminLogin.ok -and $null -ne $adminToken) -Detail "(status=$($adminLogin.status), op=$($adminLogin.body.intOpCode))"

if (-not $adminToken) {
  Write-Host 'No se pudo continuar sin token admin.' -ForegroundColor Red
  exit 2
}

$auth = @{ Authorization = "Bearer $adminToken" }

$adminMetrics = Invoke-Json -Method GET -Uri "$GatewayUrl/admin/metrics" -Headers $auth
Write-Result -Name 'Admin metrics' -Ok ($adminMetrics.ok -and $adminMetrics.body.intOpCode -eq 'SxGW210') -Detail "(status=$($adminMetrics.status), op=$($adminMetrics.body.intOpCode))"

$adminLogs = Invoke-Json -Method GET -Uri "$GatewayUrl/admin/logs" -Headers $auth
$logCount = 0
if ($adminLogs.ok -and $adminLogs.body.data) { $logCount = @($adminLogs.body.data).Count }
Write-Result -Name 'Admin logs' -Ok ($adminLogs.ok -and $adminLogs.body.intOpCode -eq 'SxGW211') -Detail "(status=$($adminLogs.status), op=$($adminLogs.body.intOpCode), rows=$logCount)"

$usersList = Invoke-Json -Method GET -Uri "$GatewayUrl/users-ms/users" -Headers $auth
Write-Result -Name 'Users list with admin' -Ok ($usersList.ok -and @($usersList.body.data).Count -ge 1) -Detail "(status=$($usersList.status), op=$($usersList.body.intOpCode))"

$groupsList = Invoke-Json -Method GET -Uri "$GatewayUrl/groups-ms/groups" -Headers $auth
Write-Result -Name 'Groups list with admin' -Ok ($groupsList.ok) -Detail "(status=$($groupsList.status), op=$($groupsList.body.intOpCode))"

$ticketsList = Invoke-Json -Method GET -Uri "$GatewayUrl/tickets-ms/tickets" -Headers $auth
Write-Result -Name 'Tickets list with admin' -Ok ($ticketsList.ok) -Detail "(status=$($ticketsList.status), op=$($ticketsList.body.intOpCode))"

$groupName = 'smoke-group-' + [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
$newGroup = Invoke-Json -Method POST -Uri "$GatewayUrl/groups-ms/groups" -Headers $auth -Body @{
  name = $groupName
  description = 'smoke test group'
  ownerEmail = $AdminEmail
}

$groupOk = $newGroup.ok -and $newGroup.body.data -and $newGroup.body.data[0].id
$newGroupId = $null
if ($groupOk) { $newGroupId = $newGroup.body.data[0].id }
Write-Result -Name 'Create group' -Ok $groupOk -Detail "(status=$($newGroup.status), op=$($newGroup.body.intOpCode), id=$newGroupId)"

$ticketOk = $false
$newTicketId = $null
if ($newGroupId) {
  $newTicket = Invoke-Json -Method POST -Uri "$GatewayUrl/tickets-ms/tickets" -Headers $auth -Body @{
    title = 'smoke ticket'
    description = 'created by smoke test'
    groupId = [int]$newGroupId
    authorEmail = $AdminEmail
    assignedEmail = $AdminEmail
    status = 'Pendiente'
    priority = 'Normal'
  }

  $ticketOk = $newTicket.ok -and $newTicket.body.data -and $newTicket.body.data[0].id
  if ($ticketOk) { $newTicketId = $newTicket.body.data[0].id }
  Write-Result -Name 'Create ticket' -Ok $ticketOk -Detail "(status=$($newTicket.status), op=$($newTicket.body.intOpCode), id=$newTicketId)"
}

if ($newTicketId) {
  $moveTicket = Invoke-Json -Method PATCH -Uri "$GatewayUrl/tickets-ms/tickets/$newTicketId/status" -Headers $auth -Body @{
    status = 'En Progreso'
  }

  $moveAccepted = $moveTicket.ok -or ($moveTicket.status -eq 403)
  $moveDetail = "(status=$($moveTicket.status), op=$($moveTicket.body.intOpCode), allowed=200|403)"
  Write-Result -Name 'Move ticket status security rule' -Ok $moveAccepted -Detail $moveDetail
}

$supportLogin = Invoke-Json -Method POST -Uri "$GatewayUrl/users-ms/auth/login" -Body @{
  email = $SupportEmail
  password = $SupportPassword
}

if (-not $supportLogin.ok) {
  $supportLogin = Invoke-Json -Method POST -Uri "$GatewayUrl/users-ms/auth/login" -Body @{
    email = $SupportEmail
    password = $FallbackPassword
  }
}

if (-not $supportLogin.ok) {
  $bootstrapDevEmail = "smoke-dev-$stamp@marher.com"
  $bootstrapDevPassword = 'SmokeDev@12345'
  $bootstrapDevRegister = Invoke-Json -Method POST -Uri "$GatewayUrl/users-ms/auth/register" -Body @{
    email = $bootstrapDevEmail
    username = "smokedev$stamp"
    password = $bootstrapDevPassword
  }

  Write-Result -Name 'Bootstrap dev register' -Ok ($bootstrapDevRegister.ok) -Detail "(status=$($bootstrapDevRegister.status), op=$($bootstrapDevRegister.body.intOpCode))"

  if ($bootstrapDevRegister.ok) {
    $supportLogin = Invoke-Json -Method POST -Uri "$GatewayUrl/users-ms/auth/login" -Body @{
      email = $bootstrapDevEmail
      password = $bootstrapDevPassword
    }
  }
}

$supportToken = $null
if ($supportLogin.ok -and $supportLogin.body.data -and $supportLogin.body.data[0].token) {
  $supportToken = $supportLogin.body.data[0].token
}

Write-Result -Name 'Support login by gateway' -Ok ($supportLogin.ok -and $null -ne $supportToken) -Detail "(status=$($supportLogin.status), op=$($supportLogin.body.intOpCode))"

if ($supportToken) {
  $supportAuth = @{ Authorization = "Bearer $supportToken" }
  $supportUsers = Invoke-Json -Method GET -Uri "$GatewayUrl/users-ms/users" -Headers $supportAuth
  Write-Result -Name 'Support cannot list users' -Ok ($supportUsers.status -eq 403) -Detail "(status=$($supportUsers.status), expected=403)"
}

Write-Host ''
if ($failures -eq 0) {
  Write-Host 'RESULTADO: TODO OK' -ForegroundColor Green
  exit 0
}

Write-Host "RESULTADO: $failures pruebas fallaron" -ForegroundColor Red
exit 1
