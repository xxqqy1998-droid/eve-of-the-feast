import type { OperatorRole, VoiceLineDef, VoiceLineSlot } from './types';

type StarterVoiceSlot = Exclude<VoiceLineSlot, 'skill2' | 'skill3'>;

interface StarterOperatorProfile {
  name: string;
  codename: string;
  title: string;
  voiceLines: Record<StarterVoiceSlot, VoiceLineDef>;
}

// Approved bilingual lines from the starter-roster art and audio delivery.
export const STARTER_OPERATOR_PROFILES: Record<OperatorRole, StarterOperatorProfile> = {
  vanguard: {
    name: "司康·铃音",
    codename: "SCONE",
    title: "糖霜公国 · 传菜侍者",
    voiceLines: {
      homeTap: {
        text: "店长早安！前厅桌椅已经擦亮，点单铃也擦得锃亮啦！",
        textJa: "店長、おはようございます！客席もオーダーベルもピカピカに磨いておきました！",
      },
      homeTap2: {
        text: "记菜单的秘诀就是手脚比铃声更快，一盘司康绝对不会凉在半路上！",
        textJa: "注文を覚えるコツはベルより速く動くこと！スコーンは絶対に冷めさせません！",
      },
      homeTap3: {
        text: "店长，刚出炉的蜂蜜司康我偷偷留了一块温着的，忙完记得垫垫肚子哦。",
        textJa: "店長、焼きたての蜂蜜スコーンをひとつ温めておきました。ひと息ついたらどうぞ！",
      },
      deploy: {
        text: "前厅交给我来迎客，餐券和茶水马上到位！",
        textJa: "ホールの案内はお任せください！伝票もお茶もすぐ準備します！",
      },
      select: {
        text: "铃声响了！请吩咐！",
        textJa: "ベルが鳴りました！ご用件をどうぞ！",
      },
      skill1: {
        text: "叮铃铃——加急上菜，把桌上的餐券一口气收齐啦！",
        textJa: "チリンチリン——お急ぎ便です！テーブルの伝票、一気にまとめちゃいますね！",
      },
      victory: {
        text: "呼——今天的前厅也翻台顺利，盘子一个都没摔碎！",
        textJa: "ふぅ——今日のホールも大盛況、お皿も一枚も割らずに完走です！",
      },
    },
  },
  guard: {
    name: "肉桂·刃卷",
    codename: "CINNA",
    title: "香辛炽邦 · 剔骨手",
    voiceLines: {
      homeTap: {
        text: "早安，店长。今天的案板我已经刷干净，刀刃也磨好了。",
        textJa: "おはようございます、店長。まな板も包丁も、朝のうちに整えておきました。",
      },
      homeTap2: {
        text: "切硬焦糖块和切果干讲究的都是手腕一沉，绝不能拖泥带水。",
        textJa: "硬いキャラメルもドライフルーツも、手首のひと振りが命です。迷いは禁物ですね。",
      },
      homeTap3: {
        text: "那个……店长，如果今天烤肉桂卷有边角料的话，能分我一小块吗？",
        textJa: "あの……店長。もし今日シナモンロールの端っこが出たら、少しだけ分けてもらえますか？",
      },
      deploy: {
        text: "前面的路交给我劈开，谁也别想越过案板！",
        textJa: "前の道はわたしが切り開きます。まな板の先へは通しません！",
      },
      select: {
        text: "刀在手边，随时能切！",
        textJa: "包丁は手元にあります。いつでもどうぞ！",
      },
      skill1: {
        text: "聚火凝刃——一刀劈开！",
        textJa: "集中一閃——まっすぐ断ち切ります！",
      },
      victory: {
        text: "收刀入鞘！嗯……厨房里飘出来的肉桂香真让人踏实。",
        textJa: "納刀完了です！……ふふ、厨房から漂うシナモンの香り、やっぱり落ち着きますね。",
      },
    },
  },
  defender: {
    name: "麦片·盖盾",
    codename: "OAT",
    title: "糖霜公国 · 铸锅卫",
    voiceLines: {
      homeTap: {
        text: "店长好呀，门口那几袋新面粉我已经搬进储藏室啦。",
        textJa: "店長こんにちは。玄関に届いていた小麦粉の袋、全部倉庫に運んでおきましたよ。",
      },
      homeTap2: {
        text: "铸铁锅盖虽然沉甸甸的，可抱在怀里特别有安全感，就像刚出炉的大烤饼。",
        textJa: "鋳鉄の鍋ぶたは重たいですけど、抱えていると焼きたてのオートミールみたいに安心するんです。",
      },
      homeTap3: {
        text: "店长别总自己扛重箱子啦，以后这种力气活直接喊我就好！",
        textJa: "店長、重たい木箱をひとりで運ばないでくださいね。力仕事は全部わたしに任せてください！",
      },
      deploy: {
        text: "锅盖立稳了，大家安心躲在我后头吧！",
        textJa: "鍋ぶたはしっかり構えました。みなさん、わたしの後ろで安心していてくださいね！",
      },
      select: {
        text: "嗯？有需要挡住的地方吗？",
        textJa: "はい？どこか支える場所はありますか？",
      },
      skill1: {
        text: "铸铁盖顶紧——绝不退半步！",
        textJa: "鉄鍋ガード、しっかり固定——一歩も下がりませんよ！",
      },
      victory: {
        text: "嘿嘿，锅盖只磕掉一点漆，大家的点心都完好无损呢！",
        textJa: "えへへ、鍋ぶたに小さな傷がついただけ。みんなのお菓子は無事でよかったです！",
      },
    },
  },
  sniper: {
    name: "蜜桃·果签",
    codename: "PEACH",
    title: "糖霜公国 · 连签猎手",
    voiceLines: {
      homeTap: {
        text: "嗨店长！刚从果园摘回来的白桃水灵灵的，连飞鸟都没抢过我！",
        textJa: "やっほー店長！果樹園から採れたての白桃だよ、小鳥たちにも負けなかったんだから！",
      },
      homeTap2: {
        text: "越高枝的果子越甜，越往天上飞的家伙越显眼，一串果签就能点下来！",
        textJa: "高い枝の実ほど甘くて、空を飛ぶ相手ほど目立つんだよね。フルーツ串で狙い撃ちだよ！",
      },
      homeTap3: {
        text: "店长别动哦——你头发上沾了一片小桃叶，好啦，顺手帮你插回果篮里！",
        textJa: "店長、じっとして——髪に桃の葉っぱがついてたよ。はい、フルーツ籠に戻しといた！",
      },
      deploy: {
        text: "高处视野超棒！天上飞的交给我的果签吧！",
        textJa: "高いところは視界バッチリ！空の相手はわたしのフルーツ串に任せて！",
      },
      select: {
        text: "瞄准啦，打哪颗？",
        textJa: "狙いはバッチリ、どれを撃つ？",
      },
      skill1: {
        text: "白桃连签——嗖嗖嗖，一颗都别想溜走！",
        textJa: "ピーチ連串ショット——シュシュッと、ひとつも逃さないよ！",
      },
      victory: {
        text: "完美收网！回去串几根冰镇蜜桃奖励自己吧！",
        textJa: "パーフェクト！帰ったら冷たい桃串を自分へのご褒美にしよっと！",
      },
    },
  },
  caster: {
    name: "香草·雾瓶",
    codename: "VANILLA",
    title: "发酵湿地 · 漫香炼味师",
    voiceLines: {
      homeTap: {
        text: "呼啊……店长早安。今天的香草荚香气很醇厚，是个适合慢烘的好天气呢。",
        textJa: "ふぁ……店長、おはようございます。今日のバニラビーンズは香り豊かで、穏やかな日和ですね。",
      },
      homeTap2: {
        text: "好的香料不用大喊大叫，只要轻轻一喷，就能把整个街角都染上温柔的味道。",
        textJa: "良い香りは大声を上げなくても、そっとひと吹きするだけで街角まで優しく広がるんです。",
      },
      homeTap3: {
        text: "店长看起来有点累了……我往你领口喷一点点安神香草雾，别屏住呼吸哦。",
        textJa: "店長、少しお疲れのようですね……襟元に優しいバニラミストをひと吹き。深呼吸してくださいね。",
      },
      deploy: {
        text: "拔开软木塞……让浓郁的香草热雾散开吧。",
        textJa: "コルクを抜いて……濃いバニラの香霧を広げますね。",
      },
      select: {
        text: "嗯……要加浓一点香气吗？",
        textJa: "ん……もう少し香りを濃くしますか？",
      },
      skill1: {
        text: "香草漫雾——连最硬的铁壳也要在暖香里软化哦。",
        textJa: "バニラ・アロマミスト——硬い鉄の殻も、温かい香りでほぐれてしまいますよ。",
      },
      victory: {
        text: "刺鼻的铁锈味散干净了……嗯，还是甜品屋的味道最让人安心。",
        textJa: "鉄くさい匂いも消えましたね……うん、やっぱりお店の香りが一番落ち着きます。",
      },
    },
  },
  medic: {
    name: "鲜奶·泡花",
    codename: "CREAM",
    title: "糖霜公国 · 润色食疗师",
    voiceLines: {
      homeTap: {
        text: "店长早安！今天的新鲜淡奶油已经打发到刚刚好的软尖状态啦。",
        textJa: "店長、おはようございます！本日の生クリーム、ちょうどいいツノが立つまで泡立てましたよ。",
      },
      homeTap2: {
        text: "不管谁的糖衣被蹭花或者奶油化了一角，只要马上补上一朵裱花就能精神起来！",
        textJa: "誰かのアイシングが欠けたりクリームが溶けても、すぐに絞って直せば元通りになりますから！",
      },
      homeTap3: {
        text: "店长手背好像被烤盘烫红了一点点……来，让我帮你涂点冰凉的鲜奶润润吧。",
        textJa: "店長、手の甲が少しオーブンで赤くなっていますよ……ほら、冷たいクリームで手当てしますね。",
      },
      deploy: {
        text: "裱花袋装满啦，谁需要补妆就喊我一声！",
        textJa: "絞り袋は満タンです！お直しが必要な方は呼んでくださいね！",
      },
      select: {
        text: "在这里哦，请问哪位需要急救？",
        textJa: "こちらです、どなたが手当てを必要ですか？",
      },
      skill1: {
        text: "紧急裱花补妆——鲜奶油满满一朵，立刻恢复元气！",
        textJa: "緊急ホイップ手当——たっぷり生クリームで、すぐ元気になりますよ！",
      },
      victory: {
        text: "太好了，大家的卖相都漂漂亮亮的，今天也是满分营业！",
        textJa: "よかった、みんなの仕上がりもきれいなまま！今日も満点の営業でしたね！",
      },
    },
  },
  supporter: {
    name: "枫糖·慢滴",
    codename: "MAPLE",
    title: "盐海商盟 · 勾芡调味师",
    voiceLines: {
      homeTap: {
        text: "店长早呀……刚熬好的枫糖浆正冒着细泡泡，闻起来是不是很想打个盹？",
        textJa: "店長、おはよう……煮えたてのメープルシロップ、ぷくぷくしてて眠くなっちゃう香りだね。",
      },
      homeTap2: {
        text: "世上哪有那么急的事嘛，淋上一勺厚厚的拉丝糖浆，跑再快的人也得慢慢走。",
        textJa: "そんなに急ぐことなんてないのにね。とろーりシロップをひと掛けすれば、みんな歩幅がゆっくりになるよ。",
      },
      homeTap3: {
        text: "店长今天也跑前跑后辛苦啦，喝杯温温的枫糖牛奶，慢半拍也没关系的。",
        textJa: "店長も今日はバタバタお疲れさま。温かいメープルミルクを飲んで、少しゆっくりしようよ。",
      },
      deploy: {
        text: "别急别急，先尝尝这勺刚熬稠的琥珀枫糖吧。",
        textJa: "あわてない、あわてない。煮詰めた琥珀メープルをどうぞ。",
      },
      select: {
        text: "嗯？要我多淋一勺吗？",
        textJa: "んー？もうひと掛けしようか？",
      },
      skill1: {
        text: "慢火收汁——拉丝枫糖淋满地，脚步放慢点哦。",
        textJa: "とろ火のひとさじ——糸引くメープルで、足元ゆっくりしていってね。",
      },
      victory: {
        text: "嗯，收工啦……趁糖浆还没凝固，咱们慢慢收拾吧。",
        textJa: "うん、おしまい……シロップが固まる前に、のんびり片付けようか。",
      },
    },
  },
  specialist: {
    name: "葱油·翻勺",
    codename: "SCALLION",
    title: "盐海商盟 · 颠勺游厨",
    voiceLines: {
      homeTap: {
        text: "店长早！铁板已经烧热了，今天大伙儿的咸口早饭包在我身上！",
        textJa: "店長おはよう！鉄板はもうアツアツだぜ、みんなの塩系まかないは任せときな！",
      },
      homeTap2: {
        text: "颠勺的诀窍就两个字——趁热！不管是翻脆饼还是清门口路障，都得一铲到位！",
        textJa: "鍋返しのコツは「熱いうちに」の一言！サクサクの葱油餅も邪魔な缶詰も、ひと返しで決めるぜ！",
      },
      homeTap3: {
        text: "嘿店长，偷偷给你试吃一块我新烤的葱香酥饼，别告诉可颂我又蹭了她的烤炉啊！",
        textJa: "なあ店長、こっそり試作の葱サクサククッキー味見してみてよ！オーブン借りたのはクロワッサンには内緒な！",
      },
      deploy: {
        text: "宽铲热身完毕，挡路的家伙都给我让开！",
        textJa: "ワイドヘラの準備は万端、道を塞ぐヤツはどきな！",
      },
      select: {
        text: "怎么，要我翻哪一锅？",
        textJa: "おう、どの鍋をひっくり返すんだ？",
      },
      skill1: {
        text: "铁板大翻勺——统统给我飞远点吧！",
        textJa: "鉄板ワイド返し——まとめて向こうへ飛んでけ！",
      },
      victory: {
        text: "漂亮！锅气十足，收工去喝碗热汤啦！",
        textJa: "よっしゃ完璧！いい香ばしさだ、上がって熱いスープでも飲もうぜ！",
      },
    },
  },
};

