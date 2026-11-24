using System.ComponentModel.DataAnnotations;

namespace NotificationPlatform.Integrations.Email;

/// <summary>Bound from the <c>Email</c> section (<c>Email__From</c>). Only hosts that send email bind it.</summary>
public class EmailOptions
{
    public const string SectionName = "Email";

    /// <summary>The SES-verified sender address.</summary>
    [Required, EmailAddress]
    public string From { get; set; } = string.Empty;
}
