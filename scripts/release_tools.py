"""Fail closed on tag drift, ambiguous release assets or a public release."""

import argparse
import hashlib
import json
import os
import re
import subprocess
import time
from datetime import datetime
from pathlib import Path

REPO = "Tanvir-yzu/ai-karaoke-lyrics-studio"
VERSION = re.compile(
    r"(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-(beta|rc)\.([1-9]\d*))?", re.ASCII
)


def require(ok, message):
    if not ok:
        raise ValueError(message)


def order(v):
    m = VERSION.fullmatch(v)
    require(
        m and all(int(m[i] or 0) <= 65535 for i in (1, 2, 3, 5)),
        "Invalid Windows release version",
    )
    return (
        *(int(m[i]) for i in (1, 2, 3)),
        {"beta": 0, "rc": 1, None: 2}[m[4]],
        int(m[5] or 0),
    )


def read(path):
    return Path(path).read_text(encoding="utf8")


def versions(sync=None, tag=None):
    version = sync or json.loads(read("package.json"))["version"]
    order(version)
    if tag is not None:
        require(tag == "refs/tags/v" + version, "Release tag differs from package.json")
    updates = {}
    for path in ("package.json", "package-lock.json", "src-tauri/tauri.conf.json"):
        data = json.loads(read(path))
        if path == "src-tauri/tauri.conf.json":
            require(
                data.get("identifier") == "studio.karaoke.lyrics",
                "Changing the application identifier requires a user data migration",
            )
        for obj in [data] + (
            [data["packages"][""]] if path == "package-lock.json" else []
        ):
            require(sync or obj["version"] == version, "Version mismatch in " + path)
            obj["version"] = version
        updates[path] = json.dumps(data, ensure_ascii=False, indent=2) + "\n"
    for path in ("src-tauri/Cargo.toml", "src-tauri/Cargo.lock"):
        source = read(path)
        pattern = r'(name\s*=\s*"karaflow"\s+version\s*=\s*")([^"]+)"'
        matches = re.findall(pattern, source)
        require(
            len(matches) == 1 and (sync or matches[0][1] == version),
            "Version mismatch in " + path,
        )
        updates[path] = re.sub(pattern, lambda m: m[1] + version + '"', source)
    if sync:
        for path, data in updates.items():
            Path(path).write_text(data, encoding="utf8", newline="\n")
    else:
        require(
            re.search(
                r"^## " + re.escape(version) + r"(?:\s|$)",
                read("CHANGELOG.md"),
                re.MULTILINE,
            ),
            "Missing version in changelog",
        )
    return version


def next_patch(v):
    major, minor, patch, stage, _ = order(v)
    require(stage == 2, "Prereleases require manual promotion")
    require(patch < 65535, "Choose a new minor version before patch overflow")
    return f"{major}.{minor}.{patch + 1}"


def prepare_patch():
    """Prepare the version files on a clean checkout. Never create remote refs here."""

    def git(*args):
        return subprocess.check_output(["git", *args], encoding="utf8").strip()

    current = versions()
    require(not git("status", "--porcelain"), "Dirty checkout")
    head = git("rev-parse", "HEAD")
    require(head == os.environ["GITHUB_SHA"], "Unexpected checkout")
    require(
        os.environ["GITHUB_REPOSITORY"] == REPO
        and os.environ["GITHUB_REF"] == "refs/heads/main"
        and os.environ["GITHUB_EVENT_NAME"] == "push",
        "Expected main push",
    )
    tags = set(git("tag", "--list", "v*").splitlines())
    if "v" + current in git("tag", "--points-at", head).splitlines():
        print("Already tagged")
        return
    stable = [t[1:] for t in tags if VERSION.fullmatch(t[1:]) and "-" not in t]
    require(
        stable and max(stable, key=order) == current,
        "Main must match the most recent stable tag. Reconcile version changes before auto-release.",
    )
    previous = "v" + current
    git("merge-base", "--is-ancestor", previous, head)
    new = next_patch(current)
    tag = "v" + new
    require(tag not in tags, "Refusing to reuse a version")
    changelog = Path("CHANGELOG.md")
    old = read(changelog)
    require(
        not re.search(r"^## " + re.escape(new) + r"(?:\s|$)", old, re.MULTILINE),
        "Changelog already contains this version",
    )
    changelog.write_text(
        f"## {new}\n\n- Automated patch from main at {head[:12]}. See the release notes for commits since {previous}.\n\n"
        + old,
        encoding="utf8",
        newline="\n",
    )
    versions(sync=new)
    versions(tag="refs/tags/" + tag)
    scan()
    with Path(os.environ["GITHUB_OUTPUT"]).open("a", encoding="utf8") as stream:
        print("tag=" + tag, file=stream)


def scan():
    for path in subprocess.check_output(["git", "ls-files", "-z"]).decode().split("\0"):
        if not path:
            continue
        require(
            not re.search(
                r"(\.(key|pem|pfx|p12|dpapi|sqlite|safetensors|akls)$|(^|/)(\.env|Cookies|Login Data|profiles)(/|$))",
                path,
                re.IGNORECASE,
            ),
            "Restricted path " + path,
        )
        data = Path(path).read_bytes()
        require(
            not re.search(
                rb"-----BEGIN (?:[A-Z]+ )*PRIVATE KEY-----|gh[pousr]_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{70,}|dW50cnVzdGVkIGNvbW1lbnQ6IHJzaWduIGVuY3J5cHRlZ[A-Za-z0-9+/]{20}",
                data,
            ),
            "Possible private credential in " + path,
        )


