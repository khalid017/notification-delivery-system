using NotificationPlatform.Services.Delivery;

namespace NotificationPlatform.Api.Queue;

/// <summary>
/// Local mode's stand-in for the worker Lambda: reads ids from <see cref="LocalNotificationQueue"/> one at a time
/// and runs <see cref="DeliveryProcessor"/> up to <see cref="DeliveryProcessor.MaxAttempts"/> times, with a short
/// delay instead of SQS's 180-second visibility timeout.
/// </summary>
public sealed class LocalDeliveryWorker(
    LocalNotificationQueue queue,
    DeliveryProcessor processor,
    ILogger<LocalDeliveryWorker> logger) : BackgroundService
{
    private static readonly TimeSpan RetryDelay = TimeSpan.FromSeconds(5);

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        try
        {
            await foreach (var notificationId in queue.ReadAllAsync(stoppingToken))
            {
                await DeliverAsync(notificationId, stoppingToken);
            }
        }
        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
        {
            // The API is shutting down.
        }
    }

    private async Task DeliverAsync(string notificationId, CancellationToken stoppingToken)
    {
        try
        {
            for (var attempt = 1; attempt <= DeliveryProcessor.MaxAttempts; attempt++)
            {
                var result = await processor.ProcessAsync(notificationId, attempt, DeliveryProcessor.MaxAttempts, stoppingToken);
                if (result.Outcome != DeliveryOutcome.Retry)
                {
                    return;
                }

                logger.LogWarning("Delivery attempt {Attempt} failed for notification {NotificationId}: {Error}",
                    attempt, notificationId, result.Error);
                await Task.Delay(RetryDelay, stoppingToken);
            }
        }
        catch (Exception exception) when (!stoppingToken.IsCancellationRequested)
        {
            // Unexpected (e.g. MongoDB down). Log it and keep the worker alive for the next notification.
            logger.LogError(exception, "Delivery failed unexpectedly for notification {NotificationId}", notificationId);
        }
    }
}
