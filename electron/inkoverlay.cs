// InkNote native ink overlay.
// A see-through, click-through window that sits exactly over the InkNote window and draws the stroke
// under the pen ("wet ink") straight to the screen, ahead of the browser engine. InkNote sends it the
// newest pen points over stdin; when the finished stroke is on the page, InkNote tells it to wipe.
//
//   S id r g b clipX clipY clipW clipH        a stroke starts (colour, and the page area it may draw in)
//   P id first count (x y width)* T nx ny px py   points from index 'first' on; nib position and predicted tip
//   E id                                       the pen lifted (drop the predicted tip)
//   C id                                       the stroke is on the page now: wipe it here
//   X                                          wipe everything
// All coordinates are physical pixels measured from the top-left of the InkNote window's content.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Globalization;
using System.IO;
using System.Runtime;
using System.Runtime.InteropServices;
using System.Runtime.Versioning;
using System.Threading;
using System.Windows.Forms;

[assembly: TargetFramework(".NETFramework,Version=v4.8", FrameworkDisplayName = ".NET Framework 4.8")]

namespace InkOverlay
{
    static class Native
    {
        public const int SRCCOPY = 0x00CC0020;
        public const int WS_POPUP = unchecked((int)0x80000000);
        public const int WS_EX_LAYERED = 0x80000, WS_EX_TRANSPARENT = 0x20, WS_EX_TOOLWINDOW = 0x80, WS_EX_NOACTIVATE = 0x08000000;
        public const int GWLP_HWNDPARENT = -8;
        public const uint SWP_NOZORDER = 0x4, SWP_NOACTIVATE = 0x10;

        [StructLayout(LayoutKind.Sequential)]
        public struct POINT { public int X, Y; }

        [StructLayout(LayoutKind.Sequential)]
        public struct RECT { public int Left, Top, Right, Bottom; }

        [StructLayout(LayoutKind.Sequential)]
        public struct BITMAPINFOHEADER
        {
            public uint biSize;
            public int biWidth;
            public int biHeight;
            public ushort biPlanes;
            public ushort biBitCount;
            public uint biCompression;
            public uint biSizeImage;
            public int biXPelsPerMeter;
            public int biYPelsPerMeter;
            public uint biClrUsed;
            public uint biClrImportant;
        }

        [StructLayout(LayoutKind.Sequential)]
        public struct UPDATELAYEREDWINDOWINFO
        {
            public int cbSize;
            public IntPtr hdcDst;
            public IntPtr pptDst;
            public IntPtr psize;
            public IntPtr hdcSrc;
            public IntPtr pptSrc;
            public int crKey;
            public IntPtr pblend;
            public int dwFlags;
            public IntPtr prcDirty;
        }

        [DllImport("user32.dll")] public static extern bool SetProcessDpiAwarenessContext(IntPtr ctx);
        [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
        [DllImport("user32.dll")] public static extern bool UpdateLayeredWindowIndirect(IntPtr hwnd, ref UPDATELAYEREDWINDOWINFO info);
        [DllImport("user32.dll", EntryPoint = "SetWindowLongPtrW")] public static extern IntPtr SetWindowLongPtr64(IntPtr hwnd, int index, IntPtr value);
        [DllImport("user32.dll", EntryPoint = "SetWindowLongW")] public static extern int SetWindowLong32(IntPtr hwnd, int index, int value);
        [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr hwnd, IntPtr after, int x, int y, int w, int h, uint flags);
        [DllImport("user32.dll")] public static extern bool GetClientRect(IntPtr hwnd, out RECT r);
        [DllImport("user32.dll")] public static extern bool ClientToScreen(IntPtr hwnd, ref POINT p);
        [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr hwnd);
        [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hwnd, int cmd);
        [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr hwnd);
        [DllImport("gdi32.dll")] public static extern IntPtr CreateCompatibleDC(IntPtr dc);
        [DllImport("gdi32.dll")] public static extern IntPtr CreateDIBSection(IntPtr dc, ref BITMAPINFOHEADER bmi, uint usage, out IntPtr bits, IntPtr section, uint offset);
        [DllImport("gdi32.dll")] public static extern IntPtr SelectObject(IntPtr dc, IntPtr obj);
        [DllImport("gdi32.dll")] public static extern bool DeleteObject(IntPtr obj);
        [DllImport("gdi32.dll")] public static extern bool DeleteDC(IntPtr dc);
        [DllImport("gdi32.dll")] public static extern bool BitBlt(IntPtr dst, int x, int y, int w, int h, IntPtr src, int sx, int sy, int rop);
        [DllImport("gdi32.dll")] public static extern bool GdiFlush();
    }

