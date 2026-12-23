using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using NotificationPlatform.Domain.Constants;
using NotificationPlatform.Domain.DomainModels;
using NotificationPlatform.Services.Abstractions;

namespace NotificationPlatform.Services.Notifications;

/// <summary>
/// Creates notifications and hands them to the queue (BE-02 section 1.3), and reads them back for a tenant.
/// The reads are shared by the dashboard (JWT) and the public API (API key).
/// </summary>
public class NotificationService(
    INotificationDataAccess notifications,
    IDeliveryLogDataAccess deliveryLogs,
    INotificationQueue queue,
    TimeProvider time,
    IOptions<SendLimitOptions> sendLimits,
    ILogger<NotificationService> logger)
{
    /// <summary>Stored as <c>lastError</c>. Tenants see it, so it never contains the exception's details.</summary>
    public const string EnqueueFailedError = "Could not queue the notification for delivery.";

    /// <summary>Larger page sizes are capped to this, not rejected (BE-02 section 5.7).</summary>
    public const int MaxPageSize = 100;

    /// <summary>
    /// Checks the tenant's send limits, saves the notification as <c>queued</c> and enqueues its id.
    /// <list type="bullet">
    /// <item><c>LimitReached</c>: over a limit, nothing saved (the controller returns 429).</item>
    /// <item><c>EnqueueFailed</c>: saved but not queued, so it is marked <c>failed</c> (the controller returns 503).</item>
    /// </list>
    /// </summary>
    public async Task<CreateNotificationResult> CreateAsync(
        string tenantId, string to, string subject, string body, CancellationToken cancellationToken = default)
    {
        var now = time.GetUtcNow().UtcDateTime;

        var limitError = await CheckSendLimitsAsync(tenantId, now, cancellationToken);
        if (limitError is not null)
        {
            return new CreateNotificationResult(CreateNotificationOutcome.LimitReached, Error: limitError);
        }

        var notification = new Notification
        {
            TenantId = tenantId,
            To = to.Trim(),
            Subject = subject,
            Body = body,
            Status = NotificationStatus.Queued,
            Attempts = 0,
            CreatedAt = now,
            UpdatedAt = now,
        };

        // Last point where an aborted request may cancel: nothing has been written yet.
        await notifications.InsertAsync(notification, cancellationToken);

        try
        {
            // Not cancellable: once saved, the notification must be queued or marked failed, never left "queued" forever.
            await queue.EnqueueAsync(notification.Id, CancellationToken.None);
            return new CreateNotificationResult(CreateNotificationOutcome.Queued, notification);
        }
        catch (Exception exception)
        {
            logger.LogError(exception, "Failed to enqueue notification {NotificationId}", notification.Id);

            await notifications.UpdateStatusAsync(
                notification.Id, NotificationStatus.Failed, EnqueueFailedError, deliveredAt: null, CancellationToken.None);
            return new CreateNotificationResult(CreateNotificationOutcome.EnqueueFailed, Error: EnqueueFailedError);
        }
    }

    /// <summary>
    /// Returns the message for the first limit reached, or null when the tenant may send. Counts the tenant's own
    /// notifications in MongoDB, so every API instance (Lambda) sees the same numbers. Count-then-insert isn't
    /// atomic: a burst of concurrent requests can go slightly over a limit, which is fine for cost control.
    /// </summary>
    private async Task<string?> CheckSendLimitsAsync(string tenantId, DateTime now, CancellationToken cancellationToken)
    {
        var limits = sendLimits.Value;

        var lastMinute = await notifications.CountCreatedSinceAsync(tenantId, now.AddMinutes(-1), cancellationToken);
        if (lastMinute >= limits.PerMinute)
        {
            return $"Sending limit reached: {limits.PerMinute} emails per minute. Try again later.";
        }

        var lastDay = await notifications.CountCreatedSinceAsync(tenantId, now.AddHours(-24), cancellationToken);
        if (lastDay >= limits.PerDay)
        {
            return $"Sending limit reached: {limits.PerDay} emails per 24 hours. Try again later.";
        }

        return null;
    }

    /// <summary>One page of the tenant's notifications, newest first. <c>pageSize</c> is capped at <see cref="MaxPageSize"/>.</summary>
    public async Task<PagedResult<Notification>> ListAsync(
        string tenantId, string? status, int page, int pageSize, CancellationToken cancellationToken = default)
    {
        var effectivePageSize = Math.Min(pageSize, MaxPageSize);
        var (items, total) = await notifications.ListAsync(tenantId, status, page, effectivePageSize, cancellationToken);

        return new PagedResult<Notification>(items, page, effectivePageSize, total);
    }

    /// <summary>
    /// The notification with its delivery attempts (oldest first), or null when the id is unknown or belongs to
    /// another tenant. The tenant check comes first, so another tenant's logs are never read.
    /// </summary>
    public async Task<NotificationDetails?> GetDetailsAsync(
        string tenantId, string id, CancellationToken cancellationToken = default)
    {
        var notification = await notifications.GetByIdAsync(tenantId, id, cancellationToken);
        if (notification is null)
        {
            return null;
        }

        var attempts = await deliveryLogs.GetByNotificationAsync(notification.Id, cancellationToken);
        return new NotificationDetails(notification, attempts);
    }
}
