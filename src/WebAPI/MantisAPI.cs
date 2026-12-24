using FreneticUtilities.FreneticExtensions;
using FreneticUtilities.FreneticToolkit;
using Hardware.Info;
using Newtonsoft.Json.Linq;
using SwarmUI.Accounts;
using SwarmUI.Backends;
using SwarmUI.Core;
using SwarmUI.Text2Image;
using SwarmUI.Utils;
using System.Diagnostics;
using System.IO;
using System.Net.Http;

namespace SwarmUI.WebAPI;

/// <summary>Mantis additions: model usage tracking, and a model Trash with Restore.</summary>
public static class MantisAPI
{
    /// <summary>The model types that the usage log and Trash cover.</summary>
    public static readonly string[] TrackedTypes = ["Stable-Diffusion", "LoRA"];

    /// <summary>File extensions that count as a model file (not a preview or metadata file).</summary>
    public static readonly string[] ModelExtensions = [".safetensors", ".gguf", ".ckpt", ".pt", ".pth", ".sft", ".bin"];

    /// <summary>Hidden folder (dot-prefixed, so the model scanner skips it) inside each model root, used as the Trash.</summary>
    public const string TrashFolderName = ".Mantis_Trash";

    /// <summary>Lock for reading and writing the usage file.</summary>
    public static readonly object UsageLock = new();

    /// <summary>Usage data: key is "type|name", value has "count" and "last_used" (unix seconds).</summary>
    public static JObject Usage = null;

    /// <summary>Where usage data is saved.</summary>
    public static string UsageFilePath => $"{Program.DataDir}/MantisModelUsage.json";

    public static void Register()
    {
        API.RegisterAPICall(MantisModelUsage, false, Permissions.FundamentalModelAccess);
        API.RegisterAPICall(MantisTrashModel, true, Permissions.DeleteModels);
        API.RegisterAPICall(MantisListTrash, false, Permissions.FundamentalModelAccess);
        API.RegisterAPICall(MantisRestoreModel, true, Permissions.DeleteModels);
        API.RegisterAPICall(MantisDeleteFromTrash, true, Permissions.DeleteModels);
        API.RegisterAPICall(MantisUnloadOllama, true, Permissions.ControlMemClean);
        API.RegisterAPICall(MantisGetPrintProgram, false, Permissions.AdminDebug);
        API.RegisterAPICall(MantisSetPrintProgram, true, Permissions.AdminDebug);
        API.RegisterAPICall(MantisPrintWithProgram, true, Permissions.AdminDebug);
        API.RegisterAPICall(MantisSaveCopyAs, true, Permissions.AdminDebug);
        API.RegisterAPICall(MantisGetRamGuard, false, Permissions.ControlMemClean);
        API.RegisterAPICall(MantisSetRamGuard, true, Permissions.ControlMemClean);
        LoadRamGuard();
        Program.TickEvent += RamGuardTick;
        T2IEngine.PreGenerateEvent += RecordGeneration;
    }

    /// <summary>Normalizes a model name for the usage log: forward slashes, no extension, lowercase.</summary>
    public static string NormalizeName(string name)
    {
        name = name.Replace('\\', '/').Trim();
        string lower = name.ToLowerFast();
        foreach (string ext in ModelExtensions)
        {
            if (lower.EndsWith(ext))
            {
                return lower[..^ext.Length];
            }
        }
        return lower;
    }

    /// <summary>Loads the usage file if it hasn't been loaded yet. Must be called inside <see cref="UsageLock"/>.</summary>
    public static void EnsureUsageLoaded()
    {
        if (Usage is not null)
        {
            return;
        }
        try
        {
            Usage = File.Exists(UsageFilePath) ? JObject.Parse(File.ReadAllText(UsageFilePath)) : [];
        }
        catch (Exception ex)
        {
            Logs.Warning($"Mantis could not read the model usage log, starting a new one: {ex.Message}");
            Usage = [];
        }
    }

    /// <summary>Adds one use of a model to the log. Must be called inside <see cref="UsageLock"/>.</summary>
    public static void RecordUse(string type, string name)
    {
        if (string.IsNullOrWhiteSpace(name))
        {
            return;
        }
        string key = $"{type}|{NormalizeName(name)}";
        JObject entry = Usage[key] as JObject;
        if (entry is null)
        {
            entry = new JObject() { ["count"] = 0 };
            Usage[key] = entry;
        }
        entry["count"] = (entry["count"]?.Value<long>() ?? 0) + 1;
        entry["last_used"] = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
    }

