// The Holidays theme's looks (3.9.7), one per holiday. Not in the picker on
// their own: Holidays (themes.js) picks this month's from holidays.js. Every
// part a theme has, derived the way Sapphire's were, plus `holiday`: the
// light decoration drawn behind the cards (holiday-decor.js), its colours
// and the emoji the Holidays card shows.
export const HOLIDAY_THEMES = {
  newyear: {
    id: "newyear",
    label: "New Year",
    description: "Midnight, gold, silver and confetti",
    css: {
      "--bg-void": "#0b0614",
      "--bg-deep": "#120a20",
      "--bg-surface": "#1a0f2e",
      "--bg-raised": "#22143c",
      "--bg-elevated": "#2c1a4d",
      "--amber": "#FFD447",
      "--amber-hot": "#FFFFFF",
      "--amber-dim": "#8C6A0A",
      "--btc-orange": "#E6E9F0",
      "--btc-orange-glow": "rgba(230,233,240,0.45)",
      "--cyan": "#FFB8E6",
      "--red": "#FF6B88",
      "--green": "#3DDC97"
    },
    bg: {
      bgBase: [0.043, 0.024, 0.078],
      blockBase: [0.198, 0.161, 0.272],
      blockPulse: [0.451, 0.457, 0.471],
      blockBevel: [0.249, 0.204, 0.341],
      topRadial: [0.117, 0.079, 0.133],
      alt: {
        base: [0.115, 0.096, 0.032],
        pulse: [0.5, 0.416, 0.139],
        bevel: [0.336, 0.28, 0.094],
        share: 0.5
      }
    },
    lightning: {
      core: [1.0, 1.0, 0.95],
      glow: [1.0, 0.831, 0.278],
      bloom: [0.902, 0.914, 0.941]
    },
    nonce: {
      bg: [0.043, 0.024, 0.078],
      dim: [0.102, 0.059, 0.18],
      mid: [1.0, 0.831, 0.278],
      dark: [0.549, 0.416, 0.039],
      light: [1.0, 0.899, 0.567],
      alt: {
        dim: [0.082, 0.083, 0.086],
        mid: [0.902, 0.914, 0.941],
        dark: [0.406, 0.411, 0.424],
        light: [0.941, 0.948, 0.965],
        share: 0.5
      }
    },
    ticker: {
      bg: "rgba(18, 10, 32, 0.85)",
      head: [255, 212, 71],
      trail: [230, 233, 240],
      gold: [255, 255, 255]
    },
    constellation: {
      ownHalo: "rgba(255,212,71,VAR)",
      peerCube: "rgba(230,233,240,VAR)",
      peerHighlight: "rgba(255,255,255,VAR)",
      connect: "rgba(230,233,240,VAR)",
      connectHi: "rgba(255,212,71,VAR)"
    },
    globe: {
      ocean: "rgb(11, 6, 20)",
      land: "rgb(230, 233, 240)",
      coastline: "rgb(88, 85, 97)",
      landDeep: "rgba(140,106,10,0.30)",
      polar: "rgb(255, 251, 234)",
      cities: "rgb(255, 212, 71)"
    },
    constellationCube: {
      own: {
        top: [255, 255, 255],
        left: [255, 212, 71],
        right: [140, 106, 10],
        deep: [70, 53, 5]
      },
      peer: {
        top: [255, 184, 230],
        left: [230, 233, 240],
        right: [172, 175, 180],
        deep: [92, 93, 96]
      },
      flash: {
        ringRgb: [255, 212, 71],
        sparkInnerRgb: [255, 255, 255],
        idleRingRgb: [71, 82, 97]
      }
    },
    holiday: {
      decor: "newyear",
      colors: ["#FFD447", "#FFFFFF", "#E6E9F0", "#FF7AC8", "#7AB8FF"],
      emoji: "🎆",
      blocks: ["#E6E9F0", "#FFD447"]
    }
  },
  valentines: {
    id: "valentines",
    label: "Valentine's Day",
    description: "Hot pink, red and blush",
    css: {
      "--bg-void": "#1c000f",
      "--bg-deep": "#270415",
      "--bg-surface": "#36071e",
      "--bg-raised": "#460b28",
      "--bg-elevated": "#581034",
      "--amber": "#FF6FB5",
      "--amber-hot": "#FFFFFF",
      "--amber-dim": "#A3125A",
      "--btc-orange": "#FF2E57",
      "--btc-orange-glow": "rgba(255,46,87,0.45)",
      "--cyan": "#FFC2DC",
      "--red": "#FF9A9A",
      "--green": "#4ADE80"
    },
    bg: {
      bgBase: [0.11, 0.0, 0.059],
      blockBase: [0.306, 0.046, 0.144],
      blockPulse: [0.5, 0.09, 0.171],
      blockBevel: [0.383, 0.064, 0.185],
      topRadial: [0.195, 0.037, 0.114],
      alt: {
        base: [0.161, 0.07, 0.115],
        pulse: [0.5, 0.218, 0.355],
        bevel: [0.371, 0.162, 0.263],
        share: 0.5
      }
    },
    lightning: {
      core: [1.0, 1.0, 0.95],
      glow: [1.0, 0.435, 0.71],
      bloom: [1.0, 0.18, 0.341]
    },
    nonce: {
      bg: [0.11, 0.0, 0.059],
      dim: [0.212, 0.027, 0.118],
      mid: [1.0, 0.435, 0.71],
      dark: [0.639, 0.071, 0.353],
      light: [1.0, 0.661, 0.826],
      alt: {
        dim: [0.21, 0.038, 0.072],
        mid: [1.0, 0.18, 0.341],
        dark: [0.45, 0.081, 0.154],
        light: [1.0, 0.508, 0.605],
        share: 0.5
      }
    },
    ticker: {
      bg: "rgba(39, 4, 21, 0.85)",
      head: [255, 111, 181],
      trail: [255, 46, 87],
      gold: [255, 255, 255]
    },
    constellation: {
      ownHalo: "rgba(255,111,181,VAR)",
      peerCube: "rgba(255,46,87,VAR)",
      peerHighlight: "rgba(255,255,255,VAR)",
      connect: "rgba(255,46,87,VAR)",
      connectHi: "rgba(255,111,181,VAR)"
    },
    globe: {
      ocean: "rgb(28, 0, 15)",
      land: "rgb(255, 46, 87)",
      coastline: "rgb(107, 16, 40)",
      landDeep: "rgba(163,18,90,0.30)",
      polar: "rgb(255, 240, 246)",
      cities: "rgb(255, 111, 181)"
    },
    constellationCube: {
      own: {
        top: [255, 255, 255],
        left: [255, 111, 181],
        right: [163, 18, 90],
        deep: [82, 9, 45]
      },
      peer: {
        top: [255, 194, 220],
        left: [255, 46, 87],
        right: [191, 34, 65],
        deep: [102, 18, 35]
      },
      flash: {
        ringRgb: [255, 111, 181],
        sparkInnerRgb: [255, 255, 255],
        idleRingRgb: [71, 82, 97]
      }
    },
    holiday: {
      decor: "valentines",
      colors: ["#FF2E57", "#FF6FB5", "#FFC2DC", "#FF0A47", "#FFFFFF"],
      emoji: "💘",
      blocks: ["#FF2E57", "#FF6FB5"]
    }
  },
  stpatricks: {
    id: "stpatricks",
    label: "St. Patrick's Day",
    description: "Irish green, gold and a rainbow",
    css: {
      "--bg-void": "#021a09",
      "--bg-deep": "#04240e",
      "--bg-surface": "#063115",
      "--bg-raised": "#08401c",
      "--bg-elevated": "#0c5026",
      "--amber": "#FFD700",
      "--amber-hot": "#FFFFFF",
      "--amber-dim": "#1E7A33",
      "--btc-orange": "#2BD94F",
      "--btc-orange-glow": "rgba(43,217,79,0.45)",
      "--cyan": "#B8FFC8",
      "--red": "#FF7B7B",
      "--green": "#5CFF7A"
    },
    bg: {
      bgBase: [0.008, 0.102, 0.035],
      blockBase: [0.041, 0.271, 0.11],
      blockPulse: [0.084, 0.425, 0.155],
      blockBevel: [0.052, 0.341, 0.14],
      topRadial: [0.065, 0.176, 0.052],
      alt: {
        base: [0.198, 0.167, 0.0],
        pulse: [0.5, 0.422, 0.0],
        bevel: [0.398, 0.336, 0.0],
        share: 0.5
      }
    },
    lightning: {
      core: [1.0, 1.0, 0.95],
      glow: [1.0, 0.843, 0.0],
      bloom: [0.169, 0.851, 0.31]
    },
    nonce: {
      bg: [0.008, 0.102, 0.035],
      dim: [0.024, 0.192, 0.082],
      mid: [1.0, 0.843, 0.0],
      dark: [0.118, 0.478, 0.2],
      light: [1.0, 0.906, 0.4],
      alt: {
        dim: [0.038, 0.192, 0.07],
        mid: [0.169, 0.851, 0.31],
        dark: [0.076, 0.383, 0.139],
        light: [0.501, 0.911, 0.586],
        share: 0.5
      }
    },
    ticker: {
      bg: "rgba(4, 36, 14, 0.85)",
      head: [255, 215, 0],
      trail: [43, 217, 79],
      gold: [255, 255, 255]
    },
    constellation: {
      ownHalo: "rgba(255,215,0,VAR)",
      peerCube: "rgba(43,217,79,VAR)",
      peerHighlight: "rgba(255,255,255,VAR)",
      connect: "rgba(43,217,79,VAR)",
      connectHi: "rgba(255,215,0,VAR)"
    },
    globe: {
      ocean: "rgb(2, 26, 9)",
      land: "rgb(43, 217, 79)",
      coastline: "rgb(16, 93, 34)",
      landDeep: "rgba(30,122,51,0.30)",
      polar: "rgb(244, 255, 244)",
      cities: "rgb(255, 215, 0)"
    },
    constellationCube: {
      own: {
        top: [255, 255, 255],
        left: [255, 215, 0],
        right: [30, 122, 51],
        deep: [15, 61, 26]
      },
      peer: {
        top: [184, 255, 200],
        left: [43, 217, 79],
        right: [32, 163, 59],
        deep: [17, 87, 32]
      },
      flash: {
        ringRgb: [255, 215, 0],
        sparkInnerRgb: [255, 255, 255],
        idleRingRgb: [71, 82, 97]
      }
    },
    holiday: {
      decor: "stpatricks",
      colors: ["#2BD94F", "#1FA83D", "#5CFF7A", "#9BFFAE", "#FFD700"],
      emoji: "☘️",
      blocks: ["#2BD94F", "#FFD700"]
    }
  },
  easter: {
    id: "easter",
    label: "Easter",
    description: "Spring pastels",
    css: {
      "--bg-void": "#130e22",
      "--bg-deep": "#1b142e",
      "--bg-surface": "#241b3c",
      "--bg-raised": "#2e234b",
      "--bg-elevated": "#3a2d5c",
      "--amber": "#FFE066",
      "--amber-hot": "#FFFFFF",
      "--amber-dim": "#7C4DFF",
      "--btc-orange": "#FF9ED8",
      "--btc-orange-glow": "rgba(255,158,216,0.45)",
      "--cyan": "#8FD8FF",
      "--red": "#FF7B9C",
      "--green": "#7CF0B5"
    },
    bg: {
      bgBase: [0.075, 0.055, 0.133],
      blockBase: [0.244, 0.168, 0.309],
      blockPulse: [0.5, 0.31, 0.424],
      blockBevel: [0.303, 0.21, 0.377],
      topRadial: [0.151, 0.118, 0.191],
      alt: {
        base: [0.079, 0.153, 0.115],
        pulse: [0.243, 0.471, 0.355],
        bevel: [0.181, 0.35, 0.264],
        share: 0.5
      }
    },
    lightning: {
      core: [1.0, 1.0, 0.95],
      glow: [1.0, 0.878, 0.4],
      bloom: [1.0, 0.62, 0.847]
    },
    nonce: {
      bg: [0.075, 0.055, 0.133],
      dim: [0.141, 0.106, 0.235],
      mid: [1.0, 0.878, 0.4],
      dark: [0.486, 0.302, 1.0],
      light: [1.0, 0.927, 0.64],
      alt: {
        dim: [0.174, 0.108, 0.147],
        mid: [1.0, 0.62, 0.847],
        dark: [0.45, 0.279, 0.381],
        light: [1.0, 0.772, 0.908],
        share: 0.5
      }
    },
    ticker: {
      bg: "rgba(27, 20, 46, 0.85)",
      head: [255, 224, 102],
      trail: [255, 158, 216],
      gold: [255, 255, 255]
    },
    constellation: {
      ownHalo: "rgba(255,224,102,VAR)",
      peerCube: "rgba(255,158,216,VAR)",
      peerHighlight: "rgba(255,255,255,VAR)",
      connect: "rgba(255,158,216,VAR)",
      connectHi: "rgba(255,224,102,VAR)"
    },
    globe: {
      ocean: "rgb(19, 14, 34)",
      land: "rgb(255, 158, 216)",
      coastline: "rgb(102, 64, 98)",
      landDeep: "rgba(124,77,255,0.30)",
      polar: "rgb(255, 252, 245)",
      cities: "rgb(255, 224, 102)"
    },
    constellationCube: {
      own: {
        top: [255, 255, 255],
        left: [255, 224, 102],
        right: [124, 77, 255],
        deep: [62, 38, 128]
      },
      peer: {
        top: [143, 216, 255],
        left: [255, 158, 216],
        right: [191, 118, 162],
        deep: [102, 63, 86]
      },
      flash: {
        ringRgb: [255, 224, 102],
        sparkInnerRgb: [255, 255, 255],
        idleRingRgb: [71, 82, 97]
      }
    },
    holiday: {
      decor: "easter",
      colors: ["#FFB3DE", "#C9B6FF", "#9BF0C8", "#FFE066", "#9FDCFF"],
      emoji: "🐣",
      blocks: ["#FF9ED8", "#7CF0B5"]
    }
  },
  memorial: {
    id: "memorial",
    label: "Memorial Day",
    description: "Navy, white, flag red and poppies",
    css: {
      "--bg-void": "#040a1a",
      "--bg-deep": "#071126",
      "--bg-surface": "#0b1834",
      "--bg-raised": "#102143",
      "--bg-elevated": "#162b55",
      "--amber": "#F2F4F8",
      "--amber-hot": "#FFFFFF",
      "--amber-dim": "#8C1C24",
      "--btc-orange": "#E0283F",
      "--btc-orange-glow": "rgba(224,40,63,0.45)",
      "--cyan": "#A9C2EE",
      "--red": "#FF7B7B",
      "--green": "#34D399"
    },
    bg: {
      bgBase: [0.016, 0.039, 0.102],
      blockBase: [0.06, 0.126, 0.279],
      blockPulse: [0.092, 0.178, 0.414],
      blockBevel: [0.081, 0.164, 0.347],
      topRadial: [0.074, 0.111, 0.19],
      alt: {
        base: [0.188, 0.034, 0.053],
        pulse: [0.439, 0.078, 0.124],
        bevel: [0.361, 0.064, 0.101],
        share: 0.5
      }
    },
    lightning: {
      core: [1.0, 1.0, 0.95],
      glow: [0.949, 0.957, 0.973],
      bloom: [0.878, 0.157, 0.247]
    },
    nonce: {
      bg: [0.016, 0.039, 0.102],
      dim: [0.043, 0.094, 0.204],
      mid: [0.949, 0.957, 0.973],
      dark: [0.549, 0.11, 0.141],
      light: [0.969, 0.974, 0.984],
      alt: {
        dim: [0.205, 0.037, 0.058],
        mid: [0.878, 0.157, 0.247],
        dark: [0.395, 0.071, 0.111],
        light: [0.927, 0.494, 0.548],
        share: 0.5
      }
    },
    ticker: {
      bg: "rgba(7, 17, 38, 0.85)",
      head: [242, 244, 248],
      trail: [224, 40, 63],
      gold: [255, 255, 255]
    },
    constellation: {
      ownHalo: "rgba(242,244,248,VAR)",
      peerCube: "rgba(224,40,63,VAR)",
      peerHighlight: "rgba(255,255,255,VAR)",
      connect: "rgba(224,40,63,VAR)",
      connectHi: "rgba(242,244,248,VAR)"
    },
    globe: {
      ocean: "rgb(4, 10, 26)",
      land: "rgb(224, 40, 63)",
      coastline: "rgb(81, 20, 39)",
      landDeep: "rgba(140,28,36,0.30)",
      polar: "rgb(255, 255, 255)",
      cities: "rgb(242, 244, 248)"
    },
    constellationCube: {
      own: {
        top: [255, 255, 255],
        left: [242, 244, 248],
        right: [140, 28, 36],
        deep: [70, 14, 18]
      },
      peer: {
        top: [169, 194, 238],
        left: [224, 40, 63],
        right: [168, 30, 47],
        deep: [90, 16, 25]
      },
      flash: {
        ringRgb: [242, 244, 248],
        sparkInnerRgb: [255, 255, 255],
        idleRingRgb: [71, 82, 97]
      }
    },
    holiday: {
      decor: "memorial",
      colors: ["#E0283F", "#C81E33", "#FFFFFF", "#2F5BD3"],
      emoji: "🇺🇸",
      blocks: ["#2F5BD3", "#E0283F"]
    }
  },
  july4: {
    id: "july4",
    label: "Fourth of July",
    description: "Royal blue, bright red and white",
    css: {
      "--bg-void": "#05103a",
      "--bg-deep": "#091a52",
      "--bg-surface": "#0e2266",
      "--bg-raised": "#132c7c",
      "--bg-elevated": "#1a3893",
      "--amber": "#FFFFFF",
      "--amber-hot": "#FFFFFF",
      "--amber-dim": "#1E3A8A",
      "--btc-orange": "#FF3341",
      "--btc-orange-glow": "rgba(255,51,65,0.45)",
      "--cyan": "#8FBAFF",
      "--red": "#FF9A9A",
      "--green": "#4ADE80"
    },
    bg: {
      bgBase: [0.02, 0.063, 0.227],
      blockBase: [0.076, 0.175, 0.472],
      blockPulse: [0.116, 0.241, 0.5],
      blockBevel: [0.098, 0.219, 0.563],
      topRadial: [0.084, 0.147, 0.355],
      alt: {
        base: [0.305, 0.061, 0.078],
        pulse: [0.5, 0.1, 0.127],
        bevel: [0.478, 0.096, 0.122],
        share: 0.5
      }
    },
    lightning: {
      core: [1.0, 1.0, 0.95],
      glow: [1.0, 1.0, 1.0],
      bloom: [1.0, 0.2, 0.255]
    },
    nonce: {
      bg: [0.02, 0.063, 0.227],
      dim: [0.055, 0.133, 0.4],
      mid: [1.0, 1.0, 1.0],
      dark: [0.118, 0.227, 0.541],
      light: [1.0, 1.0, 1.0],
      alt: {
        dim: [0.319, 0.064, 0.081],
        mid: [1.0, 0.2, 0.255],
        dark: [0.45, 0.09, 0.115],
        light: [1.0, 0.52, 0.553],
        share: 0.5
      }
    },
    ticker: {
      bg: "rgba(9, 26, 82, 0.85)",
      head: [255, 255, 255],
      trail: [255, 51, 65],
      gold: [255, 255, 255]
    },
    constellation: {
      ownHalo: "rgba(255,255,255,VAR)",
      peerCube: "rgba(255,51,65,VAR)",
      peerHighlight: "rgba(255,255,255,VAR)",
      connect: "rgba(255,51,65,VAR)",
      connectHi: "rgba(255,255,255,VAR)"
    },
    globe: {
      ocean: "rgb(5, 16, 58)",
      land: "rgb(255, 51, 65)",
      coastline: "rgb(92, 28, 60)",
      landDeep: "rgba(30,58,138,0.30)",
      polar: "rgb(255, 255, 255)",
      cities: "rgb(255, 255, 255)"
    },
    constellationCube: {
      own: {
        top: [255, 255, 255],
        left: [255, 255, 255],
        right: [30, 58, 138],
        deep: [15, 29, 69]
      },
      peer: {
        top: [143, 186, 255],
        left: [255, 51, 65],
        right: [191, 38, 49],
        deep: [102, 20, 26]
      },
      flash: {
        ringRgb: [255, 255, 255],
        sparkInnerRgb: [255, 255, 255],
        idleRingRgb: [71, 82, 97]
      }
    },
    holiday: {
      decor: "july4",
      colors: ["#FF3341", "#FFFFFF", "#3B7BFF", "#9FC2FF"],
      emoji: "🎇",
      blocks: ["#3B7BFF", "#FF3341"]
    }
  },
  laborday: {
    id: "laborday",
    label: "Labor Day",
    description: "Hard-hat yellow, safety orange and blue steel",
    css: {
      "--bg-void": "#0c1117",
      "--bg-deep": "#111921",
      "--bg-surface": "#17222d",
      "--bg-raised": "#1e2c3a",
      "--bg-elevated": "#263748",
      "--amber": "#FFC400",
      "--amber-hot": "#FFFFFF",
      "--amber-dim": "#8A6500",
      "--btc-orange": "#FF6A00",
      "--btc-orange-glow": "rgba(255,106,0,0.45)",
      "--cyan": "#FFE08A",
      "--red": "#FF7B7B",
      "--green": "#4ADE80"
    },
    bg: {
      bgBase: [0.047, 0.067, 0.09],
      blockBase: [0.199, 0.167, 0.155],
      blockPulse: [0.5, 0.208, 0.0],
      blockBevel: [0.25, 0.209, 0.193],
      topRadial: [0.113, 0.132, 0.123],
      alt: {
        base: [0.158, 0.121, 0.0],
        pulse: [0.5, 0.384, 0.0],
        bevel: [0.368, 0.283, 0.0],
        share: 0.5
      }
    },
    lightning: {
      core: [1.0, 1.0, 0.95],
      glow: [1.0, 0.769, 0.0],
      bloom: [1.0, 0.416, 0.0]
    },
    nonce: {
      bg: [0.047, 0.067, 0.09],
      dim: [0.09, 0.133, 0.176],
      mid: [1.0, 0.769, 0.0],
      dark: [0.541, 0.396, 0.0],
      light: [1.0, 0.861, 0.4],
      alt: {
        dim: [0.224, 0.093, 0.0],
        mid: [1.0, 0.416, 0.0],
        dark: [0.45, 0.187, 0.0],
        light: [1.0, 0.649, 0.4],
        share: 0.5
      }
    },
    ticker: {
      bg: "rgba(17, 25, 33, 0.85)",
      head: [255, 196, 0],
      trail: [255, 106, 0],
      gold: [255, 255, 255]
    },
    constellation: {
      ownHalo: "rgba(255,196,0,VAR)",
      peerCube: "rgba(255,106,0,VAR)",
      peerHighlight: "rgba(255,255,255,VAR)",
      connect: "rgba(255,106,0,VAR)",
      connectHi: "rgba(255,196,0,VAR)"
    },
    globe: {
      ocean: "rgb(12, 17, 23)",
      land: "rgb(255, 106, 0)",
      coastline: "rgb(97, 48, 15)",
      landDeep: "rgba(138,101,0,0.30)",
      polar: "rgb(250, 250, 247)",
      cities: "rgb(255, 196, 0)"
    },
    constellationCube: {
      own: {
        top: [255, 255, 255],
        left: [255, 196, 0],
        right: [138, 101, 0],
        deep: [69, 50, 0]
      },
      peer: {
        top: [255, 224, 138],
        left: [255, 106, 0],
        right: [191, 80, 0],
        deep: [102, 42, 0]
      },
      flash: {
        ringRgb: [255, 196, 0],
        sparkInnerRgb: [255, 255, 255],
        idleRingRgb: [71, 82, 97]
      }
    },
    holiday: {
      decor: "laborday",
      colors: ["#FFC400", "#FF6A00", "#FFE08A", "#FFFFFF"],
      emoji: "⛑️",
      blocks: ["#FF6A00", "#FFC400"]
    }
  },
  halloween: {
    id: "halloween",
    label: "Halloween",
    description: "Pumpkin orange, purple and slime",
    css: {
      "--bg-void": "#090311",
      "--bg-deep": "#11061d",
      "--bg-surface": "#1a0a2c",
      "--bg-raised": "#240f3b",
      "--bg-elevated": "#30154d",
      "--amber": "#FF8A00",
      "--amber-hot": "#FFE8CC",
      "--amber-dim": "#6A1BB5",
      "--btc-orange": "#A855F7",
      "--btc-orange-glow": "rgba(168,85,247,0.45)",
      "--cyan": "#A6FF3B",
      "--red": "#FF7B7B",
      "--green": "#A6FF3B"
    },
    bg: {
      bgBase: [0.035, 0.012, 0.067],
      blockBase: [0.169, 0.075, 0.268],
      blockPulse: [0.329, 0.167, 0.484],
      blockBevel: [0.219, 0.1, 0.342],
      topRadial: [0.113, 0.049, 0.108],
      alt: {
        base: [0.106, 0.057, 0.0],
        pulse: [0.5, 0.271, 0.0],
        bevel: [0.329, 0.178, 0.0],
        share: 0.5
      }
    },
    lightning: {
      core: [1.0, 1.0, 0.95],
      glow: [1.0, 0.541, 0.0],
      bloom: [0.659, 0.333, 0.969]
    },
    nonce: {
      bg: [0.035, 0.012, 0.067],
      dim: [0.102, 0.039, 0.173],
      mid: [1.0, 0.541, 0.0],
      dark: [0.416, 0.106, 0.71],
      light: [1.0, 0.725, 0.4],
      alt: {
        dim: [0.098, 0.05, 0.144],
        mid: [0.659, 0.333, 0.969],
        dark: [0.296, 0.15, 0.436],
        light: [0.795, 0.6, 0.981],
        share: 0.5
      }
    },
    ticker: {
      bg: "rgba(17, 6, 29, 0.85)",
      head: [255, 138, 0],
      trail: [168, 85, 247],
      gold: [255, 232, 204]
    },
    constellation: {
      ownHalo: "rgba(255,138,0,VAR)",
      peerCube: "rgba(168,85,247,VAR)",
      peerHighlight: "rgba(255,232,204,VAR)",
      connect: "rgba(168,85,247,VAR)",
      connectHi: "rgba(255,138,0,VAR)"
    },
    globe: {
      ocean: "rgb(9, 3, 17)",
      land: "rgb(168, 85, 247)",
      coastline: "rgb(65, 32, 98)",
      landDeep: "rgba(106,27,181,0.30)",
      polar: "rgb(255, 246, 236)",
      cities: "rgb(255, 138, 0)"
    },
    constellationCube: {
      own: {
        top: [255, 232, 204],
        left: [255, 138, 0],
        right: [106, 27, 181],
        deep: [53, 14, 90]
      },
      peer: {
        top: [166, 255, 59],
        left: [168, 85, 247],
        right: [126, 64, 185],
        deep: [67, 34, 99]
      },
      flash: {
        ringRgb: [255, 138, 0],
        sparkInnerRgb: [255, 255, 255],
        idleRingRgb: [71, 82, 97]
      }
    },
    holiday: {
      decor: "halloween",
      colors: ["#1A0A2C", "#A855F7", "#FF8A00"],
      emoji: "🎃",
      blocks: ["#A855F7", "#FF8A00"]
    }
  },
  thanksgiving: {
    id: "thanksgiving",
    label: "Thanksgiving",
    description: "Harvest orange, cranberry and gold",
    css: {
      "--bg-void": "#190902",
      "--bg-deep": "#230f05",
      "--bg-surface": "#311608",
      "--bg-raised": "#3f1d0b",
      "--bg-elevated": "#4f2610",
      "--amber": "#FF9F1C",
      "--amber-hot": "#FFF1D6",
      "--amber-dim": "#8B2E0F",
      "--btc-orange": "#D2452F",
      "--btc-orange-glow": "rgba(210,69,47,0.45)",
      "--cyan": "#F4C95D",
      "--red": "#FF8A7A",
      "--green": "#A5CF4A"
    },
    bg: {
      bgBase: [0.098, 0.035, 0.008],
      blockBase: [0.268, 0.108, 0.05],
      blockPulse: [0.412, 0.135, 0.092],
      blockBevel: [0.334, 0.137, 0.064],
      topRadial: [0.18, 0.087, 0.024],
      alt: {
        base: [0.14, 0.103, 0.0],
        pulse: [0.478, 0.353, 0.0],
        bevel: [0.344, 0.254, 0.0],
        share: 0.5
      }
    },
    lightning: {
      core: [1.0, 1.0, 0.95],
      glow: [1.0, 0.624, 0.11],
      bloom: [0.824, 0.271, 0.184]
    },
    nonce: {
      bg: [0.098, 0.035, 0.008],
      dim: [0.192, 0.086, 0.031],
      mid: [1.0, 0.624, 0.11],
      dark: [0.545, 0.18, 0.059],
      light: [1.0, 0.774, 0.466],
      alt: {
        dim: [0.213, 0.07, 0.048],
        mid: [0.824, 0.271, 0.184],
        dark: [0.371, 0.122, 0.083],
        light: [0.894, 0.562, 0.511],
        share: 0.5
      }
    },
    ticker: {
      bg: "rgba(35, 15, 5, 0.85)",
      head: [255, 159, 28],
      trail: [210, 69, 47],
      gold: [255, 241, 214]
    },
    constellation: {
      ownHalo: "rgba(255,159,28,VAR)",
      peerCube: "rgba(210,69,47,VAR)",
      peerHighlight: "rgba(255,241,214,VAR)",
      connect: "rgba(210,69,47,VAR)",
      connectHi: "rgba(255,159,28,VAR)"
    },
    globe: {
      ocean: "rgb(25, 9, 2)",
      land: "rgb(210, 69, 47)",
      coastline: "rgb(90, 30, 18)",
      landDeep: "rgba(139,46,15,0.30)",
      polar: "rgb(255, 246, 234)",
      cities: "rgb(255, 159, 28)"
    },
    constellationCube: {
      own: {
        top: [255, 241, 214],
        left: [255, 159, 28],
        right: [139, 46, 15],
        deep: [70, 23, 8]
      },
      peer: {
        top: [244, 201, 93],
        left: [210, 69, 47],
        right: [158, 52, 35],
        deep: [84, 28, 19]
      },
      flash: {
        ringRgb: [255, 159, 28],
        sparkInnerRgb: [255, 255, 255],
        idleRingRgb: [71, 82, 97]
      }
    },
    holiday: {
      decor: "thanksgiving",
      colors: ["#D2452F", "#FF7A1A", "#F4B400", "#B8560F", "#8E1B1B"],
      emoji: "🦃",
      blocks: ["#D2452F", "#F4B400"]
    }
  },
  christmas: {
    id: "christmas",
    label: "Christmas",
    description: "Pine green, bright red, gold and snow",
    css: {
      "--bg-void": "#03200c",
      "--bg-deep": "#052812",
      "--bg-surface": "#083318",
      "--bg-raised": "#0b4220",
      "--bg-elevated": "#10532a",
      "--amber": "#FF5A5A",
      "--amber-hot": "#FFFFFF",
      "--amber-dim": "#9E1111",
      "--btc-orange": "#2BE36B",
      "--btc-orange-glow": "rgba(43,227,107,0.45)",
      "--cyan": "#FFD54A",
      "--red": "#FFA3A3",
      "--green": "#5CFF8D"
    },
    bg: {
      bgBase: [0.012, 0.125, 0.047],
      blockBase: [0.048, 0.283, 0.133],
      blockPulse: [0.084, 0.445, 0.21],
      blockBevel: [0.062, 0.354, 0.17],
      topRadial: [0.069, 0.167, 0.085],
      alt: {
        base: [0.392, 0.054, 0.071],
        pulse: [0.455, 0.063, 0.082],
        bevel: [0.522, 0.072, 0.094],
        share: 0.5
      }
    },
    lightning: {
      core: [1.0, 1.0, 0.95],
      glow: [1.0, 0.353, 0.353],
      bloom: [0.169, 0.89, 0.42]
    },
    nonce: {
      bg: [0.012, 0.125, 0.047],
      dim: [0.031, 0.2, 0.094],
      mid: [1.0, 0.353, 0.353],
      dark: [0.62, 0.067, 0.067],
      light: [1.0, 0.612, 0.612],
      alt: {
        dim: [0.038, 0.2, 0.094],
        mid: [0.169, 0.89, 0.42],
        dark: [0.076, 0.401, 0.189],
        light: [0.501, 0.934, 0.652],
        share: 0.5
      }
    },
    ticker: {
      bg: "rgba(5, 40, 18, 0.85)",
      head: [255, 90, 90],
      trail: [43, 227, 107],
      gold: [255, 255, 255]
    },
    constellation: {
      ownHalo: "rgba(255,90,90,VAR)",
      peerCube: "rgba(43,227,107,VAR)",
      peerHighlight: "rgba(255,255,255,VAR)",
      connect: "rgba(43,227,107,VAR)",
      connectHi: "rgba(255,90,90,VAR)"
    },
    globe: {
      ocean: "rgb(3, 32, 12)",
      land: "rgb(43, 227, 107)",
      coastline: "rgb(17, 100, 45)",
      landDeep: "rgba(158,17,17,0.30)",
      polar: "rgb(255, 255, 255)",
      cities: "rgb(255, 90, 90)"
    },
    constellationCube: {
      own: {
        top: [255, 255, 255],
        left: [255, 90, 90],
        right: [158, 17, 17],
        deep: [79, 8, 8]
      },
      peer: {
        top: [255, 213, 74],
        left: [43, 227, 107],
        right: [32, 170, 80],
        deep: [17, 91, 43]
      },
      flash: {
        ringRgb: [255, 90, 90],
        sparkInnerRgb: [255, 255, 255],
        idleRingRgb: [71, 82, 97]
      }
    },
    holiday: {
      decor: "christmas",
      colors: ["#FFFFFF", "#E8F6FF"],
      emoji: "🎄",
      lights: ["#FF3B3B", "#2BE36B", "#FFD54A", "#4DA6FF", "#FF8C1A", "#FFFFFF"],
      blocks: ["#2BE36B", "#E8202A"]
    }
  },
  lunarnewyear: {
    id: "lunarnewyear",
    label: "Lunar New Year",
    description: "Lantern red, gold and fireworks",
    css: {
      "--bg-void": "#1a0406",
      "--bg-deep": "#240709",
      "--bg-surface": "#320b0e",
      "--bg-raised": "#431015",
      "--bg-elevated": "#55151c",
      "--amber": "#FFC83D",
      "--amber-hot": "#FFFFFF",
      "--amber-dim": "#8E1B1B",
      "--btc-orange": "#E8202A",
      "--btc-orange-glow": "rgba(232,32,42,0.45)",
      "--cyan": "#FFD98A",
      "--red": "#FF9A9A",
      "--green": "#4ADE80"
    },
    bg: {
      bgBase: [0.102, 0.016, 0.024],
      blockBase: [0.282, 0.053, 0.068],
      blockPulse: [0.455, 0.063, 0.082],
      blockBevel: [0.36, 0.072, 0.095],
      topRadial: [0.184, 0.065, 0.045],
      alt: {
        base: [0.117, 0.092, 0.028],
        pulse: [0.5, 0.392, 0.12],
        bevel: [0.338, 0.265, 0.081],
        share: 0.5
      }
    },
    lightning: {
      core: [1.0, 1.0, 0.95],
      glow: [1.0, 0.784, 0.239],
      bloom: [0.91, 0.125, 0.165]
    },
    nonce: {
      bg: [0.102, 0.016, 0.024],
      dim: [0.196, 0.043, 0.055],
      mid: [1.0, 0.784, 0.239],
      dark: [0.557, 0.106, 0.106],
      light: [1.0, 0.871, 0.544],
      alt: {
        dim: [0.209, 0.029, 0.038],
        mid: [0.91, 0.125, 0.165],
        dark: [0.409, 0.056, 0.074],
        light: [0.946, 0.475, 0.499],
        share: 0.5
      }
    },
    ticker: {
      bg: "rgba(36, 7, 9, 0.85)",
      head: [255, 200, 61],
      trail: [232, 32, 42],
      gold: [255, 255, 255]
    },
    constellation: {
      ownHalo: "rgba(255,200,61,VAR)",
      peerCube: "rgba(232,32,42,VAR)",
      peerHighlight: "rgba(255,255,255,VAR)",
      connect: "rgba(232,32,42,VAR)",
      connectHi: "rgba(255,200,61,VAR)"
    },
    globe: {
      ocean: "rgb(26, 4, 6)",
      land: "rgb(232, 32, 42)",
      coastline: "rgb(98, 14, 19)",
      landDeep: "rgba(142,27,27,0.30)",
      polar: "rgb(255, 248, 236)",
      cities: "rgb(255, 200, 61)"
    },
    constellationCube: {
      own: {
        top: [255, 255, 255],
        left: [255, 200, 61],
        right: [142, 27, 27],
        deep: [71, 14, 14]
      },
      peer: {
        top: [255, 217, 138],
        left: [232, 32, 42],
        right: [174, 24, 32],
        deep: [93, 13, 17]
      },
      flash: {
        ringRgb: [255, 200, 61],
        sparkInnerRgb: [255, 255, 255],
        idleRingRgb: [71, 82, 97]
      }
    },
    holiday: {
      decor: "lunarnewyear",
      colors: ["#E8202A", "#FFC83D", "#FF5A36", "#FFE08A"],
      emoji: "🧧",
      blocks: ["#E8202A", "#FFC83D"]
    }
  },
  pizzaday: {
    id: "pizzaday",
    label: "Bitcoin Pizza Day",
    description: "Bitcoin orange, tomato red and melted cheese",
    css: {
      "--bg-void": "#140b05",
      "--bg-deep": "#1c1008",
      "--bg-surface": "#27170b",
      "--bg-raised": "#331e0f",
      "--bg-elevated": "#412714",
      "--amber": "#F7931A",
      "--amber-hot": "#FFFFFF",
      "--amber-dim": "#8A4B08",
      "--btc-orange": "#E2412B",
      "--btc-orange-glow": "rgba(226,65,43,0.45)",
      "--cyan": "#FFD45A",
      "--red": "#FF8A7A",
      "--green": "#7BD389"
    },
    bg: {
      bgBase: [0.078, 0.043, 0.02],
      blockBase: [0.241, 0.11, 0.058],
      blockPulse: [0.443, 0.127, 0.084],
      blockBevel: [0.303, 0.138, 0.075],
      topRadial: [0.153, 0.088, 0.035],
      alt: {
        base: [0.121, 0.1, 0.043],
        pulse: [0.5, 0.416, 0.176],
        bevel: [0.341, 0.283, 0.12],
        share: 0.5
      }
    },
    lightning: {
      core: [1.0, 1.0, 0.95],
      glow: [0.969, 0.576, 0.102],
      bloom: [0.886, 0.255, 0.169]
    },
    nonce: {
      bg: [0.078, 0.043, 0.02],
      dim: [0.153, 0.09, 0.043],
      mid: [0.969, 0.576, 0.102],
      dark: [0.541, 0.294, 0.031],
      light: [0.981, 0.746, 0.461],
      alt: {
        dim: [0.201, 0.058, 0.038],
        mid: [0.886, 0.255, 0.169],
        dark: [0.399, 0.115, 0.076],
        light: [0.932, 0.553, 0.501],
        share: 0.5
      }
    },
    ticker: {
      bg: "rgba(28, 16, 8, 0.85)",
      head: [247, 147, 26],
      trail: [226, 65, 43],
      gold: [255, 255, 255]
    },
    constellation: {
      ownHalo: "rgba(247,147,26,VAR)",
      peerCube: "rgba(226,65,43,VAR)",
      peerHighlight: "rgba(255,255,255,VAR)",
      connect: "rgba(226,65,43,VAR)",
      connectHi: "rgba(247,147,26,VAR)"
    },
    globe: {
      ocean: "rgb(20, 11, 5)",
      land: "rgb(226, 65, 43)",
      coastline: "rgb(92, 30, 18)",
      landDeep: "rgba(138,75,8,0.30)",
      polar: "rgb(255, 247, 236)",
      cities: "rgb(247, 147, 26)"
    },
    constellationCube: {
      own: {
        top: [255, 255, 255],
        left: [247, 147, 26],
        right: [138, 75, 8],
        deep: [69, 38, 4]
      },
      peer: {
        top: [255, 212, 90],
        left: [226, 65, 43],
        right: [170, 49, 32],
        deep: [90, 26, 17]
      },
      flash: {
        ringRgb: [247, 147, 26],
        sparkInnerRgb: [255, 255, 255],
        idleRingRgb: [71, 82, 97]
      }
    },
    holiday: {
      decor: "pizzaday",
      colors: ["#F7931A", "#E2412B", "#FFD45A", "#7BD389"],
      emoji: "🍕",
      blocks: ["#E2412B", "#FFD45A"]
    }
  },
  diwali: {
    id: "diwali",
    label: "Diwali",
    description: "Lamp gold and marigold on a festival night",
    css: {
      "--bg-void": "#0c0718",
      "--bg-deep": "#140b24",
      "--bg-surface": "#1d1033",
      "--bg-raised": "#271543",
      "--bg-elevated": "#321b55",
      "--amber": "#FFB020",
      "--amber-hot": "#FFFFFF",
      "--amber-dim": "#9A5B00",
      "--btc-orange": "#FF6A13",
      "--btc-orange-glow": "rgba(255,106,19,0.45)",
      "--cyan": "#FFD166",
      "--red": "#FF8A8A",
      "--green": "#4ADE80"
    },
    bg: {
      bgBase: [0.047, 0.027, 0.094],
      blockBase: [0.22, 0.105, 0.185],
      blockPulse: [0.5, 0.208, 0.037],
      blockBevel: [0.28, 0.132, 0.235],
      topRadial: [0.125, 0.075, 0.14],
      alt: {
        base: [0.121, 0.083, 0.015],
        pulse: [0.5, 0.345, 0.063],
        bevel: [0.34, 0.235, 0.043],
        share: 0.5
      }
    },
    lightning: {
      core: [1.0, 1.0, 0.95],
      glow: [1.0, 0.69, 0.125],
      bloom: [1.0, 0.416, 0.075]
    },
    nonce: {
      bg: [0.047, 0.027, 0.094],
      dim: [0.114, 0.063, 0.2],
      mid: [1.0, 0.69, 0.125],
      dark: [0.604, 0.357, 0.0],
      light: [1.0, 0.814, 0.475],
      alt: {
        dim: [0.16, 0.066, 0.012],
        mid: [1.0, 0.416, 0.075],
        dark: [0.45, 0.187, 0.034],
        light: [1.0, 0.649, 0.445],
        share: 0.5
      }
    },
    ticker: {
      bg: "rgba(20, 11, 36, 0.85)",
      head: [255, 176, 32],
      trail: [255, 106, 19],
      gold: [255, 255, 255]
    },
    constellation: {
      ownHalo: "rgba(255,176,32,VAR)",
      peerCube: "rgba(255,106,19,VAR)",
      peerHighlight: "rgba(255,255,255,VAR)",
      connect: "rgba(255,106,19,VAR)",
      connectHi: "rgba(255,176,32,VAR)"
    },
    globe: {
      ocean: "rgb(12, 7, 24)",
      land: "rgb(255, 106, 19)",
      coastline: "rgb(97, 42, 22)",
      landDeep: "rgba(154,91,0,0.30)",
      polar: "rgb(255, 248, 236)",
      cities: "rgb(255, 176, 32)"
    },
    constellationCube: {
      own: {
        top: [255, 255, 255],
        left: [255, 176, 32],
        right: [154, 91, 0],
        deep: [77, 46, 0]
      },
      peer: {
        top: [255, 209, 102],
        left: [255, 106, 19],
        right: [191, 80, 14],
        deep: [102, 42, 8]
      },
      flash: {
        ringRgb: [255, 176, 32],
        sparkInnerRgb: [255, 255, 255],
        idleRingRgb: [71, 82, 97]
      }
    },
    holiday: {
      decor: "diwali",
      colors: ["#FFB020", "#FF7A00", "#E0218A", "#FFD166"],
      emoji: "🪔",
      blocks: ["#FF6A13", "#FFB020"]
    }
  },
  muertos: {
    id: "muertos",
    label: "Día de Muertos",
    description: "Marigold orange, papel picado pink and candlelight",
    css: {
      "--bg-void": "#0e0612",
      "--bg-deep": "#170a1d",
      "--bg-surface": "#210f2a",
      "--bg-raised": "#2c1438",
      "--bg-elevated": "#381a48",
      "--amber": "#FF9E1B",
      "--amber-hot": "#FFFFFF",
      "--amber-dim": "#8C4A00",
      "--btc-orange": "#FF3FA4",
      "--btc-orange-glow": "rgba(255,63,164,0.45)",
      "--cyan": "#FFD166",
      "--red": "#FF8A8A",
      "--green": "#5CE1A8"
    },
    bg: {
      bgBase: [0.055, 0.024, 0.071],
      blockBase: [0.234, 0.081, 0.222],
      blockPulse: [0.5, 0.124, 0.322],
      blockBevel: [0.297, 0.104, 0.283],
      topRadial: [0.136, 0.068, 0.113],
      alt: {
        base: [0.123, 0.076, 0.013],
        pulse: [0.5, 0.31, 0.053],
        bevel: [0.343, 0.212, 0.036],
        share: 0.5
      }
    },
    lightning: {
      core: [1.0, 1.0, 0.95],
      glow: [1.0, 0.62, 0.106],
      bloom: [1.0, 0.247, 0.643]
    },
    nonce: {
      bg: [0.055, 0.024, 0.071],
      dim: [0.129, 0.059, 0.165],
      mid: [1.0, 0.62, 0.106],
      dark: [0.549, 0.29, 0.0],
      light: [1.0, 0.772, 0.464],
      alt: {
        dim: [0.169, 0.042, 0.109],
        mid: [1.0, 0.247, 0.643],
        dark: [0.45, 0.111, 0.289],
        light: [1.0, 0.548, 0.786],
        share: 0.5
      }
    },
    ticker: {
      bg: "rgba(23, 10, 29, 0.85)",
      head: [255, 158, 27],
      trail: [255, 63, 164],
      gold: [255, 255, 255]
    },
    constellation: {
      ownHalo: "rgba(255,158,27,VAR)",
      peerCube: "rgba(255,63,164,VAR)",
      peerHighlight: "rgba(255,255,255,VAR)",
      connect: "rgba(255,63,164,VAR)",
      connectHi: "rgba(255,158,27,VAR)"
    },
    globe: {
      ocean: "rgb(14, 6, 18)",
      land: "rgb(255, 63, 164)",
      coastline: "rgb(98, 26, 69)",
      landDeep: "rgba(140,74,0,0.30)",
      polar: "rgb(255, 247, 238)",
      cities: "rgb(255, 158, 27)"
    },
    constellationCube: {
      own: {
        top: [255, 255, 255],
        left: [255, 158, 27],
        right: [140, 74, 0],
        deep: [70, 37, 0]
      },
      peer: {
        top: [255, 209, 102],
        left: [255, 63, 164],
        right: [191, 47, 123],
        deep: [102, 25, 66]
      },
      flash: {
        ringRgb: [255, 158, 27],
        sparkInnerRgb: [255, 255, 255],
        idleRingRgb: [71, 82, 97]
      }
    },
    holiday: {
      decor: "muertos",
      colors: ["#FF9E1B", "#FF3FA4", "#9B5CFF", "#2EC4FF", "#5CE1A8"],
      emoji: "🌼",
      blocks: ["#FF3FA4", "#FF9E1B"]
    }
  },
  // 3.9.23: the Mid-Autumn Festival: a moonlit indigo night, gold and lantern red
  midautumn: {
    id: "midautumn",
    label: "Mid-Autumn Festival",
    description: "Moonlit indigo, gold and lantern red",
    css: {
      "--bg-void": "#060818",
      "--bg-deep": "#0a0e26",
      "--bg-surface": "#10163a",
      "--bg-raised": "#18204e",
      "--bg-elevated": "#212a62",
      "--amber": "#FFC94A",
      "--amber-hot": "#FFFFFF",
      "--amber-dim": "#7A5A1C",
      "--btc-orange": "#E8402A",
      "--btc-orange-glow": "rgba(232,64,42,0.45)",
      "--cyan": "#FFE3A0",
      "--red": "#FF8F8F",
      "--green": "#4ADE80"
    },
    bg: {
      bgBase: [0.024, 0.031, 0.094],
      blockBase: [0.071, 0.094, 0.231],
      blockPulse: [0.18, 0.21, 0.45],
      blockBevel: [0.12, 0.15, 0.34],
      topRadial: [0.14, 0.11, 0.05],
      alt: {
        base: [0.12, 0.09, 0.03],
        pulse: [0.5, 0.38, 0.12],
        bevel: [0.34, 0.26, 0.08],
        share: 0.35
      }
    },
    lightning: {
      core: [1.0, 1.0, 0.95],
      glow: [1.0, 0.788, 0.29],
      bloom: [0.91, 0.251, 0.165]
    },
    nonce: {
      bg: [0.024, 0.031, 0.094],
      dim: [0.059, 0.071, 0.165],
      mid: [1.0, 0.788, 0.29],
      dark: [0.478, 0.353, 0.11],
      light: [1.0, 0.89, 0.627],
      alt: {
        dim: [0.082, 0.031, 0.031],
        mid: [0.91, 0.251, 0.165],
        dark: [0.409, 0.09, 0.07],
        light: [0.95, 0.5, 0.45],
        share: 0.35
      }
    },
    ticker: {
      bg: "rgba(10, 14, 38, 0.85)",
      head: [255, 201, 74],
      trail: [232, 64, 42],
      gold: [255, 255, 255]
    },
    constellation: {
      ownHalo: "rgba(255,201,74,VAR)",
      peerCube: "rgba(232,64,42,VAR)",
      peerHighlight: "rgba(255,255,255,VAR)",
      connect: "rgba(232,64,42,VAR)",
      connectHi: "rgba(255,201,74,VAR)"
    },
    globe: {
      ocean: "rgb(6, 8, 24)",
      land: "rgb(255, 201, 74)",
      coastline: "rgb(122, 90, 28)",
      landDeep: "rgba(122,90,28,0.30)",
      polar: "rgb(255, 248, 236)",
      cities: "rgb(232, 64, 42)"
    },
    constellationCube: {
      own: {
        top: [255, 255, 255],
        left: [255, 201, 74],
        right: [122, 90, 28],
        deep: [61, 45, 14]
      },
      peer: {
        top: [255, 227, 160],
        left: [232, 64, 42],
        right: [174, 40, 30],
        deep: [93, 20, 15]
      },
      flash: {
        ringRgb: [255, 201, 74],
        sparkInnerRgb: [255, 255, 255],
        idleRingRgb: [71, 82, 97]
      }
    },
    holiday: {
      decor: "midautumn",
      colors: ["#FFC94A", "#E8402A", "#FFE3A0", "#FF8A3D"],
      emoji: "🥮",
      blocks: ["#FFC94A", "#E8402A"]
    }
  },
  beach: {
    id: "beach",
    label: "Beach Day",
    description: "Ocean blue, sunshine and coral",
    css: {
      "--bg-void": "#03172a",
      "--bg-deep": "#05213a",
      "--bg-surface": "#082c4c",
      "--bg-raised": "#0b3960",
      "--bg-elevated": "#104775",
      "--amber": "#FFD23F",
      "--amber-hot": "#FFFFFF",
      "--amber-dim": "#A06A00",
      "--btc-orange": "#FF7F50",
      "--btc-orange-glow": "rgba(255,127,80,0.45)",
      "--cyan": "#6FE3FF",
      "--red": "#FF8A8A",
      "--green": "#5CF2B0"
    },
    bg: {
      bgBase: [0.012, 0.09, 0.165],
      blockBase: [0.049, 0.225, 0.382],
      blockPulse: [0.09, 0.304, 0.5],
      blockBevel: [0.064, 0.281, 0.47],
      topRadial: [0.069, 0.164, 0.228],
      alt: {
        base: [0.196, 0.161, 0.048],
        pulse: [0.5, 0.412, 0.124],
        bevel: [0.397, 0.327, 0.098],
        share: 0.5
      }
    },
    lightning: {
      core: [1.0, 1.0, 0.95],
      glow: [1.0, 0.824, 0.247],
      bloom: [1.0, 0.498, 0.314]
    },
    nonce: {
      bg: [0.012, 0.09, 0.165],
      dim: [0.031, 0.173, 0.298],
      mid: [1.0, 0.824, 0.247],
      dark: [0.627, 0.416, 0.0],
      light: [1.0, 0.894, 0.548],
      alt: {
        dim: [0.264, 0.131, 0.083],
        mid: [1.0, 0.498, 0.314],
        dark: [0.45, 0.224, 0.141],
        light: [1.0, 0.699, 0.588],
        share: 0.5
      }
    },
    ticker: {
      bg: "rgba(5, 33, 58, 0.85)",
      head: [255, 210, 63],
      trail: [255, 127, 80],
      gold: [255, 255, 255]
    },
    constellation: {
      ownHalo: "rgba(255,210,63,VAR)",
      peerCube: "rgba(255,127,80,VAR)",
      peerHighlight: "rgba(255,255,255,VAR)",
      connect: "rgba(255,127,80,VAR)",
      connectHi: "rgba(255,210,63,VAR)"
    },
    globe: {
      ocean: "rgb(3, 23, 42)",
      land: "rgb(255, 127, 80)",
      coastline: "rgb(91, 59, 55)",
      landDeep: "rgba(160,106,0,0.30)",
      polar: "rgb(255, 253, 245)",
      cities: "rgb(255, 210, 63)"
    },
    constellationCube: {
      own: {
        top: [255, 255, 255],
        left: [255, 210, 63],
        right: [160, 106, 0],
        deep: [80, 53, 0]
      },
      peer: {
        top: [111, 227, 255],
        left: [255, 127, 80],
        right: [191, 95, 60],
        deep: [102, 51, 32]
      },
      flash: {
        ringRgb: [255, 210, 63],
        sparkInnerRgb: [255, 255, 255],
        idleRingRgb: [71, 82, 97]
      }
    },
    holiday: {
      decor: "beach",
      colors: ["#FFF6C9", "#FFD23F", "#FFFFFF"],
      emoji: "🏖️",
      blocks: ["#2E9BFF", "#FFD23F"]
    }
  },
  tropical: {
    id: "tropical",
    label: "Tropical",
    description: "Jungle teal, hibiscus pink and lime",
    css: {
      "--bg-void": "#021f18",
      "--bg-deep": "#042a21",
      "--bg-surface": "#06372b",
      "--bg-raised": "#094638",
      "--bg-elevated": "#0d5746",
      "--amber": "#FF6FAE",
      "--amber-hot": "#FFFFFF",
      "--amber-dim": "#9B1D5A",
      "--btc-orange": "#B6F23A",
      "--btc-orange-glow": "rgba(182,242,58,0.45)",
      "--cyan": "#FFB347",
      "--red": "#FF8A8A",
      "--green": "#B6F23A"
    },
    bg: {
      bgBase: [0.008, 0.122, 0.094],
      blockBase: [0.106, 0.304, 0.176],
      blockPulse: [0.357, 0.475, 0.114],
      blockBevel: [0.137, 0.376, 0.221],
      topRadial: [0.065, 0.178, 0.157],
      alt: {
        base: [0.319, 0.139, 0.217],
        pulse: [0.5, 0.218, 0.341],
        bevel: [0.489, 0.213, 0.334],
        share: 0.5
      }
    },
    lightning: {
      core: [1.0, 1.0, 0.95],
      glow: [1.0, 0.435, 0.682],
      bloom: [0.714, 0.949, 0.227]
    },
    nonce: {
      bg: [0.008, 0.122, 0.094],
      dim: [0.024, 0.216, 0.169],
      mid: [1.0, 0.435, 0.682],
      dark: [0.608, 0.114, 0.353],
      light: [1.0, 0.661, 0.809],
      alt: {
        dim: [0.154, 0.205, 0.049],
        mid: [0.714, 0.949, 0.227],
        dark: [0.321, 0.427, 0.102],
        light: [0.828, 0.969, 0.536],
        share: 0.5
      }
    },
    ticker: {
      bg: "rgba(4, 42, 33, 0.85)",
      head: [255, 111, 174],
      trail: [182, 242, 58],
      gold: [255, 255, 255]
    },
    constellation: {
      ownHalo: "rgba(255,111,174,VAR)",
      peerCube: "rgba(182,242,58,VAR)",
      peerHighlight: "rgba(255,255,255,VAR)",
      connect: "rgba(182,242,58,VAR)",
      connectHi: "rgba(255,111,174,VAR)"
    },
    globe: {
      ocean: "rgb(2, 31, 24)",
      land: "rgb(182, 242, 58)",
      coastline: "rgb(65, 105, 36)",
      landDeep: "rgba(155,29,90,0.30)",
      polar: "rgb(255, 253, 247)",
      cities: "rgb(255, 111, 174)"
    },
    constellationCube: {
      own: {
        top: [255, 255, 255],
        left: [255, 111, 174],
        right: [155, 29, 90],
        deep: [78, 14, 45]
      },
      peer: {
        top: [255, 179, 71],
        left: [182, 242, 58],
        right: [136, 182, 44],
        deep: [73, 97, 23]
      },
      flash: {
        ringRgb: [255, 111, 174],
        sparkInnerRgb: [255, 255, 255],
        idleRingRgb: [71, 82, 97]
      }
    },
    holiday: {
      decor: "tropical",
      colors: ["#FF4F9A", "#FF6FAE", "#FF8C42", "#FFD447"],
      emoji: "🌺",
      blocks: ["#B6F23A", "#FF6FAE"]
    }
  },
  fireflies: {
    id: "fireflies",
    label: "Summer Nights",
    description: "Night blue, firefly glow and twilight violet",
    css: {
      "--bg-void": "#040914",
      "--bg-deep": "#070f1e",
      "--bg-surface": "#0b162a",
      "--bg-raised": "#101e37",
      "--bg-elevated": "#162845",
      "--amber": "#E9FF70",
      "--amber-hot": "#FFFFFF",
      "--amber-dim": "#6B7A00",
      "--btc-orange": "#8C6CFF",
      "--btc-orange-glow": "rgba(140,108,255,0.45)",
      "--cyan": "#8FE3FF",
      "--red": "#FF8A8A",
      "--green": "#7CF0B5"
    },
    bg: {
      bgBase: [0.016, 0.035, 0.078],
      blockBase: [0.104, 0.127, 0.265],
      blockPulse: [0.275, 0.212, 0.5],
      blockBevel: [0.136, 0.164, 0.333],
      topRadial: [0.072, 0.106, 0.134],
      alt: {
        base: [0.081, 0.089, 0.039],
        pulse: [0.457, 0.5, 0.22],
        bevel: [0.289, 0.317, 0.139],
        share: 0.3
      }
    },
    lightning: {
      core: [1.0, 1.0, 0.95],
      glow: [0.914, 1.0, 0.439],
      bloom: [0.549, 0.424, 1.0]
    },
    nonce: {
      bg: [0.016, 0.035, 0.078],
      dim: [0.043, 0.086, 0.165],
      mid: [0.914, 1.0, 0.439],
      dark: [0.42, 0.478, 0.0],
      light: [0.948, 1.0, 0.664],
      alt: {
        dim: [0.093, 0.072, 0.17],
        mid: [0.549, 0.424, 1.0],
        dark: [0.247, 0.191, 0.45],
        light: [0.729, 0.654, 1.0],
        share: 0.5
      }
    },
    ticker: {
      bg: "rgba(7, 15, 30, 0.85)",
      head: [233, 255, 112],
      trail: [140, 108, 255],
      gold: [255, 255, 255]
    },
    constellation: {
      ownHalo: "rgba(233,255,112,VAR)",
      peerCube: "rgba(140,108,255,VAR)",
      peerHighlight: "rgba(255,255,255,VAR)",
      connect: "rgba(140,108,255,VAR)",
      connectHi: "rgba(233,255,112,VAR)"
    },
    globe: {
      ocean: "rgb(4, 9, 20)",
      land: "rgb(140, 108, 255)",
      coastline: "rgb(52, 44, 102)",
      landDeep: "rgba(107,122,0,0.30)",
      polar: "rgb(247, 251, 255)",
      cities: "rgb(233, 255, 112)"
    },
    constellationCube: {
      own: {
        top: [255, 255, 255],
        left: [233, 255, 112],
        right: [107, 122, 0],
        deep: [54, 61, 0]
      },
      peer: {
        top: [143, 227, 255],
        left: [140, 108, 255],
        right: [105, 81, 191],
        deep: [56, 43, 102]
      },
      flash: {
        ringRgb: [233, 255, 112],
        sparkInnerRgb: [255, 255, 255],
        idleRingRgb: [71, 82, 97]
      }
    },
    holiday: {
      decor: "fireflies",
      colors: ["#E9FF70", "#C6FF4D", "#FFF2A0"],
      emoji: "✨",
      blocks: ["#8C6CFF", "#E9FF70"]
    }
  },
};
