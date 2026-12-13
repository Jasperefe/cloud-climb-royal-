import * as THREE from 'three';
import { PlatformKind } from './types';

export interface ProceduralTextures {
  platformTop: Record<PlatformKind, THREE.CanvasTexture>;
  platformBump: THREE.CanvasTexture;
  platformRoughness: THREE.CanvasTexture;
  windmillStripe: THREE.CanvasTexture;
  softGlow: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
}

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeColorTex(canvas: HTMLCanvasElement, repeat = 1): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function drawCrispBevelFrame(ctx: CanvasRenderingContext2D, S: number, inset: number): void {
  // Top-left bright specular bevel edge
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(inset, S - inset);
  ctx.lineTo(inset, inset);
  ctx.lineTo(S - inset, inset);
  ctx.stroke();

  // Bottom-right crisp shadow bevel edge
  ctx.strokeStyle = 'rgba(22, 33, 58, 0.24)';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(S - inset, inset);
  ctx.lineTo(S - inset, S - inset);
  ctx.lineTo(inset, S - inset);
  ctx.stroke();
}

function createNormalPlatformTop(): THREE.CanvasTexture {
  const S = 512;
  const [canvas, ctx] = makeCanvas(S);

  // Clean vector sunlit neutral base (tinted by material.color)
  const grad = ctx.createRadialGradient(S * 0.42, S * 0.38, S * 0.05, S * 0.5, S * 0.5, S * 0.74);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.65, '#f4f7fc');
  grad.addColorStop(1, '#d3dfef');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, S, S);

  // Subtle tactile clean-vector grip dot matrix inside deck
  ctx.fillStyle = 'rgba(24, 38, 68, 0.065)';
  const step = 44;
  for (let y = 84; y <= S - 84; y += step) {
    for (let x = 84; x <= S - 84; x += step) {
      if (Math.abs(x - S * 0.5) < 18 || Math.abs(y - S * 0.5) < 18) continue;
      ctx.beginPath();
      ctx.arc(x, y, 4.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Crisp double-framed clean-vector deck inlay
  drawCrispBevelFrame(ctx, S, 18);

  ctx.strokeStyle = 'rgba(24, 38, 68, 0.19)';
  ctx.lineWidth = 5;
  ctx.strokeRect(32, 32, S - 64, S - 64);

  // Crisp 2x2 beveled tile seam + highlight
  ctx.strokeStyle = 'rgba(24, 38, 68, 0.16)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(S * 0.5, 34);
  ctx.lineTo(S * 0.5, S - 34);
  ctx.moveTo(34, S * 0.5);
  ctx.lineTo(S - 34, S * 0.5);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(S * 0.5 + 4, 36);
  ctx.lineTo(S * 0.5 + 4, S - 36);
  ctx.moveTo(36, S * 0.5 + 4);
  ctx.lineTo(S - 36, S * 0.5 + 4);
  ctx.stroke();

  // Center diamond medallion inlay
  ctx.save();
  ctx.translate(S * 0.5, S * 0.5);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.strokeStyle = 'rgba(24, 38, 68, 0.18)';
  ctx.lineWidth = 4;
  ctx.fillRect(-16, -16, 32, 32);
  ctx.strokeRect(-16, -16, 32, 32);
  ctx.restore();

  // Crisp corner rivets with dark recess + bright specular center
  const pts = [
    [56, 56],
    [S - 56, 56],
    [56, S - 56],
    [S - 56, S - 56],
  ];
  for (const [x, y] of pts) {
    ctx.fillStyle = 'rgba(24, 38, 68, 0.24)';
    ctx.beginPath();
    ctx.arc(x, y, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.beginPath();
    ctx.arc(x - 1.5, y - 1.5, 9.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Crisp outer rim frame
  ctx.strokeStyle = 'rgba(24, 38, 68, 0.22)';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, S - 10, S - 10);

  return finalizeColorTex(canvas);
}

function createLobbyPlatformTop(): THREE.CanvasTexture {
  const S = 512;
  const [canvas, ctx] = makeCanvas(S);

  // Soft warm-ivory sky plaza (not blown-out pure white)
  const grad = ctx.createRadialGradient(S * 0.5, S * 0.5, S * 0.05, S * 0.5, S * 0.5, S * 0.72);
  grad.addColorStop(0, '#fcfdff');
  grad.addColorStop(0.65, '#eef5ff');
  grad.addColorStop(1, '#d8e6f8');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, S, S);

  // Crisp 4x4 architectural paving tiles
  ctx.strokeStyle = 'rgba(38, 128, 210, 0.20)';
  ctx.lineWidth = 4;
  for (let i = 1; i < 4; i++) {
    const p = (S / 4) * i;
    ctx.beginPath();
    ctx.moveTo(p, 24);
    ctx.lineTo(p, S - 24);
    ctx.moveTo(24, p);
    ctx.lineTo(S - 24, p);
    ctx.stroke();
  }

  // Center sky-blue + gold compass medallion
  ctx.strokeStyle = 'rgba(38, 162, 240, 0.48)';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(S * 0.5, S * 0.5, S * 0.28, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(245, 180, 24, 0.68)';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(S * 0.5, S * 0.5, S * 0.21, 0, Math.PI * 2);
  ctx.stroke();

  // Compass cardinal ticks
  ctx.strokeStyle = 'rgba(38, 162, 240, 0.42)';
  ctx.lineWidth = 6;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(S * 0.5 + Math.cos(a) * S * 0.22, S * 0.5 + Math.sin(a) * S * 0.22);
    ctx.lineTo(S * 0.5 + Math.cos(a) * S * 0.27, S * 0.5 + Math.sin(a) * S * 0.27);
    ctx.stroke();
  }

  drawCrispBevelFrame(ctx, S, 16);

  // Outer plaza border
  ctx.strokeStyle = 'rgba(38, 162, 240, 0.34)';
  ctx.lineWidth = 14;
  ctx.strokeRect(20, 20, S - 40, S - 40);

  return finalizeColorTex(canvas);
}

function createMovingPlatformTop(): THREE.CanvasTexture {
  const S = 512;
  const [canvas, ctx] = makeCanvas(S);

  const grad = ctx.createLinearGradient(0, 0, 0, S);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.5, '#f5f9ff');
  grad.addColorStop(1, '#dde8f7');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, S, S);

  // Crisp directional chevrons with bold shadow + bright highlight
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const offset of [-98, 0, 98]) {
    ctx.strokeStyle = 'rgba(22, 33, 58, 0.28)';
    ctx.lineWidth = 24;
    ctx.beginPath();
    ctx.moveTo(S * 0.5 - 78, S * 0.5 + offset + 38);
    ctx.lineTo(S * 0.5, S * 0.5 + offset - 38);
    ctx.lineTo(S * 0.5 + 78, S * 0.5 + offset + 38);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.82)';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(S * 0.5 - 78, S * 0.5 + offset + 33);
    ctx.lineTo(S * 0.5, S * 0.5 + offset - 43);
    ctx.lineTo(S * 0.5 + 78, S * 0.5 + offset + 33);
    ctx.stroke();
  }

  drawCrispBevelFrame(ctx, S, 18);

  // Crisp inner trim
  ctx.strokeStyle = 'rgba(22, 33, 58, 0.22)';
  ctx.lineWidth = 6;
  ctx.strokeRect(32, 32, S - 64, S - 64);

  return finalizeColorTex(canvas);
}

