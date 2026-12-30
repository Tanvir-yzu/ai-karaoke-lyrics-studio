import json
import runpy
from pathlib import Path

import pytest

tools = runpy.run_path(
    str(Path(__file__).resolve().parents[1] / "scripts/release_tools.py")
)


def test_tag():
    versions = tools["versions"]
    v = versions()
    assert versions(tag="refs/tags/v" + v) == v
    with pytest.raises(ValueError):
        versions(tag="refs/tags/v9.9.9-invalid")
    order = tools["order"]
    assert order("1.0.0-beta.12") < order("1.0.0-rc.1") < order("1.0.0")
    for bad in ["v1.0.0", "01.2.3", "1.2.3-beta", "1.2.3+dev", "65536.1.2"]:
        with pytest.raises(ValueError):
            order(bad)


def test_release_inventory(tmp_path):
    v = "1.0.0"
    exe = "KaraFlow_1.0.0_x64-setup.exe"

    def put(name, value):
        (tmp_path / name).write_text(value, encoding="utf8")

    put(exe, "fixture")
    put(exe + ".sig", "fixture")
    put("RELEASE_NOTES.md", "notes")
    put(
        "KaraFlow_1.0.0_SIGNATURE_REPORT.json",
        json.dumps(
            {
                "version": v,
                "mode": "Updater",
                "files": [{"file": exe, "sha256": tools["digest"](tmp_path / exe)}],
            }
        ),
    )
    asset = {
        "url": f"https://github.com/{tools['REPO']}/releases/download/v{v}/{exe}",
        "signature": "fixture",
    }

    def refresh():
        put(
            "latest.json",
            json.dumps(
                {
                    "version": v,
                    "notes": "notes",
                    "size": 7,
                    "pub_date": "2026-12-29T00:00:00Z",
                    "platforms": {"windows-x86_64": asset},
                }
            ),
        )
        put(
            "SHA256SUMS.txt",
            "\n".join(
                tools["digest"](f) + "  " + f.name
                for f in tmp_path.iterdir()
                if f.name != "SHA256SUMS.txt"
            ),
        )

    refresh()
    assert len(tools["assets"](tmp_path, v)) == 6
    asset["url"] += ".other"
    refresh()
    with pytest.raises(ValueError, match="URL"):
        tools["assets"](tmp_path, v)
    put(exe, "modified")
    with pytest.raises(ValueError, match="checksums"):
        tools["assets"](tmp_path, v)


def test_sync_round_trip(tmp_path, monkeypatch):
    import shutil

    for name in (
        "package.json",
        "package-lock.json",
        "src-tauri/Cargo.toml",
        "src-tauri/Cargo.lock",
        "src-tauri/tauri.conf.json",
        "CHANGELOG.md",
    ):
        dst = tmp_path / name
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(name, dst)
    monkeypatch.chdir(tmp_path)
    v = "1.2.3-rc.4"
    tools["versions"](sync=v)
    Path("CHANGELOG.md").write_text("## " + v + "\n", encoding="utf8")
    assert tools["versions"](tag="refs/tags/v" + v) == v
    config = Path("src-tauri/tauri.conf.json")
    original = config.read_text(encoding="utf8")
    config.write_text(
        original.replace("studio.karaoke.lyrics", "studio.other"), encoding="utf8"
    )
    with pytest.raises(ValueError, match="user data migration"):
        tools["versions"](sync="1.2.4")
    config.write_text(original, encoding="utf8")
    Path("src-tauri/Cargo.toml").write_text(
        'name="karaflow"\nversion="1.2.3"', encoding="utf8"
    )
    with pytest.raises(ValueError, match="mismatch"):
        tools["versions"]()


