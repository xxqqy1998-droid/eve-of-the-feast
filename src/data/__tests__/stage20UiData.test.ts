import { describe, expect, it } from 'vitest';
import { GUIDE_CATEGORY_META, GUIDE_ENTRIES } from '../guideEntries';
import { THEATER_SHOWCASE_SCRIPT } from '../theaterScripts';
import type { GuideCategory } from '../types';

const GUIDE_CATEGORIES: GuideCategory[] = [
  'basics',
  'combat',
  'displacement',
  'terrain',
  'progression',
];

const THEATER_SIDES = ['left', 'right', 'center'] as const;
const THEATER_EXPRESSIONS = ['normal', 'happy', 'focus', 'hurt', 'blink', 'surprised'] as const;

describe('Stage 20 guide & theater data contracts', () => {
  it('exposes metadata for all five guide categories', () => {
    expect(GUIDE_CATEGORY_META).toHaveLength(GUIDE_CATEGORIES.length);
    expect(GUIDE_CATEGORY_META.map((meta) => meta.id).sort()).toEqual(
      [...GUIDE_CATEGORIES].sort(),
    );

    for (const meta of GUIDE_CATEGORY_META) {
      expect(meta.label.trim().length).toBeGreaterThan(0);
      expect(meta.badge.trim().length).toBeGreaterThan(0);
    }
  });

  it('provides 10+ unique guide entries covering every category', () => {
    expect(GUIDE_ENTRIES.length).toBeGreaterThanOrEqual(10);

    const ids = GUIDE_ENTRIES.map((entry) => entry.id);
    expect(new Set(ids).size).toBe(ids.length);

    for (const entry of GUIDE_ENTRIES) {
      expect(GUIDE_CATEGORIES).toContain(entry.category);
      expect(entry.id.trim().length).toBeGreaterThan(0);
      expect(entry.title.trim().length).toBeGreaterThan(0);
      expect(entry.badge.trim().length).toBeGreaterThan(0);
      expect(entry.summary.trim().length).toBeGreaterThan(0);
      expect(entry.accentColor.trim().length).toBeGreaterThan(0);
      expect(entry.accentColor.startsWith('#')).toBe(true);

      expect(Array.isArray(entry.tips)).toBe(true);
      expect(entry.tips.length).toBeGreaterThan(0);
      for (const tip of entry.tips) {
        expect(tip.trim().length).toBeGreaterThan(0);
      }

      if (entry.counterTips) {
        expect(entry.counterTips.length).toBeGreaterThan(0);
        for (const tip of entry.counterTips) {
          expect(tip.trim().length).toBeGreaterThan(0);
        }
      }
    }

    const coveredCategories = new Set(GUIDE_ENTRIES.map((entry) => entry.category));
    expect([...coveredCategories].sort()).toEqual([...GUIDE_CATEGORIES].sort());
  });

  it('validates the theater showcase script schema and non-empty fields', () => {
    const script = THEATER_SHOWCASE_SCRIPT;

    expect(script.id.trim().length).toBeGreaterThan(0);
    expect(script.title.trim().length).toBeGreaterThan(0);
    expect(script.summary.trim().length).toBeGreaterThan(0);
    expect(script.chapter).toBeGreaterThan(0);
    expect(script.lines.length).toBeGreaterThanOrEqual(3);
    expect(script.lines.length).toBeLessThanOrEqual(5);

    const lineIds = script.lines.map((line) => line.id);
    expect(new Set(lineIds).size).toBe(lineIds.length);

    for (const line of script.lines) {
      expect(line.id.trim().length).toBeGreaterThan(0);
      expect(line.speakerName.trim().length).toBeGreaterThan(0);
      expect(line.text.trim().length).toBeGreaterThan(0);

      if (line.speakerId !== undefined) {
        expect(line.speakerId.trim().length).toBeGreaterThan(0);
      }
      if (line.side !== undefined) {
        expect(THEATER_SIDES).toContain(line.side);
      }
      if (line.expression !== undefined) {
        expect(THEATER_EXPRESSIONS).toContain(line.expression);
      }
      if (line.shake !== undefined) {
        expect(typeof line.shake).toBe('boolean');
      }
      if (line.highlightTag !== undefined) {
        expect(line.highlightTag.trim().length).toBeGreaterThan(0);
      }
    }

    const speakerIds = new Set(
      script.lines
        .map((line) => line.speakerId)
        .filter((speakerId): speakerId is string => Boolean(speakerId)),
    );
    expect(speakerIds.size).toBeGreaterThanOrEqual(2);
  });
});
