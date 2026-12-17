// The Holidays theme's looks (3.9.7), one per holiday. Not in the picker on
// their own: Holidays (themes.js) picks this month's from holidays.js. Every
// part a theme has, derived the way Sapphire's were, plus `holiday`: the
// light decoration drawn behind the cards (holiday-decor.js), its colours
// and the emoji the Holidays card shows.
export const HOLIDAY_THEMES = {
  newyear: {
    id: "newyear",
    label: "New Year",
    description: "Midnight, gold + silver",
    css: {
      "--bg-void": "#07060c",
      "--bg-deep": "#0c0a14",
      "--bg-surface": "#13101e",
      "--bg-raised": "#1a1628",
      "--bg-elevated": "#231e35",
      "--amber": "#F7C948",
      "--amber-hot": "#FFFFFF",
      "--amber-dim": "#7A5B12",
      "--btc-orange": "#C9CED8",
      "--btc-orange-glow": "rgba(201,206,216,0.45)",
      "--cyan": "#FDE7A3",
      "--red": "#FB7185",
      "--green": "#34D399"
    },
    bg: {
      bgBase: [0.027, 0.024, 0.047],
      blockBase: [0.16, 0.152, 0.205],
      blockPulse: [0.484, 0.394, 0.141],
      blockBevel: [0.205, 0.195, 0.26],
      topRadial: [0.093, 0.077, 0.089]
    },
    lightning: {
      core: [1.0, 1.0, 0.95],
      glow: [0.969, 0.788, 0.282],
      bloom: [0.788, 0.808, 0.847]
    },
    nonce: {
      bg: [0.027, 0.024, 0.047],
      dim: [0.075, 0.063, 0.118],
      mid: [0.969, 0.788, 0.282],
      dark: [0.478, 0.357, 0.071],
      light: [0.981, 0.873, 0.569]
    },
    ticker: {
      bg: "rgba(12, 10, 20, 0.85)",
      head: [247, 201, 72],
      trail: [201, 206, 216],
      gold: [255, 255, 255]
    },
    constellation: {
      ownHalo: "rgba(247,201,72,VAR)",
      peerCube: "rgba(201,206,216,VAR)",
      peerHighlight: "rgba(255,255,255,VAR)",
      connect: "rgba(201,206,216,VAR)",
      connectHi: "rgba(247,201,72,VAR)"
    },
    globe: {
      ocean: "rgb(7, 6, 12)",
      land: "rgb(201, 206, 216)",
      coastline: "rgb(75, 76, 83)",
      landDeep: "rgba(122,91,18,0.30)",
      polar: "rgb(255, 249, 235)",
      cities: "rgb(247, 201, 72)"
    },
    constellationCube: {
      own: {
        top: [255, 255, 255],
        left: [247, 201, 72],
        right: [122, 91, 18],
        deep: [61, 46, 9]
      },
      peer: {
        top: [253, 231, 163],
        left: [201, 206, 216],
        right: [151, 154, 162],
        deep: [80, 82, 86]
      },
      flash: {
        ringRgb: [247, 201, 72],
        sparkInnerRgb: [255, 255, 255],
        idleRingRgb: [71, 82, 97]
      }
    },
    holiday: {
      decor: "fireworks",
      colors: ["#F7C948", "#FFFFFF", "#C9CED8", "#FDE7A3"],
      emoji: "🎆"
    }
  },
  valentines: {
    id: "valentines",
    label: "Valentine's Day",
    description: "Rose, pink + crimson",
    css: {
      "--bg-void": "#13050b",
      "--bg-deep": "#1b0811",
      "--bg-surface": "#250b17",
      "--bg-raised": "#300f1f",
      "--bg-elevated": "#3d1429",
      "--amber": "#FBA7C4",
      "--amber-hot": "#FFFFFF",
      "--amber-dim": "#9D174D",
      "--btc-orange": "#F43F5E",
      "--btc-orange-glow": "rgba(244,63,94,0.45)",
      "--cyan": "#FDA4AF",
      "--red": "#EF4444",
      "--green": "#34D399"
    },
    bg: {
      bgBase: [0.075, 0.02, 0.043],
      blockBase: [0.243, 0.068, 0.124],
      blockPulse: [0.492, 0.327, 0.384],
      blockBevel: [0.304, 0.087, 0.159],
      topRadial: [0.15, 0.063, 0.102]
    },
    lightning: {
      core: [1.0, 1.0, 0.95],
      glow: [0.984, 0.655, 0.769],
      bloom: [0.957, 0.247, 0.369]
    },
    nonce: {
      bg: [0.075, 0.02, 0.043],
      dim: [0.145, 0.043, 0.09],
      mid: [0.984, 0.655, 0.769],
      dark: [0.616, 0.09, 0.302],
      light: [0.991, 0.793, 0.861]
    },
    ticker: {
      bg: "rgba(27, 8, 17, 0.85)",
      head: [251, 167, 196],
      trail: [244, 63, 94],
      gold: [255, 255, 255]
    },
    constellation: {
      ownHalo: "rgba(251,167,196,VAR)",
      peerCube: "rgba(244,63,94,VAR)",
      peerHighlight: "rgba(255,255,255,VAR)",
      connect: "rgba(244,63,94,VAR)",
      connectHi: "rgba(251,167,196,VAR)"
    },
    globe: {
      ocean: "rgb(19, 5, 11)",
      land: "rgb(244, 63, 94)",
      coastline: "rgb(98, 25, 40)",
      landDeep: "rgba(157,23,77,0.30)",
      polar: "rgb(255, 241, 246)",
      cities: "rgb(251, 167, 196)"
    },
    constellationCube: {
      own: {
        top: [255, 255, 255],
        left: [251, 167, 196],
        right: [157, 23, 77],
        deep: [78, 12, 38]
      },
      peer: {
        top: [253, 164, 175],
        left: [244, 63, 94],
        right: [183, 47, 70],
        deep: [98, 25, 38]
      },
      flash: {
        ringRgb: [251, 167, 196],
        sparkInnerRgb: [255, 255, 255],
        idleRingRgb: [71, 82, 97]
      }
    },
    holiday: {
      decor: "hearts",
      colors: ["#F43F5E", "#FB7185", "#FBA7C4", "#E11D48", "#FFE4EC"],
      emoji: "💘"
    }
  },
  stpatricks: {
    id: "stpatricks",
    label: "St. Patrick's Day",
    description: "Kelly green + gold",
    css: {
      "--bg-void": "#03130a",
      "--bg-deep": "#051b0e",
      "--bg-surface": "#072414",
      "--bg-raised": "#0a2f1a",
      "--bg-elevated": "#0e3b21",
      "--amber": "#FFD54A",
      "--amber-hot": "#FFFFFF",
      "--amber-dim": "#166534",
      "--btc-orange": "#22C55E",
      "--btc-orange-glow": "rgba(34,197,94,0.45)",
      "--cyan": "#A7F3B5",
      "--red": "#FB7185",
      "--green": "#4ADE80"
    },
    bg: {
      bgBase: [0.012, 0.075, 0.039],
      blockBase: [0.04, 0.217, 0.113],
      blockPulse: [0.5, 0.418, 0.145],
      blockBevel: [0.053, 0.273, 0.142],
      topRadial: [0.069, 0.142, 0.067]
    },
    lightning: {
      core: [1.0, 1.0, 0.95],
      glow: [1.0, 0.835, 0.29],
      bloom: [0.133, 0.773, 0.369]
    },
    nonce: {
      bg: [0.012, 0.075, 0.039],
      dim: [0.027, 0.141, 0.078],
      mid: [1.0, 0.835, 0.29],
      dark: [0.086, 0.396, 0.204],
      light: [1.0, 0.901, 0.574]
    },
    ticker: {
      bg: "rgba(5, 27, 14, 0.85)",
      head: [255, 213, 74],
      trail: [34, 197, 94],
      gold: [255, 255, 255]
    },
    constellation: {
      ownHalo: "rgba(255,213,74,VAR)",
      peerCube: "rgba(34,197,94,VAR)",
      peerHighlight: "rgba(255,255,255,VAR)",
      connect: "rgba(34,197,94,VAR)",
      connectHi: "rgba(255,213,74,VAR)"
    },
    globe: {
      ocean: "rgb(3, 19, 10)",
      land: "rgb(34, 197, 94)",
      coastline: "rgb(14, 81, 39)",
      landDeep: "rgba(22,101,52,0.30)",
      polar: "rgb(245, 255, 240)",
      cities: "rgb(255, 213, 74)"
    },
    constellationCube: {
      own: {
        top: [255, 255, 255],
        left: [255, 213, 74],
        right: [22, 101, 52],
        deep: [11, 50, 26]
      },
      peer: {
        top: [167, 243, 181],
        left: [34, 197, 94],
        right: [26, 148, 70],
        deep: [14, 79, 38]
      },
      flash: {
        ringRgb: [255, 213, 74],
        sparkInnerRgb: [255, 255, 255],
        idleRingRgb: [71, 82, 97]
      }
    },
    holiday: {
      decor: "shamrocks",
      colors: ["#22C55E", "#16A34A", "#4ADE80", "#86EFAC", "#FFD54A"],
      emoji: "☘️"
    }
  },
  easter: {
    id: "easter",
    label: "Easter",
    description: "Pastels at dusk",
    css: {
      "--bg-void": "#0d0a18",
      "--bg-deep": "#130f23",
      "--bg-surface": "#1a152f",
      "--bg-raised": "#221b3d",
      "--bg-elevated": "#2c234e",
      "--amber": "#FDE68A",
      "--amber-hot": "#FFFFFF",
      "--amber-dim": "#6D28D9",
      "--btc-orange": "#C4B5FD",
      "--btc-orange-glow": "rgba(196,181,253,0.45)",
      "--cyan": "#99F6E4",
      "--red": "#FB7185",
      "--green": "#6EE7B7"
    },
    bg: {
      bgBase: [0.051, 0.039, 0.094],
      blockBase: [0.182, 0.158, 0.281],
      blockPulse: [0.496, 0.451, 0.271],
      blockBevel: [0.229, 0.196, 0.352],
      topRadial: [0.12, 0.101, 0.157]
    },
    lightning: {
      core: [1.0, 1.0, 0.95],
      glow: [0.992, 0.902, 0.541],
      bloom: [0.769, 0.71, 0.992]
    },
    nonce: {
      bg: [0.051, 0.039, 0.094],
      dim: [0.102, 0.082, 0.184],
      mid: [0.992, 0.902, 0.541],
      dark: [0.427, 0.157, 0.851],
      light: [0.995, 0.941, 0.725]
    },
    ticker: {
      bg: "rgba(19, 15, 35, 0.85)",
      head: [253, 230, 138],
      trail: [196, 181, 253],
      gold: [255, 255, 255]
    },
    constellation: {
      ownHalo: "rgba(253,230,138,VAR)",
      peerCube: "rgba(196,181,253,VAR)",
      peerHighlight: "rgba(255,255,255,VAR)",
      connect: "rgba(196,181,253,VAR)",
      connectHi: "rgba(253,230,138,VAR)"
    },
    globe: {
      ocean: "rgb(13, 10, 24)",
      land: "rgb(196, 181, 253)",
      coastline: "rgb(77, 70, 104)",
      landDeep: "rgba(109,40,217,0.30)",
      polar: "rgb(253, 251, 255)",
      cities: "rgb(253, 230, 138)"
    },
    constellationCube: {
      own: {
        top: [255, 255, 255],
        left: [253, 230, 138],
        right: [109, 40, 217],
        deep: [54, 20, 108]
      },
      peer: {
        top: [153, 246, 228],
        left: [196, 181, 253],
        right: [147, 136, 190],
        deep: [78, 72, 101]
      },
      flash: {
        ringRgb: [253, 230, 138],
        sparkInnerRgb: [255, 255, 255],
        idleRingRgb: [71, 82, 97]
      }
    },
    holiday: {
      decor: "eggs",
      colors: ["#FBCFE8", "#C4B5FD", "#A7F3D0", "#FDE68A", "#BAE6FD"],
      emoji: "🐣"
    }
  },
  memorial: {
    id: "memorial",
    label: "Memorial Day",
    description: "Navy, muted gold + poppy red",
    css: {
      "--bg-void": "#070a10",
      "--bg-deep": "#0b0f18",
      "--bg-surface": "#101622",
      "--bg-raised": "#151d2d",
      "--bg-elevated": "#1c263a",
      "--amber": "#E2C275",
      "--amber-hot": "#FFFFFF",
      "--amber-dim": "#6B5320",
      "--btc-orange": "#C0262D",
      "--btc-orange-glow": "rgba(192,38,45,0.45)",
      "--cyan": "#A3B3C9",
      "--red": "#F87171",
      "--green": "#34D399"
    },
    bg: {
      bgBase: [0.027, 0.039, 0.063],
      blockBase: [0.146, 0.094, 0.139],
      blockPulse: [0.443, 0.38, 0.229],
      blockBevel: [0.183, 0.119, 0.176],
      topRadial: [0.085, 0.094, 0.112]
    },
    lightning: {
      core: [1.0, 1.0, 0.95],
      glow: [0.886, 0.761, 0.459],
      bloom: [0.753, 0.149, 0.176]
    },
    nonce: {
      bg: [0.027, 0.039, 0.063],
      dim: [0.063, 0.086, 0.133],
      mid: [0.886, 0.761, 0.459],
      dark: [0.42, 0.325, 0.125],
      light: [0.932, 0.856, 0.675]
    },
    ticker: {
      bg: "rgba(11, 15, 24, 0.85)",
      head: [226, 194, 117],
      trail: [192, 38, 45],
      gold: [255, 255, 255]
    },
    constellation: {
      ownHalo: "rgba(226,194,117,VAR)",
      peerCube: "rgba(192,38,45,VAR)",
      peerHighlight: "rgba(255,255,255,VAR)",
      connect: "rgba(192,38,45,VAR)",
      connectHi: "rgba(226,194,117,VAR)"
    },
    globe: {
      ocean: "rgb(7, 10, 16)",
      land: "rgb(192, 38, 45)",
      coastline: "rgb(72, 20, 26)",
      landDeep: "rgba(107,83,32,0.30)",
      polar: "rgb(243, 245, 249)",
      cities: "rgb(226, 194, 117)"
    },
    constellationCube: {
      own: {
        top: [255, 255, 255],
        left: [226, 194, 117],
        right: [107, 83, 32],
        deep: [54, 42, 16]
      },
      peer: {
        top: [163, 179, 201],
        left: [192, 38, 45],
        right: [144, 28, 34],
        deep: [77, 15, 18]
      },
      flash: {
        ringRgb: [226, 194, 117],
        sparkInnerRgb: [255, 255, 255],
        idleRingRgb: [71, 82, 97]
      }
    },
    holiday: {
      decor: "poppies",
      colors: ["#C0262D", "#DC2626", "#B91C1C", "#E2C275"],
      emoji: "🌺"
    }
  },
  pizza: {
    id: "pizza",
    label: "Bitcoin Pizza Day",
    description: "Cheese, tomato + basil",
    css: {
      "--bg-void": "#120904",
      "--bg-deep": "#1a0e06",
      "--bg-surface": "#241409",
      "--bg-raised": "#2f1a0c",
      "--bg-elevated": "#3c2211",
      "--amber": "#FFC93C",
      "--amber-hot": "#FFF8DC",
      "--amber-dim": "#8A4B0F",
      "--btc-orange": "#E4572E",
      "--btc-orange-glow": "rgba(228,87,46,0.45)",
      "--cyan": "#A3D65C",
      "--red": "#F87171",
      "--green": "#84CC16"
    },
    bg: {
      bgBase: [0.071, 0.035, 0.016],
      blockBase: [0.232, 0.11, 0.053],
      blockPulse: [0.5, 0.394, 0.118],
      blockBevel: [0.291, 0.138, 0.067],
      topRadial: [0.147, 0.092, 0.034]
    },
    lightning: {
      core: [1.0, 1.0, 0.95],
      glow: [1.0, 0.788, 0.235],
      bloom: [0.894, 0.341, 0.18]
    },
    nonce: {
      bg: [0.071, 0.035, 0.016],
      dim: [0.141, 0.078, 0.035],
      mid: [1.0, 0.788, 0.235],
      dark: [0.541, 0.294, 0.059],
      light: [1.0, 0.873, 0.541]
    },
    ticker: {
      bg: "rgba(26, 14, 6, 0.85)",
      head: [255, 201, 60],
      trail: [228, 87, 46],
      gold: [255, 248, 220]
    },
    constellation: {
      ownHalo: "rgba(255,201,60,VAR)",
      peerCube: "rgba(228,87,46,VAR)",
      peerHighlight: "rgba(255,248,220,VAR)",
      connect: "rgba(228,87,46,VAR)",
      connectHi: "rgba(255,201,60,VAR)"
    },
    globe: {
      ocean: "rgb(18, 9, 4)",
      land: "rgb(228, 87, 46)",
      coastline: "rgb(92, 36, 19)",
      landDeep: "rgba(138,75,15,0.30)",
      polar: "rgb(255, 247, 232)",
      cities: "rgb(255, 201, 60)"
    },
    constellationCube: {
      own: {
        top: [255, 248, 220],
        left: [255, 201, 60],
        right: [138, 75, 15],
        deep: [69, 38, 8]
      },
      peer: {
        top: [163, 214, 92],
        left: [228, 87, 46],
        right: [171, 65, 34],
        deep: [91, 35, 18]
      },
      flash: {
        ringRgb: [255, 201, 60],
        sparkInnerRgb: [255, 255, 255],
        idleRingRgb: [71, 82, 97]
      }
    },
    holiday: {
      decor: "pizza",
      colors: ["#FFC93C", "#D9A05B", "#B91C1C", "#F7931A"],
      emoji: "🍕"
    }
  },
  july4: {
    id: "july4",
    label: "Fourth of July",
    description: "Red, white + blue",
    css: {
      "--bg-void": "#040a1e",
      "--bg-deep": "#07112f",
      "--bg-surface": "#0a183f",
      "--bg-raised": "#0e204f",
      "--bg-elevated": "#132a63",
      "--amber": "#F8FAFC",
      "--amber-hot": "#FFFFFF",
      "--amber-dim": "#1E3A8A",
      "--btc-orange": "#EF4444",
      "--btc-orange-glow": "rgba(239,68,68,0.45)",
      "--cyan": "#60A5FA",
      "--red": "#FB7185",
      "--green": "#34D399"
    },
    bg: {
      bgBase: [0.016, 0.039, 0.118],
      blockBase: [0.147, 0.115, 0.249],
      blockPulse: [0.486, 0.49, 0.494],
      blockBevel: [0.187, 0.147, 0.303],
      topRadial: [0.075, 0.112, 0.225]
    },
    lightning: {
      core: [1.0, 1.0, 0.95],
      glow: [0.973, 0.98, 0.988],
      bloom: [0.937, 0.267, 0.267]
    },
    nonce: {
      bg: [0.016, 0.039, 0.118],
      dim: [0.039, 0.094, 0.247],
      mid: [0.973, 0.98, 0.988],
      dark: [0.118, 0.227, 0.541],
      light: [0.984, 0.988, 0.993]
    },
    ticker: {
      bg: "rgba(7, 17, 47, 0.85)",
      head: [248, 250, 252],
      trail: [239, 68, 68],
      gold: [255, 255, 255]
    },
    constellation: {
      ownHalo: "rgba(248,250,252,VAR)",
      peerCube: "rgba(239,68,68,VAR)",
      peerHighlight: "rgba(255,255,255,VAR)",
      connect: "rgba(239,68,68,VAR)",
      connectHi: "rgba(248,250,252,VAR)"
    },
    globe: {
      ocean: "rgb(4, 10, 30)",
      land: "rgb(239, 68, 68)",
      coastline: "rgb(86, 30, 43)",
      landDeep: "rgba(30,58,138,0.30)",
      polar: "rgb(255, 255, 255)",
      cities: "rgb(248, 250, 252)"
    },
    constellationCube: {
      own: {
        top: [255, 255, 255],
        left: [248, 250, 252],
        right: [30, 58, 138],
        deep: [15, 29, 69]
      },
      peer: {
        top: [96, 165, 250],
        left: [239, 68, 68],
        right: [179, 51, 51],
        deep: [96, 27, 27]
      },
      flash: {
        ringRgb: [248, 250, 252],
        sparkInnerRgb: [255, 255, 255],
        idleRingRgb: [71, 82, 97]
      }
    },
    holiday: {
      decor: "fireworks",
      colors: ["#EF4444", "#FFFFFF", "#3B82F6", "#93C5FD"],
      emoji: "🎇"
    }
  },
  laborday: {
    id: "laborday",
    label: "Labor Day",
    description: "Hard-hat yellow + steel",
    css: {
      "--bg-void": "#0a0b0d",
      "--bg-deep": "#101216",
      "--bg-surface": "#171a1f",
      "--bg-raised": "#1e2228",
      "--bg-elevated": "#272c34",
      "--amber": "#FACC15",
      "--amber-hot": "#FFFFFF",
      "--amber-dim": "#854D0E",
      "--btc-orange": "#9CA3AF",
      "--btc-orange-glow": "rgba(156,163,175,0.45)",
      "--cyan": "#FB923C",
      "--red": "#F87171",
      "--green": "#4ADE80"
    },
    bg: {
      bgBase: [0.039, 0.043, 0.051],
      blockBase: [0.153, 0.166, 0.189],
      blockPulse: [0.49, 0.4, 0.041],
      blockBevel: [0.192, 0.209, 0.236],
      topRadial: [0.109, 0.107, 0.086]
    },
    lightning: {
      core: [1.0, 1.0, 0.95],
      glow: [0.98, 0.8, 0.082],
      bloom: [0.612, 0.639, 0.686]
    },
    nonce: {
      bg: [0.039, 0.043, 0.051],
      dim: [0.09, 0.102, 0.122],
      mid: [0.98, 0.8, 0.082],
      dark: [0.522, 0.302, 0.055],
      light: [0.988, 0.88, 0.449]
    },
    ticker: {
      bg: "rgba(16, 18, 22, 0.85)",
      head: [250, 204, 21],
      trail: [156, 163, 175],
      gold: [255, 255, 255]
    },
    constellation: {
      ownHalo: "rgba(250,204,21,VAR)",
      peerCube: "rgba(156,163,175,VAR)",
      peerHighlight: "rgba(255,255,255,VAR)",
      connect: "rgba(156,163,175,VAR)",
      connectHi: "rgba(250,204,21,VAR)"
    },
    globe: {
      ocean: "rgb(10, 11, 13)",
      land: "rgb(156, 163, 175)",
      coastline: "rgb(61, 64, 70)",
      landDeep: "rgba(133,77,14,0.30)",
      polar: "rgb(250, 250, 249)",
      cities: "rgb(250, 204, 21)"
    },
    constellationCube: {
      own: {
        top: [255, 255, 255],
        left: [250, 204, 21],
        right: [133, 77, 14],
        deep: [66, 38, 7]
      },
      peer: {
        top: [251, 146, 60],
        left: [156, 163, 175],
        right: [117, 122, 131],
        deep: [62, 65, 70]
      },
      flash: {
        ringRgb: [250, 204, 21],
        sparkInnerRgb: [255, 255, 255],
        idleRingRgb: [71, 82, 97]
      }
    },
    holiday: {
      decor: "sparks",
      colors: ["#FACC15", "#FB923C", "#FDE68A", "#FFFFFF"],
      emoji: "⛑️"
    }
  },
  halloween: {
    id: "halloween",
    label: "Halloween",
    description: "Pumpkin, purple + slime",
    css: {
      "--bg-void": "#09050f",
      "--bg-deep": "#0f0918",
      "--bg-surface": "#160d23",
      "--bg-raised": "#1e122f",
      "--bg-elevated": "#28183e",
      "--amber": "#FB923C",
      "--amber-hot": "#FFEDD5",
      "--amber-dim": "#6B21A8",
      "--btc-orange": "#A855F7",
      "--btc-orange-glow": "rgba(168,85,247,0.45)",
      "--cyan": "#A3E635",
      "--red": "#F87171",
      "--green": "#A3E635"
    },
    bg: {
      bgBase: [0.035, 0.02, 0.059],
      blockBase: [0.155, 0.085, 0.237],
      blockPulse: [0.492, 0.286, 0.118],
      blockBevel: [0.199, 0.11, 0.302],
      topRadial: [0.105, 0.062, 0.101]
    },
    lightning: {
      core: [1.0, 1.0, 0.95],
      glow: [0.984, 0.573, 0.235],
      bloom: [0.659, 0.333, 0.969]
    },
    nonce: {
      bg: [0.035, 0.02, 0.059],
      dim: [0.086, 0.051, 0.137],
      mid: [0.984, 0.573, 0.235],
      dark: [0.42, 0.129, 0.659],
      light: [0.991, 0.744, 0.541]
    },
    ticker: {
      bg: "rgba(15, 9, 24, 0.85)",
      head: [251, 146, 60],
      trail: [168, 85, 247],
      gold: [255, 237, 213]
    },
    constellation: {
      ownHalo: "rgba(251,146,60,VAR)",
      peerCube: "rgba(168,85,247,VAR)",
      peerHighlight: "rgba(255,237,213,VAR)",
      connect: "rgba(168,85,247,VAR)",
      connectHi: "rgba(251,146,60,VAR)"
    },
    globe: {
      ocean: "rgb(9, 5, 15)",
      land: "rgb(168, 85, 247)",
      coastline: "rgb(65, 33, 96)",
      landDeep: "rgba(107,33,168,0.30)",
      polar: "rgb(255, 247, 237)",
      cities: "rgb(251, 146, 60)"
    },
    constellationCube: {
      own: {
        top: [255, 237, 213],
        left: [251, 146, 60],
        right: [107, 33, 168],
        deep: [54, 16, 84]
      },
      peer: {
        top: [163, 230, 53],
        left: [168, 85, 247],
        right: [126, 64, 185],
        deep: [67, 34, 99]
      },
      flash: {
        ringRgb: [251, 146, 60],
        sparkInnerRgb: [255, 255, 255],
        idleRingRgb: [71, 82, 97]
      }
    },
    holiday: {
      decor: "bats",
      colors: ["#2A1640", "#A855F7", "#FB923C"],
      emoji: "🎃"
    }
  },
  thanksgiving: {
    id: "thanksgiving",
    label: "Thanksgiving",
    description: "Harvest gold + autumn leaves",
    css: {
      "--bg-void": "#110904",
      "--bg-deep": "#190e06",
      "--bg-surface": "#22140a",
      "--bg-raised": "#2c1a0d",
      "--bg-elevated": "#382212",
      "--amber": "#F5B342",
      "--amber-hot": "#FFF3D6",
      "--amber-dim": "#7C2D12",
      "--btc-orange": "#C2410C",
      "--btc-orange-glow": "rgba(194,65,12,0.45)",
      "--cyan": "#E9B872",
      "--red": "#F87171",
      "--green": "#A3E635"
    },
    bg: {
      bgBase: [0.067, 0.035, 0.016],
      blockBase: [0.209, 0.1, 0.04],
      blockPulse: [0.48, 0.351, 0.129],
      blockBevel: [0.261, 0.125, 0.05],
      topRadial: [0.141, 0.087, 0.035]
    },
    lightning: {
      core: [1.0, 1.0, 0.95],
      glow: [0.961, 0.702, 0.259],
      bloom: [0.761, 0.255, 0.047]
    },
    nonce: {
      bg: [0.067, 0.035, 0.016],
      dim: [0.133, 0.078, 0.039],
      mid: [0.961, 0.702, 0.259],
      dark: [0.486, 0.176, 0.071],
      light: [0.976, 0.821, 0.555]
    },
    ticker: {
      bg: "rgba(25, 14, 6, 0.85)",
      head: [245, 179, 66],
      trail: [194, 65, 12],
      gold: [255, 243, 214]
    },
    constellation: {
      ownHalo: "rgba(245,179,66,VAR)",
      peerCube: "rgba(194,65,12,VAR)",
      peerHighlight: "rgba(255,243,214,VAR)",
      connect: "rgba(194,65,12,VAR)",
      connectHi: "rgba(245,179,66,VAR)"
    },
    globe: {
      ocean: "rgb(17, 9, 4)",
      land: "rgb(194, 65, 12)",
      coastline: "rgb(79, 29, 7)",
      landDeep: "rgba(124,45,18,0.30)",
      polar: "rgb(255, 246, 234)",
      cities: "rgb(245, 179, 66)"
    },
    constellationCube: {
      own: {
        top: [255, 243, 214],
        left: [245, 179, 66],
        right: [124, 45, 18],
        deep: [62, 22, 9]
      },
      peer: {
        top: [233, 184, 114],
        left: [194, 65, 12],
        right: [146, 49, 9],
        deep: [78, 26, 5]
      },
      flash: {
        ringRgb: [245, 179, 66],
        sparkInnerRgb: [255, 255, 255],
        idleRingRgb: [71, 82, 97]
      }
    },
    holiday: {
      decor: "leaves",
      colors: ["#C2410C", "#EA580C", "#F59E0B", "#B45309", "#991B1B"],
      emoji: "🍂"
    }
  },
  christmas: {
    id: "christmas",
    label: "Christmas",
    description: "Pine, red, gold + snow",
    css: {
      "--bg-void": "#050e0a",
      "--bg-deep": "#08150f",
      "--bg-surface": "#0b1d15",
      "--bg-raised": "#0f271c",
      "--bg-elevated": "#143224",
      "--amber": "#FCD34D",
      "--amber-hot": "#FFFFFF",
      "--amber-dim": "#14532D",
      "--btc-orange": "#DC2626",
      "--btc-orange-glow": "rgba(220,38,38,0.45)",
      "--cyan": "#86EFAC",
      "--red": "#F87171",
      "--green": "#4ADE80"
    },
    bg: {
      bgBase: [0.02, 0.055, 0.039],
      blockBase: [0.141, 0.118, 0.09],
      blockPulse: [0.431, 0.075, 0.075],
      blockBevel: [0.179, 0.152, 0.116],
      topRadial: [0.079, 0.12, 0.071]
    },
    lightning: {
      core: [1.0, 1.0, 0.95],
      glow: [0.988, 0.827, 0.302],
      bloom: [0.863, 0.149, 0.149]
    },
    nonce: {
      bg: [0.02, 0.055, 0.039],
      dim: [0.043, 0.114, 0.082],
      mid: [0.988, 0.827, 0.302],
      dark: [0.078, 0.325, 0.176],
      light: [0.993, 0.896, 0.581]
    },
    ticker: {
      bg: "rgba(8, 21, 15, 0.85)",
      head: [252, 211, 77],
      trail: [220, 38, 38],
      gold: [255, 255, 255]
    },
    constellation: {
      ownHalo: "rgba(252,211,77,VAR)",
      peerCube: "rgba(220,38,38,VAR)",
      peerHighlight: "rgba(255,255,255,VAR)",
      connect: "rgba(220,38,38,VAR)",
      connectHi: "rgba(252,211,77,VAR)"
    },
    globe: {
      ocean: "rgb(5, 14, 10)",
      land: "rgb(220, 38, 38)",
      coastline: "rgb(80, 22, 20)",
      landDeep: "rgba(20,83,45,0.30)",
      polar: "rgb(255, 251, 240)",
      cities: "rgb(252, 211, 77)"
    },
    constellationCube: {
      own: {
        top: [255, 255, 255],
        left: [252, 211, 77],
        right: [20, 83, 45],
        deep: [10, 42, 22]
      },
      peer: {
        top: [134, 239, 172],
        left: [220, 38, 38],
        right: [165, 28, 28],
        deep: [88, 15, 15]
      },
      flash: {
        ringRgb: [252, 211, 77],
        sparkInnerRgb: [255, 255, 255],
        idleRingRgb: [71, 82, 97]
      }
    },
    holiday: {
      decor: "snow",
      colors: ["#FFFFFF", "#E0F2FE"],
      emoji: "🎄"
    }
  },
};