    // An off-screen picture with see-through pixels that GDI+ can draw into and Windows can show directly.
    sealed class Surface : IDisposable
    {
        public readonly int W, H;
        public readonly IntPtr Hdc;
        public readonly Graphics G;
        IntPtr dib, oldBmp;
        Bitmap bmp;

        public Surface(int w, int h)
        {
            W = w; H = h;
            Hdc = Native.CreateCompatibleDC(IntPtr.Zero);
            Native.BITMAPINFOHEADER bi = new Native.BITMAPINFOHEADER();
            bi.biSize = 40; bi.biWidth = w; bi.biHeight = -h; bi.biPlanes = 1; bi.biBitCount = 32;
            IntPtr bits;
            dib = Native.CreateDIBSection(Hdc, ref bi, 0, out bits, IntPtr.Zero, 0);
            if (dib == IntPtr.Zero || bits == IntPtr.Zero) throw new InvalidOperationException("Could not create drawing surface " + w + "x" + h);
            oldBmp = Native.SelectObject(Hdc, dib);
            bmp = new Bitmap(w, h, w * 4, PixelFormat.Format32bppPArgb, bits);
            G = Graphics.FromImage(bmp);
            G.SmoothingMode = SmoothingMode.AntiAlias;
            G.PixelOffsetMode = PixelOffsetMode.Half;
            G.Clear(Color.Transparent);
        }

        public void Dispose()
        {
            G.Dispose();
            bmp.Dispose();
            Native.SelectObject(Hdc, oldBmp);
            Native.DeleteObject(dib);
            Native.DeleteDC(Hdc);
        }
    }

    sealed class WetStroke
    {
        public int Id;
        public Color Color;
        public Rectangle Clip;
        public bool Ended, HasTip;
        public float NibX, NibY, TipX, TipY;
        public readonly List<float> X = new List<float>(), Y = new List<float>(), W = new List<float>();
        public float MaxW = 1;
        public long LastTick;

        // bounds of the points from index 'from' to the end
        public Rectangle BoundsFrom(int from)
        {
            int n = X.Count;
            if (from < 0) from = 0;
            if (from >= n) return Rectangle.Empty;
            float x0 = float.MaxValue, y0 = float.MaxValue, x1 = float.MinValue, y1 = float.MinValue;
            for (int i = from; i < n; i++)
            {
                if (X[i] < x0) x0 = X[i]; if (X[i] > x1) x1 = X[i];
                if (Y[i] < y0) y0 = Y[i]; if (Y[i] > y1) y1 = Y[i];
            }
            float pad = MaxW / 2 + 3;
            return Rectangle.FromLTRB((int)Math.Floor(x0 - pad), (int)Math.Floor(y0 - pad), (int)Math.Ceiling(x1 + pad), (int)Math.Ceiling(y1 + pad));
        }
    }

    sealed class OverlayForm : Form
    {
        readonly IntPtr owner;
        readonly List<WetStroke> live = new List<WetStroke>();
        readonly Queue<string> queue = new Queue<string>();
        readonly System.Windows.Forms.Timer timer = new System.Windows.Forms.Timer();
        bool drainPosted;
        Surface ink, shown;          // ink = the real points; shown = ink plus the predicted tip
        int winX, winY, winW, winH;
        Rectangle dirty, tipRect;
        bool needFull, shownOnce;
        IntPtr pDst, pSize, pSrc, pBlend, pRect;

