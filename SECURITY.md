## Application update controls

GitHub checks disclose network metadata to GitHub, including the client IP. No project, API key or browser session is included. Release checks can be disabled in Settings. Review [key custody](UPDATE_SECURITY.md) and [release controls](GITHUB_ACTIONS.md). The tracked-file scan detects selected credential patterns and restricted file names only. Review every staged change. Keep main and protected tag creators trusted. The updater accepts only newer signed versions. Save a profile backup before an upgrade. No silent installation or automatic rollback is supported.

## Windows signing and distribution · 0.7.0

[Signing configuration](CODE_SIGNING.md), [Windows trust](WINDOWS_SECURITY.md), [release gates](RELEASE_PROCESS.md), [workflow setup](GITHUB_ACTIONS.md) and [update security](UPDATE_SECURITY.md) describe the current boundaries.

Never commit PFX files, private keys, passwords, provider sessions or local signing configuration. Ignore rules are defense in depth. Use a clean trusted build host. Restrict release approvals, certificate access and signing service roles. Hardware-backed keys stay with their provider. The signing pipeline refuses replacement signatures. No root is installed. Self-signed builds are strictly local tests. Production signing has no authorized provider in this environment. Treat release files as untrusted until independently verified. Report signing anomalies privately and suspend distribution while investigating.

---

## 0.7.0 publishing controls

A background grant applies to one saved API job. It permits transfer and read-only processing checks after restart. Rescheduling clears it. A new native decision gates publication or scheduling. The dispatcher cannot invoke final submission. Jobs retain the connected actor ID and file digest. The worker verifies identity before API operations and checks readiness immediately before submission. Uncertain writes are never automatically replayed. Success and evidence are stored together in SQLite.

Keep the workspace private. Queue approvals, captions, paths, account labels and verification references are readable SQLite data, with no defense against local tampering by the same Windows user. Windows notifications are opt-in and may reveal account labels on the lock screen. Protect history exports. Existing API secrets and YouTube session URLs use DPAPI. Disconnect does not erase browser profiles. Dedicated browser launches use UUID directories and reject symlinks and junctions at profile creation. Default browser uses the existing Windows association. No password or cookie inspection is used.

---

## 0.6 publishing boundary

Native dialogs gate API charges, media transfers, final publication, optional browser downloads and local history removal. The publisher uses an isolated Python process, allowlisted HTTPS API hosts, PKCE and state for the Google loopback flow, and Windows user DPAPI for tokens and resumable session URLs. A changed file digest blocks transfer. Credentials are excluded from queue rows and exports. Browser session data remains under browser control.

Local database rows, backups, templates, captions, source paths and exported history contain readable personal data. Restrict access to your Windows account and protect provider credential files. Disconnect only removes the account credential. It does not revoke remote access or remove browser profiles and outstanding resumable session files. Clean up remote schedules separately. DPAPI does not protect against malicious programs running as the same user. Native permissions, provider review, signed distribution and production security testing remain outstanding.

---

# Security review · 0.3 development build

This local code review and targeted test pass cover the desktop client, native IPC, sidecar and provider boundary. Use trusted local files, weights and endpoints. This build is unsigned and has no independent security certification.

## Findings and controls

