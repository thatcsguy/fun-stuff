# Missions: content and rules

All numbers can be tuned.

Files, one entry per line, fields separated by `|`, `#` starts a comment:

- `guests.txt`: each guest's loved gift, two liked gifts, personal favorite, a line for a success and a line for a failure
- `traits.txt`: the 20 five-star traits
- `missions.txt`: the nine missions
- `gifts.txt`: the eight gift types

## Sending a crew

- Missions open once the player owns 3 guests. Three guests go, at most one of them a five-star. One crew is out at a time.
- A mission takes 30 minutes of real time, and keeps going while the game is closed. Save the end time.
- Guests who are out leave the hall, and can't be invited or go on a date. If the invited guest is sent, someone else takes their place.
- Each poster wants three suits. Suits can repeat, as in two Hearts and a Club. Each guest fills at most one wanted suit.
- Chance = base + 15 per filled suit + other bonuses, never above 95%.
- Each poster gets a hidden roll from 1 to 100 when it appears, and it's saved. The mission succeeds if the chance is at least the roll. Changing the crew can't re-roll it.
- Suit names: H Charm, S Nerve, D Craft, C Cunning.

## The board

- Three posters, drawn by weight, no duplicates. A poster is replaced once its mission is claimed, whether it succeeded or failed. All ordinary posters refresh once a day.
- Steal the Moon takes one of the slots about every other day, and stays until it's tried.
- The Invitation appears about every five days as a fourth poster, and stays until it succeeds, with a new roll after each failure. It picks someone the player hasn't met: 90% a four-star, 10% a five-star, or whichever kind is left. Show a dark silhouette only, with a gold outline for a five-star, and no name. Success gives a key that opens that guest's door with their normal arrival. It must not change `pity4` or `pity5`. If the player meets that guest another way first, pick someone else. Once all 100 are met it stops appearing.
- Gift Shop After Dark shows which two gift types it will bring back.

## Claiming

- Show one crew member's line from `guests.txt`: a random crew member, success or failure line to match.
- Rest starts at the claim: 2 hours, or 30 minutes while the player owns fewer than 15 guests. Resting guests can still be invited and go on dates.
- On failure, one random crew member is caught for 8 hours, or one key bails them out into normal rest. Nobody is caught while the player owns fewer than 15 guests.
- "Until tomorrow" always means 8 hours.

## Reward kinds

- `keys`, `dust` (gold, 100 to a key), `fizz`: added as usual.
- `gift:n`: n random gift types.
- `crewlove:n`: each crew member gains n% of their affection bar. This doesn't count toward the gift limit.
- `favorite:1`: the personal favorite of a random guest the player has met and hasn't given theirs to. If there is nobody left, give two ordinary gifts.
- `guest:1`: the Invitation's key.

## Trait rules that apply to several

- Pay changes apply to amounts, and halves round down with a minimum of 1. Extra pay adds up, not multiplies: two doubles make triple.
- Half of a `favorite` is one ordinary gift. Double is the favorite plus two ordinary gifts.
- The Invitation's key can't be halved, grown, swapped or insured. Traits that change pay sit out, and the crew screen says so. Traits that change odds or rest still work.
- Nothing can guarantee Steal the Moon. Haruto's fold and Ophelia's insurance are unavailable on it, and the crew screen says so.

## Each trait

- **seraphine:** 55% to double the haul, 45% to lose it. One try.
- **haru:** the choice comes before the result is shown. Folding pays half and nobody is caught.
- **azrael:** the haul grows by 20% of its original size each day, up to double after 5 days. Collect at any time. Only one haul on the tab at once.
- **silas:** double the haul, and the next mission claimed pays nothing. Not offered while that debt is open.
- **ophelia:** pays in full, both crewmates are out for 8 hours with no bail, and nobody else is caught.
- **valkyra:** a fresh roll at the same chance. Win and it pays in full. Lose and all three are out for 8 hours with no bail.
- **nyx:** three face-down cards, one each of half, normal and triple. Turn all three over afterwards.
- **corvin:** three suspects, one of them random. Right pays half and nobody is caught.
- **solenne:** pays the first haul, then the same crew leaves at once on the same mission with a new roll, for 1.5 times the haul. No second encore.
- **marisol:** each song adds 40% of the original haul, with a 20% chance of losing everything. Stop at any time, five songs at most.
- **dante:** replaces the haul with that of a random other mission. Never the Moon or the Invitation. No going back.
- **minase:** crown one crewmate. The next mission they go on pays double if it succeeds, and the crown is used up either way. One crown at a time.
- **idris:** while he's in the crew, show the poster's hidden roll next to the chance.
- **kirill:** the saved roll plus two fresh ones. Two of three must succeed.
- **yuelan:** fills any one wanted suit that nobody else fills.
- **aurelian:** a fourth slot for a four-star. They can fill a wanted suit. If all three are already filled, they add 10 points.
- **zephyr:** everyone in the crew, Zephyr included, has the same suit.
- **leontine:** the destination is drawn when they return, never the Moon or the Invitation. Use that mission's base chance with the suits already filled. The original poster is used up.
- **thaddeus:** clears rest for everyone except his own crew. Caught guests stay caught.
- **isolde:** the poster stays with a new roll and +25 points. It can only be frozen once. Nobody is caught.

## Gifts

- Loved fills 15% of the affection bar, liked 7%, anything else 3%, a guest's own personal favorite 25%.
- Gifts can fill at most half of a guest's bar in total. Save how much came from gifts. At the limit, or when the bar is full and the date isn't done, don't accept the gift.
- The guest book remembers each reaction once it has been tried. Before that, the guest's `likes` are the only clue.
- After their date, any gift gives the guest +10 points on their next mission. It doesn't stack.
- Unused personal favorites stay in the bag with the guest's name on them.
