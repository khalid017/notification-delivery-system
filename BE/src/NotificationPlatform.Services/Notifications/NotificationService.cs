using Microsoft.Extensions.Logging;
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
    ILogger<NotificationService> logger)
{
    /// <summary>Stored as <c>lastError</c>. Tenants see it, so it never contains the exception's details.</summary>
    public const string EnqueueFailedError = "Could not queue the notification for delivery.";

    /// <summary>Larger page sizes are capped to this, not rejected (BE-02 section 5.7).</summary>
    public const int MaxPageSize = 100;

    /// <summary>
    /// Saves the notification as <c>queued</c> and enqueues its id. Returns null when it was saved but
    /// couldn't be enqueued; it is then marked <c>failed</c> (the controller returns 503).
    /// </summary>
    public async Task<Notification?> CreateAsync(
        string tenantId, string to, string subject, string body, CancellationToken cancellationToken = default)
    {
        var now = time.GetUtcNow().UtcDateTime;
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
            return notification;
        }
        catch (Exception exception)
        {
            logger.LogError(exception, "Failed to enqueue notification {NotificationId}", notification.Id);

            await notifications.UpdateStatusAsync(
                notification.Id, NotificationStatus.Failed, EnqueueFailedError, deliveredAt: null, CancellationToken.None);
            return null;
        }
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