        public OverlayForm(IntPtr ownerHwnd)
        {
            owner = ownerHwnd;
            FormBorderStyle = FormBorderStyle.None;
            ShowInTaskbar = false;
            StartPosition = FormStartPosition.Manual;
            AutoScaleMode = AutoScaleMode.None;
            Text = "InkNote ink";
            pDst = Marshal.AllocHGlobal(8); pSize = Marshal.AllocHGlobal(8); pSrc = Marshal.AllocHGlobal(8);
            pBlend = Marshal.AllocHGlobal(4); pRect = Marshal.AllocHGlobal(16);
            Marshal.WriteInt32(pSrc, 0, 0); Marshal.WriteInt32(pSrc, 4, 0);
            Marshal.WriteByte(pBlend, 0, 0);    // AC_SRC_OVER
            Marshal.WriteByte(pBlend, 1, 0);
            Marshal.WriteByte(pBlend, 2, 255);  // whole-window opacity
            Marshal.WriteByte(pBlend, 3, 1);    // AC_SRC_ALPHA: per-pixel see-through
            timer.Interval = 250;
            timer.Tick += delegate { Housekeeping(); };
        }

        protected override bool ShowWithoutActivation { get { return true; } }

        protected override CreateParams CreateParams
        {
            get
            {
                CreateParams cp = base.CreateParams;
                cp.Style = Native.WS_POPUP;
                cp.ExStyle |= Native.WS_EX_LAYERED | Native.WS_EX_TRANSPARENT | Native.WS_EX_TOOLWINDOW | Native.WS_EX_NOACTIVATE;
                return cp;
            }
        }

        protected override void OnHandleCreated(EventArgs e)
        {
            base.OnHandleCreated(e);
            // stay just above the InkNote window, and hide / minimise with it
            if (IntPtr.Size == 8) Native.SetWindowLongPtr64(Handle, Native.GWLP_HWNDPARENT, owner);
            else Native.SetWindowLong32(Handle, Native.GWLP_HWNDPARENT, owner.ToInt32());
            FitToOwner();
            timer.Start();
        }

        protected override void OnPaintBackground(PaintEventArgs e) { }
        protected override void OnPaint(PaintEventArgs e) { }

        // ---------------------------------------------------------------- placement

        void Housekeeping()
        {
            if (!Native.IsWindow(owner)) { Environment.Exit(0); return; }
            if (!shownOnce)
            {
                // Windows may ignore how a program asks to show its first window; ask again, without taking focus
                shownOnce = true;
                Native.ShowWindow(Handle, 4); // SW_SHOWNOACTIVATE
                needFull = true; Present();
            }
            FitToOwner();
            // safety net: a stroke InkNote stopped talking about is wiped after a few seconds
            long now = Stopwatch.GetTimestamp();
            bool stale = false;
            for (int i = live.Count - 1; i >= 0; i--)
                if ((now - live[i].LastTick) / (double)Stopwatch.Frequency > 4.0) { Invalidate(live[i]); live.RemoveAt(i); stale = true; }
            if (stale) { Repaint(dirty); Present(); }
        }

        void FitToOwner()
        {
            if (Native.IsIconic(owner)) return;
            Native.RECT r; Native.POINT p = new Native.POINT();
            if (!Native.GetClientRect(owner, out r) || !Native.ClientToScreen(owner, ref p)) return;
            int w = r.Right - r.Left, h = r.Bottom - r.Top;
            if (w <= 0 || h <= 0) return;
            if (ink != null && p.X == winX && p.Y == winY && w == winW && h == winH) return;
            bool resized = ink == null || w != winW || h != winH;
            winX = p.X; winY = p.Y; winW = w; winH = h;
            if (resized)
            {
                if (ink != null) { ink.Dispose(); shown.Dispose(); }
                ink = new Surface(w, h);
                shown = new Surface(w, h);
                live.Clear();
                dirty = Rectangle.Empty; tipRect = Rectangle.Empty;
            }
            Native.SetWindowPos(Handle, IntPtr.Zero, winX, winY, winW, winH, Native.SWP_NOZORDER | Native.SWP_NOACTIVATE);
            needFull = true;
            Present();
        }

