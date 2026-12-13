# Robot vacuum, hallway and tank icons (HMI 6.4.1)

Own icons in the icon fonts 1, 3 and 4 (`4.zi`, `5.zi`, `1.zi`) of the 6.4.1 HMIs (eu, us-l, us-p), usable
everywhere an icon name is accepted. Older TFTs show nothing for U+FD4A–U+FD55.

![robot vacuum, hallway and tank icons](robot-icons.png)

Columns: icon name, glyph, the glyph as rendered into the three icon fonts of the HMI (2× enlarged, white = opaque),
the svg path as admin and web panel draw it.

| Icon                  | Glyph         | Meaning                                                                                                 |
| --------------------- | ------------- | ------------------------------------------------------------------------------------------------------- |
| `robot-side-brush`    | U+FD4A        | side brush: hub with three curved bristle tufts                                                         |
| `robot-main-brush`    | U+FD4B        | main brush: roller with zigzag bristle line                                                             |
| `robot-sensor`        | U+FD4C        | robot from above with lidar turret and two radar waves                                                  |
| `robot-sensor-alert`  | U+FD4D        | sensor with exclamation mark (error / dirty)                                                            |
| `robot-sensor-remove` | U+FD4E        | sensor with a cross (off / missing)                                                                     |
| `robot-sensor-check`  | U+FD4F        | sensor with a check mark (ok / cleaned)                                                                 |
| `hallway`             | U+FD50        | long coat on a hanger centred under a short rail with wall brackets                                     |
| `tank-0` … `tank-100` | U+FD51–U+FD55 | liquid tank 0 / 25 / 50 / 75 / 100 % **full** (unlike `window-shutter-N`, which counts the closed part) |

Source: `script/custom-icons.json` (range U+FD40–U+FD7F); the paths were constructed geometrically on the 24×24
viewBox in MDI style (badges cut out of the robot ring with a clearance circle like `water-alert`). MDI 7.4.47 has
none of them.
