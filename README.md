# Kraken screen

A custom web integration for the NZXT Kraken Elite LCD. It shows live PC stats over
an animation that changes color and speeds up as the PC heats up, with your own
picture, GIF or logo if you want one.

![Corona, Coolant and Vortex](preview.png)

## Put it on the cooler

1. In NZXT CAM, open **Lighting** and select the Kraken.
2. Set **Mode** to **Web Integration**, then choose **Edit** on the custom mode.
3. Paste the page's web address and click the arrow.
4. Change the settings in the window CAM opens. The cooler updates as you go.

Live stats need CAM 4.50.0 or newer.

## Change it

There is nothing to build. Edit the files and reload.

| File | What it does |
| --- | --- |
| `effects.js` | The animations (one GLSL shader). The top comment explains how to add your own. |
| `app.js` | Settings, live data from CAM, picture storage |
| `style.css` | The look of the screen and the settings window |
| `index.html` | The page and the settings form |
| `reactor.js` | Reactor, the 3D scene (three.js). Still a draft. |
| `concept/` | Reactor planning: greybox blockout and image requests |
| `gauge/` | Skull gauge, the new design: test page, engine (`gauge.js`), picture layers, and the script that cuts them |
| `vendor/three/` | three.js 0.180.0, MIT license |

To try it on your own computer, run `python -m http.server` in this folder and open
<http://localhost:8000>. Add `?kraken=1` to the address to see the cooler's view.

Your picture and settings stay in CAM on your PC. Nothing is uploaded.

The Saira font is included under the SIL Open Font License (`fonts/LICENSE.txt`).

Unofficial fan project, not affiliated with NZXT or Games Workshop.
