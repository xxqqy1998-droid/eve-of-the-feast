import caramelCover from '../assets/ui/chapters/chapter-01-caramel.webp?no-inline';
import scorchspireCover from '../assets/ui/chapters/chapter-02-scorchspire.webp?no-inline';
import { MAIN_STAGES } from './stages';

const chapterDetails: Record<number, { title: string; description: string; coverUrl: string }> = {
  1: {
    title: '焦糖王国',
    description: '一张封条打断了甜品屋的清晨。沿糖霜街和运河追查，直到晚宴边境。',
    coverUrl: caramelCover,
  },
  2: {
    title: '赤焰炽邦的甜辣账单',
    description: '从焦糖山脚的餐车启程，经过黑椒石阶和赤铜炉街，深入赤焰主炉。',
    coverUrl: scorchspireCover,
  },
};
const chapterLabels = ['第一章', '第二章'];

export const CAMPAIGN_CHAPTERS = Array.from(new Set(MAIN_STAGES.map((stage) => stage.chapter ?? 1)))
  .map((number) => ({
    number,
    subtitle: chapterLabels[number - 1] ?? `第 ${number} 章`,
    title: chapterDetails[number]?.title ?? `主线第 ${number} 章`,
    description: chapterDetails[number]?.description,
    coverUrl: chapterDetails[number]?.coverUrl,
    stages: MAIN_STAGES.filter((stage) => (stage.chapter ?? 1) === number),
  }));
