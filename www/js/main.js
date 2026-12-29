(function () {
  const C = TGrowth.Config;
  const canvas = document.getElementById("gameCanvas");

  const splashOverlay = document.getElementById("splashOverlay");
  const welcomeOverlay = document.getElementById("welcomeOverlay");
  const thoughtBubble = document.getElementById("thoughtBubble");
  const hud = document.getElementById("hud");
  const exitZenBtn = document.getElementById("exitZenBtn");

  const modeBadge = document.getElementById("modeBadge");
  const stageBadge = document.getElementById("stageBadge");
  const daySeasonText = document.getElementById("daySeasonText");
  const clockText = document.getElementById("clockText");
  const weatherText = document.getElementById("weatherText");
  const windText = document.getElementById("windText");
  const eventLog = document.getElementById("eventLog");

  const speedGroup = document.getElementById("speedGroup");
  const tthoughtsBtn = document.getElementById("tthoughtsBtn");
  const audioBtn = document.getElementById("audioBtn");
  const volumeSlider = document.getElementById("volumeSlider");
  const zenBtn = document.getElementById("zenBtn");
  const switchModeBtn = document.getElementById("switchModeBtn");

  const moistureBar = document.getElementById("moistureBar");
  const healthBar = document.getElementById("healthBar");
  const gritBar = document.getElementById("gritBar");
  const ageText = document.getElementById("ageText");

  const waterBtn = document.getElementById("waterBtn");
  const fertilizeBtn = document.getElementById("fertilizeBtn");
  const stakeBtn = document.getElementById("stakeBtn");
  const shadeBtn = document.getElementById("shadeBtn");
  const pruneBtn = document.getElementById("pruneBtn");
  const speciesBtn = document.getElementById("speciesBtn");
  const replantBtn = document.getElementById("replantBtn");

  const aboutBtn = document.getElementById("aboutBtn");
  const aboutModal = document.getElementById("aboutModal");
  const closeAboutBtn = document.getElementById("closeAboutBtn");

  const speciesModal = document.getElementById("speciesModal");
  const speciesGrid = document.getElementById("speciesGrid");
  const closeModalBtn = document.getElementById("closeModalBtn");

  const renderer = new TGrowth.Renderer(canvas);
  const audio = new TGrowth.AudioEngine();
  const world = new TGrowth.WorldEntities();

  let currentMode = "companion";
  let inWelcome = true;
  let timeScale = 1;
  let tthoughtsOn = false;
  let lowHealthWarned = false;
  let logTimer = null;
  let thoughtTimer = null;
  let shakeCount = 0;
  let lastShakeTime = 0;
  let nextIdleThoughtAt = performance.now() + 26000;

  let weather = null;
  let tree = null;

  // --- Splash Screen Auto-Fade (Click to skip; tweak 2400ms to match your GIF) ---
  function dismissSplash() {
    if (splashOverlay) splashOverlay.classList.add("fade-out");
  }
  const splashAutoTimer = setTimeout(dismissSplash, 2400);
  if (splashOverlay) {
    splashOverlay.addEventListener("click", () => {
      clearTimeout(splashAutoTimer);
      dismissSplash();
    });
  }

  function getSaveKey(mode) {
    return mode === "sandbox" ? "tgrowth_sandbox_v1" : C.SAVE_KEY;
  }

  function showLog(msg, duration = 5000) {
    if (!msg || inWelcome) return;
    eventLog.textContent = msg;
    eventLog.classList.remove("hidden");
    clearTimeout(logTimer);
    logTimer = setTimeout(() => eventLog.classList.add("hidden"), duration);
  }

  function showThought(msg, duration = 4800) {
    if (!tthoughtsOn || currentMode !== "sandbox" || !tree.alive || !msg) return;
    thoughtBubble.textContent = `"${msg}"`;
    thoughtBubble.classList.remove("hidden");
    clearTimeout(thoughtTimer);
    thoughtTimer = setTimeout(() => thoughtBubble.classList.add("hidden"), duration);
  }

  function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function loadWorld(mode) {
    currentMode = mode;
    let saved = null;
    try {
      saved = JSON.parse(localStorage.getItem(getSaveKey(mode)));
    } catch (_) {}

    weather = new TGrowth.WeatherSystem(saved?.weather);
    tree = new TGrowth.Tree(saved?.tree);
    world.reset();
    renderer.fallingFruits = [];
    renderer.treeBirds = [];
    renderer.fallingLeaves = [];
    lowHealthWarned = false;

    // Companion Mode real-clock offline catch-up
    if (mode === "companion" && saved?.lastSavedAt) {
      const elapsedRealMs = Math.min(Date.now() - saved.lastSavedAt, 7 * 24 * 60 * 60 * 1000);
      if (elapsedRealMs > 60000) {
        const steps = Math.min(200, Math.ceil(elapsedRealMs / (5 * 60 * 1000)));
        const chunkMs = elapsedRealMs / steps;
        for (let i = 0; i < steps; i++) {
          weather.update(chunkMs, 1);
          tree.update(chunkMs / C.DAY_DURATION_MS, weather, false);
        }
      }
    }

    const isSandbox = mode === "sandbox";
    modeBadge.textContent = isSandbox ? "Sandbox" : "Companion";
    modeBadge.classList.toggle("sandbox", isSandbox);
    speedGroup.classList.toggle("hidden", !isSandbox);
    tthoughtsBtn.classList.toggle("hidden", !isSandbox);
    speciesBtn.classList.toggle("hidden", !isSandbox);

    if (!isSandbox) {
      timeScale = 1;
      tthoughtsOn = false;
      tthoughtsBtn.classList.remove("active-toggle");
      thoughtBubble.classList.add("hidden");
    } else {
      setSpeed(1, true);
    }
  }

  function saveGame() {
    if (!weather || !tree) return;
    localStorage.setItem(getSaveKey(currentMode), JSON.stringify({
      lastSavedAt: Date.now(),
      weather: weather.serialize(),
      tree: tree.serialize()
    }));
  }

  function setSpeed(speed, silent = false) {
    timeScale = speed;
    document.querySelectorAll(".speed-btn").forEach(b => {
      b.classList.toggle("active", Number(b.dataset.speed) === speed);
    });
    if (!silent) {
      showLog(speed === 1 ? "Real-time 1x (interactive branch physics enabled)." : `Sandbox Speed: ${speed}x`, 2800);
    }
  }

  loadWorld("companion");

  // --- Welcome Screen: Tap for Companion, Swipe Right or Click Pill for Sandbox ---
  let welcomeStartX = null;
  welcomeOverlay.addEventListener("pointerdown", e => {
    welcomeStartX = e.clientX;
  });
  welcomeOverlay.addEventListener("pointerup", e => {
    if (welcomeStartX === null) return;
    const dx = e.clientX - welcomeStartX;
    welcomeStartX = null;
    inWelcome = false;

    if (dx > 65) {
      welcomeOverlay.classList.add("slide-sandbox");
      loadWorld("sandbox");
      hud.classList.remove("hud-hidden");
      showLog("Entered Sandbox Mode. Timelapse, New Seed & TThoughts unlocked.", 3500);
    } else {
      welcomeOverlay.classList.add("fade-out");
      hud.classList.remove("hud-hidden");
      showLog("Companion Mode active. 6 real hours = 1 day.", 3000);
    }
  });

  // Outside welcomeOverlay so clicking the Sandbox pill works immediately on desktop/Linux
  const sandboxPill = document.querySelector(".welcome-swipe");
  if (sandboxPill) {
    sandboxPill.addEventListener("pointerup", e => {
      e.stopPropagation();
      welcomeStartX = null;
      inWelcome = false;
      welcomeOverlay.classList.add("slide-sandbox");
      loadWorld("sandbox");
      hud.classList.remove("hud-hidden");
      showLog("Entered Sandbox Mode. Timelapse, New Seed & TThoughts unlocked.", 3500);
    });
  }

  switchModeBtn.addEventListener("click", () => {
    saveGame();
    const next = currentMode === "companion" ? "sandbox" : "companion";
    loadWorld(next);
    showLog(next === "sandbox" ? "Switched to Sandbox Mode." : "Switched to Companion Mode (1x real-time).", 3000);
  });

  // --- Tactile Tree Physics (1x Speed Only, Accurate Tree Hitbox) ---
  let dragStartX = null;
  let didDrag = false;

  canvas.addEventListener("pointerdown", e => {
    if (inWelcome || timeScale !== 1 || !tree.alive) return;
    if (!renderer.isPointOnTree(e.clientX, e.clientY)) return;
    dragStartX = e.clientX;
    didDrag = false;
  });

  canvas.addEventListener("pointermove", e => {
    if (dragStartX === null || timeScale !== 1 || !tree.alive) return;
    const dx = e.clientX - dragStartX;
    if (Math.abs(dx) > 10) {
      didDrag = true;
      renderer.setDrag(dx);
    }
  });

  function endTreePointer(e) {
    if (dragStartX === null) return;
    dragStartX = null;
    if (timeScale !== 1 || !tree.alive) {
      renderer.releaseDrag();
      return;
    }
    if (didDrag) {
      renderer.releaseDrag();
      registerShake(renderer.startleBirds());
    } else {
      const dir = e.clientX < window.innerWidth * 0.5 ? 1 : -1;
      registerShake(renderer.applyShake(dir));
    }
  }

  function registerShake(startled) {
    const now = Date.now();
    if (now - lastShakeTime < 4500) shakeCount++;
    else shakeCount = 1;
    lastShakeTime = now;

    if (shakeCount >= 3) {
      showThought(startled > 0
        ? "Hey! Stop shaking me—you're scaring the birds out of their nest!"
        : "Seriously, stop pulling my branches. Even the leaves are dizzy.");
    } else if (startled > 0) {
      showThought("There go the birds. Thanks a lot.");
    }
  }

  canvas.addEventListener("pointerup", endTreePointer);
  canvas.addEventListener("pointercancel", () => {
    dragStartX = null;
    renderer.releaseDrag();
  });

  // --- Thunder & Lightning ---
  audio.onThunderFlash = () => {
    const directHit = tree.alive && tree.age > 35 && Math.random() < 0.015;
    renderer.triggerLightning(directHit);
    if (directHit) {
      const msg = tree.strikeByLightning();
      if (msg) showLog(msg, 8500);
      saveGame();
    }
  };

  // --- Controls & Inline SVG Audio Toggle ---
  document.querySelectorAll(".speed-btn").forEach(btn => {
    btn.addEventListener("click", () => setSpeed(Number(btn.dataset.speed)));
  });

  tthoughtsBtn.addEventListener("click", () => {
    tthoughtsOn = !tthoughtsOn;
    tthoughtsBtn.classList.toggle("active-toggle", tthoughtsOn);
    if (tthoughtsOn) {
      showThought("Oh great, now you can hear me. I'll try to keep it civil.");
    } else {
      thoughtBubble.classList.add("hidden");
    }
  });

  audioBtn.addEventListener("click", () => {
    const on = audio.toggle();
    audioBtn.innerHTML = on
      ? `<svg class="ui-icon" viewBox="0 0 24 24"><path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg><span>Sound On</span>`
      : `<svg class="ui-icon" viewBox="0 0 24 24"><path d="M11 5L6 9H2v6h4l5 4V5z"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg><span>Sound Off</span>`;
  });
  volumeSlider.addEventListener("input", e => audio.setVolume(Number(e.target.value)));

  function toggleZen() {
    const hidden = hud.classList.toggle("zen-hidden");
    exitZenBtn.classList.toggle("hidden", !hidden);
  }
  zenBtn.addEventListener("click", toggleZen);
  exitZenBtn.addEventListener("click", toggleZen);
  window.addEventListener("keydown", e => {
    if (!inWelcome && e.key.toLowerCase() === "h") toggleZen();
  });

  // --- Care Actions & Context-Aware TThoughts ---
  waterBtn.addEventListener("click", () => {
    const wasDry = tree.soilMoisture < 32;
    const msg = tree.water();
    showLog(msg);
    if (weather.rainIntensity > 0.35) {
      showThought("It's literally raining right now, you know.");
    } else if (tree.soilMoisture > 80) {
      showThought(pick(["I'm a tree, not a submarine. Easy on the water.", "My roots are starting to wrinkle."]));
    } else if (wasDry) {
      showThought(pick(["Ah, finally! That hit the spot.", "Much better. My leaves were getting crispy."]));
    }
  });

  fertilizeBtn.addEventListener("click", () => {
    const msg = tree.fertilize();
    showLog(msg);
    if (tree.fertilizer > 60) {
      showThought(pick([
        "Whoa, too much fertilizer! My roots feel like they drank three espressos.",
        "Easy on the chemicals—one cold breeze and I'm toast."
      ]));
    } else {
      showThought("Ooh, fancy soil snacks. Don't spoil me too much.");
    }
  });

  stakeBtn.addEventListener("click", () => {
    const msg = tree.toggleStake();
    showLog(msg);
    const windy = weather.currentType === "storm" || weather.windSpeed > 0.55;
    if (tree.isStaked) {
      showThought(windy
        ? pick(["Hold me steady! This wind is no joke.", "Good timing—I actually needed the backup."])
        : pick(["Stakes on a calm day? Let me stretch a little.", "I can stand on my own, thanks."]));
    } else {
      showThought(windy ? "Wait—you're taking the stakes OFF in this wind?!" : "Freedom! Time to build some real wood.");
    }
  });

  shadeBtn.addEventListener("click", () => {
    const msg = tree.toggleShade();
    showLog(msg);
    const needsCover = weather.currentType === "heatwave" || weather.currentType === "frost" || weather.rainIntensity > 0.25;
    if (tree.isShaded) {
      if (weather.rainIntensity > 0.25) showThought("Ah, my own personal umbrella. Cozy.");
      else if (weather.currentType === "heatwave") showThought("Bless you. That sun was roasting my leaves.");
      else if (weather.currentType === "frost") showThought("Thanks for the blanket—my twigs were freezing.");
      else showThought("A shade cloth in this nice weather? I literally eat sunlight.");
    } else {
      showThought(needsCover ? "Hey! Put the cover back, it's rough out here!" : "Ah, full sky again.");
    }
  });

  pruneBtn.addEventListener("click", () => {
    const hadDisease = tree.disease > 5;
    showLog(tree.prune());
    showThought(hadDisease ? "Whew, that blighted twig was itchy." : "Ow! That was a perfectly good branch.");
  });

  function openSpeciesPicker() {
    speciesGrid.innerHTML = "";
    for (const [id, spec] of Object.entries(C.SPECIES)) {
      const card = document.createElement("button");
      card.className = "species-card";
      card.innerHTML = `<strong>${spec.name}</strong><span>${spec.desc}</span>`;
      card.addEventListener("click", () => {
        tree = new TGrowth.Tree(null, id);
        world.reset();
        lowHealthWarned = false;
        renderer.fallingFruits = [];
        renderer.treeBirds = [];
        speciesModal.classList.add("hidden");
        saveGame();
        showLog(`Planted a ${spec.name} seed. Let it feel the breeze.`);
      });
      speciesGrid.appendChild(card);
    }
    speciesModal.classList.remove("hidden");
  }

  speciesBtn.addEventListener("click", openSpeciesPicker);
  replantBtn.addEventListener("click", openSpeciesPicker);
  closeModalBtn.addEventListener("click", () => speciesModal.classList.add("hidden"));
  
  aboutBtn.addEventListener("click", () => aboutModal.classList.remove("hidden"));
  closeAboutBtn.addEventListener("click", () => aboutModal.classList.add("hidden"));
  aboutModal.addEventListener("click", e => {
    if (e.target === aboutModal) aboutModal.classList.add("hidden");
  });

  // --- Main Loop ---
  let lastFrame = performance.now();
  let lastSave = performance.now();

  function tick(now) {
    const realDeltaMs = Math.min(100, now - lastFrame);
    lastFrame = now;
    const simDeltaMs = realDeltaMs * timeScale;

    const weatherShift = weather.update(simDeltaMs, realDeltaMs / 1000);
    const treeAlert = tree.update(simDeltaMs / C.DAY_DURATION_MS, weather, !!weatherShift);

    if (tree.alive && tree.canopyHealth < 35 && timeScale > 60 && !lowHealthWarned) {
      lowHealthWarned = true;
      setSpeed(1, true);
      showLog("Timelapse paused to 1x—your tree's canopy is struggling. Check soil or weather.", 7500);
    } else if (tree.canopyHealth > 55) {
      lowHealthWarned = false;
    }

    if (treeAlert) showLog(treeAlert, 7500);
    else if (weatherShift && timeScale <= 60) showLog(`Weather shifting to ${weatherShift}...`, 3500);

    audio.update(weather);
    const sceneInfo = renderer.render(tree, weather, world, now / 1000, timeScale);
    world.update(realDeltaMs / 1000, renderer.w, sceneInfo.groundY, tree, weather, currentMode, sceneInfo.canopyAnchor);
    if (world.lastEventMsg) {
      showLog(world.lastEventMsg, 7500);
      saveGame();
    }

    if (tthoughtsOn && currentMode === "sandbox" && timeScale === 1 && now > nextIdleThoughtAt) {
      nextIdleThoughtAt = now + 26000 + Math.random() * 16000;
      if (world.newton?.state === "fainted") showThought("I tried to warn him not to sit under a coconut palm.");
      else if (world.newton?.state === "sit") showThought("That guy keeps staring at my apples. Should I drop one?");
      else if (world.dog?.state === "sleep") showThought("Shh... the dog is asleep by my roots.");
      else if (weather.currentType === "rain") showThought("Nothing beats a quiet rain.");
      else if (weather.season === "Autumn") showThought("Losing leaves again. Happens every year, still dramatic.");
      else showThought(pick(["Just standing here. Doing tree things.", "Nice breeze today.", "Patience is literally my whole job."]));
    }

    // Update HUD
    stageBadge.textContent = `${tree.getSpec().name} · ${tree.getStageName()}`;
    daySeasonText.textContent = `Day ${weather.dayNumber} · ${weather.season}`;
    clockText.textContent = weather.getFormattedClock();
    weatherText.textContent = `${C.WEATHERS[weather.currentType].label} · ${weather.temperature}°C`;
    windText.textContent = weather.getWindLabel();

    moistureBar.style.width = `${tree.soilMoisture}%`;
    healthBar.style.width = `${tree.canopyHealth}%`;
    gritBar.style.width = `${tree.getGritScore()}%`;
    ageText.textContent = `${tree.age.toFixed(1)}%`;

    stakeBtn.classList.toggle("active-toggle", tree.isStaked);
    shadeBtn.classList.toggle("active-toggle", tree.isShaded);
    replantBtn.classList.toggle("hidden", tree.alive);

    if (now - lastSave > 10000) {
      saveGame();
      lastSave = now;
    }

    requestAnimationFrame(tick);
  }

  window.addEventListener("beforeunload", saveGame);
  requestAnimationFrame(tick);
})();

function handleAppPause() {
  // 1. Save your current game state immediately
  if (typeof saveGame === 'function') {
    saveGame();
  }

  // 2. Suspend the Web Audio API context so sound stops immediately
  if (typeof audioCtx !== 'undefined' && audioCtx && audioCtx.state === 'running') {
    audioCtx.suspend();
  }
}

function handleAppResume() {
  // Resume audio when the user switches back to the game
  if (typeof audioCtx !== 'undefined' && audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume();
  }
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    handleAppPause();
  } else {
    handleAppResume();
  }
});

// Extra safety nets for Android back/exit gestures
window.addEventListener('pagehide', handleAppPause);
window.addEventListener('beforeunload', handleAppPause);
