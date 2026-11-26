using System.ComponentModel.DataAnnotations;
using NotificationPlatform.Domain.Constants;

namespace NotificationPlatform.Api.DTOs;

/// <summary>
/// Query string of both notification lists (dashboard and public API), validated once here so the two can't drift
/// apart (BE-02 section 5.7). <c>Status</c> is optional, so <c>null</c> is an allowed value.
/// </summary>
public record NotificationListQuery(
    [AllowedValues(null, NotificationStatus.Queued, NotificationStatus.Processing, NotificationStatus.Delivered,
        NotificationStatus.Failed, ErrorMessage = "Status must be one of: queued, processing, delivered, failed.")]
    string? Status = null,
    [Range(1, int.MaxValue, ErrorMessage = "Page must be at least 1.")] int Page = 1,
    [Range(1, int.MaxValue, ErrorMessage = "Page size must be at least 1.")] int PageSize = 10);
