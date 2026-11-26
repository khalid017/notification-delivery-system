namespace NotificationPlatform.Services.Notifications;

/// <summary>One page of results. <see cref="Page"/> is 1-based; <see cref="PageSize"/> is the size actually used.</summary>
public record PagedResult<T>(IReadOnlyList<T> Items, int Page, int PageSize, long Total);
