window.TGrowth = window.TGrowth || {};

TGrowth.WorldEntities = class WorldEntities {
  constructor() {
    this.pedestrians = [];
    this.cats = [];
    this.dog = null;
    this.newton = null;
    this.bonkCoconut = null;
    this.lastEventMsg = null;
  }

  reset() {
    this.pedestrians = [];
    this.cats = [];
    this.dog = null;
    this.newton = null;
    this.bonkCoconut = null;
  }

  update(dt, w, groundY, tree, weather, mode, canopyAnchor) {
    this.lastEventMsg = null;
    const isDay = weather.timeOfDay > 0.24 && weather.timeOfDay < 0.76;
    const isNight = !isDay;
    const isMorning = weather.timeOfDay >= 0.24 && weather.timeOfDay <= 0.40;
    const calmWeather = weather.rainIntensity < 0.25 && weather.currentType !== "storm";
    const hasGoodShade = tree.alive && tree.age >= 38 && tree.species !== "coconut";

    // 1. Everyday Civilians & Seasonal Travelers
    const warmSeason = weather.season === "Spring" || weather.season === "Summer";
    const topPalette = [
      [214, 218, 224], // Off-white shirt
      [84, 128, 166],  // Soft denim blue
      [186, 112, 92],  // Terracotta casual
      [96, 138, 112],  // Sage green
      [196, 168, 104], // Warm mustard
      [52, 64, 82]     // Deep navy
    ];
    const pantPalette = [
      [42, 48, 60],
      [62, 54, 48],
      [54, 66, 82]
    ];
    const scarfPalette = [[212, 114, 88], [224, 186, 108], [142, 188, 206]];

    if (isDay && calmWeather && this.pedestrians.length < 3 && Math.random() < 0.0028) {
      const dir = Math.random() < 0.5 ? 1 : -1;
      const styles = warmSeason
        ? ["casual", "backpack", "dress", "casual", "traveler"]
        : ["traveler", "backpack", "casual", "traveler"];
      const style = styles[Math.floor(Math.random() * styles.length)];

      this.pedestrians.push({
        x: dir === 1 ? -30 : w + 30,
        y: groundY - 4 + Math.random() * 6,
        vx: dir * (16 + Math.random() * 11),
        dir,
        phase: Math.random() * Math.PI * 2,
        scale: 0.76 + Math.random() * 0.2,
        style,
        topCol: topPalette[Math.floor(Math.random() * topPalette.length)],
        pantCol: pantPalette[Math.floor(Math.random() * pantPalette.length)],
        accentCol: scarfPalette[Math.floor(Math.random() * scarfPalette.length)],
        hairCol: Math.random() < 0.65 ? [38, 34, 36] : [86, 62, 46],
        hasHat: style === "traveler" && Math.random() < 0.45
      });
    }
    for (let i = this.pedestrians.length - 1; i >= 0; i--) {
      const p = this.pedestrians[i];
      p.x += p.vx * dt;
      p.phase += dt * 4.8;
      if (p.x < -45 || p.x > w + 45) this.pedestrians.splice(i, 1);
    }

    // 2. Illustrated Stray Cats
    const catCoats = [
      { body: [192, 128, 72], accent: [232, 198, 158] },
      { body: [52, 56, 66],   accent: [222, 226, 232] },
      { body: [138, 128, 120], accent: [92, 84, 78] }
    ];
    if (calmWeather && this.cats.length < 1 && Math.random() < 0.0018) {
      const dir = Math.random() < 0.5 ? 1 : -1;
      const coat = catCoats[Math.floor(Math.random() * catCoats.length)];
      this.cats.push({
        x: dir === 1 ? -25 : w + 25,
        y: groundY + 19 + Math.random() * 18,
        dir,
        speed: 22 + Math.random() * 8,
        state: "walk",
        pauseTimer: 0,
        phase: Math.random() * Math.PI * 2,
        coat
      });
    }
    for (let i = this.cats.length - 1; i >= 0; i--) {
      const c = this.cats[i];
      c.phase += dt * 6;
      if (c.state === "walk") {
        c.x += c.dir * c.speed * dt;
        if (Math.random() < 0.004 && c.x > w * 0.2 && c.x < w * 0.8) {
          c.state = "sit";
          c.pauseTimer = 3.5 + Math.random() * 4;
        }
      } else {
        c.pauseTimer -= dt;
        if (c.pauseTimer <= 0) c.state = "walk";
      }
      if (c.x < -38 || c.x > w + 38) this.cats.splice(i, 1);
    }

    // 3. The Visiting Dog (sleeps under shady trees; rare passing & grave in Companion)
    if (!this.dog && hasGoodShade && calmWeather && (isNight || isMorning) && Math.random() < 0.0022) {
      const fromLeft = Math.random() < 0.5;
      this.dog = {
        x: fromLeft ? -30 : w + 30,
        y: groundY + 13,
        targetX: w * 0.5 - 46,
        dir: fromLeft ? 1 : -1,
        state: "walkIn",
        timer: 14 + Math.random() * 14,
        eyeGlow: 0,
        alpha: 1,
        phase: 0
      };
    }

    if (this.dog) {
      const d = this.dog;
      d.phase += dt * 5.2;
      if (d.state === "walkIn") {
        d.dir = d.targetX >= d.x ? 1 : -1;
        d.x += d.dir * 26 * dt;
        if (Math.abs(d.targetX - d.x) < 4) {
          d.state = "sleep";
          if (mode === "companion" && isNight && !tree.hasDogGrave && Math.random() < 0.08) {
            d.state = "dying";
            d.timer = 7.5;
          }
        }
      } else if (d.state === "sleep") {
        d.timer -= dt;
        if (d.timer <= 0 || !calmWeather || !tree.alive) d.state = "walkOut";
      } else if (d.state === "dying") {
        d.timer -= dt;
        if (d.timer > 3.0) {
          d.eyeGlow = Math.min(1, d.eyeGlow + dt * 0.45);
        } else {
          d.eyeGlow = Math.max(0, d.eyeGlow - dt * 0.5);
          d.alpha = Math.max(0, d.timer / 3.0);
        }
        if (d.timer <= 0) {
          tree.hasDogGrave = true;
          this.dog = null;
          this.lastEventMsg = "The quiet stray passed peacefully beneath your tree. A small earthen grave now rests by the roots.";
        }
      } else if (d.state === "walkOut") {
        d.dir = 1;
        d.x += 26 * dt;
        if (d.x > w + 45) this.dog = null;
      }
    }

    // 4. Isaac Newton (Sits under shady trees; rare Coconut Bonk in Sandbox)
    if (!this.newton && isDay && calmWeather && tree.alive && tree.age >= 50) {
      const canSitNormal = tree.species !== "coconut" && Math.random() < 0.0014;
      const canSandboxBonk = mode === "sandbox" && tree.species === "coconut" && Math.random() < 0.0022;

      if (canSitNormal || canSandboxBonk) {
        const fromLeft = Math.random() < 0.5;
        this.newton = {
          x: fromLeft ? -30 : w + 30,
          y: groundY + 11,
          targetX: w * 0.5 + 38,
          dir: fromLeft ? 1 : -1,
          state: "walkIn",
          timer: canSandboxBonk ? 2.6 : (13 + Math.random() * 10),
          willBonk: canSandboxBonk,
          phase: 0
        };
      }
    }

    if (this.newton) {
      const n = this.newton;
      n.phase += dt * 4.8;
      if (n.state === "walkIn") {
        n.dir = n.targetX >= n.x ? 1 : -1;
        n.x += n.dir * 24 * dt;
        if (Math.abs(n.targetX - n.x) < 4) {
          n.state = "sit";
          n.dir = -1;
        }
      } else if (n.state === "sit") {
        n.timer -= dt;
        if (n.willBonk && n.timer <= 0 && !this.bonkCoconut) {
          this.bonkCoconut = { x: n.x, y: canopyAnchor.y + 10, vy: 0 };
        } else if (!n.willBonk && (n.timer <= 0 || !isDay || !calmWeather)) {
          n.state = "walkOut";
        }
      } else if (n.state === "fainted") {
        n.timer -= dt;
        if (n.timer <= 0) n.state = "walkOut";
      } else if (n.state === "walkOut") {
        n.dir = 1;
        n.x += 25 * dt;
        if (n.x > w + 50) this.newton = null;
      }
    }

    if (this.bonkCoconut && this.newton) {
      const b = this.bonkCoconut;
      b.vy += 460 * dt;
      b.y += b.vy * dt;
      if (b.y >= this.newton.y - 25) {
        this.bonkCoconut = null;
        this.newton.state = "fainted";
        this.newton.timer = 4.4;
        this.lastEventMsg = "🥥 BONK! A coconut landed straight on Isaac Newton's head.";
      }
    }
  }

  _col(rgb, dim, a = 1) {
    return `rgba(${Math.round(rgb[0] * dim)}, ${Math.round(rgb[1] * dim)}, ${Math.round(rgb[2] * dim)}, ${a})`;
  }

  render(ctx, w, groundY, tree, nightDim, windClock, sunPos = { side: 0, strength: 0.6 }, weather = { windDir: 1, windSpeed: 0.2 }) {
    // 1. Quiet Earthen Dog Grave
    if (tree.hasDogGrave) {
      const gx = w * 0.5 - 66;
      const gy = groundY + 14;
      ctx.save();
      ctx.fillStyle = "rgba(12, 20, 24, 0.22)";
      ctx.beginPath();
      ctx.ellipse(gx, gy + 2, 20, 5, 0, 0, Math.PI * 2);
      ctx.fill();

      const moundGrad = ctx.createLinearGradient(gx, gy - 8, gx, gy + 2);
      moundGrad.addColorStop(0, this._col([94, 72, 54], nightDim));
      moundGrad.addColorStop(1, this._col([58, 44, 34], nightDim));
      ctx.fillStyle = moundGrad;
      ctx.beginPath();
      ctx.ellipse(gx, gy, 17, 6.5, 0, Math.PI, 0);
      ctx.fill();

      ctx.fillStyle = this._col([142, 148, 152], nightDim);
      ctx.beginPath();
      ctx.ellipse(gx - 6, gy - 4, 4.5, 5.5, -0.15, Math.PI, 0);
      ctx.fill();

      const sway = Math.sin(windClock * 2) * (1.2 + weather.windSpeed * 4);
      ctx.strokeStyle = this._col([78, 132, 84], nightDim);
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(gx + 5, gy - 3);
      ctx.quadraticCurveTo(gx + 5 + sway * 0.5, gy - 8, gx + 6 + sway, gy - 12);
      ctx.stroke();
      ctx.fillStyle = `rgba(246, 250, 255, ${0.85 * nightDim + 0.15})`;
      ctx.beginPath();
      ctx.arc(gx + 6 + sway, gy - 13, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 2. Everyday Civilians & Travelers
    for (const p of this.pedestrians) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.scale(p.dir * p.scale, p.scale);

      ctx.fillStyle = `rgba(12, 20, 26, ${0.24 * sunPos.strength})`;
      ctx.beginPath();
      ctx.ellipse(0, 1, 10, 3, 0, 0, Math.PI * 2);
      ctx.fill();

      const stride = Math.sin(p.phase);
      const bob = Math.abs(Math.cos(p.phase)) * 1.4;

      const drawLeg = (ang, shade) => {
        ctx.save();
        ctx.translate(0, -12 - bob);
        ctx.rotate(ang);
        ctx.fillStyle = this._col(p.pantCol, nightDim * shade);
        ctx.beginPath();
        ctx.moveTo(-2.2, 0); ctx.lineTo(2.2, 0);
        ctx.lineTo(1.2, 12.2); ctx.lineTo(-1.4, 12.2);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      };
      drawLeg(-stride * 0.42, 0.78);
      drawLeg(stride * 0.42, 1.0);

      // Back arm swing (for casual / backpack / dress civilians)
      if (p.style !== "traveler") {
        ctx.save();
        ctx.translate(0, -22.5 - bob);
        ctx.rotate(-stride * 0.35);
        ctx.strokeStyle = this._col(p.topCol.map(v => v * 0.85), nightDim);
        ctx.lineWidth = 2.6;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(0, 0); ctx.lineTo(0, 9.5);
        ctx.stroke();
        ctx.restore();
      }

      if (p.style === "backpack") {
        // Casual backpack behind torso
        ctx.fillStyle = this._col(p.accentCol.map(v => v * 0.78), nightDim);
        ctx.beginPath();
        ctx.roundRect(-7.5, -23.5 - bob, 5, 10.5, 2.2);
        ctx.fill();
      }

      if (p.style === "traveler") {
        const coatSway = -stride * 1.6 + weather.windDir * p.dir * weather.windSpeed * 4;
        ctx.fillStyle = this._col(p.topCol, nightDim);
        ctx.beginPath();
        ctx.moveTo(-3.5, -24 - bob);
        ctx.quadraticCurveTo(0, -26 - bob, 4.2, -23.5 - bob);
        ctx.lineTo(5.6 + coatSway * 0.3, -8.5 - bob);
        ctx.quadraticCurveTo(0, -7 - bob, -6.5 + coatSway, -8.5 - bob);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = this._col(p.accentCol, nightDim);
        ctx.lineWidth = 2.4;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(2, -23.5 - bob);
        ctx.quadraticCurveTo(-5, -23 - bob, -10 + coatSway * 0.8, -19.5 - bob + Math.sin(windClock * 4 + p.phase) * 1.6);
        ctx.stroke();
      } else if (p.style === "dress") {
        // Casual flowing sundress / kurta
        const hemSway = -stride * 1.5 + weather.windDir * p.dir * weather.windSpeed * 3.5;
        ctx.fillStyle = this._col(p.topCol, nightDim);
        ctx.beginPath();
        ctx.moveTo(-3.2, -24 - bob);
        ctx.quadraticCurveTo(0, -25.5 - bob, 3.6, -23.8 - bob);
        ctx.lineTo(6.2 + hemSway * 0.3, -6 - bob);
        ctx.quadraticCurveTo(0, -4.5 - bob, -6.8 + hemSway, -6 - bob);
        ctx.closePath();
        ctx.fill();
      } else {
        // Casual everyday shirt / hoodie torso
        ctx.fillStyle = this._col(p.topCol, nightDim);
        ctx.beginPath();
        ctx.roundRect(-4.2, -24.5 - bob, 8.4, 13.5, 3);
        ctx.fill();
      }

      // Front arm swing for casual civilians
      if (p.style !== "traveler") {
        ctx.save();
        ctx.translate(0.5, -22.5 - bob);
        ctx.rotate(stride * 0.35);
        ctx.strokeStyle = this._col(p.topCol, nightDim);
        ctx.lineWidth = 2.6;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(0, 0); ctx.lineTo(0, 9.5);
        ctx.stroke();
        ctx.restore();
      }

      // Head & hair
      ctx.fillStyle = this._col([224, 194, 168], nightDim);
      ctx.beginPath();
      ctx.arc(0.5, -28.5 - bob, 3.8, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = this._col(p.hairCol, nightDim);
      ctx.beginPath();
      ctx.arc(0, -29.2 - bob, 3.9, Math.PI * 0.85, Math.PI * 2.1);
      ctx.fill();
      if (p.style === "dress") {
        // Soft ponytail / longer hair silhouette
        ctx.beginPath();
        ctx.ellipse(-3.2, -27 - bob, 2.2, 4.2, 0.2, 0, Math.PI * 2);
        ctx.fill();
      }

      if (p.hasHat) {
        ctx.fillStyle = this._col(p.topCol.map(v => v * 0.75), nightDim);
        ctx.beginPath();
        ctx.ellipse(0.5, -31.5 - bob, 6.5, 1.8, -0.06, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(0.5, -32.2 - bob, 3.3, Math.PI, 0);
        ctx.fill();
      }
      ctx.restore();
    }

    // 3. Illustrated Stray Cats
    for (const c of this.cats) {
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.scale(c.dir, 1);

      ctx.fillStyle = `rgba(12, 20, 24, ${0.22 * sunPos.strength})`;
      ctx.beginPath();
      ctx.ellipse(0, 1, 9, 2.6, 0, 0, Math.PI * 2);
      ctx.fill();

      const bodyCol = this._col(c.coat.body, nightDim);
      const accentCol = this._col(c.coat.accent, nightDim);

      if (c.state === "sit") {
        ctx.strokeStyle = bodyCol;
        ctx.lineWidth = 2.2;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(-4, -2);
        ctx.quadraticCurveTo(-11, -5 + Math.sin(windClock * 2.5) * 2, -8, -11);
        ctx.stroke();

        ctx.fillStyle = bodyCol;
        ctx.beginPath();
        ctx.moveTo(-5, 0);
        ctx.quadraticCurveTo(-6, -10, 0, -12);
        ctx.quadraticCurveTo(5.5, -10, 4.5, 0);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = accentCol;
        ctx.beginPath();
        ctx.ellipse(2.5, -5.5, 2.2, 4.2, 0.1, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = bodyCol;
        ctx.beginPath();
        ctx.arc(2.5, -14, 3.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(0, -16); ctx.lineTo(-0.8, -20); ctx.lineTo(2.2, -17);
        ctx.moveTo(3, -17); ctx.lineTo(5.4, -20); ctx.lineTo(5.8, -15.8);
        ctx.fill();
      } else {
        const step = Math.sin(c.phase) * 3.2;
        ctx.strokeStyle = bodyCol;
        ctx.lineWidth = 2.1;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(-7.5, -6.5);
        ctx.bezierCurveTo(-13, -10, -12, -16, -9 + Math.sin(windClock * 3) * 2, -17);
        ctx.stroke();

        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-5.5, -4); ctx.lineTo(-5.5 - step, 0);
        ctx.moveTo(-3.5, -4); ctx.lineTo(-3.5 + step * 0.7, 0);
        ctx.moveTo(4, -4);    ctx.lineTo(4 + step, 0);
        ctx.moveTo(6, -4);    ctx.lineTo(6 - step * 0.7, 0);
        ctx.stroke();

        ctx.fillStyle = bodyCol;
        ctx.beginPath();
        ctx.ellipse(0, -6.5, 8.2, 4.1, -0.05, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(8.2, -9.8, 3.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(6.2, -12); ctx.lineTo(5.6, -15.8); ctx.lineTo(8.2, -12.8);
        ctx.moveTo(8.5, -12.8); ctx.lineTo(10.5, -15.8); ctx.lineTo(11, -11.5);
        ctx.fill();
      }
      ctx.restore();
    }

    // 4. Visiting Dog
    if (this.dog) {
      const d = this.dog;
      ctx.save();
      ctx.globalAlpha = d.alpha;
      ctx.translate(d.x, d.y);
      ctx.scale(d.dir, 1);

      ctx.fillStyle = `rgba(12, 18, 22, ${0.26 * sunPos.strength})`;
      ctx.beginPath();
      ctx.ellipse(0, 1.5, 14, 3.8, 0, 0, Math.PI * 2);
      ctx.fill();

      const furMain = this._col([136, 98, 66], nightDim);
      const furDark = this._col([88, 62, 42], nightDim);
      const furBelly = this._col([178, 144, 106], nightDim);

      if (d.state === "sleep" || d.state === "dying") {
        const breath = Math.sin(windClock * 2.2) * 0.7;
        ctx.fillStyle = furMain;
        ctx.beginPath();
        ctx.ellipse(-1, -5 - breath * 0.3, 13, 6.2 + breath * 0.3, -0.04, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = furDark;
        ctx.lineWidth = 3;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(-12, -4);
        ctx.quadraticCurveTo(-8, 1, 2, -1);
        ctx.stroke();
        ctx.fillStyle = furMain;
        ctx.beginPath();
        ctx.ellipse(10, -5.5, 5.2, 4.2, 0.12, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(14.5, -4.5, 3, 2, 0.05, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = furDark;
        ctx.beginPath();
        ctx.ellipse(8.2, -5.2, 2.2, 4, 0.3, 0, Math.PI * 2);
        ctx.fill();

        if (d.eyeGlow > 0.05) {
          ctx.fillStyle = `rgba(220, 248, 255, ${d.eyeGlow})`;
          ctx.shadowColor = "rgba(180, 235, 255, 0.95)";
          ctx.shadowBlur = 10;
          ctx.beginPath();
          ctx.arc(12.2, -6.2, 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        const step = Math.sin(d.phase) * 4.2;
        const bob = Math.abs(Math.cos(d.phase)) * 1.1;

        ctx.strokeStyle = furMain;
        ctx.lineWidth = 3;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(-11, -11 - bob);
        ctx.quadraticCurveTo(-16, -15 - bob + Math.sin(windClock * 7) * 2.5, -15, -19 - bob);
        ctx.stroke();

        ctx.strokeStyle = furDark;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(-7, -7 - bob); ctx.lineTo(-7 - step, 0);
        ctx.moveTo(6, -7 - bob);  ctx.lineTo(6 + step, 0);
        ctx.stroke();

        ctx.strokeStyle = furMain;
        ctx.beginPath();
        ctx.moveTo(-9, -7 - bob); ctx.lineTo(-9 + step * 0.85, 0);
        ctx.moveTo(8, -7 - bob);  ctx.lineTo(8 - step * 0.85, 0);
        ctx.stroke();

        ctx.fillStyle = furMain;
        ctx.beginPath();
        ctx.ellipse(0, -10.5 - bob, 12, 5.8, -0.04, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = furBelly;
        ctx.beginPath();
        ctx.ellipse(1, -8.2 - bob, 8.5, 2.5, 0, 0, Math.PI);
        ctx.fill();

        ctx.fillStyle = furMain;
        ctx.beginPath();
        ctx.arc(11.5, -15.5 - bob, 4.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(16, -14.8 - bob, 3.4, 2.2, 0.08, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = furDark;
        ctx.beginPath();
        ctx.ellipse(9.5, -14.8 - bob, 2.2, 4.2, 0.25, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 5. Isaac Newton
    if (this.newton) {
      const n = this.newton;
      ctx.save();
      ctx.translate(n.x, n.y);

      const coatCol = this._col([58, 44, 52], nightDim);
      const pantsCol = this._col([38, 34, 40], nightDim);
      const hairCol = this._col([112, 96, 84], nightDim);
      const skinCol = this._col([232, 202, 174], nightDim);

      if (n.state === "fainted") {
        ctx.fillStyle = `rgba(12, 18, 24, ${0.25 * sunPos.strength})`;
        ctx.beginPath();
        ctx.ellipse(12, 2, 19, 4, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = this._col([238, 230, 212], nightDim);
        ctx.beginPath();
        ctx.moveTo(-16, 1); ctx.lineTo(-9, -2); ctx.lineTo(-2, 1); ctx.lineTo(-9, 3);
        ctx.closePath();
        ctx.fill();

        ctx.save();
        ctx.rotate(Math.PI * 0.48);
        ctx.fillStyle = coatCol;
        ctx.beginPath();
        ctx.roundRect(-5, -24, 10, 16, 3);
        ctx.fill();
        ctx.fillStyle = pantsCol;
        ctx.fillRect(-3.5, -8, 3, 10);
        ctx.fillRect(0.5, -8, 3, 10);
        ctx.fillStyle = hairCol;
        ctx.beginPath();
        ctx.ellipse(0, -29, 6.2, 5.8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = skinCol;
        ctx.beginPath();
        ctx.arc(1.2, -29.5, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        ctx.fillStyle = "rgba(255, 236, 130, 0.95)";
        for (let s = 0; s < 3; s++) {
          const ang = windClock * 5.2 + (s * Math.PI * 2) / 3;
          ctx.beginPath();
          ctx.arc(28 + Math.cos(ang) * 9, -11 + Math.sin(ang) * 4, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (n.state === "sit") {
        ctx.fillStyle = `rgba(12, 18, 24, ${0.26 * sunPos.strength})`;
        ctx.beginPath();
        ctx.ellipse(4, 1.5, 15, 3.8, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = pantsCol;
        ctx.beginPath();
        ctx.moveTo(-2, -5);
        ctx.lineTo(15, -3);
        ctx.lineTo(15, 1);
        ctx.lineTo(-3, 0);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = coatCol;
        ctx.beginPath();
        ctx.moveTo(-5.5, -21);
        ctx.quadraticCurveTo(0, -23, 5.5, -20);
        ctx.lineTo(6.5, -3);
        ctx.lineTo(-6.5, -2);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = this._col([236, 238, 242], nightDim);
        ctx.beginPath();
        ctx.moveTo(1, -21); ctx.lineTo(4.2, -16); ctx.lineTo(0.2, -16);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = hairCol;
        ctx.beginPath();
        ctx.ellipse(-0.5, -25.5, 6.2, 6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = skinCol;
        ctx.beginPath();
        ctx.arc(1.5, -26.2, 4.1, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = this._col([242, 234, 214], nightDim);
        ctx.beginPath();
        ctx.moveTo(5, -12);
        ctx.lineTo(12, -15);
        ctx.lineTo(14, -9);
        ctx.lineTo(7, -8);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.scale(n.dir, 1);
        ctx.fillStyle = `rgba(12, 18, 24, ${0.24 * sunPos.strength})`;
        ctx.beginPath();
        ctx.ellipse(0, 1, 11, 3.2, 0, 0, Math.PI * 2);
        ctx.fill();

        const stride = Math.sin(n.phase);
        const bob = Math.abs(Math.cos(n.phase)) * 1.4;

        const drawLeg = (ang, shade) => {
          ctx.save();
          ctx.translate(0, -12 - bob);
          ctx.rotate(ang);
          ctx.fillStyle = this._col([38, 34, 40], nightDim * shade);
          ctx.beginPath();
          ctx.moveTo(-2.4, 0); ctx.lineTo(2.4, 0);
          ctx.lineTo(1.3, 12.5); ctx.lineTo(-1.5, 12.5);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        };
        drawLeg(-stride * 0.4, 0.78);
        drawLeg(stride * 0.4, 1.0);

        ctx.fillStyle = coatCol;
        ctx.beginPath();
        ctx.moveTo(-4, -26 - bob);
        ctx.quadraticCurveTo(0, -28 - bob, 4.5, -25.5 - bob);
        ctx.lineTo(6.2, -9 - bob);
        ctx.lineTo(-6.8, -9 - bob);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = this._col([236, 238, 242], nightDim);
        ctx.beginPath();
        ctx.moveTo(1.5, -26 - bob); ctx.lineTo(4.2, -21 - bob); ctx.lineTo(0.8, -21 - bob);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = hairCol;
        ctx.beginPath();
        ctx.ellipse(-0.8, -30.5 - bob, 6.2, 5.8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = skinCol;
        ctx.beginPath();
        ctx.arc(1.2, -31.2 - bob, 4.1, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 6. Bonk Coconut
    if (this.bonkCoconut) {
      ctx.fillStyle = this._col([104, 72, 42], nightDim);
      ctx.beginPath();
      ctx.arc(this.bonkCoconut.x, this.bonkCoconut.y, 6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
};