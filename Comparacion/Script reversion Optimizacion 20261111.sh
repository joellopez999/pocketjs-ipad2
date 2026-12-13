#!/bin/sh
# Reversion completa de Optimizacion 20261111
# Uso: sh "/var/mobile/Documents/Optimizacion 20261111/revertir.sh"
set +e
BASE="/var/mobile/Documents/Optimizacion 20261111"
APPS="$BASE/Apps"
LOG="$BASE/reversion.log"
echo "INICIO `date`" >> "$LOG"

loadw() {
  p="$1"
  if [ -f "$p" ]; then
    launchctl load -w "$p"
    echo "LOAD $p rc=$?" | tee -a "$LOG"
  else
    echo "FALTA $p" | tee -a "$LOG"
  fi
}

loadw "/System/Library/LaunchDaemons/com.apple.accountsd.plist"
loadw "/System/Library/LaunchDaemons/com.apple.identityservicesd.plist"
loadw "/System/Library/LaunchDaemons/com.apple.imagent.plist"
loadw "/System/Library/LaunchDaemons/com.apple.apsd.plist"
loadw "/System/Library/LaunchDaemons/com.apple.security.cloudkeychainproxy.plist"
loadw "/System/Library/LaunchDaemons/com.apple.calaccessd.plist"
loadw "/System/Library/LaunchDaemons/com.apple.dataaccess.dataaccessd.plist"
loadw "/System/Library/LaunchDaemons/com.apple.AOSNotification.plist"
loadw "/System/Library/LaunchDaemons/com.apple.icloud.fmfd.plist"
loadw "/System/Library/LaunchDaemons/com.apple.icloud.findmydeviced.plist"
loadw "/System/Library/LaunchDaemons/com.apple.FileProvider.plist"
loadw "/System/Library/LaunchDaemons/com.apple.followupd.plist"
loadw "/System/Library/LaunchDaemons/com.apple.MobileInternetSharing.plist"
loadw "/System/Library/LaunchDaemons/com.apple.CallHistorySyncHelper.plist"
loadw "/System/Library/LaunchDaemons/com.apple.healthd.plist"
loadw "/System/Library/LaunchDaemons/com.apple.WebBookmarks.webbookmarksd.plist"
loadw "/System/Library/LaunchDaemons/com.apple.SafariCloudHistoryPushAgent.plist"
loadw "/System/Library/LaunchDaemons/com.apple.adid.plist"
loadw "/System/Library/LaunchDaemons/com.apple.iad.limitadtrackingd.plist"
loadw "/System/Library/LaunchDaemons/com.apple.familynotificationd.plist"
loadw "/System/Library/LaunchDaemons/com.apple.askpermissiond.plist"
loadw "/System/Library/LaunchDaemons/com.apple.awdd.plist"
loadw "/System/Library/LaunchDaemons/com.apple.Maps.pushdaemon.plist"
loadw "/System/Library/LaunchDaemons/com.apple.geod.plist"
loadw "/System/Library/LaunchDaemons/com.apple.tipsd.plist"
loadw "/System/Library/LaunchDaemons/com.apple.gamed.plist"
loadw "/System/Library/LaunchDaemons/com.apple.DuetHeuristic-BM.plist"
loadw "/System/Library/LaunchDaemons/com.apple.coreduetd.plist"
loadw "/System/Library/LaunchDaemons/com.apple.aggregated.plist"
loadw "/System/Library/LaunchDaemons/com.apple.routined.plist"
loadw "/System/Library/LaunchDaemons/com.apple.suggestd.plist"
loadw "/System/Library/LaunchDaemons/com.apple.searchd.plist"
loadw "/System/Library/LaunchDaemons/com.apple.cloudd.plist"
loadw "/System/Library/LaunchDaemons/com.apple.storebookkeeperd.plist"
loadw "/System/Library/LaunchDaemons/com.apple.itunescloudd.plist"
loadw "/System/Library/LaunchDaemons/com.apple.itunesstored.plist"
loadw "/System/Library/LaunchDaemons/com.apple.mobile.softwareupdated.plist"
loadw "/System/Library/LaunchDaemons/com.apple.softwareupdateservicesd.plist"
loadw "/System/Library/LaunchDaemons/com.apple.bird.plist"

# Devolver apps (no toca iBooks)
if [ -d "$APPS/Maps.app" ]; then
  if [ ! -e "/Applications/Maps.app" ]; then
    mv "$APPS/Maps.app" "/Applications/Maps.app"
    echo "MV_BACK Maps.app rc=$?" | tee -a "$LOG"
  else
    echo "YA_EN_APPLICATIONS Maps.app" | tee -a "$LOG"
  fi
fi
if [ -d "$APPS/Podcasts.app" ]; then
  if [ ! -e "/Applications/Podcasts.app" ]; then
    mv "$APPS/Podcasts.app" "/Applications/Podcasts.app"
    echo "MV_BACK Podcasts.app rc=$?" | tee -a "$LOG"
  else
    echo "YA_EN_APPLICATIONS Podcasts.app" | tee -a "$LOG"
  fi
fi
if [ -d "$APPS/News.app" ]; then
  if [ ! -e "/Applications/News.app" ]; then
    mv "$APPS/News.app" "/Applications/News.app"
    echo "MV_BACK News.app rc=$?" | tee -a "$LOG"
  else
    echo "YA_EN_APPLICATIONS News.app" | tee -a "$LOG"
  fi
fi
if [ -d "$APPS/MobileNotes.app" ]; then
  if [ ! -e "/Applications/MobileNotes.app" ]; then
    mv "$APPS/MobileNotes.app" "/Applications/MobileNotes.app"
    echo "MV_BACK MobileNotes.app rc=$?" | tee -a "$LOG"
  else
    echo "YA_EN_APPLICATIONS MobileNotes.app" | tee -a "$LOG"
  fi
