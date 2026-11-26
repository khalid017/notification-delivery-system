using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using NotificationPlatform.Services.Auth;
using NotificationPlatform.Services.Dashboard;
using NotificationPlatform.Services.Delivery;
using NotificationPlatform.Services.Notifications;

namespace NotificationPlatform.Services;

public static class ServiceCollectionExtensions
{
    /// <summary>
    /// Registers business services. Options are bound by the hosts that need them
    /// (e.g. <see cref="JwtOptions"/> in the Api only).
    /// </summary>
    public static IServiceCollection AddServices(this IServiceCollection services)
    {
        services.TryAddSingleton(TimeProvider.System);

        services.AddSingleton<TokenService>();
        services.AddSingleton<ApiKeyService>();
        services.AddScoped<AuthService>();
        services.AddScoped<NotificationService>();
        services.AddScoped<DashboardService>();

        return services;
    }

    /// <summary>
    /// Registers <see cref="DeliveryProcessor"/>. Only hosts that deliver email call this (the Worker, and the
    /// API in local mode), together with an <c>IEmailSender</c>.
    /// </summary>
    public static IServiceCollection AddDelivery(this IServiceCollection services)
    {
        services.AddSingleton<DeliveryProcessor>();

        return services;
    }
}
