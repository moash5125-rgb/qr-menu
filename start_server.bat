@echo off
title SaliS Dine - Unified Single-Link Platform
color 0A
chcp 65001 >nul

echo =======================================================
echo   SaliS Dine - منصة المطعم الموحدة (رابط واحد فقط)
echo =======================================================
echo.

cd /d "%~dp0"

echo [1/2] فحص بيئة Node.js...
node -v >nul 2>&1
if %errorlevel% neq 0 (
    echo [خطأ] Node.js غير موجود. يرجى تثبيته من https://nodejs.org/
    pause
    exit /b
)

echo [2/2] بدء تشغيل السيرفر المحلي...
echo.
echo   الرابط الواحد الموحد: http://localhost:3000/
echo   من داخل الموقع يمكنك التنقل بسلاسة بين:
echo     - المنيو وطلبات الطاولات
echo     - ركن الألعاب والمسابقات
echo     - مركز الإدارة واستيراد المنيو (JSON / Excel / PDF / صور)
echo     - شاشة المطبخ الحية (KDS)
echo.

start http://localhost:3000/

node backend/server.js
pause
