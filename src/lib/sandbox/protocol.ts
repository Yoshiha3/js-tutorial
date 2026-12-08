export const SANDBOX_MESSAGE_SOURCE = 'js-tutorial-sandbox';

export type LogLevel = 'log' | 'info' | 'warn' | 'error' | 'alert' | 'system';

export interface SandboxLogMessage {
  source: typeof SANDBOX_MESSAGE_SOURCE;
  runId: string;
  type: 'log';
  level: LogLevel;
  args: string[];
  line?: number;
}

export interface SandboxClearMessage {
  source: typeof SANDBOX_MESSAGE_SOURCE;
  runId: string;
  type: 'clear';
}

export interface SandboxDoneMessage {
  source: typeof SANDBOX_MESSAGE_SOURCE;
  runId: string;
  type: 'done';
}

export type SandboxMessage =
  | SandboxLogMessage
  | SandboxClearMessage
  | SandboxDoneMessage;

export interface ConsoleEntry {
  id: number;
  level: LogLevel;
  text: string;
  line?: number;
}

export function isSandboxMessage(data: unknown): data is SandboxMessage {
  if (!data || typeof data !== 'object') return false;
  const record = data as Record<string, unknown>;
  return (
    record.source === SANDBOX_MESSAGE_SOURCE &&
    typeof record.runId === 'string' &&
    (record.type === 'log' || record.type === 'clear' || record.type === 'done')
  );
}
