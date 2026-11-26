using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using NotificationPlatform.Api.Auth;
using NotificationPlatform.Api.DTOs;
using NotificationPlatform.Domain.Constants;
using NotificationPlatform.Services.Dashboard;
using NotificationPlatform.Services.Notifications;

namespace NotificationPlatform.Api.Controllers;

/// <summary>Read endpoints for the tenant dashboard, authenticated with the JWT (BE-02 section 5.4).</summary>
[ApiController]
[Route("api/dashboard")]
[Authorize]
public class DashboardController(DashboardService dashboardService, NotificationService notificationService) : ControllerBase
{
    private const string InvalidStatusMessage = "Status must be one of: queued, processing, delivered, failed.";

    [HttpGet("stats")]
    public async Task<IActionResult> Stats(CancellationToken cancellationToken)
    {
        var stats = await dashboardService.GetStatsAsync(User.GetTenantId(), cancellationToken);

        return Ok(StatsResponse.From(stats));
    }

    [HttpGet("notifications")]
    public async Task<IActionResult> List(
        [FromQuery, AllowedValues(null, NotificationStatus.Queued, NotificationStatus.Processing,
            NotificationStatus.Delivered, NotificationStatus.Failed, ErrorMessage = InvalidStatusMessage)]
        string? status,
        [FromQuery, Range(1, int.MaxValue, ErrorMessage = "Page must be at least 1.")] int page = 1,
        [FromQuery, Range(1, int.MaxValue, ErrorMessage = "Page size must be at least 1.")] int pageSize = 10,
        CancellationToken cancellationToken = default)
    {
        var result = await notificationService.ListAsync(User.GetTenantId(), status, page, pageSize, cancellationToken);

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