        // ---------------------------------------------------------------- messages from InkNote

        public void Post(string line)
        {
            bool post = false;
            lock (queue) { queue.Enqueue(line); if (!drainPosted) { drainPosted = true; post = true; } }
            if (post) { try { BeginInvoke(new MethodInvoker(Drain)); } catch { } }
        }

        void Drain()
        {
            while (true)
            {
                string line;
                lock (queue)
                {
                    if (queue.Count == 0) { drainPosted = false; break; }
                    line = queue.Dequeue();
                }
                try { Handle1(line); } catch { }
            }
            try { Present(); } catch { }
        }

        static float F(string s) { return float.Parse(s, CultureInfo.InvariantCulture); }
        static int I(string s) { return (int)Math.Round(double.Parse(s, CultureInfo.InvariantCulture)); }

        WetStroke Find(int id)
        {
            for (int i = 0; i < live.Count; i++) if (live[i].Id == id) return live[i];
            return null;
        }

        void Handle1(string line)
        {
            if (line.Length == 0 || ink == null) return;
            string[] a = line.Split(' ');
            char c = line[0];
            if (c == 'S' && a.Length >= 9)
            {
                FitToOwner();
                WetStroke s = new WetStroke();
                s.Id = I(a[1]);
                s.Color = Color.FromArgb(255, Clamp(I(a[2])), Clamp(I(a[3])), Clamp(I(a[4])));
                s.Clip = new Rectangle(I(a[5]), I(a[6]), I(a[7]), I(a[8]));
                s.LastTick = Stopwatch.GetTimestamp();
                live.Add(s);
            }
            else if (c == 'P' && a.Length >= 4)
            {
                WetStroke s = Find(I(a[1]));
                if (s == null) return;
                int first = I(a[2]), count = I(a[3]);
                if (first < 0 || first > s.X.Count || a.Length < 4 + count * 3) return;
                Rectangle before = s.BoundsFrom(first - 1);
                int cut = s.X.Count - first;
                if (cut > 0) { s.X.RemoveRange(first, cut); s.Y.RemoveRange(first, cut); s.W.RemoveRange(first, cut); }
                int k = 4;
                for (int i = 0; i < count; i++)
                {
                    float w = F(a[k + 2]);
                    s.X.Add(F(a[k])); s.Y.Add(F(a[k + 1])); s.W.Add(w);
                    if (w > s.MaxW) s.MaxW = w;
                    k += 3;
                }
                s.HasTip = false;
                if (a.Length >= k + 5 && a[k] == "T")
                {
                    s.NibX = F(a[k + 1]); s.NibY = F(a[k + 2]); s.TipX = F(a[k + 3]); s.TipY = F(a[k + 4]);
                    s.HasTip = true;
                }
                s.LastTick = Stopwatch.GetTimestamp();
                Repaint(Union(before, s.BoundsFrom(first - 1)));
            }
            else if (c == 'E' && a.Length >= 2)
            {
                WetStroke s = Find(I(a[1]));
                if (s != null) { s.Ended = true; s.HasTip = false; s.LastTick = Stopwatch.GetTimestamp(); }
            }
            else if (c == 'C' && a.Length >= 2)
            {
                WetStroke s = Find(I(a[1]));
                if (s == null) return;
                live.Remove(s);
                Repaint(s.BoundsFrom(0));
            }
            else if (c == 'X')
            {
                live.Clear();
                Repaint(new Rectangle(0, 0, ink.W, ink.H));
            }
        }

