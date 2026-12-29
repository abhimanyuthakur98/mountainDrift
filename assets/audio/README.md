# Mountain Drift radio

The two English commentary voices use ElevenLabs Eleven v4. **Dublin Grit** (`8HqWeGHxemL3oTtnmuF7`) opens the descent and calls the big moments. **Connor** (`xtw8E1CXDMtNKx4sgP7u`) adds technical observations, close calls and dry humour. The opening calls follow each course. Fuji Ridge has two opening calls about the bridge and the first corner. Mount Haruna opens with a challenge to link five hairpins. Both courses use the location-neutral midpoint and finish clips. The race footage was a reference for timing and inflection only.

The 52 recorded calls use individual tempo adjustments, speech EQ, compression, short reflections and a target loudness of −16 LUFS. Audio plays from the game files without a synthesis service. **Preview voice** cycles through six clips from both commentators.

## How the calls work

[Commentary logic](../../src/commentary.js) uses race time and the car's motion. A streak builds at 0.85, 1.8, 3.2 and 5.5 seconds of sliding. Reaching ×4 or ×5 also qualifies for the two biggest calls. A near miss needs a close approach followed by clearance. Actual rail contact takes priority over praise.

A lost chain, repeated contact, a failed handbrake switch and a slide that slows to a stop get different reactions. An ordinary bank or a steering correction alone won't trigger a roast. A good slide after a hit can get a comeback call. The finish depends on the number of rail contacts.

## Cue sheet

