import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type JSX,
} from 'react';
import {
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Ellipsis,
  List,
  Pencil,
  Plus,
  RotateCw,
  Search,
  Settings,
  Share2,
  Unlink,
  X,
} from 'lucide-react';

import type {
  DesktopApi,
  McpApprovalDecision,
  McpApprovalRequest,
  McpExecutionEvent,
  McpRuntimeStatus,
  SessionEnvironment,
  SessionLaunchInput,
  SessionSummary,
  TerminalOutputEvent,
  ThemeState,
} from '../preload/preload-api.js';
import { ConfirmDialog } from './feedback/index.js';
import { errorMessageZh } from './i18n/zh-cn.js';
import { createMockDesktopApi } from './mock-api.js';
import { ApprovalCard } from './mcp/approval-card.js';
import { ExternalExecutionStatus } from './mcp/external-execution-status.js';
import { ShareDialog } from './mcp/share-dialog.js';
import { buildSessionLaunch } from './session-launch.js';
import { chooseInitialSessionId, isInteractiveSession } from './session-selection.js';
import { getSessionAvailability } from './session-status.js';
import { AllSessionsPopover, NewSessionModal } from './sessions/index.js';
import { SessionTabList } from './sessions/session-tab-list.js';
import { SettingsWorkspace, type SettingsCategoryId } from './settings/settings-workspace.js';
import { useUpdateState } from './settings/use-update-state.js';
import { applyThemeToDocument } from './theme/theme-palette.js';
import { prototypeTerminalMetrics } from './terminal/prototype-terminal.js';
import {
  TerminalView,
  type TerminalSearchCommand,
  type TerminalSearchResults,
} from './terminal/terminal-view.js';
import synapseTermLogoUrl from './assets/synapse-term-logo.svg';

let browserMockApi: DesktopApi | undefined;
const EMPTY_OUTPUT_EVENTS: readonly TerminalOutputEvent[] = [];
const MIN_FONT_SIZE = 10;
const MAX_FONT_SIZE = 26;

const DEFAULT_THEME_STATE: ThemeState = Object.freeze({
  mode: 'system',
  scheme: 'dark',
  customTheme: Object.freeze({
    enabled: false,
    background: '#09090b',
    foreground: '#fafafa',
    accent: '#fafafa',
  }),
});

function getApi(): DesktopApi {
  if (window.synapseTerm !== undefined) return window.synapseTerm;
  browserMockApi ??= createMockDesktopApi();
  return browserMockApi;
}

type ViewMode = 'workspace' | 'settings';

interface RenameState {
  sessionId: string;
  value: string;
}

interface ContextMenuState {
  sessionId: string;
  x: number;
  y: number;
}

interface ShareDialogState {
  sessionId: string;
  terminalType: string;
  title: string;
  mcpStatus: McpRuntimeStatus;
}

type CloseRangeDirection = 'left' | 'right';

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.classList.contains('xterm-helper-textarea')) return false;
  return (
    target.tagName === 'INPUT' ||
    target.tagName === 'TEXTAREA' ||
    target.tagName === 'SELECT' ||
    target.isContentEditable
  );
}

