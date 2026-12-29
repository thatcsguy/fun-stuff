// What is said. Lines are [from which stolen minute on, who, what]; each is used once in a run at most.
export const RIDE = { midway: 'THE MIDWAY', love: 'THE TUNNEL OF LOVE', funhouse: 'THE FUNHOUSE', bigtop: 'THE BIG TOP', ghost: 'THE GHOST RIDE', coaster: 'THE ROLLER COASTER' };
export const HINT = { midway: 'mind the prams', love: 'mind the water', funhouse: 'mind your head', bigtop: 'mind the clowns', ghost: 'mind the ghosts', coaster: 'mind the drop' };
export const AGAIN = ['once more!', 'again! again!', 'the last time, honest', 'one last last time'];
export const POWER = { magnet: 'TICKET MAGNET!', candy: 'SUGAR RUSH!', balloons: 'UP, UP AND AWAY!', double: 'DOUBLE TIME!', bumper: 'BUMPER CAR!' };
export const FIVES = { 5: 'FIVE MORE MINUTES!', 10: 'AND FIVE MORE!', 15: 'JUST FIVE MORE!', 20: 'ONE LAST FIVE!', 25: 'NEARLY DONE!', 30: 'HALF AN HOUR!', 45: 'PAST BEDTIME!', 60: 'A WHOLE HOUR!', 90: 'IS IT TOMORROW?', 120: 'TWO HOURS!' };
export const fives = (m) => FIVES[m] ?? ['FIVE MORE!', 'AND FIVE MORE!', 'JUST FIVE MORE!'][(m / 5) % 3];
export const LINES = [
  [0, 'mum', 'We said FIVE minutes!'], [0, 'dad', 'Shoes ON, mister!'], [0, 'mum', 'Come back here, young man!'], [0, 'dad', 'I am counting to three!'], [0, 'mum', 'Mind the nice people!'],
  [1, 'dad', 'One! Two! Two and a HALF!'], [1, 'mum', 'You have not even got your coat!'], [1, 'dad', 'Who gave him sugar?!'], [1, 'mum', 'That was YOU, dear!'], [2, 'dad', 'The car is running!'],
  [2, 'mum', 'He gets this from YOUR side!'], [3, 'dad', 'Oof! My good knee!'], [3, 'mum', 'There is ice cream at home!'], [4, 'dad', 'There is no ice cream at home.'], [5, 'mum', 'Your dinner is going cold!'],
  [6, 'dad', 'I paid for ONE hour of parking!'], [7, 'mum', 'Grandma is on the phone!'], [8, 'dad', 'Why is he so FAST?!'], [9, 'mum', 'I can see your sock, love!'], [10, 'dad', 'I am not even tired. I am VERY tired.'],
  [12, 'mum', 'Bath AND hair tonight!'], [14, 'dad', 'Take the octopus, I have him!'], [16, 'mum', 'You do NOT have him, Gerald!'], [18, 'dad', 'Go on without me!'], [20, 'mum', 'It is a school night!'],
  [24, 'dad', 'We could just live here.'], [28, 'mum', 'Fine! Then WE want candy floss!'], [32, 'dad', 'I was fast once, you know!'], [40, 'mum', 'The moon is up! The MOON!'], [50, 'dad', 'Happy birthday, by the way!'],
];
/** Under the time at the end. */
export const verdict = (m) => m < 1 ? 'hardly worth taking your shoes off' : m < 3 ? 'a good try' : m < 6 ? 'that is what five minutes means' : m < 12 ? 'dinner is cold' : m < 20 ? 'dinner is in the dog' : m < 35 ? 'way past bedtime' : m < 60 ? 'the milkman says hello' : 'they are putting up a statue';
export const clockOf = (s) => `+${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
