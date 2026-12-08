import { LOOP_GUARD_FN } from './loopGuard';
import { SANDBOX_MESSAGE_SOURCE } from './protocol';

export interface RuntimeOptions {
  runId: string;
  maxLoopIterations?: number;
  maxLoopDurationMs?: number;
  maxLogs?: number;
}

/**
 * sandboxed iframe の先頭で実行するランタイムブリッジスクリプトを生成する。
 * console / alert / エラーを捕捉して postMessage で親へ通知し、ループガード関数を定義する。
 */
export function buildRuntimeScript(options: RuntimeOptions): string {
  const {
    runId,
    maxLoopIterations = 100_000,
    maxLoopDurationMs = 2_000,
    maxLogs = 300,
  } = options;

  return `(function () {
  var RUN_ID = ${JSON.stringify(runId)};
  var SOURCE = ${JSON.stringify(SANDBOX_MESSAGE_SOURCE)};
  var MAX_OPS = ${maxLoopIterations};
  var MAX_MS = ${maxLoopDurationMs};
  var MAX_LOGS = ${maxLogs};

  var logCount = 0;
  var overflowNotified = false;

  function post(payload) {
    try {
      window.parent.postMessage(Object.assign({ source: SOURCE, runId: RUN_ID }, payload), '*');
    } catch (_) {
      // ignore postMessage failure
    }
  }

  function formatValue(value, depth, seen) {
    if (depth === undefined) depth = 0;
    if (seen === undefined) seen = new WeakSet();

    if (value === null) return 'null';
    if (value === undefined) return 'undefined';

    var type = typeof value;
    if (type === 'string') return depth === 0 ? value : JSON.stringify(value);
    if (type === 'number') return Object.is(value, -0) ? '-0' : String(value);
    if (type === 'boolean') return String(value);
    if (type === 'bigint') return value.toString() + 'n';
    if (type === 'symbol') return value.toString();
    if (type === 'function') {
      return '[Function' + (value.name ? ': ' + value.name : '') + ']';
    }

    if (value instanceof Error) {
      return (value.name || 'Error') + ': ' + value.message;
    }
    if (value instanceof Date) {
      return isNaN(value.getTime()) ? 'Invalid Date' : value.toISOString();
    }
    if (value instanceof RegExp) {
      return value.toString();
    }
    if (typeof Element !== 'undefined' && value instanceof Element) {
      var tag = value.tagName.toLowerCase();
      var idPart = value.id ? '#' + value.id : '';
      var clsPart =
        typeof value.className === 'string' && value.className.trim()
          ? '.' + value.className.trim().split(/\\s+/).join('.')
          : '';
      return '<' + tag + idPart + clsPart + '>';
    }

    if (seen.has(value)) return '[Circular]';
    if (depth >= 4) return Array.isArray(value) ? '[Array]' : '[Object]';

    seen.add(value);

    if (Array.isArray(value)) {
      var items = [];
      var len = Math.min(value.length, 50);
      for (var i = 0; i < len; i++) {
        items.push(formatValue(value[i], depth + 1, seen));
      }
      if (value.length > 50) items.push('... (' + (value.length - 50) + '件省略)');
      return '[' + items.join(', ') + ']';
    }

    if (value instanceof Set) {
      var setItems = [];
      value.forEach(function (v) {
        if (setItems.length < 30) setItems.push(formatValue(v, depth + 1, seen));
      });
      return 'Set(' + value.size + ') { ' + setItems.join(', ') + ' }';
    }

    if (value instanceof Map) {
      var mapItems = [];
      value.forEach(function (v, k) {
        if (mapItems.length < 30) {
          mapItems.push(formatValue(k, depth + 1, seen) + ' => ' + formatValue(v, depth + 1, seen));
        }
      });
      return 'Map(' + value.size + ') { ' + mapItems.join(', ') + ' }';
    }

    try {
      var keys = Object.keys(value);
      var pairs = [];
      var keyLen = Math.min(keys.length, 40);
      for (var j = 0; j < keyLen; j++) {
        var k = keys[j];
        pairs.push(k + ': ' + formatValue(value[k], depth + 1, seen));
      }
      if (keys.length > 40) pairs.push('... (' + (keys.length - 40) + '件省略)');
      return '{ ' + pairs.join(', ') + ' }';
    } catch (_) {
      return Object.prototype.toString.call(value);
    }
  }

  function sendLog(level, rawArgs, line, force) {
    if (!force && logCount >= MAX_LOGS) {
      if (!overflowNotified) {
        overflowNotified = true;
        post({
          type: 'log',
          level: 'system',
          args: ['出力が多すぎるため、' + MAX_LOGS + '件以降のログを省略しました。'],
        });
      }
      return;
    }
    if (!force) {
      logCount += 1;
    }
    var formatted = [];
    for (var i = 0; i < rawArgs.length; i++) {
      formatted.push(formatValue(rawArgs[i], 0));
    }
    var msg = { type: 'log', level: level, args: formatted };
    if (typeof line === 'number' && line > 0) msg.line = line;
    post(msg);
  }

  var levels = ['log', 'info', 'warn', 'error'];
  for (var i = 0; i < levels.length; i++) {
    (function (lvl) {
      console[lvl] = function () {
        sendLog(lvl, arguments);
      };
    })(levels[i]);
  }

  console.clear = function () {
    logCount = 0;
    overflowNotified = false;
    post({ type: 'clear' });
  };

  window.alert = function (message) {
    sendLog('alert', [message === undefined ? '' : message]);
  };

  window.confirm = function (message) {
    sendLog('system', [
      'confirm("' + String(message || '') + '") はサンドボックス内では対話表示できないため false を返しました。',
    ]);
    return false;
  };

  window.prompt = function (message, defaultValue) {
    sendLog('system', [
      'prompt("' + String(message || '') + '") はサンドボックス内では対話表示できないため既定値を返しました。',
    ]);
    return defaultValue !== undefined ? String(defaultValue) : '';
  };

  var turnActive = false;
  var turnStart = 0;
  var turnOps = 0;

  Object.defineProperty(window, ${JSON.stringify(LOOP_GUARD_FN)}, {
    value: function () {
      if (!turnActive) {
        turnActive = true;
        turnStart = typeof performance !== 'undefined' ? performance.now() : Date.now();
        turnOps = 0;
        setTimeout(function () {
          turnActive = false;
        }, 0);
      }
      turnOps += 1;
      var now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (turnOps > MAX_OPS || now - turnStart > MAX_MS) {
        throw new Error('無限ループの可能性があります（処理が長すぎるため安全に中断しました）');
      }
    },
    writable: false,
    configurable: false,
  });

  window.addEventListener('error', function (event) {
    var msg = event.error
      ? formatValue(event.error, 0)
      : event.message || '実行時エラーが発生しました';
    sendLog('error', [msg], undefined, true);
    event.preventDefault();
  });

  window.addEventListener('unhandledrejection', function (event) {
    sendLog('error', ['未処理のPromiseエラー: ' + formatValue(event.reason, 0)], undefined, true);
    event.preventDefault();
  });

  window.__jsTutorialNotifyDone__ = function () {
    post({ type: 'done' });
  };
})();`;
}