def digest(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def assets(folder, v):
    name = f"KaraFlow_{v}_x64-setup.exe"
    report = f"KaraFlow_{v}_SIGNATURE_REPORT.json"
    names = {
        name,
        name + ".sig",
        report,
        "latest.json",
        "RELEASE_NOTES.md",
        "SHA256SUMS.txt",
    }
    require({p.name for p in folder.iterdir()} == names, "Unexpected release inventory")
    sums = {n: digest(folder / n) for n in names}
    checks = read(folder / "SHA256SUMS.txt").splitlines()
    require(
        sorted(checks)
        == sorted(h + "  " + n for n, h in sums.items() if n != "SHA256SUMS.txt"),
        "Bad checksums",
    )
    metadata = json.loads(read(folder / report))
    require(
        metadata["version"] == v and metadata["mode"] in ("Production", "Updater"),
        "Ineligible build",
    )
    require(
        [r["sha256"].lower() for r in metadata["files"] if r["file"] == name]
        == [sums[name]],
        "Installer changed",
    )
    m = json.loads(read(folder / "latest.json"))
    target = m["platforms"]["windows-x86_64"]
    require(
        m["version"] == v
        and m["size"] == (folder / name).stat().st_size > 0
        and m["notes"].replace("\r\n", "\n") == read(folder / "RELEASE_NOTES.md")
        and m["notes"],
        "Invalid release metadata",
    )
    require(datetime.fromisoformat(m["pub_date"]).tzinfo, "Missing date zone")
    require(
        target["url"] == f"https://github.com/{REPO}/releases/download/v{v}/{name}"
        and target["signature"] == read(folder / (name + ".sig")).strip()
        and target["signature"],
        "Bad signature or URL",
    )
    return sums


def gh(*args):
    return subprocess.check_output(["gh", *args], encoding="utf8")


def publish(folder, v, sums):
    tag = "v" + v
    require(
        os.environ["GITHUB_REPOSITORY"] == REPO
        and os.environ["GITHUB_REF"] == "refs/tags/" + tag
        and os.environ["GITHUB_REF_PROTECTED"] == "true",
        "Protected tag required",
    )
    require(
        sums["SHA256SUMS.txt"] == os.environ["EXPECTED_HASH"].lower(),
        "Release transfer changed",
    )
    api = f"repos/{REPO}/releases"

    def releases():
        return [
            r
            for page in json.loads(
                gh("api", "--paginate", "--slurp", api + "?per_page=100")
            )
            for r in page
        ]

    rows = releases()
    for r in rows:
        old = r["tag_name"].removeprefix("v")
        if not r["draft"] and VERSION.fullmatch(old) and ("-" in v or "-" not in old):
            require(order(v) > order(old), "Release already public or superseded")
    pre = "-" in v
    if not any(r["tag_name"] == tag for r in rows):
        gh(
            "release",
            "create",
            tag,
            "--verify-tag",
            "--draft",
            "--title",
            "KaraFlow AI " + v,
            "--notes-file",
            str(folder / "RELEASE_NOTES.md"),
            "--prerelease=" + str(pre).lower(),
        )

    def draft(complete=False):
        # GitHub's list endpoint can lag immediately after create or upload.
        for delay in (0, 2, 4, 8, 16):
            if delay:
                time.sleep(delay)
            matches = [r for r in releases() if r["tag_name"] == tag]
            if not matches:
                continue
            if len(matches) == 1 and matches[0]["draft"] and complete:
                present = {a["name"] for a in matches[0]["assets"]}
                if present < sums.keys():
                    continue
            break
        require(
            len(matches) == 1
            and matches[0]["draft"]
            and matches[0]["prerelease"] == pre,
            "Expected one matching draft",
        )
        row = matches[0]
        require(
            row["body"].replace("\r\n", "\n").strip()
            == read(folder / "RELEASE_NOTES.md").strip(),
            "Conflicting draft notes",
        )
        remote = {
            a["name"]: a["digest"] for a in row["assets"] if a["state"] == "uploaded"
        }
        require(
            len(remote) == len(row["assets"])
            and all(n in sums and h == "sha256:" + sums[n] for n, h in remote.items()),
            "Conflicting draft assets",
        )
        return remote

    missing = sums.keys() - draft().keys()
    if missing:
        gh("release", "upload", tag, *(str(folder / n) for n in sorted(missing)))
    require(draft(complete=True).keys() == sums.keys(), "Incomplete draft")
    current = json.loads(gh("api", f"repos/{REPO}/commits/{tag}"))
    require(current["sha"] == os.environ["GITHUB_SHA"], "Tag moved")
    gh("release", "edit", tag, "--draft=false", "--latest=" + str(not pre).lower())


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--prepare-patch", action="store_true")
    parser.add_argument("--sync")
    parser.add_argument("--tag")
    parser.add_argument("--scan", action="store_true")
    parser.add_argument("--assets", type=Path)
    parser.add_argument("--publish", action="store_true")
    args = parser.parse_args()
    if args.prepare_patch:
        prepare_patch()
        raise SystemExit(0)
    v = versions(args.sync, args.tag)
    if args.scan:
        scan()
    if args.assets:
        sums = assets(args.assets, v)
        if args.publish:
            publish(args.assets, v, sums)
    print("Validated", v)
