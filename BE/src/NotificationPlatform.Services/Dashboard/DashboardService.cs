using NotificationPlatform.Domain.Constants;
using NotificationPlatform.Services.Abstractions;

namespace NotificationPlatform.Services.Dashboard;

/// <summary>Dashboard-only reads. The notification list and detail live in <c>NotificationService</c>, shared with the public API.</summary>
public class DashboardService(INotificationDataAccess notifications)
{
    /// <summary>
    /// Counts the tenant's notifications per status. The four counts run in parallel; each one is served by the
    /// <c>{ tenantId, status, createdAt }</c> index.
    /// </summary>
    public async Task<NotificationStats> GetStatsAsync(string tenantId, CancellationToken cancellationToken = default)
    {
        var queued = notifications.CountByStatusAsync(tenantId, NotificationStatus.Queued, cancellationToken);
        var processing = notifications.CountByStatusAsync(tenantId, NotificationStatus.Processing, cancellationToken);
        var delivered = notifications.CountByStatusAsync(tenantId, NotificationStatus.Delivered, cancellationToken);
        var failed = notifications.CountByStatusAsync(tenantId, NotificationStatus.Failed, cancellationToken);

        await Task.WhenAll(queued, processing, delivered, failed);

        return new NotificationStats(queued.Result, processing.Result, delivered.Result, failed.Result);
    }
}
