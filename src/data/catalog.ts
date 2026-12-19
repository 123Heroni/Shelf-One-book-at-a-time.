export type ShelfId =
  | 'history'
  | 'africa'
  | 'quick'
  | 'mind'
  | 'thrills'
  | 'myths'
  | 'classics'
  | 'faith';

export interface ShelfDef {
  id: ShelfId;
  title: string;
  description: string;
}

export interface CatalogBook {
  path: string;
  title: string;
  author: string;
  words: number;
  coverHash: string;
  shelf: Exclude<ShelfId, 'quick'>;
  hook: string;
  downloadFile?: string;
}

export const STANDARD_EBOOKS_ORIGIN = 'https://standardebooks.org';

type RawCatalogTuple = [
  path: string,
  title: string,
  author: string,
  words: number,
  coverHash: string,
  shelf: Exclude<ShelfId, 'quick'>,
  hook: string,
  downloadFile?: string,
];

const RAW_CATALOG: RawCatalogTuple[] = [
  ['edward-gibbon/the-history-of-the-decline-and-fall-of-the-roman-empire', 'The Decline and Fall of the Roman Empire', 'Edward Gibbon', 1105395, '8c875c2c2ab72f9430bf640aa445fabcc248e9fd', 'history', 'How the biggest empire on earth slowly fell apart. The original long-form deep dive.'],
  ['thucydides/history-of-the-peloponnesian-war/richard-crawley', 'History of the Peloponnesian War', 'Thucydides', 204733, '2ba11f6d955e9abb177970a1b34aaab57d30417c', 'history', 'Athens vs Sparta, written by a general who fought in it. Power politics has not changed much.'],
  ['herodotus/histories/g-c-macaulay', 'The Histories', 'Herodotus', 287977, 'ee019c231c6e8318c04c505978e3a828e5dcd0fb', 'history', 'Herodotus is called the Father of History. Wars, wonders and wild travel gossip from 2,400 years ago.'],
  ['julius-caesar/commentaries-on-the-gallic-war/w-a-mcdevitte_w-s-bohn', 'The Gallic War', 'Julius Caesar', 74999, '3df1749c8da70e33fc532599c4a392f5bd4d7ed8', 'history', 'Caesar wrote his own war story, in the third person. Peak main-character energy.', 'julius-caesar_commentaries-on-the-gallic-war_w-a-mcdevitte-w-s-bohn.epub'],
  ['captain-charles-johnson/a-general-history-of-the-pirates', 'A General History of the Pirates', 'Captain Charles Johnson', 124908, '3006029096a1a892a9c8fa3d5069683afbc8a1ad', 'history', 'Blackbeard, Anne Bonny and Mary Read. The 1724 book that shaped pirate stories for 300 years.'],
  ['t-e-lawrence/seven-pillars-of-wisdom', 'Seven Pillars of Wisdom', 'T. E. Lawrence', 252065, '59111f3110f6a4743f56ac1bc6975f15370927a7', 'history', 'The real "Lawrence of Arabia" tells the story of the Arab Revolt in his own words.'],
  ['ernst-junger/the-storm-of-steel/basil-creighton', 'The Storm of Steel', 'Ernst Jünger', 90311, '8fb005c62e9d2ae5826b505ac34d5fbb48ba2536', 'history', 'World War One from inside the German trenches. Raw, intense, unforgettable.'],
  ['john-reed/ten-days-that-shook-the-world', 'Ten Days That Shook the World', 'John Reed', 120875, 'f94389dbd7f4830c3fc7ecc127f3303fd48f0306', 'history', 'An American journalist on the streets of Russia as the 1917 revolution happened. Live coverage, 1919 style.'],
  ['walter-noble-burns/tombstone', 'Tombstone', 'Walter Noble Burns', 109390, '4ba4daeac3853142c83685b798cc271f9eb2beab', 'history', 'Wyatt Earp, Doc Holliday and the O.K. Corral. The Wild West, minus the movie gloss.'],
  ['alexander-hamilton_john-jay_james-madison/the-federalist-papers', 'The Federalist Papers', 'Hamilton, Jay and Madison', 195329, 'b8b6dd27b4af1963bc7ae4a27cbeb3729f0ab202', 'history', '85 essays that argued a new country into existence. Yes, that Hamilton.', 'alexander-hamilton-john-jay-james-madison_the-federalist-papers.epub'],
  ['ernest-shackleton/south', 'South', 'Ernest Shackleton', 146648, 'd1f838fa8e932161a760eb620eb6adae7e3ec979', 'history', 'His ship was crushed by Antarctic ice. Every one of his 28 men made it home. A true survival thriller.'],
  ['charles-darwin/the-voyage-of-the-beagle', 'The Voyage of the Beagle', 'Charles Darwin', 198529, 'd1f63270d6816db58b6478806092fb4cbe1a1abc', 'history', "Five years at sea that led to one of the biggest ideas in science. Darwin's travel diary."],
  ['benjamin-franklin/the-autobiography-of-benjamin-franklin', 'The Autobiography of Benjamin Franklin', 'Benjamin Franklin', 64545, 'a36fc28d81ed972ce40db12548db2cdd5e22e022', 'history', 'The original self-improvement blog: printer, inventor, diplomat, habit tracker.'],
  ['olaudah-equiano/the-interesting-narrative-of-the-life-of-olaudah-equiano', 'The Interesting Narrative of the Life of Olaudah Equiano', 'Olaudah Equiano', 80271, '654491e0cd86474d7d6a675dd5d3e1d0c16bab1c', 'africa', 'By his own account an Igbo boy kidnapped at about 11, he bought his freedom and wrote a 1789 bestseller that fuelled the fight against the slave trade.'],
  ['frederick-douglass/narrative-of-the-life-of-frederick-douglass', 'Narrative of the Life of Frederick Douglass', 'Frederick Douglass', 40415, '45952962df03279e6125f0687ad3b5cd4276c6ab', 'africa', 'He learned to read in secret, escaped slavery and became one of the greatest speakers of his century.'],
  ['booker-t-washington/up-from-slavery', 'Up from Slavery', 'Booker T. Washington', 76703, '5e9a9f45444da1a707ebb2b251be9f5c632783b2', 'africa', 'Born enslaved, he went on to build Tuskegee Institute from almost nothing.'],
  ['linda-brent/incidents-in-the-life-of-a-slave-girl', 'Incidents in the Life of a Slave Girl', 'Harriet Jacobs', 82986, 'a99a25527ae6522086fe9360f646afd442ac8a5e', 'africa', 'She hid in a tiny attic space for seven years to escape. Written under the name Linda Brent.'],
  ['w-e-b-du-bois/the-souls-of-black-folk', 'The Souls of Black Folk', 'W. E. B. Du Bois', 69006, '1d861c3ea737fcd08c0656b76201c0cc9ef51c61', 'africa', 'The book that introduced "double consciousness". Still quoted everywhere, 120 years later.'],
  ['mary-seacole/wonderful-adventures-of-mrs-seacole-in-many-lands', 'Wonderful Adventures of Mrs. Seacole in Many Lands', 'Mary Seacole', 59078, '02e0198a9ee79264624f03ae124bae5d953d92b8', 'africa', 'A Jamaican nurse and businesswoman who went to the Crimean War on her own money. Funny, bold, ahead of her time.'],
  ['marcus-aurelius/meditations/george-long', 'Meditations', 'Marcus Aurelius', 45608, '463d624aab8bb716f04517f2a7e58ba99847d045', 'mind', "A Roman emperor's private notes to himself on staying calm. The original journaling app."],
  ['seneca/moral-letters-to-lucilius/richard-m-gummere', 'Moral Letters to Lucilius', 'Seneca', 213458, 'fe38d1832736657dfcee9f4396214479ecaee971', 'mind', '124 letters on time, money, friendship and fear. Bite-size wisdom you can read one a day.'],
  ['sun-tzu/the-art-of-war/lionel-giles', 'The Art of War', 'Sun Tzu', 24005, '6c4312d7c3f753293f5f01e55a1b42695dfaebb6', 'mind', '2,500-year-old strategy that CEOs and coaches still quote. Readable in an evening.'],
  ['niccolo-machiavelli/the-prince/w-k-marriott', 'The Prince', 'Niccolò Machiavelli', 34990, '85768043af5e76df5f219a26fb139d5d11e5f6bd', 'mind', 'The book that made "Machiavellian" a word. A brutally honest manual on power.'],
  ['epictetus/short-works/george-long', 'The Enchiridion and Other Works', 'Epictetus', 16519, 'ee8f2952d2be62559d57fb45ec93728b93da438c', 'mind', 'A former slave who became a famous teacher. His big idea: focus only on what you control.'],
  ['confucius/analects/james-legge', 'The Analects', 'Confucius', 28129, 'a566734bf6b7763ee78c608845abbd217df79b10', 'mind', 'Short sayings that shaped East Asia for over 2,000 years. Perfect for five-minute reads.'],
  ['charles-darwin/the-origin-of-species', 'The Origin of Species', 'Charles Darwin', 199940, '61f7f2e25a49695c6188e01f35648bf0940fb2b6', 'mind', 'The 1859 book that changed how we understand life on earth.'],
  ['arthur-conan-doyle/the-adventures-of-sherlock-holmes', 'The Adventures of Sherlock Holmes', 'Arthur Conan Doyle', 104582, 'a8e833d443c0db97e1e05312725bbf2a406f0df8', 'thrills', 'Twelve short cases. Each one is a perfect one-sitting read.'],
  ['bram-stoker/dracula', 'Dracula', 'Bram Stoker', 161102, 'a02c17aca72aec342c861065c62cd25559a6d960', 'thrills', 'Told through diaries, letters and newspaper clippings. The found-footage horror of 1897.'],
  ['mary-shelley/frankenstein', 'Frankenstein', 'Mary Shelley', 77898, 'a2a4d948cd6d7eaa6bd1ce223fe17e4380689b5a', 'thrills', 'Started when she was 18, during a ghost-story contest with friends. Arguably the first science fiction novel.'],
  ['robert-louis-stevenson/the-strange-case-of-dr-jekyll-and-mr-hyde', 'Strange Case of Dr Jekyll and Mr Hyde', 'Robert Louis Stevenson', 25664, '272fad7d23f75883b253e3d7aaf868c79ae572af', 'thrills', 'One man, two selves. Short, dark and done in an afternoon.'],
  ['h-g-wells/the-time-machine', 'The Time Machine', 'H. G. Wells', 32429, '974914346ad9e79cf998605783ecd534716ce12c', 'thrills', 'The book that made the time machine a thing. Done in one evening.'],
  ['h-g-wells/the-war-of-the-worlds', 'The War of the Worlds', 'H. G. Wells', 60181, '12d577609d522c5326c06924c1540c00b7dd687d', 'thrills', 'Martians land in England. The blueprint for every alien invasion movie.'],
  ['robert-louis-stevenson/treasure-island', 'Treasure Island', 'Robert Louis Stevenson', 68365, '3f6e12af1fa3a3600bc39de850901e95f4064999', 'thrills', 'Treasure maps, a one-legged pirate and buried gold. The book that defined the pirate adventure.'],
  ['alexandre-dumas/the-count-of-monte-cristo/chapman-and-hall', 'The Count of Monte Cristo', 'Alexandre Dumas', 461521, 'c819d1266b6f91c00f460389467ffdaa582d0ea6', 'thrills', 'Wrongly jailed, he escapes, gets rich and plans the ultimate revenge. The greatest glow-up story ever.'],
  ['alexandre-dumas/the-three-musketeers/william-robson', 'The Three Musketeers', 'Alexandre Dumas', 229639, '7c43675068b0f8837f9c79ae723ec9e70b482b13', 'thrills', '"All for one, one for all." Sword fights, schemes and friendship.'],
  ['jules-verne/journey-to-the-center-of-the-earth/f-a-malleson', 'Journey to the Center of the Earth', 'Jules Verne', 72197, 'f8c532b4d301f55adae230745148ae30f6da1db9', 'thrills', 'Down a volcano in Iceland and into a lost world underground.'],
  ['jules-verne/around-the-world-in-eighty-days/george-makepeace-towle', 'Around the World in Eighty Days', 'Jules Verne', 62832, '8e380bd08d5c68fc98c107d88eb8e08de8b1361a', 'thrills', 'A bet, a deadline and every kind of transport in 1872. Pure fun.'],
  ['homer/the-odyssey/william-cullen-bryant', 'The Odyssey', 'Homer', 119502, 'b0a8b196f6813f15676895ff62ddbd3d6b2cd365', 'myths', 'Ten years trying to get home: monsters, witches and the Trojan horse aftermath.', 'homer_the-odyssey_william-cullen-bryant.epub'],
  ['homer/the-iliad/william-cullen-bryant', 'The Iliad', 'Homer', 155800, 'b77a83c417d741b935f60002618656cb746b251a', 'myths', 'Achilles, Hector and the rage that shaped the Trojan War.', 'homer_the-iliad_william-cullen-bryant.epub'],
  ['anonymous/beowulf/john-lesslie-hall', 'Beowulf', 'Anonymous', 26094, '6987cbdffd469dcc558a5b6485feab5f6015b87b', 'myths', "A hero, a monster and the monster's mum. One of the oldest stories in English."],
  ['thomas-malory/le-morte-darthur', "Le Morte d'Arthur", 'Thomas Malory', 348489, '8f2597146ae8cff6711e004068639d527c9044ee', 'myths', 'King Arthur, Merlin, Lancelot and the Round Table, the classic version.'],
  ['aesop/fables/v-s-vernon-jones', "Aesop's Fables", 'Aesop', 39596, '6d75fbc6472803e49d8dd2e14b2773ff268ec74f', 'myths', 'Tiny stories, big lessons. Read one in 60 seconds.'],
  ['jacob-grimm_wilhelm-grimm/household-tales/margaret-hunt', "Grimms' Fairy Tales", 'The Brothers Grimm', 282868, 'aeb74c0b14a8082b6be7d77df426a448c7a74ec3', 'myths', 'The original fairy tales, before the movies softened them. Much darker than you remember.', 'jacob-grimm-wilhelm-grimm_household-tales_margaret-hunt.epub'],
  ['jane-austen/pride-and-prejudice', 'Pride and Prejudice', 'Jane Austen', 121970, '495dd49502f1fd5609a27a16f5af2f0a387accb4', 'classics', 'The enemies-to-lovers story everyone else is copying.'],
  ['f-scott-fitzgerald/the-great-gatsby', 'The Great Gatsby', 'F. Scott Fitzgerald', 48465, '399c03297cdb569cde0a0e487576c5fc3ca96ed3', 'classics', 'Parties, money and a man reinventing himself. Short and razor sharp.'],
  ['oscar-wilde/the-picture-of-dorian-gray', 'The Picture of Dorian Gray', 'Oscar Wilde', 79057, 'dd3646f331ad1bb43a4085a8a343cd57fd114d9b', 'classics', 'He stays young and beautiful. His portrait does not. A story about image, before filters.'],
  ['oscar-wilde/the-importance-of-being-earnest', 'The Importance of Being Earnest', 'Oscar Wilde', 20536, '62bea6a8da03c34f32b33a92c83c51047ca397ab', 'classics', 'A play so witty it reads like a group chat. Done in about an hour.'],
  ['charles-dickens/a-tale-of-two-cities', 'A Tale of Two Cities', 'Charles Dickens', 136359, '8052b8e19157f995c2fe4aa4e6b0ae93bb31d75f', 'classics', '"It was the best of times, it was the worst of times." London, Paris and the French Revolution.'],
  ['victor-hugo/les-miserables/isabel-f-hapgood', 'Les Misérables', 'Victor Hugo', 559207, 'd24bd5229513305c563c9f12fc84b7f3408c4d15', 'classics', 'A stolen loaf of bread, a lifetime of being hunted and one of the biggest hearts in fiction.'],
  ['lewis-carroll/alices-adventures-in-wonderland/john-tenniel', "Alice's Adventures in Wonderland", 'Lewis Carroll', 26738, '6646aa82efefe0c673971c9df73c778c6f87d383', 'classics', 'The original rabbit hole. Weirder and funnier than you think.'],
  ['rudyard-kipling/the-jungle-book', 'The Jungle Book', 'Rudyard Kipling', 50969, '4d3d870b2c7a93b6d2fdb83776d22b4451cde89b', 'classics', 'Mowgli, Baloo and Shere Khan, plus stories the films left out.'],
  ['daniel-defoe/the-life-and-adventures-of-robinson-crusoe', 'Robinson Crusoe', 'Daniel Defoe', 121071, 'c86d59a7939558e327818543f284ec5b64f9bd93', 'classics', 'Shipwrecked alone for decades. The original survival story.'],
  ['jonathan-swift/gullivers-travels', "Gulliver's Travels", 'Jonathan Swift', 104058, 'b4a2953e3ddcd5f242f32bd2c36214859cdb5486', 'classics', 'Tiny people, giants and talking horses. Secretly a savage satire.'],
  ['john-bunyan/the-pilgrims-progress', "The Pilgrim's Progress", 'John Bunyan', 109707, 'd0b2a2d438f2e0169f4cc5e417bfeec4951997a3', 'faith', 'Written partly in prison, it became one of the most widely read Christian books ever.'],
  ['thomas-a-kempis/the-imitation-of-christ/william-benham', 'The Imitation of Christ', 'Thomas à Kempis', 62787, '87cda0dc82762a1630f0878d6cd9af34f264f092', 'faith', 'Short devotional chapters that have been read daily for about 600 years.'],
  ['kahlil-gibran/the-prophet', 'The Prophet', 'Kahlil Gibran', 12329, '49de4d87a6eba5378a56c6664272cfe7f5e50dea', 'faith', 'Poetic reflections on love, work, joy and sorrow. Under an hour to read, a lifetime to think about.'],
];

