// VERDIGRIS: every word in the game. [speaker, line, direction?]
// The memories themselves are staged in memory.js.
// directions: cam:<shot>, fx:<name>, mood etc. are run by main.js before the line shows.
const I = 'ignatius', N = null;
export const PROLOGUE_CARDS = ['In the city of Verdigris nobody is born. People are made, and they are made for something.', 'You can tell what, by looking at their heads.', 'You haven’t got one yet.'];
// Orders: size S/M/L, bean ember/orchard/thicket/midnight, milk, water, ice, syr:[id,pumps], top:stencil
export const USUAL = {
  filament: { size: 'M', bean: 'ember' }, pressley: { size: 'S', bean: 'orchard' }, snap: { size: 'S', bean: 'midnight' }, bergamot: { size: 'M', bean: 'thicket' },
};
export const NIGHTS = [
  { // ------------------------------------------------------------ 1
    title: 'The First Night', guest: 'wick', teach: ['cup', 'bean', 'pull', 'serve'],
    open: [
      [I, 'Ah. It sits up.', 'cam:ignlow'],
      [I, 'Don’t feel for your face. There isn’t one. Heads come last here.'],
      [I, 'The woman who owns this café built you. Then she vanished.', 'cam:ignwide'],
      [I, 'Nobody remembers that night. Not even me.'],
      [I, 'I’m Ignatius. I make the coffee. You do the walking about.', 'cam:ignatius'],
      [I, 'Now look at the window. It’s midnight, and it’s stuck.', 'move:window'],
      [I, 'Every midnight the whole city stops for an hour. Everyone. Mid-step.'],
      [I, 'Unless they’ve had our coffee. So they come here, and they pay in minutes.', 'cam:ignside'],
      [I, 'And my boiler’s stone cold. You’re the one with hands.'],
    ],
    puzzle: 'valves',
    after: [
      [I, 'Oh, that’s better. I can feel my pipes.', 'cam:ignatius'],
      [I, 'Here’s Mr Filament. He’s easy. I’ll talk you through him.', 'cam:bar'],
    ],
    greet: [
      ['wick', 'Evening, miss.', 'cam:side look:lady'],
      [I, 'He says that to her every night. The lady in the window.', 'cam:greet'],
      [I, 'She never moves. She never orders. Leave her be.', 'cam:lady'],
      ['wick', 'You’re new! No head yet? They tried me as a kettle first.', 'cam:low'],
      ['wick', 'I had a coffee here, the night I can’t remember.', 'cam:over'],
      ['wick', 'Make me that same one. It might shake something loose.'],
    ],
    riddle: { who: 'wick', order: { size: 'L', bean: 'thicket' }, text: 'It tasted the way my ladder smells. Pine, and a bit of moss. And it was tall! Tallest thing you’ve got.', hints: ['Pine and moss. One of the four beans is a wood.', 'Tall means the goblet. The bean is Thicket. Nothing else in it.'] },
    memory: [
      ['wick', 'That was her! That was the night I lost!', 'cam:guest'],
      [I, 'Your coffee did that. It gave him the night back.', 'cam:ignside'],
      [I, 'I’ve lost it too. So has everyone who comes in here.'],
      ['wick', 'She was making something. The Thirteenth Cup. Ember goes in it.', 'cam:over'],
    ],
    clue: ['bean', 'Ember', '“Whatever remembers being on fire.”'],
  },
  { // ------------------------------------------------------------ 2
    title: 'The Second Night', guest: 'vox', teach: ['milk'],
    open: [
      [I, 'You came back. I’d have put money on the river.', 'cam:ignwide'],
      [I, 'He can’t be the only one who saw her that night.'],
      [I, 'Milk tonight. Put the jug to my steam, and keep it where it sings.', 'cam:ignside'],
      [I, 'And brace yourself. That’s a gramophone on the stairs.', 'cam:bar'],
      ['vox', 'Please, don’t applaud. I haven’t done anything yet.', 'cam:low'],
      ['vox', 'I’ve lost the middle of a song. I was singing it that night.', 'cam:over'],
      ['vox', 'Play it back to me on the cups, darling.', 'cam:two'],
    ],
    puzzle: 'song',
    after: [
      ['vox', 'There. That’s what I was singing when she walked in.', 'cam:side'],
      ['vox', 'When who walked in? …Come and find me later.'],
      [I, 'Doors.', 'cam:bar'],
    ],
    greet: [
      ['vox', 'Good evening, dear.', 'cam:greet'],
      ['vox', 'I’ve no idea why I do that. One simply does.', 'cam:side'],
      ['vox', 'Make me what I had that night. I’ll describe it beautifully.', 'cam:guest'],
    ],
    riddle: { who: 'vox', order: { size: 'M', bean: 'midnight', milk: 1 }, text: 'Something for a woman who has been up far too late, and doesn’t regret it. Softened, with something white. Not a large one. And not a small one. I am not small.', hints: ['Up far too late. Which of the beans is a night?', 'Midnight, in the middle size, with milk.'] },
    memory: [
      ['vox', 'What sort of present makes a woman cry?', 'cam:two'],
      [I, 'The expensive kind.'],
      ['vox', 'She’d run across the whole city with that jug. In one hour.', 'cam:side'],
      [I, 'Frothed milk. Put it in the book.', 'cam:ignatius'],
    ],
    clue: ['milk', 'Frothed milk', '“Until it can hold the note by itself.”'],
  },
  { // ------------------------------------------------------------ 3
    title: 'The Third Night', guest: 'fathom', teach: ['ice', 'water', 'syrup'],
    open: [
      [I, 'Something’s wrong with my plumbing. I dreamt about herring.', 'cam:ignatius'],
      ['fathom', 'That’d be me! Captain Fathom. Down here. In the helmet.', 'cam:guest'],
      ['fathom', 'Your water comes up through my harbour. I moved a few pipes.', 'cam:two'],
      [I, 'Did you put them back?'],
      ['fathom', 'I put them somewhere.'],
    ],
    puzzle: 'pipes',
    after: [
      [I, 'Water. Hot AND cold. I’m practically a hotel.', 'cam:ignwide'],
      [I, 'So tonight they’ll want ice, hot water or syrup. Count the pumps.'],
      [I, 'If a joint goes and I spray steam, grab it and hold on.', 'cam:bar'],
    ],
    greet: [
      ['fathom', 'Night, ma’am.', 'cam:greet'],
      ['fathom', 'Right! I’m dry. Which is serious, in my condition.', 'cam:low'],
      ['fathom', 'Same as I had that night, please. Whatever it was.'],
    ],
    riddle: { who: 'fathom', order: { size: 'L', bean: 'orchard', ice: 1, syr: ['amber', 1] }, text: 'Cold as the harbour floor. Fruit in it, for the scurvy. One squirt of the orange sap. And make it a big one. I swim in it. No milk! Can’t see where I’m going.', hints: ['Cold is ice. Fruit is Orchard. A big one is the goblet.', 'Goblet, Orchard, ice, and one pump of Amber.'] },
    memory: [
      ['fathom', 'I know that face.', 'cam:ladymatch'],
      ['fathom', 'I said goodnight to it when I came in.', 'cam:guest look:lady'],
      [I, 'Don’t be ridiculous. That’s only the lady in the—', 'cam:two'],
      [I, 'Oh.', 'cam:ignside'],
      ['fathom', 'It’s her. She’s been here all along.', 'cam:ladyhands'],
      [I, 'And I told everyone to leave her be.', 'cam:ignatius'],
    ],
    clue: ['ice', 'Ice', '“Stopped things start cold.”'],
  },
  { // ------------------------------------------------------------ 4
    title: 'The Fourth Night', guest: 'orrery', teach: ['top'],
    open: [
      ['orrery', 'You have a problem with your sky.', 'cam:window'],
      ['orrery', 'Professor Orrery. The stars run an hour late. Every single night.', 'cam:low'],
      ['orrery', 'An hour can’t vanish. Somebody is keeping it.'],
      [I, 'Don’t look at me. I’m full.', 'cam:two'],
      ['orrery', 'Help me line them up, and we’ll see where it goes.'],
    ],
    puzzle: 'orrery',
    after: [
      ['orrery', 'Here. The missing hour ends up here. In this room.', 'cam:high'],
      [I, 'That explains the damp.', 'cam:ignatius'],
      [I, 'They want pictures on their coffee now. Stop the stamp when it’s upright.'],
      [I, 'And they’ve started ordering by pointing at each other.', 'cam:bar'],
    ],
    greet: [
      ['orrery', 'Good evening, Ottoline.', 'cam:greet'],
      ['orrery', '…What did I just call her?', 'cam:side'],
      [I, 'Order something. Quickly. Before it goes.', 'cam:ignside'],
    ],
    riddle: { who: 'orrery', order: { size: 'S', bean: 'thicket', syr: ['hazel', 2], top: 'star' }, text: 'Small, as most true things are. Wood, because my telescope is made of it. Two measures of the nut. And on the top, put back what’s missing from the sky.', hints: ['Wood is Thicket. The nut is Hazel. What’s missing from the sky?', 'Small, Thicket, two pumps of Hazel, and a star on top.'] },
    memory: [
      [I, 'Ottoline. Ottoline Quill. This is her café.', 'cam:ignatius'],
      [I, 'She built you. She polished me on Sundays. And I forgot her.', 'cam:greet'],
      ['orrery', 'She wanted to mend the Tower. With her own hour.', 'cam:guest'],
      [I, 'And who’s this husband?', 'cam:two'],
      ['orrery', 'I don’t recall. Isn’t that odd? I went to the wedding.'],
    ],
    clue: ['top', 'A star', '“Then it can have mine.”'],
  },
  { // ------------------------------------------------------------ 5
    title: 'The Fifth Night', guest: 'cage', teach: ['usual'],
    open: [
      ['meridian', 'Comptroller Meridian. Ministry of Hours.', 'cam:low'],
      ['meridian', 'You trade in an hour that doesn’t exist. I’ve come to tax it.'],
      ['meridian', 'Thirteen minutes. Thank you.', 'cam:hands fx:tax'],
      [I, 'You take minutes off everybody. What for?', 'cam:two'],
      ['meridian', 'The Tower’s spring is cracked. Your minutes keep it turning.', 'cam:meridian'],
      ['meridian', 'One more night, perhaps. Then the city stops for good.', 'cam:window'],
      ['meridian', '…', 'cam:sil'],
      ['meridian', 'That lady’s coffee has gone cold.', 'cam:ladyhands'],
      ['cage', 'Is he gone? Don’t look up. All right, look up.', 'cam:high'],
      ['cage', 'Juniper Cage. I steal things. I’ve got his ledger, and I can’t open it.', 'cam:side'],
    ],
    puzzle: 'gears',
    after: [
      ['cage', '“One hour. To Ottoline, with love.” Every night. For thirty years.', 'cam:guest fx:ledger'],
      ['cage', 'He stopped the whole city, so his wife could have a longer evening.', 'cam:over fx:ledgeroff'],
      [I, 'His wife. And he looked straight at her and asked about the coffee.', 'cam:ignatius'],
      [I, 'Doors. He’s left his mites behind. If one gets on a docket, flick it off.', 'cam:bar'],
    ],
    greet: [
      ['cage', 'Night, Ottoline. I’m sorry I took the spoons.', 'cam:greet'],
      ['cage', 'I was in here that night. At the end. Make me what I had.', 'cam:low'],
    ],
    riddle: { who: 'cage', order: { size: 'S', bean: 'orchard', top: 'key' }, text: 'Start with whatever you made the Captain. Only shrink it right down. Don’t make it cold. Don’t make it sweet. And I’d like a way in, on the top.', hints: ['The Captain had Orchard, iced, with Amber. Take away the cold and the sweet.', 'Small, Orchard, nothing in it, and a key on top.'] },
    memory: [
      ['cage', 'It was you. The body on the bench was you.', 'cam:guest'],
      [I, 'That’s why they remember. That night’s inside you. You’ve been serving it.', 'cam:ignatius'],
      [I, 'You’re her last hour.', 'cam:greet'],
      ['cage', 'She never said who it was for.', 'cam:side look:lady'],
      [I, 'Then there’s one person left to ask.', 'cam:window'],
    ],
    clue: ['size', 'The goblet', '“Hold it a minute. I’ve got to sit down.”'],
  },
  { // ------------------------------------------------------------ 6
    title: 'The Last Night', guest: 'meridian', teach: [],
    open: [
      [I, 'Listen.', 'cam:window'],
      [I, 'That’s the Tower’s spring. It’s going.', 'fx:quake'],
      [I, 'Everyone who can still walk is coming here. We’re all that’s keeping them up.', 'cam:ignwide'],
      [I, 'I’ve been meaning to say. You’re not bad at this.', 'cam:ignatius'],
      [I, 'Don’t tell the others. Doors!', 'cam:bar'],
    ],
    puzzle: null, after: [],
    greet: [
      ['meridian', 'I’m not here to close you. Somebody posted my ledger back.', 'cam:side'],
      ['meridian', 'It says I have a wife. It’s in my own handwriting.', 'cam:guest'],
      ['meridian', 'I don’t remember her. I should very much like to.', 'cam:greet'],
    ],
    riddle: { who: 'meridian', order: { size: 'M', bean: 'midnight', syr: ['amber', 2], top: 'heart' }, text: 'The bean of the hour we were married in, it says here. Amber, one for her and one for me. Not greedy, and not modest. And on the top, the obvious thing.', hints: ['Married at midnight. Not large, not small. One pump and one pump.', 'Middle cup, Midnight, two pumps of Amber, and a heart.'] },
    memory: [
      ['meridian', 'She made it for the Tower. To mend what I broke.', 'cam:guest'],
      ['meridian', 'And the last thing I told her was that it was too sweet.', 'cam:hands'],
      [I, 'Two of amber. That’s the last of it.', 'cam:ignside'],
      [I, 'Go and sit with your wife, Comptroller. We’ve a cup to make.', 'cam:two'],
    ],
    clue: ['syr', 'Two of Amber', '“One for you, one for me.”'],
  },
];
export const FINALE = {
  start: [
    [I, 'It’s all in the book.', 'cam:ignwide'],
    [I, 'Make the Thirteenth Cup.', 'cam:bar'],
  ],
  order: { size: 'L', bean: 'ember', milk: 1, ice: 1, syr: ['amber', 2], top: 'star' },
  time: [
    [I, 'That’s it. That’s the smell. That’s Sunday mornings.', 'cam:ignatius'],
    [I, 'Now it needs time. And it has to be given, not taken.', 'cam:ignlow'],
  ],
  give: { wick: 'Tanner Street can wait.', vox: 'I’d only have spent it on an encore.', fathom: 'I’ll swim slower.', orrery: 'The stars owe me a few.', cage: 'I came by these honestly. Mostly.' },
  ask: [[I, 'She made it for the Tower. Ninety minutes mends it for good.', 'cam:choice'], [I, 'Or sixty wakes her up. She’d be furious. I’d risk it.', 'cam:lady'], [I, 'I’m a coffee machine. You pour.', 'cam:bar']],
};
export const ENDINGS = {
  city: { name: 'The city', blurb: 'Mend the Tower. It’s what she wanted.', lines: [
    [I, 'Up the chimney, then. All of it. Hold on to something.', 'cam:ignlow'],
    [N, 'The spring closes. For the first time in thirty years, the Tower strikes one.', 'fx:tower'],
    [N, 'Nobody loses an hour any more.', 'fx:montage'],
    ['meridian', 'I can hear it from here. She’d have said it was flat.', 'cam:meridianlady'],
    ['meridian', 'I’ll come by in the mornings. I’ll sit with her.', 'cam:lady'],
    [N, 'The café opens at seven now, like anywhere else. You keep her table laid.', 'cam:greet'],
    [I, 'She left something under the counter. A box, with your name on it. Or where your name would go.', 'cam:ignatius'] ] },
  love: { name: 'Ottoline', blurb: 'Wake her up. She’ll be furious.', lines: [
    [I, 'Go on. She’s waited long enough for it.', 'fx:wake'],
    ['ottoline', '—the Tower. I said, give it to the Tower!', 'cam:ladyclose'],
    ['ottoline', 'Oh. Meridian. You’ve got old. It suits you.', 'cam:lady'],
    ['meridian', 'It was exactly too sweet.', 'cam:meridianlady fx:hands'],
    [N, 'The Tower still limps. There’s a jar beside it now, and a sign: A MINUTE EACH, IF YOU CAN SPARE IT.', 'cam:window'],
    [N, 'It turns out most people can.'],
    ['ottoline', 'And here’s my last hour, walking about in an apron. No, keep it. I’ve had thirty years of them.', 'cam:ladyclose fx:you'] ] },
  all: { name: 'Both of them', blurb: 'Two cups, one each.', lines: [
    [I, 'Two. TWO. Nobody’s ever left me with enough over for two.', 'cam:ignatius'],
    [I, 'One up the chimney. Hold on to something.', 'cam:ignlow'],
    [N, 'The spring closes. For the first time in thirty years, the Tower strikes one.', 'fx:tower'],
    [N, 'Nobody loses an hour any more.', 'fx:montage'],
    [I, 'And one for the lady in the window.', 'fx:wake'],
    ['ottoline', '—the Tower. I said, give it to the—', 'cam:ladyclose'],
    ['ottoline', 'What’s that noise?', 'cam:lady'],
    ['meridian', 'That’s one o’clock, my love.', 'cam:meridianlady fx:hands'],
    ['vox', 'If nobody objects, I’m going to sing.', 'cam:hall'],
    ['ottoline', 'And look who’s behind my counter. My last hour, in an apron. Keep it. You’ve been spending it well.', 'cam:ladyclose fx:you'] ] },
};
export const HEADS = {
  hour: { name: 'an hourglass', line: 'Look at these. Never a drop over the line. You were made to get it right.', solo: 'The label says: FOR SOMEONE WHO GETS IT RIGHT.' },
  whistle: { name: 'a steam whistle', line: 'Nobody waited. Not one of them. You were made to turn up in time.', solo: 'The label says: FOR SOMEONE WHO TURNS UP IN TIME.' },
  cup: { name: 'a coffee cup', line: 'You listened to every one of them. You were made to keep people going.', solo: 'The label says: FOR SOMEONE WHO KEEPS PEOPLE GOING.' },
};
export const HEADINTRO = [['ottoline', 'I always leave the head till last. You can’t know what somebody’s for until you’ve watched them do it.', 'cam:lady fx:you']];
export const LASTLINE = [[I, 'Hm. Suits you.', 'cam:mirror'], [I, 'Now wash that. There’s a queue.', 'cam:mirror']];
export const BARKS = {
  good: ['Correct.', 'That’s coffee.', 'She’d have served that.', 'Hm. Yes.', 'I felt that one.', 'Don’t get used to me saying so, but good.'],
  bad: ['That isn’t what they asked for.', 'Read it again.', 'I made that? No. You made that.'], burnt: ['Bitter! You left it running.', 'That’s not coffee, that’s a grudge.'], late: ['And there they go.', 'They’ve wound down waiting.'],
  leak: ['LEAK! Hold it! HOLD IT!', 'I’m venting! Grab it!'], dark: ['Who put the night on? Pull the lamp chains!'], mite: ['Mite on the docket! Flick it!'], slip: ['The spring’s slipping! They’ll fade faster!'], combo: ['You’re enjoying yourself. Stop it.', 'Look at you go.'],
};
export const UPGRADES = [
  { id: 'spout', name: 'Third spout', cost: 50, text: 'Pull 50% more coffees at once: three, not two.' },
  { id: 'governor', name: 'Brass governor', cost: 40, text: 'Forgotten shots stop themselves. 0% get burnt.' },
  { id: 'needle', name: 'Steady needles', cost: 35, text: 'The green zone on every gauge is 35% wider.' },
  { id: 'cushion', name: 'Velvet stools', cost: 35, text: 'Patrons wait 33% longer.' },
  { id: 'mill', name: 'Quick mill', cost: 20, text: 'Beans grind 43% faster.' },
  { id: 'chime', name: 'Silver bell', cost: 25, text: 'Ring it once a night. Everyone waiting gets 45% of their patience back.' },
];