export const DELIVERED_RIG_IDS = [
  ...Object.keys(STARTER_OPERATOR_PROFILES).map((role) => 'basic-' + role),
  'sera',
  'cayenne',
  'merlot',
  'anise',
  'ginger',
  'cassia',
  'cumin',
  'misha',
];

const DELIVERED_SKILL_LINES = {
  souffle: {
    skill2: {
      text: "浓霜急救——把最暖的鲜奶油全送到你身边，别怕哦！",
      textJa: "リッチクリーム・エマージェンシー！一番温かい生クリームをあなたに届けますね！",
    },
  },
  macaron: {
    skill2: {
      text: "双签齐射！左右两路一起锁定，天上地上都别想逃！",
      textJa: "ツインフルーツ・ボレー！左右まとめてロックオン、空も地面も逃さないよ！",
    },
  },
  pudding: {
    skill2: {
      text: "千层糖衣盾，层层叠起！大家尽管躲在我身后，绝不会漏过去一个！",
      textJa: "ミルフィーユ・シュガーシールド、何重にも重ねます！みなさん、わたしの後ろで安心してください！",
    },
  },
  blueberry: {
    skill2: {
      text: "凝缩黑巧——深邃可可魔力汇聚一点，再厚的糖霜铁壳也给我融化吧！",
      textJa: "コンデンス・ダークカカオ！濃密な魔力を一点に凝縮、どんな硬い殻も溶かしてみせるわ！",
    },
  },
  mint: {
    skill2: {
      text: "薄荷飓风牵引——清凉的气流向内卷起，都乖乖回到我身前吧！",
      textJa: "ミント・ハリケーンドロー！涼やかな気流でまとめて引き寄せて差し上げますわ！",
    },
  },
  sera: {
    skill3: {
      text: "黑盐破潮线！先把挡路的铁皮掀出去，再连着两排一起拍扁！",
      textJa: "ブラックソルト・タイドブレイク！邪魔な鉄皮を押し出して、まとめて二列とも叩き潰すわ！",
    },
  },
  cayenne: {
    skill3: {
      text: "炽焰环切——三道龙炎热刃齐扫，尝尝能把锡皮烧透的辣蜜火候吧！",
      textJa: "ブレイズ・リングスラッシュ！三方向の龍炎の刃で、錫の殻ごと芯まで焼き切ってあげるわ！",
    },
  },
};

