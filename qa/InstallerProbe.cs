// Compile with the generated LegacySetup source, in a disposable test folder.
// No process launch, shortcuts, registry or access to installed user profiles.
using System;
using System.IO;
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
    static void Main() {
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
