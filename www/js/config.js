window.TGrowth = window.TGrowth || {};

TGrowth.Config = {
  // 6 real hours = 1 complete in-game day/night cycle
  REAL_HOURS_PER_DAY: 6,
  DAY_DURATION_MS: 6 * 60 * 60 * 1000,
  DAYS_PER_SEASON: 7,
  SAVE_KEY: "tgrowth_save_v1",

  SEASONS: ["Spring", "Summer", "Autumn", "Winter"],

  SPECIES: {
    banyan: {
      name: "Banyan",
      desc: "Wide ancient canopy with hanging aerial roots. Tough and resilient.",
      waterNeed: 0.9,
      growthRate: 0.92,
      evergreen: false,
      fruit: null,
      colors: { Spring: [78, 164, 96], Summer: [54, 138, 78], Autumn: [198, 126, 54], Winter: [152, 174, 186] }
    },
    apple: {
      name: "Apple Tree",
      desc: "Lush fruit tree. Drops ripe apples and attracts birds when mature.",
      waterNeed: 1.05,
      growthRate: 1.05,
      evergreen: false,
      fruit: { color: [216, 56, 52], radius: 4.8 },
      colors: { Spring: [98, 184, 114], Summer: [66, 154, 88], Autumn: [218, 124, 48], Winter: [168, 190, 202] }
    },
    coconut: {
      name: "Coconut Palm",
      desc: "Curved coastal palm. Very thirsty—dies fast if soil stays dry.",
      waterNeed: 1.65,
      growthRate: 1.1,
      evergreen: true,
      fruit: { color: [118, 86, 52], radius: 6.2 },
      colors: { Spring: [74, 158, 78], Summer: [64, 148, 72], Autumn: [86, 154, 74], Winter: [78, 138, 82] }
    },
    sakura: {
      name: "Sakura",
      desc: "Soft pink blossoms in Spring, lush green in Summer.",
      waterNeed: 1.0,
      growthRate: 1.0,
      evergreen: false,
      fruit: null,
      colors: { Spring: [242, 174, 198], Summer: [78, 162, 98], Autumn: [218, 116, 62], Winter: [176, 192, 204] }
    },
    pine: {
      name: "Mountain Pine",
      desc: "Layered evergreen. Thrives in cold winters and high winds.",
      waterNeed: 0.8,
      growthRate: 0.95,
      evergreen: true,
      fruit: null,
      colors: { Spring: [52, 122, 82], Summer: [46, 114, 76], Autumn: [56, 118, 82], Winter: [64, 122, 98] }
    }
  },


  // Target weather physics & probabilities
  WEATHERS: {
    clear:    { label: "Clear",    wind: 0.18, rain: 0.0,  clouds: 0.18, tempOffset:  2 },
    breezy:   { label: "Breezy",   wind: 0.45, rain: 0.0,  clouds: 0.35, tempOffset:  0 },
    overcast: { label: "Overcast", wind: 0.32, rain: 0.0,  clouds: 0.78, tempOffset: -2 },
    rain:     { label: "Rain",     wind: 0.52, rain: 0.55, clouds: 0.88, tempOffset: -4 },
    storm:    { label: "Storm",    wind: 0.95, rain: 1.0,  clouds: 1.0,  tempOffset: -6 },
    heatwave: { label: "Heatwave", wind: 0.12, rain: 0.0,  clouds: 0.08, tempOffset: 10 },
    frost:    { label: "Frost",    wind: 0.28, rain: 0.25, clouds: 0.65, tempOffset: -10 }
  },

  // Base temperatures per season (Celsius)
  SEASON_BASE_TEMP: {
    Spring: 20,
    Summer: 31,
    Autumn: 18,
    Winter: 4
  },

  // Weighted weather tables per season
  SEASON_WEATHER_WEIGHTS: {
    Spring: { clear: 30, breezy: 28, overcast: 18, rain: 16, storm: 8 },
    Summer: { clear: 28, heatwave: 24, breezy: 18, overcast: 10, rain: 10, storm: 10 },
    Autumn: { clear: 20, breezy: 30, overcast: 24, rain: 18, storm: 8 },
    Winter: { clear: 20, overcast: 28, breezy: 18, frost: 26, storm: 8 }
  },

  // Stylized Genshin / Where Winds Meet inspired sky stops [zenith, mid, horizon]
  SKY_KEYFRAMES: [
    { t: 0.00, top: [12, 18, 38],   mid: [20, 32, 60],    bot: [34, 52, 82] },    // Midnight
    { t: 0.22, top: [26, 38, 72],   mid: [94, 82, 122],   bot: [232, 152, 128] }, // Pre-dawn
    { t: 0.30, top: [56, 122, 196], mid: [132, 186, 224], bot: [248, 214, 178] }, // Morning
    { t: 0.50, top: [46, 128, 212], mid: [118, 188, 236], bot: [204, 234, 246] }, // Noon
    { t: 0.72, top: [54, 86, 148],  mid: [188, 126, 134], bot: [246, 168, 114] }, // Golden Hour
    { t: 0.80, top: [24, 34, 68],   mid: [62, 54, 96],    bot: [132, 82, 108] },  // Dusk
    { t: 1.00, top: [12, 18, 38],   mid: [20, 32, 60],    bot: [34, 52, 82] }     // Midnight loop
  ]
};