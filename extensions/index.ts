/**
 * OpenAI fast mode for pi.
 *
 * `/fast` and `--fast` toggle `service_tier=priority` for supported models.
 * This extension does not change the selected model, thinking level, tools, or prompts.
 *
 * `/fast` saves the on/off state as `openaiFast` in pi's global settings file,
 * `<agent dir>/settings.json`, and each session starts from that setting.
 * `--fast` turns fast mode on for one run without saving it.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { type ExtensionAPI, type ExtensionContext, getAgentDir } from "@earendil-works/pi-coding-agent";

const FAST_COMMAND = "fast";
const FAST_FLAG = "fast";
const FAST_SETTING = "openaiFast";
const FAST_COMMAND_ARGS = ["on", "off", "status"] as const;
const FAST_SERVICE_TIER = "priority";
// `openai/gpt-5.4-mini` has an official Fast-mode price and is API-key only: the
// ChatGPT (openai-codex) catalog exposes no priority tier for gpt-5.4-mini.
// The `openai-codex` entries follow pi 1.10.0's catalog for that provider,
// which no longer offers gpt-5.4 or gpt-5.5.
const SUPPORTED_MODEL_KEYS = [
	"openai/gpt-5.4",
	"openai/gpt-5.4-mini",
	"openai/gpt-5.5",
	"openai/gpt-5.6-sol",
	"openai/gpt-5.6-terra",
	"openai/gpt-5.6-luna",
	"openai/gpt-6-astra",
	"openai/gpt-6-sol",
	"openai/gpt-6-luna",
	"openai/gpt-6.1-sol",
	"openai/gpt-6.1-terra",
	"openai/gpt-6.2-astra",
	"openai/gpt-6.2-sol",
	"openai/gpt-6.3-astra",
	"openai-codex/gpt-5.6-sol",
	"openai-codex/gpt-5.6-terra",
	"openai-codex/gpt-5.6-luna",
	"openai-codex/gpt-6-astra",
	"openai-codex/gpt-6-sol",
	"openai-codex/gpt-6-luna",
	"openai-codex/gpt-6.1-sol",
	"openai-codex/gpt-6.1-terra",
	"openai-codex/gpt-6.2-astra",
	"openai-codex/gpt-6.2-sol",
	"openai-codex/gpt-6.3-astra",
] as const;
const SUPPORTED_MODELS: ReadonlySet<string> = new Set(SUPPORTED_MODEL_KEYS);

type FastPayload = {
	service_tier?: string;
	[key: string]: unknown;
};

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getSettingsPath(): string {
	return join(getAgentDir(), "settings.json");
}

function readFastSetting(pi: ExtensionAPI): boolean {
	const settings: Record<string, unknown> = { ...pi.getSettings() };
	return settings[FAST_SETTING] === true;
}

// Pi has no API for extensions to write settings. Pi itself re-reads the file before saving and
// overwrites only the fields it changed, so the key written here survives pi's own saves.
function writeFastSetting(active: boolean): void {
	const settingsPath = getSettingsPath();
	try {
		const raw = existsSync(settingsPath) ? readFileSync(settingsPath, "utf-8").replace(/^\uFEFF/, "") : "";
		const settings = raw.trim() === "" ? {} : (JSON.parse(raw) as unknown);
		if (!isRecord(settings)) {
			throw new Error("settings file is not a JSON object");
		}
		if (active) {
			settings[FAST_SETTING] = true;
		} else if (FAST_SETTING in settings) {
			delete settings[FAST_SETTING];
		} else {
			return;
		}
		mkdirSync(dirname(settingsPath), { recursive: true });
		writeFileSync(settingsPath, JSON.stringify(settings, null, 2), "utf-8");
	} catch (error) {
		const message = error instanceof Error ? error.message : String(error);
		console.warn(`[pi-openai-fast] Failed to write ${settingsPath}: ${message}`);
	}
}

function getCurrentModelKey(model: ExtensionContext["model"]): string | undefined {
	if (!model) {
		return undefined;
	}
	return `${model.provider}/${model.id}`;
}

function isFastSupportedModel(model: ExtensionContext["model"]): boolean {
	const key = getCurrentModelKey(model);
	return key !== undefined && SUPPORTED_MODELS.has(key);
}

function describeCurrentState(ctx: ExtensionContext, active: boolean): string {
	const model = getCurrentModelKey(ctx.model) ?? "none";
	if (!active) {
		return `Fast mode is off. Current model: ${model}.`;
	}
	if (!ctx.model) {
		return "Fast mode is on. No model is selected.";
	}
	if (isFastSupportedModel(ctx.model)) {
		return `Fast mode is on for ${model}.`;
	}
	return `Fast mode is on, but ${model} does not support it.`;
}

function applyFastServiceTier(payload: unknown): unknown {
	if (!isRecord(payload)) {
		return payload;
	}

	const nextPayload: FastPayload = { ...payload };
	nextPayload.service_tier = FAST_SERVICE_TIER;
	return nextPayload;
}

export default function piOpenAIFast(pi: ExtensionAPI): void {
	let active = false;

	function enableFastMode(ctx: ExtensionContext): void {
		if (active) {
			ctx.ui.notify("Fast mode is already on.", "info");
			return;
		}
		active = true;
		writeFastSetting(true);
		ctx.ui.notify(describeCurrentState(ctx, active), "info");
	}

	function disableFastMode(ctx: ExtensionContext): void {
		if (!active) {
			ctx.ui.notify("Fast mode is already off.", "info");
			return;
		}
		active = false;
		writeFastSetting(false);
		ctx.ui.notify("Fast mode disabled.", "info");
	}

	pi.registerFlag(FAST_FLAG, {
		description: "Start with OpenAI fast mode enabled",
		type: "boolean",
		default: false,
	});

	pi.registerCommand(FAST_COMMAND, {
		description: "Toggle fast mode (priority service tier for supported models)",
		getArgumentCompletions: (prefix) => {
			const items = FAST_COMMAND_ARGS.filter((value) => value.startsWith(prefix)).map((value) => ({
				value,
				label: value,
			}));
			return items.length > 0 ? items : null;
		},
		handler: async (args, ctx) => {
			const command = args.trim().toLowerCase();

			switch (command) {
				case "":
					if (active) {
						disableFastMode(ctx);
					} else {
						enableFastMode(ctx);
					}
					return;
				case "on":
					enableFastMode(ctx);
					return;
				case "off":
					disableFastMode(ctx);
					return;
				case "status":
					ctx.ui.notify(describeCurrentState(ctx, active), "info");
					return;
				default:
					ctx.ui.notify("Usage: /fast [on|off|status]", "error");
			}
		},
	});

	pi.on("before_provider_request", (event, ctx) => {
		if (!active || !isFastSupportedModel(ctx.model)) {
			return;
		}
		return applyFastServiceTier(event.payload);
	});

	pi.on("session_start", async (_event, ctx) => {
		active = pi.getFlag(FAST_FLAG) === true || readFastSetting(pi);
		if (active) {
			ctx.ui.notify(describeCurrentState(ctx, active), "info");
		}
	});
}

export const _test = {
	FAST_FLAG,
	FAST_SETTING,
	SUPPORTED_MODEL_KEYS,
	getSettingsPath,
	isFastSupportedModel,
	describeCurrentState,
	applyFastServiceTier,
};
