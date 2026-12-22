// ---------------------------------------------------------------------------
// 81_voice.js: says each clue out loud (Web Speech API). Only the value of the
// clue, a number or a colour: no names, nothing for plays or discards.
// ---------------------------------------------------------------------------
(function (H) {
  'use strict';
  var NUM = ['', 'one', 'two', 'three', 'four', 'five'];
  var synth = typeof window !== 'undefined' && window.speechSynthesis && window.SpeechSynthesisUtterance ? window.speechSynthesis : null;
  var S = H.Store.settings(); // vol 0..100, mute
  var timer = 0, cur = null;  // cur: keeps the utterance alive while it is spoken (Chrome can drop it otherwise)
  var primed = false;

  function word(clue) { return clue.kind === 'colour' ? H.SUIT_NAMES[clue.value] : NUM[clue.value]; }
  function silent() { return !synth || S.mute || !(S.vol > 0); }

  function stop() {
    clearTimeout(timer);
    if (synth && (synth.speaking || synth.pending)) { synth.cancel(); return true; }
    return false;
  }
  function speak(text, vol) {
    cur = new window.SpeechSynthesisUtterance(text);
    cur.lang = 'en-US';
    cur.volume = vol;
    synth.speak(cur);
  }
  // A new clue replaces whatever is still being said, so fast turns never queue up.
  function clue(c) {
    var cut = stop();
    if (silent()) return;
    var go = function () { speak(word(c), S.vol / 100); };
    // some browsers drop a speak() made in the same instant as a cancel()
    if (cut) timer = setTimeout(go, 60); else go();
  }
  // Browsers (iOS above all) only allow speech after a tap, and a teammate's clue is not a tap:
  // the first tap or key says a silent blank, which unlocks the clues that follow.
  function prime() {
    if (primed || !synth) return;
    primed = true;
    speak(' ', 0);
  }

  H.Voice = { ok: !!synth, clue: clue, stop: stop, prime: prime, silent: silent };
})(globalThis.H);
