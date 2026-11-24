using System.ComponentModel.DataAnnotations;

namespace NotificationPlatform.Api.DTOs;

/// <summary>Validation rules from BE-02 section 5.7.</summary>
public record SendRequest(
    [Required, EmailAddress, MaxLength(254)] string To,
    [Required, MaxLength(200)] string Subject,
    [Required, MaxLength(10_000)] string Body);

/// <summary>Returned with 202 Accepted.</summary>
public record SendResponse(string Id, string Status);
