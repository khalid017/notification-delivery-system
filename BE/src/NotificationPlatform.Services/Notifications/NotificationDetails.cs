using NotificationPlatform.Domain.DomainModels;

namespace NotificationPlatform.Services.Notifications;

/// <summary>A notification with its delivery attempts, oldest first.</summary>
public record NotificationDetails(Notification Notification, IReadOnlyList<DeliveryLog> Attempts);
