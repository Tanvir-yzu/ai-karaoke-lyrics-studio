# Remaining work

1. Test an authorized Mandarin song. Compare the raw transcript, WhisperX character times and corrected times with human annotation. Measure visual frame error separately from recognition errors. Include instrumental gaps, choruses and sustained notes.
2. Test provider credentials and key removal using an isolated account with explicit cost and upload approval. Confirm supported models per account. Replace legacy whisper-1 before its retirement. Implement chunk offsets, persistent progress and consent-aware retry.
3. Add revision-aware cache maintenance, provider accounting, cancellable process trees and crash-safe export queues. Make sure active projects and models are never evicted.
4. Add independent A/V clip trims, layered overlaps, word timing, merge, structured subtitle round trips and portable archives. Harden all file, command and compatible endpoint boundaries. Exercise untrusted inputs in isolation.
5. Test full installed editing on a fresh Windows 11 VM. Verify missing dependencies, uninstall and upgrade with existing projects and models. Complete redistribution review, dependency inventory, source obligations, signing and update checks before shipping.

See IMPLEMENTATION_STATUS.md for the full status by phase. No cloud spend or user data transmission has been approved.