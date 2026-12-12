; Right-click "Open with Mixlane" on video files.
; The entry lives under SystemFileAssociations, so the default player of each format is left alone.
; Keep the extension lists in step with VIDEO_EXTS in src/core/media.js (test/installer.test.js checks it).
!ifndef BUILD_UNINSTALLER
  Var mixlaneLabel ; only the installer uses it
!endif

!macro mixlaneVerb EXT
  WriteRegStr SHELL_CONTEXT "Software\Classes\SystemFileAssociations\${EXT}\shell\Mixlane" "" "$mixlaneLabel"
  WriteRegStr SHELL_CONTEXT "Software\Classes\SystemFileAssociations\${EXT}\shell\Mixlane" "Icon" "$INSTDIR\${APP_EXECUTABLE_FILENAME},0"
  WriteRegStr SHELL_CONTEXT "Software\Classes\SystemFileAssociations\${EXT}\shell\Mixlane\command" "" '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" "%1"'
!macroend

!macro mixlaneVerbRemove EXT
  DeleteRegKey SHELL_CONTEXT "Software\Classes\SystemFileAssociations\${EXT}\shell\Mixlane"
!macroend

!macro customInstall
  StrCpy $mixlaneLabel "Open with Mixlane"
  System::Call 'kernel32::GetUserDefaultUILanguage() i .r0'
  IntOp $0 $0 & 0x3FF
  ${If} $0 == 0x1F
    StrCpy $mixlaneLabel "Mixlane ile aç"
  ${EndIf}
  !insertmacro mixlaneVerb ".mp4"
  !insertmacro mixlaneVerb ".m4v"
  !insertmacro mixlaneVerb ".mkv"
  !insertmacro mixlaneVerb ".avi"
  !insertmacro mixlaneVerb ".wmv"
  !insertmacro mixlaneVerb ".mov"
  !insertmacro mixlaneVerb ".webm"
  !insertmacro mixlaneVerb ".mpg"
  !insertmacro mixlaneVerb ".mpeg"
  !insertmacro mixlaneVerb ".ts"
  !insertmacro mixlaneVerb ".m2ts"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
!macroend

!macro customUnInstall
  !insertmacro mixlaneVerbRemove ".mp4"
  !insertmacro mixlaneVerbRemove ".m4v"
  !insertmacro mixlaneVerbRemove ".mkv"
  !insertmacro mixlaneVerbRemove ".avi"
  !insertmacro mixlaneVerbRemove ".wmv"
  !insertmacro mixlaneVerbRemove ".mov"
  !insertmacro mixlaneVerbRemove ".webm"
  !insertmacro mixlaneVerbRemove ".mpg"
  !insertmacro mixlaneVerbRemove ".mpeg"
  !insertmacro mixlaneVerbRemove ".ts"
  !insertmacro mixlaneVerbRemove ".m2ts"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
!macroend