export const CATALOG: CatalogBook[] = RAW_CATALOG.map(
  ([path, title, author, words, coverHash, shelf, hook, downloadFile]) => ({
    path,
    title,
    author,
    words,
    coverHash,
    shelf,
    hook,
    downloadFile,
  }),
);

export const SHELVES: ShelfDef[] = [
  {id: 'history', title: 'History that hits different', description: 'Empires, wars, pirates and survival. True stories wilder than fiction.'},
  {id: 'africa', title: 'Africa and the Black experience', description: 'First-hand stories of courage, freedom and genius.'},
  {id: 'quick', title: 'Quick reads, big impact', description: 'Finish in an afternoon. Under three hours each.'},
  {id: 'mind', title: 'Mind expanders', description: 'Old wisdom that still slaps.'},
  {id: 'thrills', title: 'Thrillers, monsters and adventure', description: 'The originals behind the movies.'},
  {id: 'myths', title: 'Myths and legends', description: 'The stories every other story borrows from.'},
  {id: 'classics', title: 'Big classics, zero homework energy', description: 'The famous ones, minus the exam stress.'},
  {id: 'faith', title: 'Faith and meaning', description: 'Books readers have returned to for centuries.'},
];

export function bookFileName(entry: CatalogBook): string {
  return entry.downloadFile ?? `${entry.path.split('/').join('_')}.epub`;
}

