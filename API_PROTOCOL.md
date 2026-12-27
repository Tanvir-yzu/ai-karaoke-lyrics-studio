# Protocol v1

The desktop passes a single newline-delimited JSON request to a new Python process. Required fields are version 1, id, job, command and params. Every response repeats the version and correlation IDs. Progress carries actual elapsed source seconds and duration, or line and total counts. A terminal response contains result or an error with kind and message. Diagnostics go to stderr.

Supported operations include status, install, download, transcribe, align, separate, line, match, pinyin and provider timestamp conversion. The backend removes any supplied audio path and resolves the asset hash itself. A two-hour timeout or cancel drops the worker. Python package installer subprocesses may outlive a cancelled parent. Avoid interrupting setup.

Rust commands expose project persistence, media import, worker operations, gateway, encoder tests, subtitle output and begin/frame/finish rendering. Frame bodies are binary JPEG. Only gateway accepts new secrets. Status returns a boolean.