# Zoomies winter review · 19 December 2026

[Back to the playbook](playbook.md) · The race is fun. Prioritize mistakes that interrupt it over adding more to the menus.

## Implemented after the review

- **6 or 8?** The upper right of the 6 is more open on full cards. Leave partially exposed Stack numbers alone: their order is implied. Keep the same font and card size.
- **Penny vs Penny.** Picking Penny used to replace a suggested nickname. Now only her appearance changes. Named rivals and quest hosts stay named. Existing nicknames are preserved. Random bots now avoid occupied names as well as portraits. Named rivals keep their identities; A small You label beside the name distinguishes deliberate namesakes without covering dog faces. Keep names in regular weight.
- **Settings.** Keep Save visible and explicit. The 24 portraits fit in four columns on regular phones and six on short screens. With a very short window only the portraits should scroll. Installation instructions live below the rules in **?** on Home, hidden in standalone mode. The speaker controls audio, Music controls both tunes and supported browsers get a separate Vibration switch. Test on physical hardware; a browser spy can verify the call, not the feel.
- **Park League.** Home leads with Rivals; pairs take the top spot at 50 XP. Short landscape screens show rival scores beside Next pair and Rematch. The result XP strip opens Today. Daily Dash uses a single layout chosen on first entry each day. Start at 10s for 3 Stacks and 11s for 5 from level 3. Today shows the target and personal best until the goal is beaten. Retired outgoing friend challenges. See the [playtest log](playbook.md#playtest-log) before changing targets.

## Playtest feedback

The open 6 and independent vibration work well. Five-Stack Dash at 11s feels challenging but doable. Keep that target. Rivals is improved; give it more time. The original request for four more portraits grew to [two batches of neighbourhood dogs](playbook.md#neighbourhood-dogs). The four-column picker gives portraits more room. Hints and Auto-fill Stacks now share a row above Music and Vibration. No Home prompt for installation.

The big Bot and You tags covered the dogs, and synthetic bold made names hard to read. Try the quieter You label and watch a complete Dog Bowl finish: 9 seconds on the podium, 6 on three highlights, then back until tapped. Does that leave enough time to enjoy the winner? Check paw visibility at the slightly reduced opacity.

## Bonus dogs and races

**The Full Monty** is live in Rivals alongside pairs at 50 XP. Race all three at once. Blonde Monty favours Fetch, Black Monty favours the Dogpile, and Pom Monty speeds up on streaks. On the board, look for Blonde, Black and Pom. Best score and first-out win are separate from duel medals and the 15 pair records.

Wishlist: keep the neighbourhood feel rather than filling a breed checklist.

- **Nora & Cleo.** Nora's real-life best friend would make a fitting partner for a special pair race. Keep this separate from the existing 15 pairs so it doesn't change completion records.
- **Other local sightings.** Toto is our Border Collie. Save a spot on the wishlist for the occasional yellow Lab when a photo turns up; a blue merle Australian Shepherd can wait for a local regular.

For any later expansion, append sprite IDs in `shared/dogs.ts`, draw each portrait and its reaction frames in `tools/art.py`, update the offline shell and check small phones before adding another row. Keep names off the picker and give every appearance a distinct accessible label.

## Next ideas

See [the neighbourhood conversation](neighbourhood.md) for character sketches and the next experiments.

**Between hands, not a new race tune.** The finish transition stops the tracker and plays a win chime; results have no score. Try a short musical answer to the chime, a quiet menu variation under the between-hand tally and a distinct final podium ending. Start once per result, not on Ready updates or tab changes. Stop on Next round, mute or backgrounding. Keep the chime as an effect with Music off. Leave the [race composition](../music/README.md) to the owner.

**Don't slow progression yet.** `shared/progress.ts` gives one XP per center card, positive score again, five for first out and 15 per completed daily quest. A 20-card first-out with one quest gives 60 XP, enough for all pairs in one hand. Each rank opens a duel through Nora at 700 XP; skill patches are separate. Show pair wins, duel medals and the next patch more prominently than a full XP bar at Park legend. Record hands to 50 and 700 XP before revisiting the curve. Medium feels near the owner's limit; leave all speeds unchanged.

## Ottawa parks: gather references, not new screens

Pick one of Nora's favourite parks. Take a wide winter view, a portrait view and a detail of a recognizable landmark (trail bend, gate, treeline). Leave quiet space in the middle for the logo and buttons. Save the viewpoint to repeat in spring; older photos are useful for colour and shape. Avoid identifiable bystanders and private details.

Later, try one pixel-art winter/spring pair on Home using the existing wide/tall park and cloud layers (`tools/art.py`, `static/style.css`). Scope it to Home: the park is also used behind other screens. Keep the current green felt as the control. Only if variety still feels worthwhile, compare a subtle border or tint between matches, never busy scenery or movement behind cards. Drop it if any card color, hint or contested pile becomes harder to read.
