import { join } from "node:path";
import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import { describe, expect, it, vi } from "vitest";
import { _test } from "../extensions/index.js";

function createContext(model: ExtensionContext["model"]): ExtensionContext {
	return {
		model,
	} as unknown as ExtensionContext;
}

function model(provider: string, id: string): ExtensionContext["model"] {
	return { provider, id } as ExtensionContext["model"];
}

describe("pi-openai-fast helpers", () => {
	it("recognizes supported fast models", () => {
		expect(_test.isFastSupportedModel(model("openai", "gpt-5.4"))).toBe(true);
		expect(_test.isFastSupportedModel(model("openai", "gpt-5.4-mini"))).toBe(true);
		expect(_test.isFastSupportedModel(model("openai", "gpt-6.3-astra"))).toBe(true);
		expect(_test.isFastSupportedModel(model("openai-codex", "gpt-6.2-sol"))).toBe(true);
		expect(_test.isFastSupportedModel(model("openai-codex", "gpt-5.4"))).toBe(false);
		expect(_test.isFastSupportedModel(model("openai-codex", "gpt-5.4-mini"))).toBe(false);
		expect(_test.isFastSupportedModel(model("anthropic", "claude-sonnet-4"))).toBe(false);
		expect(_test.isFastSupportedModel(undefined)).toBe(false);
	});

	it("uses the settings file in the agent dir", () => {
		try {
			vi.stubEnv("PI_CODING_AGENT_DIR", "/tmp/pi-openai-fast-agent");
			expect(_test.getSettingsPath()).toBe(join("/tmp/pi-openai-fast-agent", "settings.json"));
		} finally {
			vi.unstubAllEnvs();
		}
	});

	it("describes the current state and injects the priority service tier", () => {
		expect(_test.describeCurrentState(createContext(undefined), false)).toBe("Fast mode is off. Current model: none.");
		expect(_test.describeCurrentState(createContext(undefined), true)).toBe("Fast mode is on. No model is selected.");
		expect(_test.describeCurrentState(createContext(model("openai", "gpt-5.5")), true)).toBe(
			"Fast mode is on for openai/gpt-5.5.",
		);
		expect(_test.describeCurrentState(createContext(model("anthropic", "claude-sonnet-4")), true)).toBe(
			"Fast mode is on, but anthropic/claude-sonnet-4 does not support it.",
		);

		expect(_test.applyFastServiceTier({ model: "gpt-5.4" })).toEqual({
			model: "gpt-5.4",
			service_tier: "priority",
		});
		expect(_test.applyFastServiceTier("not-an-object")).toBe("not-an-object");
	});
});
