## 0.7.0 diagnostics

Chrome and Edge passed tests/browser_profiles.py using the staged interpreter and Playwright. The test opens two temporary profiles, checks separate local storage and Unicode input, then reopens the first profile and checks persistence. All requests from the page are fulfilled locally. Managed Chromium was unavailable. No social account was opened.

Test Configuration launches installed browsers against a local in-memory form, selects a five-byte synthetic file and checks Unicode text. This checks local browser capabilities only. Dedicated paths use publisher/profiles/{browser}/{account UUID}. Legacy immutable account paths remain usable. Windows can hand launches to a running instance. A process exit is a reason to inspect the browser, never a login or publication signal.

---

# Browser compatibility

On the build host, Playwright 1.66.1 launched installed Chrome 159 and Edge 159 against a local HTML page. This tests executable discovery and rendering. Live login, upload and site behavior remain unverified.

Settings → Social Publishing Settings → Test Configuration reports Python and driver versions, detected browsers, profile directory and local launch results. Default relies on the Windows HTTPS handler. If a selected browser disappears, use another profile or reinstall the browser. Check site login manually.

Optional Chrome for Testing 161.0.8219.4 uses a pinned Google archive, an expected 332,079,351 bytes, 2 GiB free-space check, HTTPS, archive bounds, executable version and Authenticode verification. Explicit confirmation is required. Cancel during download, then retry with the install button. Close managed browser windows before reinstalling. No optional browser was downloaded or tested. Automatic version updates are pending.

