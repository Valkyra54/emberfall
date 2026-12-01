# EMBERFALL

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/Valkyra54/emberfall/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/Valkyra54/emberfall/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

A top-down survival game in a pine forest. Night is coming, the dark itself
hunts you, and your campfire is your only wall.

Gather wood, stone, berries and fiber by day. Craft in order: stone axe →
campfire → torch → wooden palisade → signal beacon. At night, shadow wolves
circle the firelight, and darkness outside the light drains your health.
Survive 5 days, light the beacon, and get rescued.

## How to play

| Input | Action |
|---|---|
| WASD / arrows | Move (Shift to sprint) |
| Mouse click / E (hold) | Gather the nearest pine, rock, bush, grass — or catch a rabbit |
| 1 / 2 / 3 | Eat berry / raw meat / cooked meat |
| F | Cook meat at a lit campfire |
| C then 1–5 | Open the craft menu, craft a recipe |
| Q | Light / douse your torch |
| E near the beacon | Light the beacon (Day 5) |
| Esc | Pause |
| R | Restart after the end |

Meters: health, hunger, stamina. Hunger drains over about six minutes;
starving costs health. Sprinting and chopping cost stamina; resting near the
fire restores it twice as fast. Wolves never cross the campfire's light, and
a torch pushes them back a step.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

No build step, no network, no libraries: pure Canvas 2D and WebAudio,
synthesised in code. Screenshots are staged from the real game with
`?shot=cover|night|build|title&seed=7` — cover (day-1 chop), night (wolves
at the fire), build (day-3 camp), title. Each is a real render of the game's
own code, 1280×720.

## License

MIT — see [LICENSE](LICENSE).
