using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using NotificationPlatform.Api.Auth;
using NotificationPlatform.Api.DTOs;
using NotificationPlatform.Services.Auth;

namespace NotificationPlatform.Api.Controllers;

/// <summary>Tenant account actions from the dashboard, authenticated with the JWT (BE-02 section 5.3).</summary>
[ApiController]
[Route("api/tenants")]
[Authorize]
public class TenantsController(AuthService authService) : ControllerBase
{
    [HttpPost("keys")]
    public async Task<IActionResult> RegenerateApiKey(CancellationToken cancellationToken)
    {
        var apiKey = await authService.RegenerateApiKeyAsync(User.GetTenantId(), cancellationToken);

        // A valid token for a tenant that no longer exists: the identity is gone, so treat it as unauthenticated.
        return apiKey is null ? Unauthorized() : Ok(new RegenerateResponse(apiKey.Key, apiKey.Prefix));
    }
}
