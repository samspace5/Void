import { spawn } from 'node:child_process';
import { config } from './config.js';
import { AppError } from './errors.js';

export interface RunOptions {
  timeoutMs: number;
  signal?: AbortSignal;
  cwd?: string;
  env?: NodeJS.ProcessEnv;
}

export interface RunResult {
  stdout: string;
  stderr: string;
  code: number | null;
}

function killProcess(pid: number | undefined): void {
  if (!pid) return;
  try {
    process.kill(-pid, 'SIGTERM');
  } catch {
    try {
      process.kill(pid, 'SIGTERM');
    } catch {
      // Process already exited.
    }
  }

  setTimeout(() => {
    try {
      process.kill(-pid, 'SIGKILL');
    } catch {
      try {
        process.kill(pid, 'SIGKILL');
      } catch {
        // Process already exited.
      }
    }
  }, 1500).unref();
}

export function commandEnv(extra?: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  return {
    ...process.env,
    ...extra,
    PATH: `${config.extraPath}${process.env.PATH ? `${process.platform === 'win32' ? ';' : ':'}${process.env.PATH}` : ''}`,
  };
}

export function runCommand(command: string, args: string[], options: RunOptions): Promise<RunResult> {
  return new Promise((resolve, reject) => {
    if (options.signal?.aborted) {
      reject(new AppError('The request was cancelled.', 499, 'cancelled'));
      return;
    }

    const child = spawn(command, args, {
      cwd: options.cwd,
      env: commandEnv(options.env),
      stdio: ['ignore', 'pipe', 'pipe'],
      detached: process.platform !== 'win32',
    });

    let stdout = '';
    let stderr = '';
    let settled = false;

    const finish = (error?: Error, result?: RunResult) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      options.signal?.removeEventListener('abort', onAbort);
      if (error) reject(error);
      else resolve(result!);
    };

    const onAbort = () => {
      killProcess(child.pid);
      finish(new AppError('The request was cancelled.', 499, 'cancelled'));
    };

    const timer = setTimeout(() => {
      killProcess(child.pid);
      finish(new AppError('The video source took too long to respond. Try again.', 504, 'timeout'));
    }, options.timeoutMs);

    options.signal?.addEventListener('abort', onAbort, { once: true });

    child.stdout?.on('data', (chunk: Buffer) => {
      stdout += chunk.toString('utf8');
      if (stdout.length > 8_000_000) {
        killProcess(child.pid);
        finish(new AppError('The extractor returned too much data.', 502, 'extractor_overflow'));
      }
    });

    child.stderr?.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf8');
      if (stderr.length > 1_000_000) stderr = stderr.slice(-500_000);
    });

    child.on('error', (error) => {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        finish(new AppError(`${command} is not installed on the server.`, 503, 'missing_binary'));
        return;
      }
      finish(error);
    });

    child.on('close', (code) => {
      finish(undefined, { stdout, stderr, code });
    });
  });
}

export async function commandAvailable(command: string, versionArgs = ['--version']): Promise<boolean> {
  try {
    const result = await runCommand(command, versionArgs, { timeoutMs: 8000 });
    return result.code === 0;
  } catch {
    return false;
  }
}
