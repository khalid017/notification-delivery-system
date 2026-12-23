using NotificationPlatform.Domain.DomainModels;

namespace NotificationPlatform.Services.Notifications;

public enum CreateNotificationOutcome
{
    /// <summary>Saved as <c>queued</c> and put on the queue.</summary>
    Queued,

    /// <summary>The tenant reached a send limit. Nothing was saved or queued.</summary>
    LimitReached,

    /// <summary>Saved, but couldn't be queued. The notification is marked <c>failed</c>.</summary>
    EnqueueFailed,
}

/// <summary>
/// What happened to a send request. <see cref="Notification"/> is set when <see cref="Outcome"/> is
/// <see cref="CreateNotificationOutcome.Queued"/>; <see cref="Error"/> is the message for the caller otherwise.
/// </summary>
public record CreateNotificationResult(CreateNotificationOutcome Outcome, Notification? Notification = null, string? Error = null);
