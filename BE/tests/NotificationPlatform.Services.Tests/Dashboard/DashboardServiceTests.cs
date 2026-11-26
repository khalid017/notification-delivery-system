using NotificationPlatform.Domain.Constants;
using NotificationPlatform.Services.Abstractions;
using NotificationPlatform.Services.Dashboard;
using NSubstitute;

namespace NotificationPlatform.Services.Tests.Dashboard;

public class DashboardServiceTests
{
    [Fact]
    public async Task GetStats_CountsEachStatusForTenant()
    {
        var notifications = Substitute.For<INotificationDataAccess>();
        notifications.CountByStatusAsync("tenant-1", NotificationStatus.Queued, Arg.Any<CancellationToken>()).Returns(1L);
        notifications.CountByStatusAsync("tenant-1", NotificationStatus.Processing, Arg.Any<CancellationToken>()).Returns(2L);
        notifications.CountByStatusAsync("tenant-1", NotificationStatus.Delivered, Arg.Any<CancellationToken>()).Returns(3L);
        notifications.CountByStatusAsync("tenant-1", NotificationStatus.Failed, Arg.Any<CancellationToken>()).Returns(4L);

        var stats = await new DashboardService(notifications).GetStatsAsync("tenant-1");

        Assert.Equal(new NotificationStats(Queued: 1, Processing: 2, Delivered: 3, Failed: 4), stats);
    }
}
