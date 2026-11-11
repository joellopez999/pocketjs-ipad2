#!/bin/bash
set -euo pipefail
export COPYFILE_DISABLE=1
SRC="/Users/cristinachancay/Library/Caches/PocketJS setup/integración PocketJS 2026-11-08"
PROJ="$SRC/proyecto"
LOG="$SRC/logs"
BUN="/Users/cristinachancay/Library/Caches/PocketJS setup/Bun extracted/bun-darwin-aarch64/bun"
SDK="/Users/cristinachancay/Library/Caches/PocketJS setup/SDK iOS 9.3/iPhoneOS9.3.sdk"
QUICKJS="$SRC/deps/quickjs-rs"
CARGO_HOME="$SRC/deps/cargo-home"
OUT="$PROJ/build/ipad2-ios9"
export PATH="$HOME/.cargo/bin:$PATH"
export CARGO_HOME
cd "$PROJ"
echo "N4j_START $(date '+%Y-%m-%d %H:%M:%S %z') PID=$$" | tee "$LOG/N4j-wrapper.txt"
set +e
"$BUN" --no-env-file --no-install nativo/herramientas/ipad2-ios9.ts compilar \
  --upstream "$PROJ/upstream/pocketjs" \
  --sdk "$SDK" \
  --quickjs "$QUICKJS" \
  --cargo-home "$CARGO_HOME" \
  --offline \
  --out "$OUT" \
  > "$LOG/N4j-compilar.out" 2> "$LOG/N4j-compilar.err"
EC=$?
set -e
echo "N4j_END $(date '+%Y-%m-%d %H:%M:%S %z') EXIT=$EC" | tee -a "$LOG/N4j-wrapper.txt"
python3 - <<'PY'
import hashlib, json, plistlib, subprocess, tempfile, zipfile, shutil, os, re
from pathlib import Path
log=Path("/Users/cristinachancay/Library/Caches/PocketJS setup/integración PocketJS 2026-11-08/logs")
out=Path("/Users/cristinachancay/Library/Caches/PocketJS setup/integración PocketJS 2026-11-08/proyecto/build/ipad2-ios9")
wrap=(log/"N4j-wrapper.txt").read_text(encoding="utf-8", errors="replace")
m=re.search(r"EXIT=(\d+)", wrap)
EC=int(m.group(1)) if m else 1
binp=out/"native/sign/PocketJSiPad2"
ipa=out/"paquete/PocketJSiPad2.ipa"
app=out/"paquete/PocketJSiPad2.app"
res={"exit": EC}
def sh(*a):
    p=subprocess.run(a,capture_output=True,text=True)
    return p.returncode, p.stdout.strip(), p.stderr.strip()
def otool(*args):
    for cmd in ("otool-classic","otool"):
        which=shutil.which(cmd)
        if which:
            return sh(which, *args)
    return sh("xcrun","otool",*args)
def nmcmd(*args):
    for cmd in ("nm-classic","nm"):
        which=shutil.which(cmd)
        if which:
            return sh(which, *args)
    return sh("xcrun","nm",*args)

if binp.is_file():
    res["bin_sha"]=hashlib.sha256(binp.read_bytes()).hexdigest()
    res["bin_size"]=binp.stat().st_size
    rc,o,_=sh("file", str(binp)); res["bin_file"]=o
    rc,o,e=otool("-hv", str(binp)); res["bin_otool_hv"]=o or e
    rc,o,e=otool("-l", str(binp)); res["bin_otool_l_excerpt"]=""
    text=o or e
    minos=None; sdk=None
    for line in text.splitlines():
        mm=re.search(r"version\s+([0-9.]+)\s+sdk\s+([0-9.]+)", line)
        if mm and minos is None:
            minos, sdk = mm.group(1), mm.group(2)
    res["minos"]=minos; res["sdk"]=sdk
    res["arm_v7"]=("arm_v7" in (res.get("bin_file") or "") or ("ARM" in (res.get("bin_otool_hv") or "") and "V7" in (res.get("bin_otool_hv") or "")))
    rc,_,_=sh("codesign","--verify","--strict", str(binp)); res["bin_strict"]=rc
    rc,o,e=otool("-L", str(binp)); res["otool_L"]=o
    libs=o or ""
    res["links_Foundation"]="Foundation.framework" in libs
    res["links_CFNetwork"]="CFNetwork.framework" in libs
    rc,o,e=nmcmd("-gU", str(binp))
    rc2,ou,eu=nmcmd("-u", str(binp))
    undef=ou or eu or ""
    defined=o or e or ""
    res["sym_NSURLSession"]=("NSURLSession" in undef) or ("NSURLSession" in defined)
    res["sym_CFNetwork_undef"]=("CFNetwork" in undef)
    res["pocket_native_extension_v1_defined"]=len(re.findall(r"\bpocket_native_extension_v1\b", defined))
    nmdef=list(out.glob("nm-definidos*.txt"))+list(out.rglob("nm-definidos*.txt"))+list((out/"native").glob("nm*.txt") if (out/"native").exists() else [])
    res["nm_definidos_files"]=[str(p.relative_to(out)) for p in nmdef[:20]]
    hits=0
    for p in nmdef:
        try:
            t=p.read_text(encoding="utf-8", errors="replace")
        except Exception:
            continue
        hits += len(re.findall(r"\bpocket_native_extension_v1\b", t))
    res["pocket_native_extension_v1_in_nm_files"]=hits
    rc,st,se=sh("strings","-a", str(binp))
    text=st or ""
    patterns={
        "mac_home": r"/Users/cristinachancay",
        "begin_private": r"BEGIN (RSA |OPENSSH |EC )?PRIVATE KEY",
        "ya29": r"ya29\.",
        "AIza": r"AIza[0-9A-Za-z_\-]{10,}",
        "client_secret_assign": r"client_secret\s*[:=]\s*\S+",
        "sk_live": r"sk_live_",
        "ghp": r"ghp_[A-Za-z0-9]{20,}",
    }
    found={}
    for k,pat in patterns.items():
        ms=re.findall(pat, text)
        if ms:
            found[k]=ms[:5]
    bearers=re.findall(r"Bearer [A-Za-z0-9._\-+/=]{20,}", text)
    if bearers:
        found["bearer_literals"]=bearers[:5]
    res["strings_suspicious"]=found
    res["strings_has_config_path"]="/var/mobile/Library/Preferences/dev.local.calendario-ipad2.backend.json" in text
    res["strings_has_guest_marker"]="gestionado-por-el-host" in text

