# Kraken screen

A custom web integration for the NZXT Kraken Elite LCD. There are two versions:

| Version | Address for NZXT CAM | What it needs |
| --- | --- | --- |
| **Web gauges** (this repository) | <https://fxology.github.io/NZXT-Kraken-Servitor/> | Only NZXT CAM |
| **Desktop servitor** (newer, a test version) | `http://localhost:47800/` | The Servitor app for Windows, running on the same PC. The app is not in this repository. |

## Web gauges

A servitor skull watches over three glass capsules that fill with your liquid, GPU and CPU
temperature. The liquid glows green, turns yellow when warm and red when hot. When something
overheats, the eyes turn red too.

The standard animation is the **3D gauge**, a real 3D model. Its eyes look around and blink,
and the view drifts a little. In the settings you can change:

- the look: five themes, three layouts, the order of the tubes and the style of the numbers
- every color: the liquid when cool, warm and hot, the eyes, lamps, skull, metals and numbers
- the temperatures where the colors change and overheating starts, for each tube
- each state (calm, busy, overheating, no data): its colors, how much the eyes move, how the
  lights pulse, and how fast the liquid and the view move

There is also the **Skull gauge**, made from one picture. When things run hot, its pipes
glow and the skull vents steam. When the PC is idle, it falls asleep.

![The skull gauge: idle, gaming and overheating](preview.png)

And there is the **Servo skull**: it hovers in front of a rusted steel wall, projects the
temperatures as a hologram, and panics when something overheats. Pick it in the settings.

Simpler animations (Corona, Coolant and Vortex) are in the settings too, with your own
picture, GIF or logo behind the numbers if you want one.

## Desktop servitor

A servo skull that flies over your screens, scans windows and visits the cooler to check the
temperatures. When something gets too hot, he turns red and hurries to the cooler.

- **On the cooler:** three displays in a row for CPU, liquid and GPU. The liquid runs up through
  a glass pipe in the middle: teal is fine, yellow is warm, red is too hot.
- **Settings:** the skull on the cooler follows the settings of the desktop app: eyes, shutters,
  flames, wires, size, speed, sway, light, shadow, motion blur and pictures per second. He grows
  to 145 % at most there, so he never covers the numbers.
- **Temperatures** come from the cooler page, so the app only notices real heat while NZXT CAM
  shows that page.

## Put it on the cooler

1. In NZXT CAM, open **Lighting** and select the Kraken.
2. Set **Mode** to **Web Integration**, then choose **Edit** on the custom mode.
3. Paste the address of the version you want (see the table at the top) and click the arrow.
   For the desktop servitor, start the app first.
4. Web gauges: change the settings in the window CAM opens. Desktop servitor: change them in the
   app, with a double-click on the skull next to the clock. The cooler updates as you go.

Live stats need CAM 4.50.0 or newer. After an update of the desktop app, restart CAM so the
cooler loads the new page.

### Looks choppy?

In the desktop app, open *Cooler and alarm* in the settings. It shows how many pictures a second
the page really draws inside CAM, and its longest pause. Look while he is on the cooler: when he
is away, about 30 is normal.

- **High number, short pause:** the page is fine. The rest happens between CAM and the cooler.
- **Low number or long pauses:** the page itself is too slow. Try *Fog* and *Glass* at 0.

## Change it

There is nothing to build. Edit the files and reload. This covers the web gauges only.

| File | What it does |
| --- | --- |
| `effects.js` | The animations (one GLSL shader). The top comment explains how to add your own. |
| `app.js` | Settings, live data from CAM, picture storage |
| `style.css` | The look of the screen and the settings window |
| `index.html` | The page and the settings form |
| `reactor.js` | Reactor, the 3D scene (three.js). Still a draft. |
| `concept/` | Planning: bigger layouts with image requests, and the old reactor blockout |
| `gauge/` | The skull screen: engine (`gauge.js`), picture layers, the script that cuts them, and a test page with a PC simulator |
| `gauge/digits.js` | The numbers: a digital clock with blade-shaped segments |
| `gauge/look.js` | Everything you can change about the 3D gauge: standard values, themes and the settings form |
| `gauge/live3d.js` | The 3D gauge as it runs on the cooler: light, camera, eyes, states and live numbers |
| `gauge/gauge3d.js` | The 3D model of the gauge. `gauge3d.html` is its test page. Add any setting to its address to try it, like `?layout=C`. |
| `gauge/servo3d.js` | The servo skull: a 3D skull that hovers in front of a rusted steel wall and projects the temperatures as a hologram. `servo3d.html` is its test page. |
| `gauge/ring3d.js` | The ring: a servitor skull bolted into a round brass frame, with CPU left, GPU right and liquid at the bottom as curved glass tubes. `ring3d.html` is its test page. Not on the cooler yet. |
| `gauge/npc.html` | Greybox test, not on the cooler: a little servo skull that lives among the gauges, a ring of liquid tubes or three cylinders (`?place=cylinders`). `npc.js` is how it behaves, `npcplaces.js` where it can go, `npcgauges.js` the gauges, and `npc3d.js` draws it all. |
| `gauge/skull3d.js`, `gauge/parts3d.js` | The 3D skull, and the metal, rust and colours it shares with the other 3D test |
| `gauge/skull3d.html` | The 3D skull on its own |
| `vendor/three/` | three.js 0.180.0, MIT license |

To try it on your own computer, run `python -m http.server` in this folder and open
<http://localhost:8000>. Add `?kraken=1` to the address to see the cooler's view.

Your picture and settings stay in CAM on your PC. Nothing is uploaded.

The Saira font is included under the SIL Open Font License (`fonts/LICENSE.txt`).

Unofficial fan project, not affiliated with NZXT or Games Workshop.
