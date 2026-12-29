import json
import subprocess
import sys
from pathlib import Path

import pytest

ENGINE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ENGINE))
import worker as w


def test_phrase():
    assert w.pinyin("音乐银行") == ["yīn", "yuè", "yín", "háng"]
    assert w.pinyin("行", "plain") == ["xing"]


def test_graphemes():
    row = w.line("你好你好👩‍💻", 10, 10010)
    assert len(row["chars"]) == 5
    assert len({c["id"] for c in row["chars"]}) == 5
    assert all(c["lineId"] == row["id"] for c in row["chars"])
    assert row["chars"][-1]["end"] == 10010


@pytest.mark.parametrize("a,b", [(0, 0), (-1, 1), (40, 20)])
def test_invalid(a, b):
    with pytest.raises(ValueError):
        w.line("A", a, b)


def test_preserve():
    row = w.line("我我", 0, 1000000)
    first, second = row["chars"]
    first["locked"] = True
    w.apply_alignment(
        row,
        [
            {"char": "我", "start": 0.1, "end": 0.2},
            {"char": "我", "start": 0.71, "end": 0.9, "score": 0.77},
        ],
        {"我": 1},
    )
    assert first["start"] == 0
    assert second["start"] == 710000 and second["confidence"] == 0.77


def test_words():
    word = {"text": "音乐", "start": 10, "end": 400, "source": "whisper"}
    row = w.line("音乐", 0, 500, [word])
    assert all(
        c["source"] == "estimated" and c["wordId"] == word["id"] for c in row["chars"]
    )


def test_sequence():
    rows = [w.line("重复", i, i + 10) for i in (0, 10)]
    r = w.execute("match", {"lines": rows, "text": "重复\n重复\n未知"}, print)
    assert [l["start"] for l in r["lines"]] == [0, 10]
    assert r["unmatched"] == ["未知"]


def test_protocol():
    req = {
        "command": "line",
        "version": 1,
        "id": "a",
        "job": "b",
        "params": {"text": "你", "start": 0, "end": 1000},
    }

    def send():
        output = subprocess.run(
            [sys.executable, "-I", "-X", "utf8", str(ENGINE / "worker.py")],
            input=json.dumps(req).encode(),
            capture_output=True,
            check=True,
            timeout=20,
        )
        return json.loads(output.stdout)

    assert send()["result"]["chars"][0]["pinyin"] == "nǐ"
    req["version"] = 3
    assert send()["error"]["kind"] == "ValueError"


def test_inference():
    audio = ENGINE.parent / ".local" / "audio.wav"
    if not audio.is_file():
        pytest.skip("Run scripts/speech.ps1 to prepare fixture")
    result = w.transcribe(
        str(audio),
        {"device": "cpu", "model": "base", "language": "zh", "compute": "int8"},
        print,
    )
    assert result["language"] == "zh" and result["lines"][0]["words"]


def test_local_import(tmp_path, monkeypatch):
    monkeypatch.setattr(w, "ROOT", tmp_path / "data")
    src = tmp_path / "model"
    src.mkdir()
    for file in [*w.FILES[:3], "other.py"]:
        (src / file).write_bytes(b"{}")
    config = {"model": "tiny", "source": str(src), "destination": str(tmp_path)}
    events = []
    w.manage("import_model", config, events.append)
    folder = w.imported("tiny", True)
    assert folder != src and not (folder / "other.py").exists()
    assert events[-1] == {"files": 3, "total": 3}
    (folder / "model.bin").write_bytes(b"bad")
    with pytest.raises(ValueError):
        w.imported("tiny", True)
    (folder / "model.bin").write_bytes(b"{}")
    w.manage("remove_model", config, events.append)
    assert not folder.exists() and (src / "model.bin").is_file()
    with pytest.raises(ValueError):
        w.registration("../bad")


def test_script_and_overlap():
    row = w.line("風來", 0, 1000000)
    if sys.platform == "win32":
        assert w.alignment_text("風來") == "风来"
    w.apply_alignment(
        row, [{"char": "风", "start": 0, "end": 0.7}, {"char": "来"}], {"风": 1}, "风来"
    )
    a, b = row["chars"]
    assert a["source"] == "acoustic" and a["text"] == "風"
    assert b["start"] == a["end"] == 700000 and b["source"] == "estimated"


def test_missing_snapshot_names_model_and_stays_offline(monkeypatch, tmp_path):
    import faster_whisper.utils
    from huggingface_hub.errors import LocalEntryNotFoundError

    def missing(model, *, local_files_only):
        assert local_files_only
        raise LocalEntryNotFoundError("No cached snapshot")

    monkeypatch.setattr(w, "ROOT", tmp_path)
    monkeypatch.setattr(faster_whisper.utils, "download_model", missing)
    with pytest.raises(FileNotFoundError, match="medium.*AI Model Manager"):
        w.locate("medium")
    assert w.status()["models"]["medium"] is None


def test_resources_and_bounds(monkeypatch, tmp_path):
    monkeypatch.setattr(w, "locate", lambda _: tmp_path)
    for workers, batch in [(3, 1), (1, 9)]:
        with pytest.raises(ValueError):
            w.transcribe(
                "unused",
                {"model": "base", "device": "cuda", "workers": workers, "batch": batch},
                print,
            )


def test_gpu_absent_is_unknown(monkeypatch, tmp_path):
    monkeypatch.setenv("SystemRoot", str(tmp_path))
    assert w.gpu_memory() == []
