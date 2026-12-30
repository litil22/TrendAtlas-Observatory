# TrendAtlas local AI highlights (standalone proof of concept)

Not integrated with the public dashboard. No API key collection, no model calls by default, and no periodic model calls. This sample reads an immutable USDA December 2026 WASDE extract only. It does **not** make that report live, establish real-time demand, retail inventory, shortages, or infer missing country coverage. The public TrendAtlas product remains key-free independently.

## Run locally

Node.js 22+ (tested 24.24.0); no packages or third-party UI assets. From this directory:

    node --test gateway.test.mjs
    node server.mjs

Open exactly http://127.0.0.1:8765/ on the same machine. Default mode shows the catalog but disables model interaction. This sample binds only IPv4 loopback, checks exact Host and same-origin POST, rejects cross-site fetch metadata, has no CORS headers and sets CSP. Do not publicly expose, proxy, share with other local users, or run on a shared computer. It is a private single-operator prototype, not a multi-user production service.

To enable, a personal adult operator in an eligible region must obtain their own credential directly from the chosen provider, review provider terms and billing, and confirm suitability. Never paste keys into this UI, chat, URL, repository, logs or client code. Use a restricted project and budget alerts/limits at the provider. In a private Bash shell:

    export TRENDATLAS_AI_ENABLED=1
    export TRENDATLAS_AI_OPERATOR_CONFIRMED=1
    export TRENDATLAS_AI_PROVIDER=openai
    read -rs -p 'Your OpenAI API key: ' OPENAI_API_KEY; echo
    export OPENAI_API_KEY
    node server.mjs

Alternatively set provider to gemini and replace the credential variable above with GEMINI_API_KEY; never set the other provider's key unnecessarily. Stop the process and run unset OPENAI_API_KEY GEMINI_API_KEY after use. Environment secrets are still accessible to trusted local processes/administrators; this is not a credential vault.

OpenAI keys: https://platform.openai.com/api-keys
Gemini keys: https://aistudio.google.com/app/apikey
OpenAI safety: https://help.openai.com/en/articles/5112595-best-practices-for-api-key-safety
Google safety: https://aistudio.google.com/docs/api-key#security
Google terms: https://aistudio.google.com/docs/terms
OpenAI usage policies: https://openai.com/policies/usage-policies/

ChatGPT subscriptions and API billing are separate: https://help.openai.com/en/articles/9039756-managing-billing-for-chatgpt-and-the-api-platform. A Plus subscription is not API credit. Check current provider model availability and prices before enabling. The sample fixes the selected provider/model server-side; no fallback or arbitrary user-provided model name. OpenAI gpt-6-luna documentation: https://developers.openai.com/api/docs/models/gpt-6-luna ; Gemini gemini-3.1-flash-lite pricing: https://aistudio.google.com/docs/pricing#gemini-3.1-flash-lite. Provider free tier availability, eligibility and limits vary; never assume requests are free. Google Gemini developer API terms require users 18+, supported regions, and professional/business developer use; paid services are required for API clients offered in the EEA, Switzerland or UK. Check current conditions for your use. Unpaid-service data may be used for improvement and reviewed; no personal/sensitive input is accepted. Paid-service and OpenAI retention/abuse-monitoring rules still apply even with store:false: https://developers.openai.com/api/docs/guides/your-data and https://aistudio.google.com/docs/terms. The local operator confirmation is not an age or geography verification service.

## Data and consent

Choose an existing country/commodity/marketing-year record and preview the exact six source values that will be sent. The browser receives a 120-second single-use nonce bound to that evidence. Only clicking confirm triggers one request; no background work or provider retries. A configured provider receives public USDA evidence and a fixed instruction, not the user's free-form text. The response can select 1–3 existing metric IDs and nothing else; the server renders exact original values/units/period and provenance. Invalid output or provider refusal fails closed. The selected IDs are model suggestions, not a new fact or estimate.

Local process limits: one active request, one attempt per minute, ten attempts per rolling day; failure counts. These limits reset on process restart and are not guaranteed monetary caps. A request may still bill if it times out. Max 15 seconds upstream timeout, 128 output tokens, 4 KiB evidence text, 64 KiB upstream response, no automatic retry or web search. Keep provider-side limits in place. No credential or raw model output logs. Do not share a screenshot containing private terminal environment data.

## Evidence

The pinned selected dataset is SHA-256 checked at startup. See ../../data/README.md for original source, rights and interpretation. The original CSV is not bundled. For exact reproduction use ../../tools/wasde. This snapshot has 78 country-year grain records; unlisted countries are unavailable, not zero. The server has no URL input, file upload or internet evidence fetch; updating the local dataset requires a reviewed new pinned source and code release.

## Verification limitations

Tests inject synthetic examples and mock provider transports only. No real credential, model call, provider billing, or live AI output was used/verified. Models and API contracts can evolve and the server fails closed on unexpected response structure. A future maintainer can explicitly run one private consented provider request after checking current official docs. Public hosting, shared use, authentication, persistent rate enforcement, telemetry and source updates are outside this prototype.

REST documentation:
- https://developers.openai.com/api/docs/guides/structured-outputs
- https://developers.openai.com/api/reference/overview/
- https://aistudio.google.com/docs/structured-output
- https://aistudio.google.com/docs/interactions-overview
- https://aistudio.google.com/api-reference/interactions-api/create-interaction
