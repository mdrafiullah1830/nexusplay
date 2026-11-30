using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;

namespace NexusPlay.Api.Services;

public sealed class FacebookAuthService(IConfiguration config, HttpClient http)
{
    private readonly string? _appId = config["Facebook:AppId"]?.Trim();
    private readonly string? _appSecret = config["Facebook:AppSecret"]?.Trim();

    public bool IsConfigured => !string.IsNullOrWhiteSpace(_appId) && !string.IsNullOrWhiteSpace(_appSecret);
    public string? AppId => IsConfigured ? _appId : null;

    public async Task<FacebookIdentity> VerifyAsync(string accessToken, CancellationToken ct)
    {
        if (!IsConfigured || string.IsNullOrWhiteSpace(accessToken) || accessToken.Length > 4096)
            throw new InvalidOperationException("Facebook login is unavailable");

        // Never trust the browser's profile data or a token issued for another app.
        using var debugRequest = new HttpRequestMessage(HttpMethod.Get,
            $"https://graph.facebook.com/debug_token?input_token={Uri.EscapeDataString(accessToken)}");
        debugRequest.Headers.Authorization = new AuthenticationHeaderValue("Bearer", $"{_appId}|{_appSecret}");
        using var debugResponse = await http.SendAsync(debugRequest, ct);
        debugResponse.EnsureSuccessStatusCode();
        using var debug = await debugResponse.Content.ReadFromJsonAsync<JsonDocument>(cancellationToken: ct)
            ?? throw new InvalidOperationException("Empty Facebook response");
        var data = debug.RootElement.GetProperty("data");
        if (!data.GetProperty("is_valid").GetBoolean() ||
            data.GetProperty("app_id").GetString() != _appId ||
            !data.TryGetProperty("user_id", out var userId) ||
            string.IsNullOrWhiteSpace(userId.GetString()))
            throw new InvalidOperationException("Invalid Facebook token");

        using var profileRequest = new HttpRequestMessage(HttpMethod.Get,
            "https://graph.facebook.com/me?fields=id,name,email");
        profileRequest.Headers.Authorization = new AuthenticationHeaderValue("Bearer", accessToken);
        using var profileResponse = await http.SendAsync(profileRequest, ct);
        profileResponse.EnsureSuccessStatusCode();
        using var profile = await profileResponse.Content.ReadFromJsonAsync<JsonDocument>(cancellationToken: ct)
            ?? throw new InvalidOperationException("Empty Facebook profile");
        var root = profile.RootElement;
        var id = root.GetProperty("id").GetString();
        if (id != userId.GetString()) throw new InvalidOperationException("Facebook identity mismatch");
        var email = root.TryGetProperty("email", out var e) ? e.GetString()?.Trim().ToLowerInvariant() : null;
        var name = root.TryGetProperty("name", out var n) ? n.GetString()?.Trim() : null;
        return new FacebookIdentity(id!, email, string.IsNullOrWhiteSpace(name) ? "Facebook user" : name);
    }
}

public sealed record FacebookIdentity(string Subject, string? Email, string Name);
