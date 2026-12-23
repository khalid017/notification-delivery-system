using Amazon.SimpleEmailV2;
using Amazon.SQS;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using NotificationPlatform.Integrations.Email;
using NotificationPlatform.Integrations.Queue;
using NotificationPlatform.Services.Abstractions;

namespace NotificationPlatform.Integrations;

/// <summary>
/// One registration method per AWS adapter, so each host registers (and validates the settings of) only
/// what it uses: the API Lambda in production never sends email and has no <c>Email__From</c>.
/// </summary>
public static class ServiceCollectionExtensions
{
    /// <summary>
    /// Registers <see cref="IEmailSender"/> backed by SES. Used by the Worker, and by the API in local mode.
    /// The SES client uses the default AWS credential chain and region: your profile locally, the IAM role in Lambda.
    /// </summary>
    public static IServiceCollection AddEmailSender(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddOptions<EmailOptions>()
            .Bind(configuration.GetSection(EmailOptions.SectionName))
            .ValidateDataAnnotations()
            .ValidateOnStart();

        services.AddSingleton<IAmazonSimpleEmailServiceV2>(_ => new AmazonSimpleEmailServiceV2Client());
        services.AddSingleton<IEmailSender, SesEmailSender>();

        return services;
    }

    /// <summary>
    /// Registers <see cref="INotificationQueue"/> backed by SQS. Used by the API in production (<c>Queue__Url</c> set).
    /// The SQS client uses the default AWS credential chain and region: the IAM role and <c>AWS_REGION</c> in Lambda.
    /// </summary>
    public static IServiceCollection AddSqsQueue(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddOptions<QueueOptions>()
            .Bind(configuration.GetSection(QueueOptions.SectionName))
            .ValidateDataAnnotations()
            .ValidateOnStart();

        services.AddSingleton<IAmazonSQS>(_ => new AmazonSQSClient());
        services.AddSingleton<INotificationQueue, SqsNotificationQueue>();

        return services;
    }
}
