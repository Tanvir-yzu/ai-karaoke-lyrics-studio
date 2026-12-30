# Usage and estimated cost

Open History & Usage. Filter by UTC day, UTC month or all events, provider and current project. Export the filtered CSV to inspect model, operation, status, elapsed time, submitted audio seconds and available input and output tokens. Empty values mean unknown. Formula prefixes are escaped in the CSV.

Set provider/model rates in USD per million input and output tokens or per audio minute. The local monthly warning and limit use known estimates across projects. Set zero to disable a threshold. The guard can reject work when known spending reaches the limit or a known estimate exceeds the remaining budget. Chat usage may only arrive after processing. Missing rates, unknown usage, disconnected calls, concurrent clients and account activity elsewhere can exceed this local limit. Provider billing is authoritative.

Identical successful requests may reuse local cache entries. One approval covers all planned lyric batches and selected languages for one translation run with the same provider, endpoint and model. Each uncached batch can incur a separate charge and gets its own budget check. Other cloud uploads still require individual consent. Inspect the provider account after uncertain responses before retrying. No paid requests were authorized in development.
