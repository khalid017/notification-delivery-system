namespace NotificationPlatform.Api.Auth;

/// <summary>
/// Public sign-up switch, bound from the <c>Registration</c> section (<c>Registration__Enabled</c>).
/// Off by default, so production is closed unless someone turns it on. The administrator creates accounts by
/// running the API locally with it on, against the production database (BE-02 section 7).
/// </summary>
public class RegistrationOptions
{
    public const string SectionName = "Registration";

    public const string ClosedMessage = "Registration is closed. Contact the administrator to create an account.";

    public bool Enabled { get; set; }
}
