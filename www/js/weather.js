window.TGrowth = window.TGrowth || {};

TGrowth.WeatherSystem = class WeatherSystem {
  constructor(saved) {
    const C = TGrowth.Config;
    this.simTimeMs = saved?.simTimeMs ?? (C.DAY_DURATION_MS * 0.25);
    this.currentType = saved?.currentType ?? "clear";
    this.nextWeatherChangeMs = saved?.nextWeatherChangeMs ?? (this.simTimeMs + C.DAY_DURATION_MS * 0.3);
    this.targetWindDir = saved?.targetWindDir ?? saved?.windDir ?? 1;
    this.windDir = saved?.windDir ?? this.targetWindDir;

    const preset = C.WEATHERS[this.currentType];
    this.windSpeed = preset.wind;
    this.rainIntensity = preset.rain;
    this.cloudCover = preset.clouds;
    this.temperature = 20;
    this.timeOfDay = 0.25;
    this.dayNumber = 1;
    this.season = "Spring";

    this._syncCalendar();
  }

  _syncCalendar() {
    const C = TGrowth.Config;
    const totalDays = this.simTimeMs / C.DAY_DURATION_MS;
    this.dayNumber = Math.floor(totalDays) + 1;
    this.timeOfDay = totalDays - Math.floor(totalDays);

    const seasonIdx = Math.floor((this.dayNumber - 1) / C.DAYS_PER_SEASON) % C.SEASONS.length;
    this.season = C.SEASONS[seasonIdx];

    const baseTemp = C.SEASON_BASE_TEMP[this.season];
    const preset = C.WEATHERS[this.currentType];
    const diurnal = Math.sin((this.timeOfDay - 0.35) * Math.PI * 2) * 5;
    this.temperature = Math.round(baseTemp + preset.tempOffset + diurnal);
  }

  _pickNextWeather() {
    const C = TGrowth.Config;
    const weights = C.SEASON_WEATHER_WEIGHTS[this.season];
    const entries = Object.entries(weights);
    const total = entries.reduce((sum, [, w]) => sum + w, 0);
    let r = Math.random() * total;
    for (const [type, weight] of entries) {
      r -= weight;
      if (r <= 0) return type;
    }
    return "clear";
  }

  update(simDeltaMs, realDeltaSec) {
    const C = TGrowth.Config;
    this.simTimeMs += simDeltaMs;
    this._syncCalendar();

    let weatherChanged = null;
    if (this.simTimeMs >= this.nextWeatherChangeMs) {
      const next = this._pickNextWeather();
      if (next !== this.currentType) {
        this.currentType = next;
        weatherChanged = C.WEATHERS[next].label;
        if (Math.random() < 0.32) this.targetWindDir = -this.targetWindDir;
      }
      // Longer, more natural weather spans (6 to 12 in-game hours)
      const durationHours = 6 + Math.random() * 6;
      this.nextWeatherChangeMs = this.simTimeMs + (durationHours / 24) * C.DAY_DURATION_MS;
    }

    // Gentle, gradual interpolation so weather & wind never jerk suddenly
    const target = C.WEATHERS[this.currentType];
    const blend = Math.min(1, realDeltaSec * 0.16);
    this.windSpeed += (target.wind - this.windSpeed) * blend;
    this.rainIntensity += (target.rain - this.rainIntensity) * blend;
    this.cloudCover += (target.clouds - this.cloudCover) * blend;
    this.windDir += (this.targetWindDir - this.windDir) * Math.min(1, realDeltaSec * 0.22);

    return weatherChanged;
  }

  getFormattedClock() {
    const totalMinutes = Math.floor(this.timeOfDay * 24 * 60);
    const hh = String(Math.floor(totalMinutes / 60)).padStart(2, "0");
    const mm = String(totalMinutes % 60).padStart(2, "0");
    return `${hh}:${mm}`;
  }

  getWindLabel() {
    const kmh = Math.max(2, Math.round(this.windSpeed * 58));
    const arrow = this.targetWindDir >= 0 ? "→" : "←";
    return `Wind ${kmh} km/h ${arrow}`;
  }

  serialize() {
    return {
      simTimeMs: this.simTimeMs,
      currentType: this.currentType,
      nextWeatherChangeMs: this.nextWeatherChangeMs,
      windDir: this.windDir,
      targetWindDir: this.targetWindDir
    };
  }
};