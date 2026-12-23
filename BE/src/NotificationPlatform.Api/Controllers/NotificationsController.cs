using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using NotificationPlatform.Api.Auth;
using NotificationPlatform.Api.DTOs;
using NotificationPlatform.Services.Notifications;

namespace NotificationPlatform.Api.Controllers;

/// <summary>Public API for third-party apps, authenticated with <c>X-API-Key</c> (BE-02 section 5.5).</summary>
[ApiController]
[Route("api/notifications")]
[Authorize(AuthenticationSchemes = ApiKeyAuthenticationHandler.SchemeName)]
public class NotificationsController(NotificationService notificationService) : ControllerBase
{
    /// <summary>The 503 message when a notification was saved but couldn't be queued. Shared with the dashboard's test email.</summary>
    public const string EnqueueFailedMessage = "Could not queue the notification. Try again later.";

    [HttpPost]
    public async Task<IActionResult> Send(SendRequest request, CancellationToken cancellationToken)
    {
        var result = await notificationService.CreateAsync(
            User.GetTenantId(), request.To, request.Subject, request.Body, cancellationToken);

        return ToSendResponse(this, result);
    }

    /// <summary>
    /// The HTTP response for a send: 202 queued, 429 over a send limit, 503 saved but not queued.
    /// Shared with the dashboard's test email so the two endpoints can't drift apart.
    /// </summary>
    public static IActionResult ToSendResponse(ControllerBase controller, CreateNotificationResult result) =>
        result.Outcome switch
        {
            CreateNotificationOutcome.Queued =>
                controller.Accepted(new SendResponse(result.Notification!.Id, result.Notification.Status)),
            CreateNotificationOutcome.LimitReached =>
                controller.StatusCode(StatusCodes.Status429TooManyRequests, new ErrorResponse(result.Error!)),
            _ =>
                controller.StatusCode(StatusCodes.Status503ServiceUnavailable, new ErrorResponse(EnqueueFailedMessage)),
        };

    [HttpGet]
    public async Task<IActionResult> List([FromQuery] NotificationListQuery query, CancellationToken cancellationToken)
    {
        var result = await notificationService.ListAsync(
            User.GetTenantId(), query.Status, query.Page, query.PageSize, cancellationToken);

        return Ok(PageResponse<NotificationItem>.From(result, NotificationItem.From));
    }

    [HttpGet("{id}")]
    public async Task<IActionResult> Get(string id, CancellationToken cancellationToken)
    {
        var details = await notificationService.GetDetailsAsync(User.GetTenantId(), id, cancellationToken);

        // Another tenant's id looks exactly like an unknown one: 404.
        return details is null ? NotFound() : Ok(NotificationDetailResponse.From(details));
    }
}