- Compatible endpoints could share a credential namespace with built-in services. cloud.rs separates compatible credentials and rejects built-in service hosts for custom bases. Built-in credential identifiers remain available. Re-enter compatible keys after checking the exact URL. Legacy custom entries may remain in Windows Credential Manager.
- The API form masks keys. Saving and deleting use native credential calls. Temporary credential creation, replacement, isolation and deletion were exercised. The WebView holds input in memory during entry. Only enter keys into that field. Free text such as model names, lyrics, prompts or filenames can be saved.
- network.rs requires HTTPS, disables redirects, validates public DNS answers for custom hosts, pins those answers per client, disables custom proxies, limits responses, checks for a bearer echo and returns bounded errors. History extracts numerical usage. Uploads require a native confirmation. GET discovery has limited retries. A cancelled POST could still be billed.
- Portable files use predefined member names, bounded lengths, fresh directories and SHA-256 checks. Rust rejects sensitive field names recursively. Zod filters composition and template fields, ranges and media references. Archive tests include tampering and traversal. Content checksums offer no publisher authentication. Imported media and local SQLite content are unencrypted.
- Fixed argument vectors, scoped assets, native file selection and a worker command list reduce IPC exposure. FFprobe and import use local files and a demuxer allowlist. Mix, cloud conversion and export use WAV input for prepared audio. The sidecar runs isolated Python and removes common provider key variables and implicit Hugging Face authorization. The subprocess environment is not a sandbox.
- Imported copies use generated folders, fixed names, size limits and recorded digests. Removal requires native confirmation and checks directory contents first. A digest of a local copy cannot establish its publisher. Use trusted CTranslate2 sources. Shared caches are left untouched.

## Evidence and unresolved risks

Rust tests exercise network policy, endpoint validation, retry decisions, malformed output, temporary OS credentials, migration, scheduling and archive checks. Frontend tests exercise credential exclusion and CSV formulas. Python tests check tamper detection and preservation of import sources. npm audit reported zero advisories in this run.

Remaining work includes adversarial parser tests in isolation, resource limits for pathological inputs, transaction cleanup after invalid imports or cancelled model copies, junction and filesystem race review, cross-instance queue ownership, child-process tree cleanup, full Rust and Python dependency audits, package provenance, signing, and live error redaction checks. Do not process untrusted archives or distribute commercially until these reviews and redistribution checks are complete.
## 0.3 review

The DeepSeek key stayed in Windows Credential Manager. Only two specifically approved original test prompts were sent. The validator discards extra fields and rejects multiline and overlong responses. The paid test is ignored by default and requires an explicit environment guard. The usage record for direct test calls is in TEST_REPORT.md. Custom provider credentials were not supplied to that test. Job recovery stores an allowlisted model size and hashes, never an API request. Clearing cached responses needs native confirmation and retains budget settings and saved documents.

The archive reader now verifies required members, media signatures and hashes before moving staged directories. Rehashed invalid audio was rejected. Signature sniffing cannot guarantee safe decoding. Test unknown inputs only in isolation. The staging filter excludes private file types and development caches. The generated NSIS file listing was inspected. Neither current-user nor machine certificate storage exposed a code-signing identity. Authenticode reported NotSigned. No production installer trust claim is made.

## KaraFlow 0.4.0 development build

Require rights and platform permission before analysis or retrieval. Never provide login data, private links or browser cookies. Only public HTTPS endpoints on port 443 are supported. The downloader checks redirects, rejects local addresses at socket connection, disables external process execution and restricts extractors. JavaScript runtimes and remote components are disabled. Only direct HTTPS formats without indicated DRM or fragments are selected. FFmpeg and FFprobe operate on local files using protocol and demuxer allowlists.

Default limits are 90 seconds for analysis, two hours for the download workflow, 2 GiB of source data and four hours of media. The disk check is a preflight and cannot guarantee sufficient space for proxies. Keep the download directory private and trusted. History contains titles, paths and project associations. Removing entries keeps files. Normal cancellation drops temporary files. Check for abandoned .karaflow- directories after a crash.

The update check queries PyPI only on request. Installation requires an exact reviewed filename, files.pythonhosted.org and a compiled SHA-256 match. Newer unreviewed versions require a KaraFlow release. Update the bundled package and runtime pin together. This development build has no OS-level sandbox or code signature.

## AI Motion Studio

The optional renderer uses hash checks, a cleared environment, sandboxed Chrome, controlled HTML, loopback restrictions and a private temporary project. It runs with the user's OS permissions. [Isolation limitations and release gates](docs/MOTION_STUDIO.md#privacy-and-security).
