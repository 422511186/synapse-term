import type {
  AppStatus,
  DesktopApi,
  GeneralSettings,
  McpApprovalDecision,
  McpApprovalRequest,
  McpExecutionEvent,
  McpRuntimeStatus,
  McpSettings,
  SessionEnvironment,
  SessionLaunchInput,
  SessionSummary,
  TerminalOutputEvent,
  ThemeState,
  SharedMcpSession,
} from '../preload/preload-api.js';
import { createMockUpdates } from './settings/mock-updates.js';

const mockShells: SessionEnvironment['shells'] = [
  {
    kind: 'zsh',
    label: 'Zsh',
    available: true,
    source: 'system',
    args: ['-l', '-i'],
    executable: '/bin/zsh',
  },
  {
    kind: 'bash',
    label: 'Bash',
    available: true,
    source: 'system',
    args: ['-l', '-i'],
    executable: '/bin/bash',
  },
];

export function createMockDesktopApi(): DesktopApi {
  let sessionSequence = 0;
  let outputSequence = 1;
  const sessions = new Map<string, SessionSummary>();
  const sessionListeners = new Set<(session: SessionSummary) => void>();
  const outputListeners = new Set<(event: TerminalOutputEvent) => void>();
  const scenarioParams =
    typeof globalThis.location === 'undefined'
      ? undefined
      : new URLSearchParams(globalThis.location.search);
  const approvalListeners = new Set<(request: McpApprovalRequest) => void>();
  const approvalClosedListeners = new Set<(closure: { id: string }) => void>();
  const executionListeners = new Set<(event: McpExecutionEvent) => void>();
  let mcpSettings: McpSettings = {
    enabled: false,
    approvalMode: scenarioParams?.get('mcpEnabled') === 'true' ? 'managed' : 'read_only',
    port: 4_739,
  };
  let generalSettings: GeneralSettings = {
    hideCompletionProbeEcho: true,
    themeMode: 'system',
    customTheme: {
      enabled: false,
      background: '#09090b',
      foreground: '#fafafa',
      accent: '#fafafa',
    },
  };
  const themeListeners = new Set<(state: ThemeState) => void>();
  const themeState = (): ThemeState => ({
    mode: generalSettings.themeMode,
    // The mock operating system is dark; only an explicit light mode switches scheme.
    scheme: generalSettings.themeMode === 'light' ? 'light' : 'dark',
    customTheme: generalSettings.customTheme,
  });
  const emitTheme = (): void => {
    const state = themeState();
    for (const listener of themeListeners) listener(state);
  };
  const sharedSessions = new Map<string, SharedMcpSession>();
  const inSessionGrants = new Set<string>();
  let approvalSequence = 0;
  let activeApproval: McpApprovalRequest | undefined;
  let installingUpdate = false;

  const grantKey = (sessionId: string, command: string): string => `${sessionId}\n${command}`;

  const emitApproval = (request: McpApprovalRequest): void => {
    for (const listener of approvalListeners) listener(request);
  };

  const requestedSessionCount = Number(scenarioParams?.get('sessions'));
  const requestedStaleSessionCount = Number(scenarioParams?.get('stale'));
  if (Number.isInteger(requestedSessionCount) && requestedSessionCount > 0) {
    for (let index = 1; index <= Math.min(requestedSessionCount, 20); index += 1) {
      const stale =
        Number.isInteger(requestedStaleSessionCount) && requestedStaleSessionCount >= index;
      const session: SessionSummary = {
        id: `session-${index}`,
        title: `session ${index}`,
        terminalType: 'Git Bash',
        pty: stale ? 'failed' : 'running',
      };
      sessions.set(session.id, session);
      sessionSequence = index;
    }
  }

  const emitSession = (session: SessionSummary): void => {
    for (const listener of sessionListeners) listener(session);
  };
  const emitOutput = (event: TerminalOutputEvent): void => {
    for (const listener of outputListeners) listener(event);
  };

  // A small ANSI 16-color sample so the "终端文字配色" editor has visible
  // feedback in the Mock renderer. Each character carries its color-slot
  // number (0-15) next to the name so users can map it to the settings rows.
  const standardSample = [
    '\x1b[30m0黑\x1b[0m',
    '\x1b[31m1红\x1b[0m',
    '\x1b[32m2绿\x1b[0m',
    '\x1b[33m3黄\x1b[0m',
    '\x1b[34m4蓝\x1b[0m',
    '\x1b[35m5品红\x1b[0m',
    '\x1b[36m6青\x1b[0m',
    '\x1b[37m7白\x1b[0m',
  ];
  const brightSample = [
    '\x1b[90m8亮黑\x1b[0m',
    '\x1b[91m9亮红\x1b[0m',
    '\x1b[92m10亮绿\x1b[0m',
    '\x1b[93m11亮黄\x1b[0m',
    '\x1b[94m12亮蓝\x1b[0m',
    '\x1b[95m13亮品红\x1b[0m',
    '\x1b[96m14亮青\x1b[0m',
    '\x1b[97m15亮白\x1b[0m',
  ];
  const terminalColorSample = `\r\n下面的 0-15 号颜色可在「外观 → 终端文字配色」中逐行修改，修改后此处的对应字会跟着变：\r\n  标准色  ${standardSample.join('  ')}\r\n  亮色    ${brightSample.join('  ')}\r\n`;

  if (typeof globalThis.window !== 'undefined') {
    Object.assign(globalThis.window, {
      __synapseMockMcpApproval: (command = 'deploy-production.sh') => {
        const sessionId = [...sessions.keys()][0] ?? 'session-1';
        if (inSessionGrants.has(grantKey(sessionId, command))) {
          approvalSequence += 1;
          for (const listener of executionListeners) {
            listener({
              sessionId,
              transactionId: `mock-transaction-${approvalSequence}`,
              command,
              source: 'MCP 外部客户端',
              phase: 'started',
            });
          }
          return '';
        }
        approvalSequence += 1;
        activeApproval = {
          id: `approval-${approvalSequence}`,
          sessionId,
          command,
          risk: 'unknown',
          reasons: [
            { code: 'unknown-executable', subject: command.trim().split(/\s+/)[0] ?? command },
          ],
          expiresAt: Date.now() + 60_000,
          pendingCount: 0,
        };
        emitApproval(activeApproval);
        return activeApproval.id;
      },
      __synapseMockMcpTimeout: () => {
        if (activeApproval === undefined) return false;
        const closure = { id: activeApproval.id };
        activeApproval = undefined;
        for (const listener of approvalClosedListeners) listener(closure);
        return true;
      },
    });
  }

  return {
    platform: 'browser-mock',
    updates: createMockUpdates(
      scenarioParams?.get('updates') ?? null,
      () =>
        [...sessions.values()]
          .filter((session) => session.pty === 'running')
          .map((session) => session.id),
      () => {
        installingUpdate = true;
        for (const session of sessions.values()) {
          session.pty = 'exited';
          emitSession(session);
        }
        sharedSessions.clear();
      },
    ),
    sessions: {
      list: async () => [...sessions.values()],
      environment: async (): Promise<SessionEnvironment> => ({
        home: '/home/mock',
        shells: mockShells,
      }),
      create: async (input: SessionLaunchInput) => {
        if (installingUpdate) throw new Error('应用正在更新');
        sessionSequence += 1;
        const session: SessionSummary = {
          id: `mock-session-${sessionSequence}`,
          title: input.title,
          terminalType: input.terminalType,
          pty: 'running',
        };
        sessions.set(session.id, session);
        const event: TerminalOutputEvent = {
          sessionId: session.id,
          sequence: outputSequence++,
          data: `\r\n[Synapse Term] ${session.title} 已就绪\r\n${terminalColorSample}`,
        };
        emitOutput(event);
        emitSession(session);
        return session;
      },
      rename: async (sessionId, alias) => {
        const current = sessions.get(sessionId);
        if (current === undefined) throw new Error('Session not found');
        const next = { ...current, title: alias };
        sessions.set(sessionId, next);
        emitSession(next);
        return next;
      },
      close: async (sessionId) => {
        return sessions.delete(sessionId);
      },
      onChanged: (listener) => {
        sessionListeners.add(listener);
        return () => sessionListeners.delete(listener);
      },
    },
    terminal: {
      write: async (sessionId, data) => {
        emitOutput({ sessionId, sequence: outputSequence++, data });
      },
      resize: async () => undefined,
      onOutput: (listener) => {
        outputListeners.add(listener);
        return () => outputListeners.delete(listener);
      },
    },
    app: {
      status: async (): Promise<AppStatus> => ({
        connected: true,
        version: 'mock',
        sessions: sessions.size,
      }),
    },
    general: {
      getSettings: async () => structuredClone(generalSettings),
      updateSettings: async (patch) => {
        generalSettings = {
          hideCompletionProbeEcho:
            typeof patch.hideCompletionProbeEcho === 'boolean'
              ? patch.hideCompletionProbeEcho
              : generalSettings.hideCompletionProbeEcho,
          themeMode: patch.themeMode ?? generalSettings.themeMode,
          customTheme: patch.customTheme ?? generalSettings.customTheme,
        };
        emitTheme();
        return structuredClone(generalSettings);
      },
    },
    theme: {
      getState: async () => themeState(),
      onChanged: (listener) => {
        themeListeners.add(listener);
        return () => themeListeners.delete(listener);
      },
    },
    mcp: {
      getSettings: async () => structuredClone(mcpSettings),
      updateSettings: async (patch) => {
        const token =
          patch.token === null
            ? undefined
            : (patch.token ?? mcpSettings.token ?? (patch.enabled ? 'mock-token' : undefined));
        mcpSettings = {
          enabled: patch.enabled ?? mcpSettings.enabled,
          approvalMode: patch.approvalMode ?? mcpSettings.approvalMode,
          port: patch.port ?? mcpSettings.port,
          ...(token === undefined ? {} : { token }),
        };
        return structuredClone(mcpSettings);
      },
      regenerateToken: async () => {
        mcpSettings = { ...mcpSettings, token: `mock-${Math.random().toString(36).slice(2)}` };
        return structuredClone(mcpSettings);
      },
      revokeToken: async () => {
        const { token: _token, ...settings } = mcpSettings;
        void _token;
        mcpSettings = settings;
        return structuredClone(mcpSettings);
      },
      getStatus: async (): Promise<McpRuntimeStatus> => ({
        running: mcpSettings.enabled && mcpSettings.token !== undefined,
        ...(mcpSettings.enabled
          ? {
              port: mcpSettings.port,
              connectionString: `http://127.0.0.1:${mcpSettings.port}/mcp`,
            }
          : {}),
      }),
      listSharedSessions: async () => [...sharedSessions.values()],
      shareSession: async (sessionId) => {
        const session = sessions.get(sessionId);
        if (session !== undefined && !sharedSessions.has(sessionId)) {
          sharedSessions.set(sessionId, {
            id: sessionId,
            title: session.title,
            sharedAt: new Date().toISOString(),
          });
        }
        return [...sharedSessions.values()];
      },
      unshareSession: async (sessionId) => {
        sharedSessions.delete(sessionId);
        return [...sharedSessions.values()];
      },
      getPendingApproval: async () =>
        activeApproval === undefined ? undefined : structuredClone(activeApproval),
      decideApproval: async (id, decision: McpApprovalDecision) => {
        if (activeApproval?.id !== id) throw new Error('Approval request not found');
        const request = activeApproval!;
        activeApproval = undefined;
        if (decision !== 'denied') {
          const event: McpExecutionEvent = {
            sessionId: request.sessionId,
            transactionId: `mock-transaction-${Date.now()}`,
            command: request.command,
            source: 'MCP 外部客户端',
            phase: 'started',
          };
          for (const listener of executionListeners) listener(event);
          if (decision === 'allow_session') {
            inSessionGrants.add(grantKey(request.sessionId, request.command));
          }
        }
        for (const listener of approvalClosedListeners) listener({ id });
      },
      onApproval: (listener) => {
        approvalListeners.add(listener);
        return () => approvalListeners.delete(listener);
      },
      onApprovalClosed: (listener) => {
        approvalClosedListeners.add(listener);
        return () => approvalClosedListeners.delete(listener);
      },
      onExecution: (listener) => {
        executionListeners.add(listener);
        return () => executionListeners.delete(listener);
      },
    },
  };
}
