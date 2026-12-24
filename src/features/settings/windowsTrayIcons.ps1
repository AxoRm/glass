$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
Add-Type -AssemblyName System.Drawing
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @'
using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Runtime.InteropServices;

public static class GlassStockIcons {
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    private struct StockIconInfo {
        public uint Size;
        public IntPtr Icon;
        public int SystemIndex;
        public int ResourceIndex;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 260)]
        public string Path;
    }

    [DllImport("shell32.dll", CharSet = CharSet.Unicode)]
    private static extern int SHGetStockIconInfo(uint id, uint flags, ref StockIconInfo info);

    [DllImport("user32.dll")]
    private static extern bool DestroyIcon(IntPtr icon);

    public static string Read(uint id) {
        StockIconInfo info = new StockIconInfo();
        info.Size = (uint)Marshal.SizeOf(typeof(StockIconInfo));
        int result = SHGetStockIconInfo(id, 0x100, ref info);
        Marshal.ThrowExceptionForHR(result);
        if (info.Icon == IntPtr.Zero) throw new InvalidOperationException("Missing Windows icon");
        try {
            using (Icon icon = Icon.FromHandle(info.Icon))
            using (Bitmap bitmap = icon.ToBitmap())
            using (MemoryStream data = new MemoryStream()) {
                bitmap.Save(data, ImageFormat.Png);
                return "data:image/png;base64," + Convert.ToBase64String(data.ToArray());
            }
        } finally {
            DestroyIcon(info.Icon);
        }
    }
}
'@
$icons = @(2, 0, 3, 22, 71, 72, 94, 17, 79) | ForEach-Object {
    @{ id = [string]$_; iconDataUrl = [GlassStockIcons]::Read($_) }
}
ConvertTo-Json -InputObject @($icons) -Compress
