using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using NexusPlay.Api.Dtos;
using NexusPlay.Api.Services;
using NexusPlay.Core.Interfaces;
using NexusPlay.Core.Models;

namespace NexusPlay.Api.Controllers;

[ApiController]
[Route("api/reviews")]
public class ReviewsController : ControllerBase
{
    private readonly IProductRepository _products;

    public ReviewsController(IProductRepository products)
    {
        _products = products;
    }

    [HttpPost("{productId}")]
    [Authorize]
    public async Task<ActionResult> Submit(string productId, [FromBody] ReviewDto dto, CancellationToken ct)
    {
        var product = await _products.GetAsync(productId, ct);
        if (product is null)
            return NotFound(new { message = "Product not found" });

        if (dto.Rating < 1 || dto.Rating > 5)
            return BadRequest(new { message = "Rating must be between 1 and 5" });

        if (product.Reviews == null)
            product.Reviews = new List<string>();

        product.Reviews.Add($"{dto.UserName}: {dto.Comment} (Rating: {dto.Rating})");

        // Calculate average rating
        double avg = 0;
        if (product.Reviews.Count > 0)
        {
            double sum = 0;
            foreach (var rev in product.Reviews)
            {
                var last = rev.LastIndexOf("(Rating: ", StringComparison.Ordinal);
                if (last >= 0 && rev.EndsWith(")", StringComparison.Ordinal))
                {
                    var ratingStr = rev[(last + 9)..^1];
                    if (int.TryParse(ratingStr, out var r) && r is >= 1 and <= 5)
                        sum += r;
                }
            }
            avg = sum / product.Reviews.Count;
        }

        product.Rating = Math.Round(avg, 1);

        await _products.ReplaceAsync(product, ct);
        return Ok(new { message = "Review submitted", newAverageRating = product.Rating, totalReviews = product.Reviews.Count });
    }

    [HttpGet("{productId}")]
    [AllowAnonymous]
    public async Task<ActionResult> Get(string productId, CancellationToken ct)
    {
        var product = await _products.GetAsync(productId, ct);
        if (product is null)
            return NotFound(new { message = "Product not found" });

        return Ok(new
        {
            averageRating = product.Rating,
            totalReviews = product.Reviews?.Count ?? 0,
            reviews = ParseReviews(product.Reviews),
        });
    }

    /// <summary>
    /// Reviews are stored as "User: comment (Rating: n)" strings on the
    /// product document; this splits them back into structured entries so the
    /// UI can render name / text / rating separately.
    /// </summary>
    private static object ParseReviews(List<string>? reviews)
    {
        if (reviews is null || reviews.Count == 0) return Array.Empty<object>();

        return reviews.Select(r =>
        {
            var rating = 0;
            var text = r;

            var marker = r.LastIndexOf("(Rating: ", System.StringComparison.Ordinal);
            if (marker >= 0 && r.EndsWith(")", System.StringComparison.Ordinal))
            {
                var raw = r[(marker + 9)..^1];
                int.TryParse(raw, out rating);
                text = r[..marker].Trim();
            }

            var sep = text.IndexOf(':');
            if (sep > 0)
            {
                return (object)new
                {
                    userName = text[..sep].Trim(),
                    comment = text[(sep + 1)..].Trim(),
                    rating,
                };
            }

            return (object)new { userName = "", comment = text, rating };
        }).ToArray();
    }
}

public class ReviewDto
{
    public string UserName { get; set; } = "";
    public string Comment { get; set; } = "";
    public int Rating { get; set; }
}
