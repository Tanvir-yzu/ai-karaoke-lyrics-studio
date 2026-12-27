# Cost and usage

History & Usage reads the latest 500 local events. Provider, model, operation, project, elapsed milliseconds, success and available provider usage accompany API requests. An absent usage field means unknown. The provider's invoice is authoritative. There are no local spending caps or price estimates.

Identical successful translation and audio requests can reuse the SQLite cache. A failed or uncertain paid request is never automatically retried. Inspect your provider account before retrying. Local model inference has no API charge. Download and compute costs are separate.