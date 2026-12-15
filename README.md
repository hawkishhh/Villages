# Villages

A browser version of the card game *Villages*, designed by Jaron Frost and published by
[Fridgecrisis Games](https://fridgecrisis.com/games/villages/). Play against 1 to 4 bots, each with its own difficulty.
This is an unofficial fan project. The card art and card wording here are original.

Bot speed (Quick, Steady or Human) can be changed on the start screen or during play. The timings are in `PACE` at the top of `js/ui.js`.
Animations turn off if the device is set to reduce motion.

## Put it on GitHub Pages

1. Create a repository and upload everything in this folder, with `index.html` at the top level.
2. Open **Settings > Pages**, choose **Deploy from a branch**, pick `main` and `/ (root)`, and save.
3. The site appears at `https://<your-name>.github.io/<repository>/` after a minute or so.

There is nothing to build or install. To play locally, open `index.html` in a browser.

## Files

| File | What it holds |
|---|---|
| `js/cards.js` | Every card: colors, power, gold, text and counts |
| `js/engine.js` | The rules, with no interface code. `RULES` at the top holds hand size, target score and so on |
| `js/ai.js` | The bots. They never look at hidden cards |
| `js/icons.js` | Card art |
| `js/ui.js`, `css/style.css` | The interface |
| `fonts/` | Bitter and Fira Sans, both under the SIL Open Font License |

The whole game state is plain JSON and every move goes through one function, `V.act(state, player, move)`,
so online play can later send moves between players without rewriting the rules.

## Rulings to check

These were not settled by the sources used, so they are easy to change:

- Golem is green and blue, and Hero is yellow and green (`cards.js`, `colors`). Swapping blue and yellow between them is the other possibility.
- Two Kings in one village multiply its gold by 4 (`engine.js`, `RULES.kingsStack`).
- The Tower reveals only units hired to attack the village it stands in.
- High Score goes to the leader and Low Score to last place after each round. Nobody holds a card that is tied, or in round 1.
- If the last guest at an Inn turns a village into a color its owner already has, the two villages merge.