@pytest.mark.parametrize("scenario", ["public", "bad_digest", "pass", "moved", "lag"])
def test_publish_gate(tmp_path, monkeypatch, scenario):
    publish = tools["publish"]
    for k, v in {
        "GITHUB_REPOSITORY": tools["REPO"],
        "GITHUB_REF": "refs/tags/v1.0.0",
        "GITHUB_REF_PROTECTED": "true",
        "GITHUB_SHA": "abc",
        "EXPECTED_HASH": "aaa",
    }.items():
        monkeypatch.setenv(k, v)
    (tmp_path / "RELEASE_NOTES.md").write_text("test", encoding="utf8")
    releases = []
    calls = []
    row = {
        "tag_name": "v1.0.0",
        "prerelease": False,
        "draft": scenario != "public",
        "body": "test",
        "assets": [],
    }
    if scenario == "public":
        releases.append(row)

    def fixture(*args):
        calls.append(args[:2])
        if args[:2] == ("api", "--paginate"):
            if scenario == "lag" and calls.count(("api", "--paginate")) in (2, 4):
                return "[[]]"
            return json.dumps([releases])
        if args[0] == "api":
            return json.dumps({"sha": "def" if scenario == "moved" else "abc"})
        if args[:2] == ("release", "create"):
            releases.append(row)
        if args[:2] == ("release", "upload"):
            row["assets"] = [
                {
                    "name": "SHA256SUMS.txt",
                    "state": "uploaded",
                    "digest": "sha256:"
                    + ("bbb" if scenario == "bad_digest" else "aaa"),
                }
            ]
        return ""

    monkeypatch.setitem(publish.__globals__, "gh", fixture)
    monkeypatch.setattr("time.sleep", lambda _: None)
    if scenario in ("pass", "lag"):
        publish(tmp_path, "1.0.0", {"SHA256SUMS.txt": "aaa"})
        assert calls[-1] == ("release", "edit")
    else:
        with pytest.raises(ValueError):
            publish(tmp_path, "1.0.0", {"SHA256SUMS.txt": "aaa"})
        assert ("release", "edit") not in calls


def test_patch_versions():
    next_patch = tools["next_patch"]
    assert next_patch("0.7.0") == "0.7.1"
    assert next_patch("0.7.9") == "0.7.10"
    for version in ["0.7.1-beta.1", "0.7.1-rc.2", "1.2.65535"]:
        with pytest.raises(ValueError):
            next_patch(version)


def test_patch_checkout(tmp_path, monkeypatch):
    import shutil
    import subprocess

    for name in (
        "package.json",
        "package-lock.json",
        "src-tauri/Cargo.toml",
        "src-tauri/Cargo.lock",
        "src-tauri/tauri.conf.json",
        "CHANGELOG.md",
    ):
        dst = tmp_path / name
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(name, dst)
    monkeypatch.chdir(tmp_path)

    def git(*args):
        return subprocess.check_output(
            [
                "git",
                "-c",
                "user.name=Fixture",
                "-c",
                "user.email=test@example.invalid",
                "-c",
                "commit.gpgsign=false",
                *args,
            ],
            text=True,
        ).strip()

    git("init", "-b", "main")
    git("add", ".")
    git("commit", "-m", "fixture")
    v = tools["versions"]()
    if "-" in v:
        return
    git("tag", "v" + v)
    output = tmp_path.parent / (tmp_path.name + ".txt")
    for k, value in {
        "GITHUB_OUTPUT": str(output),
        "GITHUB_REPOSITORY": tools["REPO"],
        "GITHUB_REF": "refs/heads/main",
        "GITHUB_EVENT_NAME": "push",
        "GITHUB_SHA": git("rev-parse", "HEAD"),
    }.items():
        monkeypatch.setenv(k, value)
    prepare = tools["prepare_patch"]
    prepare()
    assert not output.exists()
    git("commit", "--allow-empty", "-m", "next change")
    with pytest.raises(ValueError, match="checkout"):
        prepare()
    monkeypatch.setenv("GITHUB_SHA", git("rev-parse", "HEAD"))
    monkeypatch.setenv("GITHUB_REF", "refs/heads/fork")
    with pytest.raises(ValueError, match="main push"):
        prepare()
    monkeypatch.setenv("GITHUB_REF", "refs/heads/main")
    prepare()
    new = tools["next_patch"](v)
    assert output.read_text().strip() == "tag=v" + new
    assert tools["versions"]() == new
    with pytest.raises(ValueError, match="Dirty"):
        prepare()
