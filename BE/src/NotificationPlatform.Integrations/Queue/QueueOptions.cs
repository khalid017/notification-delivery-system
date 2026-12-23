using System.ComponentModel.DataAnnotations;

namespace NotificationPlatform.Integrations.Queue;

/// <summary>
/// Bound from the <c>Queue</c> section (<c>Queue__Url</c>). Only <c>AddSqsQueue</c> binds it, so local mode
/// (no URL, in-process queue) doesn't need it.
/// </summary>
public class QueueOptions
{
    public const string SectionName = "Queue";

    /// <summary>The main SQS queue URL, e.g. <c>https://sqs.us-east-1.amazonaws.com/123456789012/notification-email-queue</c>.</summary>
    [Required, Url]
    public string Url { get; set; } = string.Empty;
}
