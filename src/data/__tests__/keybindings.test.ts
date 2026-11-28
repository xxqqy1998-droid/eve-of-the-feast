import { describe, expect, it } from 'vitest';
import {
  DEFAULT_BATTLE_KEYBINDINGS,
  formatKeyCodeLabel,
  isSupportedRebindCode,
  matchesKeybinding,
  normalizeKeybindings,
  rebindWithSwap,
} from '../keybindings';

describe('Battle Keybindings & Custom Rebind Helpers', () => {
  it('provides expected PC tactical default keybindings', () => {
    expect(DEFAULT_BATTLE_KEYBINDINGS).toEqual({
      skill1: 'KeyQ',
      skill2: 'KeyE',
      retreat: 'KeyD',
      toggleSpeed: 'KeyA',
      togglePause: 'Space',
      cancel: 'Escape',
    });
    expect(formatKeyCodeLabel(DEFAULT_BATTLE_KEYBINDINGS.skill1)).toBe('Q');
    expect(formatKeyCodeLabel(DEFAULT_BATTLE_KEYBINDINGS.skill2)).toBe('E');
    expect(formatKeyCodeLabel(DEFAULT_BATTLE_KEYBINDINGS.retreat)).toBe('D');
    expect(formatKeyCodeLabel(DEFAULT_BATTLE_KEYBINDINGS.toggleSpeed)).toBe('A');
    expect(formatKeyCodeLabel(DEFAULT_BATTLE_KEYBINDINGS.togglePause)).toBe('Space');
    expect(formatKeyCodeLabel(DEFAULT_BATTLE_KEYBINDINGS.cancel)).toBe('Esc');
  });

  it('normalizes partial or invalid persisted bindings safely', () => {
    const normalized = normalizeKeybindings({
      skill1: 'KeyZ',
      skill2: 'ShiftLeft', // modifier-only should fall back to default
      retreat: '',
    });
    expect(normalized.skill1).toBe('KeyZ');
    expect(normalized.skill2).toBe('KeyE');
    expect(normalized.retreat).toBe('KeyD');
    expect(normalized.toggleSpeed).toBe('KeyA');
  });

  it('swaps conflicting bindings automatically on rebind', () => {
    const { next, swappedWith } = rebindWithSwap(DEFAULT_BATTLE_KEYBINDINGS, 'skill1', 'KeyE');
    expect(swappedWith).toBe('skill2');
    expect(next.skill1).toBe('KeyE');
    expect(next.skill2).toBe('KeyQ');
    expect(isSupportedRebindCode('ShiftLeft')).toBe(false);
    expect(isSupportedRebindCode('KeyF')).toBe(true);
  });

  it('matches physical codes reliably even with CapsLock or lowercase keys', () => {
    expect(matchesKeybinding({ code: 'KeyQ', key: 'Q' }, 'KeyQ')).toBe(true);
    expect(matchesKeybinding({ code: 'KeyQ', key: 'q' }, 'KeyQ')).toBe(true);
    expect(matchesKeybinding({ code: 'KeyE', key: 'e' }, 'KeyQ')).toBe(false);
    expect(matchesKeybinding({ code: 'Space', key: ' ' }, 'Space')).toBe(true);
  });
});
