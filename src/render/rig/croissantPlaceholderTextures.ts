import { Texture } from 'pixi.js';

export interface RigPartAssetEntry {
  partId: string;
  label: string;
  /** Data URL or imported PNG URL, usable in both Pixi Texture.from and UI thumbnails */
  imageUrl: string;
  texture: Texture;
}

const OUTLINE = '#5C3D2E';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to acquire 2D canvas context for rig part texture');
  }
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  return [canvas, ctx];
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function drawHeadPart(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(220, 210);
  // Warm cream-blonde front hair crown
  ctx.fillStyle = '#F6C978';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 6.5;

  // Back hair frame silhouette behind ears
  roundRectPath(ctx, 24, 24, 172, 152, 66);
  ctx.fill();
  ctx.stroke();

  // Soft chibi squishy face
  ctx.fillStyle = '#FFEFE0';
  roundRectPath(ctx, 36, 54, 148, 128, 60);
  ctx.fill();
  ctx.stroke();

  // Squishy cheek highlight & blush
  ctx.fillStyle = '#FF9E9E';
  ctx.globalAlpha = 0.65;
  ctx.beginPath();
  ctx.ellipse(66, 134, 15, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(154, 134, 15, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  // Big Trickcal-style amber eyes
  for (const ex of [82, 138]) {
    ctx.fillStyle = '#4A2B1B';
    ctx.beginPath();
    ctx.ellipse(ex, 114, 11, 14, 0, 0, Math.PI * 2);
    ctx.fill();

    // Warm honey iris gradient
    ctx.fillStyle = '#D97706';
    ctx.beginPath();
    ctx.ellipse(ex, 118, 7.5, 8.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Glossy eye catchlights
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(ex - 4, 108, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ex + 3.5, 121, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Cute W-shaped catlike pastry smile
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 4.2;
  ctx.beginPath();
  ctx.moveTo(98, 139);
  ctx.quadraticCurveTo(104, 147, 110, 140);
  ctx.quadraticCurveTo(116, 147, 122, 139);
  ctx.stroke();

  // Fluffy bangs
  ctx.fillStyle = '#F7CF86';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 5.5;
  ctx.beginPath();
  ctx.moveTo(30, 82);
  ctx.quadraticCurveTo(54, 24, 110, 24);
  ctx.quadraticCurveTo(166, 24, 190, 82);
  ctx.quadraticCurveTo(170, 96, 152, 74);
  ctx.quadraticCurveTo(136, 98, 116, 72);
  ctx.quadraticCurveTo(96, 98, 76, 74);
  ctx.quadraticCurveTo(56, 96, 30, 82);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Hair shine arc
  ctx.strokeStyle = '#FFF9E2';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(110, 56, 44, Math.PI * 1.15, Math.PI * 1.6);
  ctx.stroke();

  return c;
}

function drawHairBackPart(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(160, 170);
  ctx.fillStyle = '#E5B05A';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 6.5;

  ctx.beginPath();
  ctx.moveTo(118, 28);
  ctx.bezierCurveTo(44, 18, 18, 74, 34, 132);
  ctx.quadraticCurveTo(54, 156, 84, 142);
  ctx.quadraticCurveTo(106, 154, 128, 126);
  ctx.bezierCurveTo(142, 86, 136, 42, 118, 28);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Warm cream curl highlight
  ctx.fillStyle = '#F6C978';
  ctx.beginPath();
  ctx.ellipse(72, 80, 20, 34, 0.25, 0, Math.PI * 2);
  ctx.fill();

  return c;
}

function drawHatPart(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(180, 96);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 6;

  // Golden flaky croissant crown
  ctx.fillStyle = '#F59E0B';
  ctx.beginPath();
  ctx.ellipse(90, 56, 68, 24, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#FBBF24';
  ctx.beginPath();
  ctx.ellipse(90, 48, 46, 22, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Segment lines of croissant
  ctx.beginPath();
  ctx.moveTo(62, 30);
  ctx.quadraticCurveTo(58, 52, 66, 70);
  ctx.moveTo(118, 30);
  ctx.quadraticCurveTo(122, 52, 114, 70);
  ctx.stroke();

  // Icing glaze & mint leaf accent
  ctx.fillStyle = '#FFFDF7';
  ctx.beginPath();
  ctx.ellipse(90, 35, 22, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#6EE7B7';
  ctx.beginPath();
  ctx.ellipse(116, 26, 11, 6, -0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  return c;
}

function drawTorsoPart(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(160, 140);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 6;

  // Caramel capelet / skirt silhouette
  ctx.fillStyle = '#E59856';
  ctx.beginPath();
  ctx.moveTo(46, 24);
  ctx.lineTo(114, 24);
  ctx.quadraticCurveTo(138, 86, 134, 120);
  ctx.quadraticCurveTo(80, 132, 26, 120);
  ctx.quadraticCurveTo(22, 86, 46, 24);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // White pastry apron front
  ctx.fillStyle = '#FFFBF5';
  roundRectPath(ctx, 50, 30, 60, 82, 18);
  ctx.fill();
  ctx.stroke();

  // Cute strawberry-amber bow ribbon
  ctx.fillStyle = '#FB7185';
  ctx.beginPath();
  ctx.ellipse(68, 42, 13, 8, -0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(92, 42, 13, 8, 0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#FACC15';
  ctx.beginPath();
  ctx.arc(80, 42, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Apron hem scallops
  ctx.fillStyle = '#FDE68A';
  for (const bx of [62, 80, 98]) {
    ctx.beginPath();
    ctx.arc(bx, 102, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  return c;
}

function drawArmPart(isFront: boolean): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(80, 100);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 5.5;

  // Puffy sleeve
  ctx.fillStyle = isFront ? '#FFFDF9' : '#F3DFC8';
  ctx.beginPath();
  ctx.ellipse(40, 28, 20, 18, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Forearm & mitten hand
  ctx.fillStyle = isFront ? '#FFEFE0' : '#F6DFCA';
  roundRectPath(ctx, 27, 36, 26, 46, 13);
  ctx.fill();
  ctx.stroke();

  // Caramel cuff
  ctx.fillStyle = '#E59856';
  roundRectPath(ctx, 26, 48, 28, 10, 5);
  ctx.fill();
  ctx.stroke();

  return c;
}

function drawLegPart(isFront: boolean): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(76, 86);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 5.5;

  // Socks
  ctx.fillStyle = isFront ? '#FFFDF9' : '#EDE2D3';
  roundRectPath(ctx, 24, 10, 28, 42, 10);
  ctx.fill();
  ctx.stroke();

  // Caramel boot
  ctx.fillStyle = isFront ? '#B45309' : '#92400E';
  ctx.beginPath();
  ctx.roundRect(18, 44, 42, 28, 12);
  ctx.fill();
  ctx.stroke();

  // Gold buckle
  ctx.fillStyle = '#FDE68A';
  roundRectPath(ctx, 30, 48, 14, 8, 3);
  ctx.fill();

  return c;
}

function drawShieldPart(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(120, 120);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 6;

  // Biscuit outer rim
  ctx.fillStyle = '#F59E0B';
  ctx.beginPath();
  ctx.arc(60, 60, 46, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Butter cream inner disc
  ctx.fillStyle = '#FEF3C7';
  ctx.beginPath();
  ctx.arc(60, 60, 32, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Cute star emblem
  ctx.fillStyle = '#FB7185';
  ctx.beginPath();
  ctx.arc(60, 60, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  return c;
}

function drawWeaponPart(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(160, 160);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 5.5;

  ctx.save();
  ctx.translate(36, 124);
  ctx.rotate(-Math.PI / 4);

  // Golden caramel blade
  ctx.fillStyle = '#FDE68A';
  ctx.beginPath();
  ctx.moveTo(0, -14);
  ctx.lineTo(106, -18);
  ctx.quadraticCurveTo(132, 0, 106, 18);
  ctx.lineTo(0, 14);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Cream edge highlight
  ctx.fillStyle = '#FFFFFF';
  ctx.globalAlpha = 0.7;
  roundRectPath(ctx, 14, -10, 88, 6, 3);
  ctx.fill();
  ctx.globalAlpha = 1;

  // Waffle crossguard
  ctx.fillStyle = '#D97706';
  roundRectPath(ctx, -10, -24, 16, 48, 7);
  ctx.fill();
  ctx.stroke();

  // Handle
  ctx.fillStyle = '#78350F';
  roundRectPath(ctx, -32, -8, 24, 16, 6);
  ctx.fill();
  ctx.stroke();

  ctx.restore();
  return c;
}

const PART_SPECS: { partId: string; label: string; draw: () => HTMLCanvasElement }[] = [
  { partId: 'head', label: '头部五官 (head)', draw: drawHeadPart },
  { partId: 'hairBack', label: '后发卷尾 (hairBack)', draw: drawHairBackPart },
  { partId: 'hat', label: '可颂发饰 (hat)', draw: drawHatPart },
  { partId: 'torso', label: '裙装躯干 (torso)', draw: drawTorsoPart },
  { partId: 'armBack', label: '副手左臂 (armBack)', draw: () => drawArmPart(false) },
  { partId: 'shield', label: '黄油圆盾 (shield)', draw: drawShieldPart },
  { partId: 'armFront', label: '主手右臂 (armFront)', draw: () => drawArmPart(true) },
  { partId: 'weapon', label: '焦糖黄油剑 (weapon)', draw: drawWeaponPart },
  { partId: 'legBack', label: '后腿小靴 (legBack)', draw: () => drawLegPart(false) },
  { partId: 'legFront', label: '前腿小靴 (legFront)', draw: () => drawLegPart(true) },
];

export function createCroissantPartAssets(
  customUrls?: Partial<Record<string, string>>,
): Record<string, RigPartAssetEntry> {
  const result: Record<string, RigPartAssetEntry> = {};

  for (const spec of PART_SPECS) {
    const customUrl = customUrls?.[spec.partId];
    if (customUrl) {
      result[spec.partId] = {
        partId: spec.partId,
        label: spec.label,
        imageUrl: customUrl,
        texture: Texture.from(customUrl),
      };
      continue;
    }

    const canvas = spec.draw();
    const imageUrl = canvas.toDataURL('image/png');
    result[spec.partId] = {
      partId: spec.partId,
      label: spec.label,
      imageUrl,
      texture: Texture.from(canvas),
    };
  }

  return result;
}
