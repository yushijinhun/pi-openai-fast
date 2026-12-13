# pi-openai-fast

`/fast` toggle for pi that enables OpenAI priority service tier on supported models.

This extension does not change the model, thinking level, tools, or prompts. It only adds `service_tier=priority` to provider requests when fast mode is active and the current model is in the [supported model list](#supported-models).

Requires pi `0.99.0` or newer.

## Install

```bash
pi install git:github.com/yushijinhun/pi-openai-fast
```

Or try without installing:

```bash
pi -e git:github.com/yushijinhun/pi-openai-fast
```

## Usage

- `/fast` toggles fast mode on or off.
- `/fast on` explicitly enables fast mode.
- `/fast off` explicitly disables fast mode.
- `/fast status` reports the current fast-mode state.
- `--fast` turns fast mode on for that run without saving it.
- `/fast`, `/fast on`, and `/fast off` save the state in pi's `settings.json`, and new pi sessions start from it.
- Startup state comes from `settings.json`, not from resumed session history.

Example:

```bash
pi -e git:github.com/yushijinhun/pi-openai-fast --fast
```

## Settings

The state is stored as `openaiFast` in pi's global settings file, `<agent dir>/settings.json`. The agent directory is typically `~/.pi/agent` and follows `PI_CODING_AGENT_DIR` when that is set.

```json
{
  "openaiFast": true
}
```

`/fast on` sets the key and `/fast off` removes it. A missing key means fast mode is off. The extension writes nothing until you run `/fast`.

## Supported models

- `openai`: `gpt-5.4`, `gpt-5.4-mini`, `gpt-5.5`, `gpt-5.6-sol`, `gpt-5.6-terra`, `gpt-5.6-luna`, `gpt-6-astra`, `gpt-6-sol`, `gpt-6-luna`, `gpt-6.1-sol`, `gpt-6.1-terra`, `gpt-6.2-astra`, `gpt-6.2-sol`, `gpt-6.3-astra`
- `openai-codex`: `gpt-5.6-sol`, `gpt-5.6-terra`, `gpt-5.6-luna`, `gpt-6-astra`, `gpt-6-sol`, `gpt-6-luna`, `gpt-6.1-sol`, `gpt-6.1-terra`, `gpt-6.2-astra`, `gpt-6.2-sol`, `gpt-6.3-astra`

The list is `SUPPORTED_MODEL_KEYS` in `extensions/index.ts`. If fast mode is on and the current model is not in the list, requests are left unchanged until you switch back to a supported model.

## Notes

- On supported models, fast mode maps to OpenAI `service_tier=priority`.
- `openai/gpt-5.4-mini` is listed for the API-key provider only: OpenAI publishes Fast-mode pricing for it, but the ChatGPT (`openai-codex`) side offers no fast tier for gpt-5.4-mini. `gpt-5.4-nano`, `gpt-5.4-pro`, and `gpt-5.5-pro` have no published Fast-mode pricing and are left out.
- `gpt-6-astra` (pi 0.85.1) is listed for both providers: OpenAI publishes Fast-mode pricing for it (2x Standard, no latency SLA, not available with EU data residency), and the Codex catalog advertises a `priority` ("Fast", 2x speed) service tier for it.
- The `openai-codex` entries follow pi 1.10.0's catalog for that provider, which no longer offers `gpt-5.4` or `gpt-5.5`.

## Uninstall

```bash
pi remove git:github.com/yushijinhun/pi-openai-fast
```

## Credits

Forked from [`@benvargas/pi-openai-fast`](https://github.com/ben-vargas/pi-packages/tree/a40a794936db4b6484c02ad4ca0cc6e4da2594b4/packages/pi-openai-fast) by [Ben Vargas](https://github.com/ben-vargas).

## License

MIT
