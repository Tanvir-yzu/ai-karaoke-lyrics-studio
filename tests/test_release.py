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
