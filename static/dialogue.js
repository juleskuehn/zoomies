import { esc, raceTitle } from './ui.js'
import { portrait } from './results.js'

// Before the whistle / first out / beaten. Keep lines short enough to read
// at a glance. These are the dogs' voices, never the player's avatar talking.
const voices = {
  Penny: ['I call the first one!', 'I started a little something.', 'You saved me a rematch, right?'],
  Daisy: ['Did someone say Fetch?', 'Look what I brought back!', 'One more throw?'],
  Otis: ['Can I play lying down?', 'I barely moved.', 'Good. Back to my nap.'],
  Kylo: ['Try to keep up!', 'I can’t stop! Send help!', 'You’re quick. I like that.'],
  Howie: ['Wake me at three cards.', 'Saved it for the sprint!', 'Started my sprint a bit late.'],
  Nora: ['Race you to the hill!', 'Wait till I tell Cleo!', 'Best two out of three?'],
  Maddox: ['I’ll take the inside lane.', 'Just like we practised.', 'Kylo, did you see that?'],
  Helen: ['Everybody in a line!', 'And nobody got lost.', 'You lead. I’ll count heads.'],
  Frankie: ['Is Blonde Monty here?', 'That one’s for Monty!', 'Still friends?'],
  'Blonde Monty': ['Room for one more?', 'Frankie owes me a stick!', 'That’s a win for the park.'],
  'Pom Monty': ['Big dogs only!', 'I AM ENORMOUS.', 'I demand a taller podium.'],
  Monty: ['Mind the curls, please.', 'A rather fine finish.', 'How undignified.'],
  Zepple: ['Perimeter secure.', 'That’s another lap done.', 'I’ll take the next watch.'],
  Sunny: ['Cleo said you were fast.', 'A good day for zoomies!', 'Cleo was right.'],
  Cleo: ['Meet you at the top!', 'Race you back?', 'Nora’s going to love you.'],
  Willow: ['Are those treats?', 'Do I get a treat now?', 'Do I still get a treat?'],
  Cocoa: ['Ready when you are.', 'Saw that coming.', 'I’ll get you next time.'],
  'Lucy Loo': ['After you, darling.', 'Oh, how lovely!', 'Beautifully played.'],
  Lady: ['I’ve just had a bath.', 'Not a spot of mud!', 'Worth it for that puddle.'],
  Willa: ['Let’s take the long way.', 'Found a shortcut!', 'I stopped for a sniff.'],
  Sadie: ['Nice and steady.', 'Phew. Made it!', 'You made that look easy.'],
  Hakka: ['Which way is the hill?', 'Right way after all!', 'I took a scenic detour.'],
  Barkley: ['I’m in! What are we doing?', 'Did you see? Did you see?', 'That was fun! Again!'],
  Toto: ['Everyone accounted for?', 'All in their places.', 'Right. Let’s regroup.'],
}

// In the order the rivals are seated. Unlike the medals, scripts are keyed
// by name so changing a race can't quietly give a line to the wrong dog.
const exchanges = {
  'Penny/Daisy': ['I’ll start ’em!', 'I’ll Fetch ’em!'],
  'Penny/Otis': ['Up and at ’em!', 'I’m up enough.'],
  'Daisy/Otis': ['Catch!', 'From here?'],
  'Penny/Kylo': ['On your mark…', 'Already there!'],
  'Daisy/Kylo': ['Go get it!', 'Got it!'],
  'Otis/Kylo': ['You run.', 'You nap.'],
  'Penny/Howie': ['I’ll start.', 'I’ll finish.'],
  'Daisy/Howie': ['Throw it far!', 'Give me a run-up.'],
  'Otis/Howie': ['Five more minutes.', 'Three more cards.'],
  'Kylo/Howie': ['Sprint now?', 'Not yet.'],
  'Penny/Nora': ['First to the hill?', 'Last one’s a cat!'],
  'Daisy/Nora': ['Bring a stick!', 'Bring Cleo!'],
  'Otis/Nora': ['Is it uphill?', 'Only half of it.'],
  'Kylo/Nora': ['Round the park?', 'Twice!'],
  'Howie/Nora': ['Save some speed.', 'For the way back!'],
  'Nora/Cleo': ['Race you to the hill!', 'You’re on.'],
  'Frankie/Blonde Monty': ['Same plan, Monty?', 'Find a stick!'],
  'Kylo/Maddox': ['Side by side?', 'Always.'],
}