fi
if [ -d "$APPS/FindMyFriends.app" ]; then
  if [ ! -e "/Applications/FindMyFriends.app" ]; then
    mv "$APPS/FindMyFriends.app" "/Applications/FindMyFriends.app"
    echo "MV_BACK FindMyFriends.app rc=$?" | tee -a "$LOG"
  else
    echo "YA_EN_APPLICATIONS FindMyFriends.app" | tee -a "$LOG"
  fi
fi
if [ -d "$APPS/FindMyiPhone.app" ]; then
  if [ ! -e "/Applications/FindMyiPhone.app" ]; then
    mv "$APPS/FindMyiPhone.app" "/Applications/FindMyiPhone.app"
    echo "MV_BACK FindMyiPhone.app rc=$?" | tee -a "$LOG"
  else
    echo "YA_EN_APPLICATIONS FindMyiPhone.app" | tee -a "$LOG"
  fi
fi
if [ -d "$APPS/Feedback Assistant iOS.app" ]; then
  if [ ! -e "/Applications/Feedback Assistant iOS.app" ]; then
    mv "$APPS/Feedback Assistant iOS.app" "/Applications/Feedback Assistant iOS.app"
    echo "MV_BACK Feedback Assistant iOS.app rc=$?" | tee -a "$LOG"
  else
    echo "YA_EN_APPLICATIONS Feedback Assistant iOS.app" | tee -a "$LOG"
  fi
fi
if [ -d "$APPS/Tips.app" ]; then
  if [ ! -e "/Applications/Tips.app" ]; then
    mv "$APPS/Tips.app" "/Applications/Tips.app"
    echo "MV_BACK Tips.app rc=$?" | tee -a "$LOG"
  else
    echo "YA_EN_APPLICATIONS Tips.app" | tee -a "$LOG"
  fi
fi
if [ -d "$APPS/Game Center.app" ]; then
  if [ ! -e "/Applications/Game Center.app" ]; then
    mv "$APPS/Game Center.app" "/Applications/Game Center.app"
    echo "MV_BACK Game Center.app rc=$?" | tee -a "$LOG"
  else
    echo "YA_EN_APPLICATIONS Game Center.app" | tee -a "$LOG"
  fi
fi
if [ -d "$APPS/GameCenterUIService.app" ]; then
  if [ ! -e "/Applications/GameCenterUIService.app" ]; then
    mv "$APPS/GameCenterUIService.app" "/Applications/GameCenterUIService.app"
    echo "MV_BACK GameCenterUIService.app rc=$?" | tee -a "$LOG"
  else
    echo "YA_EN_APPLICATIONS GameCenterUIService.app" | tee -a "$LOG"
  fi
fi
if [ -d "$APPS/Videos.app" ]; then
  if [ ! -e "/Applications/Videos.app" ]; then
    mv "$APPS/Videos.app" "/Applications/Videos.app"
    echo "MV_BACK Videos.app rc=$?" | tee -a "$LOG"
  else
    echo "YA_EN_APPLICATIONS Videos.app" | tee -a "$LOG"
  fi
fi
if [ -d "$APPS/Photo Booth.app" ]; then
  if [ ! -e "/Applications/Photo Booth.app" ]; then
    mv "$APPS/Photo Booth.app" "/Applications/Photo Booth.app"
    echo "MV_BACK Photo Booth.app rc=$?" | tee -a "$LOG"
  else
    echo "YA_EN_APPLICATIONS Photo Booth.app" | tee -a "$LOG"
  fi
fi
if [ -d "$APPS/iPodOut.app" ]; then
  if [ ! -e "/Applications/iPodOut.app" ]; then
    mv "$APPS/iPodOut.app" "/Applications/iPodOut.app"
    echo "MV_BACK iPodOut.app rc=$?" | tee -a "$LOG"
  else
    echo "YA_EN_APPLICATIONS iPodOut.app" | tee -a "$LOG"
  fi
fi
if [ -d "$APPS/ServerDocuments.app" ]; then
  if [ ! -e "/Applications/ServerDocuments.app" ]; then
    mv "$APPS/ServerDocuments.app" "/Applications/ServerDocuments.app"
    echo "MV_BACK ServerDocuments.app rc=$?" | tee -a "$LOG"
  else
    echo "YA_EN_APPLICATIONS ServerDocuments.app" | tee -a "$LOG"
  fi
fi
if [ -d "$APPS/AdSheet.app" ]; then
  if [ ! -e "/Applications/AdSheet.app" ]; then
    mv "$APPS/AdSheet.app" "/Applications/AdSheet.app"
    echo "MV_BACK AdSheet.app rc=$?" | tee -a "$LOG"
  else
    echo "YA_EN_APPLICATIONS AdSheet.app" | tee -a "$LOG"
  fi
fi
if [ -d "$APPS/iCloudDriveApp.app" ]; then
  if [ ! -e "/Applications/iCloudDriveApp.app" ]; then
    mv "$APPS/iCloudDriveApp.app" "/Applications/iCloudDriveApp.app"
    echo "MV_BACK iCloudDriveApp.app rc=$?" | tee -a "$LOG"
  else
    echo "YA_EN_APPLICATIONS iCloudDriveApp.app" | tee -a "$LOG"
  fi
fi

if command -v uicache >/dev/null 2>&1; then
  uicache
  echo "UICACHE rc=$?" | tee -a "$LOG"
fi
echo "FIN `date`" | tee -a "$LOG"
echo REVERT_DONE
