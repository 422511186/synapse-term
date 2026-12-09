import { OctagonX, Radio } from 'lucide-react';
import type { JSX } from 'react';

import type { McpExecutionEvent } from '../../shared/contracts.js';

export function ExternalExecutionStatus({
  execution,
  onInterrupt,
}: {
  execution: McpExecutionEvent;
  onInterrupt?: () => void;
}): JSX.Element | null {
  if (execution.phase === 'finished') return null;

  return (
    <aside
      aria-label="外部执行状态"
      className="external-execution-banner"
      data-testid="external-execution-banner"
    >
      <div className="external-execution-status-label">
        <Radio aria-hidden="true" size={14} />
        <span>外部执行中</span>
      </div>
      <code
        aria-label={`外部执行命令：${execution.command}`}
        className="external-execution-command"
        title={execution.command}
      >
        {execution.command}
      </code>
      <span className="external-execution-source">来源：{execution.source}</span>
      {onInterrupt !== undefined && (
        <button
          aria-label="中断外部执行"
          className="external-execution-interrupt"
          onClick={onInterrupt}
          title="向当前 PTY 发送 Ctrl+C 中断"
          type="button"
        >
          <OctagonX aria-hidden="true" size={13} />
          中断
        </button>
      )}
    </aside>
  );
}
