using Amazon.SimpleEmailV2;
using Amazon.SimpleEmailV2.Model;
using Microsoft.Extensions.Options;
using NotificationPlatform.Services.Abstractions;

namespace NotificationPlatform.Integrations.Email;

/// <summary>
/// Sends plain-text email through the SES v2 API. Errors are not caught: the SDK exception's message
/// (for example "Email address is not verified...") becomes the delivery attempt's error.
/// </summary>
internal sealed class SesEmailSender(IAmazonSimpleEmailServiceV2 ses, IOptions<EmailOptions> options) : IEmailSender
{
    private const string Charset = "UTF-8";

    public async Task SendAsync(string to, string subject, string body, CancellationToken cancellationToken = default)
    {
        var request = new SendEmailRequest
        {
            FromEmailAddress = options.Value.From,
            Destination = new Destination { ToAddresses = [to] },
            Content = new EmailContent
            {
                Simple = new Message
                {
                    Subject = new Content { Data = subject, Charset = Charset },
                    Body = new Body { Text = new Content { Data = body, Charset = Charset } },
                },
            },
        };

        await ses.SendEmailAsync(request, cancellationToken);
    }
}
