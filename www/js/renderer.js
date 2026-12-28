window.TGrowth = window.TGrowth || {};

function mulberry32(a) {
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function lerp(a, b, t) { return a + (b - a) * t; }
function lerpRGB(c1, c2, t) {
  return [
    Math.round(lerp(c1[0], c2[0], t)),
    Math.round(lerp(c1[1], c2[1], t)),
    Math.round(lerp(c1[2], c2[2], t))
  ];
}
function rgbStr(c, a = 1) { return `rgba(${c[0]},${c[1]},${c[2]},${a})`; }

TGrowth.Renderer = class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.particles = [];
    this.rainSplashes = [];
    this.fallingLeaves = [];
    this.fallingFruits = [];
    this.crows = [];
    this.treeBirds = [];
    this.smokeParticles = [];
    this.perchPoints = [];
    this.activeBolt = null;

    this.fireflies = Array.from({ length: 16 }, () => ({
      x: 0.15 + Math.random() * 0.7,
      y: 0.44 + Math.random() * 0.34,
      phase: Math.random() * Math.PI * 2,
      speed: 0.4 + Math.random() * 0.7
    }));
    this.canopyFireflies = Array.from({ length: 6 }, () => ({
      ox: (Math.random() - 0.5) * 1.3,
      oy: (Math.random() - 0.5) * 0.75,
      phase: Math.random() * Math.PI * 2,
      speed: 0.7 + Math.random() * 0.8
    }));
    // Warm sunlit pollen / dust motes drifting lazily on clear days
    this.pollenMotes = Array.from({ length: 22 }, () => ({
      x: Math.random(),
      y: 0.35 + Math.random() * 0.46,
      r: 0.9 + Math.random() * 1.3,
      phase: Math.random() * Math.PI * 2,
      speed: 0.008 + Math.random() * 0.012
    }));
    this.grassBlades = Array.from({ length: 110 }, () => ({
      x: Math.random(),
      h: 7 + Math.random() * 15,
      lean: (Math.random() - 0.5) * 0.35,
      phase: Math.random() * Math.PI * 2
    }));
    const flowerPalette = [[248, 224, 118], [244, 152, 178], [238, 242, 250], [186, 162, 242]];
    this.wildflowers = Array.from({ length: 26 }, () => ({
      x: 0.04 + Math.random() * 0.92,
      yOff: 4 + Math.random() * 40,
      h: 8 + Math.random() * 8,
      col: flowerPalette[Math.floor(Math.random() * flowerPalette.length)],
      phase: Math.random() * Math.PI * 2
    }));
    // Tiny pebbles around the root base
    this.pebbles = Array.from({ length: 9 }, () => ({
      ox: (Math.random() - 0.5) * 96,
      oy: 4 + Math.random() * 11,
      rx: 2 + Math.random() * 2.8,
      ry: 1.2 + Math.random() * 1.4
    }));

    this.clouds = Array.from({ length: 7 }, (_, i) => {
      const puffs = [];
      const count = 4 + (i % 3);
      for (let p = 0; p < count; p++) {
        const norm = (p / (count - 1)) - 0.5;
        puffs.push({
          ox: norm * 105 + (Math.random() - 0.5) * 16,
          oy: -Math.cos(norm * Math.PI) * 18 - Math.random() * 10,
          r: (24 + Math.cos(norm * Math.PI) * 20) * (0.85 + Math.random() * 0.3)
        });
      }
      return {
        x: Math.random(),
        y: 0.09 + Math.random() * 0.25,
        scale: 0.75 + Math.random() * 0.85,
        speed: 0.0038 + (i % 3) * 0.0022,
        puffs
      };
    });

    this.stars = Array.from({ length: 90 }, () => ({
      x: Math.random(),
      y: Math.random() * 0.55,
      r: 0.6 + Math.random() * 1.4,
      phase: Math.random() * Math.PI * 2
    }));

    this.lightningAlpha = 0;
    this.windClock = 0;
    // Incremental phase accumulators — prevents violent branch whipping when wind speed changes!
    this.branchPhase = 0;
    this.flutterPhase = 0;
    this.grassPhase = 0;
    this.lastRenderSec = 0;

    // Tactile 1x-speed branch pull & accurate hitbox
    this.pullAngle = 0;
    this.pullVel = 0;
    this.isDragging = false;
    this.dragTarget = 0;
    this.lastCanopyAnchor = { x: 0, y: 0, r: 90 };
    this.treeHitbox = { baseX: 0, baseY: 0, canopyX: 0, canopyY: 0, canopyR: 60 };

    this.leafSprite = document.createElement("canvas");
    this.leafSprite.width = 160;
    this.leafSprite.height = 160;
    this.lastLeafKey = "";

    this.resize();
    window.addEventListener("resize", () => this.resize());
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.w = window.innerWidth;
    this.h = window.innerHeight;
    this.canvas.width = this.w * dpr;
    this.canvas.height = this.h * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // Tight hitbox: only returns true if pointer lands on the canopy or trunk
  isPointOnTree(x, y) {
    const b = this.treeHitbox;
    const inCanopy = Math.hypot(x - b.canopyX, y - b.canopyY) <= Math.max(38, b.canopyR * 1.08);
    const inTrunk = Math.abs(x - b.baseX) <= 28 && y >= b.canopyY - 12 && y <= b.baseY + 14;
    return inCanopy || inTrunk;
  }

  triggerLightning(hitTree = false) {
    this.lightningAlpha = hitTree ? 0.85 : 0.55;
    const startX = hitTree ? this.w * 0.5 + (Math.random() - 0.5) * 40 : this.w * (0.1 + Math.random() * 0.8);
    const endX = hitTree ? this.w * 0.5 : startX + (Math.random() - 0.5) * 90;
    const endY = hitTree ? this.h * 0.62 : this.h * 0.72;

    const pts = [{ x: startX, y: 0 }];
    const segs = 10;
    for (let i = 1; i < segs; i++) {
      const t = i / segs;
      pts.push({
        x: lerp(startX, endX, t) + (Math.random() - 0.5) * 42,
        y: lerp(0, endY, t)
      });
    }
    pts.push({ x: endX, y: endY });
    this.activeBolt = { pts, alpha: 1.0, width: hitTree ? 4.2 : 2.2 };
  }

  startleBirds() {
    let startled = 0;
    for (const b of this.treeBirds) {
      if (b.state !== "flyOut") {
        b.state = "flyOut";
        startled++;
      }
    }
    return startled;
  }

  applyShake(dir = 1) {
    this.pullVel += dir * 0.85;
    const c = this.lastCanopyAnchor;
    for (let i = 0; i < 3; i++) {
      this.fallingLeaves.push({
        x: c.x + (Math.random() - 0.5) * c.r,
        y: c.y + (Math.random() - 0.5) * c.r * 0.5,
        vx: (Math.random() - 0.5) * 2.2,
        vy: 0.6 + Math.random() * 0.8,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.12
      });
    }
    return this.startleBirds();
  }

  setDrag(dx) {
    this.isDragging = true;
    this.dragTarget = Math.max(-0.26, Math.min(0.26, dx / 320));
  }

  releaseDrag() {
    this.isDragging = false;
    this.dragTarget = 0;
  }

  _updateLeafSprite(baseCol, nightDim, sunSide, isBlossom, warmTint) {
    const key = `${baseCol.join(",")}_${Math.round(nightDim * 20)}_${Math.round(sunSide * 10)}_${isBlossom}_${Math.round(warmTint * 10)}`;
    if (key === this.lastLeafKey) return;
    this.lastLeafKey = key;

    const lctx = this.leafSprite.getContext("2d");
    lctx.clearRect(0, 0, 160, 160);
    const rng = mulberry32(4242);

    const shadowCol = [
      Math.round(baseCol[0] * 0.46 * nightDim),
      Math.round(baseCol[1] * 0.52 * nightDim),
      Math.min(255, Math.round(baseCol[2] * 0.62 * nightDim))
    ];
    const midCol = baseCol.map(v => Math.round(v * 0.90 * nightDim));
    const litCol = lerpRGB(
      baseCol.map(v => Math.min(255, Math.round(v * 1.24 * nightDim))),
      [255, 228, 172],
      warmTint * 0.35
    );

    const coreGrad = lctx.createRadialGradient(80 + sunSide * 14, 68, 8, 80, 82, 48);
    coreGrad.addColorStop(0, rgbStr(midCol, 0.72));
    coreGrad.addColorStop(1, rgbStr(shadowCol, 0.78));
    lctx.fillStyle = coreGrad;
    lctx.beginPath();
    lctx.arc(80, 82, 45, 0, Math.PI * 2);
    lctx.fill();

    const drawLeaf = (x, y, rx, ry, rot, col, alpha) => {
      lctx.save();
      lctx.translate(x, y);
      lctx.rotate(rot);
      lctx.fillStyle = rgbStr(col, alpha);
      lctx.beginPath();
      if (isBlossom) {
        lctx.ellipse(0, 0, rx * 1.15, ry * 0.75, 0, 0, Math.PI * 2);
      } else {
        lctx.moveTo(0, -ry);
        lctx.quadraticCurveTo(rx, 0, 0, ry);
        lctx.quadraticCurveTo(-rx, 0, 0, -ry);
      }
      lctx.fill();
      lctx.restore();
    };

    for (let i = 0; i < 56; i++) {
      const angle = (i / 56) * Math.PI * 2 + (rng() - 0.5) * 0.42;
      const dist = 4 + rng() * 54;
      const x = 80 + Math.cos(angle) * dist;
      const y = 80 + Math.sin(angle) * dist * 0.86;
      const rx = 6.5 + rng() * 6;
      const ry = 11.5 + rng() * 10;
      const rot = angle + Math.PI * 0.5 + (rng() - 0.5) * 0.7;
      const litScore = (80 - y) * 0.016 + (x - 80) * sunSide * 0.016;
      const col = i < 18 ? shadowCol : (litScore > 0.12 ? litCol : midCol);
      drawLeaf(x, y, rx, ry, rot, col, i < 18 ? 0.94 : 0.9);
    }
  }

  _getSkyColors(t, weather) {
    const frames = TGrowth.Config.SKY_KEYFRAMES;
    let f1 = frames[0], f2 = frames[frames.length - 1];
    for (let i = 0; i < frames.length - 1; i++) {
      if (t >= frames[i].t && t <= frames[i + 1].t) {
        f1 = frames[i]; f2 = frames[i + 1]; break;
      }
    }
    const localT = (t - f1.t) / Math.max(0.0001, f2.t - f1.t);
    let top = lerpRGB(f1.top, f2.top, localT);
    let mid = lerpRGB(f1.mid, f2.mid, localT);
    let bot = lerpRGB(f1.bot, f2.bot, localT);

    const stormTint = weather.cloudCover * 0.58;
    top = lerpRGB(top, [60, 72, 86], stormTint);
    mid = lerpRGB(mid, [64, 76, 90], stormTint * 0.85);
    bot = lerpRGB(bot, [90, 102, 116], stormTint * 0.7);
    return { top, mid, bot };
  }

  render(tree, weather, world, nowSec, timeScale = 1) {
    const ctx = this.ctx;
    const { w, h } = this;
    const dt = this.lastRenderSec ? Math.min(0.05, nowSec - this.lastRenderSec) : 0.016;
    this.lastRenderSec = nowSec;

    // Gentle speed cap on timelapse so foliage never looks frantic
    const visualSpeed = timeScale <= 1 ? 1 : (1 + Math.log10(timeScale) * 0.42);
    const ws = Math.max(0, Math.min(1, weather.windSpeed));
    this.windClock    += dt * visualSpeed;
    this.branchPhase  += dt * visualSpeed * (1.10 + ws * 1.45);
    this.flutterPhase += dt * visualSpeed * (1.85 + ws * 2.20);
    this.grassPhase   += dt * visualSpeed * (1.55 + ws * 2.00);

    if (this.isDragging) {
      this.pullAngle += (this.dragTarget - this.pullAngle) * Math.min(1, dt * 12);
      this.pullVel = 0;
    } else {
      const springForce = -48 * this.pullAngle;
      const damping = -5.5 * this.pullVel;
      this.pullVel += (springForce + damping) * dt;
      this.pullAngle += this.pullVel * dt;
      if (Math.abs(this.pullAngle) < 0.0005 && Math.abs(this.pullVel) < 0.0005) {
        this.pullAngle = 0;
        this.pullVel = 0;
      }
    }

    const sky = this._getSkyColors(weather.timeOfDay, weather);
    const t = weather.timeOfDay;
    const dawnWarm = Math.max(0, 1 - Math.abs(t - 0.27) / 0.08);
    const duskWarm = Math.max(0, 1 - Math.abs(t - 0.73) / 0.08);
    const goldenWarmth = Math.max(dawnWarm, duskWarm) * (1 - weather.cloudCover * 0.7);

    // 1. Sky
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, rgbStr(sky.top));
    grad.addColorStop(0.55, rgbStr(sky.mid));
    grad.addColorStop(1, rgbStr(sky.bot));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // 2. Stars
    const nightAlpha = t < 0.24 ? 1 - t / 0.24 : (t > 0.76 ? (t - 0.76) / 0.24 : 0);
    const nightDim = (t < 0.24 || t > 0.78) ? 0.52 : 1.0;

    if (nightAlpha > 0.05 && weather.cloudCover < 0.8) {
      const vis = nightAlpha * (1 - weather.cloudCover * 0.85);
      for (const s of this.stars) {
        const twinkle = 0.5 + 0.5 * Math.sin(nowSec * 1.8 + s.phase);
        ctx.fillStyle = `rgba(240, 248, 255, ${vis * twinkle * 0.85})`;
        ctx.beginPath();
        ctx.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 3. Sun / Moon + Layered God Rays
    const sunPos = this._drawCelestial(weather, goldenWarmth);

    // 4. Volumetric Painterly Clouds & Distant Crows
    this._drawClouds(weather, sky, dt, visualSpeed, goldenWarmth);
    this._drawDistantCrows(weather, dt);

    // 5. 3-Layer Parallax Mountains with Dawn/Dusk Rim Glow
    this._drawMountains(sky, weather, goldenWarmth);

    // 6. Ground, Dynamic Directional Tree Shadow, Grass & Wildflowers
    const groundY = h * 0.79;
    this._drawGround(groundY, tree, weather, sky, sunPos);

    // 7. Living World (civilians, travelers, cats, dog, grave, Newton)
    if (world) world.render(ctx, w, groundY, tree, nightDim, this.windClock, sunPos, weather);

    // 8. Tree + Accurate Hitbox Recording
    this.perchPoints = [];
    const canopyAnchor = this._drawTree(tree, weather, w * 0.5, groundY + 6, sunPos, goldenWarmth);
    this.lastCanopyAnchor = canopyAnchor;
    this.treeHitbox = {
      baseX: w * 0.5,
      baseY: groundY + 6,
      canopyX: canopyAnchor.x,
      canopyY: canopyAnchor.y,
      canopyR: canopyAnchor.r
    };

    // 9. Foreground Root Tufts & Pebbles (embeds the tree naturally into the soil)
    this._drawRootForeground(w * 0.5, groundY + 6, weather, nightDim);

    // 10. Smoke if burned
    if (tree.deathType === "burned") this._drawBurnSmoke(w * 0.5, groundY - 60, weather, dt);

    // 11. Birds, Falling Fruits, Leaves, Pollen Motes & Canopy Fireflies
    this._drawTreeBirds(tree, weather, dt);
    this._drawFallingFruits(tree, weather, canopyAnchor, groundY, dt);
    this._drawAmbientLife(tree, weather, canopyAnchor, groundY, nightAlpha, sunPos, dt);

    // 12. Rain / Snow + Splash Ripples
    this._drawParticles(weather, groundY, dt);

    // 13. Cohesive Color Grading & Vignette
    this._drawPostFX(weather, goldenWarmth, nightAlpha);

    // 14. Lightning Bolt & Flash
    if (this.activeBolt && this.activeBolt.alpha > 0.02) {
      ctx.save();
      ctx.strokeStyle = `rgba(235, 246, 255, ${this.activeBolt.alpha})`;
      ctx.lineWidth = this.activeBolt.width;
      ctx.shadowColor = "rgba(170, 215, 255, 0.9)";
      ctx.shadowBlur = 14;
      ctx.beginPath();
      this.activeBolt.pts.forEach((p, idx) => idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
      ctx.stroke();
      ctx.restore();
      this.activeBolt.alpha *= 0.84;
    }
    if (this.lightningAlpha > 0.01) {
      ctx.fillStyle = `rgba(225, 240, 255, ${this.lightningAlpha})`;
      ctx.fillRect(0, 0, w, h);
      this.lightningAlpha *= 0.86;
    }

    return { groundY, canopyAnchor };
  }

  _drawCelestial(weather, goldenWarmth) {
    const ctx = this.ctx;
    const { w, h } = this;
    const t = weather.timeOfDay;
    const clearFactor = Math.max(0.15, 1 - weather.cloudCover * 0.85);

    if (t > 0.22 && t < 0.78) {
      const p = (t - 0.22) / 0.56;
      const sx = w * (0.12 + p * 0.76);
      const sy = h * (0.68 - Math.sin(p * Math.PI) * 0.52);

      if (clearFactor > 0.4) {
        const rayCol = goldenWarmth > 0.25 ? "255, 214, 152" : "255, 244, 212";
        for (let r = -1; r <= 1; r++) {
          const spread = r * 85;
          const rayGrad = ctx.createLinearGradient(sx, sy, w * 0.5 + spread, h * 0.88);
          rayGrad.addColorStop(0, `rgba(${rayCol}, ${(r === 0 ? 0.12 : 0.06) * clearFactor})`);
          rayGrad.addColorStop(1, `rgba(${rayCol}, 0)`);
          ctx.fillStyle = rayGrad;
          ctx.beginPath();
          ctx.moveTo(sx - 20, sy);
          ctx.lineTo(sx + 20, sy);
          ctx.lineTo(w * 0.65 + spread, h * 0.9);
          ctx.lineTo(w * 0.35 + spread, h * 0.9);
          ctx.closePath();
          ctx.fill();
        }
      }

      const halo = ctx.createRadialGradient(sx, sy, 8, sx, sy, 155);
      halo.addColorStop(0, `rgba(255, 248, 224, ${0.95 * clearFactor})`);
      halo.addColorStop(0.32, `rgba(255, 214, 148, ${0.32 * clearFactor})`);
      halo.addColorStop(1, "rgba(255, 196, 130, 0)");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(sx, sy, 155, 0, Math.PI * 2);
      ctx.fill();
      return { side: (sx - w * 0.5) / (w * 0.5), isDay: true, strength: clearFactor };
    } else {
      const p = t >= 0.78 ? (t - 0.78) / 0.44 : (t + 0.22) / 0.44;
      const mx = w * (0.16 + p * 0.68);
      const my = h * (0.62 - Math.sin(p * Math.PI) * 0.44);

      const halo = ctx.createRadialGradient(mx, my, 6, mx, my, 88);
      halo.addColorStop(0, `rgba(232, 244, 255, ${0.82 * clearFactor})`);
      halo.addColorStop(0.38, `rgba(176, 208, 245, ${0.22 * clearFactor})`);
      halo.addColorStop(1, "rgba(176, 208, 245, 0)");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(mx, my, 88, 0, Math.PI * 2);
      ctx.fill();
      return { side: (mx - w * 0.5) / (w * 0.5), isDay: false, strength: clearFactor * 0.35 };
    }
  }

  _drawClouds(weather, sky, dt, visualSpeed, goldenWarmth) {
    const ctx = this.ctx;
    const { w, h } = this;
    const opacity = Math.min(0.84, 0.16 + weather.cloudCover * 0.62);

    const litTop = lerpRGB(
      lerpRGB(sky.bot, [252, 254, 255], 0.62),
      [255, 214, 178],
      goldenWarmth * 0.75
    );
    const shadowBot = lerpRGB(sky.mid, [66, 78, 96], 0.45 + weather.cloudCover * 0.28);

    for (const c of this.clouds) {
      c.x += weather.windDir * c.speed * (0.35 + weather.windSpeed * 2.0) * dt * visualSpeed;
      if (c.x > 1.25) c.x = -0.25;
      if (c.x < -0.25) c.x = 1.25;

      const cx = c.x * w;
      const cy = c.y * h;
      const s = c.scale;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(s, s);

      const cGrad = ctx.createLinearGradient(0, -48, 0, 18);
      cGrad.addColorStop(0, rgbStr(litTop, opacity));
      cGrad.addColorStop(0.65, rgbStr(lerpRGB(litTop, shadowBot, 0.45), opacity * 0.95));
      cGrad.addColorStop(1, rgbStr(shadowBot, opacity * 0.88));
      ctx.fillStyle = cGrad;

      ctx.beginPath();
      for (const p of c.puffs) {
        ctx.moveTo(p.ox + p.r, p.oy);
        ctx.arc(p.ox, p.oy, p.r, 0, Math.PI * 2);
      }
      ctx.roundRect(-72, -4, 144, 22, 11);
      ctx.fill();
      ctx.restore();
    }
  }

  _drawDistantCrows(weather, dt) {
    const ctx = this.ctx;
    const { w, h } = this;
    const t = weather.timeOfDay;
    const isMorning = t >= 0.23 && t <= 0.38;
    const isEvening = t >= 0.68 && t <= 0.81;

    if ((isMorning || isEvening) && weather.rainIntensity < 0.3 && this.crows.length < 7 && Math.random() < 0.015) {
      const dir = isMorning ? 1 : -1;
      this.crows.push({
        x: dir === 1 ? -20 : w + 20,
        y: h * (0.14 + Math.random() * 0.22),
        vx: dir * (28 + Math.random() * 18),
        phase: Math.random() * Math.PI * 2,
        scale: 0.65 + Math.random() * 0.45
      });
    }

    ctx.strokeStyle = "rgba(24, 28, 36, 0.62)";
    ctx.lineWidth = 1.6;
    for (let i = this.crows.length - 1; i >= 0; i--) {
      const c = this.crows[i];
      c.x += c.vx * dt;
      c.y += Math.sin(this.windClock * 1.4 + c.phase) * 0.15;
      const flap = Math.sin(this.windClock * 7.5 + c.phase) * 4.5 * c.scale;
      const s = 6 * c.scale;
      ctx.beginPath();
      ctx.moveTo(c.x - s, c.y - flap);
      ctx.quadraticCurveTo(c.x - s * 0.4, c.y - s * 0.5, c.x, c.y);
      ctx.quadraticCurveTo(c.x + s * 0.4, c.y - s * 0.5, c.x + s, c.y - flap);
      ctx.stroke();
      if (c.x < -40 || c.x > w + 40) this.crows.splice(i, 1);
    }
  }

  _drawMountains(sky, weather, goldenWarmth) {
    const ctx = this.ctx;
    const { w, h } = this;
    const layers = [
      { y: 0.58, amp: 70, freq: 0.0022, shift: 0.4, col: lerpRGB(sky.mid, [42, 58, 82], 0.32), trees: false },
      { y: 0.65, amp: 52, freq: 0.0030, shift: 2.1, col: lerpRGB(sky.mid, [28, 42, 60], 0.50), trees: true },
      { y: 0.72, amp: 36, freq: 0.0044, shift: 4.2, col: lerpRGB(sky.bot, [22, 36, 48], 0.68), trees: false }
    ];

    for (let idx = 0; idx < layers.length; idx++) {
      const l = layers[idx];
      ctx.fillStyle = rgbStr(l.col, 0.94);
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let x = 0; x <= w; x += 18) {
        let ridge = Math.sin(x * l.freq + l.shift) * l.amp + Math.cos(x * l.freq * 2.1) * (l.amp * 0.32);
        if (l.trees) ridge -= Math.abs(Math.sin(x * 0.14)) * 5;
        ctx.lineTo(x, h * l.y + ridge);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      // Soft warm rim highlight along mountain crests at dawn/dusk
      if (goldenWarmth > 0.15 && idx < 2) {
        ctx.strokeStyle = `rgba(255, 212, 168, ${0.22 * goldenWarmth})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        for (let x = 0; x <= w; x += 18) {
          let ridge = Math.sin(x * l.freq + l.shift) * l.amp + Math.cos(x * l.freq * 2.1) * (l.amp * 0.32);
          if (l.trees) ridge -= Math.abs(Math.sin(x * 0.14)) * 5;
          if (x === 0) ctx.moveTo(x, h * l.y + ridge);
          else ctx.lineTo(x, h * l.y + ridge);
        }
        ctx.stroke();
      }
    }

    const mist = ctx.createLinearGradient(0, h * 0.58, 0, h * 0.82);
    mist.addColorStop(0, rgbStr(sky.bot, 0));
    mist.addColorStop(0.5, rgbStr(sky.bot, 0.14 + weather.cloudCover * 0.12));
    mist.addColorStop(1, rgbStr(sky.bot, 0.28 + weather.cloudCover * 0.18));
    ctx.fillStyle = mist;
    ctx.fillRect(0, h * 0.58, w, h * 0.25);
  }

  _drawGround(groundY, tree, weather, sky, sunPos) {
    const ctx = this.ctx;
    const { w, h } = this;

    const seasonGrass = {
      Spring: [64, 128, 80],
      Summer: [54, 114, 66],
      Autumn: [130, 100, 54],
      Winter: [172, 188, 204]
    }[weather.season];

    const nightDarken = (weather.timeOfDay < 0.24 || weather.timeOfDay > 0.78) ? 0.48 : 1.0;
    const grassCol = seasonGrass.map(v => Math.round(v * nightDarken));

    const hillGrad = ctx.createLinearGradient(0, groundY - 26, 0, h);
    hillGrad.addColorStop(0, rgbStr(lerpRGB(grassCol, sky.bot, 0.18)));
    hillGrad.addColorStop(0.4, rgbStr(grassCol));
    hillGrad.addColorStop(1, rgbStr(grassCol.map(v => Math.round(v * 0.68))));
    ctx.fillStyle = hillGrad;
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(0, groundY + 18);
    ctx.quadraticCurveTo(w * 0.5, groundY - 24, w, groundY + 22);
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();

    // Dynamic Directional Ground Shadow
    if (tree.age > 4) {
      const growthNorm = Math.pow(tree.age / 100, 0.72);
      const shadowOffset = -sunPos.side * (35 + 100 * growthNorm);
      const shadowRx = (tree.species === "coconut" ? 44 : 84) * growthNorm * (1 + Math.abs(sunPos.side) * 0.45);
      const shadowAlpha = 0.28 * sunPos.strength * (tree.alive ? 1 : 0.45);

      const sGrad = ctx.createRadialGradient(
        w * 0.5 + shadowOffset * 0.45, groundY + 11, 4,
        w * 0.5 + shadowOffset * 0.45, groundY + 11, shadowRx
      );
      sGrad.addColorStop(0, `rgba(10, 18, 24, ${shadowAlpha})`);
      sGrad.addColorStop(1, "rgba(10, 18, 24, 0)");
      ctx.fillStyle = sGrad;
      ctx.beginPath();
      ctx.ellipse(w * 0.5 + shadowOffset * 0.45, groundY + 11, shadowRx, 18 * growthNorm + 5, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Swaying grass blades (smooth incremental grassPhase)
    ctx.strokeStyle = rgbStr(grassCol.map(v => Math.min(255, Math.round(v * 1.22))), 0.68);
    ctx.lineWidth = 1.4;
    for (const b of this.grassBlades) {
      const gx = b.x * w;
      const curveOffset = -24 * (1 - Math.pow((b.x - 0.5) * 2, 2));
      const gy = groundY + 20 + curveOffset;
      const sway = weather.windDir * Math.sin(this.grassPhase + b.phase) * (1.8 + weather.windSpeed * 9);
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.quadraticCurveTo(gx + sway * 0.5, gy - b.h * 0.5, gx + sway + b.lean * 6, gy - b.h);
      ctx.stroke();
    }

    if (weather.season !== "Winter") {
      const count = weather.season === "Autumn" ? 10 : this.wildflowers.length;
      for (let i = 0; i < count; i++) {
        const f = this.wildflowers[i];
        const fx = f.x * w;
        if (Math.abs(fx - w * 0.5) < 62) continue;
        const curveOffset = -24 * (1 - Math.pow((f.x - 0.5) * 2, 2));
        const fy = groundY + 20 + curveOffset + f.yOff;
        const sway = weather.windDir * Math.sin(this.grassPhase * 0.85 + f.phase) * (1.4 + weather.windSpeed * 5.5);

        ctx.strokeStyle = rgbStr(grassCol.map(v => Math.round(v * 0.85)), 0.85);
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(fx, fy);
        ctx.lineTo(fx + sway, fy - f.h);
        ctx.stroke();

        ctx.fillStyle = rgbStr(f.col.map(v => Math.round(v * nightDarken)), 0.92);
        ctx.beginPath();
        ctx.arc(fx + sway, fy - f.h, 2.7, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Soil mound
    const dryFactor = 1 - tree.soilMoisture / 100;
    const soilCol = lerpRGB([46, 32, 22], [116, 88, 62], dryFactor).map(v => Math.round(v * nightDarken));
    const soilGrad = ctx.createRadialGradient(w * 0.5, groundY + 5, 6, w * 0.5, groundY + 8, 58);
    soilGrad.addColorStop(0, rgbStr(soilCol.map(v => Math.min(255, Math.round(v * 1.15)))));
    soilGrad.addColorStop(1, rgbStr(soilCol.map(v => Math.round(v * 0.72))));
    ctx.fillStyle = soilGrad;
    ctx.beginPath();
    ctx.ellipse(w * 0.5, groundY + 8, 58, 13.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Foreground pebbles & tiny grass tufts overlapping the front edge of the tree base
  _drawRootForeground(baseX, baseY, weather, nightDim) {
    const ctx = this.ctx;
    ctx.fillStyle = `rgba(${Math.round(126 * nightDim)}, ${Math.round(124 * nightDim)}, ${Math.round(118 * nightDim)}, 0.78)`;
    for (const p of this.pebbles) {
      ctx.beginPath();
      ctx.ellipse(baseX + p.ox, baseY + p.oy, p.rx, p.ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    const tuftCol = weather.season === "Winter"
      ? [164, 182, 198]
      : (weather.season === "Autumn" ? [128, 102, 56] : [62, 126, 76]);
    ctx.strokeStyle = rgbStr(tuftCol.map(v => Math.round(v * nightDim)), 0.85);
    ctx.lineWidth = 1.5;
    const spots = [-46, -24, 22, 44];
    for (let i = 0; i < spots.length; i++) {
      const tx = baseX + spots[i];
      const ty = baseY + 11;
      const sway = weather.windDir * Math.sin(this.grassPhase + i * 1.3) * (1.2 + weather.windSpeed * 5);
      for (let b = -1; b <= 1; b++) {
        ctx.beginPath();
        ctx.moveTo(tx + b * 2.5, ty);
        ctx.quadraticCurveTo(tx + b * 4 + sway * 0.5, ty - 5, tx + b * 6 + sway, ty - 9 - (i % 2) * 3);
        ctx.stroke();
      }
    }
  }

  _drawTree(tree, weather, baseX, baseY, sunPos, goldenWarmth) {
    const ctx = this.ctx;
    const spec = tree.getSpec();
    const rng = mulberry32(tree.seed);

    const stiffness = 0.55 + (tree.trunkStrength / 100) * 1.25 + (tree.isStaked ? 0.95 : 0);
    const baseWind = weather.windDir * (weather.windSpeed * 0.16 / stiffness);
    const growthNorm = Math.pow(tree.age / 100, 0.72);
    const nightDim = (weather.timeOfDay < 0.24 || weather.timeOfDay > 0.78) ? 0.52 : 1.0;

    const seasonLeaf = spec.colors[weather.season];
    const dryLeaf = [152, 126, 70];
    const leafBase = lerpRGB(dryLeaf, seasonLeaf, tree.canopyHealth / 100);
    const isBlossom = tree.species === "sakura" && weather.season === "Spring";
    this._updateLeafSprite(leafBase, nightDim, sunPos.side, isBlossom, goldenWarmth);

    const isBurned = tree.deathType === "burned";
    const barkCol = (isBurned ? [26, 24, 24] : [72, 50, 38]).map(v => Math.round(v * nightDim));
    const barkDark = (isBurned ? [16, 15, 15] : [44, 30, 22]).map(v => Math.round(v * nightDim));
    const barkLit = (isBurned ? [46, 42, 40] : [114, 86, 66]).map(v => Math.round(v * nightDim));

    if (tree.deathType === "snapped") {
      ctx.save();
      ctx.translate(baseX, baseY);
      ctx.strokeStyle = rgbStr(barkCol);
      ctx.lineWidth = 10 + 14 * growthNorm;
      ctx.lineCap = "butt";
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -48 * growthNorm);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    if (tree.deathType === "uprooted") {
      ctx.translate(baseX, baseY + 2);
      ctx.rotate(tree.fallDir * Math.PI * 0.46);
    } else if (tree.deathType === "snapped") {
      ctx.translate(baseX + tree.fallDir * 24, baseY + 6);
      ctx.rotate(tree.fallDir * Math.PI * 0.48);
    } else {
      ctx.translate(baseX, baseY);
    }

    let canopyCenter = { x: baseX, y: baseY - 120 * growthNorm * tree.heightVar, r: 90 * growthNorm, topY: baseY - 200 * growthNorm, leafCol: leafBase };

    if (tree.species === "coconut") {
      canopyCenter = this._drawCoconutPalm(tree, weather, growthNorm, baseWind, barkCol, barkLit, leafBase, nightDim, baseX, baseY);
    } else if (tree.species === "pine") {
      canopyCenter = this._drawPineTree(tree, weather, growthNorm, baseWind, barkCol, leafBase, nightDim, baseX, baseY);
    } else {
      const maxTrunkLen = Math.min(this.h * 0.19, 130) * tree.heightVar;
      const trunkLen = 14 + maxTrunkLen * growthNorm;
      const trunkWidth = 3 + (tree.species === "banyan" ? 28 : 22) * Math.pow(tree.age / 100, 0.85) * (0.75 + tree.trunkStrength / 200);
      const maxDepth = Math.min(5, 1 + Math.floor(tree.age / 16));
      const foliageQueue = [];
      const yForkCandidates = [];
      let branchIdx = 0;
      let minCanopyY = baseY - trunkLen;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      if (tree.age > 12 && tree.deathType !== "snapped") {
        const rootSpan = trunkWidth * (0.9 + (tree.rootStrength / 100) * 0.75);
        ctx.fillStyle = rgbStr(barkCol);
        ctx.beginPath();
        ctx.moveTo(-trunkWidth * 0.45, -14 * growthNorm);
        ctx.quadraticCurveTo(-trunkWidth * 0.55, 0, -rootSpan, 4);
        ctx.lineTo(rootSpan, 4);
        ctx.quadraticCurveTo(trunkWidth * 0.55, 0, trunkWidth * 0.45, -14 * growthNorm);
        ctx.closePath();
        ctx.fill();
      }

      const drawBranch = (len, width, depth, angleOffset) => {
        branchIdx++;
        const phase = branchIdx * 0.72;
        // Uses incremental branchPhase -> silky-smooth sway with ZERO whipping when wind changes
        const sway = tree.alive ? baseWind * (0.30 + (maxDepth - depth) * 0.22) *
          (Math.sin(this.branchPhase + phase) + 0.30 * Math.sin(this.branchPhase * 1.9 + phase * 1.5)) : 0;

        ctx.save();
        const pullFactor = (maxDepth - depth + 1) / (maxDepth + 1);
        ctx.rotate(angleOffset + sway + this.pullAngle * pullFactor * 0.65);

        ctx.strokeStyle = rgbStr(barkCol);
        ctx.lineWidth = width;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -len);
        ctx.stroke();

        if (width > 4) {
          ctx.strokeStyle = rgbStr(barkDark, 0.52);
          ctx.lineWidth = Math.max(1, width * 0.24);
          ctx.beginPath();
          ctx.moveTo(-sunPos.side * width * 0.28, 0);
          ctx.lineTo(-sunPos.side * width * 0.22, -len);
          ctx.stroke();

          ctx.strokeStyle = rgbStr(barkLit, 0.48);
          ctx.lineWidth = Math.max(1, width * 0.22);
          ctx.beginPath();
          ctx.moveTo(sunPos.side * width * 0.26, 0);
          ctx.lineTo(sunPos.side * width * 0.2, -len);
          ctx.stroke();

          if (depth === maxDepth && width > 10) {
            ctx.strokeStyle = rgbStr(barkDark, 0.35);
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.moveTo(-width * 0.1, -len * 0.15);
            ctx.quadraticCurveTo(width * 0.08, -len * 0.45, -width * 0.05, -len * 0.78);
            ctx.stroke();
          }
        }

        if (tree.species === "banyan" && tree.age > 35 && depth === maxDepth - 1 && !isBurned) {
          ctx.strokeStyle = rgbStr(barkCol, 0.78);
          ctx.lineWidth = Math.max(1.5, width * 0.22);
          ctx.beginPath();
          ctx.moveTo(0, -len * 0.55);
          ctx.quadraticCurveTo(sway * 35, -len * 0.1, sway * 55, len * 0.75);
          ctx.stroke();
        }

        ctx.translate(0, -len);
        const worldMat = ctx.getTransform();
        const wy = worldMat.f / dpr;
        if (wy < minCanopyY) minCanopyY = wy;

        if (tree.alive && tree.age >= 55 && (depth === maxDepth - 1 || depth === maxDepth - 2)) {
          yForkCandidates.push(worldMat);
        }

        if (tree.alive && depth === 1 && branchIdx % 2 === 0) {
          this.perchPoints.push({ x: worldMat.e / dpr, y: wy });
        }

        const autumnBare = weather.season === "Autumn" && (branchIdx % 5 === 0);
        const winterBare = weather.season === "Winter" && tree.age > 25 && (branchIdx % 3 !== 0);
        if (tree.age > 2.2 && tree.alive && !autumnBare && !winterBare && depth <= 2) {
          const scaleBase = depth === 0 ? 78 : (depth === 1 ? 70 : 58);
          const size = scaleBase * (0.42 + growthNorm * 0.9) * (0.6 + (tree.canopyHealth / 100) * 0.45);
          foliageQueue.push({
            mat: worldMat, size, phase,
            hasFruit: spec.fruit && tree.age >= 55 && depth === 0 && (branchIdx % 3 === 0) && weather.season !== "Winter"
          });
        }

        if (depth > 0) {
          const forceTriple = (depth === maxDepth && tree.age > 26 && (tree.species === "sakura" || tree.branchVar > 0.95));
          const forks = forceTriple ? 3 : 2;
          const baseSpread = tree.species === "banyan" ? 0.64 : (tree.species === "sakura" ? 0.60 : 0.53);
          const spreadMult = baseSpread * tree.branchVar;
          for (let i = 0; i < forks; i++) {
            const spread = (i - (forks - 1) / 2) * (spreadMult + rng() * 0.22) + (rng() - 0.5) * 0.14;
            const nextLen = len * (0.69 + rng() * 0.12);
            const nextW = Math.max(1.2, width * 0.67);
            drawBranch(nextLen, nextW, depth - 1, spread);
          }
        }
        ctx.restore();
      };

      drawBranch(trunkLen, trunkWidth, maxDepth, 0);

      for (const f of foliageQueue) {
        ctx.save();
        ctx.setTransform(f.mat);
        const flutter = Math.sin(this.flutterPhase + f.phase) * (0.03 + weather.windSpeed * 0.09);
        ctx.rotate(flutter);
        ctx.drawImage(this.leafSprite, -f.size * 0.5, -f.size * 0.5, f.size, f.size);

        if (f.hasFruit) {
          ctx.fillStyle = rgbStr(spec.fruit.color.map(v => Math.round(v * nightDim)));
          ctx.beginPath();
          ctx.arc(f.size * 0.14, f.size * 0.16, spec.fruit.radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "rgba(255, 240, 235, 0.55)";
          ctx.beginPath();
          ctx.arc(f.size * 0.14 - 1.4, f.size * 0.16 - 1.4, 1.3, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      if (yForkCandidates.length > 0) {
        const nestCount = (tree.seed % 2 === 0 && yForkCandidates.length >= 3) ? 2 : 1;
        for (let n = 0; n < nestCount; n++) {
          const idx = (tree.seed + n * 3) % yForkCandidates.length;
          const mat = yForkCandidates[idx];
          this.perchPoints.push({ x: mat.e / dpr, y: (mat.f / dpr) - 5 });

          ctx.save();
          ctx.setTransform(mat);
          ctx.fillStyle = rgbStr([104, 72, 42].map(v => Math.round(v * nightDim)));
          ctx.beginPath();
          ctx.ellipse(0, -2, 12, 5.5, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = rgbStr([68, 44, 24].map(v => Math.round(v * nightDim)));
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(0, -2, 9.5, 0.2, Math.PI - 0.2);
          ctx.stroke();
          ctx.restore();
        }
      }

      canopyCenter = {
        x: baseX,
        y: (minCanopyY + (baseY - trunkLen)) * 0.5,
        r: (tree.species === "sakura" || tree.species === "banyan" ? 115 : 95) * growthNorm,
        topY: minCanopyY - 28 * growthNorm,
        leafCol: leafBase
      };
    }

    ctx.restore();

    // Soft anime-style sunlit backlit bloom across the upper canopy
    if (tree.alive && tree.age > 18 && sunPos.isDay && sunPos.strength > 0.35) {
      const gx = canopyCenter.x + sunPos.side * canopyCenter.r * 0.25;
      const gy = canopyCenter.y - canopyCenter.r * 0.25;
      const glowR = canopyCenter.r * 1.25;
      const bloomCol = goldenWarmth > 0.2 ? "255, 214, 150" : "255, 250, 224";
      const bloom = ctx.createRadialGradient(gx, gy, glowR * 0.08, gx, gy, glowR);
      bloom.addColorStop(0, `rgba(${bloomCol}, ${0.14 * sunPos.strength})`);
      bloom.addColorStop(1, `rgba(${bloomCol}, 0)`);
      ctx.fillStyle = bloom;
      ctx.beginPath();
      ctx.arc(gx, gy, glowR, 0, Math.PI * 2);
      ctx.fill();
    }

    if (tree.isStaked && tree.alive) {
      ctx.strokeStyle = "rgba(154, 118, 82, 0.92)";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(baseX - 28, baseY + 4);
      ctx.lineTo(baseX - 10, baseY - 68);
      ctx.moveTo(baseX + 28, baseY + 4);
      ctx.lineTo(baseX + 10, baseY - 68);
      ctx.stroke();
    }

    if (tree.isShaded && tree.alive) {
      const topY = Math.max(40, canopyCenter.topY - 24);
      const halfSpan = Math.max(76, canopyCenter.r + 22);
      ctx.strokeStyle = "rgba(130, 102, 74, 0.85)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(baseX - halfSpan, baseY + 6);
      ctx.lineTo(baseX - halfSpan + 10, topY);
      ctx.moveTo(baseX + halfSpan, baseY + 6);
      ctx.lineTo(baseX + halfSpan - 10, topY);
      ctx.stroke();
      ctx.fillStyle = "rgba(235, 224, 198, 0.45)";
      ctx.beginPath();
      ctx.moveTo(baseX - halfSpan + 6, topY);
      ctx.quadraticCurveTo(baseX, topY - 20, baseX + halfSpan - 6, topY);
      ctx.lineTo(baseX + halfSpan - 12, topY + 12);
      ctx.quadraticCurveTo(baseX, topY - 6, baseX - halfSpan + 12, topY + 12);
      ctx.closePath();
      ctx.fill();
    }

    return canopyCenter;
  }

  _drawCoconutPalm(tree, weather, growthNorm, baseWind, barkCol, barkLit, leafBase, nightDim, baseX, baseY) {
    const ctx = this.ctx;
    const height = 34 + Math.min(this.h * 0.48, 340) * growthNorm * tree.heightVar;
    const sway = tree.alive ? Math.sin(this.branchPhase) * baseWind * 65 : 0;
    const topX = 34 * growthNorm + sway + this.pullAngle * 140;
    const topY = -height;
    const ctrlX = topX * 0.22;
    const ctrlY = -height * 0.54;

    ctx.strokeStyle = rgbStr(barkCol);
    ctx.lineWidth = 5 + 14 * growthNorm;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(ctrlX, ctrlY, topX, topY);
    ctx.stroke();

    ctx.strokeStyle = rgbStr(barkLit, 0.35);
    ctx.lineWidth = 1.6;
    const rings = Math.floor(6 + growthNorm * 14);
    for (let r = 1; r < rings; r++) {
      const t = r / rings;
      const rx = 2 * (1 - t) * t * ctrlX + t * t * topX;
      const ry = 2 * (1 - t) * t * ctrlY + t * t * topY;
      const wRing = (5 + 12 * growthNorm) * (1 - t * 0.35) * 0.48;
      ctx.beginPath();
      ctx.moveTo(rx - wRing, ry);
      ctx.lineTo(rx + wRing, ry + 1.5);
      ctx.stroke();
    }

    const frondCount = Math.min(14, 5 + Math.floor(tree.age / 9));
    const frondLen = 28 + 102 * growthNorm;
    const frondCol = leafBase.map(v => Math.round(v * nightDim));
    const frondLit = leafBase.map(v => Math.min(255, Math.round(v * 1.18 * nightDim)));

    if (tree.alive) {
      for (let i = 0; i < frondCount; i++) {
        const ang = -Math.PI * 1.08 + (i / (frondCount - 1)) * Math.PI * 1.28;
        const flutter = Math.sin(this.flutterPhase + i) * (0.045 + weather.windSpeed * 0.12);
        const a = ang + flutter;
        const lenVar = frondLen * (i % 2 === 0 ? 1.0 : 0.84);
        const endX = topX + Math.cos(a) * lenVar;
        const endY = topY + Math.sin(a) * lenVar * 0.72 + 28 * growthNorm;
        const fCtrlX = topX + Math.cos(a) * lenVar * 0.55;
        const fCtrlY = topY + Math.sin(a) * lenVar * 0.55 - 20 * growthNorm;

        ctx.strokeStyle = rgbStr(i % 2 === 0 ? frondCol : frondLit);
        ctx.lineWidth = 3.6;
        ctx.beginPath();
        ctx.moveTo(topX, topY);
        ctx.quadraticCurveTo(fCtrlX, fCtrlY, endX, endY);
        ctx.stroke();

        if (i % 3 === 0) {
          this.perchPoints.push({ x: baseX + fCtrlX, y: baseY + fCtrlY });
        }

        ctx.lineWidth = 1.7;
        for (let t = 0.16; t <= 0.96; t += 0.09) {
          const lx = (1 - t) * (1 - t) * topX + 2 * (1 - t) * t * fCtrlX + t * t * endX;
          const ly = (1 - t) * (1 - t) * topY + 2 * (1 - t) * t * fCtrlY + t * t * endY;
          ctx.beginPath();
          ctx.moveTo(lx, ly);
          ctx.lineTo(lx + Math.cos(a + 1.15) * 16 * growthNorm, ly + 13 * growthNorm);
          ctx.moveTo(lx, ly);
          ctx.lineTo(lx + Math.cos(a - 1.15) * 10 * growthNorm, ly + 8 * growthNorm);
          ctx.stroke();
        }
      }

      if (tree.age >= 50) {
        ctx.fillStyle = rgbStr([106, 76, 44].map(v => Math.round(v * nightDim)));
        for (let c = -1; c <= 1; c++) {
          ctx.beginPath();
          ctx.arc(topX + c * 7, topY + 8, 5.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    return {
      x: baseX + topX,
      y: baseY + topY,
      r: frondLen * 0.78,
      topY: baseY + topY - 35 * growthNorm,
      leafCol: leafBase
    };
  }

  _drawPineTree(tree, weather, growthNorm, baseWind, barkCol, leafBase, nightDim, baseX, baseY) {
    const ctx = this.ctx;
    const height = 28 + Math.min(this.h * 0.44, 290) * growthNorm * tree.heightVar;
    const sway = (tree.alive ? Math.sin(this.branchPhase) * baseWind * 26 : 0) + this.pullAngle * 90;

    ctx.strokeStyle = rgbStr(barkCol);
    ctx.lineWidth = 4 + 14 * growthNorm;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(sway * 0.4, -height * 0.85);
    ctx.stroke();

    if (tree.alive) {
      const tiers = Math.min(7, 2 + Math.floor(tree.age / 14));
      for (let i = 0; i < tiers; i++) {
        const p = i / tiers;
        const ty = -height * (0.24 + p * 0.72);
        const tw = (1 - p * 0.72) * (24 + 92 * growthNorm);
        const th = 22 + 34 * growthNorm;
        const shift = sway * p;
        const col = leafBase.map(v => Math.round(v * (0.76 + p * 0.34) * nightDim));

        ctx.fillStyle = rgbStr(col);
        ctx.beginPath();
        ctx.moveTo(shift, ty - th);
        ctx.lineTo(shift - tw, ty + 6);
        ctx.quadraticCurveTo(shift - tw * 0.45, ty - 2, shift, ty + 3);
        ctx.quadraticCurveTo(shift + tw * 0.45, ty - 2, shift + tw, ty + 6);
        ctx.closePath();
        ctx.fill();

        if (weather.season === "Winter") {
          ctx.fillStyle = `rgba(235, 244, 252, ${0.42 * nightDim + 0.15})`;
          ctx.beginPath();
          ctx.moveTo(shift, ty - th);
          ctx.lineTo(shift - tw * 0.55, ty - th * 0.35);
          ctx.quadraticCurveTo(shift, ty - th * 0.48, shift + tw * 0.55, ty - th * 0.35);
          ctx.closePath();
          ctx.fill();
        }

        if (i >= 2) this.perchPoints.push({ x: baseX + shift + (i % 2 ? tw * 0.45 : -tw * 0.45), y: baseY + ty });
      }
    }
    return {
      x: baseX,
      y: baseY - height * 0.55,
      r: 75 * growthNorm,
      topY: baseY - height - 10,
      leafCol: leafBase
    };
  }

  _drawBurnSmoke(x, y, weather, dt) {
    const ctx = this.ctx;
    if (this.smokeParticles.length < 18 && Math.random() < 0.25) {
      this.smokeParticles.push({
        x: x + (Math.random() - 0.5) * 32,
        y: y + (Math.random() - 0.5) * 30,
        r: 6 + Math.random() * 10,
        alpha: 0.42
      });
    }
    for (let i = this.smokeParticles.length - 1; i >= 0; i--) {
      const s = this.smokeParticles[i];
      s.y -= 18 * dt;
      s.x += weather.windDir * (6 + weather.windSpeed * 22) * dt;
      s.r += 5 * dt;
      s.alpha -= 0.12 * dt;
      ctx.fillStyle = `rgba(55, 58, 62, ${Math.max(0, s.alpha)})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
      if (s.alpha <= 0) this.smokeParticles.splice(i, 1);
    }
  }

  _drawTreeBirds(tree, weather, dt) {
    const ctx = this.ctx;
    const isDay = weather.timeOfDay > 0.25 && weather.timeOfDay < 0.75;
    const spec = tree.getSpec();

    if (tree.alive && tree.age >= 55 && isDay && weather.rainIntensity < 0.25 && this.perchPoints.length > 0) {
      const maxBirds = spec.fruit ? 4 : 2;
      if (this.treeBirds.length < maxBirds && Math.random() < 0.012) {
        const fromLeft = Math.random() < 0.5;
        const pIdx = Math.floor(Math.random() * this.perchPoints.length);
        const target = this.perchPoints[pIdx];
        this.treeBirds.push({
          x: fromLeft ? -15 : this.w + 15,
          y: target.y - 50,
          perchIdx: pIdx,
          state: "flyIn",
          timer: 4 + Math.random() * 6,
          phase: Math.random() * Math.PI * 2
        });
      }
    }

    for (let i = this.treeBirds.length - 1; i >= 0; i--) {
      const b = this.treeBirds[i];
      const perch = this.perchPoints[b.perchIdx];
      if (!perch && b.state !== "flyOut") b.state = "flyOut";

      if (b.state === "flyIn") {
        b.x += (perch.x - b.x) * Math.min(1, dt * 2.2);
        b.y += (perch.y - b.y) * Math.min(1, dt * 2.2);
        if (Math.hypot(perch.x - b.x, perch.y - b.y) < 4) b.state = "perched";
      } else if (b.state === "perched") {
        b.x = perch.x;
        b.y = perch.y - 2;
        b.timer -= dt;
        if (b.timer <= 0 || !isDay || weather.rainIntensity > 0.4 || !tree.alive) b.state = "flyOut";
      } else {
        b.x += 95 * dt;
        b.y -= 45 * dt;
        if (b.x > this.w + 30 || b.y < -30) { this.treeBirds.splice(i, 1); continue; }
      }

      ctx.fillStyle = "rgba(42, 48, 58, 0.92)";
      ctx.beginPath();
      ctx.ellipse(b.x, b.y, 4.5, 3, 0, 0, Math.PI * 2);
      ctx.fill();
      if (b.state !== "perched") {
        const flap = Math.sin(this.windClock * 16 + b.phase) * 5;
        ctx.strokeStyle = "rgba(42, 48, 58, 0.9)";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(b.x - 6, b.y - flap);
        ctx.lineTo(b.x, b.y);
        ctx.lineTo(b.x + 6, b.y - flap);
        ctx.stroke();
      }
    }
  }

  _drawFallingFruits(tree, weather, canopy, groundY, dt) {
    const ctx = this.ctx;
    const spec = tree.getSpec();
    if (spec.fruit && tree.alive && tree.age >= 55 && weather.season !== "Winter") {
      const dropChance = 0.004 + weather.windSpeed * 0.012;
      if (this.fallingFruits.length < 6 && Math.random() < dropChance) {
        this.fallingFruits.push({
          x: canopy.x + (Math.random() - 0.5) * canopy.r * 1.1,
          y: canopy.y + (Math.random() - 0.5) * canopy.r * 0.4,
          vy: 0,
          landed: false,
          life: 14,
          col: spec.fruit.color,
          r: spec.fruit.radius
        });
      }
    }

    for (let i = this.fallingFruits.length - 1; i >= 0; i--) {
      const f = this.fallingFruits[i];
      if (!f.landed) {
        f.vy += 420 * dt;
        f.y += f.vy * dt;
        if (f.y >= groundY + 10) {
          f.y = groundY + 10;
          if (Math.abs(f.vy) > 65) f.vy = -f.vy * 0.28;
          else f.landed = true;
        }
      } else {
        f.life -= dt;
      }

      const alpha = Math.min(1, f.life / 2.5);
      ctx.fillStyle = rgbStr(f.col, alpha);
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
      if (f.life <= 0) this.fallingFruits.splice(i, 1);
    }
  }

  _drawAmbientLife(tree, weather, canopy, groundY, nightAlpha, sunPos, dt) {
    const ctx = this.ctx;
    const { w, h } = this;

    // 1. Drifting Leaves / Petals
    const leafRate = (weather.season === "Autumn" || (tree.species === "sakura" && weather.season === "Spring") ? 0.09 : 0.015) + weather.windSpeed * 0.05;
    if (tree.alive && tree.age > 15 && this.fallingLeaves.length < 24 && Math.random() < leafRate) {
      this.fallingLeaves.push({
        x: canopy.x + (Math.random() - 0.5) * canopy.r * 1.5,
        y: canopy.y + (Math.random() - 0.5) * canopy.r * 0.6,
        vx: weather.windDir * (0.4 + weather.windSpeed * 2.2),
        vy: 0.45 + Math.random() * 0.6,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.08
      });
    }

    ctx.fillStyle = rgbStr(canopy.leafCol, 0.85);
    for (let i = this.fallingLeaves.length - 1; i >= 0; i--) {
      const l = this.fallingLeaves[i];
      l.x += l.vx + Math.sin(this.windClock * 2 + i) * 0.4;
      l.y += l.vy;
      l.rot += l.vrot;
      ctx.save();
      ctx.translate(l.x, l.y);
      ctx.rotate(l.rot);
      ctx.beginPath();
      ctx.ellipse(0, 0, 4.5, 2.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      if (l.y > groundY + 25 || l.x < -20 || l.x > w + 20) this.fallingLeaves.splice(i, 1);
    }

    // 2. Sunlit Floating Pollen / Dust Motes on clear Spring/Summer days
    if (sunPos.isDay && weather.rainIntensity < 0.1 && sunPos.strength > 0.45 && (weather.season === "Spring" || weather.season === "Summer")) {
      for (const m of this.pollenMotes) {
        m.x += weather.windDir * m.speed * (0.4 + weather.windSpeed) * dt;
        if (m.x > 1.05) m.x = -0.05;
        if (m.x < -0.05) m.x = 1.05;
        const mx = m.x * w;
        const my = m.y * h + Math.sin(this.windClock * 0.9 + m.phase) * 10;
        const alpha = (0.18 + 0.25 * Math.sin(this.windClock * 1.4 + m.phase)) * sunPos.strength;
        ctx.fillStyle = `rgba(255, 248, 214, ${alpha})`;
        ctx.beginPath();
        ctx.arc(mx, my, m.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 3. Night Fireflies (Background + Canopy Glow)
    if (nightAlpha > 0.35 && weather.rainIntensity < 0.15 && (weather.season === "Summer" || weather.season === "Spring")) {
      for (const f of this.fireflies) {
        const glow = 0.25 + 0.75 * Math.max(0, Math.sin(this.windClock * f.speed + f.phase));
        const fx = f.x * w + Math.sin(this.windClock * 0.5 + f.phase) * 24;
        const fy = f.y * h + Math.cos(this.windClock * 0.6 + f.phase) * 14;
        ctx.fillStyle = `rgba(215, 255, 145, ${glow * nightAlpha * 0.75})`;
        ctx.beginPath();
        ctx.arc(fx, fy, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }

      if (tree.alive && tree.age > 20) {
        for (const cf of this.canopyFireflies) {
          const glow = 0.2 + 0.8 * Math.max(0, Math.sin(this.windClock * cf.speed + cf.phase));
          const fx = canopy.x + cf.ox * canopy.r + Math.sin(this.windClock * 0.8 + cf.phase) * 6;
          const fy = canopy.y + cf.oy * canopy.r + Math.cos(this.windClock * 0.7 + cf.phase) * 5;
          const halo = ctx.createRadialGradient(fx, fy, 1, fx, fy, 20);
          halo.addColorStop(0, `rgba(235, 255, 165, ${glow * nightAlpha * 0.92})`);
          halo.addColorStop(0.4, `rgba(195, 245, 120, ${glow * nightAlpha * 0.28})`);
          halo.addColorStop(1, "rgba(195, 245, 120, 0)");
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(fx, fy, 20, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  _drawParticles(weather, groundY, dt) {
    const ctx = this.ctx;
    const { w, h } = this;
    const isSnow = weather.season === "Winter" && weather.temperature <= 1;
    const desired = weather.rainIntensity > 0.05 ? Math.floor(weather.rainIntensity * 165) : 0;

    while (this.particles.length < desired) {
      this.particles.push({
        x: Math.random() * w,
        y: Math.random() * h,
        speed: isSnow ? (0.6 + Math.random() * 1.1) : (9.5 + Math.random() * 8),
        len: 10 + Math.random() * 14
      });
    }
    if (this.particles.length > desired) this.particles.length = desired;

    ctx.strokeStyle = "rgba(210, 232, 248, 0.45)";
    ctx.fillStyle = "rgba(240, 248, 255, 0.78)";
    ctx.lineWidth = 1.2;

    for (const p of this.particles) {
      if (isSnow) {
        p.x += (weather.windDir * weather.windSpeed * 1.4) + Math.sin(this.windClock + p.y * 0.02) * 0.4;
        p.y += p.speed;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const slant = weather.windDir * weather.windSpeed * 5;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x + slant, p.y + p.len);
        ctx.stroke();
        p.x += slant * 0.6;
        p.y += p.speed;
      }

      if (p.y > h) { p.y = -15; p.x = Math.random() * w; }
      if (p.x < 0) p.x = w;
      if (p.x > w) p.x = 0;
    }

    if (!isSnow && weather.rainIntensity > 0.18 && this.rainSplashes.length < 22 && Math.random() < weather.rainIntensity * 0.6) {
      this.rainSplashes.push({
        x: Math.random() * w,
        y: groundY + 12 + Math.random() * (h - groundY - 20),
        r: 1.5,
        alpha: 0.45
      });
    }
    for (let i = this.rainSplashes.length - 1; i >= 0; i--) {
      const sp = this.rainSplashes[i];
      sp.r += 18 * dt;
      sp.alpha -= 1.1 * dt;
      ctx.strokeStyle = `rgba(215, 235, 250, ${Math.max(0, sp.alpha)})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(sp.x, sp.y, sp.r, sp.r * 0.32, 0, 0, Math.PI * 2);
      ctx.stroke();
      if (sp.alpha <= 0) this.rainSplashes.splice(i, 1);
    }
  }

  _drawPostFX(weather, goldenWarmth, nightAlpha) {
    const ctx = this.ctx;
    const { w, h } = this;

    if (goldenWarmth > 0.08) {
      const warmGrad = ctx.createLinearGradient(0, h * 0.25, 0, h);
      warmGrad.addColorStop(0, `rgba(255, 198, 132, ${0.12 * goldenWarmth})`);
      warmGrad.addColorStop(1, `rgba(255, 148, 92, ${0.05 * goldenWarmth})`);
      ctx.fillStyle = warmGrad;
      ctx.fillRect(0, 0, w, h);
    } else if (nightAlpha > 0.25) {
      ctx.fillStyle = `rgba(20, 42, 78, ${0.12 * nightAlpha})`;
      ctx.fillRect(0, 0, w, h);
    } else if (weather.currentType === "heatwave") {
      const heatGrad = ctx.createLinearGradient(0, h * 0.5, 0, h);
      heatGrad.addColorStop(0, "rgba(255, 210, 120, 0)");
      heatGrad.addColorStop(1, "rgba(255, 190, 95, 0.11)");
      ctx.fillStyle = heatGrad;
      ctx.fillRect(0, h * 0.5, w, h * 0.5);
    }

    const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.36, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
    vig.addColorStop(0, "rgba(0,0,0,0)");
    vig.addColorStop(1, "rgba(8,14,22,0.22)");
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
  }
};