import * as THREE from 'three';
import { FloorMaterial } from '../types/floorplan';

const textureCache = new Map<string, THREE.CanvasTexture>();

function makeTexture(
  key: string,
  size: number,
  draw: (ctx: CanvasRenderingContext2D, size: number) => void,
  repeat = 2
): THREE.CanvasTexture {
  const cacheKey = `${key}_${repeat}`;
  const cached = textureCache.get(cacheKey);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  textureCache.set(cacheKey, tex);
  return tex;
}

export function getFloorTexture(material: FloorMaterial, widthM: number, depthM: number): THREE.CanvasTexture {
  const rep = Math.max(1, Math.round(Math.max(widthM, depthM) / 1.8));
  switch (material) {
    case 'hardwood':
      return makeTexture(
        'hardwood',
        256,
        (ctx, s) => {
          ctx.fillStyle = '#b98b5c';
          ctx.fillRect(0, 0, s, s);
          const planks = 6;
          const pw = s / planks;
          for (let i = 0; i < planks; i++) {
            const shade = (i % 3) * 8 - 8;
            ctx.fillStyle = `rgb(${180 + shade}, ${134 + shade}, ${88 + shade})`;
            ctx.fillRect(i * pw, 0, pw - 2, s);
            // Wood grain lines
            ctx.strokeStyle = 'rgba(92, 58, 28, 0.16)';
            ctx.lineWidth = 1;
            for (let g = 0; g < 10; g++) {
              const gx = i * pw + ((g * 7 + i * 3) % (pw - 4)) + 2;
              ctx.beginPath();
              ctx.moveTo(gx, 0);
              ctx.lineTo(gx + Math.sin(g) * 2, s);
              ctx.stroke();
            }
            // Plank stagger joint
            const jointY = ((i * 83) % (s - 40)) + 20;
            ctx.fillStyle = 'rgba(72, 46, 22, 0.45)';
            ctx.fillRect(i * pw, jointY, pw, 2);
          }
        },
        rep
      );
    case 'tile':
      return makeTexture(
        'tile',
        256,
        (ctx, s) => {
          ctx.fillStyle = '#e2e8f0';
          ctx.fillRect(0, 0, s, s);
          const cells = 4;
          const cw = s / cells;
          for (let y = 0; y < cells; y++) {
            for (let x = 0; x < cells; x++) {
              const tone = 236 + ((x + y) % 2) * 8;
              ctx.fillStyle = `rgb(${tone}, ${tone + 2}, ${tone + 5})`;
              ctx.fillRect(x * cw + 2, y * cw + 2, cw - 4, cw - 4);
            }
          }
        },
        rep
      );
    case 'marble':
      return makeTexture(
        'marble',
        256,
        (ctx, s) => {
          ctx.fillStyle = '#f1f5f9';
          ctx.fillRect(0, 0, s, s);
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
          ctx.lineWidth = 2;
          for (let i = 0; i < 6; i++) {
            ctx.beginPath();
            ctx.moveTo(0, (i * s) / 6);
            ctx.bezierCurveTo(s * 0.3, i * 40 + 25, s * 0.7, i * 40 - 15, s, (i * s) / 6 + 18);
            ctx.stroke();
          }
          // Subtle large tile grout
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.3)';
          ctx.lineWidth = 2;
          ctx.strokeRect(0, 0, s / 2, s / 2);
          ctx.strokeRect(s / 2, s / 2, s / 2, s / 2);
        },
        rep
      );
    case 'carpet':
      return makeTexture(
        'carpet',
        128,
        (ctx, s) => {
          ctx.fillStyle = '#cbd5e1';
          ctx.fillRect(0, 0, s, s);
          for (let i = 0; i < 900; i++) {
            const x = (i * 37) % s;
            const y = (i * 53) % s;
            ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.2)' : 'rgba(100,116,139,0.16)';
            ctx.fillRect(x, y, 2, 2);
          }
        },
        rep * 2
      );
    case 'deck':
      return makeTexture(
        'deck',
        256,
        (ctx, s) => {
          ctx.fillStyle = '#9a6b43';
          ctx.fillRect(0, 0, s, s);
          const slats = 8;
          const sw = s / slats;
          for (let i = 0; i < slats; i++) {
            ctx.fillStyle = i % 2 === 0 ? '#a17148' : '#94663f';
            ctx.fillRect(0, i * sw + 2, s, sw - 4);
            ctx.fillStyle = '#47301e';
            ctx.fillRect(0, i * sw, s, 2);
          }
        },
        rep
      );
    case 'concrete':
    default:
      return makeTexture(
        'concrete',
        128,
        (ctx, s) => {
          ctx.fillStyle = '#94a3b8';
          ctx.fillRect(0, 0, s, s);
          for (let i = 0; i < 600; i++) {
            const x = (i * 29) % s;
            const y = (i * 61) % s;
            ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.08)';
            ctx.fillRect(x, y, 3, 3);
          }
        },
        rep
      );
  }
}
