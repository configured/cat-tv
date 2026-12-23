# Cat TV

**[Play it in your browser](https://configured.github.io/cat-tv/)**

Or download the files and open `index.html` in a browser. There is nothing to install or build. The title font loads from Google Fonts. Offline, the game uses a system font.

## Choose how to play

| Mode | Duration | Starting settings |
|---|---|---|
| Paw Play | 2, 5 or 10 minutes, initially 5 | One or two targets, quiet ambience, paw contacts and adaptive play enabled |
| Cat TV | 10, 20 or 40 minutes, initially 10 | Full scenes, ambient sound and optional music, paw contacts initially off |

Switching modes restores the mode’s paw, adaptive and music defaults. You can change them before or during play. The game remembers each mode’s duration when browser storage is available.

Pick a single scene from the dropdown or select a pool using the thumbnails. The game shuffles that pool and changes scenes roughly every three minutes. The twelve scenes are barn mice, garden birds, fish pond, moths at dusk, string toy, plain mouse, under a quilt, mouse holes, feather wand, scurrying bug, rustling leaves and rolling ball. Plain mouse has a flat straw background and only prey sounds.

- Press **Start** to play. Hold a corner for two seconds or press **Esc** for controls. Switching tabs pauses the session. Both early and timed endings show a reminder to offer a real catch.
- **Paw contacts** respond to taps, swipes and stationary touches. A near miss on release can scare prey away. Each contact can catch once. Catches alternate between disappearing with a short rest and escaping to cover.
- **Guide prey** lets a person steer the first target with the arrow keys or mouse movement. Release the keys or stop moving the mouse to return to automatic movement. A touchscreen can still register paw contacts.
- **Prey speed** ranges from 50% to 150%. **Prey size** ranges from 70% to 140%. The session timer follows elapsed playing time independently of animation speed.
- **Adaptive play** adjusts pace after three consecutive catches or misses, within 65–130% of the selected speed. Successful streaks also increase sudden turns for some animals. Five contacts in 1.5 seconds trigger a three-second slowdown. Watching without touching leaves difficulty unchanged.

Keep the volume low, secure the screen so it can't tip, stay nearby, and finish with a toy or treat the cat can really catch. Put real string away after play to prevent swallowing.

## Try a short playtest

1. Choose a profile under **Play history & preferences** and enable **Save sessions locally** if you want a record. The ten profiles hold up to 30 sessions each. History is off by default. Clearing a profile removes its saved sessions. Browser storage may be unavailable or temporary for local files.
2. Try one scene for two minutes. Vary the order across days, keeping size, speed and sound similar. Let the cat leave at any time. Stop if your cat appears agitated or repeatedly searches behind the screen.
3. At the end, note the first look, watching time, voluntary return and behaviour. The game records registered contacts, catches, time per scene and time to the first completed contact. Touchscreens can miss paw strikes or register human touches. The game uses no camera or microphone.
4. Compare observations across several sessions. With history, paw contacts and adaptive play enabled, a frequently touched scene with at least three contacts gets an extra chance to open the next session. Ranking uses contacts divided by seconds played plus a 60-second allowance for small samples. Only selected scenes qualify. Touch counts alone cannot measure enjoyment.

The time presets and difficulty thresholds are design choices. [Cats Protection](https://www.cats.org.uk/help-and-advice/cat-behaviour/cats-and-play) discusses short play sessions. A [2025 cat café study](https://ilyena.com/wp-content/uploads/2025/09/catpaynehirskyjdouglaskleinberger2025.pdf) observed both taps and swipes during preliminary testing.

## Why it is designed this way

| Finding | What we did |
|---|---|
| Shelter cats looked at footage of prey and other cats in 14.4 of 108 checks, moving snooker balls in 6.2, people in 3.5 and a blank screen in 2.2 [1] | Small prey is always the subject, with some quick, straight runs |
| Looking dropped from 3.36 checks in the first hour to 1.49 in the second [1] | Short sessions, a new scene every few minutes, a real ending |
| The same authors warn that prey a cat can't touch may cause frustration; this is a concern, not a proven effect [1] | Prey can be caught, and sessions end calmly |
| Cats separate blues from yellows well, reds from greens poorly, and see less fine detail than we do [2] | Blue against yellow, strong light-dark contrast, large animals |
| 47 cats responded more to music made for them, using purring and suckling tempos and sliding notes, than to classical pieces [3][4] | Optional purr and slow sliding notes |
| Cats hear roughly 48 Hz to 85 kHz [5] | High rustles, squeaks and chirps, within what normal speakers can play |
| Play advice: toys should move like prey, in bursts and pauses, away from the cat [6] | Peek, creep, freeze, dash, hide |

### How sure are we?

- Only [1] was read in full. [3] and [4] are news reports of the music study. [2], [5] and [6] were seen as search summaries.
- The TV study played video **without sound**, so it says nothing about our sound design.
- Those cats looked at the screen about 6% of the time overall. Brief interest is normal, and cats differ.
- Purr speed, note choices and prey speeds are our own guesses, meant to be tuned.

**Try it with your cat:** play one scene at a time, note which one holds their gaze, then leave only the favourites ticked. Stop if your cat seems agitated or keeps searching behind the screen.

## Tuning

- `js/motion.js`, `KINDS`: speeds, pause lengths, and how often each animal creeps, dashes or hides
- `js/motion.js`, `ACTS`: what mice, birds and the string do at rest (sniff, sit up, groom, peck, ruffle, preen, twitch, wiggle) and how often
- `js/motion.js`, `GAIT`: how uneven each animal's movement is
- `js/motion.js`, `energyAt`: how lively a session is over time
- `js/play.js`, `Paws`, `Round`, `ranking` for contact handling, difficulty and scene preferences
- `js/audio.js`, `TUNE`: loudness of each layer, purr rate, melody notes
- `js/scenes.js`: habitats, colours, animal sizes and numbers

Motion, interaction and audio scheduling tests: `node --test test/*.test.js`

## Sources

1. [Ellis & Wells 2008, visual stimulation of shelter cats](https://gwern.net/doc/cat/psychology/2008-ellis.pdf)
2. [Vision in dogs and cats, dvm360](https://www.dvm360.com/view/vision-in-dogs-and-cats)
3. [Cat music study, UW-Madison news](https://news.wisc.edu/move-over-mozart-study-shows-cats-prefer-their-own-beat/)
4. [Cat music study, Phys.org](https://phys.org/news/2015-02-purring-tempo-cats-attention.amp)
5. [Hearing range of the domestic cat, Heffner & Heffner 1985](https://pubmed.ncbi.nlm.nih.gov/4066516/)
6. [Playing with your cat, Battersea](https://www.battersea.org.uk/pet-advice/cat-advice/playing-your-cat)

## Privacy

The public site uses Google Analytics, through Google Tag Manager, to measure visits and play: when a session starts and ends, its mode and length, which scenes play, and how many catches are made. Local copies and forks do not load it. Cat profiles, saved play history and observations stay in your browser.

## Licence

[MIT](LICENSE)