export function bookDownloadUrl(entry: CatalogBook): string {
  return `${STANDARD_EBOOKS_ORIGIN}/ebooks/${entry.path}/downloads/${bookFileName(entry)}?source=download`;
}

export function bookPageUrl(entry: CatalogBook): string {
  return `${STANDARD_EBOOKS_ORIGIN}/ebooks/${entry.path}`;
}

export function coverSrc(entry: CatalogBook): string {
  return `${STANDARD_EBOOKS_ORIGIN}/images/covers/${entry.path.split('/').slice(0, 2).join('_')}/${entry.coverHash}/cover.jpg`;
}

export function readTime(words: number): string {
  const minutes = Math.round(words / 230);
  if (minutes < 60) return `${minutes} min read`;
  const hours = Math.round(minutes / 60);
  return hours > 40 ? `${hours} hr epic` : `${hours} hr read`;
}

export function shelfBooks(id: ShelfId): CatalogBook[] {
  if (id === 'quick') {
    return CATALOG.filter((entry) => entry.words < 41000).sort((a, b) => a.words - b.words);
  }
  return CATALOG.filter((entry) => entry.shelf === id);
}

const RELATED_RULES: ReadonlyArray<readonly [RegExp, string]> = [
  [/\b(rome|roman|caesar|gaul)\b/i, 'julius-caesar'],
  [/\b(athens|sparta|peloponnes)\b/i, 'thucydides'],
  [/\bpirat/i, 'captain-charles-johnson'],
  [/\b(antarctic|shackleton|endurance)\b/i, 'ernest-shackleton'],
  [/\b(slave|slavery|abolition|equiano)\b/i, 'olaudah-equiano'],
  [/\b(french revolution|bastille)\b/i, 'charles-dickens'],
  [/\b(russian revolution|bolshevik|lenin)\b/i, 'john-reed'],
  [/\b(darwin|evolution|galápagos|galapagos)\b/i, 'charles-darwin/the-origin'],
  [/\b(world war i|first world war|western front|somme)\b/i, 'ernst-junger'],
  [/\b(arab revolt|ottoman)\b/i, 't-e-lawrence'],
  [/\b(gutenberg|printing)\b/i, 'charles-dickens/a-tale'],
  [/\b(constitution of the united states|founding fathers|hamilton)\b/i, 'alexander-hamilton'],
  [/\b(troy|trojan|homer)\b/i, 'homer/the-iliad'],
  [/\b(napoleon)\b/i, 'alexandre-dumas/the-count'],
];

export function relatedBook(text: string): CatalogBook | null {
  const rule = RELATED_RULES.find(([pattern]) => pattern.test(text));
  if (!rule) return null;
  return CATALOG.find((entry) => entry.path.startsWith(rule[1])) ?? null;
}