    /// <summary>Generation hook: logs the main model and every LoRA used. Never lets an error stop a generation.</summary>
    public static void RecordGeneration(T2IEngine.PreGenerationEventParams param)
    {
        try
        {
            T2IParamInput input = param.UserInput;
            lock (UsageLock)
            {
                EnsureUsageLoaded();
                if (input.TryGet(T2IParamTypes.Model, out T2IModel model) && model is not null)
                {
                    RecordUse("Stable-Diffusion", model.Name);
                }
                if (input.TryGet(T2IParamTypes.Loras, out List<string> loras))
                {
                    foreach (string lora in loras.Distinct())
                    {
                        RecordUse("LoRA", lora);
                    }
                }
                File.WriteAllText(UsageFilePath, Usage.ToString());
            }
        }
        catch (Exception ex)
        {
            Logs.Warning($"Mantis could not log model usage: {ex.Message}");
        }
    }

    /// <summary>Size of a file in bytes, or 0 if it can't be read.</summary>
    public static long SizeOf(string path)
    {
        try
        {
            return new FileInfo(path).Length;
        }
        catch (Exception)
        {
            return 0;
        }
    }

    [API.APIDescription("(Mantis) Lists every checkpoint and LoRA with its size, use count and last-used time.", "\"models\": [{\"type\": \"LoRA\", \"name\": \"x.safetensors\", \"size\": 123, \"count\": 4, \"last_used\": 1700000000}]")]
    public static async Task<JObject> MantisModelUsage(Session session)
    {
        JObject usage;
        lock (UsageLock)
        {
            EnsureUsageLoaded();
            usage = (JObject)Usage.DeepClone();
        }
        JArray list = [];
        foreach (string type in TrackedTypes)
        {
            if (!Program.T2IModelSets.TryGetValue(type, out T2IModelHandler handler))
            {
                continue;
            }
            foreach (T2IModel model in handler.Models.Values)
            {
                if (model.Name.StartsWith("Mantis_Backups/") || !session.User.IsAllowedModel(model.Name))
                {
                    continue;
                }
                JObject entry = usage[$"{type}|{NormalizeName(model.Name)}"] as JObject;
                list.Add(new JObject()
                {
                    ["type"] = type,
                    ["name"] = model.Name,
                    ["title"] = model.Metadata?.Title,
                    ["size"] = SizeOf(model.RawFilePath),
                    ["count"] = entry?["count"]?.Value<long>() ?? 0,
                    ["last_used"] = entry?["last_used"]?.Value<long>() ?? 0
                });
            }
        }
        return new JObject() { ["models"] = list };
    }

    /// <summary>Finds which model root folder a file lives in, or null.</summary>
    public static string RootFor(T2IModelHandler handler, string fullPath)
    {
        foreach (string root in handler.FolderPaths)
        {
            string fullRoot = Path.GetFullPath(root).TrimEnd('/', '\\') + Path.DirectorySeparatorChar;
            if (fullPath.StartsWith(fullRoot, StringComparison.OrdinalIgnoreCase))
            {
                return fullRoot;
            }
        }
        return null;
    }

    /// <summary>Moves a model file and its preview/metadata files to a new place, creating folders as needed.</summary>
    public static void MoveWithAttachments(string from, string to)
    {
        Directory.CreateDirectory(Path.GetDirectoryName(to));
        File.Move(from, to);
        string fromBase = from.BeforeLast('.');
        string toBase = to.BeforeLast('.');
        foreach (string ext in T2IModelHandler.AllModelAttachedExtensions)
        {
            if (File.Exists($"{fromBase}{ext}") && !File.Exists($"{toBase}{ext}"))
            {
                File.Move($"{fromBase}{ext}", $"{toBase}{ext}");
            }
        }
    }

