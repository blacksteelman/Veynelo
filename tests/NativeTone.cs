using System;
using System.Runtime.InteropServices;
using System.Threading;
class NativeTone {
  [StructLayout(LayoutKind.Sequential,Pack=2)] struct Format { public ushort tag,channels;public uint rate,bytes;public ushort align,bits,extra; }
  [StructLayout(LayoutKind.Sequential)] struct Header { public IntPtr data;public uint length,recorded;public IntPtr user;public uint flags,loops;public IntPtr next,reserved; }
  [DllImport("winmm.dll")] static extern int waveOutOpen(out IntPtr device,int id,ref Format format,IntPtr callback,IntPtr instance,uint flags);
  [DllImport("winmm.dll")] static extern int waveOutPrepareHeader(IntPtr device,IntPtr header,int size);
  [DllImport("winmm.dll")] static extern int waveOutWrite(IntPtr device,IntPtr header,int size);
  [DllImport("winmm.dll")] static extern int waveOutReset(IntPtr device);
  [DllImport("winmm.dll")] static extern int waveOutClose(IntPtr device);
  [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern IntPtr CreateWindowEx(int ex,string cls,string title,uint style,int x,int y,int width,int height,IntPtr parent,IntPtr menu,IntPtr instance,IntPtr parameter);
  static int Main(string[] args) {
    int hz=int.Parse(args[0]);
    IntPtr window=CreateWindowEx(0,"STATIC","Voxora native audio test",0,0,0,1,1,IntPtr.Zero,IntPtr.Zero,IntPtr.Zero,IntPtr.Zero);
    var format=new Format{tag=1,channels=2,rate=48000,bytes=192000,align=4,bits=16};IntPtr device;
    if(waveOutOpen(out device,-1,ref format,IntPtr.Zero,IntPtr.Zero,0)!=0)return 2;
    short[] data=new short[48000*2];for(int i=0;i<data.Length/2;i++)data[i*2]=data[i*2+1]=(short)(Math.Sin(i*2*Math.PI*hz/48000)*328);
    IntPtr bytes=Marshal.AllocHGlobal(data.Length*2);Marshal.Copy(data,0,bytes,data.Length);
    var header=new Header{data=bytes,length=(uint)data.Length*2,flags=12,loops=30};
    IntPtr pointer=Marshal.AllocHGlobal(Marshal.SizeOf(typeof(Header)));Marshal.StructureToPtr(header,pointer,false);
    if(waveOutPrepareHeader(device,pointer,Marshal.SizeOf(typeof(Header)))!=0||waveOutWrite(device,pointer,Marshal.SizeOf(typeof(Header)))!=0)return 3;
    Console.WriteLine(window.ToInt64());Console.Out.Flush();
    Console.ReadLine();waveOutReset(device);waveOutClose(device);return 0;
  }
}
