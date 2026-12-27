Unicode true
!include "MUI2.nsh"

!define APPNAME "Orbit Kitchen"
!define APPNAMEAR "أوربت كيتشن"
!define APPVERSION "1.0.0"
!define APPEXE "OrbitKitchen.exe"
!define PUBLISHER "Orbit Tech"

Name "${APPNAME} ${APPVERSION}"
OutFile "release/OrbitKitchen-Setup-${APPVERSION}.exe"
InstallDir "$LOCALAPPDATA\OrbitKitchen"
InstallDirRegKey HKCU "Software\OrbitKitchen" "InstallDir"
RequestExecutionLevel user
SetCompressor /SOLID zlib
Icon "build/icon.ico"
UninstallIcon "build/icon.ico"

!define MUI_ICON "build/icon.ico"
!define MUI_UNICON "build/icon.ico"
!define MUI_ABORTWARNING
!define MUI_FINISHPAGE_RUN "$INSTDIR\${APPEXE}"
!define MUI_FINISHPAGE_RUN_TEXT "تشغيل أوربت كيتشن"
!define MUI_WELCOMEPAGE_TITLE "أوربت كيتشن — تصميم المطابخ"
!define MUI_WELCOMEPAGE_TEXT "هذا البرنامج يثبت أوربت كيتشن على جهازك ويعمل بدون إنترنت.$\r$\n$\r$\nكل المشاريع والأسعار تُحفظ على جهازك في مجلد Documents\\OrbitKitchen."

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH

!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES

!insertmacro MUI_LANGUAGE "Arabic"
!insertmacro MUI_LANGUAGE "English"

Section "Install"
  SetOutPath "$INSTDIR"
  File /r "release/OrbitKitchen-win32-x64/*.*"
  WriteUninstaller "$INSTDIR\\Uninstall.exe"

  CreateShortcut "$DESKTOP\\Orbit Kitchen.lnk" "$INSTDIR\\${APPEXE}" "" "$INSTDIR\\resources\\app\\assets\\icon.ico" 0
  CreateDirectory "$SMPROGRAMS\\Orbit Kitchen"
  CreateShortcut "$SMPROGRAMS\\Orbit Kitchen\\Orbit Kitchen.lnk" "$INSTDIR\\${APPEXE}" "" "$INSTDIR\\resources\\app\\assets\\icon.ico" 0
  CreateShortcut "$SMPROGRAMS\\Orbit Kitchen\\Uninstall.lnk" "$INSTDIR\\Uninstall.exe"

  WriteRegStr HKCU "Software\\OrbitKitchen" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\OrbitKitchen" "DisplayName" "${APPNAME} (${APPNAMEAR})"
  WriteRegStr HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\OrbitKitchen" "DisplayVersion" "${APPVERSION}"
  WriteRegStr HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\OrbitKitchen" "Publisher" "${PUBLISHER}"
  WriteRegStr HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\OrbitKitchen" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\OrbitKitchen" "DisplayIcon" "$INSTDIR\\resources\\app\\assets\\icon.ico"
  WriteRegStr HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\OrbitKitchen" "UninstallString" "$INSTDIR\\Uninstall.exe"
  WriteRegDWORD HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\OrbitKitchen" "NoModify" 1
  WriteRegDWORD HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\OrbitKitchen" "NoRepair" 1
SectionEnd

Section "Uninstall"
  Delete "$DESKTOP\\Orbit Kitchen.lnk"
  Delete "$SMPROGRAMS\\Orbit Kitchen\\Orbit Kitchen.lnk"
  Delete "$SMPROGRAMS\\Orbit Kitchen\\Uninstall.lnk"
  RMDir "$SMPROGRAMS\\Orbit Kitchen"
  DeleteRegKey HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\OrbitKitchen"
  DeleteRegKey HKCU "Software\\OrbitKitchen"
  RMDir /r "$INSTDIR"
SectionEnd
