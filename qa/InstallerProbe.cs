// Compile with the generated LegacySetup source, in a disposable test folder.
// Optional Rust helper only. No application launch, shortcut registration,
// registry writes or access to installed user profiles.
using System;
using System.IO;
using System.Diagnostics;
using System.Linq;
using System.Collections.Generic;

internal class InstallerProbe {
    static string Root = AppDomain.CurrentDomain.BaseDirectory;
    static string Folder() {
        return Directory.CreateDirectory(Path.Combine(Root, Guid.NewGuid().ToString("N"))).FullName;
    }
    static void Assert(bool ok) {
        if (!ok) throw new InvalidOperationException("Installer regression");
    }
    static string Alternate(string key) {
        return (key[0] == 'f' ? 'a' : 'f') + key.Substring(1);
    }
    // Exercise the actual installer pipe with a separately built host helper.
    // Restrict all operations to a synthetic profile inside this test folder.
    static void BridgeTest(string helper, bool verifyOfficial) {
        string profile=Folder();
        string file=Path.Combine(profile,"connection.json");
        var logs=new List<string>();
        Action<Action> invoke=delegate(Action firstLaunch) {
            var start = new ProcessStartInfo(helper,"--installer") {
                WorkingDirectory=profile, UseShellExecute=false
            };
            start.EnvironmentVariables["VEYNELO_PROFILE_DIR"]=profile;
            LegacySetup.WithAddressUpgrade(start, firstLaunch, logs.Add);
        };
        int launched=0;
        invoke(delegate { launched++; });
        Assert(launched==1 && logs.Count==0 && Directory.GetFiles(profile).Length==0);
        var malformed="{\"url\":\"5.16.20.122\"";
        File.WriteAllText(file,malformed);
        invoke(delegate { launched++; });
        Assert(launched==2 && logs.Count==1 && File.ReadAllText(file)==malformed);
        logs.Clear();
        string original="{\"url\":\"https://settings.example:4443\"}";
        if (verifyOfficial) original="{\"url\":\"http://5.16.20.122\",\"setting\":\"Олива\"}";
        File.WriteAllText(file,original);
        var initial=File.ReadAllBytes(file);
        Action checkedLaunch=delegate {
            launched++;
            if (verifyOfficial) {
                string now=File.ReadAllText(file);
                Assert(now.Contains("https://veynelo.ru") && now.Contains("Олива"));
            }
        };
        bool failed=false;
        try {
            invoke(delegate { checkedLaunch(); throw new IOException("launch failed"); });
        }
        catch (IOException ex) { failed=ex.Message=="launch failed"; }
        Assert(launched==3 && failed && logs.Count==0);
        Assert(initial.SequenceEqual(File.ReadAllBytes(file)));
        invoke(checkedLaunch);
        var after=File.ReadAllBytes(file);
        Assert(launched==4 && logs.Count==0 && initial.SequenceEqual(after)!=verifyOfficial);
        try {
            invoke(delegate { throw new IOException("subsequent launch failed"); });
        }
        catch (IOException ex) { Assert(ex.Message=="subsequent launch failed"); }
        Assert(after.SequenceEqual(File.ReadAllBytes(file)) && logs.Count==0);
        Console.WriteLine("AddressBridge OK");
    }
    // Only the .39 application file is from the previous release. Use the
    // supplied .41 companions for the rest, omitting the new address helper.
    static void PreviousTest() {
        string install=Folder();
        string client=Path.Combine(install,"VEYNELO.exe");
        var names=new[]{"VEYNELO.exe","Voxora.ProcessAudio.exe","WebView2Loader.dll",
                        "update-public-key.txt","veynelo-address.exe"};
        File.Copy(Path.Combine(Root,"previous-verified.bin"),client);
        foreach(string name in names.Skip(1).Take(3))
            File.Copy(Path.Combine(Root,name),Path.Combine(install,name));
        Assert(!File.ReadAllBytes(client).SequenceEqual(File.ReadAllBytes(Path.Combine(Root,names[0]))));
        string profile=Directory.CreateDirectory(Path.Combine(install,"profile")).FullName;
        string connection=Path.Combine(profile,"connection.json");
        string settings=Path.Combine(profile,"settings.json");
        File.WriteAllText(connection,"{\"url\":\"https://settings.example:4443\"}");
        File.WriteAllText(settings,"{\"name\":\"Алина\",\"muted\":true}");
        var before=Directory.GetFiles(install,"*",SearchOption.AllDirectories)
                            .ToDictionary(path=>path,path=>File.ReadAllBytes(path));
        for (int attempt=0;attempt<2;attempt++) {
            string stage=Folder();
            var changed=new List<Tuple<string,string>>();
            LegacySetup.PrepareVerifiedStage(stage,install);
            LegacySetup.CommitPayload(stage,client,changed);
            Assert(changed.Count==names.Length);
            foreach (string name in names)
                Assert(File.ReadAllBytes(Path.Combine(install,name)).SequenceEqual(File.ReadAllBytes(Path.Combine(Root,name))));
            Assert(before[connection].SequenceEqual(File.ReadAllBytes(connection)) &&
                   before[settings].SequenceEqual(File.ReadAllBytes(settings)));
            if (attempt==0) {
                var failures=new List<string>();
                Assert(LegacySetup.RestoreFiles(changed,failures.Add) && failures.Count==0);
                Assert(Directory.GetFiles(install,"*",SearchOption.AllDirectories).Length==before.Count);
                foreach (var pair in before)
                    Assert(File.ReadAllBytes(pair.Key).SequenceEqual(pair.Value));
            }
        }
        Console.WriteLine("Previous client replacement, rollback and reapply OK");
    }
    static void Main(string[] args) {
        if (args.Length>0 && args[0]=="--previous") {
            PreviousTest();
            args=args.Skip(1).ToArray();
        }
        if (args.Length>0) BridgeTest(args[0],args.Length==2 && args[1]=="--verify-official");
        string origin = Path.Combine(Root, "update-public-key.txt");
        string expected = File.ReadAllText(origin);
        string parent = Folder();
        string anchor = Path.Combine(parent, "update-public-key.txt");
        LegacySetup.PrepareVerifiedStage(Folder(), parent);
        File.WriteAllText(anchor, expected);
        LegacySetup.PrepareVerifiedStage(Folder(), parent);
        File.WriteAllText(anchor, Alternate(expected));
        bool different = false;
        try { LegacySetup.PrepareVerifiedStage(Folder(), parent); }
        catch (InvalidOperationException) { different = true; }
        Assert(different && File.ReadAllText(anchor) == Alternate(expected));
        File.Delete(anchor);
        foreach(string file in new[]{"update-public-key.txt","veynelo-address.exe","WebView2Loader.dll",
                                       "Voxora.ProcessAudio.exe","VEYNELO.exe"}) {
            string path = Path.Combine(Root, file);
            var initial = File.ReadAllBytes(path);
            bool denied = false;
            try {
                if (file == "update-public-key.txt") File.WriteAllText(path, Alternate(expected));
                else File.AppendAllText(path, "qa");
                LegacySetup.PrepareVerifiedStage(Folder(), parent);
            }
            catch (InvalidDataException) { denied = true; }
            finally { File.WriteAllBytes(path, initial); }
            Assert(denied);
        }
        string existing = Path.Combine(parent, "previous");
        string copy = existing + ".old";
        string added = Path.Combine(parent, "added");
        string gone = Path.Combine(parent, "deleted");
        string held = Path.Combine(parent, "held");
        string retained = held + ".old";
        File.WriteAllText(existing,"new");
        File.WriteAllText(copy,"before");
        File.WriteAllText(added,"new-only");
        File.WriteAllText(gone+".old","restore-missing");
        var changed = new List<Tuple<string, string>>();
        changed.Add(Tuple.Create(existing,copy));
        changed.Add(Tuple.Create(added,(string)null));
        changed.Add(Tuple.Create(gone,gone+".old"));
        var failures = new List<string>();
        Assert(LegacySetup.RestoreFiles(changed, failures.Add));
        Assert(failures.Count==0 && File.ReadAllText(existing)=="before" &&
               File.ReadAllText(gone)=="restore-missing" && !File.Exists(added));
        // The failed move must leave the backup available. Other entries
        // still need to be recovered, even after a different file failed.
        Directory.CreateDirectory(held);
        File.WriteAllText(retained,"must-survive");
        File.WriteAllText(added,"new-only");
        changed.Clear();
        changed.Add(Tuple.Create(added,(string)null));
        changed.Add(Tuple.Create(held,retained));
        Assert(!LegacySetup.RestoreFiles(changed, failures.Add));
        Assert(failures.Count==1 && File.ReadAllText(retained)=="must-survive" && !File.Exists(added));
        // Exercise the product file operation without launching any executable.
        foreach (bool replacing in new[]{false, true}) {
            var install = Folder();
            var stage = Folder();
            var recovery = "veynelo-address.exe";
            var files = new[]{"VEYNELO.exe","Voxora.ProcessAudio.exe","WebView2Loader.dll",recovery,"update-public-key.txt"};
            if (replacing) {
                foreach(string name in files)
                    File.WriteAllText(Path.Combine(install,name),name=="update-public-key.txt"?expected:"old "+name);
            }
            LegacySetup.PrepareVerifiedStage(stage,install);
            changed.Clear();
            LegacySetup.CommitPayload(stage,Path.Combine(install,files[0]),changed);
            Assert(changed.Count==files.Length && File.Exists(Path.Combine(stage,recovery)));
            foreach(string name in files) {
                Assert(File.ReadAllBytes(Path.Combine(install,name)).SequenceEqual(File.ReadAllBytes(Path.Combine(Root,name))));
            }
            Assert(LegacySetup.RestoreFiles(changed,failures.Add));
            foreach(string name in files) {
                string path=Path.Combine(install,name);
                Assert(replacing ? File.ReadAllText(path)==(name=="update-public-key.txt"?expected:"old "+name) : !File.Exists(path));
            }
        }
        var dest = Folder();
        var prepared = Folder();
        LegacySetup.PrepareVerifiedStage(prepared,dest);
        var rootKey = Path.Combine(dest,"update-public-key.txt");
        File.WriteAllText(rootKey,Alternate(expected));
        changed.Clear();
        bool keyConflict = false;
        try { LegacySetup.CommitPayload(prepared,Path.Combine(dest,"VEYNELO.exe"),changed); }
        catch (InvalidOperationException) { keyConflict=true; }
        Assert(keyConflict && changed.Count==0 && File.ReadAllText(rootKey)==Alternate(expected));
        File.Delete(rootKey);
        File.AppendAllText(Path.Combine(prepared,"veynelo-address.exe"),"qa");
        bool declined = false;
        try { LegacySetup.CommitPayload(prepared,Path.Combine(dest,"VEYNELO.exe"),changed); }
        catch (InvalidDataException) { declined=true; }
        Assert(declined && changed.Count==0 && Directory.GetFiles(dest).Length==0);
        Console.WriteLine("InstallerProbe OK");
    }
}
