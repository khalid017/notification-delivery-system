using Microsoft.Extensions.Logging.Abstractions;
using NotificationPlatform.Domain.Constants;
using NotificationPlatform.Domain.DomainModels;
using NotificationPlatform.Services.Abstractions;
using NotificationPlatform.Services.Notifications;
using NSubstitute;
using NSubstitute.ExceptionExtensions;

namespace NotificationPlatform.Services.Tests.Notifications;

public class NotificationServiceTests
{
    private const string NotificationId = "6af8daacb866548119b05e50";
    private static readonly DateTimeOffset Now = new(2026, 11, 21, 10, 0, 0, TimeSpan.Zero);

    private readonly INotificationDataAccess _notifications = Substitute.For<INotificationDataAccess>();
    private readonly INotificationQueue _queue = Substitute.For<INotificationQueue>();
    private readonly NotificationService _service;

    public NotificationServiceTests()
    {
        _service = new NotificationService(
            _notifications, _queue, new TestTimeProvider(Now), NullLogger<NotificationService>.Instance);

        // Inserts set an id, like the real data access.
        _notifications.InsertAsync(Arg.Any<Notification>(), Arg.Any<CancellationToken>())
            .Returns(call =>
            {
                call.Arg<Notification>().Id = NotificationId;
                return Task.CompletedTask;
            });
    }

    [Fact]
    public async Task Create_SavesQueuedNotificationAndEnqueuesItsId()
    {
        var notification = await _service.CreateAsync("tenant-1", "  user@example.com ", "Hello", "Body");

        Assert.NotNull(notification);
        Assert.Equal(NotificationId, notification.Id);
        Assert.Equal("tenant-1", notification.TenantId);
        Assert.Equal("user@example.com", notification.To);
        Assert.Equal(NotificationStatus.Queued, notification.Status);
        Assert.Equal(0, notification.Attempts);
        Assert.Equal(Now.UtcDateTime, notification.CreatedAt);
        Assert.Equal(Now.UtcDateTime, notification.UpdatedAt);
        await _notifications.Received(1).InsertAsync(notification, Arg.Any<CancellationToken>());
        await _queue.Received(1).EnqueueAsync(NotificationId, Arg.Any<CancellationToken>());
        await _notifications.DidNotReceiveWithAnyArgs().UpdateStatusAsync(default!, default!, default, default, default);
    }

    [Fact]
    public async Task Create_WhenEnqueueFails_MarksFailedAndReturnsNull()
    {
        _queue.EnqueueAsync(Arg.Any<string>(), Arg.Any<CancellationToken>())
            .ThrowsAsync(new InvalidOperationException("SQS is unavailable (internal details)"));

        var notification = await _service.CreateAsync("tenant-1", "user@example.com", "Hello", "Body");

        Assert.Null(notification);
        await _notifications.Received(1).UpdateStatusAsync(
            NotificationId, NotificationStatus.Failed, NotificationService.EnqueueFailedError, null, Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task Create_WhenRequestIsCancelledAfterInsert_StillEnqueues()
    {
        using var request = new CancellationTokenSource();
        _notifications.InsertAsync(Arg.Any<Notification>(), Arg.Any<CancellationToken>())
            .Returns(call =>
            {
                call.Arg<Notification>().Id = NotificationId;
                request.Cancel(); // the client disconnects right after the insert
                return Task.CompletedTask;
            });

        var notification = await _service.CreateAsync("tenant-1", "user@example.com", "Hello", "Body", request.Token);

        Assert.NotNull(notification);
        await _queue.Received(1).EnqueueAsync(
            NotificationId, Arg.Is<CancellationToken>(token => !token.CanBeCanceled));
    }
}
