using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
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
    private readonly IDeliveryLogDataAccess _deliveryLogs = Substitute.For<IDeliveryLogDataAccess>();
    private readonly INotificationQueue _queue = Substitute.For<INotificationQueue>();
    private readonly NotificationService _service;

    public NotificationServiceTests()
    {
        _service = new NotificationService(
            _notifications,
            _deliveryLogs,
            _queue,
            new TestTimeProvider(Now),
            Options.Create(new SendLimitOptions { PerMinute = 10, PerDay = 100 }),
            NullLogger<NotificationService>.Instance);

        // Under both limits unless a test says otherwise (NSubstitute returns 0 for unconfigured counts).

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
        var result = await _service.CreateAsync("tenant-1", "  user@example.com ", "Hello", "Body");

        Assert.Equal(CreateNotificationOutcome.Queued, result.Outcome);
        var notification = result.Notification;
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
    public async Task Create_WhenEnqueueFails_MarksFailedAndReturnsEnqueueFailed()
    {
        _queue.EnqueueAsync(Arg.Any<string>(), Arg.Any<CancellationToken>())
            .ThrowsAsync(new InvalidOperationException("SQS is unavailable (internal details)"));

        var result = await _service.CreateAsync("tenant-1", "user@example.com", "Hello", "Body");

        Assert.Equal(CreateNotificationOutcome.EnqueueFailed, result.Outcome);
        Assert.Null(result.Notification);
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

        var result = await _service.CreateAsync("tenant-1", "user@example.com", "Hello", "Body", request.Token);

        Assert.Equal(CreateNotificationOutcome.Queued, result.Outcome);
        await _queue.Received(1).EnqueueAsync(
            NotificationId, Arg.Is<CancellationToken>(token => !token.CanBeCanceled));
    }

    [Fact]
    public async Task Create_ChecksRollingMinuteAndDayWindows()
    {
        await _service.CreateAsync("tenant-1", "user@example.com", "Hello", "Body");

        await _notifications.Received(1).CountCreatedSinceAsync("tenant-1", Now.UtcDateTime.AddMinutes(-1), Arg.Any<CancellationToken>());
        await _notifications.Received(1).CountCreatedSinceAsync("tenant-1", Now.UtcDateTime.AddHours(-24), Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task Create_WhenPerMinuteLimitReached_ReturnsLimitReachedWithoutSaving()
    {
        _notifications.CountCreatedSinceAsync("tenant-1", Now.UtcDateTime.AddMinutes(-1), Arg.Any<CancellationToken>())
            .Returns(10L);

        var result = await _service.CreateAsync("tenant-1", "user@example.com", "Hello", "Body");

        Assert.Equal(CreateNotificationOutcome.LimitReached, result.Outcome);
        Assert.Null(result.Notification);
        Assert.Equal("Sending limit reached: 10 emails per minute. Try again later.", result.Error);
        await _notifications.DidNotReceiveWithAnyArgs().InsertAsync(default!, default);
        await _queue.DidNotReceiveWithAnyArgs().EnqueueAsync(default!, default);
    }

    [Fact]
    public async Task Create_WhenDailyLimitReached_ReturnsLimitReachedWithoutSaving()
    {
        _notifications.CountCreatedSinceAsync("tenant-1", Now.UtcDateTime.AddMinutes(-1), Arg.Any<CancellationToken>())
            .Returns(0L);
        _notifications.CountCreatedSinceAsync("tenant-1", Now.UtcDateTime.AddHours(-24), Arg.Any<CancellationToken>())
            .Returns(100L);

        var result = await _service.CreateAsync("tenant-1", "user@example.com", "Hello", "Body");

        Assert.Equal(CreateNotificationOutcome.LimitReached, result.Outcome);
        Assert.Equal("Sending limit reached: 100 emails per 24 hours. Try again later.", result.Error);
        await _notifications.DidNotReceiveWithAnyArgs().InsertAsync(default!, default);
        await _queue.DidNotReceiveWithAnyArgs().EnqueueAsync(default!, default);
    }

    [Fact]
    public async Task Create_JustUnderBothLimits_Queues()
    {
        _notifications.CountCreatedSinceAsync("tenant-1", Now.UtcDateTime.AddMinutes(-1), Arg.Any<CancellationToken>())
            .Returns(9L);
        _notifications.CountCreatedSinceAsync("tenant-1", Now.UtcDateTime.AddHours(-24), Arg.Any<CancellationToken>())
            .Returns(99L);

        var result = await _service.CreateAsync("tenant-1", "user@example.com", "Hello", "Body");

        Assert.Equal(CreateNotificationOutcome.Queued, result.Outcome);
    }

    [Fact]
    public async Task List_CapsPageSizeAt100AndPassesStatus()
    {
        var items = new List<Notification> { new() { Id = NotificationId, TenantId = "tenant-1" } };
        _notifications.ListAsync("tenant-1", NotificationStatus.Failed, 2, 100, Arg.Any<CancellationToken>())
            .Returns((items, 150L));

        var result = await _service.ListAsync("tenant-1", NotificationStatus.Failed, page: 2, pageSize: 500);

        Assert.Same(items, result.Items);
        Assert.Equal(2, result.Page);
        Assert.Equal(100, result.PageSize);
        Assert.Equal(150, result.Total);
    }

    [Fact]
    public async Task GetDetails_ReturnsNotificationWithAttempts()
    {
        var notification = new Notification { Id = NotificationId, TenantId = "tenant-1" };
        var attempts = new List<DeliveryLog> { new() { Attempt = 1 }, new() { Attempt = 2 } };
        _notifications.GetByIdAsync("tenant-1", NotificationId, Arg.Any<CancellationToken>()).Returns(notification);
        _deliveryLogs.GetByNotificationAsync(NotificationId, Arg.Any<CancellationToken>()).Returns(attempts);

        var details = await _service.GetDetailsAsync("tenant-1", NotificationId);

        Assert.NotNull(details);
        Assert.Same(notification, details.Notification);
        Assert.Same(attempts, details.Attempts);
    }

    [Fact]
    public async Task GetDetails_WhenNotFoundForTenant_ReturnsNullWithoutReadingLogs()
    {
        // The data access returns null for an unknown id and for another tenant's id alike.
        _notifications.GetByIdAsync("tenant-2", NotificationId, Arg.Any<CancellationToken>()).Returns((Notification?)null);

        var details = await _service.GetDetailsAsync("tenant-2", NotificationId);

        Assert.Null(details);
        await _deliveryLogs.DidNotReceiveWithAnyArgs().GetByNotificationAsync(default!, default);
    }
}
