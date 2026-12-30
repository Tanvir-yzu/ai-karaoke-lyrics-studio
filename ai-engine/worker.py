"""One request per process. Only protocol messages go to stdout."""

import contextlib
import hashlib
import json
import os
import ssl
import sys
import time
import unicodedata
import uuid
from difflib import SequenceMatcher
from importlib.util import find_spec
from pathlib import Path

# Load core dependencies before adding optional packages. On Windows a loaded
# regex extension would otherwise lock the optional copy during a repair.
import regex
from pypinyin import Style, lazy_pinyin

ROOT = Path(
    os.environ.get(
        "STUDIO_DATA", Path(os.getenv("LOCALAPPDATA", ".")) / "studio.karaoke.lyrics"
    )
)
if os.environ.get("STUDIO_DATA") or os.environ.get("LOCALAPPDATA"):
    option = ROOT / "optional"
    if option.is_dir():
        sys.path.insert(0, str(option))
for directory in reversed(sys.path):
    for package in ("cublas", "cuda_nvrtc"):
        bl = Path(directory) / "nvidia" / package / "bin"
        if bl.is_dir():
            os.environ["PATH"] = str(bl) + os.pathsep + os.environ["PATH"]

ZH = ROOT / "models" / "zh"
GPU_PACKAGES = ROOT / "torch-cu128-2.11"
SHA = "de031fd4b29e0c0667e5346450fadfe1326c89936b888b59c4ede608db763ee4"
REV = "99ccb2737be22b8bb50dcfcc39ad4d567fb90cfd"
MODELS = ["tiny", "base", "small", "medium", "large-v2", "large-v3", "large-v3-turbo"]


def uid():
    return str(uuid.uuid4())


def us(t):
    return round(t * 1_000_000)


