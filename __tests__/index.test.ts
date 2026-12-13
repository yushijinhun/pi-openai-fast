import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type {
	BeforeProviderRequestEvent,
	ExtensionAPI,
	ExtensionCommandContext,
	ExtensionContext,
	RegisteredCommand,
} from "@earendil-works/pi-coding-agent";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import piOpenAIFast from "../extensions/index.js";

type RegisteredFlag = {
	description?: string;
	type: "boolean" | "string";
	default?: boolean | string;
};

type Handler = (event: unknown, ctx: ExtensionContext) => unknown;

type MockPi = {
	commands: Map<string, Omit<RegisteredCommand, "name">>;
	flags: Map<string, RegisteredFlag>;
	handlers: Map<string, Handler>;
	getFlag: ReturnType<typeof vi.fn>;
	getSettings: ReturnType<typeof vi.fn>;
	registerCommand: ReturnType<typeof vi.fn>;
	registerFlag: ReturnType<typeof vi.fn>;
	on: ReturnType<typeof vi.fn>;
};

let agentDir: string;
let settingsPath: string;

beforeEach(() => {
	agentDir = mkdtempSync(join(tmpdir(), "pi-openai-fast-"));
	settingsPath = join(agentDir, "settings.json");
	vi.stubEnv("PI_CODING_AGENT_DIR", agentDir);
});

afterEach(() => {
	vi.unstubAllEnvs();
	rmSync(agentDir, { recursive: true, force: true });
});

function createMockPi(options: { flag?: boolean; settings?: Record<string, unknown> } = {}): MockPi {
	const commands = new Map<string, Omit<RegisteredCommand, "name">>();
	const flags = new Map<string, RegisteredFlag>();
	const handlers = new Map<string, Handler>();

	return {
		commands,
		flags,
		handlers,
		getFlag: vi.fn((name: string) => (name === "fast" ? options.flag : undefined)),
		getSettings: vi.fn(() => structuredClone(options.settings ?? {})),
		registerCommand: vi.fn((name: string, command: Omit<RegisteredCommand, "name">) => {
			commands.set(name, command);
		}),
		registerFlag: vi.fn((name: string, flag: RegisteredFlag) => {
			flags.set(name, flag);
		}),
		on: vi.fn((event: string, handler: Handler) => {
			handlers.set(event, handler);
		}),
	};
}

function load(options?: { flag?: boolean; settings?: Record<string, unknown> }) {
	const mockPi = createMockPi(options);
	piOpenAIFast(mockPi as unknown as ExtensionAPI);
	const command = mockPi.commands.get("fast");
	const beforeProviderRequest = mockPi.handlers.get("before_provider_request");
	const sessionStart = mockPi.handlers.get("session_start");
	if (!command || !beforeProviderRequest || !sessionStart) {
		throw new Error("extension did not register its command and handlers");
	}
	return { mockPi, command, beforeProviderRequest, sessionStart };
}

function createMockContext(
	provider: string,
	id: string,
): { ctx: ExtensionCommandContext; notify: ReturnType<typeof vi.fn> } {
	const notify = vi.fn();
	const ctx = {
		hasUI: true,
		cwd: agentDir,
		model: { provider, id },
		ui: { notify },
	} as unknown as ExtensionCommandContext;
	return { ctx, notify };
}

function request(handler: Handler, ctx: ExtensionContext): unknown {
	return handler({ type: "before_provider_request", payload: { input: "hello" } } as BeforeProviderRequestEvent, ctx);
}

function readSettings(): Record<string, unknown> {
	return JSON.parse(readFileSync(settingsPath, "utf-8")) as Record<string, unknown>;
}