    /// <summary>Removes empty folders from a path upwards, stopping at the given root.</summary>
    public static void RemoveEmptyFolders(string folder, string stopAt)
    {
        try
        {
            string stop = Path.GetFullPath(stopAt).TrimEnd('/', '\\');
            string current = Path.GetFullPath(folder).TrimEnd('/', '\\');
            while (current.Length > stop.Length && current.StartsWith(stop, StringComparison.OrdinalIgnoreCase) && Directory.Exists(current) && !Directory.EnumerateFileSystemEntries(current).Any())
            {
                Directory.Delete(current);
                current = Path.GetDirectoryName(current);
            }
        }
        catch (Exception)
        {
            // Leftover empty folders are harmless.
        }
    }

    /// <summary>Checks a Trash-relative name and turns it into a full path inside that Trash, or null if it tries to escape.</summary>
    public static string SafeTrashPath(string trashDir, string name)
    {
        if (string.IsNullOrWhiteSpace(name) || name.Contains(".."))
        {
            return null;
        }
        string full = Path.GetFullPath(Path.Combine(trashDir, name));
        return full.StartsWith(Path.GetFullPath(trashDir) + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase) ? full : null;
    }

    [API.APIDescription("(Mantis) Moves a model into the hidden Mantis Trash folder, so it can be restored later.", "\"success\": true")]
    public static async Task<JObject> MantisTrashModel(Session session,
        [API.APIParameter("Full name of the model, as listed.")] string modelName,
        [API.APIParameter("Model type, `Stable-Diffusion` or `LoRA`.")] string subtype = "Stable-Diffusion")
    {
        if (!TrackedTypes.Contains(subtype) || !Program.T2IModelSets.TryGetValue(subtype, out T2IModelHandler handler))
        {
            return new JObject() { ["error"] = "Invalid model type." };
        }
        using ManyReadOneWriteLock.ReadClaim claim = Program.RefreshLock.LockRead();
        if (!session.User.IsAllowedModel(modelName) || !handler.Models.TryGetValue(modelName, out T2IModel model))
        {
            return new JObject() { ["error"] = "Model not found." };
        }
        string fullPath = Path.GetFullPath(model.RawFilePath);
        string root = RootFor(handler, fullPath);
        if (root is null)
        {
            return new JObject() { ["error"] = "Could not work out which model folder this model is in." };
        }
        string relative = fullPath[root.Length..];
        string target = Path.Combine(root, TrashFolderName, relative);
        if (File.Exists(target))
        {
            return new JObject() { ["error"] = "A model with that name is already in the Trash. Delete or restore that one first." };
        }
        try
        {
            MoveWithAttachments(fullPath, target);
        }
        catch (Exception ex)
        {
            Logs.Warning($"Mantis could not move {modelName} to the Trash: {ex.Message}");
            return new JObject() { ["error"] = $"Could not move it to the Trash: {ex.Message}" };
        }
        RemoveEmptyFolders(Path.GetDirectoryName(fullPath), root);
        handler.Models.Remove(model.Name, out _);
        Interlocked.Increment(ref ModelsAPI.ModelEditID);
        Logs.Info($"Mantis moved {subtype} model '{modelName}' to the Trash.");
        return new JObject() { ["success"] = true };
    }

    [API.APIDescription("(Mantis) Lists the models in the Mantis Trash.", "\"models\": [{\"type\": \"LoRA\", \"name\": \"x.safetensors\", \"root\": 0, \"size\": 123}]")]
    public static async Task<JObject> MantisListTrash(Session session)
    {
        JArray list = [];
        foreach (string type in TrackedTypes)
        {
            if (!Program.T2IModelSets.TryGetValue(type, out T2IModelHandler handler))
            {
                continue;
            }
            for (int i = 0; i < handler.FolderPaths.Length; i++)
            {
                string trashDir = Path.GetFullPath(Path.Combine(handler.FolderPaths[i], TrashFolderName));
                if (!Directory.Exists(trashDir))
                {
                    continue;
                }
                foreach (string file in Directory.EnumerateFiles(trashDir, "*", SearchOption.AllDirectories))
                {
                    string lower = file.ToLowerFast();
                    if (!ModelExtensions.Any(ext => lower.EndsWith(ext)))
                    {
                        continue;
                    }
                    list.Add(new JObject()
                    {
                        ["type"] = type,
                        ["name"] = Path.GetRelativePath(trashDir, file).Replace('\\', '/'),
                        ["root"] = i,
                        ["size"] = SizeOf(file)
                    });
                }
            }
        }
        return new JObject() { ["models"] = list };
    }