if app.is_dir():
    for p in list(app.rglob("._*")):
        if p.name.startswith("._") and p.is_file():
            p.unlink()
    rc,_,_=sh("codesign","--verify","--strict", str(app)); res["app_strict"]=rc
    res["app_appledouble"]=[str(p.relative_to(app)) for p in app.rglob("*") if p.name.startswith("._")]

if ipa.is_file():
    data=ipa.read_bytes()
    res["ipa"]={"sha256":hashlib.sha256(data).hexdigest(),"size":len(data)}
    with tempfile.TemporaryDirectory(prefix="n4j-ipa-") as td:
        td=Path(td)
        with zipfile.ZipFile(ipa) as z:
            names=z.namelist()
            res["ipa"]["zip_slip"]=any(n.startswith("/") or ".." in n.split("/") for n in names)
            res["ipa"]["appledouble_entries"]=[n for n in names if "/._" in n or n.startswith("._") or n.split("/")[-1].startswith("._")]
            z.extractall(td)
            app2=td/"Payload/PocketJSiPad2.app"
            info=plistlib.loads((app2/"Info.plist").read_bytes())
            res["ipa"]["plist"]={k:info.get(k) for k in ("CFBundleExecutable","CFBundleIdentifier","MinimumOSVersion","UIDeviceFamily","CFBundleVersion")}
            res["ipa"]["has_CodeResources"]=(app2/"_CodeSignature/CodeResources").is_file()
            exe=app2/"PocketJSiPad2"
            res["ipa"]["exe_sha256"]=hashlib.sha256(exe.read_bytes()).hexdigest()
            rc,o,_=sh("file", str(exe)); res["ipa"]["exe_file"]=o
            rc,_,_=sh("codesign","--verify","--strict", str(app2)); res["app_from_ipa_strict"]=rc
            rc,_,_=sh("codesign","--verify","--strict", str(exe)); res["exe_from_ipa_strict"]=rc
            res["ipa_appledouble"]=[str(p.relative_to(app2)) for p in app2.rglob("*") if p.name.startswith("._")]

pocket=Path("/Users/cristinachancay/Library/Caches/PocketJS setup/integración PocketJS 2026-11-08/proyecto/dist/ipad2-ios9-dev/calendario.pocket")
if pocket.is_file():
    res["pocket_sha256"]=hashlib.sha256(pocket.read_bytes()).hexdigest()
    res["pocket_size"]=pocket.stat().st_size

ent=log/"N4j-entregas"
ent.mkdir(exist_ok=True)
for rel in ["native/sign/PocketJSiPad2","paquete/PocketJSiPad2.ipa","paquete/PocketJSiPad2.app/Info.plist","resumen.json"]:
    p=out/rel
    if p.exists():
        if p.is_dir():
            shutil.copytree(p, ent/p.name, dirs_exist_ok=True)
        else:
            shutil.copy2(p, ent/Path(rel).name)
if app.is_dir():
    tar=ent/"PocketJSiPad2.app.tar"
    sh("tar","-C", str(app.parent), "-cf", str(tar), "PocketJSiPad2.app")
    res["app_tar_sha"]=hashlib.sha256(tar.read_bytes()).hexdigest() if tar.is_file() else None
    res["app_tar_size"]=tar.stat().st_size if tar.is_file() else None

(log/"N4j-resultado.txt").write_text(json.dumps(res, indent=2, default=str), encoding="utf-8")
keys=["exit","bin_sha","bin_size","bin_file","arm_v7","minos","sdk","bin_strict","app_strict",
      "links_Foundation","links_CFNetwork","sym_NSURLSession","pocket_native_extension_v1_defined",
      "pocket_native_extension_v1_in_nm_files","strings_suspicious","strings_has_config_path",
      "app_appledouble","ipa_appledouble","pocket_sha256"]
print(json.dumps({k:res[k] for k in keys if k in res}, indent=2, default=str))
if "ipa" in res:
    print("IPA", res["ipa"].get("sha256"), res["ipa"].get("size"), res["ipa"].get("plist"), "exe", res["ipa"].get("exe_sha256"))
print("APPLEDOUBLE", res.get("app_appledouble"), res.get("ipa_appledouble"))
PY
exit $EC
