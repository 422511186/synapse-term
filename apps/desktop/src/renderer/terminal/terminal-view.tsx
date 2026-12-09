import { useEffect, useRef, type JSX } from 'react';
import { FitAddon } from '@xterm/addon-fit';
import { SearchAddon } from '@xterm/addon-search';
import { Terminal, type ILink, type ILinkProvider } from '@xterm/xterm';
import '@xterm/xterm/css/xterm.css';

import type { SessionSummary, TerminalOutputEvent, ThemeState } from '../../shared/contracts.js';
import { buildXtermTheme } from '../theme/theme-palette.js';
import { prototypeTerminalMetrics, prototypeTerminalOptions } from './prototype-terminal.js';
import { containsTerminalClearSequence } from './terminal-output-state.js';

export interface TerminalViewApi {
  terminal: {
    write(sessionId: string, data: string): Promise<void>;
    resize(sessionId: string, columns: number, rows: number): Promise<void>;
    onOutput(listener: (event: TerminalOutputEvent) => void): () => void;
  };
}

export interface TerminalSearchCommand {
  id: number;
  direction: 'next' | 'prev';
}

export interface TerminalSearchResults {
  resultIndex: number;
  resultCount: number;
}

const URL_PATTERN = /https?:\/\/[^\s"'<>`]+/g;

function trimTrailingUrlPunctuation(url: string): string {
  let end = url.length;
  while (end > 0) {
    const ch = url[end - 1];
    if (ch === '.' || ch === ',' || ch === ';' || ch === ':' || ch === '!' || ch === '?') {
      end -= 1;
      continue;
    }
    if (ch === ')' || ch === ']' || ch === '}') {
      const open = ch === ')' ? '(' : ch === ']' ? '[' : '{';
      const slice = url.slice(0, end);
      const opens = [...slice].filter((c) => c === open).length;
      const closes = [...slice].filter((c) => c === ch).length;
      if (closes > opens) {
        end -= 1;
        continue;
      }
    }
    break;
  }
  return url.slice(0, end);
}

function createWebLinkProvider(terminal: Terminal): ILinkProvider {
  return {
    provideLinks(bufferLineNumber, callback) {
      const line = terminal.buffer.active.getLine(bufferLineNumber - 1);
      if (!line) {
        callback(undefined);
        return;
      }
      const text = line.translateToString(true);
      const links: ILink[] = [];
      URL_PATTERN.lastIndex = 0;
      let match: RegExpExecArray | null;
      while ((match = URL_PATTERN.exec(text)) !== null) {
        const cleaned = trimTrailingUrlPunctuation(match[0]);
        if (cleaned.length <= 8) continue;
        const startX = match.index + 1;
        const endX = match.index + cleaned.length;
        links.push({
          text: cleaned,
          range: {
            start: { x: startX, y: bufferLineNumber },
            end: { x: endX, y: bufferLineNumber },
          },
          activate: () => {
            window.open(cleaned, '_blank', 'noopener,noreferrer');
          },
        });
      }
      callback(links.length > 0 ? links : undefined);
    },
  };
}

export function TerminalView({
  active = true,
  api,
  focusSignal = 0,
  fontSize = prototypeTerminalMetrics.fontSize,
  initialEvents = [],
  onSearchResults,
  searchCommand,
  searchQuery = '',
  session,
  themeState,
}: {
  active?: boolean;
  api: TerminalViewApi;
  focusSignal?: number;
  fontSize?: number;
  initialEvents?: readonly TerminalOutputEvent[];
  onSearchResults?: (results: TerminalSearchResults) => void;
  searchCommand?: TerminalSearchCommand | undefined;
  searchQuery?: string;
  session: SessionSummary;
  themeState: ThemeState;
}): JSX.Element {
  const hostRef = useRef<HTMLDivElement>(null);
  const terminalRef = useRef<Terminal | null>(null);
  const fitRef = useRef<FitAddon | null>(null);
  const searchRef = useRef<SearchAddon | null>(null);
  const activeRef = useRef(active);
  activeRef.current = active;
  const themeStateRef = useRef(themeState);
  themeStateRef.current = themeState;
  const fontSizeRef = useRef(fontSize);
  fontSizeRef.current = fontSize;
  const initialEventsRef = useRef(initialEvents);
  const onSearchResultsRef = useRef(onSearchResults);
  onSearchResultsRef.current = onSearchResults;

  useEffect(() => {
    const host = hostRef.current;
    if (host === null) return undefined;
    const terminal = new Terminal({
      allowProposedApi: true,
      ...prototypeTerminalOptions,
      fontSize: fontSizeRef.current,
      theme: buildXtermTheme(themeStateRef.current),
    });
    terminalRef.current = terminal;
    const fit = new FitAddon();
    const search = new SearchAddon();
    fitRef.current = fit;
    searchRef.current = search;
    terminal.loadAddon(fit);
    terminal.loadAddon(search);
    terminal.open(host);
    terminal.attachCustomKeyEventHandler((event) => {
      const mod = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();
      if (mod && (key === 'f' || key === 't' || key === 'w' || key === ',')) return false;
      if (event.ctrlKey && event.key === 'Tab') return false;
      if (mod && !event.shiftKey && !event.altKey && key >= '1' && key <= '9') return false;
      if (
        mod &&
        (event.key === '=' || event.key === '+' || event.key === '-' || event.key === '0')
      ) {
        return false;
      }
      return true;
    });
    const linkProvider = terminal.registerLinkProvider(createWebLinkProvider(terminal));

    const writeTerminalData = (data: string): void => {
      if (containsTerminalClearSequence(data)) {
        terminal.clear();
        terminal.scrollToTop();
      }
      terminal.write(data);
    };
    let disposed = false;
    let lastSequence = 0;
    for (const event of [...initialEventsRef.current].sort(
      (left, right) => left.sequence - right.sequence,
    )) {
      if (event.sequence <= lastSequence) continue;
      writeTerminalData(event.data);
      lastSequence = event.sequence;
    }
    let fitFrame: number | undefined;
    const scheduleFit = (): void => {
      if (fitFrame !== undefined) window.cancelAnimationFrame(fitFrame);
      fitFrame = window.requestAnimationFrame(() => {
        fitFrame = undefined;
        if (disposed || host.clientWidth < 80 || host.clientHeight < 40) return;
        fit.fit();
      });
    };
    scheduleFit();
    if (activeRef.current) {
      window.requestAnimationFrame(() => {
        if (disposed || !activeRef.current) return;
        const activeEl = document.activeElement;
        if (
          activeEl instanceof HTMLElement &&
          activeEl.closest(
            '[role="tablist"], [role="dialog"], [role="alertdialog"], [role="search"]',
          ) !== null
        ) {
          return;
        }
        terminal.focus();
      });
    }

    const disposeOutput = api.terminal.onOutput((event) => {
      if (event.sessionId !== session.id || event.sequence <= lastSequence) return;
      lastSequence = event.sequence;
      writeTerminalData(event.data);
    });
    const input = terminal.onData((data) => {
      void api.terminal.write(session.id, data);
    });
    const resize = terminal.onResize(({ cols, rows }) => {
      void api.terminal.resize(session.id, cols, rows);
    });
    const searchResults = search.onDidChangeResults((event) => {
      if (!activeRef.current) return;
      onSearchResultsRef.current?.({
        resultIndex: event.resultIndex,
        resultCount: event.resultCount,
      });
    });
    const observer = new ResizeObserver(scheduleFit);
    observer.observe(host);
    window.addEventListener('resize', scheduleFit);

    return () => {
      disposed = true;
      if (fitFrame !== undefined) window.cancelAnimationFrame(fitFrame);
      observer.disconnect();
      disposeOutput();
      input.dispose();
      resize.dispose();
      searchResults.dispose();
      linkProvider.dispose();
      window.removeEventListener('resize', scheduleFit);
      terminal.dispose();
      terminalRef.current = null;
      fitRef.current = null;
      searchRef.current = null;
    };
  }, [api, session.id]);

  // Theme changes only repaint the existing terminal; the instance is never
  // recreated so scrollback and output are preserved.
  useEffect(() => {
    const terminal = terminalRef.current;
    if (terminal === null) return;
    terminal.options.theme = buildXtermTheme(themeState);
    terminal.refresh(0, terminal.rows - 1);
  }, [themeState]);

  useEffect(() => {
    const terminal = terminalRef.current;
    const fit = fitRef.current;
    const host = hostRef.current;
    if (terminal === null || fit === null || host === null) return;
    if (terminal.options.fontSize === fontSize) return;
    terminal.options.fontSize = fontSize;
    if (host.clientWidth >= 80 && host.clientHeight >= 40) fit.fit();
  }, [fontSize]);

  useEffect(() => {
    if (!active) return;
    const frame = window.requestAnimationFrame(() => {
      const host = hostRef.current;
      const fit = fitRef.current;
      if (host !== null && fit !== null && host.clientWidth >= 80 && host.clientHeight >= 40) {
        fit.fit();
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [active]);

  useEffect(() => {
    if (!active || focusSignal === 0) return;
    const frame = window.requestAnimationFrame(() => {
      terminalRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [active, focusSignal]);

  useEffect(() => {
    const search = searchRef.current;
    if (search === null) return;
    if (!active || searchQuery.length === 0) {
      search.clearDecorations();
      if (active) onSearchResultsRef.current?.({ resultIndex: -1, resultCount: 0 });
      return;
    }
    search.findNext(searchQuery, {
      incremental: true,
      decorations: { matchOverviewRuler: '#888', activeMatchColorOverviewRuler: '#f59e0b' },
    });
  }, [active, searchQuery]);

  useEffect(() => {
    const search = searchRef.current;
    if (search === null || !active || searchCommand === undefined || searchQuery.length === 0) {
      return;
    }
    if (searchCommand.direction === 'prev') search.findPrevious(searchQuery);
    else search.findNext(searchQuery);
  }, [active, searchCommand, searchQuery]);

  return (
    <div
      className="terminal-host"
      aria-label={`${session.title} 终端`}
      style={{ padding: prototypeTerminalMetrics.padding }}
    >
      <div className="terminal-surface" ref={hostRef} />
    </div>
  );
}
