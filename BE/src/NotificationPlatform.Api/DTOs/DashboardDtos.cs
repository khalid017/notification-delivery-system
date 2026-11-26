using NotificationPlatform.Services.Dashboard;

namespace NotificationPlatform.Api.DTOs;

/// <summary><c>Stats</c> from BE-02 section 5.1: the tenant's notification count per status.</summary>
public record StatsResponse(long Queued, long Processing, long Delivered, long Failed)
{
    public static StatsResponse From(NotificationStats stats) =>
        new(stats.Queued, stats.Processing, stats.Delivered, stats.Failed);
}