| Clip | Voice | Script and direction | ElevenLabs generation |
| --- | --- | --- | --- |
| [haruna](voice/haruna.mp3) | Dublin Grit | [excited live commentary] And we're away on Mount Haruna! [quickly] Twenty-seven corners, five hairpins back to back. [challenging] How long can you hold that slide? | `k5Bj2UHocF6CNfuhpCs3` |
| [fuji1](voice/fuji1.mp3) | Dublin Grit | [excited live commentary] We’re away on Fuji Ridge! [quickly] Across the bridge, and it’s a long, long left on the way out! | `oawT2kpV44AkfFiJ6wSd` |
| [fuji2](voice/fuji2.mp3) | Dublin Grit | [building excitement] Sixteen bends down Fuji Ridge! [challenging] Can you link those first three? Come on, show me! | `Q51aZbsaD5R425mFNZKi` |
| [start1](voice/start1.mp3) | Dublin Grit | [brisk live commentary] And away we go, top of Hakone Pass, and look how quickly that first right comes up on you! | `oNUl2SKFLhGfoNZOGfYp` |
| [start2](voice/start2.mp3) | Dublin Grit | [building excitement] Now this is what I want to see. Hakone Pass, 22 corners. [quickly] How many can you link together? | `tfhKRcudY74Us5guuX38` |
| [start3](voice/start3.mp3) | Dublin Grit | [anticipating] Here we go then. All the way down Hakone, and straight away you've got a decision to make. | `ykmSeKy5qKxc29ktUwDe` |
| [half1](voice/half1.mp3) | Connor | [fast commentary] Halfway down now, and have a look at the road ahead. Where do you get a breather? | `4DjqGLxF457sBAnO00Uj` |
| [half2](voice/half2.mp3) | Connor | [animated] Halfway through Hakone already! [quickly] It's the change of direction down here that catches you out. | `oJJfypQG3Pw3f7aLwdTs` |
| [half3](voice/half3.mp3) | Connor | [rapid commentary] Now this is where it gets interesting, half the run gone and a lot of points still out there. | `DdZSYZoN1t2Aw1keLoqv` |
| [finish1](voice/finish1.mp3) | Dublin Grit | [breathless] Out of the final corner, down to the line, and THAT is Hakone! | `7zkb9HfyDEu87UoayA9u` |
| [finish2](voice/finish2.mp3) | Dublin Grit | [excited] And over the line you go! [quickly] I'd love to have another look at that run. | `ndiDWJj7A6EzOuda6jXY` |
| [finish3](voice/finish3.mp3) | Dublin Grit | [building excitement] There's the finish line, there's the clock, [shouting] and there's your time down Hakone! | `Te7N20KxmE6qodpwgLgb` |
| [clean1](voice/clean1.mp3) | Dublin Grit | [quick excited commentary] All the way down the mountain, and you haven't put a mark on that car. [shouts] What a drive! | `DEDrFLr5p6otM0VFmCgd` |
| [clean2](voice/clean2.mp3) | Dublin Grit | [breathless] 22 corners, and you didn't touch the barrier ONCE. [excited] That is some going! | `0xsh0k8VVQIRjqE4gzgB` |
| [rough1](voice/rough1.mp3) | Connor | [relieved] You've made it! [dryly] We'll send a van back up for the rest of the car. | `U7n3McgFoQwFQQ5wbgAI` |
| [rough2](voice/rough2.mp3) | Connor | [animated] Across the line! [sarcastic] The body shop's just put the champagne on ice. | `wrItKmGsD5d2WDJqu88R` |
| [hold1](voice/hold1.mp3) | Connor | [quick commentary] In goes the nose, round comes the back of the car. | `vKA1Rrk7THQCRAssNovg` |
| [hold2](voice/hold2.mp3) | Connor | [animated] Now watch the angle building here. | `WYghXwJkOzOxgXVvEtbP` |
| [hold3](voice/hold3.mp3) | Connor | [anticipating] There's the initiation, can you carry that through? | `Yk0RahCvcVSOJ2XZ34Vu` |
| [link1](voice/link1.mp3) | Dublin Grit | [quick commentary] Still on angle here and still racking up the points! | `isQXI9MCrONq6CBWbOp9` |
| [link2](voice/link2.mp3) | Dublin Grit | [excited] Look at the length of this drift already! | `Yq3E5boib6rPaht65Hpw` |
| [link3](voice/link3.mp3) | Dublin Grit | [rapidly] Now you can see what that's doing to the score, it's climbing all the time! | `ZyFNZQJGQIkfZdmlaZh2` |
| [switch1](voice/switch1.mp3) | Dublin Grit | [rapid excited commentary] Picks it up, fires it back the other way and we're straight into the next one! | `swSckaW139LU5xd3bfhL` |
| [switch2](voice/switch2.mp3) | Dublin Grit | [surprised] Oh, the speed of that transition! [excited] Straight back on angle! | `Z7LWonsvNwPLrYC4qQSb` |
| [switch3](voice/switch3.mp3) | Dublin Grit | [breathless] Changes direction, never gives up the drift, that's beautifully done! | `kbIECN2XmlrmOI0DeGyP` |
| [wild1](voice/wild1.mp3) | Connor | [quickly] You'd expect the car to straighten up here, [incredulous] it just WON'T! | `WpwVCaUwxcC9eZNgDl3t` |
| [wild2](voice/wild2.mp3) | Connor | [breathless] Look at the front wheels, look where the car's actually going! | `eU1YdniqdEPLUkshe2W9` |
| [wild3](voice/wild3.mp3) | Connor | [rapid commentary] Still sideways, carrying the angle, [excited] and it's all one drift! | `BcAdGB7MO5AtWvkLDyQ6` |
| [legend1](voice/legend1.mp3) | Dublin Grit | [rapidly] Surely that's the end of it, surely it is, [shouting in disbelief] NO, YOU'VE HELD IT! | `bIz9gLLRSre9DtxSBXwh` |
| [legend2](voice/legend2.mp3) | Dublin Grit | [excited] I thought that was gone two seconds ago, [shouting] HOW are you still in this drift?! | `HCz7RhXFuvtbh3NYvhGq` |
| [legend3](voice/legend3.mp3) | Dublin Grit | [breathless] I can't get my head around this. [shouting] The car is STILL sideways! | `mABKJt7muWPQIiPfypkw` |
| [near1](voice/near1.mp3) | Connor | [gasps] OH! [rapidly] I thought the back of the car was in the barrier there! | `uKy26nnNFegTPquF3mgL` |
| [near2](voice/near2.mp3) | Connor | [shouts] Oh, wow! [breathless] How much room was there between the car and that rail? | `mMF3ZfXylTjMTodqS2E5` |
| [near3](voice/near3.mp3) | Connor | [startled] Oh, that is tight. [quickly] I don't think you'd get a hand in that gap! | `Noy8iIRWCTYPPJjZBQza` |
| [lost1](voice/lost1.mp3) | Dublin Grit | [shocked] Oh, you've binned it! [frustrated] All those points, straight into the guardrail! | `FBhrc4JATJ6RYxssOZS2` |
| [lost2](voice/lost2.mp3) | Dublin Grit | [devastated] That was the run, that was THE RUN! [dryly] And you've given the lot to the barrier. | `PA4W2RHrZML5qIfYnIrQ` |
| [lost3](voice/lost3.mp3) | Dublin Grit | [frustrated] Oh, the rail takes the lot! [mocking] You absolute muppet! | `BWn0H7AnZpddEgOyIpS8` |
| [rail1](voice/rail1.mp3) | Connor | [dryly] The idea is to get CLOSE to the wall, mate. | `kWhbvvs4VsoNkVmvs9Zm` |
| [rail2](voice/rail2.mp3) | Connor | [sarcastic] Lovely line. Straight into the steel. | `8Pw0OomBxlZ9XD7uHtHh` |
| [rail3](voice/rail3.mp3) | Connor | [incredulous] Who taught you to drift, a shopping trolley? | `lj1c305cc2V2qPaF2c3W` |
| [rail4](voice/rail4.mp3) | Connor | [mocking] Oh, using the barrier to steer. [dryly] Bold. | `386SQ2qTwJsYjqRGpSUd` |
| [again1](voice/again1.mp3) | Dublin Grit | [exasperated] Again?! [mocking] Are you trying to take that rail home with you? | `BbU8jihfuwBubfLUBZWL` |
| [again2](voice/again2.mp3) | Dublin Grit | [sarcastic] At this point the guardrail's doing most of the driving. | `L6xRw61UpKhiTdbYzk93` |
| [again3](voice/again3.mp3) | Dublin Grit | [incredulous] Another one! [dryly] It's the big grey bit you're meant to miss. | `1lgGDsdRVUv1MYeTuTqZ` |
| [stall1](voice/stall1.mp3) | Connor | [deadpan] Oh, lovely. We've turned a drift into a parking lesson. | `QUUSYoShO6PHJMCGAmrS` |
| [stall2](voice/stall2.mp3) | Connor | [mocking] Bit keen on that handbrake, aren't we? | `TNG0IIACgvdwHFk8GCgs` |
| [stall3](voice/stall3.mp3) | Connor | [sarcastic] That was going beautifully, right up until you ran out of speed. | `7WIMIroHC8WCTqBpmdsl` |
| [save1](voice/save1.mp3) | Dublin Grit | [surprised] Oh, fair play. [excited] Now THAT'S how you answer back! | `yLqCgFiwREabNcLABFJx` |
| [save2](voice/save2.mp3) | Dublin Grit | [impressed] That's some response after the clout you gave that barrier! | `7YHhCoey0g5wAz8FhOnS` |
| [miss1](voice/miss1.mp3) | Connor | [teasing] Went for the switch and got a lovely bit of straight line driving. | `PjdwWc8qDE2kGIG1ZxiH` |
| [miss2](voice/miss2.mp3) | Connor | [surprised] Where's the second half of that transition? [dryly] Still loading? | `xLsBCBxKxCx4VLOv09ER` |
| [miss3](voice/miss3.mp3) | Connor | [mocking] You set up the switch beautifully. [short pause] Forgot to do it. | `1afke2O1hBvOtRWPU2Gl` |

