import { useState, useEffect } from "react";
import { worker, type Status } from "./services";
import { Button as B } from "./components/ui/button";
import { useStudio } from "./model";
import { models, type Run } from "./Inspector";
export function ModelPage({ run }: { run: Run }) {
  const [gpuName, setGpuName] = useState("");
  const [preferred, setPreferred] = useState(
    localStorage.getItem("defaultModel") || "base",
  );
  const [status, D] = useState<Status>(),
    { p, edit } = useStudio();
  useEffect(() => {
    worker<Status>("status")
      .then(D)
      .catch((e) =>
        run("Hardware", async () => {
          throw e;
        }),
      );
  }, []);
  return (
    <div className="stack">
      {status ? (
        <>
          <p>
            {status.cpu} · {status.threads} threads ·{" "}
            {Math.round(status.ram / 2 ** 30)} GB RAM
          </p>
          <small>
            {status.cuda || 0} CUDA devices detected. Faster-Whisper and
            WhisperX use separate GPU libraries.
          </small>
          <p>
            {(status.available / 2 ** 30).toFixed(1)} GiB available ·{" "}
            {status.gpu.length
              ? status.gpu
                  .map(
                    (g) =>
                      g.name + " · " + g.used + " / " + g.total + " MiB VRAM",
                  )
                  .join(", ")
              : "VRAM unavailable"}
          </p>
          <B
            onClick={() =>
              run("Refreshing resources", async () => D(await worker("status")))
            }
          >
            Refresh resources
          </B>
          <label>
            Faster-Whisper workers
            <select
              value={p.workers}
              onChange={(e) => edit({ workers: +e.target.value })}
            >
              <option>1</option>
              <option>2</option>
            </select>
          </label>
          <label>
            CUDA batch size
            <select
              disabled={p.device !== "cuda"}
              value={p.device === "cuda" ? p.batch : 1}
              onChange={(e) => edit({ batch: +e.target.value })}
            >
              {[1, 2, 4, 8].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          <small>
            Jobs run in sequence. More workers use extra memory. CUDA batches
            above one enable speech filtering and can change timing.
          </small>
          <label>
            <input
              type="checkbox"
              checked={p.reuse}
              onChange={(e) => edit({ reuse: e.target.checked })}
            />{" "}
            Keep one transcription model warm for up to 90 seconds between
            requests
          </label>
          {Object.entries(status.modules).map(([k, v]) => (
            <div className="row" key={k}>
              {k}
              <span className="grow" />
              {v ? "Installed" : "Missing"}
            </div>
          ))}
          <small>
            For transcription only, download or import a Faster-Whisper model
            below, select it and choose CPU under Transcribe. Start with Base.
            Leave Use isolated vocals and Auto Generate includes WhisperX off to
            work without PyTorch.
          </small>
          <small>
            WhisperX alignment and Demucs vocal separation need PyTorch. Demucs
            also needs safetensors to load its model. Install the optional
            packages first, even for GPU use. For Mandarin alignment, also
            download WhisperX · Mandarin below.
          </small>
          <B
            onClick={() => {
              if (
                confirm(
                  "Install or repair CPU PyTorch, WhisperX and Demucs in the app data folder? Requires several GB of free space and internet.",
                )
              )
                run("Installing optional packages…", async () => {
                  await worker("install", {});
                  D(await worker("status"));
                });
            }}
          >
            Install or repair optional AI packages
          </B>
          {status.cuda > 0 && (
            <B
              onClick={() => {
                if (
                  confirm(
                    "Install NVIDIA cuBLAS for Faster-Whisper from PyPI? Requires a compatible driver and approximately 1 GB.",
                  )
                )
                  run("Installing CUDA libraries…", async () => {
                    await worker("install", { cuda: true });
                    D(await worker("status"));
                  });
              }}
            >
              Install Faster-Whisper CUDA libraries
            </B>
          )}
          {status.cuda > 0 &&
            status.modules.whisperx &&
            status.modules.torch && (
              <>
                <B
                  onClick={() => {
                    if (
                      confirm(
                        "Install CUDA PyTorch for WhisperX and Demucs from PyTorch in app storage? About 3 GB download. Keep 12 GB free during installation.",
                      )
                    )
                      run("Installing CUDA PyTorch…", async () => {
                        await worker("install", { torchCuda: true });
                        setGpuName(await worker<string>("test_alignment_cuda"));
                      });
                  }}
                >
                  Install CUDA PyTorch for WhisperX and Demucs
                </B>
                <B
                  onClick={() =>
                    run("Testing CUDA PyTorch…", async () => {
                      setGpuName(await worker<string>("test_alignment_cuda"));
                      edit({ alignmentDevice: "cuda" });
                    })
                  }
                >
                  Test and enable CUDA alignment
                </B>
                {gpuName && (
                  <small>
                    PyTorch GPU test passed on {gpuName}. Alignment device is{" "}
                    {p.alignmentDevice}.
                  </small>
                )}
              </>
            )}
          <p>
            Import only trusted model folders. Choose a model folder, then
            storage for a private copy. Imports override the matching shared
            model. Start with multilingual Base on CPU. Larger models use more
            memory and may improve recognition.
          </p>
          {[...models, "zh"].map((m) => {
            const found = status.models[m],
              zh = m === "zh";
            return (
              <div className="row card" style={{ flexWrap: "wrap" }} key={m}>
                <div className="grow" title={found?.path}>
                  <strong>{zh ? "WhisperX · Mandarin" : m}</strong>
                  <small>
                    {found
                      ? (found.bytes / 1e6).toFixed(1) +
                        " MB · " +
                        found.revision.slice(0, 12)
                      : zh && status.zh
                        ? "Weights present"
                        : "Not installed"}
                  </small>
                </div>
                {!zh && found && (
                  <B onClick={() => edit({ model: m })}>
                    {p.model === m ? "Selected" : "Select"}
                  </B>
                )}
                {!zh && found && (
                  <B
                    onClick={() => {
                      localStorage.setItem("defaultModel", m);
                      setPreferred(m);
                    }}
                  >
                    {m === preferred ? "Default" : "Make default"}
                  </B>
                )}
                {!zh && (
                  <B
                    onClick={() =>
                      run("Managing " + m, async () =>
                        D(
                          await worker(
                            found?.managed ? "remove_model" : "import_model",
                            { model: m },
                          ),
                        ),
                      )
                    }
                  >
                    {found?.managed ? "Remove copy" : "Import"}
                  </B>
                )}
                {(found?.managed || (zh && status.zh)) && (
                  <B
                    onClick={() =>
                      run("Checking " + m, async () => {
                        D(await worker("verify_model", { model: m }));
                        alert("Checksum verified");
                      })
                    }
                  >
                    Verify offline
                  </B>
                )}
                {!found?.managed && (
                  <B
                    onClick={() => {
                      if (
                        confirm(
                          "Fetch and verify " +
                            m +
                            " weights from Hugging Face? This can use several GB.",
                        )
                      )
                        run("Downloading " + m, async () =>
                          D(await worker("download", { model: m })),
                        );
                    }}
                  >
                    {found || (zh && status.zh) ? "Verify online" : "Download"}
                  </B>
                )}
              </div>
            );
          })}
        </>
      ) : (
        <p>Checking runtime…</p>
      )}
    </div>
  );
}
