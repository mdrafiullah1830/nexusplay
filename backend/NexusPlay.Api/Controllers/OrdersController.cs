using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.Extensions.Logging;
using NexusPlay.Api.Dtos;
using NexusPlay.Api.Services;
using NexusPlay.Core.Interfaces;
using NexusPlay.Core.Models;

namespace NexusPlay.Api.Controllers;

[ApiController]
[Route("api/orders")]
public class OrdersController : ControllerBase
{
    private readonly IOrderRepository _orders;
    private readonly IProductRepository _products;
    private readonly OrderEventService _events;
    private readonly IEmailService _emails;
    private readonly ISmsService _sms;
    private readonly ILogger<OrdersController> _logger;

    private const decimal FreeDeliveryThreshold = 5000;
    private const decimal StandardDeliveryFee = 120;

    public OrdersController(IOrderRepository orders, IProductRepository products,
        OrderEventService events, IEmailService emails, ISmsService sms,
        ILogger<OrdersController> logger)
    {
        _orders = orders;
        _products = products;
        _events = events;
        _emails = emails;
        _sms = sms;
        _logger = logger;
    }

    [HttpPost]
    [EnableRateLimiting("OrderPolicy")]
    public async Task<ActionResult<Order>> Place(PlaceOrderRequest req, CancellationToken ct)
    {
        var idempotencyKey = Request.Headers["Idempotency-Key"].ToString();
        if (idempotencyKey.Length > 0 &&
            !Regex.IsMatch(
                idempotencyKey,
                @"^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-4[0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$"))
            return BadRequest(new { message = "Idempotency-Key must be a UUIDv4" });

        if (req.Customer is null || string.IsNullOrWhiteSpace(req.Customer.Name) ||
            string.IsNullOrWhiteSpace(req.Customer.Phone) ||
            string.IsNullOrWhiteSpace(req.Customer.Address))
            return BadRequest(new { message = "Customer name, phone and address are required" });

        if (req.Items is null || req.Items.Count == 0 || req.Items.Count > 50)
            return BadRequest(new { message = "Cart must contain between 1 and 50 lines" });

        var phone = System.Text.RegularExpressions.Regex.Replace(req.Customer.Phone, @"[\s-]", "");
        if (!System.Text.RegularExpressions.Regex.IsMatch(phone, @"^01[3-9][0-9]{8}$"))
            return BadRequest(new { message = "Invalid Bangladeshi phone number" });

        var method = req.PaymentMethod?.ToLowerInvariant();
        if (method is not ("cod" or "bkash"))
            return BadRequest(new { message = "Payment method must be 'cod' or 'bkash'" });

        var userId = User.Identity?.IsAuthenticated == true
            ? (User.FindFirstValue("sub") ?? User.FindFirstValue(ClaimTypes.NameIdentifier))
            : null;
        var keyHash = idempotencyKey.Length == 0 ? null
            : Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(idempotencyKey)));
        if (keyHash is not null)
        {
            var existing = await _orders.FindByIdempotencyKeyAsync(keyHash, ct);
            if (existing is not null)
            {
                if (!MatchesOriginalRequest(existing, req, phone, method, userId))
                    return Conflict(new { message = "This idempotency key was already used for a different order." });
                return CreatedAtAction(nameof(Track), new { orderNo = existing.OrderNo }, existing);
            }
        }

        var items = new List<OrderItem>();
        var seen = new HashSet<(string, string?)>();
        foreach (var line in req.Items)
        {
            if (line is null || string.IsNullOrWhiteSpace(line.ProductId) || line.Qty < 1 || line.Qty > 50)
                return BadRequest(new { message = "Invalid cart line or quantity" });
            var qty = line.Qty;
            var colour = string.IsNullOrWhiteSpace(line.Colour) ? null : line.Colour.Trim();
            if (!seen.Add((line.ProductId, colour)))
                return BadRequest(new { message = "Duplicate cart line" });
            var product = await _products.GetAsync(line.ProductId, ct);
            if (product is null)
                return BadRequest(new { message = $"Product not found: {line.ProductId}" });

            if (product.Stock == "out-of-stock")
                return BadRequest(new { message = $"'{product.Name}' is out of stock" });

            if (product.Price <= 0 || (product.Colours?.Count > 0 && (colour is null || !product.Colours.Contains(colour))) || (colour is not null && !(product.Colours?.Contains(colour) ?? false)))
                return BadRequest(new { message = "Invalid product price or colour selection" });

            items.Add(new OrderItem
            {
                ProductId = product.Id,
                Name = product.Name,
                Brand = product.Brand,
                Category = product.Category,
                Price = product.Price,
                Qty = qty,
                Colour = colour,
            });
        }

        var subtotal = items.Sum(i => i.Price * i.Qty);
        var deliveryFee = subtotal >= FreeDeliveryThreshold ? 0 : StandardDeliveryFee;

        if (req.ExpectedTotal is decimal expected && expected != subtotal + deliveryFee)
            return Conflict(new { message = "Prices changed. Review your cart before placing the order." });

        var order = new Order
        {
            OrderNo = GenerateOrderNo(),
            UserId = userId,
            Customer = new CustomerInfo
            {
                Name = req.Customer.Name.Trim(),
                Phone = phone,
                Email = req.Customer.Email?.Trim(),
                Address = req.Customer.Address.Trim(),
                City = req.Customer.City?.Trim(),
                Area = req.Customer.Area?.Trim(),
                Note = req.Customer.Note?.Trim(),
            },
            Items = items,
            Subtotal = subtotal,
            DeliveryFee = deliveryFee,
            Total = subtotal + deliveryFee,
            PaymentMethod = method,
            BkashTrxId = method == "bkash" ? req.BkashTrxId?.Trim() : null,
            Status = method == "bkash" ? "awaiting-verification" : "pending",
        };

        string? fingerprint = null;
        if (idempotencyKey.Length > 0)
        {
            fingerprint = Fingerprint(order);
            order.IdempotencyKey = keyHash;
            order.RequestFingerprint = fingerprint;
        }

        order.Tracking.Add(new TrackingEvent
        {
            Status = order.Status,
            Note = method == "bkash"
                ? (string.IsNullOrWhiteSpace(order.BkashTrxId) ? "Order placed — awaiting bKash payment" : "bKash payment submitted — awaiting verification")
                : "Order placed (Cash on Delivery)",
            At = DateTime.UtcNow,
        });

        var created = true;
        if (order.IdempotencyKey is null)
        {
            await _orders.CreateAsync(order, ct);
        }
        else
        {
            var result = await _orders.CreateOrGetAsync(order, ct);
            order = result.Order;
            created = result.Created;
            if (!string.Equals(order.RequestFingerprint, fingerprint, StringComparison.Ordinal))
                return Conflict(new { message = "This idempotency key was already used for a different order." });
        }

        if (created)
        {
            try
            {
                await SendOrderConfirmation(order);
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Order confirmation failed for {OrderNo}", order.OrderNo);
            }
        }

        return CreatedAtAction(nameof(Track), new { orderNo = order.OrderNo }, order);
    }

    [HttpPost("{orderNo}/bkash")]
    [EnableRateLimiting("OrderPolicy")]
    public async Task<IActionResult> SubmitBkash(string orderNo, BkashSubmissionRequest req, CancellationToken ct)
    {
        var phone = Regex.Replace(req.Phone ?? "", @"[\s-]", "");
        var transactionId = (req.TransactionId ?? "").Trim();
        if (!Regex.IsMatch(phone, @"^01[3-9][0-9]{8}$") ||
            !Regex.IsMatch(transactionId, @"^[A-Za-z0-9]{6,32}$"))
            return BadRequest(new { message = "Enter a valid phone number and bKash transaction ID." });
        var no = orderNo.Trim().ToUpperInvariant();
        var order = await _orders.FindAsync(no, phone, ct);
        if (order is null) return NotFound(new { message = "Order not found." });
        if (order.PaymentMethod != "bkash" || order.Status != "awaiting-verification")
            return Conflict(new { message = "This order cannot accept a transaction ID." });
        if (string.Equals(order.BkashTrxId, transactionId, StringComparison.OrdinalIgnoreCase)) return NoContent();
        if (!string.IsNullOrWhiteSpace(order.BkashTrxId) || !await _orders.SubmitBkashAsync(no, phone, transactionId, ct))
            return Conflict(new { message = "A transaction ID has already been submitted. Please contact support." });
        return NoContent();
    }

    private async Task SendOrderConfirmation(Order order)
    {
        var email = order.Customer.Email;
        var phone = order.Customer.Phone;

        // Email confirmation
        if (!string.IsNullOrEmpty(email))
        {
            var subject = "CtrlZoneBD Order Confirmation";
            var customerName = System.Net.WebUtility.HtmlEncode(order.Customer.Name);
            var address = System.Net.WebUtility.HtmlEncode(order.Customer.Address);
            var city = System.Net.WebUtility.HtmlEncode(order.Customer.City);
            var area = System.Net.WebUtility.HtmlEncode(order.Customer.Area);
            var contact = System.Net.WebUtility.HtmlEncode(order.Customer.Email);
            var body = $"""
               <html>
                 <body>
                   <h2>🎉 Thank you for your order, {customerName}!</h2>
                   <p>Your order has been received.</p>
                   <table style="border-collapse: collapse; width: 100%; margin: 20px 0;">
                     <tr><td style="padding: 8px;"><strong>Order Number</strong></td><td style="padding: 8px;"><strong>{order.OrderNo}</strong></td></tr>
                     <tr><td style="padding: 8px;"><strong>Payment Method</strong></td><td style="padding: 8px;">{order.PaymentMethod}</td></tr>
                     <tr><td style="padding: 8px;"><strong>Total</strong></td><td style="padding: 8px;">BDT {order.Total:N2}</td></tr>
                   </table>
                   <p><strong>Track your order:</strong> <a href="https://ctrlzonebd.com/track.html?orderNo={order.OrderNo}">https://ctrlzonebd.com/track.html?orderNo={order.OrderNo}</a></p>
                   <p><strong>Delivery:</strong> {address}{(order.Customer.City != null ? $", {city}" : "")}{(order.Customer.Area != null ? $", {area}" : "")}</p>
                   {(order.Customer.Email != null ? $"<p><strong>Contact:</strong> {contact}</p>" : "")}
                 </body>
               </html>
               """;

            try
            {
                await _emails.SendAsync(email, subject, body);
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Order confirmation email failed for {OrderNo}", order.OrderNo);
            }
        }

        // SMS confirmation
        if (!string.IsNullOrEmpty(phone))
        {
            var smsBody = $"CtrlZoneBD Order Confirmed: {order.OrderNo} · Total BDT {order.Total:N2}";
            await _sms.SendAsync(phone, smsBody);
        }
    }

    [HttpGet("track")]
    public async Task<ActionResult<Order>> Track([FromQuery] string orderNo,
        [FromQuery] string phone, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(orderNo) || string.IsNullOrWhiteSpace(phone) || !System.Text.RegularExpressions.Regex.IsMatch(phone.Trim(), @"^01[3-9][0-9]{8}$"))
            return BadRequest(new { message = "orderNo and phone are required" });

        Response.Headers["Cache-Control"] = "no-store";
        var order = await _orders.FindAsync(orderNo, phone, ct);
        return order is null
            ? NotFound(new { message = "No order found for that order number and phone number" })
            : Ok(order);
    }

    // Tracking uses the verified order-and-phone endpoint instead of a public SSE stream.

    [Authorize]
    [HttpGet("my")]
    public async Task<ActionResult<PagedResult<Order>>> My([FromQuery] int page = 1,
        CancellationToken ct = default)
    {
        var userId = User.FindFirstValue("sub") ?? User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (string.IsNullOrEmpty(userId)) return Unauthorized();

        return Ok(await _orders.SearchAsync(new OrderQuery { UserId = userId, Page = page, PageSize = 20 }, ct));
    }

    private static string GenerateOrderNo()
    {
        var stamp = DateTime.UtcNow.ToString("yyMMdd");
        var suffix = Convert.ToHexString(RandomNumberGenerator.GetBytes(5));
        return $"NP{stamp}{suffix}";
    }

    private static bool MatchesOriginalRequest(Order existing, PlaceOrderRequest req, string phone,
        string method, string? userId)
    {
        if (req.ExpectedTotal is decimal total && total != existing.Total) return false;
        if (req.Items.Count != existing.Items.Count) return false;
        for (var i = 0; i < req.Items.Count; i++)
        {
            var line = req.Items[i];
            var item = existing.Items[i];
            var colour = string.IsNullOrWhiteSpace(line?.Colour) ? null : line.Colour.Trim();
            if (line is null || line.ProductId != item.ProductId || line.Qty != item.Qty || colour != item.Colour)
                return false;
        }

        var original = new Order
        {
            UserId = userId,
            Customer = new CustomerInfo
            {
                Name = req.Customer.Name.Trim(), Phone = phone, Email = req.Customer.Email?.Trim(),
                Address = req.Customer.Address.Trim(), City = req.Customer.City?.Trim(),
                Area = req.Customer.Area?.Trim(), Note = req.Customer.Note?.Trim(),
            },
            Items = existing.Items,
            PaymentMethod = method,
            BkashTrxId = method == "bkash" ? req.BkashTrxId?.Trim() : null,
            Subtotal = existing.Subtotal, DeliveryFee = existing.DeliveryFee, Total = existing.Total,
        };
        return string.Equals(existing.RequestFingerprint, Fingerprint(original), StringComparison.Ordinal);
    }

    private static string Fingerprint(Order order)
    {
        var canonical = JsonSerializer.Serialize(new
        {
            order.UserId,
            order.Customer,
            order.Items,
            order.PaymentMethod,
            order.BkashTrxId,
            order.Subtotal,
            order.DeliveryFee,
            order.Total,
        }, new JsonSerializerOptions(JsonSerializerDefaults.Web));
        return Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(canonical)));
    }
}