describe("pi-openai-fast", () => {
	it("registers the fast command and flag", () => {
		const { mockPi } = load();
		expect(mockPi.flags.get("fast")).toEqual({
			description: "Start with OpenAI fast mode enabled",
			type: "boolean",
			default: false,
		});
	});

	it("starts off and writes nothing when the setting is absent", async () => {
		const { sessionStart, beforeProviderRequest } = load();
		const { ctx, notify } = createMockContext("openai", "gpt-5.4");
		await sessionStart({ type: "session_start" }, ctx);

		expect(notify).not.toHaveBeenCalled();
		expect(request(beforeProviderRequest, ctx)).toBeUndefined();
		expect(existsSync(settingsPath)).toBe(false);
	});

	it("/fast on injects the priority tier and saves openaiFast without touching other settings", async () => {
		writeFileSync(settingsPath, JSON.stringify({ defaultModel: "gpt-6.2-sol", packages: ["npm:x"] }, null, 2));
		const { command, beforeProviderRequest } = load();
		const { ctx, notify } = createMockContext("openai", "gpt-5.4");
		await command.handler("on", ctx);

		expect(notify).toHaveBeenCalledWith("Fast mode is on for openai/gpt-5.4.", "info");
		expect(request(beforeProviderRequest, ctx)).toEqual({ input: "hello", service_tier: "priority" });
		expect(readSettings()).toEqual({ defaultModel: "gpt-6.2-sol", packages: ["npm:x"], openaiFast: true });
	});

	it("/fast off removes openaiFast and keeps other settings", async () => {
		writeFileSync(settingsPath, JSON.stringify({ defaultModel: "gpt-6.2-sol", openaiFast: true }, null, 2));
		const { command, sessionStart, beforeProviderRequest } = load({ settings: { openaiFast: true } });
		const { ctx, notify } = createMockContext("openai", "gpt-5.4");
		await sessionStart({ type: "session_start" }, ctx);
		await command.handler("off", ctx);

		expect(notify).toHaveBeenLastCalledWith("Fast mode disabled.", "info");
		expect(request(beforeProviderRequest, ctx)).toBeUndefined();
		expect(readSettings()).toEqual({ defaultModel: "gpt-6.2-sol" });
	});

	it("starts on when settings have openaiFast", async () => {
		const { sessionStart, beforeProviderRequest } = load({ settings: { openaiFast: true } });
		const { ctx, notify } = createMockContext("openai-codex", "gpt-6.2-sol");
		await sessionStart({ type: "session_start" }, ctx);

		expect(notify).toHaveBeenCalledWith("Fast mode is on for openai-codex/gpt-6.2-sol.", "info");
		expect(request(beforeProviderRequest, ctx)).toEqual({ input: "hello", service_tier: "priority" });
	});

	it("--fast turns fast mode on without saving it", async () => {
		const { sessionStart, beforeProviderRequest } = load({ flag: true });
		const { ctx, notify } = createMockContext("openai", "gpt-5.4");
		await sessionStart({ type: "session_start" }, ctx);

		expect(notify).toHaveBeenCalledWith("Fast mode is on for openai/gpt-5.4.", "info");
		expect(request(beforeProviderRequest, ctx)).toEqual({ input: "hello", service_tier: "priority" });
		expect(existsSync(settingsPath)).toBe(false);
	});

	it("keeps fast mode on but leaves requests unchanged on unsupported models", async () => {
		const { command, beforeProviderRequest } = load();
		const { ctx, notify } = createMockContext("anthropic", "claude-sonnet-4");
		await command.handler("on", ctx);

		expect(notify).toHaveBeenCalledWith("Fast mode is on, but anthropic/claude-sonnet-4 does not support it.", "info");
		expect(request(beforeProviderRequest, ctx)).toBeUndefined();
	});

	it("does not overwrite a settings file it cannot parse", async () => {
		writeFileSync(settingsPath, "{ not json");
		const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
		try {
			const { command } = load();
			const { ctx } = createMockContext("openai", "gpt-5.4");
			await command.handler("on", ctx);

			expect(readFileSync(settingsPath, "utf-8")).toBe("{ not json");
			expect(warn).toHaveBeenCalled();
		} finally {
			warn.mockRestore();
		}
	});
});