def digest(path):
    with open(path, "rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def pinyin(text, style="tone"):
    return lazy_pinyin(
        text,
        style={"tone": Style.TONE, "number": Style.TONE3, "plain": Style.NORMAL}[style],
        errors=lambda x: [""] * len(x),
    )


def line(text, start, end, words=None, source="estimated"):
    text = unicodedata.normalize("NFC", text.strip())
    parts = list(regex.finditer(r"\X", text))
    if not parts or start < 0 or end - start < len(parts):
        raise ValueError("Invalid text or time interval")
    key = uid()
    py = pinyin(text)
    chars = []
    for i, m in enumerate(parts):
        chars.append(
            {
                "id": uid(),
                "lineId": key,
                "text": m.group(),
                "pinyin": py[m.start()],
                "start": start + i * (end - start) // len(parts),
                "end": start + (i + 1) * (end - start) // len(parts),
                "source": source,
                "locked": False,
            }
        )
    for w in words or []:
        w["id"] = uid()
    if words:
        full = "".join(w["text"] for w in words)
        match = SequenceMatcher(None, full, text, autojunk=False)
        mapping = {
            a + i: b + i for a, b, n in match.get_matching_blocks() for i in range(n)
        }
        pos = 0
        for w in words:
            indices = {mapping.get(i) for i in range(pos, pos + len(w["text"]))}
            pos += len(w["text"])
            group = [
                c
                for c, m in zip(chars, parts)
                if m.start() in indices and not c["text"].isspace()
            ]
            a, b = max(start, w["start"]), min(end, w["end"])
            if b - a < len(group):
                continue
            for j, c in enumerate(group):
                c.update(
                    start=a + (b - a) * j // len(group),
                    end=a + (b - a) * (j + 1) // len(group),
                    wordId=w["id"],
                    source=w["source"] if len(group) == 1 else "estimated",
                )
    return {
        "id": key,
        "original": text,
        "text": text,
        "start": start,
        "end": end,
        "chars": chars,
        "words": words or [],
        "translations": {},
        "locked": False,
    }


FILES = (
    "model.bin",
    "tokenizer.json",
    "config.json",
    "preprocessor_config.json",
    "vocabulary.json",
    "vocabulary.txt",
)


def registration(model):
    if model not in MODELS:
        raise ValueError("Unknown model")
    return ROOT / "models" / (model + ".local")


def imported(model, verify=False):
    pointer = registration(model)
    if not pointer.exists():
        return None
    record = json.loads(pointer.read_text(encoding="utf8"))
    folder = Path(record["folder"])
    if (
        not regex.fullmatch(r"akls-" + model + r"-[a-f0-9]{32}", folder.name)
        or folder.is_symlink()
        or folder.is_junction()
    ):
        raise ValueError("Invalid managed directory")
    hashes = record["hashes"]
    if not set(FILES[:3]) <= hashes.keys() <= set(FILES):
        raise ValueError("Invalid file list")
    for name, checksum in hashes.items():
        f = folder / name
        if f.is_symlink() or not f.is_file() or (verify and digest(f) != checksum):
            raise ValueError("Imported model changed or missing")
    return folder


def manage(cmd, p, report):
    import shutil
    import tempfile

    model = p["model"]
    pointer = registration(model)
    if cmd == "remove_model":
        folder = imported(model, True)
        if folder is None:
            raise ValueError("Only imported copies can be removed")
        names = json.loads(pointer.read_text(encoding="utf8"))["hashes"]
        if set(names) != set(os.listdir(folder)):
            raise ValueError("Unexpected files in managed folder")
        pointer.unlink()
        for name in names:
            (folder / name).unlink()
        folder.rmdir()
        return
    if pointer.exists():
        raise ValueError("Remove the previous imported copy first")
    src = Path(p["source"])
    dest = Path(p["destination"])
    if not all((src / name).is_file() for name in FILES[:3]):
        raise ValueError("Select a Faster-Whisper CTranslate2 folder")
    names = [n for n in FILES if (src / n).is_file()]
    total = sum((src / n).stat().st_size for n in names)
    if total > 8 * 1024**3 or total > shutil.disk_usage(dest).free:
        raise ValueError("Model too large or insufficient space")
    folder = dest / ("akls-" + model + "-" + uuid.uuid4().hex)
    hashes = {}
    with tempfile.TemporaryDirectory(dir=dest) as tmp:
        for idx, name in enumerate(names):
            path = src / name
            if path.is_symlink() or (
                name != "model.bin" and path.stat().st_size > 32 * 1024**2
            ):
                raise ValueError("Unsafe file")
            if name.endswith(".json"):
                json.loads(path.read_text(encoding="utf8"))
            shutil.copyfile(path, Path(tmp) / name)
            hashes[name] = digest(Path(tmp) / name)
            if hashes[name] != digest(path):
                raise ValueError("Copy mismatch")
            report({"files": idx + 1, "total": len(names)})
        Path(tmp).rename(folder)
    pointer.parent.mkdir(exist_ok=True, parents=True)
    with pointer.open("x", encoding="utf8") as f:
        json.dump({"folder": str(folder), "hashes": hashes}, f)


def locate(model):
    from huggingface_hub.errors import LocalEntryNotFoundError

    try:
        folder = cached_model(model)
    except (LocalEntryNotFoundError, FileNotFoundError) as exc:
        raise FileNotFoundError(
            f"Faster-Whisper {model} is missing or incomplete. "
            "Download it in AI Model Manager or select an installed model."
        ) from exc
    return folder


def cached_model(model):
    from faster_whisper.utils import download_model

    if model not in MODELS:
        raise ValueError("Unknown model")
    local = imported(model)
    if local:
        return local
    pointer = ROOT / "models" / (model + ".revision")
    if pointer.exists():
        from faster_whisper.utils import _MODELS
        from huggingface_hub import snapshot_download

        revision = pointer.read_text(encoding="ascii")
        if not regex.fullmatch("[a-f0-9]{40}", revision):
            raise ValueError("Invalid revision")
        folder = Path(
            snapshot_download(_MODELS[model], revision=revision, local_files_only=True)
        )
    else:
        folder = Path(download_model(model, local_files_only=True))
    if not all(
        (folder / name).is_file()
        for name in ["model.bin", "tokenizer.json", "config.json"]
    ):
        raise FileNotFoundError("Incomplete model. Download it again.")
    return folder


def gpu_memory():
    import subprocess

    tool = Path(os.environ.get("SystemRoot", r"C:\Windows")) / "System32/nvidia-smi.exe"
    if not tool.is_file():
        return []
    try:
        output = subprocess.run(
            [
                str(tool),
                "--query-gpu=name,memory.used,memory.total",
                "--format=csv,noheader,nounits",
            ],
            capture_output=True,
            timeout=4,
            check=True,
            text=True,
            creationflags=subprocess.CREATE_NO_WINDOW,
        )
        return [
            {"name": name, "used": int(used), "total": int(total)}
            for name, used, total in (
                row.rsplit(", ", 2) for row in output.stdout.splitlines()
            )
        ]
    except (OSError, ValueError, subprocess.SubprocessError):
        return []


def status():
    import platform

    import psutil

    data = {
        "cpu": platform.processor(),
        "threads": os.cpu_count(),
        "ram": psutil.virtual_memory().total,
        "available": psutil.virtual_memory().available,
        "gpu": gpu_memory(),
        "modules": {
            m: bool(find_spec(m))
            for m in [
                "faster_whisper",
                "torch",
                "torchaudio",
                "safetensors",
                "whisperx",
                "demucs",
            ]
        },
        "models": {},
        "zh": (ZH / "pytorch_model.bin").exists()
        and (ZH / "pytorch_model.bin").stat().st_size == 1276296151,
    }
    if data["modules"]["faster_whisper"]:
        import ctranslate2 as ct

        data["cuda"] = ct.get_cuda_device_count()
        data["compute"] = sorted(ct.get_supported_compute_types("cpu"))
        for model in MODELS:
            try:
                path = locate(model)
                data["models"][model] = {
                    "path": str(path),
                    "revision": path.name,
                    "managed": registration(model).exists(),
                    "bytes": sum(
                        f.stat().st_size for f in path.glob("*") if f.is_file()
                    ),
                }
            except (OSError, ValueError):
                data["models"][model] = None
    return data


def hub_request(request, *args, **kwargs):
    # Hub versions wrap TLS EOFs in different HTTP client exceptions.
    for attempt in range(3):
        try:
            return request(*args, **kwargs)
        except Exception as exc:
            detail = str(exc).lower()
            if (
                "certificate_verify_failed" in detail
                or "certificate verify failed" in detail
            ):
                raise RuntimeError(
                    "Hugging Face certificate verification failed. Check your system clock "
                    "and network certificate settings, or use an installed model."
                ) from exc
            if not isinstance(exc, (ssl.SSLEOFError, ConnectionResetError)) and not any(
                marker in detail
                for marker in (
                    "unexpected_eof_while_reading",
                    "unexpected eof",
                    "connection reset by peer",
                )
            ):
                raise
            if attempt == 2:
                raise RuntimeError(
                    "The HTTPS connection to Hugging Face closed during download after "
                    "3 attempts. Check your connection or proxy, then retry in AI Model "
                    "Manager. You can also select an installed model for offline use."
                ) from exc
            time.sleep(2**attempt)


def download(model, report):
    os.environ.setdefault("HF_HUB_DOWNLOAD_TIMEOUT", "90")
    from faster_whisper.utils import _MODELS
    from huggingface_hub import hf_hub_download, model_info

    if model == "zh":
        repo = "jonatasgrosman/wav2vec2-large-xlsr-53-chinese-zh-cn"
        for idx, name in enumerate(
            [
                "config.json",
                "preprocessor_config.json",
                "vocab.json",
                "special_tokens_map.json",
                "pytorch_model.bin",
            ]
        ):
            hub_request(hf_hub_download, repo, name, revision=REV, local_dir=ZH)
            report({"files": idx + 1, "total": 5})
        if digest(ZH / "pytorch_model.bin") != SHA:
            raise ValueError("Invalid Mandarin weights")
    else:
        if model not in MODELS:
            raise ValueError("Unknown model")
        info = hub_request(model_info, _MODELS[model], files_metadata=True)
        files = [f for f in info.siblings if f.rfilename in FILES]
        for idx, f in enumerate(files):
            file = hub_request(hf_hub_download, info.id, f.rfilename, revision=info.sha)
            if f.lfs and digest(file) != f.lfs.sha256:
                raise ValueError("Weight checksum mismatch")
            report({"files": idx + 1, "total": len(files)})
        (ROOT / "models").mkdir(exist_ok=True, parents=True)
        (ROOT / "models" / (model + ".revision")).write_text(info.sha, encoding="ascii")
        locate(model)
    return status()


_loaded = None


def transcribe(audio, p, report):
    from faster_whisper import BatchedInferencePipeline, WhisperModel

    global _loaded
    start = time.perf_counter()
    folder = locate(p["model"])
    workers = int(p.get("workers", 1))
    batch = int(p.get("batch", 1)) if p["device"] == "cuda" else 1
    if workers not in (1, 2) or batch not in (1, 2, 4, 8):
        raise ValueError("Invalid worker or batch limit")
    key = (
        str(folder),
        p["device"],
        p.get("compute", "default"),
        p.get("threads", 0),
        workers,
    )
    reused = bool(_loaded and _loaded[0] == key)
    if not reused:
        _loaded = None
        model = WhisperModel(
            key[0],
            device=key[1],
            compute_type=key[2],
            cpu_threads=key[3],
            num_workers=workers,
            local_files_only=True,
        )
        if "--reuse" in sys.argv:
            _loaded = (key, model)
    else:
        model = _loaded[1]
    ready = time.perf_counter()
    kwargs = {}
    if batch > 1:
        model = BatchedInferencePipeline(model=model)
        kwargs["batch_size"] = batch
    segments, info = model.transcribe(
        audio,
        language=p.get("language") or None,
        word_timestamps=True,
        vad_filter=batch > 1 or p.get("vad", False),
        **kwargs,
        beam_size=p.get("beam", 5),
        initial_prompt=p.get("prompt") or None,
        temperature=p.get("temperature", 0.0),
        condition_on_previous_text=p.get("context", True),
    )
    lines = []
    for s in segments:
        if s.text.strip() and s.end > s.start:
            words = [
                {
                    "text": w.word,
                    "start": us(w.start),
                    "end": us(w.end),
                    "probability": w.probability,
                    "source": "whisper",
                }
                for w in s.words or []
                if w.end > w.start
            ]
            lines.append(line(s.text, us(s.start), us(s.end), words))
            report({"seconds": s.end, "duration": info.duration})
    if not lines:
        raise ValueError(
            "No speech detected. Try disabling VAD or adding lyrics manually."
        )
    return {
        "lines": lines,
        "language": info.language,
        "performance": {
            "reused": reused,
            "loadSeconds": ready - start,
            "inferenceSeconds": time.perf_counter() - ready,
        },
    }


def alignment_text(text):
    """Keep a one-to-one index map to the original Traditional display text."""
    if sys.platform != "win32":
        return text
    import ctypes

    buf = ctypes.create_unicode_buffer(2 * len(text) + 2)
    if ctypes.windll.kernel32.LCMapStringW(
        0x0804, 0x02000000, text, -1, buf, len(buf)
    ) and len(buf.value) == len(text):
        return buf.value
    return text


def reconcile(row):
    """Keep locked boundaries and repair conflicting fallback intervals."""
    glyphs = [c for c in row["chars"] if not c["text"].isspace()]
    left = row["start"]
    first = 0
    for index in range(len(glyphs) + 1):
        if index < len(glyphs) and not glyphs[index]["locked"]:
            continue
        right = glyphs[index]["start"] if index < len(glyphs) else row["end"]
        if right - left < index - first:
            raise ValueError("Insufficient space between locked characters")
        for j in range(first, index):
            c = glyphs[j]
            a = max(left, min(c["start"], right - (index - j)))
            b = max(a + 1, min(c["end"], right - (index - j - 1)))
            if (
                j + 1 < index
                and glyphs[j + 1]["source"] == "acoustic"
                and c["source"] != "acoustic"
            ):
                b = max(a + 1, min(b, glyphs[j + 1]["start"]))
            if (a, b) != (c["start"], c["end"]):
                c.update(start=a, end=b, source="estimated", confidence=None)
            left = b
        if index < len(glyphs):
            left = glyphs[index]["end"]
            first = index + 1
    return row


def apply_alignment(row, aligned, dictionary, mapped=None):
    original = row["chars"]
    a = "".join(x["char"] for x in aligned)
    b = mapped or row["text"]
    mapping = {
        j + k: i + k
        for i, j, n in SequenceMatcher(None, a, b, autojunk=False).get_matching_blocks()
        for k in range(n)
    }
    offset = 0
    for c in original:
        idx = mapping.get(offset)
        symbol = b[offset : offset + len(c["text"])]
        offset += len(c["text"])
        if idx is None or c["locked"] or symbol.lower() not in dictionary:
            continue
        item = aligned[idx]
        if "start" in item and "end" in item:
            start, end = (
                max(row["start"], us(item["start"])),
                min(row["end"], us(item["end"])),
            )
            if start < end:
                c.update(
                    start=start,
                    end=end,
                    source="acoustic",
                    confidence=item.get("score"),
                )
    return reconcile(row)


def align(audio, p, report):
    import nltk
    import whisperx

    lang = p.get("language") or "zh"
    device = p["device"]
    if lang == "zh" and (
        not (ZH / "pytorch_model.bin").exists()
        or digest(ZH / "pytorch_model.bin") != SHA
    ):
        raise ValueError("Download or verify Mandarin alignment weights first")
    nltk.data.path.insert(0, str(Path(__file__).parent / "nltk_data"))
    nltk.data.find("tokenizers/punkt_tab/english/")
    model, meta = whisperx.load_align_model(
        lang, device, model_name=str(ZH) if lang == "zh" else None
    )
    sound = whisperx.load_audio(audio)
    rows = p["lines"]
    for k, row in enumerate(rows):
        if row["locked"]:
            continue
        seg = {
            "start": row["start"] / 1e6,
            "end": row["end"] / 1e6,
            "text": alignment_text(row["text"]) if lang == "zh" else row["text"],
        }
        result = whisperx.align(
            [seg], model, meta, sound, device, return_char_alignments=True
        )
        apply_alignment(
            row,
            [c for s in result["segments"] for c in s.get("chars") or []],
            meta["dictionary"],
            seg["text"],
        )
        report({"line": k + 1, "total": len(rows)})
    return rows


def torch_gpu():
    # Workers handle a single request. CPU jobs keep the original package path.
    if GPU_PACKAGES.is_dir():
        sys.path.insert(0, str(GPU_PACKAGES))
    import torch

    if not torch.cuda.is_available():
        raise RuntimeError(
            "WhisperX and Demucs need CUDA-enabled PyTorch. "
            "Install it in AI Model Manager or select CPU."
        )
    return torch


class SeparationPool:
    """Count the chunks Demucs queues before resolving its lazy futures."""

    def __init__(self, pool, report):
        self.pool = pool
        self.report = report
        self.total = self.completed = 0

    def submit(self, fn, *args, **kwargs):
        self.total += 1

        def run():
            if not self.completed:
                self.progress()
            result = fn(*args, **kwargs)
            self.completed += 1
            self.progress()
            return result

        return self.pool.submit(run)

    def progress(self, phase="processing"):
        self.report(
            {
                "separation": phase,
                "completed": self.completed,
                "total": self.total,
            }
        )


def execute(cmd, p, report):
    if cmd == "test_alignment_cuda":
        torch = torch_gpu()
        x = torch.ones((16, 16), device="cuda")
        if (x @ x)[0, 0].item() != 16:
            raise RuntimeError("CUDA calculation failed")
        return torch.cuda.get_device_name()
    if cmd in ("align", "separate") and p.get("device") == "cuda":
        torch_gpu()
    if cmd == "test_cuda":
        import numpy as np
        from faster_whisper import WhisperModel

        model = WhisperModel(
            str(locate(p["model"])),
            device="cuda",
            compute_type="float16",
            local_files_only=True,
        )
        segments, _ = model.transcribe(
            np.zeros(16000, dtype=np.float32),
            language="zh",
            beam_size=1,
            vad_filter=False,
            word_timestamps=True,
        )
        list(segments)
        return True
    if cmd == "install":
        import subprocess

        engine = Path(__file__).parent
        wheels = engine
        if engine.name == "ai-engine":
            staged = engine.parent / ".local" / "resources" / "engine"
            if (staged / "demucs-4.0.1-py3-none-any.whl").is_file():
                wheels = staged
        gpu = p.get("torchCuda")
        dest = GPU_PACKAGES if gpu else ROOT / "optional"
        dest.mkdir(exist_ok=True, parents=True)
        result = subprocess.run(
            [
                sys.executable,
                "-I",
                "-m",
                "pip",
                "install",
                "--isolated",
                "--only-binary=:all:",
                "--no-deps",
                "--no-compile",
                "--upgrade",
                *(
                    [
                        "--no-cache-dir",
                        "--index-url",
                        "https://download.pytorch.org/whl/cu128",
                        "torch==2.11.0+cu128",
                        "torchaudio==2.11.0+cu128",
                        "torchvision==0.26.0+cu128",
                        "--target",
                        str(dest),
                    ]
                    if gpu
                    else [
                        "--find-links",
                        str(wheels),
                        "--target",
                        str(dest),
                        "-r",
                        str(
                            engine
                            / (
                                "requirements-cuda.lock"
                                if p.get("cuda")
                                else "requirements-demucs.lock"
                            )
                        ),
                    ]
                ),
            ],
            check=False,
            capture_output=True,
            creationflags=0x08000000,
        )
        if result.returncode:
            raise RuntimeError(result.stderr.decode(errors="replace")[-600:])
        return True
    if cmd == "provider":
        result = p["result"]
        lines = []
        offset = p.get("offset", 0)
        for seg in result["segments"]:
            if not seg["text"].strip():
                continue
            words = [
                {
                    "text": w["word"],
                    "start": us(w["start"] + offset),
                    "end": us(w["end"] + offset),
                    "source": "provider",
                }
                for w in result.get("words", [])
                if seg["start"] <= w["start"] < seg["end"]
            ]
            lines.append(
                line(
                    seg["text"],
                    us(seg["start"] + offset),
                    us(seg["end"] + offset),
                    words,
                )
            )
        return lines
    if cmd == "status":
        return status()
    if cmd == "download":
        return download(p["model"], report)
    if cmd in ("import_model", "remove_model"):
        manage(cmd, p, report)
        return status()
    if cmd == "verify_model":
        if p["model"] == "zh":
            if digest(ZH / "pytorch_model.bin") != SHA:
                raise ValueError("Mandarin checksum mismatch")
        elif imported(p["model"], True) is None:
            raise ValueError("No import manifest")
        return status()
    if cmd == "line":
        return line(p["text"], p["start"], p["end"])
    if cmd == "pinyin":
        for row in p["lines"]:
            seq = pinyin(row["text"], p["style"])
            i = 0
            for c in row["chars"]:
                if not c.get("pyLocked"):
                    c["pinyin"] = seq[i]
                i += len(c["text"])
        return p["lines"]
    if cmd == "match":
        from rapidfuzz.fuzz import ratio

        rows = p["lines"]
        cursor = 0
        unmatched = []
        for text in p["text"].splitlines():
            if not text.strip():
                continue
            index = next(
                (
                    i
                    for i in range(cursor, len(rows))
                    if ratio(
                        alignment_text(rows[i]["text"]).replace(" ", ""),
                        alignment_text(text).replace(" ", ""),
                    )
                    >= 65
                ),
                None,
            )
            if (
                index is None
                or rows[index]["locked"]
                or any(c["locked"] or c.get("pyLocked") for c in rows[index]["chars"])
            ):
                unmatched.append(text)
                continue
            old = rows[index]
            new = line(text, old["start"], old["end"])
            new["original"] = old["original"]
            rows[index] = new
            cursor = index + 1
        return {"lines": rows, "unmatched": unmatched}
    audio = p["audio"]
    if cmd == "transcribe":
        return transcribe(audio, p, report)
    if cmd == "align":
        return align(audio, p, report)
    if cmd == "separate":
        from fractions import Fraction

        import safetensors
        import safetensors.torch as st
        import torch
        from demucs.apply import apply_model
        from demucs.htdemucs import HTDemucs
        from demucs.utils import DummyPoolExecutor
        from huggingface_hub import hf_hub_download
        from scipy.io import wavfile

        report({"separation": "weights"})
        weights = hub_request(
            hf_hub_download,
            "adefossez/HTDemucs",
            "955717e8.safetensors",
            revision="bf35a81b663819a8255c8fefee17f9d812b786b5",
        )
        report({"separation": "loading"})
        if (
            digest(weights)
            != "d9fa14133cfcc034a6758923bb3a8ca9f8dfd0b582134643bbf83f72c17576dd"
        ):
            raise ValueError("Invalid weights")
        with safetensors.safe_open(weights, framework="pt") as f:
            opts = json.loads(f.metadata()["kwargs"])
        opts["segment"] = Fraction(39, 5)
        net = HTDemucs(**opts)
        net.load_state_dict(st.load_file(weights))
        net.eval()
        rate, x = wavfile.read(audio)
        mix = torch.tensor(x.T, dtype=torch.float32) / 32768
        mean, std = mix.mean(0).mean(), mix.mean(0).std().clamp_min(1e-6)
        pool = SeparationPool(DummyPoolExecutor(), report)
        with torch.no_grad():
            stems = (
                apply_model(
                    net,
                    ((mix - mean) / std)[None],
                    device=p["device"],
                    shifts=0,
                    pool=pool,
                )[0]
                * std
                + mean
            )
        voice = stems[net.sources.index("vocals")].cpu()
        for name, signal in [("vocals", voice), ("instrumental", mix - voice)]:
            pool.progress(name)
            wavfile.write(
                Path(audio).with_name(name + ".wav"),
                rate,
                (signal.T.clamp(-1, 1) * 32767).short().numpy(),
            )
        return ["vocals", "instrumental"]
    raise ValueError("Unsupported operation")


def main(raw):
    out = sys.stdout
    req = {}

    def send(**payload):
        print(
            json.dumps(
                dict(version=1, id=req.get("id"), job=req.get("job"), **payload),
                allow_nan=False,
            ),
            file=out,
            flush=True,
        )

    with contextlib.redirect_stdout(sys.stderr):
        try:
            req = json.loads(raw)
            if req["version"] != 1:
                raise ValueError("Protocol version")
            send(
                result=execute(
                    req["command"], req["params"], lambda x: send(progress=x)
                )
            )
        except ModuleNotFoundError as e:
            message = str(e)
            command = req.get("command")
            if command in ("align", "separate", "test_alignment_cuda"):
                message += (
                    ". Open AI Model Manager and choose Install or repair optional AI packages "
                    "for PyTorch, WhisperX and Demucs. Retry on CPU first."
                )
                if (
                    command == "test_alignment_cuda"
                    or req["params"].get("device") == "cuda"
                ):
                    message += " For NVIDIA GPU use, install CUDA PyTorch there and run the CUDA alignment test."
                message += " For transcription only, turn off Use isolated vocals and Auto Generate includes WhisperX."
            send(error={"kind": type(e).__name__, "message": message[:800]})
        except Exception as e:  # noqa: BLE001 - convert worker failures to protocol errors
            send(error={"kind": type(e).__name__, "message": str(e)[:800]})


if __name__ == "__main__":
    for raw in sys.stdin:
        main(raw)
        if "--reuse" not in sys.argv:
            break
