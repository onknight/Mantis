using Microsoft.AspNetCore.Html;

namespace SwarmUI.WebAPI;

/// <summary>
/// Registry class for API keys for upstream APIs, for which the keys are tracked per-user.
/// </summary>
public static class UserUpstreamApiKeys
{
    /// <summary>Info about a valid API Key type.</summary>
    /// <param name="KeyType">Short ID for data storage, eg 'stability_api'. Keep it very simple.</param>
    /// <param name="JSPrefix">JavaScript input prefix, eg 'stability'. Keep it very simple.</param>
    /// <param name="Title">Clear simple user-readable title, eg 'Stability AI'.</param>
    /// <param name="CreateLink">Link for where to create the API key, or to docs about it.</param>
    /// <param name="InfoHtml">Info about the key. Specify what it's for, when the user would want to use it, etc.</param>
    public record class ApiKeyInfo(string KeyType, string JSPrefix, string Title, string CreateLink, HtmlString InfoHtml);

    /// <summary>The actual registry.</summary>
    public static ConcurrentDictionary<string, ApiKeyInfo> KeysByType = [];

    /// <summary>Register an API key.</summary>
    public static void Register(ApiKeyInfo keyInfo)
    {
        if (!KeysByType.TryAdd(keyInfo.KeyType, keyInfo))
        {
            throw new ArgumentException($"Key with type '{keyInfo.KeyType}' already registered.");
        }
    }

    static UserUpstreamApiKeys()
    {
        Register(new("civitai_api", "civitai", "Civitai", "https://civitai.com/user/account", new("Mantis uses this key for the <a href=\"#\" onclick=\"getRequiredElementById('utilitiestabbutton').click();getRequiredElementById('mantiscivitaitabbutton').click();\">Civitai</a> tab in Utilities, so you can download models that need a <a href=\"https://civitai.com/\" target=\"_blank\" rel=\"noreferrer noopener\">Civitai</a> account.\n<br>Tip: give the key a Buzz spend limit of zero, since Mantis never spends Buzz.")));
        // Mantis: Hugging Face key removed (Mantis only downloads from Civitai).
    }
}