const voiceUrls = import.meta.glob<string>([
  '../assets/audio/vo/basic-*/*/*.wav',
  '../assets/audio/vo/*/*/skill2_v2.wav',
  '../assets/audio/vo/sera/*/*.wav',
  '../assets/audio/vo/cayenne/*/*.wav',
], { eager: true, query: '?url', import: 'default' });

function withVoiceAudio(assetId: string, fileName: string, line: VoiceLineDef): VoiceLineDef {
  const zh = voiceUrls[`../assets/audio/vo/${assetId}/zh/${fileName}.wav`];
  const ja = voiceUrls[`../assets/audio/vo/${assetId}/ja/${fileName}.wav`];
  if (!zh || !ja) throw new Error(`Incomplete bilingual voice delivery: ${assetId}/${fileName}`);
  return { ...line, audioUrls: { zh, ja } };
}

export function getStarterVoiceLines(role: OperatorRole): Record<StarterVoiceSlot, VoiceLineDef> {
  const lines = STARTER_OPERATOR_PROFILES[role].voiceLines;
  return {
    homeTap: withVoiceAudio('basic-' + role, 'homeTap', lines.homeTap),
    homeTap2: withVoiceAudio('basic-' + role, 'homeTap2', lines.homeTap2),
    homeTap3: withVoiceAudio('basic-' + role, 'homeTap3', lines.homeTap3),
    deploy: withVoiceAudio('basic-' + role, 'deploy', lines.deploy),
    select: withVoiceAudio('basic-' + role, 'select', lines.select),
    skill1: withVoiceAudio('basic-' + role, 'skill1', lines.skill1),
    victory: withVoiceAudio('basic-' + role, 'victory', lines.victory),
  };
}

