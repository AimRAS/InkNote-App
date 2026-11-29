// InkNote Setup.exe: a tiny Windows program (no console window) that carries the setup script, the logo and the
// whole app inside itself. It writes the script to a temporary folder and starts it hidden, pointing it back at
// this file so the script can unpack the app straight out of it. Layout of the file:
//   [this program][install.ps1][icon.png][app zip][32-byte version block "INKVER.."][48-byte trailer]
// When the same (or a newer) InkNote is already installed, a plain double-click just opens InkNote.
// "/setup" forces the setup window, "/update" is what InkNote's own updater passes, "/uninstall" removes it.
// trailer = "INKSETUP" + ps1Off + ps1Len + pngOff + pngLen + zipOff   (little-endian 64-bit numbers)
#include <windows.h>
#include <wchar.h>
#include <stdlib.h>
#include <shellapi.h>

static int readAt(HANDLE f, LONGLONG off, void *buf, DWORD n) {
    LARGE_INTEGER li; li.QuadPart = off; DWORD got = 0;
    if (!SetFilePointerEx(f, li, NULL, FILE_BEGIN)) return 0;
    return ReadFile(f, buf, n, &got, NULL) && got == n;
}
static int dump(HANDLE f, LONGLONG off, LONGLONG len, const wchar_t *path) {
    HANDLE o = CreateFileW(path, GENERIC_WRITE, 0, NULL, CREATE_ALWAYS, FILE_ATTRIBUTE_NORMAL, NULL);
    if (o == INVALID_HANDLE_VALUE) return 0;
    char buf[65536]; LONGLONG left = len; int ok = 1;
    LARGE_INTEGER li; li.QuadPart = off; SetFilePointerEx(f, li, NULL, FILE_BEGIN);
    while (left > 0 && ok) { DWORD want = left > (LONGLONG)sizeof buf ? (DWORD)sizeof buf : (DWORD)left, got = 0, put = 0;
        ok = ReadFile(f, buf, want, &got, NULL) && got == want && WriteFile(o, buf, got, &put, NULL) && put == got; left -= got; }
    CloseHandle(o); return ok;
}
static void ver(const char *s, int v[4]) { v[0] = v[1] = v[2] = v[3] = 0; for (int i = 0; i < 4 && *s; i++) { v[i] = atoi(s); while (*s && *s != '.') s++; if (*s == '.') s++; } }
static int cmpver(const char *a, const char *b) { int x[4], y[4]; ver(a, x); ver(b, y); for (int i = 0; i < 4; i++) if (x[i] != y[i]) return x[i] < y[i] ? -1 : 1; return 0; }
static void fail(const wchar_t *msg) { MessageBoxW(NULL, msg, L"InkNote Setup", MB_OK | MB_ICONERROR); }

int WINAPI wWinMain(HINSTANCE hi, HINSTANCE hp, LPWSTR cmd, int show) {
    wchar_t exe[32768]; if (!GetModuleFileNameW(NULL, exe, 32768)) { fail(L"Setup could not find itself."); return 1; }
    HANDLE f = CreateFileW(exe, GENERIC_READ, FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE, NULL, OPEN_EXISTING, 0, NULL);
    if (f == INVALID_HANDLE_VALUE) { fail(L"Setup could not open itself."); return 1; }
    LARGE_INTEGER size; GetFileSizeEx(f, &size);
    unsigned char t[48]; LONGLONG v[5];
    if (size.QuadPart < 48 || !readAt(f, size.QuadPart - 48, t, 48) || memcmp(t, "INKSETUP", 8) != 0) { CloseHandle(f); fail(L"This setup file is incomplete. Please download it again."); return 1; }
    memcpy(v, t + 8, 40);
    int un = cmd && (wcsstr(cmd, L"/uninstall") || wcsstr(cmd, L"-uninstall") || wcsstr(cmd, L"/Uninstall"));
    int force = cmd && (wcsstr(cmd, L"/setup") || wcsstr(cmd, L"/update") || wcsstr(cmd, L"/repair"));
    if (!un && !force) {   // already installed and up to date: open InkNote instead of the setup window
        char pv[27] = { 0 }; unsigned char vb[32];
        if (size.QuadPart > 80 && readAt(f, size.QuadPart - 80, vb, 32) && memcmp(vb, "INKVER", 6) == 0) memcpy(pv, vb + 6, 26);
        wchar_t iv[64]; DWORD ivn = sizeof iv;
        if (pv[0] && RegGetValueW(HKEY_CURRENT_USER, L"Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\InkNote", L"DisplayVersion", RRF_RT_REG_SZ, NULL, iv, &ivn) == ERROR_SUCCESS) {
            char ia[64]; WideCharToMultiByte(CP_UTF8, 0, iv, -1, ia, sizeof ia, NULL, NULL);
            wchar_t lnk[MAX_PATH + 80]; DWORD ln = GetEnvironmentVariableW(L"APPDATA", lnk, MAX_PATH);
            if (ln) wcscat(lnk, L"\\Microsoft\\Windows\\Start Menu\\Programs\\InkNote.lnk");
            if (ln && cmpver(ia, pv) >= 0 && GetFileAttributesW(lnk) != INVALID_FILE_ATTRIBUTES) {
                CloseHandle(f);
                if ((INT_PTR)ShellExecuteW(NULL, L"open", lnk, NULL, NULL, SW_SHOWNORMAL) > 32) return 0;
                f = CreateFileW(exe, GENERIC_READ, FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE, NULL, OPEN_EXISTING, 0, NULL);
                if (f == INVALID_HANDLE_VALUE) { fail(L"Setup could not open itself."); return 1; }
            }
        }
    }
    wchar_t dir[MAX_PATH + 40], ps1[MAX_PATH + 60], png[MAX_PATH + 60];
    DWORD n = GetTempPathW(MAX_PATH, dir); if (!n) { CloseHandle(f); fail(L"No temporary folder."); return 1; }
    wcscat(dir, L"InkNote Setup"); CreateDirectoryW(dir, NULL);
    swprintf(ps1, MAX_PATH + 60, L"%ls\\install.ps1", dir); swprintf(png, MAX_PATH + 60, L"%ls\\icon.png", dir);
    if (!dump(f, v[0], v[1], ps1) || !dump(f, v[2], v[3], png)) { CloseHandle(f); fail(L"Setup could not unpack itself. Check that there is free disk space."); return 1; }
    CloseHandle(f);
    wchar_t win[MAX_PATH]; GetWindowsDirectoryW(win, MAX_PATH);
    static wchar_t line[40000];
    swprintf(line, 40000, L"\"%ls\\System32\\WindowsPowerShell\\v1.0\\powershell.exe\" -NoProfile -NoLogo -STA -ExecutionPolicy Bypass -WindowStyle Hidden -File \"%ls\" -Package \"%ls\"%ls%ls",
             win, ps1, exe, un ? L" -Uninstall" : L"", (cmd && wcsstr(cmd, L"/update")) ? L" -Update" : L"");
    STARTUPINFOW si; PROCESS_INFORMATION pi; ZeroMemory(&si, sizeof si); si.cb = sizeof si; si.dwFlags = STARTF_USESHOWWINDOW; si.wShowWindow = SW_HIDE;
    if (!CreateProcessW(NULL, line, NULL, NULL, FALSE, CREATE_NO_WINDOW, NULL, dir, &si, &pi)) { fail(L"Setup could not start Windows PowerShell, which is part of Windows."); return 1; }
    AllowSetForegroundWindow(pi.dwProcessId);
    CloseHandle(pi.hThread); CloseHandle(pi.hProcess);
    return 0;
}
