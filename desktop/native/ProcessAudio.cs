// Windows process-tree loopback. No device/system-loopback fallback exists.
// API contract: Microsoft's ApplicationLoopback sample (see OPEN_SOURCE_NOTES.md).
using System;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;

namespace Voxora.Native {
  [ComImport, Guid("72A22D78-CDE4-431D-B8CC-843A71199B6D"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  public interface IActivationOperation { void GetActivateResult(out int result, [MarshalAs(UnmanagedType.IUnknown)] out object value); }
  [ComImport, Guid("41D949AB-9862-444A-80F6-C261334DA5EB"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  public interface IActivationHandler { void ActivateCompleted(IActivationOperation operation); }
  [ComImport, Guid("94EA2B94-E9CC-49E0-C0FF-EE64CA8F5B90"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  public interface IAgileObject { }
  [ComVisible(true), ClassInterface(ClassInterfaceType.None)]
  public sealed class Activation : IActivationHandler, IAgileObject {
    public readonly ManualResetEvent Ready = new ManualResetEvent(false);
    public IAudioClient Client;
    public Exception Error;
    public void ActivateCompleted(IActivationOperation operation) {
      try { int result; object value; operation.GetActivateResult(out result, out value); Marshal.ThrowExceptionForHR(result); Client = (IAudioClient)value; }
      catch (Exception error) { Error = error; }
      finally { Ready.Set(); }
    }
  }
  [ComImport, Guid("1CB9AD4C-DBFA-4c32-B178-C2F568A703B2"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  public interface IAudioClient {
    void Initialize(int mode, uint flags, long duration, long periodicity, ref WaveFormat format, IntPtr session);
    void GetBufferSize(out uint frames);
    void GetStreamLatency(out long latency);
    void GetCurrentPadding(out uint padding);
    [PreserveSig] int IsFormatSupported(int mode, IntPtr format, out IntPtr closest);
    void GetMixFormat(out IntPtr format);
    void GetDevicePeriod(out long defaultPeriod, out long minimumPeriod);
    void Start(); void Stop(); void Reset(); void SetEventHandle(IntPtr handle);
    void GetService(ref Guid id, [MarshalAs(UnmanagedType.IUnknown)] out object service);
  }
  [ComImport, Guid("C8ADBD64-E71E-48a0-A4DE-185C395CD317"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  public interface IAudioCaptureClient {
    void GetBuffer(out IntPtr data, out uint frames, out uint flags, out ulong devicePosition, out ulong qpcPosition);
    void ReleaseBuffer(uint frames); void GetNextPacketSize(out uint frames);
  }
  [StructLayout(LayoutKind.Sequential, Pack=2)]
  public struct WaveFormat { public ushort Tag, Channels; public uint SamplesPerSecond, BytesPerSecond; public ushort BlockAlign, Bits, Extra; }
  [StructLayout(LayoutKind.Explicit, Size=24)]
  public struct PropVariant {
    [FieldOffset(0)] public ushort Type;
    [FieldOffset(8)] public uint Size;
    [FieldOffset(16)] public IntPtr Data;
  }
  internal static class Program {
    [DllImport("Mmdevapi.dll", CharSet=CharSet.Unicode, ExactSpelling=true)]
    static extern int ActivateAudioInterfaceAsync(string device, ref Guid id, ref PropVariant parameters, IActivationHandler handler, out IActivationOperation operation);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window, out uint pid);
    [DllImport("user32.dll")] static extern bool IsWindow(IntPtr window);
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("kernel32.dll", SetLastError=true)] static extern IntPtr OpenProcess(uint access, bool inherit, int pid);
    [DllImport("kernel32.dll", CharSet=CharSet.Unicode, SetLastError=true)] static extern bool QueryFullProcessImageName(IntPtr process, uint flags, System.Text.StringBuilder path, ref uint size);
    [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr handle);
    [DllImport("kernel32.dll", CharSet=CharSet.Unicode, SetLastError=true)] static extern uint GetLongPathName(string shortPath, System.Text.StringBuilder longPath, uint size);
    static string CanonicalPath(string value) {
      var result=new System.Text.StringBuilder(32768);uint count=GetLongPathName(value,result,(uint)result.Capacity);
      return count>0&&count<result.Capacity?result.ToString():value;
    }
    static string ExecutablePath(int pid) {
      IntPtr handle=OpenProcess(0x1000,false,pid);if(handle==IntPtr.Zero)return "";
      try { var path=new System.Text.StringBuilder(32768);uint size=(uint)path.Capacity;return QueryFullProcessImageName(handle,0,path,ref size)?CanonicalPath(path.ToString()):""; }
      finally { CloseHandle(handle); }
    }
    static bool GameHelper(string name) {
      return name.StartsWith("unins")||name.StartsWith("unitycrashhandler")||name.StartsWith("crashreport")||name.StartsWith("crashpad")||name.StartsWith("easyanticheat")||name.StartsWith("eosoverlayrenderer")||name=="epicgameslauncher"||name=="epicwebhelper"||name=="beservice"||name=="setup"||name=="installscript"||name=="vc_redist.x64"||name=="vc_redist.x86"||name=="dxsetup"||name=="steamwebhelper";
    }
    static volatile bool stopping;
    static uint WindowProcess(string value) {
      long raw; if (!long.TryParse(value, out raw) || raw <= 0) throw new ArgumentException("Invalid window");
      IntPtr handle = new IntPtr(raw); uint pid;
      if (!IsWindow(handle) || GetWindowThreadProcessId(handle, out pid) == 0 || pid == 0) throw new InvalidOperationException("Window closed");
      return pid;
    }
    static void InstallRow(string name,string location,string source) {
      if(String.IsNullOrWhiteSpace(name)||String.IsNullOrWhiteSpace(location))return;
      location=location.Trim().Trim('"');
      if(!System.Text.RegularExpressions.Regex.IsMatch(location,@"^[a-zA-Z]:[\\/]"))return;
      try{if(new DriveInfo(Path.GetPathRoot(location)).DriveType==DriveType.Network)return;}catch{return;}
      Console.WriteLine(source+"|"+Convert.ToBase64String(System.Text.Encoding.UTF8.GetBytes(name))+"|"+Convert.ToBase64String(System.Text.Encoding.UTF8.GetBytes(location)));
    }
    static void InstalledGames() {
      foreach(var hive in new[]{Microsoft.Win32.Registry.LocalMachine,Microsoft.Win32.Registry.CurrentUser}) {
        foreach(string section in new[]{@"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall",@"SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall",@"SOFTWARE\EA Games",@"SOFTWARE\WOW6432Node\EA Games",@"SOFTWARE\Ubisoft\Launcher\Installs",@"SOFTWARE\WOW6432Node\Ubisoft\Launcher\Installs"}) {
          try{using(var root=hive.OpenSubKey(section,false)){if(root==null)continue;int count=0;
            foreach(string child in root.GetSubKeyNames()){if(++count>512)break;try{using(var item=root.OpenSubKey(child,false)){
              if(item==null)continue;string source=section.IndexOf("EA Games",StringComparison.OrdinalIgnoreCase)>=0?"ea":section.IndexOf("Ubisoft",StringComparison.OrdinalIgnoreCase)>=0?"ubisoft":"";
              string publisher=Convert.ToString(item.GetValue("Publisher"));
              if(source==""){if(System.Text.RegularExpressions.Regex.IsMatch(publisher,@"Electronic Arts|EA Games",System.Text.RegularExpressions.RegexOptions.IgnoreCase))source="ea";else if(publisher.IndexOf("Ubisoft",StringComparison.OrdinalIgnoreCase)>=0)source="ubisoft";else if(System.Text.RegularExpressions.Regex.IsMatch(publisher,@"Bethesda|Rockstar|Larian|CD PROJEKT|Activision|Blizzard|2K Games",System.Text.RegularExpressions.RegexOptions.IgnoreCase))source="installed";else continue;}
              string location=Convert.ToString(item.GetValue("InstallLocation")??item.GetValue("Install Dir")??item.GetValue("InstallDir"));
              string name=Convert.ToString(item.GetValue("DisplayName")??item.GetValue("Name"));
              if(String.IsNullOrWhiteSpace(name)&&!String.IsNullOrWhiteSpace(location))name=Path.GetFileName(location.TrimEnd('\\','/'));
              InstallRow(name,location,source);
            }}catch{}}
          }}catch{}
        }
      }
    }
    [MTAThread] static int Main(string[] args) {
      try {
        if(args.Length==1&&args[0]=="installed-games"){Console.OutputEncoding=new System.Text.UTF8Encoding(false);InstalledGames();return 0;}
        if (args.Length == 2 && args[0] == "resolve") { Console.WriteLine(WindowProcess(args[1])); return 0; }
        if (args.Length > 1 && (args[0] == "games" || args[0] == "games-v2" || args[0] == "games-v3" || args[0] == "games-v4")) {
          Console.OutputEncoding=new System.Text.UTF8Encoding(false);
          var roots=new System.Collections.Generic.List<System.Collections.Generic.KeyValuePair<string,string>>();
          if(args[0]=="games-v2"||args[0]=="games-v3"||args[0]=="games-v4") {
            string line;int count=0;
            while((line=Console.In.ReadLine())!=null&&count++<1026) {
              if(line.Length>45000)continue;
              string[] pair=line.Split('|');uint id;string key;
              if(pair.Length!=2)continue;
              if(args[0]=="games-v2") {if(!uint.TryParse(pair[0],out id))continue;key="@steam:"+id;}
              else {key=pair[0];if(!System.Text.RegularExpressions.Regex.IsMatch(key,@"^(@steam:\d{1,10}|@epic:[a-f0-9]{24}|@installed:[a-f0-9]{24})$"))continue;}
              try {
                string decoded=System.Text.Encoding.UTF8.GetString(Convert.FromBase64String(pair[1]));
                if(!System.Text.RegularExpressions.Regex.IsMatch(decoded,@"^[a-zA-Z]:[\\/]"))continue;
                string root=CanonicalPath(Path.GetFullPath(decoded)).TrimEnd('\\','/');
                if(key.StartsWith("@steam:")&&root.IndexOf("\\steamapps\\common\\",StringComparison.OrdinalIgnoreCase)<0)continue;
                if(root.Substring(3).Split('\\').Length<2||root.StartsWith(Environment.GetFolderPath(Environment.SpecialFolder.Windows)+"\\",StringComparison.OrdinalIgnoreCase))continue;
                roots.Add(new System.Collections.Generic.KeyValuePair<string,string>(key,root+"\\"));
              }catch(ArgumentException){}catch(FormatException){}catch(NotSupportedException){}
            }
          }
          roots.Sort((a,b)=>b.Value.Length.CompareTo(a.Value.Length));
          // Only matched names / installed app IDs leave this helper. No titles, paths or command lines.
          uint foreground; GetWindowThreadProcessId(GetForegroundWindow(), out foreground);
          foreach (Process process in Process.GetProcesses()) using (process) {
            try { string name = process.ProcessName.ToLowerInvariant();
              if(GameHelper(name)||name=="steam"||name=="steamservice"||name=="battle.net"||name=="riotclientservices"||name=="eadesktop"||name=="ealauncher"||name=="eabackgroundservice"||name.StartsWith("eaanticheat")||name=="origin"||name=="originwebhelperservice"||name=="originclientservice"||name=="ubisoftconnect"||name=="ubisoftgamelauncher"||name=="uplaywebcore"||name=="upc")continue;
              string matched="";
              for (int i=1;i<args.Length;i++) if (name == args[i]) {matched=name;break;}
              if(matched==""&&roots.Count>0&&!GameHelper(name)) {
                string executable=ExecutablePath(process.Id);
                foreach(var root in roots)if(executable.StartsWith(root.Value,StringComparison.OrdinalIgnoreCase)){matched=root.Key;break;}
              }
              if(matched!=""){
                string extra="";
                if(args[0]=="games-v4"){
                  long started=0;string image="";
                  try{started=(long)(process.StartTime.ToUniversalTime()-new DateTime(1970,1,1,0,0,0,DateTimeKind.Utc)).TotalMilliseconds;}catch{}
                  try{using(var ico=System.Drawing.Icon.ExtractAssociatedIcon(ExecutablePath(process.Id)))using(var bitmap=ico.ToBitmap())using(var scaled=new System.Drawing.Bitmap(bitmap,32,32))using(var memory=new MemoryStream()){scaled.Save(memory,System.Drawing.Imaging.ImageFormat.Png);if(memory.Length<=16384)image=Convert.ToBase64String(memory.ToArray());}}catch{}
                  extra="|"+started+"|"+image+"|"+name;
                }
                Console.WriteLine(matched+"|"+(process.Id==foreground?"1":"0")+extra);
              }
            } catch (InvalidOperationException) {} catch (System.ComponentModel.Win32Exception) {}
          }
          return 0;
        }
        if (args.Length != 3 || args[0] != "capture") throw new ArgumentException("Usage: capture HWND PID | resolve HWND | games NAME...");
        uint target = WindowProcess(args[1]), expected;
        if (!uint.TryParse(args[2], out expected) || target != expected) throw new InvalidOperationException("Window process changed");
        using (Process process = Process.GetProcessById((int)target)) { if (process.HasExited) throw new InvalidOperationException("Application closed"); }
        var reader = new Thread(() => { try { Console.In.ReadLine(); } catch {} stopping=true; }); reader.IsBackground=true; reader.Start();
        Capture(target,args[1]);
        return 0;
      } catch (Exception error) { Console.Error.WriteLine("ERROR " + error.GetType().Name + " 0x" + error.HResult.ToString("X8") + " " + error.Message); return 1; }
    }
    static void Capture(uint pid,string window) {
      IntPtr blob=Marshal.AllocHGlobal(12);
      var activation=new Activation(); IActivationOperation operation=null; IAudioCaptureClient capture=null;
      using (var ready=new EventWaitHandle(false, EventResetMode.AutoReset)) {
        try {
          Marshal.WriteInt32(blob,0,1); // AUDIOCLIENT_ACTIVATION_TYPE_PROCESS_LOOPBACK
          Marshal.WriteInt32(blob,4,(int)pid);
          Marshal.WriteInt32(blob,8,0); // INCLUDE_TARGET_PROCESS_TREE. Never EXCLUDE.
          var parameters=new PropVariant {Type=65,Size=12,Data=blob}; // VT_BLOB, x64 ABI
          Guid clientId=typeof(IAudioClient).GUID;
          Marshal.ThrowExceptionForHR(ActivateAudioInterfaceAsync("VAD\\Process_Loopback",ref clientId,ref parameters,activation,out operation));
          if (!activation.Ready.WaitOne(8000)) throw new TimeoutException("Audio activation timed out");
          if (activation.Error != null) throw activation.Error;
          var format=new WaveFormat {Tag=1,Channels=2,SamplesPerSecond=48000,BytesPerSecond=192000,BlockAlign=4,Bits=16,Extra=0};
          activation.Client.Initialize(0,0x80060000,0,0,ref format,IntPtr.Zero); // AUTOCONVERTPCM | EVENTCALLBACK | LOOPBACK
          Guid captureId=typeof(IAudioCaptureClient).GUID; object service;
          activation.Client.GetService(ref captureId,out service); capture=(IAudioCaptureClient)service;
          activation.Client.SetEventHandle(ready.SafeWaitHandle.DangerousGetHandle());
          activation.Client.Start(); Console.Error.WriteLine("READY 48000 2 16");
          Stream output=Console.OpenStandardOutput(); byte[] packet=new byte[192000];var windowCheck=Stopwatch.StartNew();
          while (!stopping) {
            ready.WaitOne(100);
            if(windowCheck.ElapsedMilliseconds>1000){windowCheck.Restart();if(WindowProcess(window)!=pid)throw new InvalidOperationException("Window process changed");}
            uint next; capture.GetNextPacketSize(out next);
            while (next > 0 && !stopping) {
              IntPtr data; uint frames,flags; ulong position,timestamp;
              capture.GetBuffer(out data,out frames,out flags,out position,out timestamp);
              try {
                int bytes=checked((int)frames*4);
                if (bytes>packet.Length) throw new InvalidOperationException("Oversized audio packet");
                if ((flags&2)!=0) Array.Clear(packet,0,bytes); else Marshal.Copy(data,packet,0,bytes);
                output.Write(packet,0,bytes);
              } finally { capture.ReleaseBuffer(frames); }
              capture.GetNextPacketSize(out next);
            }
          }
          activation.Client.Stop();
        } finally {
          if(capture!=null)Marshal.ReleaseComObject(capture);
          if(activation.Client!=null)Marshal.ReleaseComObject(activation.Client);
          if(operation!=null)Marshal.ReleaseComObject(operation);
          Marshal.FreeHGlobal(blob); GC.KeepAlive(activation);
        }
      }
    }
  }
}
