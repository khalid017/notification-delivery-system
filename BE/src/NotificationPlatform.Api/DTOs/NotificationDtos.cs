using System.ComponentModel.DataAnnotations;
using NotificationPlatform.Domain.DomainModels;
using NotificationPlatform.Services.Notifications;

namespace NotificationPlatform.Api.DTOs;

/// <summary>Validation rules from BE-02 section 5.7.</summary>
public record SendRequest(
    [Required, EmailAddress, MaxLength(254)] string To,
    [Required, MaxLength(200)] string Subject,
    [Required, MaxLength(10_000)] string Body);

/// <summary>Returned with 202 Accepted.</summary>
public record SendResponse(string Id, string Status);

/// <summary>A row in a notification list (BE-02 section 5.1). The body is left out to keep lists small.</summary>
public record NotificationItem(
    string Id, string To, string Subject, string Status, int Attempts, DateTime CreatedAt, DateTime UpdatedAt)
{
    public static NotificationItem From(Notification notification) =>
        new(notification.Id, notification.To, notification.Subject, notification.Status,
            notification.Attempts, notification.CreatedAt, notification.UpdatedAt);
}

/// <summary>One delivery attempt inside <see cref="NotificationDetailResponse"/>.</summary>
public record DeliveryAttemptResponse(int Attempt, string Status, string? ErrorMessage, DateTime AttemptedAt)
{
    public static DeliveryAttemptResponse From(DeliveryLog log) =>
        new(log.Attempt, log.Status, log.ErrorMessage, log.AttemptedAt);
}

/// <summary>A notification with its delivery attempts, oldest first (BE-02 section 5.1).</summary>
public record NotificationDetailResponse(
    string Id,
    string To,
    string Subject,
    string Body,
    string Status,
    int Attempts,
    string? LastError,
    DateTime CreatedAt,
    DateTime UpdatedAt,
    DateTime? DeliveredAt,
    IReadOnlyList<DeliveryAttemptResponse> DeliveryAttempts)
{
    public static NotificationDetailResponse From(NotificationDetails details)
    {
        var notification = details.Notification;

        return new(
            notification.Id, notification.To, notification.Subject, notification.Body, notification.Status,
            notification.Attempts, notification.LastError, notification.CreatedAt, notification.UpdatedAt,
            notification.DeliveredAt, details.Attempts.Select(DeliveryAttemptResponse.From).ToList());
    }
}

/// <summary><c>Page&lt;T&gt;</c> from BE-02 section 5.1. <see cref="Page"/> is 1-based.</summary>
public record PageResponse<T>(IReadOnlyList<T> Items, int Page, int PageSize, long Total)
{
    public static PageResponse<T> From<TSource>(PagedResult<TSource> result, Func<TSource, T> map) =>
        new(result.Items.Select(map).ToList(), result.Page, result.PageSize, result.Total);
}
