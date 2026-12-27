# Shadow of Chicago

An open-world 3D ninja parkour and sword-combat game set in downtown Chicago, built in JavaScript with Three.js and a lightweight Node.js server.

You run across a map built from real downtown Chicago street and building records—scaling skyscrapers, wall-running along facades, grappling onto rooftops and moving elevated `'L'` trains, fighting a masked gang called the Syndicate, and talking to pedestrians on the street.

---

## What's Inside

### Real Downtown Chicago
- **Built from real map data:** Streets, sidewalks, alleys, curbs, bridges, parks, the Chicago River, the Riverwalk, Lake Michigan, and elevated `'L'` tracks/stations are compiled from OpenStreetMap and City of Chicago building footprint records.
- **Landmarks:** Includes Willis Tower, Cloud Gate ("The Bean", with a live reflection probe), the Chicago Theatre sign and marquee, Calder's *Flamingo*, the *Chicago Picasso*, Pritzker Pavilion, Crown Fountain, Buckingham Fountain, Navy Pier (with its Ferris wheel), and the Columbia Yacht Club ship (*Abegweit*).
- **Living streets:** Signal-obeying traffic (sedans, hatchbacks, SUVs, pickups, vans, taxis, and buses), about 5,500 parked cars, elevated `'L'` trains stopping at platforms on both loops, and a procedural Web Audio soundscape (city rumble, rooftop wind, rain, thunder, footsteps, traffic horns, `'L'` trains, and sword clashes).
- **A mixed crowd:** Up to 150 active pedestrians at a time. Eight different characters in changing jackets and trousers make hundreds of looks, and they walk, run, and gesture (including phones with camera flashes when filming you in the dark).

### Parkour & Combat
- **Traversal:** Sprint, walk, jump, double-jump flip, wall-run, auto-vault/ledge-climb, glide (hold `Space` in the air), Shadow Dash (`C` or `Q`, which also dodges incoming hits), and Arkham-style grappling (`F` or right-click) onto ledges, rooftops, and moving `'L'` trains with a mid-zip **Grapnel Boost** (`Space`).
- **Combat:** Four-hit katana combo (`Kesagiri I`, `Gyaku-Kesagiri II`, `Senpu-Giri III`, `Kabuto-Wari IV`) plus aerial slash, shuriken throws (`E`), hitstop/screen-shake, and 18 patrolling Syndicate enemies across three types (*Syndicate Ronin*, *Shadow Enforcer*, and *Clan Captain*). If your health hits zero, you vanish in smoke and reappear in a safe spot.

