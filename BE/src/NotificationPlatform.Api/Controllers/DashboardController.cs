using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using NotificationPlatform.Api.Auth;
using NotificationPlatform.Api.DTOs;
using NotificationPlatform.Services.Dashboard;
using NotificationPlatform.Services.Notifications;

namespace NotificationPlatform.Api.Controllers;

/// <summary>Read endpoints for the tenant dashboard, authenticated with the JWT (BE-02 section 5.4).</summary>
[ApiController]
[Route("api/dashboard")]
[Authorize]
public class DashboardController(DashboardService dashboardService, NotificationService notificationService) : ControllerBase
{
    /// <summary>Sends an email as the logged-in tenant: the same flow as the public <c>POST /api/notifications</c>.</summary>
    [HttpPost("test-email")]
    public async Task<IActionResult> SendTestEmail(SendRequest request, CancellationToken cancellationToken)
    {
        var result = await notificationService.CreateAsync(
            User.GetTenantId(), request.To, request.Subject, request.Body, cancellationToken);

        // Same limits and responses as the public API: test emails count towards the tenant's send limits.
        return NotificationsController.ToSendResponse(this, result);
    }

    [HttpGet("stats")]
    public async Task<IActionResult> Stats(CancellationToken cancellationToken)
    {
        var stats = await dashboardService.GetStatsAsync(User.GetTenantId(), cancellationToken);

        return Ok(StatsResponse.From(stats));
    }

    [HttpGet("notifications")]
    public async Task<IActionResult> List([FromQuery] NotificationListQuery query, CancellationToken cancellationToken)
    {
        var result = await notificationService.ListAsync(
            User.GetTenantId(), query.Status, query.Page, query.PageSize, cancellationToken);

        return Ok(PageResponse<NotificationItem>.From(result, NotificationItem.From));
    }

    [HttpGet("notifications/{id}")]
    public async Task<IActionResult> Get(string id, CancellationToken cancellationToken)
    {
        var details = await notificationService.GetDetailsAsync(User.GetTenantId(), id, cancellationToken);

        // Unknown id and another tenant's id look the same: 404, never 403, so ids can't be probed.
        return details is null ? NotFound() : Ok(NotificationDetailResponse.From(details));
    }
}
