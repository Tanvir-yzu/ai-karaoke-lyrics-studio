# Provider configuration

Open API Management. Choose a provider, enter the key and save. Test connection lists models when the account permits it. Choose or enter an exact chat model ID and save. No model is assumed current for your account. Select the same provider in Translation and choose target languages. Configure compatible HTTPS endpoints only when you control or trust the service.

The Rust gateway uses chat completions with bearer authentication. The request contains ordered source IDs and text, target and style. Results must be JSON arrays of id, text, language and translation. Exact validation can reject output from models that add commentary. Provider compatibility and cost depend on your account.

- [DeepSeek](https://api-docs.deepseek.com/) uses api.deepseek.com.
- [Gemini's compatibility interface](https://ai.google.dev/gemini-api/docs/openai) uses generativelanguage.googleapis.com/v1beta/openai.
- [OpenAI chat](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create/) uses api.openai.com/v1.
- The [file transcription guide](https://developers.openai.com/api/docs/guides/speech-to-text/) describes legacy whisper-1 timestamp parameters. This adapter requests MP3, verbose JSON and both word and segment timestamps. The documented legacy sunset is February 26, 2027. Some accounts may lack access. The editor divides long audio into ten-minute MP3 requests. Each uncached chunk requires approval. Offsets restore project time. Check words across chunk boundaries manually. Successor model support and live testing remain open.

Remove a key using the same provider and base URL. Review History & Usage after uncertain responses. No live provider credentials were used in development.

Compatible credentials now have their own namespace. Check the HTTPS domain and re-enter the key if upgrading. Discovery is a model-list request. Every paid fallback needs separate consent. Automatic retry is restricted to eligible discovery failures.
