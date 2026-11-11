"""Valida con plistlib (stdlib) el Info.plist generado por perfiles/ipad2-ios9-dev/contrato.ts."""
import plistlib, sys
d = plistlib.load(open(sys.argv[1], "rb"))
esperado = {
    "UIDeviceFamily": [2],
    "MinimumOSVersion": "9.0",
    "UISupportedInterfaceOrientations": ["UIInterfaceOrientationPortrait"],
    "UISupportedInterfaceOrientations~ipad": ["UIInterfaceOrientationPortrait"],
    "UIRequiresFullScreen": True,
    "UIStatusBarHidden": True,
    "UIViewControllerBasedStatusBarAppearance": False,
    "LSRequiresIPhoneOS": True,
    "CFBundleExecutable": "PocketJSiPad2",
    "CFBundleDisplayName": "Calendario (ficticio) · Año",
}
mal = [(k, d.get(k), v) for k, v in esperado.items() if d.get(k) != v]
iconos = d.get("CFBundleIcons~ipad", {}).get("CFBundlePrimaryIcon", {}).get("CFBundleIconFiles")
if iconos != ["Icon-76.png", "Icon-72.png"]: mal.append(("CFBundleIcons~ipad", iconos, "76/72"))
li = d.get("UILaunchImages~ipad", [{}])[0]
if li.get("UILaunchImageSize") != "{768, 1024}" or li.get("UILaunchImageOrientation") != "Portrait": mal.append(("UILaunchImages~ipad", li, "768x1024 Portrait"))
print(f"plistlib: {len(d)} claves; discrepancias={len(mal)}")
for m in mal: print("  ", m)
sys.exit(1 if mal else 0)
