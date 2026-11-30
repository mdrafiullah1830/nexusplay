using System.Net;
using System.Text;
using System.Text.Json;
using Microsoft.Extensions.Configuration;
using NexusPlay.Api.Services;

namespace NexusPlay.Api.Tests;

public class FacebookAuthTests
{
    [Theory]
    [InlineData("other-app", false)]
    [InlineData("ctrlzonebd-app", true)]
    public async Task VerifiesTokenBelongsToOurAppBeforeReadingProfile(string appId, bool valid)
    {
        var config = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["Facebook:AppId"] = "ctrlzonebd-app",
            ["Facebook:AppSecret"] = "test-secret",
        }).Build();
        var handler = new StubHandler(request =>
        {
            if (request.RequestUri!.AbsolutePath == "/debug_token")
            {
                Assert.Equal("Bearer", request.Headers.Authorization?.Scheme);
                Assert.Equal("ctrlzonebd-app|test-secret", request.Headers.Authorization?.Parameter);
                return Json(JsonSerializer.Serialize(new { data = new { is_valid = true, app_id = appId, user_id = "facebook-123" } }));
            }
            Assert.True(valid, "A token for another app must not reach the profile endpoint");
            return Json(JsonSerializer.Serialize(new { id = "facebook-123", email = "test@example.com", name = "Tester" }));
        });
        var service = new FacebookAuthService(config, new HttpClient(handler));

        if (valid)
        {
            var identity = await service.VerifyAsync("user-token", CancellationToken.None);
            Assert.Equal("facebook-123", identity.Subject);
            Assert.Equal("test@example.com", identity.Email);
        }
        else
            await Assert.ThrowsAsync<InvalidOperationException>(() =>
                service.VerifyAsync("user-token", CancellationToken.None));
    }

    private static HttpResponseMessage Json(string value) => new(HttpStatusCode.OK)
    {
        Content = new StringContent(value, Encoding.UTF8, "application/json"),
    };

    private sealed class StubHandler(Func<HttpRequestMessage, HttpResponseMessage> respond) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken ct) =>
            Task.FromResult(respond(request));
    }
}
