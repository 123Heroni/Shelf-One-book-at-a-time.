export interface ExpressionEntry {
  term: string;
  kind: 'Expression' | 'Word';
  meaning: string;
  origin: string;
  example: string;
  bookPath?: string;
}

type RawWowTuple = [
  term: string,
  kind: 'Expression' | 'Word',
  meaning: string,
  origin: string,
  example: string,
  bookPath?: string,
];

const RAW_WOW: RawWowTuple[] = [
  ['Cross the Rubicon', 'Expression', 'To make a decision you can never take back.', 'In 49 BC Julius Caesar led his army across the Rubicon, a small river in northern Italy. Roman law banned generals from bringing troops across it, so crossing meant civil war. There was no going back.', 'Quitting my job to go full-time on the startup? Yeah, I crossed the Rubicon.', 'julius-caesar/commentaries-on-the-gallic-war/w-a-mcdevitte_w-s-bohn'],
  ['A Pyrrhic victory', 'Expression', 'A win that costs you so much it is basically a loss.', 'King Pyrrhus of Epirus beat the Romans at Asculum in 279 BC but lost so many soldiers that, as Plutarch reports, he said one more victory like that would ruin him.', 'We won the argument but lost the friendship. Pyrrhic victory.'],
  ['Meet your Waterloo', 'Expression', 'To face the final defeat that ends your run.', 'Napoleon, after years of victories, was finally beaten at the Battle of Waterloo in 1815. He never ruled again.', 'That final exam was my Waterloo.'],
  ['Draconian', 'Word', 'Extremely harsh or strict.', "Draco wrote Athens' first written laws around 621 BC. They were so severe that even small crimes could carry the death penalty, and his name became a word for harshness.", 'The new no-phones policy is honestly draconian.'],
  ['Boycott', 'Word', 'To refuse to deal with someone as a protest.', 'Captain Charles Boycott was a land agent in Ireland. In 1880, after he tried to evict tenants, the whole community refused to work for him, sell to him or speak to him. His name became the word.', 'Students decided to boycott the overpriced cafeteria.'],
  ['Quarantine', 'Word', 'A period of isolation to stop disease spreading.', 'From the Italian "quaranta giorni", meaning forty days. During plague outbreaks, Venice made arriving ships wait forty days before anyone could come ashore.', 'Two weeks of quarantine and I finished four books.'],
  ['Deadline', 'Word', 'The latest time something must be done.', 'During the American Civil War, some prison camps marked a "dead line" that prisoners would be shot for crossing. Newspapers later borrowed the word for print cut-off times.', 'The deadline is Friday, no extensions.'],
  ['Red tape', 'Expression', 'Annoying official rules and paperwork that slow things down.', 'British government offices used to bind official documents with red ribbon. Getting through the paperwork meant literally cutting through the red tape.', 'Registering the business took three weeks of red tape.'],
  ["Steal someone's thunder", 'Expression', 'To take credit or attention that should have gone to someone else.', 'In 1709 playwright John Dennis invented a new way to make thunder sounds on stage. His play flopped, but the theatre kept using his thunder effect in another show. He complained they had stolen his thunder.', 'She announced her engagement at my birthday. Stole my thunder.'],
  ['Caught red-handed', 'Expression', 'Caught in the act of doing something wrong.', 'From old Scottish law, where someone caught "with red hand" had blood still on their hands from the crime.', 'He was caught red-handed eating the last suya.'],
  ['Pass the buck', 'Expression', 'To push responsibility onto someone else.', 'In 19th-century poker, a marker called the "buck" showed whose turn it was to deal, and players passed it along. US President Truman flipped it with a desk sign: "The buck stops here."', 'Every department kept passing the buck until nobody fixed it.'],
  ['Throw down the gauntlet', 'Expression', 'To openly challenge someone.', 'A gauntlet is an armoured glove. In medieval times a knight threw one on the ground as a challenge; picking it up meant accepting.', 'Our rival just dropped their prices. Gauntlet thrown.'],
  ['Show your true colours', 'Expression', 'To reveal what you are really like.', '"Colours" are a ship\'s flags. Ships sometimes sailed under a false flag to get close to an enemy, then raised their real colours before attacking.', 'He showed his true colours the moment money was involved.'],
  ['Freelance', 'Word', 'Working for yourself instead of one employer.', 'Walter Scott used "free lance" in his 1819 novel Ivanhoe for a medieval mercenary knight whose lance was not pledged to any lord. Hired spear for hire.', 'She quit her agency job to freelance.'],
  ['The writing is on the wall', 'Expression', 'The signs clearly show that trouble is coming.', "In the Book of Daniel, a mysterious hand writes on the wall during King Belshazzar's feast. Daniel reads it as the end of his kingdom, and the king falls that night.", 'Sales dropped three quarters in a row. The writing was on the wall.'],
  ['Go the extra mile', 'Expression', 'To do more than what is expected.', 'From Jesus in Matthew 5:41: "whosoever shall compel thee to go a mile, go with him twain." Roman soldiers could force locals to carry their gear for one mile.', 'The tutor went the extra mile and stayed after class.'],
  ['By the skin of your teeth', 'Expression', 'Only just, by the smallest possible margin.', 'From the Book of Job 19:20, where Job says he has escaped "with the skin of my teeth".', 'I caught the bus by the skin of my teeth.'],
  ['Feet of clay', 'Expression', 'A hidden weakness in someone people admire.', 'In Daniel 2, King Nebuchadnezzar dreams of a huge statue of gold, silver, bronze and iron standing on feet of iron and clay. A stone strikes the weak feet and the whole thing collapses.', 'The influencer turned out to have feet of clay.'],
  ['Hands down', 'Expression', 'Easily, without question.', 'From horse racing. A jockey far ahead could relax and lower his hands on the reins and still win.', "Jollof at my mum's house wins, hands down."],
  ['Loose cannon', 'Expression', 'Someone unpredictable who could cause damage.', 'On old wooden warships, a heavy cannon that broke free of its ropes could roll across the deck in rough seas and crush anything in its path.', 'Do not let him speak to the press. He is a loose cannon.'],
  ['Bury the hatchet', 'Expression', 'To make peace and end a quarrel.', 'Colonial-era accounts describe Native American nations, including the Haudenosaunee, burying weapons as part of making peace.', 'After ten years, the two brothers finally buried the hatchet.'],
  ['Serendipity', 'Word', 'Finding something good by happy accident.', 'Coined by writer Horace Walpole in 1754, inspired by a Persian fairy tale, "The Three Princes of Serendip", whose heroes kept discovering things they were not looking for. Serendip is an old name for Sri Lanka.', 'Found my favourite café by pure serendipity.'],
  ['Robot', 'Word', 'A machine that does work automatically.', 'From the 1920 Czech play R.U.R. by Karel Čapek. The word comes from "robota", meaning forced labour. Karel said his brother Josef suggested it.', 'The factory now has more robots than workers.'],
  ['Clue', 'Word', 'A piece of evidence that helps solve a mystery.', 'Originally "clew", a ball of thread. In Greek myth, Theseus used a ball of thread to find his way out of the Minotaur\'s labyrinth.', 'Detectives found the first clue in the car.'],
  ['Muscle', 'Word', 'Body tissue that moves your bones.', 'From Latin "musculus", meaning "little mouse". Romans thought a flexing muscle looked like a mouse moving under the skin.', 'Leg day: every muscle is crying.'],
  ['Okay', 'Word', 'Fine, alright, approved.', 'Born as a joke in Boston newspapers in 1839, short for "oll korrect", a deliberate misspelling of "all correct". It then spread worldwide.', 'Okay, let us do it.'],
  ['Goodbye', 'Word', 'What you say when leaving.', 'A contraction of "God be with ye", squeezed down over centuries.', 'Goodbye, see you tomorrow.'],
  ['Disaster', 'Word', 'A sudden event that causes great damage.', 'From Italian "disastro", literally "bad star". People believed bad events came from unlucky positions of the stars and planets.', 'The group project was a disaster.'],
  ['Window', 'Word', 'An opening in a wall for light and air.', 'From Old Norse "vindauga", meaning "wind eye". Early windows were just holes in the roof or wall.', 'Open the window, it is hot.'],
  ['Nice', 'Word', 'Pleasant, kind.', 'It once meant "foolish" or "ignorant", from Latin "nescius", not knowing. Over 700 years it slowly flipped to the meaning we use now.', 'That was a nice thing to do.'],
  ['Silly', 'Word', 'Foolish, not serious.', 'From Old English "sælig", meaning blessed or happy. Its meaning drifted from blessed, to innocent, to pitiable, to foolish.', 'Stop being silly.'],
  ['Okra', 'Word', 'A green pod vegetable used in soups and stews.', 'From the Igbo word "ọkwụrụ". It travelled with West Africans across the Atlantic, and English picked it up.', 'Okra soup with fresh fish? Say less.'],
  ['Banana', 'Word', 'The yellow fruit.', 'From a West African language, likely Wolof "banaana", brought into Europe by Portuguese and Spanish traders.', 'Plantain and banana are cousins, not twins.'],
  ['Sahara', 'Word', 'The largest hot desert in the world.', 'From Arabic "ṣaḥrāʾ", which simply means "desert". So "Sahara Desert" literally means "Desert Desert".', 'The Sahara is roughly the size of the United States.'],
  ['Lagos', 'Word', "Nigeria's biggest city.", 'Portuguese for "lakes", the name Portuguese sailors gave the area. Its older Yoruba name is Eko.', 'Lagos traffic is a lifestyle.'],
  ['Nigeria', 'Word', 'The country.', 'Coined in 1897 by journalist Flora Shaw, who later married Lord Lugard, in an essay in The Times. She built it from the River Niger.', 'Nigeria became independent on 1 October 1960.'],
  ['Safari', 'Word', 'A journey to see wild animals.', 'Swahili for "journey", from the Arabic "safar", travel.', 'We are planning a safari in Kenya.'],
  ['Juggernaut', 'Word', 'A huge, unstoppable force.', 'From Jagannath, a form of the Hindu god Vishnu. Huge chariots carry his image during a festival in Puri, India, and early European writers described them as unstoppable.', 'That startup is a juggernaut now.'],
  ['Tycoon', 'Word', 'A very rich, powerful businessperson.', 'From Japanese "taikun", "great lord", a title foreigners used for the shogun.', 'An oil tycoon bought the club.'],
  ['Shampoo', 'Word', 'Soap for washing hair.', 'From Hindi "chāmpo", meaning "press" or "knead", as in a head massage. It came into English in the 1700s.', 'Out of shampoo again.'],
  ['Jumbo', 'Word', 'Extra large.', 'Named after Jumbo, a giant African elephant at London Zoo who was sold to circus owner P. T. Barnum in 1882 and became a global celebrity.', 'Jumbo fries, please.'],
  ['Ketchup', 'Word', 'Tomato sauce.', 'Likely from Hokkien Chinese "kê-tsiap", a fermented fish sauce. Tomatoes were added centuries later.', 'Ketchup on jollof is a crime.'],
  ['Mesmerize', 'Word', "To hold someone's attention completely.", 'From Franz Mesmer, an 18th-century doctor who claimed he could heal using "animal magnetism" and seemed to put people into trances.', 'The dancers had the crowd mesmerized.'],
];

export const WOW: ExpressionEntry[] = RAW_WOW.map(
  ([term, kind, meaning, origin, example, bookPath]) => ({
    term,
    kind,
    meaning,
    origin,
    example,
    bookPath,
  }),
);
