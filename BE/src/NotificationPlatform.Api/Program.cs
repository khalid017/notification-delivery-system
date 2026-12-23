using Amazon.Lambda.AspNetCoreServer.Hosting;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using NotificationPlatform.Api.Auth;
using NotificationPlatform.Api.Middleware;
using NotificationPlatform.Api.Queue;
using NotificationPlatform.Api.Validation;
using NotificationPlatform.DataAccess;
using NotificationPlatform.Integrations;
using NotificationPlatform.Services;
using NotificationPlatform.Services.Abstractions;
using NotificationPlatform.Services.Auth;
using NotificationPlatform.Services.Notifications;

var builder = WebApplication.CreateBuilder(args);

// Layers. Each project registers its own classes; options are validated on startup.
// AWS adapters are registered below, depending on the queue mode.
builder.Services
    .AddServices()
    .AddDataAccess(builder.Configuration);

// Dashboard JWT settings. Bound here, not in AddServices(), because the Worker has no JWT secret.
builder.Services.AddOptions<JwtOptions>()
    .Bind(builder.Configuration.GetSection(JwtOptions.SectionName))
    .ValidateDataAnnotations()
    .ValidateOnStart();

// Per-tenant send limits (B4.5) and the public sign-up switch (B4.4, off unless configured).
// API-only settings: the Worker never creates notifications or tenants.
builder.Services.AddOptions<SendLimitOptions>()
    .Bind(builder.Configuration.GetSection(SendLimitOptions.SectionName))
    .ValidateDataAnnotations()
    .ValidateOnStart();
builder.Services.AddOptions<RegistrationOptions>()
    .Bind(builder.Configuration.GetSection(RegistrationOptions.SectionName));

// Authentication. "Bearer" (dashboard JWT) is the default scheme, used by plain [Authorize].
// "ApiKey" (third-party apps, X-API-Key header) is opted into per endpoint.
builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer()
    .AddScheme<AuthenticationSchemeOptions, ApiKeyAuthenticationHandler>(
        ApiKeyAuthenticationHandler.SchemeName, configureOptions: null);
builder.Services.AddOptions<JwtBearerOptions>(JwtBearerDefaults.AuthenticationScheme)
    .Configure<TokenService>((options, tokenService) =>
    {
        options.MapInboundClaims = false; // keep "sub" and "tenant_id" as written, not mapped to long URIs
        options.TokenValidationParameters = tokenService.CreateValidationParameters(); // one definition (B2.1)
    });

// Queue selection (BE-02 section 1.5). Local mode when Queue:Url is empty: an in-process queue and
// background worker deliver through real SES, so this host also needs the email sender and processor.
if (string.IsNullOrWhiteSpace(builder.Configuration["Queue:Url"]))
{
    builder.Services.AddEmailSender(builder.Configuration).AddDelivery();
    builder.Services.AddSingleton<LocalNotificationQueue>();
    builder.Services.AddSingleton<INotificationQueue>(provider => provider.GetRequiredService<LocalNotificationQueue>());
    builder.Services.AddHostedService<LocalDeliveryWorker>();
}
else
{
    // Production: notification ids go to SQS and the Worker Lambda delivers, so no email sender here.
    builder.Services.AddSqsQueue(builder.Configuration);
}

// Controllers. System.Text.Json uses camelCase by default.
builder.Services.AddControllers(options =>
    {
        // A query or route value of the wrong type (?page=abc): same message as a JSON type mismatch, and the input isn't echoed.
        // "NonProperty" covers action parameters, the other one covers properties of a bound object.
        options.ModelBindingMessageProvider.SetNonPropertyAttemptedValueIsInvalidAccessor(_ => "The value is invalid.");
        options.ModelBindingMessageProvider.SetAttemptedValueIsInvalidAccessor((_, _) => "The value is invalid.");
    })
    // Don't echo raw JSON parser messages (they contain internal type names); use a generic message instead.
    .AddJsonOptions(options => options.AllowInputFormatterExceptionMessages = false)
    .ConfigureApiBehaviorOptions(options =>
    {
        options.InvalidModelStateResponseFactory = ValidationErrorResponse.Create; // 400 -> Error shape
        options.SuppressMapClientErrors = true; // keep NotFound()/Unauthorized() bodiless, see UseStatusCodePages
    });

// Runs the same app inside Lambda behind API Gateway (HTTP API). No effect under Kestrel.
builder.Services.AddAWSLambdaHosting(LambdaEventSource.HttpApi);

var app = builder.Build();

// Create MongoDB indexes once at startup (idempotent; failures are logged, not fatal).
await app.Services.GetRequiredService<MongoIndexInitializer>().EnsureIndexesAsync();

app.UseMiddleware<ExceptionHandlingMiddleware>();        // unhandled exception -> 500 Error shape
app.UseStatusCodePages(ErrorStatusCodePages.WriteAsync); // bodiless 4xx -> Error shape
app.UseAuthentication(); // who is calling (builds HttpContext.User)
app.UseAuthorization();  // may they call this endpoint ([Authorize])

app.MapControllers();

app.Run();