type Skill2VoiceAsset = 'souffle' | 'macaron' | 'pudding' | 'blueberry' | 'mint';
type EliteVoiceAsset = 'sera' | 'cayenne';

export function getUpdatedSkill2Voice(assetId: Skill2VoiceAsset): VoiceLineDef {
  return withVoiceAudio(assetId, 'skill2_v2', DELIVERED_SKILL_LINES[assetId].skill2);
}

export function getEliteVoiceLines(
  assetId: EliteVoiceAsset,
  lines: Record<Exclude<VoiceLineSlot, 'skill3'>, VoiceLineDef>,
): Record<VoiceLineSlot, VoiceLineDef> {
  return {
    homeTap: withVoiceAudio(assetId, 'homeTap', lines.homeTap),
    homeTap2: withVoiceAudio(assetId, 'homeTap2', lines.homeTap2),
    homeTap3: withVoiceAudio(assetId, 'homeTap3', lines.homeTap3),
    deploy: withVoiceAudio(assetId, 'deploy', lines.deploy),
    select: withVoiceAudio(assetId, 'select', lines.select),
    skill1: withVoiceAudio(assetId, 'skill1', lines.skill1),
    skill2: withVoiceAudio(assetId, 'skill2', lines.skill2),
    skill3: withVoiceAudio(assetId, 'skill3', DELIVERED_SKILL_LINES[assetId].skill3),
    victory: withVoiceAudio(assetId, 'victory', lines.victory),
  };
}
