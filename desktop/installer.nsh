; VEYNELO installer hooks (included by electron-builder, see package.json build.nsis.include).
; Windows caches shortcut and taskbar icons; a pin or shortcut made before the VEYNELO icon
; existed keeps showing the Electron atom. Ask Explorer to rebuild the cache after install.
!macro customInstall
  nsExec::Exec '"$SYSDIR\ie4uinit.exe" -ClearIconCache'
  nsExec::Exec '"$SYSDIR\ie4uinit.exe" -show'
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
!macroend