function createDisappearingPlatformTop(): THREE.CanvasTexture {
  const S = 512;
  const [canvas, ctx] = makeCanvas(S);

  ctx.fillStyle = '#fff5f7';
  ctx.fillRect(0, 0, S, S);

  // Bold diagonal clean-vector hazard stripes
  ctx.save();
  ctx.fillStyle = 'rgba(30, 24, 52, 0.24)';
  const stripeW = 50;
  for (let x = -S; x < S * 2; x += stripeW * 2) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + stripeW, 0);
    ctx.lineTo(x + stripeW - S, S);
    ctx.lineTo(x - S, S);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Dashed bright warning inner border
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
  ctx.lineWidth = 16;
  ctx.setLineDash([36, 18]);
  ctx.strokeRect(26, 26, S - 52, S - 52);
  ctx.setLineDash([]);

  drawCrispBevelFrame(ctx, S, 10);

  return finalizeColorTex(canvas);
}

function createCheckpointPlatformTop(): THREE.CanvasTexture {
  const S = 512;
  const [canvas, ctx] = makeCanvas(S);

  const grad = ctx.createRadialGradient(S * 0.5, S * 0.5, 16, S * 0.5, S * 0.5, S * 0.68);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.7, '#ebf6ff');
  grad.addColorStop(1, '#d2e8ff');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, S, S);

  // Concentric glowing cyan-mint landing pad rings
  ctx.strokeStyle = 'rgba(24, 168, 240, 0.62)';
  ctx.lineWidth = 22;
  ctx.beginPath();
  ctx.arc(S * 0.5, S * 0.5, S * 0.35, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(16, 217, 152, 0.58)';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(S * 0.5, S * 0.5, S * 0.23, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = 'rgba(56, 189, 248, 0.24)';
  ctx.beginPath();
  ctx.arc(S * 0.5, S * 0.5, S * 0.14, 0, Math.PI * 2);
  ctx.fill();

  // Crisp corner bracket accents
  ctx.strokeStyle = 'rgba(24, 168, 240, 0.68)';
  ctx.lineWidth = 12;
  const b = 28;
  const len = 62;
  for (const [cx, cy, sx, sy] of [
    [b, b, 1, 1],
    [S - b, b, -1, 1],
    [b, S - b, 1, -1],
    [S - b, S - b, -1, -1],
  ]) {
    ctx.beginPath();
    ctx.moveTo(cx + sx * len, cy);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx, cy + sy * len);
    ctx.stroke();
  }

  drawCrispBevelFrame(ctx, S, 12);

  return finalizeColorTex(canvas);
}

