// InkNote keyboard-language helper.
// Prints the Windows language id of the InkNote window's keyboard layout ("LANG 0401" for Arabic) when it starts and
// whenever it changes, so new text boxes can start right to left while the keyboard is set to Arabic. It ends when
// InkNote closes its input or the window goes away. It only reads which layout is active; it never sees any keys.
using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Runtime.Versioning;
using System.Text;
using System.Threading;

[assembly: TargetFramework(".NETFramework,Version=v4.8", FrameworkDisplayName = ".NET Framework 4.8")]

static class KbLang
{
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr hwnd, IntPtr pid);
    [DllImport("user32.dll")] static extern IntPtr GetKeyboardLayout(uint thread);
    [DllImport("user32.dll")] static extern bool IsWindow(IntPtr hwnd);

    [STAThread]
    static int Main(string[] args)
    {
        long h;
        if (args.Length < 1 || !long.TryParse(args[0], out h)) return 1;
        IntPtr win = new IntPtr(h);
        Thread watch = new Thread(delegate()
        {
            try { Stream i = Console.OpenStandardInput(); byte[] b = new byte[64]; while (i.Read(b, 0, b.Length) > 0) { } } catch { }
            Environment.Exit(0);   // InkNote closed
        });
        watch.IsBackground = true;
        watch.Start();
        Stream o = Console.OpenStandardOutput();
        int last = -1;
        while (IsWindow(win))
        {
            uint thread = GetWindowThreadProcessId(win, IntPtr.Zero);
            int lang = thread == 0 ? 0 : (int)((long)GetKeyboardLayout(thread) & 0xFFFF);
            if (lang != 0 && lang != last)
            {
                last = lang;
                byte[] line = Encoding.ASCII.GetBytes("LANG " + lang.ToString("x4") + "\n");
                try { o.Write(line, 0, line.Length); o.Flush(); } catch { return 0; }
            }
            Thread.Sleep(150);
        }
        return 0;
    }
}
