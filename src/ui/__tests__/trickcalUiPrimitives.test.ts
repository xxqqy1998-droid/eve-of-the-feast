import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  TrickcalAwningHeader,
  TrickcalBiscuitButton,
  TrickcalJournalCard,
  TrickcalMacaronButton,
  TrickcalRibbonTab,
} from '../TrickcalUiPrimitives';

describe('TrickcalUiPrimitives', () => {
  it('renders TrickcalAwningHeader with awning bar, corner bows and optional star', () => {
    const html = renderToStaticMarkup(
      createElement(TrickcalAwningHeader, {
        showCornerBows: true,
        showStar: true,
        left: createElement('span', null, '左标题'),
        center: createElement('span', null, '中间状态条'),
        right: createElement('span', null, '右工具'),
      }),
    );

    expect(html).toContain('trickcal-awning-bar');
    expect(html).toContain('awning_bow');
    expect(html).toContain('awning_star');
    expect(html).toContain('左标题');
    expect(html).toContain('中间状态条');
    expect(html).toContain('右工具');
  });

  it('renders TrickcalJournalCard with optional pink/mint washi tape and berry corner', () => {
    const html = renderToStaticMarkup(
      createElement(
        TrickcalJournalCard,
        { washi: 'both', berryCorner: true, as: 'section' },
        createElement('p', null, '手账正文'),
      ),
    );

    expect(html).toContain('<section class="trickcal-journal-sheet');
    expect(html).toContain('trickcal-journal-sheet');
    expect(html).toContain('washi_pink');
    expect(html).toContain('washi_mint');
    expect(html).toContain('cream_berry_corner');
    expect(html).toContain('手账正文');
  });

  it('renders all five TrickcalBiscuitButton tones and forwards disabled state', () => {
    const tones = ['caramel', 'berry', 'mint', 'lavender', 'cream'] as const;
    for (const tone of tones) {
      const html = renderToStaticMarkup(
        createElement(TrickcalBiscuitButton, { tone, pill: true, shine: true }, `按钮-${tone}`),
      );
      expect(html).toContain(`trickcal-biscuit-${tone}`);
      expect(html).toContain('rounded-full');
      expect(html).toContain('dessert-btn-shine');
      expect(html).toContain(`按钮-${tone}`);
    }

    const disabledHtml = renderToStaticMarkup(
      createElement(TrickcalBiscuitButton, { disabled: true }, '已禁用'),
    );
    expect(disabledHtml).toContain('disabled=""');
    expect(disabledHtml).toContain('cursor-not-allowed');
  });

  it('renders TrickcalMacaronButton circular states and TrickcalRibbonTab aria-pressed', () => {
    const macaronHtml = renderToStaticMarkup(
      createElement(TrickcalMacaronButton, { tone: 'honey', active: true, 'aria-label': '设置' }, '⚙'),
    );
    expect(macaronHtml).toContain('trickcal-macaron-btn');
    expect(macaronHtml).toContain('ring-[#FEF08A]');
    expect(macaronHtml).toContain('aria-label="设置"');

    const activeTabHtml = renderToStaticMarkup(
      createElement(TrickcalRibbonTab, { active: true, tone: 'berry' }, '主线 (20)'),
    );
    const inactiveTabHtml = renderToStaticMarkup(
      createElement(TrickcalRibbonTab, { active: false }, '故事集'),
    );
    expect(activeTabHtml).toContain('trickcal-ribbon-tab-active');
    expect(activeTabHtml).toContain('aria-pressed="true"');
    expect(inactiveTabHtml).toContain('aria-pressed="false"');
    expect(inactiveTabHtml).not.toContain('trickcal-ribbon-tab-active');
  });
});
