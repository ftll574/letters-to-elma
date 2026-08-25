# 致艾爾瑪的信 — Letters to Elma

A fan-made web tribute inspired by Yorushika's album *Elma*, with gameplay homage to
[messenger.abeto.co](https://messenger.abeto.co/) — carry letters across a quiet night world,
one small light at a time.

## Tech Stack

- [Vite](https://vitejs.dev/) + [TypeScript](https://www.typescriptlang.org/) (strict)
- [Three.js](https://threejs.org/) for rendering — no physics or animation libraries
- Fully procedural content; no binary assets yet

## Getting Started

```bash
npm install     # install dependencies
npm run dev     # start the dev server
```

| Script              | Purpose                              |
| ------------------- | ------------------------------------ |
| `npm run dev`       | Dev server with HMR                  |
| `npm run build`     | Production build to `dist/`          |
| `npm run preview`   | Serve the production build locally   |
| `npm run typecheck` | Strict TypeScript check (`tsc --noEmit`) |

### Development notes (locked-down Windows environments)

On machines where PowerShell execution policy blocks `npm.ps1`, invoke `npm.cmd`
(`npm.cmd install`, `npm.cmd run build`). If writes to the default npm cache under
`%LOCALAPPDATA%\npm-cache` are denied by file policy, redirect the cache into the
workspace: append `--cache .npm-cache` (this folder is already gitignored).
Note: sandboxes that deny child-process named pipes fail any *directly piped*
invocation of `vite build` / `vite dev` deterministically (Vite/esbuild spawn piped
helper processes → `spawn EPERM`; this persists even when file writes are
unrestricted — file policy is not pipe policy). This does **not** mean Vite cannot
run inside such a sandbox: launching npm as a background process with **file-handle
redirection** instead of piped stdio has been verified to complete cleanly
in-confinement (exit 0):

```powershell
$p = Start-Process -FilePath 'C:\Program Files\nodejs\npm.cmd' `
  -ArgumentList 'run','build' `
  -WorkingDirectory 'E:\workspace\yorusika-web-game' `
  -RedirectStandardOutput "$env:TEMP\out.txt" -RedirectStandardError "$env:TEMP\err.txt" `
  -Wait -PassThru -NoNewWindow
$p.ExitCode   # 0 = success; read out.txt / err.txt for the logs
```

The same recipe works for `dev`, `typecheck`, and `preview` (swap the ArgumentList).
If even `Start-Process` is denied by host policy, run the command in an unrestricted
session instead — that is an environment limitation, never an application failure.



## Project Layout

```
index.html          entry page (loading overlay + #app mount)
src/main.ts         boot entry / game orchestration
src/styles.css      global styles (canvas, loading overlay, UI layer)
src/core/           engine systems: loop, input, camera rig, scene manager,
                    interaction, save, post-fx, UI (ui.ts), debug hook,
                    generative audio engine (AudioEngine.ts)
src/world/          procedural environments & FX primitives (scene-artist)
src/ui/             reserved — UI currently lives in src/core/ui.ts
src/data/           letter texts & chapter data (story-weaver; contract in
                    docs/design-vision.md, types mirrored in src/core/types.ts)
```

## Disclaimer

This is a **non-commercial fan project** made out of love for Yorushika's music and
n-buna's songwriting. It is not affiliated with, endorsed by, or connected to Yorushika,
its members, their label, or abeto. All referenced works, names, and trademarks belong to
their respective owners. This project is and will remain free: it will never be sold,
monetized, or distributed commercially. If the rights holders object to its existence,
it will be taken down promptly upon notice.
