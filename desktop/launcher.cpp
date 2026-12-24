// Native Windows entry point. No shell, network, installer, working-directory
// assumptions or command-line forwarding. The optional check waits for the hash pass.
#define UNICODE
#define _UNICODE
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <string>
#include <string_view>

static int incomplete(bool quiet) {
    if (!quiet) MessageBoxW(nullptr,
        L"Extract the complete folder first. Keep Runtime next to the launcher.\n\n"
        L"请先解压整个文件夹，保留启动程序旁边的 Runtime 文件夹。",
        L"October at Brandeis", MB_ICONINFORMATION | MB_OK);
    return 2;
}

int WINAPI wWinMain(HINSTANCE, HINSTANCE, PWSTR args, int) {
    bool check = std::wstring_view(args) == L"--check";
    wchar_t buffer[32768]{};
    DWORD n = GetModuleFileNameW(nullptr, buffer, ARRAYSIZE(buffer));
    if (n == 0 || n >= ARRAYSIZE(buffer)) return incomplete(check);
    std::wstring runtime(buffer,n);
    runtime.resize(runtime.find_last_of(L"\\/") + 1);
    runtime += L"Runtime";
    const std::wstring player = runtime + L"\\electron.exe";
    const std::wstring package = runtime + L"\\resources\\app";
    for (const auto suffix : {L"\\package.json", L"\\campus.lock.json", L"\\desktop\\main.cjs", L"\\content\\october-campus-85.1.pak"}) {
        const DWORD attr = GetFileAttributesW((package + suffix).c_str());
        if (attr == INVALID_FILE_ATTRIBUTES || (attr & FILE_ATTRIBUTE_DIRECTORY)) return incomplete(check);
    }
    std::wstring line = L"\"" + player + (check ? L"\" --check" : L"\"");
    STARTUPINFOW info{};
    info.cb = sizeof(info);
    PROCESS_INFORMATION child{};
    if (!CreateProcessW(player.c_str(), line.data(), nullptr, nullptr, FALSE, 0, nullptr,
                        runtime.c_str(), &info, &child)) return incomplete(check);
    CloseHandle(child.hThread);
    DWORD code = 0;
    if (check) {
        if (WaitForSingleObject(child.hProcess, INFINITE) != WAIT_OBJECT_0 ||
            !GetExitCodeProcess(child.hProcess, &code)) code = 2;
    }
    CloseHandle(child.hProcess);
    return int(code);
}