### Live Chicago Weather, Sky & Seasons
- By default, the game starts in **Live Chicago** mode:
  - Pulls current downtown Chicago weather from [Open-Meteo](https://open-meteo.com/) (free, no API key needed; falls back to the last cached report in `localStorage` or a fair day if offline).
  - Calculates the real sun position, moon position/phase, and star rotation for Chicago's current time and coordinates.
  - Renders a physically scattered sky with three volumetric cloud layers, moving cloud shadows cast across the city, rain/snowfall particles, dynamic road wetness and snow accumulation, lightning and thunder, seasonal tree leaves (including bare winter trees with holiday fairy lights from mid-November to early January), and time-of-day crowd/traffic density.
- You can press `T` anytime to cycle presets: `LIVE CHICAGO`, `GOLDEN SUNSET`, `MIDNIGHT NEON`, `RAINY DUSK`, `CRISP NOON`, and `SNOW DAY`.

### Citizens with Optional AI Minds
- Every pedestrian gets a name, an age that fits their looks, a job, mood, goal, and personality quirk. They react to what they see you do (dropping off buildings, grappling, wall-running, drawing your sword, fighting the Syndicate, or bumping into them) with speech bubbles and gestures (staring, filming, waving, clapping, backing away, running, calling the police, or pointing).
- Press `G` next to someone to open a conversation panel and talk to them (or pick quick questions with `1–3`).
- **Works completely without an API key:** If no AI credentials are configured, the game uses its built-in lines and keyword-aware replies (`js/lines.js`).
- **Optional Claude Haiku 5.5 integration:** If you provide an Anthropic API key (or sign in with `ant auth login`), the local Node.js server (`server-minds.mjs`) uses `@anthropic-ai/sdk` to drive nearby pedestrian reactions, Syndicate combat tactics/barks, and free-form conversations—with a built-in daily spending cap (default **$0.50/day**). Your key stays on the local server and is never sent to the browser.

---

## How It Was Made

- **No bundler or frontend framework:** Plain ES modules loaded directly in the browser via an import map in `index.html`, using **Three.js 0.170.0** (WebGL2).
- **Custom rendering pipeline (`js/atmosphere.js`, `js/shade.js`, `js/corners.js`, `js/facade.js`, `js/sky.js`):**
  - Dual cascaded sun shadow maps (a sharp map following the player + a city-wide map redrawn only when the sun moves).
  - Precomputed 1-meter grids (`data/fields.bin.gz`) for curb/water/Riverwalk heights, grass/plaza/alley masks, wall distance, street-lamp lighting, and sky visibility.
  - Per-pixel procedural building facades (`js/facade.js`) with parallax shop interiors and signs (`js/materials.js`).
  - Half-resolution horizon-based screen-space ambient occlusion (`js/corners.js`, based on Jimenez et al. 2016) that selectively darkens indirect sky light without darkening direct sunlight, lamps, or lit windows.
  - Bounced light (`js/bounce.js`): a 3D grid of light over downtown (6 m cells, 10 height layers), filled by tracing rays through the real building heights on the GPU. Sunlit walls, the open sky, street lamps, and shop windows light up what faces them. It is recomputed in small slices whenever the sun or the weather changes.
  - Real reflections (`js/mirror.js`) of what is on screen in wet streets, puddles, and the river. They are traced once per frame at half resolution through a small depth pyramid and blurred with distance: sharp in puddles, long streaks on wet asphalt. City light probes take over where a ray leaves the screen.
  - Distance-dependent sun shadows (`js/shade.js`): crisp where an object touches the ground, soft at the edge of a tower's shadow.
  - Light in the air (`js/air.js`): sun beams between towers and through the `'L'` tracks, and glowing air around lamps in fog, rain, and snow. Headlights and brake lights light up the road (`js/beams.js`).
  - Local exposure (`js/tone.js`, exposure fusion after Mertens et al. 2007) that keeps detail in both sun and shade.
  - A full-resolution picture from fewer drawn pixels (`js/upscale.js`, a GLSL port of AMD FidelityFX Super Resolution 1.0, MIT license).
  - People and cars (`js/crowd.js`, `js/models.js`): every pose is precomputed and read from a texture, so a hundred pedestrians cost little more than one. The newer models keep their own textures at all five levels of detail, so nothing visibly changes as you walk up to them. One packed texture per model holds roughness, metal, and masks for clothes, car paint, and lamps, which lets the game recolor each copy cleanly.
  - Tile-amortized volumetric cloud sky panoramas (`js/sky.js`, atmospheric scattering after Hillaire 2020) blended in the direction of the wind.
  - Shaders compiled in parallel at startup (`js/main.js`), and a render scale that follows the GPU's own timer during play to hold 60 FPS (`js/pace.js`).
- **Asset & map build tools (`tools/`):**
  - `tools/build-city.mjs` turns `data/source/chicago-osm.json` (fetched with `data/source/chicago-osm.overpassql`) and `data/source/chicago-footprints.json` into `data/city.json`, `data/city.bin`, and `data/fields.bin.gz`.
  - `tools/build-models.mjs` uses headless Chrome to simplify the original `.glb` models in `assets/` into multi-LOD binaries and compressed textures in `assets/lod/`, and bakes pedestrian walk/idle/run/gesture animations into GPU lookup textures (`*_anim.bin`) so crowds draw in instanced batches. `tools/models/face.mjs` gives the generated female model a clean, newly painted face on the way. `tools/models/newer.mjs` converts the six people and four cars added in December 2026: it simplifies them without losing their textures, mends small flaws, and creates the masks for recoloring (see [Rebuilding the Models](#rebuilding-the-models)).
- **Local server (`server.mjs` & `server-minds.mjs`):** Serves static files on `127.0.0.1` and handles `/ai/status.json`, `/ai/crowd`, and `/ai/talk` (restricted to same-origin `localhost`/`127.0.0.1` POST requests).

---

## Requirements

- **Node.js 18 or newer** (required by `server.mjs` for built-in `fetch` and `AbortSignal.timeout`).
- A modern desktop browser with **WebGL2** support (Chrome, Edge, Firefox, etc.).
- *(Only needed if rebuilding 3D LODs via `tools/build-models.mjs`: **Node.js 22+** for built-in `WebSocket`, and **Google Chrome**.)*

---

## Installation & Running

1. **Clone the repository:**
   ```bash
   git clone https://github.com/numansuri/Shadow-of-Chicago.git
   cd Shadow-of-Chicago
   ```

2. **Install dependencies** (`three` and `@anthropic-ai/sdk`):
   ```bash
   npm install
   ```

3. **Start the game server:**
   ```bash
   npm start
   ```
   Then open **http://127.0.0.1:3000/** in your browser.

   - **Windows shortcut:** You can also double-click `play.cmd`, which runs `node server.mjs --open` (opens your browser automatically, or opens the existing tab if the server is already running).
   - If port `3000` is busy and `PORT` is not set, the server automatically tries ports `3001` through `3010`.

---

## Environment Variables

**None of these are required to play.** Out of the box, the game runs on port `3000`, pulls live Chicago weather from Open-Meteo (no key needed), and uses built-in pedestrian dialogue.

### Server
| Variable | Required? | Default | What it does |
| --- | --- | --- | --- |
| `PORT` | No | `3000` | Port for the local server (`127.0.0.1`). If unset and `3000` is taken, the server auto-increments up to `3010`. If set explicitly, it uses only that port. |

### Optional AI NPC Minds (`claude-haiku-5-5`)
| Variable | Required? | Default | What it does |
| --- | --- | --- | --- |
| `ANTHROPIC_API_KEY` | No | *(none)* | Anthropic Console API key used by `@anthropic-ai/sdk` for AI-driven pedestrian reactions, conversations, and Syndicate fighter tactics/barks. Alternatively, the SDK can use credentials saved by `ant auth login`. Never exposed to the browser. |
| `ANTHROPIC_BASE_URL` | No | Anthropic API | Only accepted if the hostname is `api.anthropic.com`, `127.0.0.1`, or `localhost`. If your shell points `ANTHROPIC_BASE_URL` at another host (e.g., from another tool), `server-minds.mjs` clears both `ANTHROPIC_BASE_URL` and `ANTHROPIC_API_KEY` so the game only talks directly to Anthropic. (`ANTHROPIC_AUTH_TOKEN` is also ignored by the server.) |
| `CHICAGO_AI_BUDGET` | No | `0.5` | Maximum daily spend in US dollars (e.g., `0.5` = $0.50/day). Once reached, AI requests stop until the next calendar day and the game falls back to built-in lines. |
| `CHICAGO_AI` | No | *(enabled if signed in)* | Set to `off` (`CHICAGO_AI=off`) to force built-in lines even when an API key or sign-in is present. |
| `CHICAGO_AI_LEDGER` | No | `./ai/spent.json` | File path where today's AI spend, call count, and token counts are saved so the daily budget persists across restarts. |

**Example (PowerShell) — running with an Anthropic API key and a $1/day cap:**
```powershell
$env:ANTHROPIC_API_KEY = "sk-ant-..."
$env:CHICAGO_AI_BUDGET = "1.00"
npm start
```

**Example (macOS / Linux):**
```bash
ANTHROPIC_API_KEY="sk-ant-..." CHICAGO_AI_BUDGET=1.00 npm start
```

### Optional Build Tool Variables
You do **not** need to run the build tools to play—the compiled city data (`data/`) and baked models (`assets/lod/`) are already included in the repository.

| Variable | Used by | Default | What it does |
| --- | --- | --- | --- |
| `CHROME` | `node tools/build-models.mjs` | Standard Chrome path for Windows/Linux/macOS | Path to the Google Chrome executable if installed in a custom location. |
| `WHY` | `node tools/build-city.mjs` | *(unset)* | Set to any non-empty value to log extra debug details about dropped or short road segments when rebuilding the city network. |

### Rebuilding the Models
Only needed if you change an original model.

| Command | What it rebuilds |
| --- | --- |
| `node tools/build-models.mjs` | Everything: vehicles, characters, and movements |
| `node tools/build-models.mjs newer` | The six people and four cars added in December 2026, plus the movements |
| `node tools/build-models.mjs crowd` | The two older pedestrians, plus the movements |

The originals of the newer models (`man_1_animated.glb`, `car_1_model.glb`, and so on, about 120 MB) are too large to keep in this repository. All three commands expect them in a folder named `new-models` next to the project folder. The game itself does not need them.

---

## Controls

| Input | Action |
| --- | --- |
| `W` `A` `S` `D` or Arrow Keys | Move |
| `Left Ctrl` or `Left Alt` | Walk slowly |
| `Shift` | Sprint / Wall-run along buildings |
| `Space` | Jump / Double-jump flip / Hold in midair to glide / Press during grapple for Grapnel Boost |
| `Mouse` (or click-drag) | Look around |
| `Scroll Wheel` | Adjust camera distance |
| `F` or `Right-Click` | Fire / release grapple hook (when a lock bracket is shown) |
| `Left-Click` | Katana combo / Aerial slash |
| `E` | Throw shuriken |
| `C` or `Q` | Shadow Dash (dodges attacks during dash) |
| `G` | Talk to the nearest pedestrian (`1–3` quick questions, `Enter` send, `Tab`/`Esc` leave) |
| `T` | Cycle time / weather preset |
| `R` | Toggle rain override |
| `Esc` or `Tab` | Pause / Resume (also has teleports to Willis Tower roof, Millennium Park, and Riverwalk, plus AI Minds toggle) |

### URL Parameters
- `?time=live` | `sunset` | `night` | `rain` | `noon` | `snow` — Start directly in a specific time/weather preset.
- `?autostart` — Skip the title screen and drop straight into play.

---

## Project Structure

```text
shadow-of-chicago/
├── index.html          # Page shell, HUD markup, and Three.js import map
├── css/style.css       # HUD, title/pause menus, speech bubbles, and talk panel
├── server.mjs          # Local HTTP server (127.0.0.1, auto port fallback, --open)
├── server-minds.mjs    # Optional Claude Haiku 5.5 backend with budget & rate limits
├── play.cmd            # Windows one-click launcher
├── ai/status.json      # Static fallback status file (ai/spent.json is gitignored)
├── js/
│   ├── main.js         # Boot sequence, loop, shader warm-up, GPU auto-scaling
│   ├── city.js         # City loader, district/street lookup, physics & grapple API
│   ├── world.js        # Collision, height/surface fields, raycasting, grapple search
│   ├── buildings.js    # Chunked Loop buildings, roofs, and shadow casters
│   ├── facade.js       # Per-pixel procedural building walls, windows, and interiors
│   ├── ground.js       # Roads, curbs, plazas, Riverwalk, bridges, water, markings
│   ├── rail.js         # Elevated 'L' structure, tracks, platforms, and station signs
│   ├── landmarks.js    # Cloud Gate, Chicago Theatre, Pritzker, fountains, Navy Pier
│   ├── props.js        # Lamps, signals, bus shelters, benches, hydrants, bridge trusses
│   ├── rooftops.js     # Rooftop HVAC units, fans, vents, water tanks, and masts
│   ├── trees.js        # Multi-LOD seasonal trees and winter holiday lights
│   ├── horizon.js      # Distant skyline surroundings and lake shore
│   ├── scatter.js      # Spatial-grid instanced LOD manager
│   ├── signals.js      # Shared traffic-light timing clock
│   ├── mesher.js       # Vertex-colored hard-surface geometry builder
│   ├── materials.js    # Poly Haven PBR texture loader and shop/interior atlases
│   ├── models.js       # Vehicle/character LOD loader, car paint and lights, parked cars
│   ├── crowd.js        # GPU-skinned instanced pedestrians, their outfits, and phones
│   ├── life.js         # Traffic simulation, pedestrian paths, and 'L' trains
│   ├── ninja.js        # Player movement, parkour, grapple, shurikens, and camera
│   ├── rig.js          # Foot-planted procedural IK rig shared by ninja and enemies
│   ├── sword.js        # Katana mesh, curved combo arcs, and weapon trails
│   ├── enemies.js      # Syndicate patrol routes, combat AI, and hit reactions
│   ├── atmosphere.js   # Renderer, HDRI presets, cascaded shadows, bloom, rain/snow
│   ├── shade.js        # Shared Three.js shader hooks (lighting, sun shadows, fog, snow, sky share)
│   ├── corners.js      # Half-res GTAO screen-space corner shadows, depth pyramid
│   ├── bounce.js       # Grid of bounced light, traced through the building heights
│   ├── mirror.js       # Screen-space reflections for wet streets, puddles, and the river
│   ├── air.js          # Sun beams and glowing air around lamps
│   ├── beams.js        # Headlight pools and brake-light glow on the road
│   ├── tone.js         # Local exposure (exposure fusion)
│   ├── upscale.js      # AMD FSR 1.0 upscaling and sharpening
│   ├── pace.js         # Render scale that holds 60 FPS
│   ├── weather.js      # Open-Meteo live Chicago feed and sun/moon/season math
│   ├── sky.js          # Physical atmospheric scattering and 3-layer volumetric clouds
│   ├── live.js         # Ties live Chicago clock & weather into sky, light, and streets
│   ├── minds.js        # Citizen/Syndicate memory, event watcher, and AI client
│   ├── lines.js        # Offline personas, street chatter, and keyword replies
│   ├── speech.js       # 3D-projected speech bubbles and conversation panel UI
│   ├── audio.js        # Procedural Web Audio API ambience and sound effects
│   └── hud.js          # Minimap, grapple lock, enemy bars, telemetry, and toasts
├── data/               # Compiled city geometry/fields + OSM/Chicago source files
├── assets/             # Source .glb models, baked LODs, Poly Haven materials & skies
└── tools/              # Offline builders for city data and model LODs/animations
```

---

## Credits & Data Sources

- **Map data:** © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) (ODbL)
- **Building records:** City of Chicago
- **Live weather data:** [Open-Meteo.com](https://open-meteo.com/) (CC BY 4.0)
- **3D models:** The ninja, pedestrians, and vehicles were generated with [Tripo](https://www.tripo3d.ai/)
- **Skies & PBR materials:** [Poly Haven](https://polyhaven.com/) (CC0)
- **Upscaling:** [AMD FidelityFX Super Resolution 1.0](https://github.com/GPUOpen-Effects/FidelityFX-FSR) (MIT)