    /// <summary>Finds the Trash folder for a type and root index, or null.</summary>
    public static string TrashDirFor(string subtype, int root, out T2IModelHandler handler, out string rootDir)
    {
        rootDir = null;
        if (!TrackedTypes.Contains(subtype) || !Program.T2IModelSets.TryGetValue(subtype, out handler) || root < 0 || root >= handler.FolderPaths.Length)
        {
            handler = null;
            return null;
        }
        rootDir = Path.GetFullPath(handler.FolderPaths[root]);
        return Path.Combine(rootDir, TrashFolderName);
    }

    [API.APIDescription("(Mantis) Puts a model from the Trash back where it was.", "\"success\": true")]
    public static async Task<JObject> MantisRestoreModel(Session session,
        [API.APIParameter("Name of the model inside the Trash, as listed.")] string modelName,
        [API.APIParameter("Model type, `Stable-Diffusion` or `LoRA`.")] string subtype,
        [API.APIParameter("Which model folder it came from, as listed.")] int root = 0)
    {
        string trashDir = TrashDirFor(subtype, root, out T2IModelHandler handler, out string rootDir);
        string source = trashDir is null ? null : SafeTrashPath(trashDir, modelName);
        if (source is null || !File.Exists(source))
        {
            return new JObject() { ["error"] = "That model is not in the Trash." };
        }
        string target = Path.Combine(rootDir, Path.GetRelativePath(trashDir, source));
        if (File.Exists(target))
        {
            return new JObject() { ["error"] = "A model with that name is already back in your models folder." };
        }
        try
        {
            MoveWithAttachments(source, target);
        }
        catch (Exception ex)
        {
            return new JObject() { ["error"] = $"Could not restore it: {ex.Message}" };
        }
        RemoveEmptyFolders(Path.GetDirectoryName(source), trashDir);
        Interlocked.Increment(ref ModelsAPI.ModelEditID);
        Logs.Info($"Mantis restored {subtype} model '{modelName}' from the Trash.");
        return new JObject() { ["success"] = true };
    }

    [API.APIDescription("(Mantis) Removes a model from the Trash for good, sending it to the Windows Recycle Bin.", "\"success\": true")]
    public static async Task<JObject> MantisDeleteFromTrash(Session session,
        [API.APIParameter("Name of the model inside the Trash, as listed.")] string modelName,
        [API.APIParameter("Model type, `Stable-Diffusion` or `LoRA`.")] string subtype,
        [API.APIParameter("Which model folder it came from, as listed.")] int root = 0)
    {
        string trashDir = TrashDirFor(subtype, root, out _, out _);
        string source = trashDir is null ? null : SafeTrashPath(trashDir, modelName);
        if (source is null || !File.Exists(source))
        {
            return new JObject() { ["error"] = "That model is not in the Trash." };
        }
        try
        {
            Utilities.SendFileToRecycle(source);
            string fileBase = source.BeforeLast('.');
            foreach (string ext in T2IModelHandler.AllModelAttachedExtensions)
            {
                if (File.Exists($"{fileBase}{ext}"))
                {
                    Utilities.SendFileToRecycle($"{fileBase}{ext}");
                }
            }
        }
        catch (Exception ex)
        {
            return new JObject() { ["error"] = $"Could not delete it: {ex.Message}" };
        }
        RemoveEmptyFolders(Path.GetDirectoryName(source), trashDir);
        Logs.Info($"Mantis deleted {subtype} model '{modelName}' from the Trash (sent to the Recycle Bin).");
        return new JObject() { ["success"] = true };
    }