        static int Clamp(int v) { return v < 0 ? 0 : (v > 255 ? 255 : v); }

        static Rectangle Union(Rectangle a, Rectangle b)
        {
            if (a.IsEmpty) return b;
            if (b.IsEmpty) return a;
            return Rectangle.Union(a, b);
        }

        void Invalidate(WetStroke s) { dirty = Union(dirty, s.BoundsFrom(0)); }

        // ---------------------------------------------------------------- drawing

        // Wipes one patch of the ink picture and redraws every live stroke that crosses it.
        void Repaint(Rectangle r)
        {
            if (ink == null) return;
            r.Intersect(new Rectangle(0, 0, ink.W, ink.H));
            if (r.IsEmpty) return;
            Graphics g = ink.G;
            g.SetClip(r);
            g.Clear(Color.Transparent);
            for (int i = 0; i < live.Count; i++)
            {
                WetStroke s = live[i];
                Rectangle c = r; c.Intersect(s.Clip);
                if (c.IsEmpty) continue;
                g.SetClip(c);
                DrawStroke(g, s, r);
            }
            g.ResetClip();
            dirty = Union(dirty, r);
        }

        static void DrawStroke(Graphics g, WetStroke s, Rectangle r)
        {
            int n = s.X.Count;
            if (n == 0) return;
            if (n == 1)
            {
                float w = Math.Max(0.6f, s.W[0]);
                using (SolidBrush b = new SolidBrush(s.Color)) g.FillEllipse(b, s.X[0] - w / 2, s.Y[0] - w / 2, w, w);
                return;
            }
            float pad = s.MaxW / 2 + 2;
            float rl = r.Left - pad, rt = r.Top - pad, rr = r.Right + pad, rb = r.Bottom + pad;
            using (Pen pen = new Pen(s.Color))
            {
                pen.StartCap = LineCap.Round; pen.EndCap = LineCap.Round;
                for (int i = 1; i < n; i++)
                {
                    float x0 = s.X[i - 1], y0 = s.Y[i - 1], x1 = s.X[i], y1 = s.Y[i];
                    if ((x0 < rl && x1 < rl) || (x0 > rr && x1 > rr) || (y0 < rt && y1 < rt) || (y0 > rb && y1 > rb)) continue;
                    pen.Width = Math.Max(0.6f, (s.W[i - 1] + s.W[i]) / 2);
                    g.DrawLine(pen, x0, y0, x1, y1);
                }
            }
        }

        static Rectangle TipBounds(WetStroke s)
        {
            int n = s.X.Count;
            if (!s.HasTip || s.Ended || n == 0) return Rectangle.Empty;
            float lx = s.X[n - 1], ly = s.Y[n - 1], pad = s.W[n - 1] / 2 + 3;
            float x0 = Math.Min(lx, Math.Min(s.NibX, s.TipX)), x1 = Math.Max(lx, Math.Max(s.NibX, s.TipX));
            float y0 = Math.Min(ly, Math.Min(s.NibY, s.TipY)), y1 = Math.Max(ly, Math.Max(s.NibY, s.TipY));
            return Rectangle.FromLTRB((int)Math.Floor(x0 - pad), (int)Math.Floor(y0 - pad), (int)Math.Ceiling(x1 + pad), (int)Math.Ceiling(y1 + pad));
        }

