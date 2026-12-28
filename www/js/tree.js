window.TGrowth = window.TGrowth || {};

TGrowth.Tree = class Tree {
  constructor(saved, speciesOverride = null) {
    this.species = speciesOverride || saved?.species || "apple";
    this.seed = saved?.seed ?? Math.floor(Math.random() * 1000000);
    // Unique genetic variance per tree
    this.heightVar = saved?.heightVar ?? (0.86 + Math.random() * 0.30);
    this.branchVar = saved?.branchVar ?? (0.88 + Math.random() * 0.24);

    this.age = saved?.age ?? 1.5;
    this.soilMoisture = saved?.soilMoisture ?? 60;
    this.canopyHealth = saved?.canopyHealth ?? 95;
    this.rootStrength = saved?.rootStrength ?? 25;
    this.trunkStrength = saved?.trunkStrength ?? 25;
    this.fertilizer = saved?.fertilizer ?? 0; // 0..100 (>60 = toxic overcare)
    this.disease = saved?.disease ?? 0;

    this.isStaked = saved?.isStaked ?? false;
    this.isShaded = saved?.isShaded ?? false;
    this.alive = saved?.alive ?? true;
    this.deathType = saved?.deathType ?? null; // "withered" | "uprooted" | "snapped" | "burned"
    this.fallDir = saved?.fallDir ?? 1;
    this.deathReason = saved?.deathReason ?? "";
    this.hasDogGrave = saved?.hasDogGrave ?? false;
  }

  getSpec() {
    return TGrowth.Config.SPECIES[this.species] || TGrowth.Config.SPECIES.apple;
  }

  getStageName() {
    if (this.deathType === "burned")   return "Charred";
    if (this.deathType === "snapped")  return "Snapped";
    if (this.deathType === "uprooted") return "Fallen";
    if (!this.alive) return "Withered";
    if (this.age < 5)  return "Seedling";
    if (this.age < 22) return "Sapling";
    if (this.age < 55) return "Young Tree";
    if (this.age < 85) return "Mature";
    return "Ancient";
  }

  getGritScore() {
    return (this.rootStrength + this.trunkStrength) / 2;
  }

  strikeByLightning() {
    if (!this.alive) return null;
    this.alive = false;
    this.canopyHealth = 0;
    this.deathType = "burned";
    this.deathReason = "struck by lightning";
    return "⚡ A direct lightning strike charred your tree instantly.";
  }

  update(simDeltaDays, weather, weatherShifted = false) {
    if (!this.alive) return null;

    let alertMsg = null;
    const spec = this.getSpec();
    const isWinter = weather.season === "Winter";
    const maturityFactor = Math.min(1, this.age / 60);
    const rootDepthBonus = this.rootStrength / 100;

    // 1. Soil moisture evaporation
    const seasonEvap = isWinter ? 0.30 : (weather.season === "Summer" ? 1.35 : 0.88);
    const heatFactor = weather.currentType === "heatwave" ? 2.1 : seasonEvap;
    const shadeReduction = this.isShaded ? 0.55 : 1.0;
    const evap = 18 * spec.waterNeed * heatFactor * shadeReduction * simDeltaDays;
    const rainGain = weather.rainIntensity * 75 * simDeltaDays;
    this.soilMoisture = Math.max(0, Math.min(100, this.soilMoisture - evap + rainGain));

    // Fertilizer slowly dissipates over days
    this.fertilizer = Math.max(0, this.fertilizer - 10 * simDeltaDays);

    // 2. Overcare vs. Resilience
    if (this.soilMoisture >= 25 && this.soilMoisture <= 68) {
      this.rootStrength = Math.min(100, this.rootStrength + 5.8 * simDeltaDays);
    } else if (this.soilMoisture > 85) {
      this.rootStrength = Math.max(5, this.rootStrength - 4.2 * simDeltaDays);
      this.disease = Math.min(100, this.disease + 13 * simDeltaDays);
    }

    if (!this.isStaked) {
      if (weather.windSpeed >= 0.22 && weather.windSpeed <= 0.75) {
        this.trunkStrength = Math.min(100, this.trunkStrength + 6.5 * simDeltaDays);
      }
    } else if (weather.windSpeed < 0.5) {
      this.trunkStrength = Math.max(8, this.trunkStrength - 3.8 * simDeltaDays);
    }

    // 3. Canopy Health & Fertilizer Shock
    let healthDelta = (isWinter ? 1.5 : 4.5) * simDeltaDays;
    let primaryStress = "";

    // Over-fertilized trees suffer shock when weather shifts or turns harsh
    if (this.fertilizer > 55) {
      const harshWeather = weather.currentType === "heatwave" || weather.currentType === "frost" || weather.currentType === "storm";
      if (harshWeather) {
        healthDelta -= (this.fertilizer * 0.35) * simDeltaDays;
        primaryStress = "fertilizer burn during harsh weather";
      } else if (weatherShifted) {
        this.canopyHealth = Math.max(0, this.canopyHealth - 10);
        primaryStress = "weather shock from over-fertilizing";
      }
    }

    const droughtThreshold = (this.species === "coconut" ? 24 : 16) - rootDepthBonus * 7;
    if (this.soilMoisture < droughtThreshold && (!isWinter || this.species === "coconut")) {
      const thirstMult = this.species === "coconut" ? 1.65 : 1.0;
      const droughtDamage = (20 - maturityFactor * 11) * (1 - rootDepthBonus * 0.4) * thirstMult;
      healthDelta -= Math.max(3, droughtDamage) * simDeltaDays;
      primaryStress = "prolonged drought";
    }

    if (weather.currentType === "heatwave" && !this.isShaded && this.age < 35 && this.species !== "coconut") {
      healthDelta -= (15 * (1 - maturityFactor * 0.6)) * simDeltaDays;
      primaryStress = "summer heatwave";
    }

    if (weather.currentType === "frost" && !this.isShaded && this.species !== "pine") {
      const frostVuln = this.species === "coconut" ? 18 : (this.age < 18 ? 14 : 0);
      if (frostVuln > 0) {
        healthDelta -= frostVuln * simDeltaDays;
        primaryStress = "winter frostbite";
      }
    }

    if (this.isShaded && weather.currentType !== "heatwave" && weather.currentType !== "frost") {
      healthDelta -= 4.5 * simDeltaDays;
    }

    if (this.disease > 20) {
      healthDelta -= (this.disease * 0.24) * simDeltaDays;
      primaryStress = "root rot / blight";
    } else if (weather.currentType === "clear" && this.soilMoisture < 70) {
      this.disease = Math.max(0, this.disease - 8 * simDeltaDays);
    }

    this.canopyHealth = Math.max(0, Math.min(100, this.canopyHealth + healthDelta));

    // 4. Storm Uproot or Mid-Trunk Snap Check
    if (weather.currentType === "storm" && this.age > 10) {
      const grit = this.getGritScore() + (this.species === "banyan" ? 10 : 0);
      const stakeShield = (this.isStaked && this.age < 35) ? 24 : (this.isStaked ? 8 : 0);
      if (grit + stakeShield < 38 && Math.random() < 0.28 * simDeltaDays) {
        this.alive = false;
        this.fallDir = weather.windDir;
        // Weak trunk snaps mid-way; weak roots uproot the whole tree
        if (this.trunkStrength < this.rootStrength) {
          this.deathType = "snapped";
          this.deathReason = "snapped mid-trunk in the storm";
          alertMsg = "The storm snapped your tree's soft trunk in half.";
        } else {
          this.deathType = "uprooted";
          this.deathReason = "uprooted by storm (shallow roots)";
          alertMsg = "The storm uprooted your tree—its roots were too shallow from overcare.";
        }
      }
    }

    // 5. Seamless Growth (mild fertilizer gives a modest boost; excess hurts)
    if (this.canopyHealth > 25 && this.age < 100) {
      const healthFactor = this.canopyHealth / 100;
      const sunPenalty = this.isShaded ? 0.65 : 1.0;
      const winterSlow = (isWinter && !spec.evergreen) ? 0.25 : 1.0;
      const fertBoost = (this.fertilizer > 10 && this.fertilizer <= 55) ? 1.25 : 1.0;
      this.age = Math.min(100, this.age + 4.8 * spec.growthRate * healthFactor * sunPenalty * winterSlow * fertBoost * simDeltaDays);
    }

    if (this.canopyHealth <= 0) {
      this.alive = false;
      this.deathType = "withered";
      this.deathReason = primaryStress || "neglect";
      alertMsg = `Your ${spec.name} withered from ${this.deathReason}.`;
    }

    return alertMsg;
  }

  water() {
    if (!this.alive) return "This tree can no longer drink.";
    if (this.soilMoisture > 78) {
      this.soilMoisture = Math.min(100, this.soilMoisture + 14);
      this.rootStrength = Math.max(5, this.rootStrength - 3);
      return "Soil is already soaked—overwatering weakens deep roots.";
    }
    this.soilMoisture = Math.min(100, this.soilMoisture + 28);
    return "Watered the soil gently.";
  }

  fertilize() {
    if (!this.alive) return "Fertilizer won't revive a fallen tree.";
    this.fertilizer = Math.min(100, this.fertilizer + 32);
    if (this.fertilizer > 60) {
      this.rootStrength = Math.max(5, this.rootStrength - 4);
      return "Too much fertilizer! The tree is now vulnerable to sudden weather shifts.";
    }
    return "Added a light dose of fertilizer to enrich the soil.";
  }

  toggleStake() {
    if (!this.alive) return "No need for stakes now.";
    this.isStaked = !this.isStaked;
    return this.isStaked
      ? "Staked the trunk. Remove it in calm weather so the wood hardens."
      : "Removed stakes. The trunk can now flex and build strength in the wind.";
  }

  toggleShade() {
    if (!this.alive) return "Shade cloth won't help now.";
    this.isShaded = !this.isShaded;
    return this.isShaded
      ? "Set up shade/frost cover. Protects against extremes, slows growth in mild sun."
      : "Removed cover. Full sunlight restored.";
  }

  prune() {
    if (!this.alive) return "Nothing left to prune.";
    if (this.disease > 5) {
      this.disease = Math.max(0, this.disease - 35);
      this.canopyHealth = Math.min(100, this.canopyHealth + 6);
      return "Pruned away blighted twigs. Canopy breathes easier.";
    }
    this.canopyHealth = Math.max(10, this.canopyHealth - 4);
    return "Over-pruning healthy branches stressed the canopy slightly.";
  }

  serialize() {
    return {
      species: this.species,
      seed: this.seed,
      heightVar: this.heightVar,
      branchVar: this.branchVar,
      age: this.age,
      soilMoisture: this.soilMoisture,
      canopyHealth: this.canopyHealth,
      rootStrength: this.rootStrength,
      trunkStrength: this.trunkStrength,
      fertilizer: this.fertilizer,
      disease: this.disease,
      isStaked: this.isStaked,
      isShaded: this.isShaded,
      alive: this.alive,
      deathType: this.deathType,
      fallDir: this.fallDir,
      deathReason: this.deathReason,
      hasDogGrave: this.hasDogGrave
    };
  }
};