# GitHub Actions on Windows

[Windows CI](.github/workflows/ci.yml) runs on branch pushes, pull requests and release calls with read access. [Windows prerequisites](.github/actions/windows-build/action.yml) install Node 24.18.0, Python 3.12.10, Rust 1.100.1, locked packages and hash-checked FFmpeg. The windows-2025 image provides MSVC and SDK tools. The locked Tauri CLI provisions NSIS. Only the npm package cache is shared. Optional model weights stay outside the installer. Use a fresh runner for each build.

Checks cover version synchronization, tracked credential patterns, npm audit at high severity, ESLint, TypeScript, Vitest, simulated update UI in Chrome, Ruff, pytest, Rust formatting, tests, Clippy and local signing tests. The pinned [official Tauri action](https://github.com/tauri-apps/tauri-action) runs the NSIS compatibility build. The installer test checks resources and CRC. See [Tauri GitHub guidance](https://v2.tauri.app/distribute/pipelines/github/). CI receives no release credentials.

## Repository settings

1. In Rules → Rulesets restrict creation, edits and deletion of v* tags to release administrators. Protect main and require review for source, workflows, lockfiles, installer and build scripts. Admin bypass can still change tags. Treat all authorized tag creators as signing authorities.
2. In Environments restrict karaflow-sign and karaflow-publish to matching **tags** v* only. Configure a release reviewer on karaflow-publish. Add both [signing secrets](UPDATE_SECURITY.md) to karaflow-sign only. Review administrator bypass and self-approval policies before use.
3. For Tauri-only packages explicitly set repository variable KF_ALLOW_TAURI_ONLY to true and leave KF_WINDOWS_SIGNING unset. For trusted Windows signing set KF_WINDOWS_SIGNING to Artifact. Without a configured mode the release fails closed. Keep KF_AUTO_PUBLISH unset for manual approval.
4. For Microsoft Artifact Signing use [Azure Login OIDC](https://github.com/Azure/login#login-with-openid-connect-oidc-recommended) with audience api://AzureADTokenExchange and subject repo:Tanvir-yzu/ai-karaoke-lyrics-studio:environment:karaflow-sign. Grant only Certificate Profile Signer on the authorized profile. Set AZURE_CLIENT_ID, AZURE_TENANT_ID, AZURE_SUBSCRIPTION_ID, KF_PUBLISHER, KF_ARTIFACT_ACCOUNT, KF_ARTIFACT_PROFILE, KF_ARTIFACT_ENDPOINT and optional KF_COPYRIGHT in karaflow-sign. The build checks the pinned Microsoft Dlib digest. Obtain billing authorization first.

## Running the release

After review follow [release commands](RELEASE_PROCESS.md). A protected version tag must match all version files and point to a commit on main. To dispatch an existing approved tag use `gh workflow run windows-release.yml --ref v0.7.0` with the actual tag. Dispatching a branch skips release jobs. Only the signing job can request OIDC. The updater private key is injected only into its signing step. Only the publication job has contents write.

Review the verified-windows artifact and checks before approving the deployment. Approval allows **public publication**. Only when KF_AUTO_PUBLISH is explicitly true does an authorized protected tag push skip reviewer approval. Manual dispatch still requires review. Prereleases stay off Latest. Conflicting drafts, missing digests, moved tags and previous public versions stop publication. Review incomplete drafts privately. Retry the failed publish job with the same artifact or reconcile a conflicting draft manually. Never overwrite a public release.
