namespace NotificationPlatform.Services.Dashboard;

/// <summary>How many of a tenant's notifications are in each status.</summary>
public record NotificationStats(long Queued, long Processing, long Delivered, long Failed);