    [API.APIDescription("(Mantis) Asks a local Ollama server to drop every loaded model from memory. Ollama itself keeps running.", "\"unloaded\": 1")]
    public static async Task<JObject> MantisUnloadOllama(Session session,
        [API.APIParameter("Address of the Ollama server.")] string address = "http://localhost:11434")
    {
        address = address.Trim().TrimEnd('/');
        if (!address.StartsWith("http://") && !address.StartsWith("https://"))
        {
            return new JObject() { ["error"] = "The Ollama address must start with http:// or https://" };
        }
        try
        {
            using CancellationTokenSource timeout = new(TimeSpan.FromSeconds(10));
            HttpResponseMessage response = await Utilities.UtilWebClient.GetAsync($"{address}/api/ps", timeout.Token);
            JObject running = (await response.Content.ReadAsStringAsync()).ParseToJson();
            int unloaded = 0;
            if (running["models"] is JArray models)
            {
                foreach (JToken model in models)
                {
                    string name = model["name"]?.ToString();
                    if (string.IsNullOrWhiteSpace(name))
                    {
                        continue;
                    }
                    await Utilities.UtilWebClient.PostJson($"{address}/api/generate", new JObject() { ["model"] = name, ["keep_alive"] = 0 });
                    unloaded++;
                }
            }
            Logs.Info($"Mantis asked Ollama to unload {unloaded} model(s).");
            return new JObject() { ["unloaded"] = unloaded };
        }
        catch (Exception ex)
        {
            return new JObject() { ["error"] = $"Could not reach Ollama at {address}. Is it running? ({ex.Message})" };
        }
    }

    /// <summary>Where the last folder picked in the Download window is remembered, so it opens there next time.</summary>
    public static string LastSaveFolderFilePath => $"{Program.DataDir}/MantisLastSaveFolder.txt";

    [API.APIDescription("(Mantis) Opens a Windows 'Save As' window on this computer so you can pick a folder and name, then saves a copy of the picture there.", "\"file\": \"D:/Art/name.png\"")]
    public static async Task<JObject> MantisSaveCopyAs(Session session,
        [API.APIParameter("Path of the picture inside your output folder, eg `finished/2026-12-21/Wildfire.png`.")] string path)
    {
        if (!OperatingSystem.IsWindows())
        {
            return new JObject() { ["error"] = "The pick-a-folder window only works on Windows." };
        }
        if (string.IsNullOrWhiteSpace(path) || path.Contains(".."))
        {
            return new JObject() { ["error"] = "Invalid picture path." };
        }
        string root = Path.GetFullPath(Utilities.CombinePathWithAbsolute(Environment.CurrentDirectory, session.User.OutputDirectory));
        string file = Path.GetFullPath(UserImageHistoryHelper.GetRealPathFor(session.User, $"{root}/{path}", root));
        if (!File.Exists(file))
        {
            return new JObject() { ["error"] = "Could not find that picture on disk." };
        }
        string startFolder = "";
        try
        {
            startFolder = File.Exists(LastSaveFolderFilePath) ? File.ReadAllText(LastSaveFolderFilePath).Trim() : "";
        }
        catch (Exception)
        {
            // Just start in the default place.
        }
        if (startFolder == "" || !Directory.Exists(startFolder))
        {
            startFolder = Environment.GetFolderPath(Environment.SpecialFolder.MyPictures);
        }
        // The values go in through environment variables, so nothing in a file name can change what the script does.
        string script = "Add-Type -AssemblyName System.Windows.Forms; "
            + "$owner = New-Object System.Windows.Forms.Form; $owner.TopMost = $true; $owner.ShowInTaskbar = $false; "
            + "$d = New-Object System.Windows.Forms.SaveFileDialog; "
            + "$d.Title = 'Mantis - Save a copy'; "
            + "$d.Filter = 'PNG picture (*.png)|*.png|All files (*.*)|*.*'; "
            + "$d.FileName = $env:MANTIS_SAVE_NAME; $d.InitialDirectory = $env:MANTIS_SAVE_DIR; $d.OverwritePrompt = $true; "
            + "if ($d.ShowDialog($owner) -eq [System.Windows.Forms.DialogResult]::OK) { [Console]::Out.Write($d.FileName) }";
        string encoded = Convert.ToBase64String(System.Text.Encoding.Unicode.GetBytes(script));
        ProcessStartInfo start = new("powershell.exe") { UseShellExecute = false, RedirectStandardOutput = true, RedirectStandardError = true, CreateNoWindow = true };
        start.ArgumentList.Add("-NoProfile");
        start.ArgumentList.Add("-STA");
        start.ArgumentList.Add("-NonInteractive");
        start.ArgumentList.Add("-EncodedCommand");
        start.ArgumentList.Add(encoded);
        start.Environment["MANTIS_SAVE_NAME"] = Path.GetFileName(file);
        start.Environment["MANTIS_SAVE_DIR"] = startFolder;
        string chosen;
        try
        {
            using Process p = Process.Start(start);
            Task<string> outRead = p.StandardOutput.ReadToEndAsync();
            Task<string> errRead = p.StandardError.ReadToEndAsync();
            using CancellationTokenSource timeout = new(TimeSpan.FromMinutes(15));
            await p.WaitForExitAsync(timeout.Token);
            chosen = (await outRead).Trim();
            string err = (await errRead).Trim();
            if (err != "")
            {
                Logs.Debug($"Mantis Save As window said: {err}");
            }
        }
        catch (Exception ex)
        {
            return new JObject() { ["error"] = $"Could not open the Save As window: {ex.Message}" };
        }
        if (chosen == "")
        {
            return new JObject() { ["cancelled"] = true };
        }
        try
        {
            File.Copy(file, chosen, true);
            string folder = Path.GetDirectoryName(chosen);
            if (!string.IsNullOrEmpty(folder))
            {
                File.WriteAllText(LastSaveFolderFilePath, folder);
            }
        }
        catch (Exception ex)
        {
            return new JObject() { ["error"] = $"Could not save the copy: {ex.Message}" };
        }
        Logs.Info($"Mantis saved a copy of '{path}' to '{chosen}'.");
        return new JObject() { ["file"] = chosen };
    }

