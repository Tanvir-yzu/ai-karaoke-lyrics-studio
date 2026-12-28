import { timedLyrics, translationLanguages, serialize } from "./subtitles";
import { useState } from "react";
import { Download, Upload, Music, Captions } from "lucide-react";
import { Button as B } from "./components/ui/button";
import { useStudio } from "./model";
import { mix } from "./Layers";

export function Transfers({
  editor,
  upload,
  lyrics,
  saveAudio,
  saveLyrics,
}: {
  editor: () => void;
  upload: () => void;
  lyrics: () => void;
  saveAudio: (source: string, ext: string) => void;
  saveLyrics: (ext: string, content: string) => void;
}) {
  const { p } = useStudio();
  const song = p.assets.find((a) => a.id === p.audio);
  const layered = mix(p).length > 0;
  const [source, setSource] = useState(
    p.effects ? "edited" : layered ? "mix" : song?.stems ? p.stem : "audio",
  );
  const [format, setFormat] = useState("mp3");
  const languages = translationLanguages(p.lines, p.targets);
  const [ext, setExt] = useState(languages.length ? "timed" : "lrc");
  const [excluded, exclude] = useState<string[]>([]);
  const selected = languages.filter((lang) => !excluded.includes(lang));
  const timed = ext === "timed" || ext === "csv";
  const withLanguages = timed || ext === "srt";
  function download() {
    const content = timed
      ? timedLyrics(p.lines, selected, ext === "csv")
      : serialize(ext === "srt" ? { ...p, targets: selected } : p, ext);
    saveLyrics(ext === "timed" ? "txt" : ext, content);
  }
  return (
    <div className="stack">
      <small>
        Files stay on your computer. Choose a new filename when saving.
      </small>
      <div className="stack card">
        <div className="row">
          <Music />
          <h3 className="grow">Audio</h3>
          <B onClick={editor}>Audio Editor</B>
          <B onClick={upload}>
            <Upload />
            Upload audio
          </B>
        </div>
        <small>{song?.name || "Choose MP3, WAV, FLAC, AAC, M4A or OGG."}</small>
        <div className="row flex-wrap">
          <select
            aria-label="Audio track"
            className="grow"
            value={source}
            onChange={(e) => setSource(e.target.value)}
          >
            {p.effects && <option value="edited">Edited audio</option>}
            {layered && <option value="mix">Timeline mix</option>}
            <option value="audio">Original audio</option>
            {song?.stems && (
              <>
                <option value="vocals">Vocals</option>
                <option value="instrumental">Instrumental</option>
              </>
            )}
          </select>
          <select
            aria-label="Audio format"
            value={format}
            onChange={(e) => setFormat(e.target.value)}
          >
            <option value="mp3">MP3</option>
            <option value="wav">WAV</option>
          </select>
          <B
            variant="default"
            disabled={!song}
            onClick={() => saveAudio(source, format)}
          >
            <Download />
            Download audio
          </B>
        </div>
      </div>
      <div className="stack card">
        <div className="row">
          <Captions />
          <h3 className="grow">Lyrics</h3>
          <B onClick={lyrics}>
            <Upload />
            Upload lyrics
          </B>
        </div>
        <small>
          {p.lines.length} lines. Import TXT, LRC, SRT or KaraFlow JSON. JSON
          preserves edits, translations and timing locks.
        </small>
        <div className="row flex-wrap">
          <select
            className="grow"
            aria-label="Lyrics format"
            value={ext}
            onChange={(e) => setExt(e.target.value)}
          >
            {Object.entries({
              timed: "TXT - time, original and translations",
              csv: "CSV - time, original and translations",
              lrc: "LRC - timed lyrics",
              txt: "TXT - plain text",
              srt: "SRT - subtitles",
              ass: "ASS - karaoke subtitles",
              json: "JSON - editable lyrics",
            }).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
          <B variant="default" disabled={!p.lines.length} onClick={download}>
            <Download />
            Download lyrics
          </B>
        </div>
        {withLanguages && p.lines.length > 0 && (
          <>
            <div className="stack">
              <strong>Include translations</strong>
              {languages.length ? (
                <div className="row flex-wrap">
                  {languages.map((lang) => {
                    const count = p.lines.filter((line) =>
                      line.translations[lang]?.trim(),
                    ).length;
                    return (
                      <label key={lang} className="row">
                        <input
                          type="checkbox"
                          checked={selected.includes(lang)}
                          onChange={(e) =>
                            exclude(
                              e.target.checked
                                ? excluded.filter((x) => x !== lang)
                                : [...excluded, lang],
                            )
                          }
                        />
                        {lang} ({count}/{p.lines.length})
                      </label>
                    );
                  })}
                </div>
              ) : (
                <small>
                  No translations saved yet. Translate your lyrics first or
                  export the original text with timing.
                </small>
              )}
              {timed && (
                <>
                  <small>First line preview</small>
                  <pre className="rounded-lg bg-black/30 p-3 whitespace-pre-wrap break-words text-sm max-h-36 overflow-auto">
                    {timedLyrics(p.lines.slice(0, 1), selected, ext === "csv")}
                  </pre>
                </>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