// One page's worth of variety, not another progression or save system.
const turns = new Map()
function rotate(key, options) {
  const turn = turns.get(key) ?? 0
  turns.set(key, turn + 1)
  return options[turn % options.length]
}
function voice(p) {
  return voices[p.name === 'Black Monty' ? 'Monty' : p.name]
}
function say(dog, line, happy = false) {
  return `<div class="quip">${portrait(dog, happy, null, false)}<div class="words"><small>${esc(dog.name)}</small>${esc(line)}</div></div>`
}

export function introductions(room) {
  const dogs = room.players.filter(p => p.bot && voice(p))
  if (!dogs.length || room.round !== 1) return ''
  if (room.monty) {
    const lines = rotate('monty', [
      ['I’m Monty.', 'I’m also Monty.', 'I’M MONTY!'],
      ['Which Monty?', 'The tall one.', 'THAT’S ME!'],
      ['On three!', 'One, two…', 'MONTY!'],
    ])
    return dogs.map((p, i) => say(p, lines[i])).join('')
  }
  for (const [key, lines] of Object.entries(exchanges)) {
    const [a, b] = key.split('/').map(name => dogs.find(p => p.name === name))
    if (a && b) {
      const script = rotate(key, [lines, ['Same plan?', 'We had a plan?'], [voice(a)[0], voice(b)[0]]])
      return say(a, script[0]) + say(b, script[1])
    }
  }
  const dog = rotate('speaker', dogs)
  const twin = room.players.some(p => !p.bot && p.avatar === dog.avatar)
  const options = [voice(dog)[0], 'Another lap?', 'You pick the finish line.']
  if (twin) options.unshift('Wait. Are you me?')
  return say(dog, rotate('intro:' + dog.name, options))
}

export function partingWords(room, me) {
  const dogs = room.players.filter(p => p.bot && voice(p))
  if (!dogs.length || !room.winner) return ''
  const mine = room.players.find(p => p.id === me)
  const won = room.winner === me
  const closest = Math.min(...dogs.map(p => p.left))
  const speaker = won ? rotate('runner-up', dogs.filter(p => p.left === closest))
    : dogs.find(p => p.id === room.winner)
  if (!speaker) return '' // An older local save may have a retired character.
  const lines = []
  if (won && room.monty) lines.push('You beat all THREE of us!')
  if (room.result.photo && (won ? speaker.left : mine.left) === 1) {
    lines.push(won ? 'One card! One!' : 'Won by a whisker!')
  }
  if (!won && mine.played > Math.max(...dogs.map(p => p.played))) lines.push('You played more cards than me!')
  if (won && room.result.highlights?.[me]?.bestRun >= 4) lines.push('How many paws have you got?')
  if (won && room.pair != null) lines.push('We’ll need a third dog.')
  if (room.result.podium) lines.push('Same time next week?')
  // Mix match-specific observations with each dog's own lines. A standout
  // finish should get a reaction even on the first encounter.
  const signature = voice(speaker)[won ? 2 : 1]
  if (!lines.length || speaker.name === 'Willow') lines.unshift(signature)
  else lines.splice(1, 0, signature)
  lines.push(won ? 'Save me a rematch!' : 'That was a good chase!')
  // Let ordinary games breathe; in races the rival always gets a last word.
  if (!raceTitle(room)) lines.push('')
  const line = rotate(`end:${speaker.name}:${won}`, lines)
  return line ? say(speaker, line, !won) : ''
}