    /// <summary>Where the chosen printing program's path is saved.</summary>
    public static string PrintProgramFilePath => $"{Program.DataDir}/MantisPrintProgram.txt";

    /// <summary>True if the text looks like a Microsoft Store app ID (eg "Publisher.App_abc123!App"), as listed by PowerShell's Get-StartApps.</summary>
    public static bool IsStoreAppId(string text)
    {
        return System.Text.RegularExpressions.Regex.IsMatch(text, "^[A-Za-z0-9._-]+![A-Za-z0-9._-]+$");
    }

    /// <summary>Reads the saved printing program path, or empty if none.</summary>
    public static string ReadPrintProgram()
    {
        try
        {
            return File.Exists(PrintProgramFilePath) ? File.ReadAllText(PrintProgramFilePath).Trim() : "";
        }
        catch (Exception)
        {
            return "";
        }
    }

    [API.APIDescription("(Mantis) Gets the printing program Mantis hands pictures to, if one is set.", "\"program\": \"C:/...exe\"")]
    public static async Task<JObject> MantisGetPrintProgram(Session session)
    {
        return new JObject() { ["program"] = ReadPrintProgram() };
    }

    [API.APIDescription("(Mantis) Sets the printing program (an .exe on this computer). Empty clears it.", "\"success\": true")]
    public static async Task<JObject> MantisSetPrintProgram(Session session,
        [API.APIParameter("Full path to the program's .exe file, or empty to go back to normal browser printing.")] string program)
    {
        program = (program ?? "").Trim().Trim('"').Trim();
        if (program != "")
        {
            if (IsStoreAppId(program))
            {
                // A Microsoft Store app ID (from Get-StartApps), eg Canon PRINT.
            }
            else if (!program.ToLowerFast().EndsWith(".exe"))
            {
                return new JObject() { ["error"] = "That needs to be the program's .exe file, or a Store app ID from Get-StartApps." };
            }
            else if (!File.Exists(program))
            {
                return new JObject() { ["error"] = $"Mantis can't find a program at: {program}" };
            }
        }
        try
        {
            File.WriteAllText(PrintProgramFilePath, program);
        }
        catch (Exception ex)
        {
            return new JObject() { ["error"] = $"Could not save the setting: {ex.Message}" };
        }
        return new JObject() { ["success"] = true };
    }

