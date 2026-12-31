!include LogicLib.nsh
!include FileFunc.nsh
!include "${NSISDIR}\Include\WinMessages.nsh"

!define RESONA_SINIF "Resona.Proje"
!define RESONA_PAKET_SINIFI "Resona.Paket"
!define RESONA_ACIK "Resona hâlâ açık, son kaydı diske yazıyor ya da dosyalarını başka bir program kullanıyor.$\r$\n$\r$\nKayıt yapıyorsan önce durdur. Sonra Resona’yı kapat ve Yeniden Dene’ye bas. Kapalıysa biraz bekleyip yeniden dene.$\r$\n$\r$\nBu pencere hiçbir programı kendiliğinden kapatmaz."

!macro resonaDosyaKilidi DOSYA SONUC
  ${If} ${FileExists} "${DOSYA}"
    ClearErrors
    FileOpen $R9 "${DOSYA}" a
    ${If} ${Errors}
      StrCpy ${SONUC} "1"
    ${Else}
      FileClose $R9
    ${EndIf}
    System::Call 'kernel32::CreateFileW(w "${DOSYA}", i 0x10000, i 7, p 0, i 3, i 0x80, p 0) p .R9'
    ${If} $R9 == -1
      StrCpy ${SONUC} "1"
    ${Else}
      System::Call 'kernel32::CloseHandle(p R9)'
    ${EndIf}
  ${EndIf}
  ClearErrors
!macroend

!macro resonaKilidi KLASOR EXE SONUC
  !insertmacro resonaDosyaKilidi "${KLASOR}\${EXE}" ${SONUC}
  !insertmacro resonaDosyaKilidi "${KLASOR}\resources\yerel\resona-aygit.exe" ${SONUC}
  !insertmacro resonaDosyaKilidi "${KLASOR}\resources\yerel\resona-yazici.exe" ${SONUC}
!macroend

!macro customCheckAppRunning
  StrCpy $R8 0
  resonaBak:
    StrCpy $R7 ""
    !insertmacro resonaKilidi "$INSTDIR" "${APP_EXECUTABLE_FILENAME}" $R7
    !ifndef BUILD_UNINSTALLER
      ReadRegStr $R6 SHELL_CONTEXT "${INSTALL_REGISTRY_KEY}" InstallLocation
      ${If} $R6 != ""
      ${AndIf} $R6 != $INSTDIR
        !insertmacro resonaKilidi "$R6" "${APP_EXECUTABLE_FILENAME}" $R7
      ${EndIf}
    !endif
    ${If} $R7 != ""
      IntOp $R8 $R8 + 1
      ${If} $R8 < 8
        Sleep 500
        Goto resonaBak
      ${EndIf}
      StrCpy $R8 0
      MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "${RESONA_ACIK}" /SD IDCANCEL IDRETRY resonaBak
      SetErrorLevel 2
      Quit
    ${EndIf}
!macroend

!macro customInstallMode
  StrCpy $isForceCurrentInstall "1"
!macroend

!macro customWelcomePage
  !define MUI_WELCOMEPAGE_TITLE "Resona ${VERSION}"
  !define MUI_WELCOMEPAGE_TEXT "Dublaj için açık kaynak DAW.$\r$\n$\r$\n${RESONA_UCRETSIZ}$\r$\n$\r$\nKaynak kodu ve yeni sürümler:$\r$\n${RESONA_KAYNAK}$\r$\n$\r$\nResona yalnız senin hesabına kurulur, yönetici izni istemez. Eski sürümün üstüne kurunca projelerin ve ayarların durur."
  !insertmacro MUI_PAGE_WELCOME
!macroend

!macro customUnWelcomePage
  !define MUI_WELCOMEPAGE_TITLE "Resona kaldırılsın mı?"
  !define MUI_WELCOMEPAGE_TEXT "Yalnız program kaldırılır.$\r$\n$\r$\nBelgeler\Resona klasöründeki projelerin, ses yedeklerin ve ayarların bilgisayarda kalır."
  !insertmacro MUI_UNPAGE_WELCOME
!macroend

!macro resonaYerDolu SONUC
  StrCpy ${SONUC} ""
  ${IfNot} ${FileExists} "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
    ${DirState} "$INSTDIR" $R5
    ${If} $R5 == 1
      StrCpy ${SONUC} "1"
    ${EndIf}
  ${EndIf}
!macroend

!macro resonaYerSec
  StrCpy $R3 "$DOCUMENTS\Resona\"
  StrLen $R2 $R3
  StrCpy $R1 "$INSTDIR\" $R2
  StrCpy $R0 ""
  ${If} $R1 == $R3
    StrCpy $INSTDIR "$LOCALAPPDATA\Programs\Resona"
    StrCpy $R0 "projeler"
  ${EndIf}
  !insertmacro resonaYerDolu $R4
  ${If} $R4 != ""
    StrCpy $INSTDIR "$INSTDIR\Resona"
    StrCpy $R0 "dolu"
    !insertmacro resonaYerDolu $R4
    ${If} $R4 != ""
      StrCpy $R0 "olmaz"
    ${EndIf}
  ${EndIf}
!macroend

