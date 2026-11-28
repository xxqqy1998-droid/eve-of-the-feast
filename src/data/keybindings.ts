export type BattleHotkeyAction =
  | 'skill1'
  | 'skill2'
  | 'retreat'
  | 'toggleSpeed'
  | 'togglePause'
  | 'cancel';

export type BattleKeybindings = Record<BattleHotkeyAction, string>;

export interface BattleHotkeyMeta {
  action: BattleHotkeyAction;
  label: string;
  description: string;
}

export const DEFAULT_BATTLE_KEYBINDINGS: BattleKeybindings = {
  skill1: 'KeyQ',
  skill2: 'KeyE',
  retreat: 'KeyD',
  toggleSpeed: 'KeyA',
  togglePause: 'Space',
  cancel: 'Escape',
};

export const BATTLE_HOTKEY_META: BattleHotkeyMeta[] = [
  {
    action: 'skill1',
    label: '释放 1 技能',
    description: '选中已部署干员时，释放第 1 技能',
  },
  {
    action: 'skill2',
    label: '释放 2 技能',
    description: '选中已部署干员时，释放第 2 技能',
  },
  {
    action: 'retreat',
    label: '快捷撤退',
    description: '选中已部署干员时，立即撤退并返还费用',
  },
  {
    action: 'toggleSpeed',
    label: '切换倍速',
    description: '在 1x 与 2x 战斗速度间切换（数字键 1/2 也保持可用）',
  },
  {
    action: 'togglePause',
    label: '暂停 / 继续',
    description: '冻结战场进行布防思考，或恢复战斗计时',
  },
  {
    action: 'cancel',
    label: '取消 / 关闭看板',
    description: '取消当前部署预览、关闭干员看板或退出当前窗口',
  },
];

const KEY_CODE_LABEL_MAP: Record<string, string> = {
  Space: 'Space',
  Escape: 'Esc',
  Enter: 'Enter',
  NumpadEnter: 'NumEnter',
  Backspace: 'Backspace',
  Tab: 'Tab',
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
  Minus: '-',
  Equal: '=',
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  Semicolon: ';',
  Quote: "'",
  Backquote: '`',
  Comma: ',',
  Period: '.',
  Slash: '/',
};

const IGNORED_REBIND_CODES = new Set([
  '',
  'ShiftLeft',
  'ShiftRight',
  'ControlLeft',
  'ControlRight',
  'AltLeft',
  'AltRight',
  'MetaLeft',
  'MetaRight',
  'CapsLock',
  'NumLock',
  'ScrollLock',
  'ContextMenu',
  'Unidentified',
]);

/** Validates that a raw keybinding object fills every action with a safe key code. */
export function normalizeKeybindings(
  raw?: Partial<Record<BattleHotkeyAction, unknown>> | null,
): BattleKeybindings {
  const next: BattleKeybindings = { ...DEFAULT_BATTLE_KEYBINDINGS };
  if (!raw || typeof raw !== 'object') return next;

  for (const meta of BATTLE_HOTKEY_META) {
    const val = raw[meta.action];
    if (typeof val === 'string' && val.trim().length > 0 && isSupportedRebindCode(val)) {
      next[meta.action] = val.trim();
    }
  }
  return next;
}

/** Converts KeyboardEvent.code into a clean short keycap display string. */
export function formatKeyCodeLabel(code: string): string {
  if (!code) return '?';
  if (code.startsWith('Key') && code.length === 4) {
    return code.slice(3).toUpperCase();
  }
  if (code.startsWith('Digit') && code.length === 6) {
    return code.slice(5);
  }
  if (code.startsWith('Numpad') && code.length === 7) {
    return `Num${code.slice(6)}`;
  }
  return KEY_CODE_LABEL_MAP[code] ?? code;
}

/** Rejects modifier-only keys when capturing custom shortcut bindings. */
export function isSupportedRebindCode(code: string): boolean {
  return Boolean(code) && !IGNORED_REBIND_CODES.has(code);
}

/** Matches a keyboard event against a saved physical KeyboardEvent.code (or letter fallback). */
export function matchesKeybinding(
  e: { code?: string; key?: string },
  boundCode: string,
): boolean {
  if (!boundCode) return false;
  if (e.code === boundCode) return true;
  if (e.code && e.code !== 'Unidentified') return false;
  if (!e.key) return false;
  if (boundCode === 'Space') return e.key === ' ';
  if (boundCode === 'Escape') return e.key === 'Escape';
  if (boundCode.startsWith('Key') && boundCode.length === 4) {
    return e.key.toUpperCase() === boundCode.slice(3);
  }
  if (boundCode.startsWith('Digit') && boundCode.length === 6) {
    return e.key === boundCode.slice(5);
  }
  return false;
}

/** Rebinds an action to newCode, swapping automatically if another action already uses newCode. */
export function rebindWithSwap(
  current: BattleKeybindings,
  action: BattleHotkeyAction,
  newCode: string,
): { next: BattleKeybindings; swappedWith: BattleHotkeyAction | null } {
  if (!isSupportedRebindCode(newCode) || current[action] === newCode) {
    return { next: { ...current }, swappedWith: null };
  }

  const next: BattleKeybindings = { ...current };
  let swappedWith: BattleHotkeyAction | null = null;
  for (const meta of BATTLE_HOTKEY_META) {
    if (meta.action !== action && next[meta.action] === newCode) {
      next[meta.action] = current[action];
      swappedWith = meta.action;
      break;
    }
  }
  next[action] = newCode;
  return { next, swappedWith };
}