    [API.APIDescription("(Mantis) Opens one of your output pictures in the chosen printing program.", "\"success\": true")]
    public static async Task<JObject> MantisPrintWithProgram(Session session,
        [API.APIParameter("Path of the picture inside your output folder, eg `finished/2026-12-21/Wildfire.png`.")] string path)
    {
        string program = ReadPrintProgram();
        if (program == "" || (!IsStoreAppId(program) && !File.Exists(program)))
        {
            return new JObject() { ["error"] = "No printing program is set up." };
        }
        if (string.IsNullOrWhiteSpace(path) || path.Contains(".."))
        {
            return new JObject() { ["error"] = "Invalid picture path." };
        }
        string root = Path.GetFullPath(Utilities.CombinePathWithAbsolute(Environment.CurrentDirectory, session.User.OutputDirectory));
        string file = Path.GetFullPath(UserImageHistoryHelper.GetRealPathFor(session.User, $"{root}/{path}", root));
        if (!File.Exists(file))
        {
            return new JObject() { ["error"] = "Could not find that picture on disk." };
        }
        try
        {
            if (IsStoreAppId(program))
            {
                // Store apps can't be handed a file directly, so just open the app; the picture's location goes back to the page to copy.
                ProcessStartInfo start = new("explorer.exe") { UseShellExecute = false };
                start.ArgumentList.Add($"shell:AppsFolder\\{program}");
                Process.Start(start);
            }
            else
            {
                ProcessStartInfo start = new(program) { UseShellExecute = false, WorkingDirectory = Path.GetDirectoryName(program) };
                start.ArgumentList.Add(file);
                Process.Start(start);
            }
        }
        catch (Exception ex)
        {
            return new JObject() { ["error"] = $"Could not open the printing program: {ex.Message}" };
        }
        Logs.Info($"Mantis sent '{path}' to the printing program.");
        return new JObject() { ["success"] = true, ["file"] = file, ["store_app"] = IsStoreAppId(program) };
    }

    /// <summary>Emergency stop: is it on.</summary>
    public static volatile bool RamGuardOn = true;

    /// <summary>Emergency stop: RAM in use (GB) at or above which a generation counts as in danger.</summary>
    public static double RamGuardDangerGb = 31;

    /// <summary>Emergency stop: how long (minutes) RAM must sit stuck at the danger level before the generation is stopped.</summary>
    public static double RamGuardMinutes = 3;

    /// <summary>How much RAM (GB) has to move up or down for it to count as "still moving" (which restarts the timer).</summary>
    public const double RamGuardMovementGb = 0.5;

    /// <summary>When RAM first got stuck at the danger level (TickCount64 ms), or 0 if it isn't.</summary>
    public static long RamGuardStuckSince = 0;

    /// <summary>Lowest and highest RAM (GB) seen since it got stuck.</summary>
    public static double RamGuardLow = 0, RamGuardHigh = 0;

    /// <summary>Unix time of the last emergency stop, and a description of it, for the page to show.</summary>
    public static long RamGuardLastTrip = 0;

    /// <summary>Description of the last emergency stop.</summary>
    public static string RamGuardLastTripMessage = "";

    /// <summary>True while an emergency stop is being carried out, so ticks don't overlap.</summary>
    public static volatile bool RamGuardBusy = false;

    /// <summary>Where emergency stop settings are saved.</summary>
    public static string RamGuardFilePath => $"{Program.DataDir}/MantisRamGuard.json";

    /// <summary>Loads emergency stop settings.</summary>
    public static void LoadRamGuard()
    {
        try
        {
            if (File.Exists(RamGuardFilePath))
            {
                JObject data = JObject.Parse(File.ReadAllText(RamGuardFilePath));
                RamGuardOn = data["on"]?.Value<bool>() ?? true;
                RamGuardDangerGb = data["danger_gb"]?.Value<double>() ?? 31;
                RamGuardMinutes = data["minutes"]?.Value<double>() ?? 3;
            }
        }
        catch (Exception ex)
        {
            Logs.Warning($"Mantis could not read the RAM emergency stop settings: {ex.Message}");
        }
    }

    /// <summary>Resets the "stuck" timer.</summary>
    public static void RamGuardReset()
    {
        RamGuardStuckSince = 0;
    }

    /// <summary>True if any backend is busy generating or loading, or anything is queued.</summary>
    public static bool AnythingGenerating()
    {
        return Program.Backends.QueuedRequests > 0 || Program.Backends.AllBackends.Values.Any(b => b.CheckIsInUseAtAll);
    }

