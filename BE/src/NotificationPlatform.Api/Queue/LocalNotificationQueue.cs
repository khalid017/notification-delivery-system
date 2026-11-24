using System.Threading.Channels;
using NotificationPlatform.Services.Abstractions;

namespace NotificationPlatform.Api.Queue;

/// <summary>
/// Local mode's stand-in for SQS (BE-02 section 1.5): an in-process channel read by <see cref="LocalDeliveryWorker"/>.
/// Queued ids are lost if the API stops, which is fine for local development.
/// </summary>
public sealed class LocalNotificationQueue : INotificationQueue
{
    private readonly Channel<string> _channel = Channel.CreateUnbounded<string>();

    public Task EnqueueAsync(string notificationId, CancellationToken cancellationToken = default) =>
        _channel.Writer.WriteAsync(notificationId, cancellationToken).AsTask();

    public IAsyncEnumerable<string> ReadAllAsync(CancellationToken cancellationToken) =>
        _channel.Reader.ReadAllAsync(cancellationToken);
}