        // Shows what changed: the real ink, plus the short stretch from the last point to the nib and a little beyond.
        void Present()
        {
            if (ink == null || !IsHandleCreated) return;
            Rectangle newTip = Rectangle.Empty;
            for (int i = 0; i < live.Count; i++) newTip = Union(newTip, TipBounds(live[i]));
            Rectangle full = new Rectangle(0, 0, ink.W, ink.H);
            Rectangle d = needFull ? full : Union(Union(dirty, tipRect), newTip);
            d.Intersect(full);
            dirty = Rectangle.Empty; tipRect = newTip;
            if (d.IsEmpty) return;

            Native.BitBlt(shown.Hdc, d.X, d.Y, d.Width, d.Height, ink.Hdc, d.X, d.Y, Native.SRCCOPY);
            Native.GdiFlush();
            for (int i = 0; i < live.Count; i++)
            {
                WetStroke s = live[i];
                int n = s.X.Count;
                if (!s.HasTip || s.Ended || n == 0) continue;
                Rectangle c = d; c.Intersect(s.Clip);
                if (c.IsEmpty) continue;
                shown.G.SetClip(c);
                using (Pen pen = new Pen(s.Color, Math.Max(0.6f, s.W[n - 1])))
                {
                    pen.StartCap = LineCap.Round; pen.EndCap = LineCap.Round; pen.LineJoin = LineJoin.Round;
                    PointF[] pts = new PointF[] { new PointF(s.X[n - 1], s.Y[n - 1]), new PointF(s.NibX, s.NibY), new PointF(s.TipX, s.TipY) };
                    shown.G.DrawLines(pen, pts);
                }
                shown.G.ResetClip();
            }

            Marshal.WriteInt32(pDst, 0, winX); Marshal.WriteInt32(pDst, 4, winY);
            Marshal.WriteInt32(pSize, 0, winW); Marshal.WriteInt32(pSize, 4, winH);
            Native.UPDATELAYEREDWINDOWINFO info = new Native.UPDATELAYEREDWINDOWINFO();
            info.cbSize = Marshal.SizeOf(typeof(Native.UPDATELAYEREDWINDOWINFO));
            info.pptDst = pDst; info.psize = pSize; info.hdcSrc = shown.Hdc; info.pptSrc = pSrc;
            info.pblend = pBlend; info.dwFlags = 2; // ULW_ALPHA
            bool ok = false;
            if (!needFull)
            {
                Marshal.WriteInt32(pRect, 0, d.Left); Marshal.WriteInt32(pRect, 4, d.Top);
                Marshal.WriteInt32(pRect, 8, d.Right); Marshal.WriteInt32(pRect, 12, d.Bottom);
                info.prcDirty = pRect;
                ok = Native.UpdateLayeredWindowIndirect(Handle, ref info);
            }
            if (!ok)
            {
                info.prcDirty = IntPtr.Zero;
                Native.UpdateLayeredWindowIndirect(Handle, ref info);
            }
            needFull = false;
        }
    }

    static class Program
    {
        [STAThread]
        static void Main(string[] args)
        {
            try { if (!Native.SetProcessDpiAwarenessContext(new IntPtr(-4))) Native.SetProcessDPIAware(); }
            catch { try { Native.SetProcessDPIAware(); } catch { } }
            long hwnd;
            if (args.Length < 1 || !long.TryParse(args[0], out hwnd) || !Native.IsWindow(new IntPtr(hwnd))) return;
            try { Process.GetCurrentProcess().PriorityClass = ProcessPriorityClass.AboveNormal; } catch { }
            try { GCSettings.LatencyMode = GCLatencyMode.SustainedLowLatency; } catch { }

            OverlayForm form = new OverlayForm(new IntPtr(hwnd));
            form.Load += delegate
            {
                Thread reader = new Thread(delegate()
                {
                    try
                    {
                        using (StreamReader r = new StreamReader(Console.OpenStandardInput()))
                        {
                            string line;
                            while ((line = r.ReadLine()) != null) form.Post(line);
                        }
                    }
                    catch { }
                    Environment.Exit(0); // InkNote closed
                });
                reader.IsBackground = true;
                reader.Start();
                try
                {
                    Stream o = Console.OpenStandardOutput();
                    byte[] ready = System.Text.Encoding.ASCII.GetBytes("READY\n");
                    o.Write(ready, 0, ready.Length); o.Flush();
                }
                catch { }
            };
            Application.Run(form);
        }
    }
}