export function App(): JSX.Element {
  const api = useMemo(getApi, []);
  const { state: updateState } = useUpdateState(api.updates);
  const isMac =
    api.platform === 'darwin' ||
    (api.platform === undefined &&
      typeof navigator !== 'undefined' &&
      /Mac/i.test(navigator.platform));
  const desktopPlatform = isMac ? 'darwin' : api.platform === 'win32' ? 'win32' : undefined;
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [activeSessionId, setActiveSessionId] = useState('');
  const [environment, setEnvironment] = useState<SessionEnvironment>({ home: '', shells: [] });
  const [view, setView] = useState<ViewMode>('workspace');
  const [settingsCategory, setSettingsCategory] = useState<SettingsCategoryId>('appearance');
  const [isNewSessionOpen, setIsNewSessionOpen] = useState(false);
  const [isAllSessionsOpen, setIsAllSessionsOpen] = useState(false);
  const [sessionSearch, setSessionSearch] = useState('');
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [terminalSearch, setTerminalSearch] = useState('');
  const [searchCommand, setSearchCommand] = useState<TerminalSearchCommand | undefined>();
  const [searchResults, setSearchResults] = useState<TerminalSearchResults>({
    resultIndex: -1,
    resultCount: 0,
  });
  const [fontSize, setFontSize] = useState<number>(prototypeTerminalMetrics.fontSize);
  const [focusSignal, setFocusSignal] = useState(0);
  const [renameState, setRenameState] = useState<RenameState | undefined>();
  const [contextMenu, setContextMenu] = useState<ContextMenuState | undefined>();
  const [confirmClose, setConfirmClose] = useState<SessionSummary | undefined>();
  const [confirmCloseAll, setConfirmCloseAll] = useState(false);
  const [confirmCloseRange, setConfirmCloseRange] = useState<
    { sessionId: string; direction: CloseRangeDirection } | undefined
  >();
  const [approvalRequest, setApprovalRequest] = useState<McpApprovalRequest | undefined>();
  const [executions, setExecutions] = useState(new Map<string, McpExecutionEvent>());
  const [sharedSessionIds, setSharedSessionIds] = useState<Set<string>>(() => new Set());
  const [shareDialog, setShareDialog] = useState<ShareDialogState | undefined>();
  const [busy, setBusy] = useState(false);
  const [runtimeError, setRuntimeError] = useState<string>();
  const [themeState, setThemeState] = useState<ThemeState | undefined>(undefined);
  const terminalSearchInputRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const outputHistoryRef = useRef(new Map<string, TerminalOutputEvent[]>());

  const requestTerminalFocus = useCallback((): void => {
    setFocusSignal((count) => count + 1);
  }, []);

  const selectSession = useCallback(
    (sessionId: string, options?: { focusTerminal?: boolean }): void => {
      setActiveSessionId(sessionId);
      if (options?.focusTerminal !== false) requestTerminalFocus();
    },
    [requestTerminalFocus],
  );

  const closeTransientOverlays = useCallback((): void => {
    setIsAllSessionsOpen(false);
    setContextMenu(undefined);
  }, []);

  const refreshSharedSessions = useCallback(async (): Promise<void> => {
    try {
      const shared = await api.mcp.listSharedSessions();
      setSharedSessionIds(new Set(shared.map((item) => item.id)));
    } catch {
      // Non-fatal in mock/startup races.
    }
  }, [api]);

  const refreshSessions = useCallback(async (): Promise<void> => {
    try {
      setSessions(await api.sessions.list());
    } catch (error) {
      setRuntimeError(errorMessageZh(error));
    }
  }, [api]);

  useEffect(() => {
    void refreshSessions();
    void refreshSharedSessions();
    void api.sessions
      .environment()
      .then(setEnvironment)
      .catch((error: unknown) => setRuntimeError(errorMessageZh(error)));
    void api.mcp
      .getPendingApproval()
      .then((pending) => {
        if (pending !== undefined) setApprovalRequest((current) => current ?? pending);
      })
      .catch(() => undefined);
  }, [api, refreshSessions, refreshSharedSessions]);

  useEffect(
    () =>
      api.sessions.onChanged((session) => {
        setSessions((current) => {
          const index = current.findIndex((item) => item.id === session.id);
          if (index < 0) return [...current, session];
          const next = [...current];
          next[index] = session;
          return next;
        });
        if (!isInteractiveSession(session)) void refreshSharedSessions();
      }),
    [api, refreshSharedSessions],
  );

  useEffect(
    () =>
      api.mcp.onApprovalClosed(({ id }) => {
        setApprovalRequest((current) => (current?.id === id ? undefined : current));
      }),
    [api],
  );

  useEffect(
    () =>
      api.mcp.onApproval((request) => {
        setApprovalRequest(request);
      }),
    [api],
  );

  useEffect(
    () =>
      api.mcp.onExecution((event) => {
        setExecutions((current) => {
          const next = new Map(current);
          if (event.phase === 'finished') next.delete(event.sessionId);
          else next.set(event.sessionId, event);
          return next;
        });
      }),
    [api],
  );

  useEffect(() => {
    if (sessions.some((session) => session.id === activeSessionId)) return;
    setActiveSessionId(chooseInitialSessionId(sessions, activeSessionId));
  }, [sessions, activeSessionId]);

  const activeSession = sessions.find((session) => session.id === activeSessionId) ?? sessions[0];
  const activeExecution =
    activeSession === undefined ? undefined : executions.get(activeSession.id);

  const openSearch = useCallback((): void => {
    if (sessions.length === 0) return;
    closeTransientOverlays();
    setIsSearchOpen(true);
    window.requestAnimationFrame(() => {
      terminalSearchInputRef.current?.focus();
      terminalSearchInputRef.current?.select();
    });
  }, [closeTransientOverlays, sessions.length]);

  const closeSearch = useCallback((): void => {
    setIsSearchOpen(false);
    setTerminalSearch('');
    setSearchResults({ resultIndex: -1, resultCount: 0 });
    requestTerminalFocus();
  }, [requestTerminalFocus]);

  const triggerSearchStep = useCallback((direction: 'next' | 'prev'): void => {
    setSearchCommand((current) => ({ id: (current?.id ?? 0) + 1, direction }));
  }, []);

  const openSettings = useCallback(
    (category?: SettingsCategoryId): void => {
      closeTransientOverlays();
      if (category !== undefined) setSettingsCategory(category);
      setView('settings');
    },
    [closeTransientOverlays],
  );

  const openNewSessionModal = useCallback((): void => {
    closeTransientOverlays();
    setIsNewSessionOpen(true);
  }, [closeTransientOverlays]);

  const hasBlockingModal =
    isNewSessionOpen ||
    renameState !== undefined ||
    confirmClose !== undefined ||
    confirmCloseAll ||
    confirmCloseRange !== undefined ||
    shareDialog !== undefined ||
    approvalRequest !== undefined ||
    runtimeError !== undefined;

  useEffect(() => {
    const handleGlobalShortcuts = (event: KeyboardEvent): void => {
      const mod = isMac ? event.metaKey : event.ctrlKey;
      const key = event.key.toLowerCase();

      if (mod && key === ',' && !hasBlockingModal) {
        event.preventDefault();
        if (view === 'settings') {
          setView('workspace');
          requestTerminalFocus();
        } else {
          openSettings();
        }
        return;
      }

      if (view !== 'workspace') return;

      if ((event.ctrlKey || event.metaKey) && key === 'f' && !hasBlockingModal) {
        event.preventDefault();
        openSearch();
        return;
      }

      if (event.key === 'Escape') {
        if (isSearchOpen) {
          event.preventDefault();
          closeSearch();
          return;
        }
        if (document.activeElement?.closest('[role="menu"], .session-all-popover')) {
          document
            .querySelector<HTMLButtonElement>('[role="tab"][aria-selected="true"]')
            ?.focus({ preventScroll: true });
        }
        setContextMenu(undefined);
        setRenameState(undefined);
        setIsAllSessionsOpen(false);
        return;
      }

      if (hasBlockingModal || isEditableElement(event.target)) return;

      if (mod && key === 't' && !event.shiftKey && !event.altKey) {
        event.preventDefault();
        openNewSessionModal();
        return;
      }

      if (mod && key === 'w' && !event.shiftKey && !event.altKey && activeSession !== undefined) {
        event.preventDefault();
        closeTransientOverlays();
        setConfirmClose(activeSession);
        return;
      }

      if (event.ctrlKey && event.key === 'Tab' && sessions.length > 1) {
        event.preventDefault();
        const currentIndex = sessions.findIndex((item) => item.id === activeSession?.id);
        const delta = event.shiftKey ? -1 : 1;
        const nextIndex = (currentIndex + delta + sessions.length) % sessions.length;
        const next = sessions[nextIndex];
        if (next !== undefined) selectSession(next.id);
        return;
      }

      if (mod && !event.shiftKey && !event.altKey && event.key >= '1' && event.key <= '9') {
        const index = Number(event.key) - 1;
        const target = sessions[index];
        if (target !== undefined) {
          event.preventDefault();
          selectSession(target.id);
        }
        return;
      }

      if (mod && (event.key === '=' || event.key === '+')) {
        event.preventDefault();
        setFontSize((current) => Math.min(MAX_FONT_SIZE, current + 1));
        return;
      }

      if (mod && event.key === '-') {
        event.preventDefault();
        setFontSize((current) => Math.max(MIN_FONT_SIZE, current - 1));
        return;
      }

      if (mod && event.key === '0') {
        event.preventDefault();
        setFontSize(prototypeTerminalMetrics.fontSize);
      }
    };
    window.addEventListener('keydown', handleGlobalShortcuts, true);
    return () => window.removeEventListener('keydown', handleGlobalShortcuts, true);
  }, [
    activeSession,
    closeSearch,
    closeTransientOverlays,
    hasBlockingModal,
    isMac,
    isSearchOpen,
    openNewSessionModal,
    openSearch,
    openSettings,
    requestTerminalFocus,
    selectSession,
    sessions,
    view,
  ]);

  useLayoutEffect(() => {
    const menu = menuRef.current;
    if (!menu || !contextMenu) return;
    menu.style.left = `${Math.max(8, Math.min(contextMenu.x, window.innerWidth - menu.offsetWidth - 8))}px`;
    menu.style.top = `${Math.max(8, Math.min(contextMenu.y, window.innerHeight - menu.offsetHeight - 8))}px`;
    menu.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus({ preventScroll: true });
  }, [contextMenu]);

  useEffect(
    () =>
      api.terminal.onOutput((event) => {
        const list = outputHistoryRef.current.get(event.sessionId) ?? [];
        if (list.length >= 4096) list.shift();
        list.push(event);
        outputHistoryRef.current.set(event.sessionId, list);
      }),
    [api],
  );

  useEffect(() => {
    void api.theme
      .getState()
      .then(setThemeState)
      .catch(() => undefined);
    return api.theme.onChanged(setThemeState);
  }, [api]);

  useEffect(() => {
    if (themeState === undefined) return;
    applyThemeToDocument(themeState);
  }, [themeState]);

  const createSession = useCallback(
    async (
      title: string,
      shellKind: SessionEnvironment['shells'][number]['kind'],
    ): Promise<void> => {
      const shell = environment.shells.find((candidate) => candidate.kind === shellKind);
      if (shell === undefined) throw new Error('未找到所选 Shell');
      const launch: SessionLaunchInput = buildSessionLaunch(
        title,
        environment.home,
        shell,
        sessions,
      );
      const created = await api.sessions.create(launch);
      setActiveSessionId(created.id);
      setIsNewSessionOpen(false);
      requestTerminalFocus();
    },
    [api, environment, requestTerminalFocus, sessions],
  );

  const restartSession = useCallback(
    async (session: SessionSummary): Promise<void> => {
      const availableShells = environment.shells.filter((shell) => shell.available);
      const matched =
        availableShells.find((shell) => shell.label === session.terminalType) ?? availableShells[0];
      if (matched === undefined || !environment.home) {
        setRuntimeError('未找到可用的本地 Shell，无法重新启动。');
        return;
      }
      setBusy(true);
      try {
        const remaining = sessions.filter((candidate) => candidate.id !== session.id);
        const launch = buildSessionLaunch(session.title, environment.home, matched, remaining);
        const created = await api.sessions.create(launch);
        await api.sessions.close(session.id).catch(() => undefined);
        outputHistoryRef.current.delete(session.id);
        setSessions((current) => [
          ...current.filter(
            (candidate) => candidate.id !== session.id && candidate.id !== created.id,
          ),
          created,
        ]);
        setActiveSessionId(created.id);
        requestTerminalFocus();
      } catch (error) {
        setRuntimeError(errorMessageZh(error));
      } finally {
        setBusy(false);
      }
    },
    [api, environment, requestTerminalFocus, sessions],
  );

  const submitRename = useCallback(async (): Promise<void> => {
    if (renameState === undefined) return;
    setBusy(true);
    try {
      await api.sessions.rename(renameState.sessionId, renameState.value);
      setRenameState(undefined);
      requestTerminalFocus();
    } catch (error) {
      setRuntimeError(errorMessageZh(error));
    } finally {
      setBusy(false);
    }
  }, [api, renameState, requestTerminalFocus]);

  const closeSession = useCallback(
    async (sessionId: string): Promise<void> => {
      setConfirmClose(undefined);
      try {
        const closed = await api.sessions.close(sessionId);
        if (!closed) return;
        outputHistoryRef.current.delete(sessionId);
        setSessions((current) => current.filter((session) => session.id !== sessionId));
        setSharedSessionIds((current) => {
          if (!current.has(sessionId)) return current;
          const next = new Set(current);
          next.delete(sessionId);
          return next;
        });
        if (activeSessionId === sessionId) setActiveSessionId('');
      } catch (error) {
        setRuntimeError(errorMessageZh(error));
      }
    },
    [api, activeSessionId],
  );

  const closeAllSessions = useCallback(async (): Promise<void> => {
    setConfirmCloseAll(false);
    const ids = sessions.map((session) => session.id);
    try {
      await Promise.all(ids.map((id) => api.sessions.close(id)));
      outputHistoryRef.current.clear();
      setSessions([]);
      setSharedSessionIds(new Set());
      setActiveSessionId('');
    } catch (error) {
      setRuntimeError(errorMessageZh(error));
    }
  }, [api, sessions]);

  const closeRangeSessions = useCallback(async (): Promise<void> => {
    if (confirmCloseRange === undefined) return;
    const { sessionId, direction } = confirmCloseRange;
    setConfirmCloseRange(undefined);
    const index = sessions.findIndex((session) => session.id === sessionId);
    if (index < 0) return;
    const targetIds = sessions
      .filter((_, itemIndex) => (direction === 'left' ? itemIndex < index : itemIndex > index))
      .map((session) => session.id);
    if (targetIds.length === 0) return;
    try {
      await Promise.all(targetIds.map((id) => api.sessions.close(id)));
      const targetSet = new Set(targetIds);
      for (const id of targetIds) outputHistoryRef.current.delete(id);
      setSessions((current) => current.filter((session) => !targetSet.has(session.id)));
      setSharedSessionIds((current) => {
        const next = new Set(current);
        for (const id of targetIds) next.delete(id);
        return next;
      });
      if (targetSet.has(activeSessionId)) setActiveSessionId('');
    } catch (error) {
      setRuntimeError(errorMessageZh(error));
    }
  }, [api, sessions, confirmCloseRange, activeSessionId]);

  const openRenameFromContextMenu = (): void => {
    if (contextMenu === undefined) return;
    const session = sessions.find((candidate) => candidate.id === contextMenu.sessionId);
    if (session !== undefined) setRenameState({ sessionId: session.id, value: session.title });
    setContextMenu(undefined);
  };

  const openSessionMenu = (sessionId: string, x: number, y: number): void => {
    setIsAllSessionsOpen(false);
    setContextMenu({ sessionId, x, y });
  };

  const shareFromContextMenu = async (): Promise<void> => {
    if (contextMenu === undefined) return;
    const sessionId = contextMenu.sessionId;
    const session = sessions.find((candidate) => candidate.id === sessionId);
    setContextMenu(undefined);
    if (session === undefined) return;
    try {
      const shared = await api.mcp.shareSession(sessionId);
      setSharedSessionIds(new Set(shared.map((item) => item.id)));
      const mcpStatus = await api.mcp.getStatus();
      setShareDialog({
        sessionId,
        terminalType: session.terminalType,
        title: session.title,
        mcpStatus,
      });
    } catch (error) {
      setRuntimeError(errorMessageZh(error));
    }
  };

  const unshareSessionById = async (sessionId: string): Promise<void> => {
    setContextMenu(undefined);
    try {
      const shared = await api.mcp.unshareSession(sessionId);
      setSharedSessionIds(new Set(shared.map((item) => item.id)));
      setShareDialog((current) => (current?.sessionId === sessionId ? undefined : current));
    } catch (error) {
      setRuntimeError(errorMessageZh(error));
    }
  };

  const decideApproval = async (decision: McpApprovalDecision): Promise<void> => {
    if (approvalRequest === undefined) return;
    try {
      await api.mcp.decideApproval(approvalRequest.id, decision);
    } finally {
      setApprovalRequest(undefined);
      requestTerminalFocus();
    }
  };

  const closeCurrentFromContextMenu = (): void => {
    if (contextMenu === undefined) return;
    const session = sessions.find((candidate) => candidate.id === contextMenu.sessionId);
    setContextMenu(undefined);
    if (session !== undefined) setConfirmClose(session);
  };

  const closeRangeFromContextMenu = (direction: CloseRangeDirection): void => {
    if (contextMenu === undefined) return;
    const { sessionId } = contextMenu;
    setContextMenu(undefined);
    setConfirmCloseRange({ sessionId, direction });
  };

  const contextMenuIndex =
    contextMenu === undefined
      ? -1
      : sessions.findIndex((session) => session.id === contextMenu.sessionId);
  const contextMenuCanCloseLeft = contextMenuIndex > 0;
  const contextMenuCanCloseRight = contextMenuIndex >= 0 && contextMenuIndex < sessions.length - 1;
  const contextMenuIsShared =
    contextMenu !== undefined && sharedSessionIds.has(contextMenu.sessionId);
  const hasUpdate = Boolean(updateState?.candidate);
  const activeAvailability =
    activeSession === undefined ? undefined : getSessionAvailability(activeSession);

  return (
    <div
      className="prototype-shell relative flex h-screen flex-col overflow-hidden bg-background font-sans text-foreground"
      data-desktop-platform={desktopPlatform}
    >
      <div
        className="prototype-workspace-view flex min-h-0 flex-1 flex-col"
        hidden={view !== 'workspace'}
      >
        <header className="prototype-header flex h-12 shrink-0 items-center justify-between border-b border-border bg-background px-3">
          <div className="prototype-brand flex shrink-0 items-center gap-2 border-r border-border pr-3">
            <img
              alt="Synapse Term logo"
              className="h-6 w-6"
              height={24}
              src={synapseTermLogoUrl}
              width={24}
            />
            <span className="prototype-brand-name text-[13px] font-semibold text-foreground">
              Synapse Term
            </span>
          </div>

          <div
            className={`session-tab-strip relative z-50 flex min-w-0 flex-1 items-center ${sessions.length === 0 ? 'is-empty' : ''}`}
          >
            <SessionTabList
              activeSessionId={activeSessionId}
              isExecuting={(sessionId) => executions.has(sessionId)}
              isShared={(sessionId) => sharedSessionIds.has(sessionId)}
              onClose={setConfirmClose}
              onOpenMenu={openSessionMenu}
              onRename={(session) =>
                setRenameState({ sessionId: session.id, value: session.title })
              }
              onSelect={selectSession}
              sessions={sessions}
            />
            <div className="session-tab-tools flex shrink-0 items-center" role="group">
              <button
                aria-label="新建终端会话"
                className="session-tab-tool"
                onClick={openNewSessionModal}
                title="新建终端会话 (Ctrl+T)"
                type="button"
              >
                <Plus size={16} />
              </button>
              <button
                aria-expanded={isAllSessionsOpen}
                aria-label="全部会话"
                className="session-tab-tool session-tab-tool-wide"
                onClick={() => {
                  setContextMenu(undefined);
                  setSessionSearch('');
                  setIsAllSessionsOpen((open) => !open);
                }}
                title="全部会话"
                type="button"
              >
                <List aria-hidden="true" size={15} />
                <span className="session-all-label">全部会话</span>
                {sessions.length > 0 && <span className="session-count">{sessions.length}</span>}
                <ChevronDown aria-hidden="true" size={14} />
              </button>
              <button
                aria-label="当前会话操作"
                aria-haspopup="menu"
                aria-expanded={contextMenu !== undefined}
                className="session-tab-tool"
                disabled={activeSession === undefined}
                onClick={(event) => {
                  if (!activeSession) return;
                  if (contextMenu) {
                    setContextMenu(undefined);
                    return;
                  }
                  const rect = event.currentTarget.getBoundingClientRect();
                  openSessionMenu(activeSession.id, rect.left, rect.bottom + 6);
                }}
                title="当前会话操作"
                type="button"
              >
                <Ellipsis aria-hidden="true" size={17} />
              </button>
            </div>

            {contextMenu !== undefined && (
              <div
                aria-label="会话操作菜单"
                className="session-context-menu"
                ref={menuRef}
                role="menu"
                onKeyDown={(event) => {
                  const items = [
                    ...event.currentTarget.querySelectorAll<HTMLButtonElement>(
                      '[role="menuitem"]:not(:disabled)',
                    ),
                  ];
                  const index = items.findIndex((item) => item === document.activeElement);
                  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                    event.preventDefault();
                    items[
                      (index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length
                    ]?.focus();
                  }
                }}
                style={{ left: contextMenu.x, top: contextMenu.y }}
              >
                <button onClick={openRenameFromContextMenu} role="menuitem" type="button">
                  <Pencil size={14} /> 重命名
                </button>
                <button onClick={() => void shareFromContextMenu()} role="menuitem" type="button">
                  <Share2 size={14} /> {contextMenuIsShared ? '查看共享信息' : '共享到 MCP'}
                </button>
                {contextMenuIsShared && (
                  <button
                    onClick={() => void unshareSessionById(contextMenu.sessionId)}
                    role="menuitem"
                    type="button"
                  >
                    <Unlink size={14} /> 取消共享
                  </button>
                )}
                <div className="session-menu-separator" />
                <button onClick={closeCurrentFromContextMenu} role="menuitem" type="button">
                  关闭当前
                </button>
                <button
                  disabled={!contextMenuCanCloseLeft}
                  onClick={() => closeRangeFromContextMenu('left')}
                  role="menuitem"
                  type="button"
                >
                  关闭左侧所有
                </button>
                <button
                  disabled={!contextMenuCanCloseRight}
                  onClick={() => closeRangeFromContextMenu('right')}
                  role="menuitem"
                  type="button"
                >
                  关闭右侧所有
                </button>
                <button
                  onClick={() => {
                    setContextMenu(undefined);
                    setConfirmCloseAll(true);
                  }}
                  role="menuitem"
                  type="button"
                >
                  关闭所有
                </button>
              </div>
            )}

            {isAllSessionsOpen && (
              <AllSessionsPopover
                activeSessionId={activeSessionId}
                isShared={(sessionId) => sharedSessionIds.has(sessionId)}
                onClose={(sessionId) => {
                  const session = sessions.find((candidate) => candidate.id === sessionId);
                  if (session !== undefined) {
                    setIsAllSessionsOpen(false);
                    setConfirmClose(session);
                  }
                }}
                onCloseAll={() => {
                  setIsAllSessionsOpen(false);
                  setConfirmCloseAll(true);
                }}
                onQueryChange={setSessionSearch}
                onSelect={(session) => {
                  selectSession(session.id);
                  setIsAllSessionsOpen(false);
                }}
                query={sessionSearch}
                sessions={sessions}
              />
            )}
          </div>

          <div className="prototype-header-divider" />

          <div className="prototype-global-actions relative z-50 flex shrink-0 items-center gap-3">
            <button
              aria-label="设置"
              className="prototype-settings-button relative flex h-8 w-8 items-center justify-center rounded border border-border text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
              onClick={() => openSettings()}
              title="设置"
              type="button"
            >
              <Settings size={16} />
              {hasUpdate && (
                <span role="img" aria-label="有可用更新" className="update-indicator" />
              )}
            </button>
          </div>
        </header>

        <main className="prototype-workspace relative flex min-w-0 flex-1 overflow-hidden">
          <div
            aria-label="活动终端"
            className="prototype-terminal relative z-10 flex min-w-0 flex-1 flex-col border-r border-border shadow-[inset_-10px_0_20px_rgba(0,0,0,0.2)]"
            id="active-terminal-panel"
            role="tabpanel"
            style={{ backgroundColor: 'var(--terminal-bg)' }}
          >
            {sessions.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-5 px-6 text-center">
                <img
                  alt="Synapse Term logo"
                  className="h-14 w-14"
                  height={56}
                  src={synapseTermLogoUrl}
                  width={56}
                />
                <div className="space-y-1">
                  <p className="text-sm font-medium text-foreground">暂无终端会话</p>
                  <p className="text-xs text-muted-foreground">
                    新终端将从当前用户主目录启动，在终端中自行完成跳转与认证。
                  </p>
                </div>
                <button
                  aria-label="快速新建终端会话"
                  className="flex items-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-sm transition-colors hover:bg-primary/90"
                  onClick={openNewSessionModal}
                  type="button"
                >
                  <Plus size={16} />
                  新建终端会话
                </button>
              </div>
            ) : (
              <>
                <div className="external-execution-slot">
                  {activeExecution !== undefined && activeSession !== undefined && (
                    <ExternalExecutionStatus
                      execution={activeExecution}
                      onInterrupt={() => void api.terminal.write(activeSession.id, '\x03')}
                    />
                  )}
                  {activeSession !== undefined &&
                    !isInteractiveSession(activeSession) &&
                    activeAvailability !== undefined && (
                      <aside
                        aria-label="会话终态提示"
                        className={`session-ended-banner is-${activeAvailability.tone}`}
                        data-testid="session-ended-banner"
                      >
                        <div className="session-ended-copy">
                          <AlertCircle aria-hidden="true" size={14} />
                          <span>
                            {activeAvailability.label}（{activeSession.title}
                            ），当前已停止接收输入。
                          </span>
                        </div>
                        <div className="session-ended-actions">
                          <button
                            className="session-ended-button is-primary"
                            disabled={busy}
                            onClick={() => void restartSession(activeSession)}
                            type="button"
                          >
                            <RotateCw aria-hidden="true" size={13} />
                            重新启动
                          </button>
                          <button
                            className="session-ended-button"
                            disabled={busy}
                            onClick={() => setConfirmClose(activeSession)}
                            type="button"
                          >
                            <X aria-hidden="true" size={13} />
                            关闭
                          </button>
                        </div>
                      </aside>
                    )}
                </div>
                <div className="prototype-terminal-content">
                  {sessions.map((session) => {
                    const isActive = view === 'workspace' && session.id === activeSession?.id;
                    return (
                      <div
                        key={session.id}
                        className="absolute inset-0"
                        style={{
                          visibility: session.id === activeSession?.id ? 'visible' : 'hidden',
                        }}
                      >
                        <TerminalView
                          active={isActive}
                          api={api}
                          focusSignal={focusSignal}
                          fontSize={fontSize}
                          initialEvents={
                            outputHistoryRef.current.get(session.id) ?? EMPTY_OUTPUT_EVENTS
                          }
                          onSearchResults={setSearchResults}
                          searchCommand={isActive ? searchCommand : undefined}
                          searchQuery={isActive && isSearchOpen ? terminalSearch : ''}
                          session={session}
                          themeState={themeState ?? DEFAULT_THEME_STATE}
                        />
                      </div>
                    );
                  })}
                  {isSearchOpen && (
                    <div className="terminal-search-bar" role="search">
                      <div className="terminal-search-control">
                        <Search aria-hidden="true" size={14} />
                        <input
                          aria-label="搜索终端输出"
                          onChange={(event) => setTerminalSearch(event.target.value)}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter') {
                              event.preventDefault();
                              triggerSearchStep(event.shiftKey ? 'prev' : 'next');
                            } else if (event.key === 'Escape') {
                              event.preventDefault();
                              closeSearch();
                            }
                          }}
                          placeholder="搜索终端输出"
                          ref={terminalSearchInputRef}
                          type="text"
                          value={terminalSearch}
                        />
                        {terminalSearch.length > 0 && (
                          <span aria-live="polite" className="terminal-search-count">
                            {searchResults.resultCount > 0
                              ? `${searchResults.resultIndex + 1}/${searchResults.resultCount}`
                              : '0/0'}
                          </span>
                        )}
                        <button
                          aria-label="上一匹配项"
                          className="terminal-search-action"
                          disabled={terminalSearch.length === 0}
                          onClick={() => triggerSearchStep('prev')}
                          title="上一匹配项 (Shift+Enter)"
                          type="button"
                        >
                          <ChevronUp aria-hidden="true" size={14} />
                        </button>
                        <button
                          aria-label="下一匹配项"
                          className="terminal-search-action"
                          disabled={terminalSearch.length === 0}
                          onClick={() => triggerSearchStep('next')}
                          title="下一匹配项 (Enter)"
                          type="button"
                        >
                          <ChevronDown aria-hidden="true" size={14} />
                        </button>
                        <button
                          aria-label="关闭搜索"
                          className="terminal-search-action"
                          onClick={closeSearch}
                          title="关闭搜索 (Esc)"
                          type="button"
                        >
                          <X aria-hidden="true" size={14} />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </main>

        {(isAllSessionsOpen || contextMenu !== undefined) && (
          <div
            className="fixed inset-0 z-40"
            onClick={() => {
              setIsAllSessionsOpen(false);
              setContextMenu(undefined);
            }}
          />
        )}
      </div>

      {view === 'settings' && (
        <SettingsWorkspace
          activeCategory={settingsCategory}
          api={api}
          hasUpdate={hasUpdate}
          onBack={() => {
            setView('workspace');
            requestTerminalFocus();
          }}
          onSelectCategory={setSettingsCategory}
          onSharedChanged={(shared) => setSharedSessionIds(new Set(shared.map((item) => item.id)))}
          themeScheme={themeState?.scheme}
        />
      )}

      {isNewSessionOpen && (
        <NewSessionModal
          environment={environment}
          onClose={() => {
            setIsNewSessionOpen(false);
            requestTerminalFocus();
          }}
          onCreate={(title, shellKind) => createSession(title, shellKind)}
          sessions={sessions}
        />
      )}

      {renameState !== undefined && (
        <div
          aria-label="重命名会话"
          aria-modal="true"
          className="session-rename-backdrop"
          role="dialog"
        >
          <section className="session-rename-dialog">
            <div className="session-rename-header">
              <div>
                <p className="session-rename-eyebrow">Session Alias</p>
                <h2>重命名会话</h2>
              </div>
              <button
                aria-label="关闭重命名"
                className="session-rename-close"
                onClick={() => {
                  setRenameState(undefined);
                  requestTerminalFocus();
                }}
                type="button"
              >
                <X size={15} />
              </button>
            </div>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void submitRename();
              }}
            >
              <label htmlFor="session-rename-input">名称</label>
              <input
                autoFocus
                id="session-rename-input"
                onChange={(event) =>
                  setRenameState((current) =>
                    current === undefined ? undefined : { ...current, value: event.target.value },
                  )
                }
                onKeyDown={(event) => {
                  if (event.key === 'Escape') {
                    setRenameState(undefined);
                    requestTerminalFocus();
                  }
                }}
                value={renameState.value}
              />
              <div className="session-rename-actions">
                <button
                  onClick={() => {
                    setRenameState(undefined);
                    requestTerminalFocus();
                  }}
                  type="button"
                >
                  取消
                </button>
                <button disabled={busy || renameState.value.trim().length === 0} type="submit">
                  {busy ? '保存中…' : '保存'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {confirmClose !== undefined && (
        <ConfirmDialog
          confirmLabel="关闭终端"
          danger
          description={`确定关闭「${confirmClose.title}」吗？关闭后该会话的 PTY 将被终止。`}
          onCancel={() => {
            setConfirmClose(undefined);
            requestTerminalFocus();
          }}
          onConfirm={() => void closeSession(confirmClose.id)}
          open
          title="关闭终端会话"
        />
      )}

      {confirmCloseAll && (
        <ConfirmDialog
          confirmLabel="全部关闭"
          danger
          description={`确定关闭全部 ${sessions.length} 个终端会话吗？关闭后所有 PTY 将被终止。`}
          onCancel={() => {
            setConfirmCloseAll(false);
            requestTerminalFocus();
          }}
          onConfirm={() => void closeAllSessions()}
          open
          title="关闭全部终端会话"
        />
      )}

      {confirmCloseRange !== undefined && (
        <ConfirmDialog
          confirmLabel="关闭所选"
          danger
          description={
            confirmCloseRange.direction === 'left'
              ? '确定关闭该标签左侧的所有终端会话吗？'
              : '确定关闭该标签右侧的所有终端会话吗？'
          }
          onCancel={() => {
            setConfirmCloseRange(undefined);
            requestTerminalFocus();
          }}
          onConfirm={() => void closeRangeSessions()}
          open
          title={confirmCloseRange.direction === 'left' ? '关闭左侧终端会话' : '关闭右侧终端会话'}
        />
      )}

      {shareDialog !== undefined && (
        <ShareDialog
          mcpStatus={shareDialog.mcpStatus}
          onClose={() => {
            setShareDialog(undefined);
            requestTerminalFocus();
          }}
          onOpenMcpSettings={() => {
            setShareDialog(undefined);
            openSettings('mcp');
          }}
          onUnshare={() => void unshareSessionById(shareDialog.sessionId)}
          sessionId={shareDialog.sessionId}
          terminalType={shareDialog.terminalType}
          title={shareDialog.title}
        />
      )}

      {approvalRequest !== undefined && (
        <ApprovalCard
          onDecide={(decision) => void decideApproval(decision)}
          request={approvalRequest}
          sessionTitle={sessions.find((s) => s.id === approvalRequest.sessionId)?.title}
        />
      )}

      {runtimeError !== undefined && (
        <div className="runtime-error-backdrop" role="presentation">
          <section
            aria-label="运行错误"
            aria-modal="true"
            className="runtime-error-dialog"
            role="alertdialog"
          >
            <div className="runtime-error-header">
              <div className="runtime-error-title">操作未完成</div>
              <button
                aria-label="关闭错误提示"
                className="runtime-error-close"
                onClick={() => setRuntimeError(undefined)}
                type="button"
              >
                <X size={16} />
              </button>
            </div>
            <div className="runtime-error-message" role="alert">
              {runtimeError}
            </div>
            <button
              className="runtime-error-confirm"
              onClick={() => setRuntimeError(undefined)}
              type="button"
            >
              知道了
            </button>
          </section>
        </div>
      )}
    </div>
  );
}