function createSummitPlatformTop(): THREE.CanvasTexture {
  const S = 512;
  const [canvas, ctx] = makeCanvas(S);

  const grad = ctx.createRadialGradient(S * 0.5, S * 0.5, 10, S * 0.5, S * 0.5, S * 0.68);
  grad.addColorStop(0, '#fff7cc');
  grad.addColorStop(0.5, '#ffdf66');
  grad.addColorStop(1, '#e8a818');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, S, S);

  // Radial royal sunburst rays
  ctx.save();
  ctx.translate(S * 0.5, S * 0.5);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.36)';
  const rays = 12;
  for (let i = 0; i < rays; i++) {
    ctx.rotate((Math.PI * 2) / rays);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-22, -S * 0.65);
    ctx.lineTo(22, -S * 0.65);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Crisp ivory inner border + gold trim
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.94)';
  ctx.lineWidth = 18;
  ctx.strokeRect(20, 20, S - 40, S - 40);
  ctx.strokeStyle = 'rgba(180, 105, 12, 0.32)';
  ctx.lineWidth = 6;
  ctx.strokeRect(34, 34, S - 68, S - 68);

  return finalizeColorTex(canvas);
}

function createPlatformBumpTexture(): THREE.CanvasTexture {
  const S = 512;
  const [canvas, ctx] = makeCanvas(S);

  ctx.fillStyle = '#c8c8c8';
  ctx.fillRect(0, 0, S, S);

  // Crisper recessed border and 2x2 bevel grooves
  ctx.strokeStyle = '#404040';
  ctx.lineWidth = 14;
  ctx.strokeRect(20, 20, S - 40, S - 40);

  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(S * 0.5, 24);
  ctx.lineTo(S * 0.5, S - 24);
  ctx.moveTo(24, S * 0.5);
  ctx.lineTo(S - 24, S * 0.5);
  ctx.stroke();

  // Raised bevel highlights next to grooves
  ctx.strokeStyle = '#f8f8f8';
  ctx.lineWidth = 6;
  ctx.strokeRect(32, 32, S - 64, S - 64);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function createPlatformRoughnessTexture(): THREE.CanvasTexture {
  const S = 256;
  const [canvas, ctx] = makeCanvas(S);

  // Glossy outer beveled border (darker = lower roughness = crisp edge gleam)
  ctx.fillStyle = '#383838';
  ctx.fillRect(0, 0, S, S);

  // Satin-matte interior deck pad (prevents white/yellow glare washout)
  ctx.fillStyle = '#a8a8a8';
  ctx.fillRect(18, 18, S - 36, S - 36);

  // Slightly shinier tile seam bevels
  ctx.strokeStyle = '#5a5a5a';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(S * 0.5, 18);
  ctx.lineTo(S * 0.5, S - 18);
  ctx.moveTo(18, S * 0.5);
  ctx.lineTo(S - 18, S * 0.5);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function createWindmillStripeTexture(): THREE.CanvasTexture {
  const S = 256;
  const [canvas, ctx] = makeCanvas(S);

  ctx.fillStyle = '#ff4466';
  ctx.fillRect(0, 0, S, S);

  ctx.fillStyle = '#fff5f7';
  const w = 32;
  for (let x = -S; x < S * 2; x += w * 2) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + w, 0);
    ctx.lineTo(x + w - S * 0.5, S);
    ctx.lineTo(x - S * 0.5, S);
    ctx.closePath();
    ctx.fill();
  }

  return finalizeColorTex(canvas, 2);
}

