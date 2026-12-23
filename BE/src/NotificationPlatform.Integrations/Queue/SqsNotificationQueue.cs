using Amazon.SQS;
using Amazon.SQS.Model;
using Microsoft.Extensions.Options;
using NotificationPlatform.Services.Abstractions;

namespace NotificationPlatform.Integrations.Queue;

/// <summary>
/// Production queue (BE-02 section 1.5): sends the notification id to SQS, where the Worker Lambda picks it up.
/// The body is only the id: the database is the source of truth, and no email content sits in the queue.
/// Errors are not caught: <c>NotificationService</c> marks the notification failed and the API returns 503.
/// </summary>
internal sealed class SqsNotificationQueue(IAmazonSQS sqs, IOptions<QueueOptions> options) : INotificationQueue
{
    public async Task EnqueueAsync(string notificationId, CancellationToken cancellationToken = default)
    {
        var request = new SendMessageRequest
        {
            QueueUrl = options.Value.Url,
            MessageBody = notificationId,
        };

        await sqs.SendMessageAsync(request, cancellationToken);
    }
}
