@echo off
title Smart Restaurant - 1-Click Online Public Link (Cloudflare Tunnel)
color 0B
chcp 65001 >nul

echo ======================================================================
echo   مطعمك أونلاين برابط عام مجاني 100% | 1-Click Online Public Link
echo ======================================================================
echo.

cd /d "%~dp0"

echo [1/3] فحص بيئة Node.js...
node -v >nul 2>&1
if %errorlevel% neq 0 (
    echo [خطأ] Node.js غير مثبت على الجهاز! يرجى تحميله من https://nodejs.org
    pause
    exit /b
)
echo      بيئة Node.js جاهزة ومفعلة.
echo.

echo [2/3] فحص أداة النفق الآمن السريع (Cloudflare Tunnel)...
if not exist "cloudflared.exe" (
    echo      جاري تحميل أداة cloudflared لأول مرة (حجمها خفيف وسريع)...
    powershell -Command "[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12; (New-Object System.Net.WebClient).DownloadFile('https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe', 'cloudflared.exe')"
    if not exist "cloudflared.exe" (
        echo [تحذير] فشل التحميل التلقائي. يرجى تنزيل cloudflared.exe يدوياً ووضعه في هذا المجلد.
        pause
        exit /b
    )
    echo      تم التحميل بنجاح!
) else (
    echo      أداة cloudflared جاهزة ومحدثة.
)
echo.

echo [3/3] تشغيل سيرفر المطعم والنفق العالمي...
echo.
echo ======================================================================
echo   ملاحظة هامة:
echo   - سيظهر لك بالأسفل رابط أونلاين عام يبدأ بـ:
echo     https://xxxx.trycloudflare.com
echo   - هذا الرابط يمكنك فتحه من أي موبايل في العالم أو إرساله للزبائن!
echo   - الطابعة الحرارية ESC/POS وكاشير Ashrafcasio سيعملان بسلاسة تامة.
echo ======================================================================
echo.

start "Restaurant Backend Server" /min node backend/server.js
timeout /t 2 /nobreak >nul

cloudflared.exe tunnel --url http://localhost:3000
pause

