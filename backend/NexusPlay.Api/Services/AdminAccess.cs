namespace NexusPlay.Api.Services;

public static class AdminAccess
{
    public const string Email = "ctrlzonebd@gmail.com";

    public static bool IsGoogleAdmin(string email, string authMethod) =>
        authMethod == "google" &&
        string.Equals(email.Trim(), Email, StringComparison.OrdinalIgnoreCase);
}