    /// <summary>Runs every second. If a generation is going and RAM has sat stuck at the danger level for too long, stops it and frees memory.</summary>
    public static void RamGuardTick()
    {
        try
        {
            if (!RamGuardOn || RamGuardBusy || !AnythingGenerating())
            {
                RamGuardReset();
                return;
            }
            MemoryStatus mem = SystemStatusMonitor.HardwareInfo?.MemoryStatus;
            if (mem is null || mem.TotalPhysical == 0)
            {
                return;
            }
            double usedGb = (mem.TotalPhysical - mem.AvailablePhysical) / (1024.0 * 1024 * 1024);
            if (usedGb < RamGuardDangerGb)
            {
                RamGuardReset();
                return;
            }
            long now = Environment.TickCount64;
            if (RamGuardStuckSince == 0)
            {
                RamGuardStuckSince = now;
                RamGuardLow = usedGb;
                RamGuardHigh = usedGb;
                return;
            }
            RamGuardLow = Math.Min(RamGuardLow, usedGb);
            RamGuardHigh = Math.Max(RamGuardHigh, usedGb);
            if (RamGuardHigh - RamGuardLow > RamGuardMovementGb)
            {
                // RAM is still moving, so the generation is probably still working. Start the timer again from here.
                RamGuardStuckSince = now;
                RamGuardLow = usedGb;
                RamGuardHigh = usedGb;
                return;
            }
            if (now - RamGuardStuckSince < RamGuardMinutes * 60_000)
            {
                return;
            }
            RamGuardBusy = true;
            RamGuardReset();
            string message = $"RAM sat stuck at {usedGb:0.0} GB (danger level {RamGuardDangerGb:0.#} GB) for {RamGuardMinutes:0.#} minutes, so Mantis stopped the picture and freed memory.";
            Logs.Warning($"Mantis emergency stop: {message}");
            _ = Utilities.RunCheckedTask(async () =>
            {
                try
                {
                    foreach (Session session in Program.Sessions.Sessions.Values.ToArray())
                    {
                        session.Interrupt();
                    }
                    await Task.Delay(2000);
                    List<Task<bool>> tasks = [];
                    foreach (AbstractBackend backend in Program.Backends.RunningBackendsOfType<AbstractBackend>())
                    {
                        tasks.Add(backend.FreeMemory(true));
                    }
                    await Task.WhenAll(tasks);
                    Utilities.CleanRAM();
                    RamGuardLastTripMessage = message;
                    RamGuardLastTrip = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
                }
                finally
                {
                    RamGuardBusy = false;
                }
            }, "Mantis emergency stop");
        }
        catch (Exception ex)
        {
            Logs.Warning($"Mantis RAM guard tick failed: {ex.Message}");
        }
    }

    [API.APIDescription("(Mantis) Gets the RAM emergency stop settings and the last time it stopped a picture.", "\"on\": true, \"danger_gb\": 31, \"minutes\": 3, \"last_trip\": 0, \"last_trip_message\": \"\"")]
    public static async Task<JObject> MantisGetRamGuard(Session session)
    {
        return new JObject()
        {
            ["on"] = RamGuardOn,
            ["danger_gb"] = RamGuardDangerGb,
            ["minutes"] = RamGuardMinutes,
            ["last_trip"] = RamGuardLastTrip,
            ["last_trip_message"] = RamGuardLastTripMessage
        };
    }

    [API.APIDescription("(Mantis) Sets the RAM emergency stop settings.", "\"success\": true")]
    public static async Task<JObject> MantisSetRamGuard(Session session,
        [API.APIParameter("Whether the emergency stop is on.")] bool on,
        [API.APIParameter("RAM in use (GB) that counts as the danger level.")] double danger_gb,
        [API.APIParameter("How many minutes RAM must sit stuck at the danger level before the picture is stopped.")] double minutes)
    {
        RamGuardOn = on;
        RamGuardDangerGb = Math.Clamp(danger_gb, 1, 4096);
        RamGuardMinutes = Math.Clamp(minutes, 0.5, 60);
        RamGuardReset();
        try
        {
            File.WriteAllText(RamGuardFilePath, new JObject() { ["on"] = RamGuardOn, ["danger_gb"] = RamGuardDangerGb, ["minutes"] = RamGuardMinutes }.ToString());
        }
        catch (Exception ex)
        {
            return new JObject() { ["error"] = $"Could not save the setting: {ex.Message}" };
        }
        return new JObject() { ["success"] = true };
    }
}
