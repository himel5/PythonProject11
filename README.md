# RTX Assault

**Desert Ops** is an original third-person tactical shooter set at a remote
desert outpost. The browser game uses a procedural 3D scene, a visible operator,
hostile patrols, cover, and mouse-aimed firing. It is an original setting and
does not use assets or maps from other games.

## Features

- Third-person 3D camera with a modeled operator and rifle
- Procedurally shaded desert terrain, outpost buildings, guard tower, and cover
- WASD movement, mouse look, and click-to-fire controls
- Hostile patrols, line-of-sight attacks, health, and mission progress
- Pause, victory, defeat, and redeploy states

## Play in a browser

Open [firstgame-three.vercel.app](https://firstgame-three.vercel.app/). No
installation is required. The game is designed for desktop browsers with WebGL.

## Run the Python desktop version

The original Python/Tkinter prototype remains available.

### Requirements

- Python 3.10 or newer
- Tkinter, included with most standard Python installations

```bash
python main.py
```

## Controls

| Input | Action |
| --- | --- |
| `W` / `S` | Move forward / backward |
| `A` / `D` | Strafe |
| Mouse | Look |
| Left click | Fire |
| `Esc` (browser) | Pause / resume |
| `R` | Redeploy after mission end |
| `Esc` (desktop) | Quit |

## How to Play

Move through the compound, use cover, and eliminate the hostile patrol before
your operator's health is depleted.

## Technology

- Three.js and procedural geometry
- Vite static build
- Python and Tkinter Canvas (desktop prototype)

## License

This project is available for learning and demonstration purposes.
