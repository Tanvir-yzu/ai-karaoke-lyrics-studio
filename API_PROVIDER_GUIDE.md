# Provider configuration

Open API Management. Choose a provider, enter the key and save. Test connection lists models when the account permits it. Choose or enter an exact chat model ID and save. No model is assumed current for your account. Select the same provider in Translation and choose target languages. Configure compatible HTTPS endpoints only when you control or trust the service.

The Rust gateway uses chat completions with bearer authentication. The request contains ordered source IDs and text, target and style. Results must be JSON arrays of id, text, language and translation. Exact validation can reject output from models that add commentary. Provider compatibility and cost depend on your account.

- [DeepSeek](https://api-docs.deepseek.com/) uses api.deepseek.com.
- [Gemini's compatibility interface](https://ai.google.dev/gemini-api/docs/openai) uses generativelanguage.googleapis.com/v1beta/openai.
- [OpenAI chat](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create/) uses api.openai.com/v1.
- The [file transcription guide](https://developers.openai.com/api/docs/guides/speech-to-text/) describes legacy whisper-1 timestamp parameters. This adapter requests MP3, verbose JSON and both word and segment timestamps. The documented legacy sunset is February 26, 2027. Some accounts may lack access. The editor divides long audio into ten-minute MP3 requests. Each uncached chunk requires approval. Offsets restore project time. Check words across chunk boundaries manually. Successor model support and live testing remain open.

Remove a key using the same provider and base URL. Review History & Usage after uncertain responses. DeepSeek discovery and two short live checks succeeded on 2026-12-27. No project content was submitted.

Compatible credentials now have their own namespace. Check the HTTPS domain and re-enter the key if upgrading. Discovery is a model-list request. Approve translation once for all selected languages and batches of up to 24 lines. A fallback provider or different model needs its own approval. Approval ends when translation finishes, fails or is cancelled. Automatic retry is restricted to eligible discovery failures.

## 0.3 verification

Model selection stays account-specific. Discovery queries the [DeepSeek model list](https://api-docs.deepseek.com/api/list-models/), [OpenAI model list](https://developers.openai.com/api/reference/resources/models/methods/list/) or [Gemini compatibility endpoint](https://ai.google.dev/gemini-api/docs/openai). A custom service must support the same interface. Select a chat-capable model, since discovery can include other models. The authorized test selected deepseek-flash from the authenticated list after checking [the provider's model table](https://api-docs.deepseek.com/quick_start/pricing).

Natural, literal, emotional, poetic, educational and simple wording use distinct instructions. A response must keep each ID, source and language in order and provide one bounded translation. Only these fields survive validation. The ignored paid test requires fresh explicit permission for each run. It sends original short test text outside the UI, so the test usage appears in the provider account and is not recorded in application history.
