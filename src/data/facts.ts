export interface OfflineFact {
  year: number;
  text: string;
  emoji: string;
}

const RAW_FACTS: ReadonlyArray<readonly [year: number, text: string, emoji: string]> = [
  [-30, 'Cleopatra lived closer in time to the Moon landing than to the building of the Great Pyramid of Giza.', '🏛️'],
  [1096, 'Teaching was already happening at Oxford by 1096, more than 200 years before the Aztec capital Tenochtitlan was founded in 1325.', '🎓'],
  [1324, 'Mansa Musa of Mali passed through Cairo on pilgrimage with so much gold, and gave so much away, that writers said its value there dropped for years.', '👑'],
  [859, 'Fatima al-Fihri founded al-Qarawiyyin in Fez, Morocco, in 859. It is often described as the oldest university still operating.', '📚'],
  [1896, 'The Anglo-Zanzibar War on 27 August 1896 is often called the shortest war in history. It was over in under an hour.', '⏱️'],
  [1896, 'On 1 March 1896 Ethiopia defeated an invading Italian army at the Battle of Adwa and kept its independence.', '🇪🇹'],
  [1900, 'In 1900 Yaa Asantewaa, queen mother of Ejisu, led the Asante war against the British known as the War of the Golden Stool.', '🛡️'],
  [1914, 'Northern and Southern Nigeria were joined into one colony in 1914 under Frederick Lugard.', '🗺️'],
  [1960, 'Nigeria became independent from Britain on 1 October 1960.', '🇳🇬'],
  [1897, 'The name "Nigeria" was first suggested in 1897 by journalist Flora Shaw in The Times.', '📰'],
  [1789, 'Olaudah Equiano, who wrote that he was born in Igboland, published his life story in 1789. It became a bestseller and a weapon against the slave trade.', '✊🏾'],
  [1876, 'Vikings did not wear horned helmets in battle. The look became popular after costumes for a Wagner opera production in 1876.', '🪖'],
  [1915, "In 1915 Shackleton's ship Endurance was crushed by Antarctic ice. Every one of the 28 men survived.", '🧊'],
  [1932, 'In 1932 Australia sent soldiers with machine guns against emus damaging farms. The emus mostly won. It is known as the Great Emu War.', '🐦'],
  [1843, 'Ada Lovelace published what is considered the first computer program in 1843, for a machine that was never fully built.', '💻'],
  [1455, 'Johannes Gutenberg printed his famous Bible around 1455. Project Gutenberg, the free ebook library, is named after him.', '🖨️'],
  [-75, 'As a young man around 75 BC, Julius Caesar was kidnapped by pirates. Plutarch says he told them to raise his ransom, then later came back and punished them.', '🏴‍☠️'],
  [1897, 'In 1897 British forces looted thousands of artworks from Benin City, now known as the Benin Bronzes. Some have since been returned to Nigeria.', '🗿'],
  [2012, 'When militants occupied Timbuktu in 2012 and 2013, librarians secretly smuggled hundreds of thousands of old manuscripts to safety.', '📜'],
  [1922, "Howard Carter opened Tutankhamun's tomb in Egypt in November 1922, one of the most famous finds in archaeology.", '⚱️'],
  [1969, 'Apollo 11 landed on the Moon on 20 July 1969. Its guidance computer had about 4 KB of working memory, a tiny fraction of any phone today.', '🌕'],
  [1928, 'Alexander Fleming discovered penicillin in 1928 after noticing mould killing bacteria in a dish he had left out.', '🧫'],
  [1953, 'In 1953 Edmund Hillary and Tenzing Norgay became the first people confirmed to reach the top of Mount Everest.', '🏔️'],
  [1963, 'The Organisation of African Unity, which became the African Union, was founded in Addis Ababa in 1963.', '🌍'],
];

export const FACTS: OfflineFact[] = RAW_FACTS.map(([year, text, emoji]) => ({
  year,
  text,
  emoji,
}));
