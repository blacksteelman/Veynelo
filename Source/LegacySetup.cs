using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using Microsoft.Win32;
using System.Windows.Forms;

[assembly: AssemblyTitle("VEYNELO migration setup")]
[assembly: AssemblyDescription("VEYNELO installer and migration helper")]
[assembly: AssemblyCompany("VEYNELO")]
[assembly: AssemblyProduct("VEYNELO")]
[assembly: AssemblyCopyright("Copyright (c) VEYNELO")]
[assembly: AssemblyFileVersion("__RELEASE_VERSION__")]

internal static class LegacySetup
{
    private const string KeyName = "update-public-key.txt";
    private const string Loader = "WebView2Loader.dll";
    private const string Audio = "Voxora.ProcessAudio.exe";
    private const string AddressUpgrade = "veynelo-address.exe";
    private const string Client = "VEYNELO.exe";
    private static readonly string[] Payload = { Client, Loader, Audio, AddressUpgrade, KeyName };
    private static readonly Assembly Package = Assembly.GetExecutingAssembly();
    private static readonly bool Embedded = Package.GetManifestResourceInfo(Client) != null;

    private static readonly string[] PayloadDigests = {
        "__CLIENT_SHA256__", "__LOADER_SHA256__", "__AUDIO_SHA256__", "__ADDRESS_SHA256__", "__PUBLIC_KEY_SHA256__"
    };

    [STAThread]
    private static int Main(string[] args)
    {
        bool silent = args.Any(arg => String.Equals(arg, "/S", StringComparison.OrdinalIgnoreCase));
        bool restart = !silent || args.Contains("--force-run");
        try
        {
            int folderIndex = Array.IndexOf(args, "--install-dir");
            string portable = Environment.GetEnvironmentVariable("PORTABLE_EXECUTABLE_FILE");
            string target;
            if (folderIndex >= 0)
            {
                if (folderIndex + 1 >= args.Length || !Path.IsPathRooted(args[folderIndex + 1]))
                    throw new ArgumentException("Укажи полный путь к папке установки.");
                target = Path.Combine(Path.GetFullPath(args[folderIndex + 1]), Client);
            }
            else
            {
                target = FindClient(portable, !silent);
                if (target == null)
                {
                    if (Embedded && !silent)
                    {
                        using (var picker = new FolderBrowserDialog {
                            Description = "Выбери папку установленного VEYNELO.",
                            ShowNewFolderButton = false
                        })
                        {
                            if (picker.ShowDialog() != DialogResult.OK) return 0;
                            target = Path.Combine(picker.SelectedPath, Client);
                            if (!File.Exists(target)) target = Path.Combine(picker.SelectedPath, "Voxora.exe");
                        }
                    }
                    else
                    {
                        if (silent)
                            throw new InvalidOperationException("Не найден установленный клиент VEYNELO 14–16. Открой установщик вручную.");
                        target = Path.Combine(LocalPrograms(), "VEYNELO", Client);
                    }
                }
            }
            if (Embedded && !IsClient(target, true))
                throw new InvalidOperationException("В выбранной папке нет установленного VEYNELO.");
            if (!Embedded && !silent && !args.Contains("--confirmed") && MessageBox.Show(
                (File.Exists(target) ? "Обновить VEYNELO в этой папке?" : "Установить VEYNELO для текущего пользователя?") +
                Environment.NewLine + Path.GetDirectoryName(target), "Установка VEYNELO",
                MessageBoxButtons.OKCancel, MessageBoxIcon.Information, MessageBoxDefaultButton.Button1) != DialogResult.OK)
                return 0;
            Directory.CreateDirectory(Path.GetDirectoryName(target));
            Install(target, restart);
            if (!Embedded && folderIndex < 0 && !String.Equals(portable, target, StringComparison.OrdinalIgnoreCase))
                RegisterShortcut(target);
            return 0;
        }
        catch (Exception error)
        {
            Log(error.Message);
            if (!silent) MessageBox.Show(error.Message, "Не удалось установить VEYNELO",
                MessageBoxButtons.OK, MessageBoxIcon.Error);
            return 1;
        }
    }

