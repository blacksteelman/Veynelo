Unicode true
Name "VEYNELO"
OutFile "${SETUP_FILE}"
!define MUI_ICON "${APP_ICON}"
RequestExecutionLevel user
CRCCheck force
ShowInstDetails show
VIProductVersion "${RELEASE_VERSION}.0"
VIFileVersion "${RELEASE_VERSION}.0"
VIAddVersionKey /LANG=1049 "ProductName" "VEYNELO"
VIAddVersionKey /LANG=1049 "FileDescription" "VEYNELO Setup"
VIAddVersionKey /LANG=1049 "LegalCopyright" "VEYNELO"
VIAddVersionKey /LANG=1049 "FileVersion" "${RELEASE_VERSION}"
VIAddVersionKey /LANG=1049 "ProductVersion" "${RELEASE_VERSION}"

!include "MUI2.nsh"
!include "FileFunc.nsh"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_LANGUAGE "Russian"

Section "VEYNELO"
    InitPluginsDir
    SetOutPath "$PLUGINSDIR"
    File "${INSTALL_HELPER_FILE}"
    File "${CLIENT_FILE}"
    File "${AUDIO_HELPER_FILE}"
    File /oname=veynelo-address.exe "${ADDRESS_HELPER_FILE}"
    File "${WEBVIEW_LOADER_FILE}"
    File /oname=update-public-key.txt "${UPDATE_KEY_FILE}"

    ${GetParameters} $0
    IfSilent 0 +2
        StrCpy $0 "/S $0"
    ClearErrors
    ExecWait '"$PLUGINSDIR\InstallClient.exe" --confirmed $0' $1
    IfErrors failed
    StrCmp $1 0 done
  failed:
    SetErrorLevel 1
    Abort
  done:
SectionEnd