## Effects and music

The two effects use Eleven Sound Effects v3. The original instrumental **Redline** uses Eleven Music v2.5.

| Clip | Generation prompt | ElevenLabs generation |
| --- | --- | --- |
| [impact](sfx/impact.mp3) | Single hard car impact on steel highway guardrail. Immediate low punch, metallic crunch and brief scattering tinkle with a short scraped tail. Clean close motorsport game sound effect, no voices. | `haD3BZvJw1q6nJTPnprr` |
| [rush](sfx/rush.mp3) | Close screaming rubber tires on asphalt layered with a bright rising turbo whistle and quick fluttering pressure release. Aggressive drift pass by, crisp dynamic stereo arcade effect, no music. | `nI4IhXaadPkfFKh3xtBX` |
| [music](music/Redline.mp3) | Original instrumental drift phonk and Japanese street racing electronic beat, steady 120 BPM, 4/4, 28 bars. Full beat from the very first kick. Deep clean distorted 808 bass, gritty syncopated cowbell hooks, airy dark synth chords and tight snare, short stuttering hi hats. Smooth controlled dynamics, leave space for radio commentary. Repeating eight bar groove with subtle four bar variations. Maintain continuous uniform tempo and groove until the very last beat to loop back seamlessly. No intro, no breakdowns, no fade, no vocals, no engine sounds. | `rgSwOkAccbTX1QuuJ4sY` |