    private static void Log(string message)
    {
        try
        {
            string path = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "VEYNELO17");
            Directory.CreateDirectory(path);
            File.AppendAllText(Path.Combine(path, "migration.log"), DateTime.UtcNow.ToString("u") + " " + message + Environment.NewLine);
        }
        catch (IOException) {}
        catch (UnauthorizedAccessException) {}
    }

    private static string LocalPrograms()
    {
        return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs");
    }

    private static bool CanWriteDirectory(string folder)
    {
        try
        {
            if (String.IsNullOrEmpty(folder) || !Directory.Exists(folder)) return false;
            string probe = Path.Combine(folder, ".veynelo-write-" + Guid.NewGuid().ToString("N"));
            using (File.Create(probe, 1, FileOptions.DeleteOnClose)) {}
            return true;
        }
        catch (UnauthorizedAccessException) { return false; }
        catch (IOException) { return false; }
    }

    private static string FindClient(string portable, bool includeRust)
    {
        if (IsClient(portable, includeRust) && CanWriteDirectory(Path.GetDirectoryName(portable)))
            return Path.GetFullPath(portable);
        var candidates = new List<string>();
        // Installers appear in either hive and may register DisplayIcon without InstallLocation.
        foreach (var hive in new[] { Registry.CurrentUser, Registry.LocalMachine })
        using (var uninstall = hive.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Uninstall"))
        {
            if (uninstall == null) continue;
            foreach (string name in uninstall.GetSubKeyNames())
            using (var entry = uninstall.OpenSubKey(name))
            {
                if (entry == null) continue;
                string display = entry.GetValue("DisplayName") as string ?? "";
                if (!Regex.IsMatch(display.Trim(), @"\A(?:VEYNELO|Voxora)(?:\s+[0-9.]+)?\z", RegexOptions.IgnoreCase)) continue;
                string location = entry.GetValue("InstallLocation") as string;
                if (!String.IsNullOrWhiteSpace(location)) AddFolder(candidates, location.Trim().Trim('"'));
                string icon = entry.GetValue("DisplayIcon") as string;
                if (!String.IsNullOrWhiteSpace(icon))
                    candidates.Add(Regex.Replace(icon.Trim(), @",\s*-?\d+\z", "").Trim('"'));
            }
        }
        AddFolder(candidates, Path.Combine(LocalPrograms(), "VEYNELO"));
        AddFolder(candidates, Path.Combine(LocalPrograms(), "Voxora"));
        return candidates.Distinct(StringComparer.OrdinalIgnoreCase)
            .Where(path => IsClient(path, includeRust) && (Embedded || CanWriteDirectory(Path.GetDirectoryName(path))))
            .Select(Path.GetFullPath).FirstOrDefault();
    }

    private static void AddFolder(List<string> candidates, string folder)
    {
        candidates.Add(Path.Combine(folder, Client));
        candidates.Add(Path.Combine(folder, "Voxora.exe"));
    }

    private static bool IsClient(string target, bool includeRust)
    {
        if (String.IsNullOrEmpty(target) || !Path.IsPathRooted(target) || !File.Exists(target)) return false;
        if ((File.GetAttributes(target) & FileAttributes.ReparsePoint) != 0) return false;
        var info = FileVersionInfo.GetVersionInfo(target);
        return (String.Equals(info.ProductName, "VEYNELO", StringComparison.OrdinalIgnoreCase) ||
                String.Equals(info.ProductName, "Voxora", StringComparison.OrdinalIgnoreCase)) &&
                info.ProductMajorPart >= 14 && info.ProductMajorPart <= (includeRust ? 17 : 16);
    }

    private static Version VersionOf(string target)
    {
        var version = FileVersionInfo.GetVersionInfo(target);
        return new Version(version.FileMajorPart, version.FileMinorPart, version.FileBuildPart, version.FilePrivatePart);
    }

    [ComImport, Guid("00021401-0000-0000-C000-000000000046")]
    private class ShellLink {}

    [ComImport, InterfaceType(ComInterfaceType.InterfaceIsIUnknown), Guid("000214F9-0000-0000-C000-000000000046")]
    private interface IShellLinkW
    {
        void GetPath([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder pszFile, int cchMaxPath, IntPtr pfd, int fFlags);
        void GetIDList(out IntPtr ppidl);
        void SetIDList(IntPtr pidl);
        void GetDescription([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder pszName, int cchMaxName);
        void SetDescription([MarshalAs(UnmanagedType.LPWStr)] string pszName);
        void GetWorkingDirectory([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder pszDir, int cchMaxPath);
        void SetWorkingDirectory([MarshalAs(UnmanagedType.LPWStr)] string pszDir);
        void GetArguments([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder pszArgs, int cchMaxPath);
        void SetArguments([MarshalAs(UnmanagedType.LPWStr)] string pszArgs);
        void GetHotkey(out short pwHotkey);
        void SetHotkey(short wHotkey);
        void GetShowCmd(out int piShowCmd);
        void SetShowCmd(int iShowCmd);
        void GetIconLocation([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder pszIconPath, int cchIconPath, out int piIcon);
        void SetIconLocation([MarshalAs(UnmanagedType.LPWStr)] string pszIconPath, int iIcon);
        void SetRelativePath([MarshalAs(UnmanagedType.LPWStr)] string pszPathRel, int dwReserved);
        void Resolve(IntPtr hwnd, int fFlags);
        void SetPath([MarshalAs(UnmanagedType.LPWStr)] string pszFile);
    }

    [ComImport, InterfaceType(ComInterfaceType.InterfaceIsIUnknown), Guid("0000010b-0000-0000-C000-000000000046")]
    private interface IPersistFile
    {
        void GetClassID(out Guid pClassID);
        [PreserveSig] int IsDirty();
        void Load([MarshalAs(UnmanagedType.LPWStr)] string pszFileName, uint dwMode);
        void Save([MarshalAs(UnmanagedType.LPWStr)] string pszFileName, [MarshalAs(UnmanagedType.Bool)] bool fRemember);
        void SaveCompleted([MarshalAs(UnmanagedType.LPWStr)] string pszFileName);
        void GetCurFile([MarshalAs(UnmanagedType.LPWStr)] out string ppszFileName);
    }

    private static void RegisterShortcut(string target)
    {
        foreach (var scheme in new[] { "veynelo", "voxora" })
        {
            try
            {
                using (var protocol = Registry.CurrentUser.CreateSubKey(@"Software\Classes\" + scheme))
                {
                    protocol.SetValue("", "URL:VEYNELO");
                    protocol.SetValue("URL Protocol", "");
                    using (var command = protocol.CreateSubKey(@"shell\open\command"))
                        command.SetValue("", "\"" + target + "\" \"%1\"");
                }
            }
            catch (Exception error) { Log("Ссылки VEYNELO: " + error.Message); }
        }
        try
        {
            string path = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), "VEYNELO.lnk");
            var link = (IShellLinkW)new ShellLink();
            link.SetPath(target);
            link.SetWorkingDirectory(Path.GetDirectoryName(target));
            link.SetIconLocation(target, 0);
            ((IPersistFile)link).Save(path, true);
        }
        catch (Exception error) { Log("Ярлык: " + error.Message); }
    }

    private static void StagePayload(string stage)
    {
        foreach (string name in Payload)
        {
            if (Embedded)
            {
                if (name == KeyName) continue;
                using (var data = Package.GetManifestResourceStream(name))
                {
                    if (data == null || data.Length < 1 || data.Length > 64 * 1024 * 1024)
                        throw new InvalidDataException("В пакете повреждён файл " + name + ".");
                    using (var output = File.Create(Path.Combine(stage, name))) data.CopyTo(output);
                }
                continue;
            }
            string source = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, name);
            var file = new FileInfo(source);
            if (!file.Exists || file.Length < 1 || file.Length > 64 * 1024 * 1024 ||
                (file.Attributes & FileAttributes.ReparsePoint) != 0)
                throw new InvalidDataException("В установщике повреждён файл " + name + ".");
            File.Copy(source, Path.Combine(stage, name));
        }

        if (Embedded) return;
        string key = File.ReadAllText(Path.Combine(stage, KeyName)).Trim();
        if (!Regex.IsMatch(key, @"\A[0-9a-f]{64}\z"))
            throw new InvalidDataException("В пакете повреждён публичный ключ обновлений.");
    }

    private static void CheckWebView()
    {
        const string registration = @"Software\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}";
        foreach (var hive in new[] { RegistryHive.CurrentUser, RegistryHive.LocalMachine })
        using (var root = RegistryKey.OpenBaseKey(hive, RegistryView.Registry32))
        using (var key = root.OpenSubKey(registration))
        {
            Version version;
            if (key != null && Version.TryParse(key.GetValue("pv") as string, out version) &&
                version > new Version(0, 0, 0, 0))
                return;
        }
        throw new InvalidOperationException("Для установки нужен Microsoft Edge WebView2 Runtime.");
    }

    private static void WaitForExit(string target)
    {
        for (int i = 0; i < 100; i++)
        {
            try
            {
                using (File.Open(target, FileMode.Open, FileAccess.ReadWrite, FileShare.None)) {}
                return;
            }
            catch (IOException) { Thread.Sleep(300); }
        }
        throw new IOException("Предыдущий клиент ещё работает.");
    }

    // Keep the staged, already verified helper read-only from the last
    // digest check through the first launch. It holds only the files touched
    // in this run in memory. No commands, filenames or settings travel over
    // the pipes. An explicit negative acknowledgement requests an undo.
    private static void UpgradeOfficialAddress(string stage, Action launch)
    {
        string program = Path.Combine(stage, AddressUpgrade);
        if ((File.GetAttributes(program) & FileAttributes.ReparsePoint) != 0)
            throw new InvalidDataException("Утилита переноса не может быть ссылкой.");
        using (var file = File.Open(program, FileMode.Open, FileAccess.Read, FileShare.Read))
        using (var sha = SHA256.Create())
        {
            string digest = BitConverter.ToString(sha.ComputeHash(file)).Replace("-", "");
            if (!String.Equals(digest, PayloadDigests[Array.IndexOf(Payload, AddressUpgrade)],
                               StringComparison.OrdinalIgnoreCase))
                throw new InvalidDataException("Нарушена целостность утилиты переноса.");
            var start = new ProcessStartInfo(program, "--installer") { WorkingDirectory = stage };
            WithAddressUpgrade(start, launch, Log);
        }
    }

    private static bool FinishAddress(Process worker, bool commit)
    {
        try
        {
            Stream pipe = worker.StandardInput.BaseStream;
            pipe.WriteByte(commit ? (byte)'C' : (byte)'R');
            pipe.Flush();
            return worker.WaitForExit(10000) && worker.ExitCode == 0;
        }
        catch (IOException) { return false; }
        catch (InvalidOperationException) { return false; }
    }

    internal static void WithAddressUpgrade(ProcessStartInfo start, Action launch, Action<string> report)
    {
        start.UseShellExecute = false;
        start.RedirectStandardInput = true;
        start.RedirectStandardOutput = true;
        start.CreateNoWindow = true;
        using (var worker = Process.Start(start))
        {
            if (worker == null)
                throw new InvalidOperationException("Не удалось запустить проверку адреса VEYNELO.");
            try
            {
                var line = worker.StandardOutput.ReadLineAsync();
                if (!line.Wait(20000) || (line.Result != "V1 READY" && line.Result != "V1 LATER"))
                    throw new InvalidOperationException("Утилита переноса не подтвердила готовность.");
                if (line.Result == "V1 LATER")
                    report("Проверка адреса отложена. Текущие параметры проблемного профиля сохранены.");
                launch();
            }
            catch
            {
                // Settle the profile transaction before the caller restores
                // the old program. A changed profile is never overwritten.
                if (!FinishAddress(worker, false))
                    report("Откат адреса не подтверждён. Проверьте копии в .veynelo-address-v1.");
                throw;
            }
            // At this point the new client may be running. Do not attempt to
            // replace its files even if the helper failed to confirm receipt.
            if (!FinishAddress(worker, true))
                report("Проверка переноса не завершена. Будет использован сохранённый адрес.");
        }
    }

    // The installer signature authenticates the compiled digests. The
    // NSIS public key must be the exact companion file from that build,
    // including on fresh installs with no local trust anchor yet.
    internal static void PrepareVerifiedStage(string stage, string parent)
    {
        StagePayload(stage);
        VerifyPayload(stage, parent);
    }

    private static void CheckInstalledKey(string stage, string parent)
    {
        string existingKey = Path.Combine(parent, KeyName);
        if (File.Exists(existingKey) && (File.GetAttributes(existingKey) & FileAttributes.ReparsePoint) != 0)
            throw new InvalidOperationException("Файл ключа обновлений является ссылкой.");
        if (!Embedded && File.Exists(existingKey) &&
            !String.Equals(File.ReadAllText(existingKey).Trim(), File.ReadAllText(Path.Combine(stage, KeyName)).Trim(),
                StringComparison.OrdinalIgnoreCase))
            throw new InvalidOperationException("В папке используется другой ключ обновлений.");
    }

    private static void VerifyPayload(string stage, string parent)
    {
        using (var sha = SHA256.Create())
        {
            for (int i = 0; i < PayloadDigests.Length; i++)
            {
                if (Embedded && Payload[i] == KeyName) continue;
                using (var file = File.OpenRead(Path.Combine(stage, Payload[i])))
                {
                    string digest = BitConverter.ToString(sha.ComputeHash(file)).Replace("-", "");
                    if (!String.Equals(digest, PayloadDigests[i], StringComparison.OrdinalIgnoreCase))
                        throw new InvalidDataException("Нарушена целостность файла " + Payload[i] + ".");
                }
            }
        }
        CheckInstalledKey(stage, parent);
    }

    // Keep any unrecovered .old files in the private staging directory.
    // Never start an installation that may contain a mixture of two releases.
    internal static bool RestoreFiles(List<Tuple<string, string>> changed, Action<string> report)
    {
        bool complete = true;
        for (int i = changed.Count - 1; i >= 0; i--)
        {
            var pair = changed[i];
            try
            {
                if (pair.Item2 == null)
                {
                    if (File.Exists(pair.Item1)) File.Delete(pair.Item1);
                }
                else if (File.Exists(pair.Item1))
                {
                    File.Replace(pair.Item2, pair.Item1, null);
                }
                else
                {
                    File.Move(pair.Item2, pair.Item1);
                }
            }
            catch (Exception restoreError)
            {
                complete = false;
                report("Откат " + pair.Item1 + ": " + restoreError.Message);
            }
        }
        return complete;
    }

    // No service, autorun or scheduled task. --restore is a user-invoked
    // operation and remains available even when the network is offline.
    internal static void CommitPayload(string stage, string target, List<Tuple<string, string>> changed)
    {
        string parent = Path.GetDirectoryName(target);
        // Waiting for the previous instance may take time. Recheck every
        // payload immediately before moving the first file.
        VerifyPayload(stage, parent);
        foreach (string name in new[] { Audio, Loader, AddressUpgrade, KeyName, Client })
        {
            if (Embedded && name == KeyName) continue;
            string destination = name == Client ? target : Path.Combine(parent, name);
            string backup = Path.Combine(stage, name + ".old");
            string candidate = Path.Combine(stage, name);
            if (name == AddressUpgrade)
            {
                // Run only the original verified copy from the private stage.
                // Keep an identical recovery utility in the installation folder.
                string recovery = Path.Combine(stage, name + ".install");
                File.Copy(candidate, recovery);
                candidate = recovery;
            }
            if (File.Exists(destination))
            {
                File.Replace(candidate, destination, backup);
                changed.Add(Tuple.Create(destination, backup));
            }
            else
            {
                File.Move(candidate, destination);
                changed.Add(Tuple.Create(destination, (string)null));
            }
        }
    }

    private static void Install(string target, bool restart)
    {
        CheckWebView();
        string parent = Path.GetDirectoryName(target);
        string stage = Path.Combine(parent, ".veynelo-migration-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(stage);
        var changed = new List<Tuple<string, string>>();
        try
        {
            PrepareVerifiedStage(stage, parent);
            if (File.Exists(target))
            {
                if (!IsClient(target, true))
                    throw new InvalidOperationException("Файл назначения не принадлежит VEYNELO.");
                if (VersionOf(target) > VersionOf(Path.Combine(stage, Client)))
                    throw new InvalidOperationException("Уже установлена более новая версия VEYNELO.");
                WaitForExit(target);
            }
            foreach (var helperName in new[] { Audio, Loader, AddressUpgrade })
            {
                string helperPath = Path.Combine(parent, helperName);
                if (File.Exists(helperPath)) WaitForExit(helperPath);
            }
            CommitPayload(stage, target, changed);
            // The existing client is closed, the key is verified and all
            // replacement files have arrived. Do this before profile loading.
            UpgradeOfficialAddress(stage, delegate {
                if (!restart) return;
                using (var process = Process.Start(new ProcessStartInfo(target) {
                    UseShellExecute = false, WorkingDirectory = parent
                }))
                {
                    if (process == null || (process.WaitForExit(2000) && process.ExitCode != 0))
                        throw new InvalidOperationException("Новый клиент завершился при запуске.");
                }
            });
        }
        catch
        {
            if (!RestoreFiles(changed, Log))
                throw new IOException("Не удалось полностью восстановить клиент. Резервные файлы сохранены в " + stage);
            DeleteStage(stage);
            if (restart && changed.Count > 0 && File.Exists(target))
                Process.Start(new ProcessStartInfo(target) { UseShellExecute = false, WorkingDirectory = parent });
            throw;
        }
        DeleteStage(stage);
    }

    private static void DeleteStage(string stage)
    {
        // The updater owns only the extracted files and their temporary copies.
        try
        {
            foreach (string file in Directory.GetFiles(stage)) File.Delete(file);
            Directory.Delete(stage);
        }
        catch (IOException) {}
        catch (UnauthorizedAccessException) {}
    }
}
