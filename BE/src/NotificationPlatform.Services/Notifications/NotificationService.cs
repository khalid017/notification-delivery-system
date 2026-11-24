using Microsoft.Extensions.Logging;
using NotificationPlatform.Domain.Constants;
using NotificationPlatform.Domain.DomainModels;
using NotificationPlatform.Services.Abstractions;

namespace NotificationPlatform.Services.Notifications;

/// <summary>Creates notifications and hands them to the queue (BE-02 section 1.3).</summary>
public class NotificationService(
    INotificationDataAccess notifications,
    INotificationQueue queue,
    TimeProvider time,
    ILogger<NotificationService> logger)
{
    /// <summary>Stored as <c>lastError</c>. Tenants see it, so it never contains the exception's details.</summary>
    public const string EnqueueFailedError = "Could not queue the notification for delivery.";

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
}
