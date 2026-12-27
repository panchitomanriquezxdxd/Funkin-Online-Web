#!/usr/bin/env python3
"""Installs the hmm.json libraries that a web build needs (run from the repo root).

Git libraries are fetched by their exact commit, which also works for pinned
commits that a plain clone does not include (e.g. FunkinCrew/hxcpp).
"""
import json
import pathlib
import subprocess

NATIVE_ONLY = {
    "extension-admob", "extension-agesignals", "extension-androidtools", "extension-haptics",
    "extension-iapcore", "extension-iarcore", "extension-webviewcore", "dox", "hxcpp-debug-server",
    "hxdiscord_rpc", "hxgamemode", "hxvlc", "astc-compressor", "haxeui-core", "haxeui-flixel",
}


def run(*command):
    print("+", " ".join(command), flush=True)
    subprocess.run(command, check=True)


for dep in json.loads(pathlib.Path("hmm.json").read_text())["dependencies"]:
    name = dep["name"]
    if name in NATIVE_ONLY:
        continue
    if dep["type"] != "git":
        run("haxelib", "--never", "install", name, dep["version"], "--skip-dependencies")
        continue
    path = pathlib.Path(".weblibs", name).resolve()
    path.mkdir(parents=True, exist_ok=True)
    run("git", "init", "-q", str(path))
    run("git", "-C", str(path), "fetch", "-q", "--depth", "1", dep["url"], dep["ref"])
    run("git", "-C", str(path), "checkout", "-q", "FETCH_HEAD")
    root = path / (dep.get("dir") or "")
    if not (root / "haxelib.json").exists() and (root / "src" / "haxelib.json").exists():
        root = root / "src"
    run("haxelib", "dev", name, str(root))
