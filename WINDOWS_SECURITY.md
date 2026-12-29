# Windows verification and integrity

About → Security and Software Integrity reads the running process path and invokes the Windows Authenticode provider through embedded, fixed PowerShell code. Certificate details, Windows status, expiry, timestamp signer and executable SHA-256 come from the actual file. Windows PowerShell or application control restrictions may prevent inspection. Unavailable results are never counted as trusted.

| Result | Interpretation |
|---|---|
| Unsigned | No recognized signature. Expected for development. |
| Valid test signature | Locally pinned self-signed identity with an untrusted Windows root. For testing only. |
| Valid Windows signature | The system accepts the signature. The production gate also checks the configured publisher and timestamp. |
| Valid trusted production signature | Verified production identity, SHA-256 and RFC 3161 evidence. Release automation also requires SignTool /pa /all /tw to succeed. |
| Untrusted certificate, expired certificate or invalid signature | Stop and investigate issuer, system clock, revocation, policy and chain. |
| Modified file | Windows detected changed signed content or the expected file checksum differs. Obtain a fresh verified copy. |
| Verification unavailable | Resolve missing tools, restricted PowerShell, access or format errors before releasing. |

Windows trust reflects the machine's root policy. Keep build runners free of private test roots. A trusted timestamp can preserve validity beyond certificate expiration. A certificate name shown on an untrusted file is a claim only.

The release build embeds SHA-256 digests for staged resources including Python, the engine, FFmpeg and owned helpers. Verification compares listed paths relative to the installed executable. It detects missing or changed inventoried files. It does not detect unrelated additions, audit user content, validate downloaded models or prevent a compromised OS from lying. The standalone executable copied beside a release report lacks installed resources. Use an installed build for runtime integrity checks. Ordinary developer builds without staged hashes show that no manifest is present.

Check the downloaded installer before running it. Compare Get-FileHash -Algorithm SHA256 with an independently obtained digest and inspect Get-AuthenticodeSignature, the certificate chain and the expected legal name. The checksum list alone is replaceable. Code signing cannot establish malware freedom or guarantee SmartScreen reputation. Keep Defender and SmartScreen enabled.
