using Amazon.Lambda.Core;
using Amazon.Lambda.Serialization.SystemTextJson;
using Amazon.Lambda.SQSEvents;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using NotificationPlatform.DataAccess;
using NotificationPlatform.Integrations;
using NotificationPlatform.Services;
using NotificationPlatform.Services.Delivery;

[assembly: LambdaSerializer(typeof(DefaultLambdaJsonSerializer))]

namespace NotificationPlatform.Worker;

/// <summary>
/// The SQS-triggered worker Lambda (BE-02 sections 1.3, 1.4, 6.5). Each message body is a notification id.
/// The attempt number is SQS's <c>ApproximateReceiveCount</c>. A failed attempt throws, so the message is not
/// deleted: SQS shows it again after the visibility timeout (180 s) and moves it to the DLQ after the 3rd receive.
/// Handler: <c>NotificationPlatform.Worker::NotificationPlatform.Worker.Function::FunctionHandler</c>.
/// </summary>
public class Function
{
    /// <summary>Stop a little before Lambda's own timeout, so a slow send is cancelled cleanly instead of killed.</summary>
    private static readonly TimeSpan TimeoutMargin = TimeSpan.FromSeconds(2);

    /// <summary>
    /// Built once per execution environment and reused by every invocation, so the MongoDB and SES clients
    /// (and their connections) stay warm between messages.
    /// </summary>
    private static readonly ServiceProvider Services = BuildServiceProvider();

    private readonly DeliveryProcessor _processor = Services.GetRequiredService<DeliveryProcessor>();
    private readonly ILogger<Function> _logger = Services.GetRequiredService<ILogger<Function>>();

    public async Task FunctionHandler(SQSEvent sqsEvent, ILambdaContext context)
    {
        // The trigger uses batch size 1. With a larger batch, one failing record would retry the whole batch.
        foreach (var record in sqsEvent.Records)
        {
            await ProcessRecordAsync(record, context);
        }
    }

    private async Task ProcessRecordAsync(SQSEvent.SQSMessage record, ILambdaContext context)
    {
        var notificationId = record.Body.Trim();
        var attempt = ReadAttempt(record);

        using var timeout = new CancellationTokenSource(RemainingTimeBeforeTimeout(context));

        var result = await _processor.ProcessAsync(notificationId, attempt, DeliveryProcessor.MaxAttempts, timeout.Token);

        switch (result.Outcome)
        {
            case DeliveryOutcome.Delivered:
                return; // Returning normally lets Lambda delete the message.

            case DeliveryOutcome.Retry:
                _logger.LogWarning("Delivery attempt {Attempt} of {MaxAttempts} failed for notification {NotificationId}: {Error}",
                    attempt, DeliveryProcessor.MaxAttempts, notificationId, result.Error);
                break;

            case DeliveryOutcome.FailedFinal:
                _logger.LogError("Final delivery attempt {Attempt} failed for notification {NotificationId}, it goes to the DLQ: {Error}",
                    attempt, notificationId, result.Error);
                break;
        }

        // Throwing is how a Lambda tells SQS "not processed": the message stays and is retried or dead-lettered.
        // The SES error is already in the delivery log and the line above, so it isn't repeated here.
        throw new InvalidOperationException(
            $"Delivery attempt {attempt} of {DeliveryProcessor.MaxAttempts} failed for notification {notificationId}.");
    }

    /// <summary>SQS counts receives from 1, so it is the attempt number. Missing or invalid: throw, so the message is retried.</summary>
    private static int ReadAttempt(SQSEvent.SQSMessage record)
    {
        if (record.Attributes is not null &&
            record.Attributes.TryGetValue("ApproximateReceiveCount", out var value) &&
            int.TryParse(value, out var attempt) &&
            attempt >= 1)
        {
            return attempt;
        }

        throw new InvalidOperationException($"Message {record.MessageId} has no valid ApproximateReceiveCount.");
    }

    private static TimeSpan RemainingTimeBeforeTimeout(ILambdaContext context)
    {
        var remaining = context.RemainingTime - TimeoutMargin;
        return remaining > TimeSpan.Zero ? remaining : TimeSpan.FromMilliseconds(1);
    }

    private static ServiceProvider BuildServiceProvider()
    {
        // Lambda environment variables: Mongo__ConnectionString, Mongo__Database, Email__From.
        // Region and credentials come from the Lambda environment (AWS_REGION, the execution role).
        var configuration = new ConfigurationBuilder()
            .AddEnvironmentVariables()
            .Build();

        var services = new ServiceCollection();
        services.AddLogging(builder => builder.AddLambdaLogger()); // synchronous: nothing is lost when Lambda freezes
        services
            .AddServices()
            .AddDataAccess(configuration)
            .AddEmailSender(configuration)
            .AddDelivery();

        var provider = services.BuildServiceProvider();

        // ValidateOnStart() only runs by itself inside a Generic Host. Run it here, so a missing setting fails the
        // cold start with a clear options error in CloudWatch instead of failing on the first message.
        provider.GetRequiredService<IStartupValidator>().Validate();

        return provider;
    }
}
