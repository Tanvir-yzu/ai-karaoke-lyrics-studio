# GitHub Actions on Windows

[Windows CI](.github/workflows/ci.yml) runs on branch pushes, pull requests and release calls with read access. [Windows prerequisites](.github/actions/windows-build/action.yml) install Node 24.18.0, Python 3.12.10, Rust 1.100.1, locked packages and hash-checked FFmpeg. The windows-2025 image provides MSVC and SDK tools. The locked Tauri CLI provisions NSIS. Only the npm package cache is shared. Optional model weights stay outside the installer. Use a fresh runner for each build.

Checks cover version synchronization, tracked credential patterns, npm audit at high severity, ESLint, TypeScript, Vitest, simulated update UI in Chrome, Ruff, pytest, Rust formatting, tests, Clippy and local signing tests. The pinned [official Tauri action](https://github.com/tauri-apps/tauri-action) runs the NSIS compatibility build. The installer test checks resources and CRC. See [Tauri GitHub guidance](https://v2.tauri.app/distribute/pipelines/github/). The test job receives no release credentials.

## Repository settings

1. In Rules → Rulesets restrict v* creation to release administrators and the deploy key class. Use a separate active ruleset restricting updates and deletion to administrators only. Protect main and require review for source, workflows, lockfiles, installer and build scripts. Admin bypass can still change tags. Treat all authorized tag creators as signing authorities.
2. In Environments restrict karaflow-sign and karaflow-publish to matching **tags** v* only. Configure a release reviewer on karaflow-publish. Add both [signing secrets](UPDATE_SECURITY.md) to karaflow-sign only. Review administrator bypass and self-approval policies before use.
3. For Tauri-only packages explicitly set repository variable KF_ALLOW_TAURI_ONLY to true and leave KF_WINDOWS_SIGNING unset. For trusted Windows signing set KF_WINDOWS_SIGNING to Artifact. Without a configured mode the release fails closed. Keep KF_AUTO_PUBLISH unset for manual approval.
4. For Microsoft Artifact Signing use [Azure Login OIDC](https://github.com/Azure/login#login-with-openid-connect-oidc-recommended) with audience api://AzureADTokenExchange and subject repo:Tanvir-yzu/ai-karaoke-lyrics-studio:environment:karaflow-sign. Grant only Certificate Profile Signer on the authorized profile. Set AZURE_CLIENT_ID, AZURE_TENANT_ID, AZURE_SUBSCRIPTION_ID, KF_PUBLISHER, KF_ARTIFACT_ACCOUNT, KF_ARTIFACT_PROFILE, KF_ARTIFACT_ENDPOINT and optional KF_COPYRIGHT in karaflow-sign. The build checks the pinned Microsoft Dlib digest. Obtain billing authorization first.

## Running the release

After review follow [release commands](RELEASE_PROCESS.md). A protected version tag must match all version files and point to a commit on main. To dispatch an existing approved tag use `gh workflow run windows-release.yml --ref v0.7.0` with the actual tag. Dispatching a branch skips release jobs. Only the signing job can request OIDC. The updater private key is injected only into its signing step. Only the publication job has contents write.

Review the verified-windows artifact and checks before approving the deployment. Approval allows **public publication**. Only when KF_AUTO_PUBLISH is explicitly true does an authorized protected tag push skip reviewer approval. Manual dispatch still requires review. Prereleases stay off Latest. Conflicting drafts, missing digests, moved tags and previous public versions stop publication. Review incomplete drafts privately. Retry the failed publish job with the same artifact or reconcile a conflicting draft manually. Never overwrite a public release.

## Automatic patch releases from main

Enable repository variables KF_AUTO_PATCH and KF_AUTO_PUBLISH together with an approved signing mode. A normal push to main, including a merged PR, is then release authorization. Restrict who can write main and review all workflow changes. Keep unfinished work on other branches. Pull requests, other branches and forced pushes do not run version automation.

After the Windows job passes, a separate Ubuntu job checks that the tested commit is still the main tip and its version matches the newest stable tag. It synchronizes the next patch, adds a changelog heading, then pushes the new main commit and annotated tag atomically without force. A newer push can supersede an older one. The generated commit prefix `chore(release) automatic patch v` is reserved to prevent loops. The protected tag runs the full Windows release workflow, including tests of the actual versioned commit. No publishing occurs if a required job fails.

Use a dedicated Ed25519 write deploy key for this repository. Put its private half only in the KF_VERSION_SSH secret of the karaflow-version environment restricted to **branch main**. The push pins the GitHub SSH host key. A normal GITHUB_TOKEN push would suppress the follow-up workflow, as explained in [GitHub's trigger documentation](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/trigger-a-workflow). The key can write repository contents. The creation exemption covers all write deploy keys, so keep the list minimal and audit new keys. No deploy key may alter or delete protected release tags.

Set KF_AUTO_PATCH to false before manual version changes, beta or RC work on main, or maintenance without a release. Let active runs finish or cancel them separately. Re-enable after main matches a stable tag. If the tag exists but publishing failed, rerun failed jobs for that tag. Draft visibility is retried with bounded delays. Never replace a published asset. To revoke automation remove its deploy key, environment secret and creation exemption.


## Live release dashboard

[Windows releases](https://tanvir-yzu.github.io/ai-karaoke-lyrics-studio/) is served from `main` under `/docs` on GitHub Pages. It reads public GitHub Actions and release data in the browser without a token. The progress bar counts successful stages. Build and Sign share a runner and split at the Sign and verify updater artifact step. Keep those labels in sync with `docs/dashboard.js` if the workflow changes.

Select a previous run to inspect its stages. Each stage links to its job logs. The download always points to the latest stable published release, even while reviewing older runs. Visible tabs refresh active job data about every two minutes. Manual refresh checks all data. GitHub API limits can delay updates.

The Release report job writes a Markdown result table, source link and links to logs and downloads. It receives no repository permissions or signing secrets.
