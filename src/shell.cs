// Parte nativa da Barra (compilada pelo PowerShell da ponte com Add-Type).
//  - Janelas abertas (como a barra de tarefas lista), ativar, minimizar e fechar.
//  - Esconder e mostrar a barra do Windows e ajustar a área de trabalho.
//  - Volume geral, volume por app, bateria, lixeira, papel de parede, ícones dos apps.
//  - Atalhos de teclado do Windows (Iniciar, Pesquisa, Configurações rápidas...).
// Tudo devolve texto JSON pronto, para o PowerShell só repassar.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;

namespace BarraShell {
  [ComImport, Guid("a5cd92ff-29be-454c-8d04-d82879fb3f1b"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IVirtualDesktopManager {
    [PreserveSig] int IsWindowOnCurrentVirtualDesktop(IntPtr h, out int on);
    [PreserveSig] int GetWindowDesktopId(IntPtr h, out Guid id);
    [PreserveSig] int MoveWindowToDesktop(IntPtr h, ref Guid id);
  }
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }

  static class N {
    public delegate bool EnumProc(IntPtr h, IntPtr l);
    [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc f, IntPtr l);
    [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
    [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr h);
    [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
    [DllImport("user32.dll")] public static extern bool IsZoomed(IntPtr h);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
    [DllImport("user32.dll")] public static extern int GetWindowTextLength(IntPtr h);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetClassName(IntPtr h, StringBuilder s, int n);
    [DllImport("user32.dll")] public static extern IntPtr GetWindow(IntPtr h, uint cmd);
    [DllImport("user32.dll", EntryPoint = "GetWindowLongPtrW")] public static extern IntPtr GetWindowLongPtr(IntPtr h, int i);
    [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
    [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
    [DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr h);
    [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int c);
    [DllImport("user32.dll")] public static extern bool ShowWindowAsync(IntPtr h, int c);
    [DllImport("user32.dll")] public static extern void SwitchToThisWindow(IntPtr h, bool alt);
    [DllImport("user32.dll")] public static extern bool AttachThreadInput(uint a, uint b, bool attach);
    [DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId();
    [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h, uint msg, IntPtr w, IntPtr l);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr FindWindow(string c, string n);
    [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
    [DllImport("user32.dll")] public static extern bool SystemParametersInfo(uint a, uint b, ref RECT r, uint f);
    [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
    [DllImport("user32.dll")] public static extern void keybd_event(byte k, byte s, uint f, UIntPtr e);
    [DllImport("user32.dll")] public static extern IntPtr MonitorFromWindow(IntPtr h, uint f);
    [DllImport("user32.dll")] public static extern IntPtr MonitorFromPoint(POINT p, uint f);
    [DllImport("user32.dll", CharSet = CharSet.Auto)] public static extern bool GetMonitorInfo(IntPtr m, ref MONITORINFO mi);
    [DllImport("shell32.dll")] public static extern int SHQueryUserNotificationState(out int state);
    [DllImport("shell32.dll")] public static extern uint SHAppBarMessage(uint msg, ref APPBARDATA d);
    [DllImport("dwmapi.dll")] public static extern int DwmGetWindowAttribute(IntPtr h, int a, out int v, int size);
    [DllImport("kernel32.dll")] public static extern IntPtr OpenProcess(uint access, bool inherit, uint pid);
    [DllImport("kernel32.dll")] public static extern bool CloseHandle(IntPtr h);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] public static extern bool QueryFullProcessImageName(IntPtr h, int flags, StringBuilder s, ref int size);
    [DllImport("kernel32.dll")] public static extern bool GetSystemPowerStatus(out SYSTEM_POWER_STATUS s);
    [DllImport("shell32.dll", CharSet = CharSet.Unicode)] public static extern int SHQueryRecycleBin(string root, ref SHQUERYRBINFO info);
    [DllImport("shell32.dll", CharSet = CharSet.Unicode)] public static extern int SHEmptyRecycleBin(IntPtr h, string root, uint flags);
    [DllImport("shell32.dll")] public static extern int SHGetPropertyStoreForWindow(IntPtr h, ref Guid iid, out IPropertyStore store);
    [DllImport("shell32.dll", CharSet = CharSet.Unicode)] public static extern int SHCreateItemFromParsingName(string path, IntPtr bc, ref Guid iid, out IShellItemImageFactory f);
    [DllImport("gdi32.dll")] public static extern bool DeleteObject(IntPtr h);
    [DllImport("gdi32.dll")] public static extern int GetObject(IntPtr h, int size, ref DIBSECTION ds);
    [DllImport("ole32.dll")] public static extern int PropVariantClear(ref PROPVARIANT pv);
  }

  [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X, Y; }
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Auto)] public struct MONITORINFO { public int cbSize; public RECT rcMonitor; public RECT rcWork; public uint dwFlags; }
  [StructLayout(LayoutKind.Sequential)] public struct APPBARDATA { public int cbSize; public IntPtr hWnd; public uint uCallbackMessage; public uint uEdge; public RECT rc; public IntPtr lParam; }
  [StructLayout(LayoutKind.Sequential)] public struct SYSTEM_POWER_STATUS { public byte ACLineStatus, BatteryFlag, BatteryLifePercent, SystemStatusFlag; public int BatteryLifeTime, BatteryFullLifeTime; }
  [StructLayout(LayoutKind.Sequential, Pack = 1)] public struct SHQUERYRBINFO { public int cbSize; public long i64Size; public long i64NumItems; }
  [StructLayout(LayoutKind.Sequential)] public struct BITMAP { public int bmType, bmWidth, bmHeight, bmWidthBytes; public ushort bmPlanes, bmBitsPixel; public IntPtr bmBits; }
  [StructLayout(LayoutKind.Sequential)] public struct BITMAPINFOHEADER { public int biSize, biWidth, biHeight; public ushort biPlanes, biBitCount; public int biCompression, biSizeImage, biXPelsPerMeter, biYPelsPerMeter, biClrUsed, biClrImportant; }
  [StructLayout(LayoutKind.Sequential)] public struct DIBSECTION { public BITMAP dsBm; public BITMAPINFOHEADER dsBmih; public int f0, f1, f2; public IntPtr dshSection; public int dsOffset; }
  [StructLayout(LayoutKind.Sequential)] public struct PROPERTYKEY { public Guid fmtid; public int pid; public PROPERTYKEY(Guid g, int p) { fmtid = g; pid = p; } }
  [StructLayout(LayoutKind.Sequential)] public struct PROPVARIANT { public ushort vt; public ushort r1, r2, r3; public IntPtr p; public IntPtr p2; }
  [StructLayout(LayoutKind.Sequential)] public struct SIZE { public int cx, cy; public SIZE(int x, int y) { cx = x; cy = y; } }

  [ComImport, Guid("886D8EEB-8CF2-4446-8D02-CDBA1DBDCF99"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  public interface IPropertyStore {
    [PreserveSig] int GetCount(out uint c);
    [PreserveSig] int GetAt(uint i, out PROPERTYKEY k);
    [PreserveSig] int GetValue(ref PROPERTYKEY k, out PROPVARIANT v);
    [PreserveSig] int SetValue(ref PROPERTYKEY k, ref PROPVARIANT v);
    [PreserveSig] int Commit();
  }
  [ComImport, Guid("bcc18b79-ba16-442f-80c4-8a59c30c463b"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  public interface IShellItemImageFactory { [PreserveSig] int GetImage(SIZE size, int flags, out IntPtr hbmp); }

  // ---------- Áudio (Core Audio) ----------
  [ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class MMDeviceEnumeratorCom { }
  [ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IMMDeviceEnumerator {
    [PreserveSig] int EnumAudioEndpoints(int dataFlow, int stateMask, out IMMDeviceCollection devices);
    [PreserveSig] int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice device);
  }
  [ComImport, Guid("0BD7A1BE-7A1A-44DB-8397-CC5392387B5E"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IMMDeviceCollection { [PreserveSig] int GetCount(out int c); [PreserveSig] int Item(int i, out IMMDevice d); }
  [ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IMMDevice {
    [PreserveSig] int Activate(ref Guid iid, int ctx, IntPtr p, [MarshalAs(UnmanagedType.IUnknown)] out object o);
    [PreserveSig] int OpenPropertyStore(int access, out IPropertyStore store);
    [PreserveSig] int GetId([MarshalAs(UnmanagedType.LPWStr)] out string id);
    [PreserveSig] int GetState(out int st);
  }
  [ComImport, Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IAudioEndpointVolume {
    [PreserveSig] int RegisterControlChangeNotify(IntPtr p);
    [PreserveSig] int UnregisterControlChangeNotify(IntPtr p);
    [PreserveSig] int GetChannelCount(out uint c);
    [PreserveSig] int SetMasterVolumeLevel(float db, ref Guid ctx);
    [PreserveSig] int SetMasterVolumeLevelScalar(float v, ref Guid ctx);
    [PreserveSig] int GetMasterVolumeLevel(out float db);
    [PreserveSig] int GetMasterVolumeLevelScalar(out float v);
    [PreserveSig] int SetChannelVolumeLevel(uint ch, float db, ref Guid ctx);
    [PreserveSig] int SetChannelVolumeLevelScalar(uint ch, float v, ref Guid ctx);
    [PreserveSig] int GetChannelVolumeLevel(uint ch, out float db);
    [PreserveSig] int GetChannelVolumeLevelScalar(uint ch, out float v);
    [PreserveSig] int SetMute([MarshalAs(UnmanagedType.Bool)] bool m, ref Guid ctx);
    [PreserveSig] int GetMute([MarshalAs(UnmanagedType.Bool)] out bool m);
  }
  [ComImport, Guid("77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IAudioSessionManager2 {
    [PreserveSig] int GetAudioSessionControl(IntPtr g, int f, out IntPtr c);
    [PreserveSig] int GetSimpleAudioVolume(IntPtr g, int f, out IntPtr v);
    [PreserveSig] int GetSessionEnumerator(out IAudioSessionEnumerator e);
  }
  [ComImport, Guid("E2F5BB11-0570-40CA-ACDD-3AA01277DEE8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IAudioSessionEnumerator { [PreserveSig] int GetCount(out int c); [PreserveSig] int GetSession(int i, out IAudioSessionControl2 s); }
  [ComImport, Guid("bfb7ff88-7239-4fc9-8fa2-07c950be9c6d"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IAudioSessionControl2 {
    [PreserveSig] int GetState(out int state);
    [PreserveSig] int GetDisplayName(out IntPtr name);
    [PreserveSig] int SetDisplayName(IntPtr v, IntPtr ctx);
    [PreserveSig] int GetIconPath(out IntPtr path);
    [PreserveSig] int SetIconPath(IntPtr v, IntPtr ctx);
    [PreserveSig] int GetGroupingParam(out Guid g);
    [PreserveSig] int SetGroupingParam(IntPtr g, IntPtr ctx);
    [PreserveSig] int RegisterAudioSessionNotification(IntPtr n);
    [PreserveSig] int UnregisterAudioSessionNotification(IntPtr n);
    [PreserveSig] int GetSessionIdentifier(out IntPtr id);
    [PreserveSig] int GetSessionInstanceIdentifier(out IntPtr id);
    [PreserveSig] int GetProcessId(out uint pid);
    [PreserveSig] int IsSystemSoundsSession();
    [PreserveSig] int SetDuckingPreference(bool optOut);
  }
  [ComImport, Guid("C02216F6-8C67-4B5B-9D00-D008E73E0064"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IAudioMeterInformation { [PreserveSig] int GetPeakValue(out float peak); }
  [ComImport, Guid("87CE5498-68D6-44E5-9215-6DA47EF883D8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface ISimpleAudioVolume {
    [PreserveSig] int SetMasterVolume(float level, ref Guid ctx);
    [PreserveSig] int GetMasterVolume(out float level);
    [PreserveSig] int SetMute(bool mute, ref Guid ctx);
    [PreserveSig] int GetMute(out bool mute);
  }

  // ---------- Papel de parede ----------
  [ComImport, Guid("C2CF3110-460E-4fc1-B9D0-8A1C0C9CC4BD")] class DesktopWallpaperCom { }
  [ComImport, Guid("B92B56A9-8B55-4E14-9A89-0199BBB6F93B"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IDesktopWallpaper {
    [PreserveSig] int SetWallpaper([MarshalAs(UnmanagedType.LPWStr)] string monitorID, [MarshalAs(UnmanagedType.LPWStr)] string wallpaper);
    [PreserveSig] int GetWallpaper([MarshalAs(UnmanagedType.LPWStr)] string monitorID, [MarshalAs(UnmanagedType.LPWStr)] out string wallpaper);
    [PreserveSig] int GetMonitorDevicePathAt(uint i, [MarshalAs(UnmanagedType.LPWStr)] out string id);
    [PreserveSig] int GetMonitorDevicePathCount(out uint c);
    [PreserveSig] int GetMonitorRECT([MarshalAs(UnmanagedType.LPWStr)] string id, out RECT r);
    [PreserveSig] int SetBackgroundColor(uint c);
    [PreserveSig] int GetBackgroundColor(out uint c);
    [PreserveSig] int SetPosition(int p);
    [PreserveSig] int GetPosition(out int p);
  }

  public static class Bar {
    static bool dpi;
    public static void Init() { if (!dpi) { try { N.SetProcessDPIAware(); } catch { } dpi = true; } }

    // ---------- JSON ----------
    public static string Q(string s) {
      if (s == null) return "\"\"";
      var b = new StringBuilder(s.Length + 2);
      b.Append('"');
      foreach (char c in s) {
        switch (c) {
          case '"': b.Append("\\\""); break;
          case '\\': b.Append("\\\\"); break;
          case '\n': b.Append("\\n"); break;
          case '\r': b.Append("\\r"); break;
          case '\t': b.Append("\\t"); break;
          default: if (c < 32) b.Append("\\u").Append(((int)c).ToString("x4")); else b.Append(c); break;
        }
      }
      b.Append('"');
      return b.ToString();
    }

    // ---------- Processos ----------
    static Dictionary<uint, string> exeCache = new Dictionary<uint, string>();
    public static string ExePath(uint pid) {
      string p;
      if (exeCache.TryGetValue(pid, out p)) return p;
      p = "";
      IntPtr h = N.OpenProcess(0x1000 /* QUERY_LIMITED_INFORMATION */, false, pid);
      if (h != IntPtr.Zero) {
        var sb = new StringBuilder(1024); int n = 1024;
        if (N.QueryFullProcessImageName(h, 0, sb, ref n)) p = sb.ToString();
        N.CloseHandle(h);
      }
      if (exeCache.Count > 600) exeCache.Clear();
      exeCache[pid] = p;
      return p;
    }
    static Dictionary<string, string> descCache = new Dictionary<string, string>();
    public static string Describe(string exe) {
      if (string.IsNullOrEmpty(exe)) return "";
      string d;
      if (descCache.TryGetValue(exe, out d)) return d;
      d = "";
      try { d = FileVersionInfo.GetVersionInfo(exe).FileDescription ?? ""; } catch { }
      if (d.Trim() == "") d = Path.GetFileNameWithoutExtension(exe);
      descCache[exe] = d.Trim();
      return d.Trim();
    }

    // ---------- Janelas abertas ----------
    static readonly Guid IID_PS = new Guid("886D8EEB-8CF2-4446-8D02-CDBA1DBDCF99");
    static PROPERTYKEY PKEY_AUMID = new PROPERTYKEY(new Guid("9F4C2855-9F79-4B39-A8D0-E1D42DE1D5F3"), 5);
    static string WindowAumid(IntPtr h) {
      try {
        Guid iid = IID_PS; IPropertyStore ps;
        if (N.SHGetPropertyStoreForWindow(h, ref iid, out ps) != 0 || ps == null) return "";
        PROPVARIANT v; var k = PKEY_AUMID;
        string r = "";
        if (ps.GetValue(ref k, out v) == 0) {
          if (v.vt == 31 /* VT_LPWSTR */ && v.p != IntPtr.Zero) r = Marshal.PtrToStringUni(v.p);
          N.PropVariantClear(ref v);
        }
        Marshal.ReleaseComObject(ps);
        return r ?? "";
      } catch { return ""; }
    }
    static Dictionary<long, string> aumidCache = new Dictionary<long, string>();

    static HashSet<long> own = new HashSet<long>();
    public static void SetOwn(string list) {
      own.Clear();
      foreach (var s in (list ?? "").Split(',')) { long v; if (long.TryParse(s, out v)) own.Add(v); }
    }

    // A janela da Barra está mesmo na tela? (visível, não escondida pelo Windows, na área de
    // trabalho virtual atual e dentro do monitor). A Barra só esconde a do Windows com tudo certo.
    static IVirtualDesktopManager vdm;
    public static string BarState(string hwnd) {
      Init();
      long v; if (!long.TryParse(hwnd ?? "", out v) || v == 0) return "{\"ok\":false,\"why\":\"sem janela\"}";
      IntPtr h = new IntPtr(v);
      if (!N.IsWindow(h)) return "{\"ok\":false,\"why\":\"janela fechada\"}";
      bool vis = N.IsWindowVisible(h) && !N.IsIconic(h);
      int cloaked = 0; try { N.DwmGetWindowAttribute(h, 14, out cloaked, 4); } catch { }
      int cur = 1;
      try {
        if (vdm == null) vdm = (IVirtualDesktopManager)Activator.CreateInstance(Type.GetTypeFromCLSID(new Guid("aa509086-5ca9-4c25-8f95-589d3c07b48a")));
        int on; if (vdm.IsWindowOnCurrentVirtualDesktop(h, out on) == 0) cur = on;
      } catch { vdm = null; }
      RECT r; N.GetWindowRect(h, out r);
      bool inside = false;
      var mi = new MONITORINFO(); mi.cbSize = Marshal.SizeOf(typeof(MONITORINFO));
      if (N.GetMonitorInfo(N.MonitorFromWindow(h, 2), ref mi)) {
        var m = mi.rcMonitor;
        // a parte de baixo da janela (onde a barra é desenhada) tem que cair dentro do monitor
        inside = r.Right - r.Left > 100 && r.Bottom > m.Top + 20 && r.Bottom <= m.Bottom + 4 && r.Left < m.Right && r.Right > m.Left;
      }
      bool ok = vis && cloaked == 0 && cur != 0 && inside;
      string why = !vis ? "invisivel" : cloaked != 0 ? "escondida pelo Windows (" + cloaked + ")" : cur == 0 ? "em outra area de trabalho" : !inside ? "fora da tela" : "";
      return "{\"ok\":" + (ok ? "true" : "false") + ",\"why\":\"" + why + "\",\"vis\":" + (vis ? "true" : "false") + ",\"cloaked\":" + cloaked + ",\"cur\":" + cur + ",\"rect\":[" + r.Left + "," + r.Top + "," + r.Right + "," + r.Bottom + "]}";
    }

    static string Cls(IntPtr h) { var sb = new StringBuilder(128); N.GetClassName(h, sb, 128); return sb.ToString(); }

    public static string Windows() {
      Init();
      var b = new StringBuilder(4096);
      IntPtr fg = N.GetForegroundWindow();
      b.Append("{\"fg\":\"").Append(fg.ToInt64()).Append("\",\"list\":[");
      bool first = true;
      var seen = new HashSet<long>();
      N.EnumWindows((h, l) => {
        try {
          if (!N.IsWindowVisible(h)) return true;
          long hv = h.ToInt64();
          if (own.Contains(hv)) return true;
          int len = N.GetWindowTextLength(h);
          if (len <= 0) return true;
          long ex = N.GetWindowLongPtr(h, -20).ToInt64();
          bool app = (ex & 0x40000) != 0;            // WS_EX_APPWINDOW
          if ((ex & 0x80) != 0 && !app) return true;   // WS_EX_TOOLWINDOW
          if ((ex & 0x8000000) != 0 && !app) return true; // WS_EX_NOACTIVATE
          if (N.GetWindow(h, 4 /* GW_OWNER */) != IntPtr.Zero && !app) return true;
          int cloaked = 0;
          N.DwmGetWindowAttribute(h, 14, out cloaked, 4);
          if (cloaked != 0) return true;
          string cls = Cls(h);
          if (cls == "Shell_TrayWnd" || cls == "Shell_SecondaryTrayWnd" || cls == "Progman" || cls == "WorkerW" || cls == "Windows.UI.Core.CoreWindow") return true;
          var sb = new StringBuilder(len + 2);
          N.GetWindowText(h, sb, len + 1);
          uint pid; N.GetWindowThreadProcessId(h, out pid);
          string exe = ExePath(pid);
          string aumid;
          if (!aumidCache.TryGetValue(hv, out aumid)) { aumid = WindowAumid(h); aumidCache[hv] = aumid; }
          seen.Add(hv);
          if (!first) b.Append(',');
          first = false;
          b.Append("{\"h\":\"").Append(hv).Append("\",\"t\":").Append(Q(sb.ToString()))
           .Append(",\"p\":").Append(pid).Append(",\"e\":").Append(Q(exe)).Append(",\"d\":").Append(Q(Describe(exe))).Append(",\"a\":").Append(Q(aumid))
           .Append(",\"m\":").Append(N.IsIconic(h) ? "true" : "false").Append('}');
        } catch { }
        return true;
      }, IntPtr.Zero);
      b.Append("]}");
      if (aumidCache.Count > 400) { var keep = new Dictionary<long, string>(); foreach (var kv in aumidCache) if (seen.Contains(kv.Key)) keep[kv.Key] = kv.Value; aumidCache = keep; }
      return b.ToString();
    }

    // Traz a janela para a frente (o Windows dificulta isso para processos em segundo plano).
    public static bool Activate(long hv) {
      IntPtr h = new IntPtr(hv);
      if (!N.IsWindow(h)) return false;
      if (N.IsIconic(h)) N.ShowWindow(h, 9 /* SW_RESTORE */);
      if (N.SetForegroundWindow(h) && N.GetForegroundWindow() == h) return true;
      IntPtr fg = N.GetForegroundWindow();
      uint dummy;
      uint fgThread = N.GetWindowThreadProcessId(fg, out dummy);
      uint me = N.GetCurrentThreadId();
      if (fgThread != 0 && fgThread != me) {
        N.AttachThreadInput(me, fgThread, true);
        N.BringWindowToTop(h);
        N.SetForegroundWindow(h);
        N.AttachThreadInput(me, fgThread, false);
      }
      if (N.GetForegroundWindow() == h) return true;
      N.SwitchToThisWindow(h, true);
      return N.GetForegroundWindow() == h;
    }
    public static void Minimize(long hv) { N.ShowWindowAsync(new IntPtr(hv), 6 /* SW_MINIMIZE */); }
    public static void Close(long hv) { N.PostMessage(new IntPtr(hv), 0x0010 /* WM_CLOSE */, IntPtr.Zero, IntPtr.Zero); }

    // ---------- Barra do Windows ----------
    public static long TrayHwnd() { return N.FindWindow("Shell_TrayWnd", null).ToInt64(); }
    public static bool TrayVisible() { IntPtr h = N.FindWindow("Shell_TrayWnd", null); return h != IntPtr.Zero && N.IsWindowVisible(h); }
    public static void HideTray() { IntPtr h = N.FindWindow("Shell_TrayWnd", null); if (h != IntPtr.Zero) N.ShowWindow(h, 0); }
    public static void ShowTray() { IntPtr h = N.FindWindow("Shell_TrayWnd", null); if (h != IntPtr.Zero) N.ShowWindow(h, 5); }
    public static bool TrayAutoHide() {
      var d = new APPBARDATA(); d.cbSize = Marshal.SizeOf(typeof(APPBARDATA));
      return (N.SHAppBarMessage(4 /* ABM_GETSTATE */, ref d) & 1) != 0;
    }

    static MONITORINFO Primary() {
      var mi = new MONITORINFO(); mi.cbSize = Marshal.SizeOf(typeof(MONITORINFO));
      IntPtr m = N.MonitorFromPoint(new POINT { X = 0, Y = 0 }, 1 /* PRIMARY */);
      N.GetMonitorInfo(m, ref mi);
      return mi;
    }
    public static string Work() {
      Init();
      RECT r = new RECT(); N.SystemParametersInfo(0x30, 0, ref r, 0);
      var mi = Primary();
      return "{\"work\":[" + r.Left + "," + r.Top + "," + r.Right + "," + r.Bottom + "],\"mon\":[" + mi.rcMonitor.Left + "," + mi.rcMonitor.Top + "," + mi.rcMonitor.Right + "," + mi.rcMonitor.Bottom + "]}";
    }
    // Reserva "reserve" pixels embaixo do monitor principal (o topo continua como está: a Ilha pode usar).
    public static bool SetBottom(int reserve) {
      Init();
      var mi = Primary();
      RECT r = new RECT(); N.SystemParametersInfo(0x30, 0, ref r, 0);
      int want = mi.rcMonitor.Bottom - Math.Max(0, reserve);
      if (r.Bottom == want) return false;
      r.Bottom = want;
      N.SystemParametersInfo(0x2F /* SPI_SETWORKAREA */, 0, ref r, 2 /* SPIF_SENDCHANGE */);
      return true;
    }
    // Devolve a área de trabalho de antes: termina onde começa a barra do Windows.
    public static void RestoreBottom() {
      Init();
      var mi = Primary();
      int bottom = mi.rcMonitor.Bottom;
      IntPtr t = N.FindWindow("Shell_TrayWnd", null);
      RECT tr;
      if (t != IntPtr.Zero && !TrayAutoHide() && N.GetWindowRect(t, out tr)) {
        // Só quando a barra do Windows fica embaixo (o normal no Windows 11).
        if (tr.Bottom >= mi.rcMonitor.Bottom - 2 && tr.Top > (mi.rcMonitor.Top + mi.rcMonitor.Bottom) / 2) bottom = tr.Top;
      }
      RECT r = new RECT(); N.SystemParametersInfo(0x30, 0, ref r, 0);
      if (r.Bottom == bottom) return;
      r.Bottom = bottom;
      N.SystemParametersInfo(0x2F, 0, ref r, 2);
    }

    // ---------- Tela cheia (jogos, vídeos) ----------
    public static bool Fullscreen() {
      Init();
      try {
        // (Sem SHQueryUserNotificationState: ele às vezes fica preso em "tela cheia" depois de um jogo.)
        IntPtr fg = N.GetForegroundWindow();
        if (fg == IntPtr.Zero || own.Contains(fg.ToInt64()) || !N.IsWindowVisible(fg)) return false;
        string c = Cls(fg);
        if (c == "Progman" || c == "WorkerW" || c == "Shell_TrayWnd" || c == "Shell_SecondaryTrayWnd" || c == "Windows.UI.Core.CoreWindow" || c == "XamlExplorerHostIslandWindow") return false;
        RECT r;
        if (!N.GetWindowRect(fg, out r)) return false;
        var mi = new MONITORINFO(); mi.cbSize = Marshal.SizeOf(typeof(MONITORINFO));
        if (!N.GetMonitorInfo(N.MonitorFromWindow(fg, 2), ref mi)) return false;
        if ((mi.dwFlags & 1) == 0) return false;
        return r.Left <= mi.rcMonitor.Left && r.Top <= mi.rcMonitor.Top && r.Right >= mi.rcMonitor.Right && r.Bottom >= mi.rcMonitor.Bottom;
      } catch { return false; }
    }

    // ---------- Teclado (atalhos do Windows) ----------
    public static void Keys(string combo) {
      var vks = new List<byte>();
      foreach (var p in combo.Split('+')) {
        switch (p) {
          case "win": vks.Add(0x5B); break;
          case "ctrl": vks.Add(0x11); break;
          case "shift": vks.Add(0x10); break;
          case "alt": vks.Add(0x12); break;
          case "tab": vks.Add(0x09); break;
          case "esc": vks.Add(0x1B); break;
          default: if (p.Length == 1) vks.Add((byte)char.ToUpperInvariant(p[0])); break;
        }
      }
      foreach (var k in vks) N.keybd_event(k, 0, k == 0x5B ? 1u : 0u, UIntPtr.Zero);
      for (int i = vks.Count - 1; i >= 0; i--) N.keybd_event(vks[i], 0, (vks[i] == 0x5B ? 1u : 0u) | 2u, UIntPtr.Zero);
    }

    // ---------- Volume ----------
    static IMMDeviceEnumerator en;
    static IMMDeviceEnumerator En() { if (en == null) en = (IMMDeviceEnumerator)new MMDeviceEnumeratorCom(); return en; }
    static IAudioEndpointVolume Endpoint(out string name) {
      name = "";
      IMMDevice dev;
      if (En().GetDefaultAudioEndpoint(0, 1, out dev) != 0 || dev == null) return null;
      try {
        IPropertyStore ps;
        if (dev.OpenPropertyStore(0, out ps) == 0 && ps != null) {
          var k = new PROPERTYKEY(new Guid("a45c254e-df1c-4efd-8020-67d146a850e0"), 14);
          PROPVARIANT v;
          if (ps.GetValue(ref k, out v) == 0) { if (v.vt == 31 && v.p != IntPtr.Zero) name = Marshal.PtrToStringUni(v.p); N.PropVariantClear(ref v); }
        }
      } catch { }
      Guid iid = typeof(IAudioEndpointVolume).GUID;
      object o;
      if (dev.Activate(ref iid, 23, IntPtr.Zero, out o) != 0) return null;
      return (IAudioEndpointVolume)o;
    }
    public static string Volume() {
      try {
        string name;
        var ep = Endpoint(out name);
        if (ep == null) return "{\"ok\":false}";
        float v; bool m;
        ep.GetMasterVolumeLevelScalar(out v);
        ep.GetMute(out m);
        return "{\"ok\":true,\"v\":" + Math.Round(v * 100) + ",\"m\":" + (m ? "true" : "false") + ",\"d\":" + Q(name) + "}";
      } catch { en = null; return "{\"ok\":false}"; }
    }
    public static void SetVolume(int pct) {
      try { string n; var ep = Endpoint(out n); if (ep == null) return; Guid g = Guid.Empty; ep.SetMasterVolumeLevelScalar(Math.Max(0, Math.Min(100, pct)) / 100f, ref g); if (pct > 0) ep.SetMute(false, ref g); } catch { en = null; }
    }
    public static void SetMute(bool m) {
      try { string n; var ep = Endpoint(out n); if (ep == null) return; Guid g = Guid.Empty; ep.SetMute(m, ref g); } catch { en = null; }
    }

    // Volume de cada app (mixer).
    static List<IAudioSessionControl2> Sessions() {
      var list = new List<IAudioSessionControl2>();
      IMMDevice dev;
      if (En().GetDefaultAudioEndpoint(0, 1, out dev) != 0 || dev == null) return list;
      Guid iid = typeof(IAudioSessionManager2).GUID;
      object o;
      if (dev.Activate(ref iid, 23, IntPtr.Zero, out o) != 0) return list;
      IAudioSessionEnumerator e;
      if (((IAudioSessionManager2)o).GetSessionEnumerator(out e) != 0) return list;
      int c; e.GetCount(out c);
      for (int j = 0; j < c; j++) { IAudioSessionControl2 s; if (e.GetSession(j, out s) == 0 && s != null) list.Add(s); }
      return list;
    }
    public static string Mixer(long ownPid) {
      var b = new StringBuilder("[");
      try {
        var byPid = new Dictionary<uint, float[]>(); // pid -> vol, muted, peak, active
        foreach (var s in Sessions()) {
          try {
            if (s.IsSystemSoundsSession() == 0) continue;
            uint pid; s.GetProcessId(out pid);
            if (pid == 0 || pid == ownPid) continue;
            int st; s.GetState(out st);
            if (st == 2) continue; // expirada
            var vol = s as ISimpleAudioVolume;
            float lv = 1; bool mu = false; float pk = 0;
            if (vol != null) { vol.GetMasterVolume(out lv); vol.GetMute(out mu); }
            var meter = s as IAudioMeterInformation;
            if (meter != null) meter.GetPeakValue(out pk);
            float[] a;
            if (!byPid.TryGetValue(pid, out a)) { a = new float[] { lv, mu ? 1 : 0, pk, st == 1 ? 1 : 0 }; byPid[pid] = a; }
            else { a[2] = Math.Max(a[2], pk); if (st == 1) a[3] = 1; }
          } catch { }
        }
        bool first = true;
        foreach (var kv in byPid) {
          string exe = ExePath(kv.Key);
          if (!first) b.Append(',');
          first = false;
          b.Append("{\"pid\":").Append(kv.Key).Append(",\"e\":").Append(Q(exe)).Append(",\"n\":").Append(Q(Describe(exe)))
           .Append(",\"v\":").Append(Math.Round(kv.Value[0] * 100)).Append(",\"m\":").Append(kv.Value[1] > 0 ? "true" : "false")
           .Append(",\"pk\":").Append(Math.Round(kv.Value[2], 3).ToString(System.Globalization.CultureInfo.InvariantCulture))
           .Append(",\"on\":").Append(kv.Value[3] > 0 ? "true" : "false").Append('}');
        }
      } catch { en = null; }
      b.Append(']');
      return b.ToString();
    }
    public static void SetAppVolume(uint pid, int pct, int mute) {
      try {
        Guid g = Guid.Empty;
        foreach (var s in Sessions()) {
          uint p; s.GetProcessId(out p);
          if (p != pid) continue;
          var vol = s as ISimpleAudioVolume;
          if (vol == null) continue;
          if (pct >= 0) vol.SetMasterVolume(Math.Max(0, Math.Min(100, pct)) / 100f, ref g);
          if (mute >= 0) vol.SetMute(mute == 1, ref g);
        }
      } catch { en = null; }
    }

    // ---------- Bateria ----------
    public static string Power() {
      SYSTEM_POWER_STATUS s;
      if (!N.GetSystemPowerStatus(out s)) return "{\"has\":false}";
      bool has = (s.BatteryFlag & 128) == 0 && s.BatteryFlag != 255 && s.BatteryLifePercent != 255;
      return "{\"has\":" + (has ? "true" : "false") + ",\"pct\":" + (s.BatteryLifePercent == 255 ? 0 : s.BatteryLifePercent) +
        ",\"ac\":" + (s.ACLineStatus == 1 ? "true" : "false") + ",\"chg\":" + ((s.BatteryFlag & 8) != 0 ? "true" : "false") +
        ",\"saver\":" + (s.SystemStatusFlag == 1 ? "true" : "false") + ",\"secs\":" + s.BatteryLifeTime + "}";
    }

    // ---------- Lixeira ----------
    public static string RecycleBin() {
      var i = new SHQUERYRBINFO(); i.cbSize = Marshal.SizeOf(typeof(SHQUERYRBINFO));
      if (N.SHQueryRecycleBin(null, ref i) != 0) return "{\"n\":0,\"size\":0}";
      return "{\"n\":" + i.i64NumItems + ",\"size\":" + i.i64Size + "}";
    }
    public static void EmptyRecycleBin() { N.SHEmptyRecycleBin(IntPtr.Zero, null, 0); } // o Windows pergunta antes

    // ---------- Papel de parede (para o vidro mostrar o que está atrás da barra) ----------
    public static string Wallpaper() {
      try {
        var w = (IDesktopWallpaper)new DesktopWallpaperCom();
        uint n; w.GetMonitorDevicePathCount(out n);
        var mi = Primary();
        string path = "", id0 = null;
        for (uint i = 0; i < n; i++) {
          string id; if (w.GetMonitorDevicePathAt(i, out id) != 0) continue;
          RECT r; if (w.GetMonitorRECT(id, out r) != 0) continue;
          if (id0 == null) id0 = id;
          if (r.Left == mi.rcMonitor.Left && r.Top == mi.rcMonitor.Top) { id0 = id; break; }
        }
        if (id0 != null) w.GetWallpaper(id0, out path);
        if (string.IsNullOrEmpty(path)) w.GetWallpaper(null, out path);
        int pos; w.GetPosition(out pos);
        uint color; w.GetBackgroundColor(out color);
        long mtime = 0;
        try { if (!string.IsNullOrEmpty(path) && File.Exists(path)) mtime = File.GetLastWriteTimeUtc(path).Ticks; } catch { }
        Marshal.ReleaseComObject(w);
        return "{\"path\":" + Q(path) + ",\"pos\":" + pos + ",\"color\":" + color + ",\"mtime\":" + mtime + "}";
      } catch { return "{\"path\":\"\",\"pos\":4,\"color\":0,\"mtime\":0}"; }
    }

    // ---------- Ícone de um app (exe, atalho, pasta ou app da Loja) em PNG com transparência ----------
    public static string Icon(string target, int size) {
      IntPtr hbmp = IntPtr.Zero;
      try {
        Guid iid = typeof(IShellItemImageFactory).GUID;
        IShellItemImageFactory f;
        if (N.SHCreateItemFromParsingName(target, IntPtr.Zero, ref iid, out f) != 0 || f == null) return "";
        int hr = f.GetImage(new SIZE(size, size), 0x1 /* BIGGERSIZEOK */ | 0x4 /* ICONONLY */, out hbmp);
        Marshal.ReleaseComObject(f);
        if (hr != 0 || hbmp == IntPtr.Zero) return "";
        var ds = new DIBSECTION();
        if (N.GetObject(hbmp, Marshal.SizeOf(typeof(DIBSECTION)), ref ds) == 0 || ds.dsBm.bmBits == IntPtr.Zero || ds.dsBm.bmBitsPixel != 32) {
          using (var bm = Image.FromHbitmap(hbmp)) using (var ms = new MemoryStream()) { bm.Save(ms, ImageFormat.Png); return Convert.ToBase64String(ms.ToArray()); }
        }
        int w = ds.dsBm.bmWidth, h = ds.dsBm.bmHeight, stride = ds.dsBm.bmWidthBytes;
        var bytes = new byte[stride * h];
        Marshal.Copy(ds.dsBm.bmBits, bytes, 0, bytes.Length);
        bool bottomUp = ds.dsBmih.biHeight > 0;
        bool anyAlpha = false;
        for (int i = 3; i < bytes.Length; i += 4) if (bytes[i] != 0) { anyAlpha = true; break; }
        using (var bmp = new Bitmap(w, h, PixelFormat.Format32bppArgb)) {
          var data = bmp.LockBits(new Rectangle(0, 0, w, h), ImageLockMode.WriteOnly, PixelFormat.Format32bppArgb);
          var row = new byte[w * 4];
          for (int y = 0; y < h; y++) {
            int src = (bottomUp ? (h - 1 - y) : y) * stride;
            for (int x = 0; x < w; x++) {
              int o = src + x * 4;
              byte bl = bytes[o], g = bytes[o + 1], r = bytes[o + 2], a = anyAlpha ? bytes[o + 3] : (byte)255;
              if (anyAlpha && a > 0 && a < 255) { // desfaz o alfa pré-multiplicado
                r = (byte)Math.Min(255, r * 255 / a); g = (byte)Math.Min(255, g * 255 / a); bl = (byte)Math.Min(255, bl * 255 / a);
              }
              row[x * 4] = bl; row[x * 4 + 1] = g; row[x * 4 + 2] = r; row[x * 4 + 3] = a;
            }
            Marshal.Copy(row, 0, new IntPtr(data.Scan0.ToInt64() + (long)y * data.Stride), w * 4);
          }
          bmp.UnlockBits(data);
          using (var ms = new MemoryStream()) { bmp.Save(ms, ImageFormat.Png); return Convert.ToBase64String(ms.ToArray()); }
        }
      } catch { return ""; }
      finally { if (hbmp != IntPtr.Zero) N.DeleteObject(hbmp); }
    }
  }
}
