import { CHAPTER1_SCRIPTS } from './chapter1Scripts';
import { CHAPTER2_SCRIPTS } from './chapter2Scripts';
import { MERLOT_SIDE_STORY_SCRIPTS } from './merlotSideStory';
import type { TheaterScriptDef } from './types';

export const THEATER_SHOWCASE_SCRIPT: TheaterScriptDef = {
  id: 'theater-showcase-croissant-souffle',
  title: '晚宴前夜 · 出炉前的甜品屋小剧场',
  chapter: 1,
  timing: 'interlude',
  summary:
    '可颂在甜品屋门口练习守店，舒芙蕾端着刚出炉的鲜奶油前来探班。两人用一小段轻松对话确认了“先挡路、再治疗”的守店默契，也约好晚宴前夜收工后一起吃刚出炉的牛角包。',
  lines: [
    {
      id: 'showcase-line-1',
      speakerId: 'op-croissant',
      speakerName: '泡芙·可颂',
      side: 'left',
      expression: 'happy',
      text: '黄油骑士可颂，今天也在甜品屋门口站岗！舒芙蕾，你闻到刚出炉的香味了吗？',
      highlightTag: '晚宴前夜 · 日常',
    },
    {
      id: 'showcase-line-2',
      speakerId: 'op-strawberry',
      speakerName: '莓果·舒芙蕾',
      side: 'right',
      expression: 'normal',
      text: '闻到啦~不过可颂，你站得太靠前的话，我可就看不清后面受伤的小伙伴了。',
    },
    {
      id: 'showcase-line-3',
      speakerId: 'op-croissant',
      speakerName: '泡芙·可颂',
      side: 'left',
      expression: 'surprised',
      text: '诶——？那我往旁边挪半步！不能让我的牛角挡住奶油治疗！',
      shake: true,
    },
    {
      id: 'showcase-line-4',
      speakerId: 'op-strawberry',
      speakerName: '莓果·舒芙蕾',
      side: 'right',
      expression: 'happy',
      text: '这样就刚刚好。你负责稳稳挡住路口，我负责把温暖送到每个人身边。',
    },
    {
      id: 'showcase-line-5',
      speakerId: 'op-croissant',
      speakerName: '泡芙·可颂',
      side: 'left',
      expression: 'focus',
      text: '成交！等这场守门结束，我们就用刚出炉的可颂配双倍鲜奶油庆祝吧！',
      highlightTag: '晚宴前夜 · 约定',
    },
  ],
};

export const THEATER_SCRIPTS: TheaterScriptDef[] = [
  THEATER_SHOWCASE_SCRIPT,
  ...CHAPTER1_SCRIPTS,
  ...CHAPTER2_SCRIPTS,
  ...MERLOT_SIDE_STORY_SCRIPTS,
];

export const THEATER_SCRIPT_MAP: Record<string, TheaterScriptDef> = Object.fromEntries(
  THEATER_SCRIPTS.map((script) => [script.id, script]),
);