!macro customPageAfterChangeDir
  Page custom resonaYeri

  Function resonaYeri
    ${If} ${isUpdated}
      Abort
    ${EndIf}
    Call instFilesPre
    !insertmacro resonaYerSec
    ${If} $R0 == "olmaz"
      MessageBox MB_OK|MB_ICONEXCLAMATION "Seçtiğin klasörde başka dosyalar var. Kurulumu yeniden başlatıp boş bir klasör seç."
      Quit
    ${EndIf}
    StrCpy $R1 "Seçtiğin klasörde başka dosyalar var."
    ${If} $R0 == "projeler"
      StrCpy $R1 "Belgeler\Resona klasöründe projelerin durur."
    ${EndIf}
    ${If} $R0 != ""
      MessageBox MB_OKCANCEL|MB_ICONINFORMATION "$R1 Karışmasın diye Resona şuraya kurulacak:$\r$\n$\r$\n$INSTDIR" IDOK resonaTamam
      Quit
      resonaTamam:
    ${EndIf}
    Abort
  FunctionEnd
!macroend

!macro customUnInstallCheck
  ${If} ${Errors}
    DetailPrint "Eski sürümün kaldırıcısı açılamadı, üstüne kuruluyor."
    ClearErrors
  ${ElseIf} $R0 != 0
    MessageBox MB_OK|MB_ICONEXCLAMATION "Eski sürüm kaldırılamadı, hiçbir şey değişmedi. Resona’yı kapat ve kurulumu yeniden başlat." /SD IDOK
    SetErrorLevel 2
    Quit
  ${EndIf}
!macroend

!macro resonaIliskisi UZANTI SINIF AD
  WriteRegStr SHELL_CONTEXT "Software\Classes\${UZANTI}" "" "${SINIF}"
  WriteRegNone SHELL_CONTEXT "Software\Classes\${UZANTI}\OpenWithProgids" "${SINIF}"
  WriteRegStr SHELL_CONTEXT "Software\Classes\${SINIF}" "" "${AD}"
  WriteRegStr SHELL_CONTEXT "Software\Classes\${SINIF}\DefaultIcon" "" "$appExe,0"
  WriteRegStr SHELL_CONTEXT "Software\Classes\${SINIF}\shell" "" "open"
  WriteRegStr SHELL_CONTEXT "Software\Classes\${SINIF}\shell\open" "" "Resona ile aç"
  WriteRegStr SHELL_CONTEXT "Software\Classes\${SINIF}\shell\open\command" "" '"$appExe" "%1"'
!macroend

!macro customInstall
  Delete "$LOCALAPPDATA\${APP_INSTALLER_STORE_FILE}"
  ${GetParent} "$LOCALAPPDATA\${APP_INSTALLER_STORE_FILE}" $R9
  RMDir "$R9"
  !insertmacro resonaIliskisi ".resona" "${RESONA_SINIF}" "Resona projesi"
  !insertmacro resonaIliskisi ".resonapaket" "${RESONA_PAKET_SINIFI}" "Resona paketi"
  System::Call 'shell32::SHChangeNotify(i, i, i, i) v (0x08000000, 0, 0, 0)'
!macroend

!macro resonaUzantiyiSil UZANTI SINIF
  ReadRegStr $R9 SHELL_CONTEXT "Software\Classes\${UZANTI}" ""
  ${If} $R9 == "${SINIF}"
    DeleteRegValue SHELL_CONTEXT "Software\Classes\${UZANTI}" ""
  ${EndIf}
  DeleteRegValue SHELL_CONTEXT "Software\Classes\${UZANTI}\OpenWithProgids" "${SINIF}"
  DeleteRegKey /ifempty SHELL_CONTEXT "Software\Classes\${UZANTI}\OpenWithProgids"
  DeleteRegKey /ifempty SHELL_CONTEXT "Software\Classes\${UZANTI}"
  DeleteRegKey SHELL_CONTEXT "Software\Classes\${SINIF}"
!macroend

!macro resonaIliskiyiSil
  ${IfNot} ${isUpdated}
    !insertmacro resonaUzantiyiSil ".resona" "${RESONA_SINIF}"
    !insertmacro resonaUzantiyiSil ".resonapaket" "${RESONA_PAKET_SINIFI}"
  ${EndIf}
!macroend

!macro resonaKaldir
  StrCpy $R8 0
  resonaAyir:
    StrCpy $R7 ""
    ${If} ${FileExists} "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
      Delete "$INSTDIR\kaldiriliyor.exe"
      ClearErrors
      Rename "$INSTDIR\${APP_EXECUTABLE_FILENAME}" "$INSTDIR\kaldiriliyor.exe"
      ${If} ${Errors}
        StrCpy $R7 "1"
      ${EndIf}
    ${EndIf}
    ${If} $R7 == ""
      !insertmacro resonaKilidi "$INSTDIR" "kaldiriliyor.exe" $R7
      ${If} $R7 != ""
        Rename "$INSTDIR\kaldiriliyor.exe" "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
      ${EndIf}
    ${EndIf}
    ClearErrors
    ${If} $R7 != ""
      IntOp $R8 $R8 + 1
      ${If} $R8 < 8
        Sleep 500
        Goto resonaAyir
      ${EndIf}
      StrCpy $R8 0
      MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "${RESONA_ACIK}" /SD IDCANCEL IDRETRY resonaAyir
      SetErrorLevel 2
      Quit
    ${EndIf}
  SetOutPath $TEMP
  !insertmacro resonaDosyalariSil
  Delete "$INSTDIR\kaldiriliyor.exe"
  Delete "$INSTDIR\${UNINSTALL_FILENAME}"
  RMDir "$INSTDIR"
  !insertmacro resonaIliskiyiSil
  ClearErrors
!macroend

!macro customRemoveFiles
  !insertmacro resonaKaldir
!macroend