function createSoftGlowTexture(): THREE.CanvasTexture {
  const S = 128;
  const [canvas, ctx] = makeCanvas(S);
  const grad = ctx.createRadialGradient(S * 0.5, S * 0.5, 0, S * 0.5, S * 0.5, S * 0.5);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.28, 'rgba(255, 248, 220, 0.82)');
  grad.addColorStop(0.65, 'rgba(255, 215, 130, 0.25)');
  grad.addColorStop(1, 'rgba(255, 200, 100, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, S, S);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const S = 128;
  const [canvas, ctx] = makeCanvas(S);
  const grad = ctx.createRadialGradient(S * 0.5, S * 0.5, 0, S * 0.5, S * 0.5, S * 0.5);
  grad.addColorStop(0, 'rgba(18, 28, 52, 0.92)');
  grad.addColorStop(0.45, 'rgba(18, 28, 52, 0.58)');
  grad.addColorStop(0.76, 'rgba(18, 28, 52, 0.16)');
  grad.addColorStop(1, 'rgba(18, 28, 52, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, S, S);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createBoostPlatformTop(): THREE.CanvasTexture {
  const S = 512;
  const [canvas, ctx] = makeCanvas(S);
  const grad = ctx.createRadialGradient(S * 0.5, S * 0.5, 24, S * 0.5, S * 0.5, S * 0.55);
  grad.addColorStop(0, '#fffef2');
  grad.addColorStop(0.42, '#ffe066');
  grad.addColorStop(0.82, '#ffb703');
  grad.addColorStop(1, '#f59e0b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, S, S);

  // Crisp vector concentric spring rings
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(S * 0.5, S * 0.5, 168, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#10d998';
  ctx.lineWidth = 16;
  ctx.beginPath();
  ctx.arc(S * 0.5, S * 0.5, 118, 0, Math.PI * 2);
  ctx.stroke();

  // Upward double chevron in center
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 22;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const offsetY of [-26, 26]) {
    ctx.beginPath();
    ctx.moveTo(S * 0.5 - 64, S * 0.5 + offsetY + 24);
    ctx.lineTo(S * 0.5, S * 0.5 + offsetY - 34);
    ctx.lineTo(S * 0.5 + 64, S * 0.5 + offsetY + 24);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function createTrampolinePlatformTop(): THREE.CanvasTexture {
  const S = 512;
  const [canvas, ctx] = makeCanvas(S);

  // Vivid playful magenta-coral to sunny-gold spring pad gradient
  const grad = ctx.createRadialGradient(S * 0.5, S * 0.5, 18, S * 0.5, S * 0.5, S * 0.56);
  grad.addColorStop(0, '#fff9db');
  grad.addColorStop(0.28, '#ff4d94');
  grad.addColorStop(0.62, '#7c3aed');
  grad.addColorStop(1, '#06b6d4');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, S, S);

  // Bright concentric bullseye trampoline rings
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 18;
  ctx.beginPath();
  ctx.arc(S * 0.5, S * 0.5, 194, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#ffe066';
  ctx.lineWidth = 16;
  ctx.beginPath();
  ctx.arc(S * 0.5, S * 0.5, 134, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 12;
  ctx.beginPath();
  ctx.arc(S * 0.5, S * 0.5, 76, 0, Math.PI * 2);
  ctx.stroke();

  // Playful center 5-point star emblem
  ctx.save();
  ctx.translate(S * 0.5, S * 0.5);
  ctx.fillStyle = '#ffe066';
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 6;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 48 : 22;
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function createSwayingCloudPlatformTop(): THREE.CanvasTexture {
  const S = 512;
  const [canvas, ctx] = makeCanvas(S);

  // Soft snowy-white to airy sky-blue cloud cushion
  const grad = ctx.createRadialGradient(S * 0.45, S * 0.42, 20, S * 0.5, S * 0.5, S * 0.62);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.6, '#e6f6ff');
  grad.addColorStop(1, '#bae6fd');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, S, S);

  // Soft scalloped cloud-puff border rings
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  const puffs = 12;
  for (let i = 0; i < puffs; i++) {
    const a = (i / puffs) * Math.PI * 2;
    const cx = S * 0.5 + Math.cos(a) * 188;
    const cy = S * 0.5 + Math.sin(a) * 188;
    ctx.beginPath();
    ctx.arc(cx, cy, 46, 0, Math.PI * 2);
    ctx.fill();
  }

  // Playful sky-blue swirling wind ribbons in center
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';
  for (const dy of [-54, 0, 54]) {
    ctx.beginPath();
    ctx.moveTo(S * 0.25, S * 0.5 + dy);
    ctx.bezierCurveTo(S * 0.40, S * 0.5 + dy - 26, S * 0.60, S * 0.5 + dy + 26, S * 0.75, S * 0.5 + dy);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function createConveyorPlatformTop(): THREE.CanvasTexture {
  const S = 512;
  const [canvas, ctx] = makeCanvas(S);

  // Electric teal-cyan sleek conveyor belt surface
  const grad = ctx.createLinearGradient(0, 0, 0, S);
  grad.addColorStop(0, '#0f2942');
  grad.addColorStop(0.5, '#134e6f');
  grad.addColorStop(1, '#0f2942');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, S, S);

  // Side speed rails
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(14, 0, 22, S);
  ctx.fillRect(S - 36, 0, 22, S);
  ctx.fillStyle = '#e0f7ff';
  ctx.fillRect(20, 0, 8, S);
  ctx.fillRect(S - 28, 0, 8, S);

  // Bold bright glowing forward chevrons (pointing toward +Y in canvas = +Z in mesh local space)
  const drawChevron = (cy: number, alpha: number) => {
    ctx.save();
    ctx.strokeStyle = `rgba(34, 211, 238, ${alpha})`;
    ctx.lineWidth = 34;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(S * 0.22, cy - 42);
    ctx.lineTo(S * 0.50, cy + 44);
    ctx.lineTo(S * 0.78, cy - 42);
    ctx.stroke();

    ctx.strokeStyle = `rgba(255, 255, 255, ${alpha * 0.95})`;
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.moveTo(S * 0.22, cy - 42);
    ctx.lineTo(S * 0.50, cy + 44);
    ctx.lineTo(S * 0.78, cy - 42);
    ctx.stroke();
    ctx.restore();
  };

  drawChevron(S * 0.22, 0.88);
  drawChevron(S * 0.52, 1.0);
  drawChevron(S * 0.82, 0.88);

  return finalizeColorTex(canvas);
}

function createSeesawPlatformTop(): THREE.CanvasTexture {
  const S = 512;
  const [canvas, ctx] = makeCanvas(S);

  // Clean sunlit warm-ivory & coral-gold balanced plank deck
  const grad = ctx.createLinearGradient(0, 0, S, 0);
  grad.addColorStop(0, '#fff4cc');
  grad.addColorStop(0.46, '#ffffff');
  grad.addColorStop(0.5, '#ffe066');
  grad.addColorStop(0.54, '#ffffff');
  grad.addColorStop(1, '#dff4ff');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, S, S);

  // Subtle plank grip stripes
  ctx.fillStyle = 'rgba(30, 41, 66, 0.08)';
  for (let x = 44; x < S - 44; x += 36) {
    if (Math.abs(x - S * 0.5) < 38) continue;
    ctx.fillRect(x, 38, 12, S - 76);
  }

  // Crisp center golden-navy fulcrum balance band
  ctx.fillStyle = '#1e2942';
  ctx.fillRect(S * 0.5 - 24, 18, 48, S - 36);
  ctx.fillStyle = '#ffca28';
  ctx.fillRect(S * 0.5 - 12, 24, 24, S - 48);

  // Subtle dual-end balance chevrons pointing outward
  ctx.strokeStyle = 'rgba(30, 41, 66, 0.28)';
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // Left chevron
  ctx.beginPath();
  ctx.moveTo(S * 0.28, S * 0.34);
  ctx.lineTo(S * 0.16, S * 0.5);
  ctx.lineTo(S * 0.28, S * 0.66);
  ctx.stroke();
  // Right chevron
  ctx.beginPath();
  ctx.moveTo(S * 0.72, S * 0.34);
  ctx.lineTo(S * 0.84, S * 0.5);
  ctx.lineTo(S * 0.72, S * 0.66);
  ctx.stroke();

  drawCrispBevelFrame(ctx, S, 18);
  return finalizeColorTex(canvas);
}

export function createProceduralTextures(): ProceduralTextures {
  return {
    platformTop: {
      normal: createNormalPlatformTop(),
      lobby: createLobbyPlatformTop(),
      moving: createMovingPlatformTop(),
      disappearing: createDisappearingPlatformTop(),
      boost: createBoostPlatformTop(),
      trampoline: createTrampolinePlatformTop(),
      swaying_cloud: createSwayingCloudPlatformTop(),
      conveyor: createConveyorPlatformTop(),
      seesaw: createSeesawPlatformTop(),
      checkpoint: createCheckpointPlatformTop(),
      summit: createSummitPlatformTop(),
    },
    platformBump: createPlatformBumpTexture(),
    platformRoughness: createPlatformRoughnessTexture(),
    windmillStripe: createWindmillStripeTexture(),
    softGlow: createSoftGlowTexture(),
    contactShadow: createContactShadowTexture(),
  };
}
