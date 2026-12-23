using System.ComponentModel.DataAnnotations;

namespace NotificationPlatform.Services.Notifications;

/// <summary>
/// Per-tenant send limits, bound from the <c>SendLimits</c> section (<c>SendLimits__PerMinute</c>, <c>SendLimits__PerDay</c>).
/// Both are rolling windows: the last minute and the last 24 hours. Bound and validated in the Api host only,
/// because the Worker never creates notifications.
/// </summary>
public class SendLimitOptions
{
    public const string SectionName = "SendLimits";

    [Range(1, 100_000)]
    public int PerMinute { get; set; } = 10;

    [Range(1, 100_000)]
    public int PerDay { get; set; } = 100;
}
