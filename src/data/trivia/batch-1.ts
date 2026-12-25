// Batch 1: sports, music, food-drink, weird-facts.
import type { TriviaQuestion } from './types';

export const batch1: TriviaQuestion[] = [
  // Sports
  { id: 'b1-001', category: 'sports', question: "Wayne Gretzky won all four of his Stanley Cups with which team?", choices: ["Los Angeles Kings", "New York Rangers", "St. Louis Blues", "Edmonton Oilers"], answer: 3 },
  { id: 'b1-003', category: 'sports', question: "Who hit the walk-off home run to win the 1993 World Series for the Blue Jays?", choices: ["Joe Carter", "Roberto Alomar", "Jose Bautista", "Paul Molitor"], answer: 0 },
  { id: 'b1-004', category: 'sports', question: "The \"Fosbury Flop\" is a technique used in which event?", choices: ["Pole vault", "Diving", "Gymnastics", "High jump"], answer: 3 },
  { id: 'b1-005', category: 'sports', question: "Which country did Germany beat 7-1 in the 2014 World Cup semifinal?", choices: ["Argentina", "Brazil", "Netherlands", "France"], answer: 1 },
  { id: 'b1-006', category: 'sports', question: "In golf, what is it called when you score three under par on a single hole?", choices: ["Albatross", "Eagle", "Condor", "Birdie"], answer: 0 },
  { id: 'b1-007', category: 'sports', question: "Which minor league baseball team did Michael Jordan play for in 1994?", choices: ["Toledo Mud Hens", "Durham Bulls", "Birmingham Barons", "Memphis Redbirds"], answer: 2 },
  { id: 'b1-008', category: 'sports', question: "Which NFL team lost four Super Bowls in a row in the early 1990s?", choices: ["Minnesota Vikings", "Denver Broncos", "Cincinnati Bengals", "Buffalo Bills"], answer: 3 },
  { id: 'b1-009', category: 'sports', question: "What was Usain Bolt's 100m world record time set in Berlin in 2009?", choices: ["9.58 seconds", "9.63 seconds", "9.69 seconds", "9.72 seconds"], answer: 0 },
  { id: 'b1-010', category: 'sports', question: "Sidney Crosby's \"Golden Goal\" at the 2010 Vancouver Olympics came against which country?", choices: ["Sweden", "United States", "Russia", "Finland"], answer: 1 },
  { id: 'b1-011', category: 'sports', question: "How much was Shohei Ohtani's 10-year contract with the Dodgers signed in 2023?", choices: ["$500 million", "$600 million", "$700 million", "$800 million"], answer: 2 },
  { id: 'b1-012', category: 'sports', question: "How many Super Bowl rings did Tom Brady win in his career?", choices: ["5", "6", "8", "7"], answer: 3 },
  { id: 'b1-013', category: 'sports', question: "How long is an official marathon?", choices: ["40 km", "42.195 km", "44.5 km", "45 km"], answer: 1 },

  // Music
  { id: 'b1-014', category: 'music', question: "What was Drake's debut studio album, released in 2010?", choices: ["Take Care", "Nothing Was the Same", "Thank Me Later", "So Far Gone"], answer: 2 },
  { id: 'b1-015', category: 'music', question: "What is The Weeknd's real first name?", choices: ["Abel", "Aubrey", "Shawn", "Jacques"], answer: 0 },
  { id: 'b1-016', category: 'music', question: "Before rapping, Drake acted on which Canadian TV show?", choices: ["Instant Star", "Life with Derek", "Being Erica", "Degrassi: The Next Generation"], answer: 3 },
  { id: 'b1-017', category: 'music', question: "Kendrick Lamar headlined the 2025 Super Bowl halftime show in which city?", choices: ["Las Vegas", "New Orleans", "Miami", "Phoenix"], answer: 1 },
  { id: 'b1-018', category: 'music', question: "One Direction was formed on which TV talent show?", choices: ["The X Factor", "American Idol", "Britain's Got Talent", "The Voice"], answer: 0 },
  { id: 'b1-019', category: 'music', question: "In 2019, how many weeks did Lil Nas X's \"Old Town Road\" spend at No. 1 on the Billboard Hot 100?", choices: ["12", "16", "19", "22"], answer: 2 },
  { id: 'b1-021', category: 'music', question: "Rihanna is from which country?", choices: ["Jamaica", "Barbados", "Trinidad and Tobago", "Bahamas"], answer: 1 },
  { id: 'b1-022', category: 'music', question: "What was Kanye West's debut album, released in 2004?", choices: ["Late Registration", "Graduation", "The College Dropout", "808s & Heartbreak"], answer: 2 },
  { id: 'b1-023', category: 'music', question: "Which rapper's real name is Shawn Carter?", choices: ["Jay-Z", "Nas", "Diddy", "50 Cent"], answer: 0 },
  { id: 'b1-024', category: 'music', question: "Taylor Swift's Eras Tour played its final show in December 2024 in which city?", choices: ["Toronto", "Los Angeles", "London", "Vancouver"], answer: 3 },
  { id: 'b1-025', category: 'music', question: "In 2022, Lizzo played a 200-year-old crystal instrument that belonged to James Madison. What was it?", choices: ["Saxophone", "Flute", "Violin", "Harp"], answer: 1 },
  { id: 'b1-026', category: 'music', question: "Which was the first YouTube video to reach 1 billion views, in 2012?", choices: ["Baby", "Party Rock Anthem", "Gangnam Style", "Charlie Bit My Finger"], answer: 2 },

  // Food & drink
  { id: 'b1-027', category: 'food-drink', question: "Hawaiian pizza was invented in which country?", choices: ["Canada", "United States", "Italy", "Australia"], answer: 0 },
  { id: 'b1-028', category: 'food-drink', question: "Marzipan is made mainly from which nut?", choices: ["Hazelnut", "Cashew", "Pistachio", "Almond"], answer: 3 },
  { id: 'b1-029', category: 'food-drink', question: "The Caesar cocktail was invented in 1969 in which Canadian city?", choices: ["Toronto", "Calgary", "Montreal", "Vancouver"], answer: 1 },
  { id: 'b1-030', category: 'food-drink', question: "The \"wasabi\" served at most sushi spots outside Japan is mostly made from what?", choices: ["Ginger", "Green tea", "Horseradish", "Seaweed"], answer: 2 },
  { id: 'b1-031', category: 'food-drink', question: "Sake is made by fermenting what?", choices: ["Rice", "Barley", "Potatoes", "Plums"], answer: 0 },
  { id: 'b1-032', category: 'food-drink', question: "Tequila is made from which plant?", choices: ["Cactus", "Sugarcane", "Corn", "Blue agave"], answer: 3 },
  { id: 'b1-033', category: 'food-drink', question: "Which spice is the most expensive by weight?", choices: ["Vanilla", "Saffron", "Cardamom", "Cinnamon"], answer: 1 },
  { id: 'b1-035', category: 'food-drink', question: "Eclairs and cream puffs are made with which type of pastry?", choices: ["Choux", "Puff", "Filo", "Shortcrust"], answer: 0 },
  { id: 'b1-036', category: 'food-drink', question: "Gouda cheese comes from which country?", choices: ["Belgium", "Switzerland", "Denmark", "Netherlands"], answer: 3 },
  { id: 'b1-037', category: 'food-drink', question: "Coca-Cola was invented by a pharmacist in 1886 in which city?", choices: ["Chicago", "Atlanta", "New Orleans", "Nashville"], answer: 1 },
  { id: 'b1-038', category: 'food-drink', question: "Which spirit goes in a Moscow Mule?", choices: ["Gin", "Rum", "Vodka", "Whiskey"], answer: 2 },

  // Weird facts
  { id: 'b1-039', category: 'weird-facts', question: "How many hearts does an octopus have?", choices: ["1", "2", "3", "8"], answer: 2 },
  { id: 'b1-040', category: 'weird-facts', question: "What colour is a polar bear's skin under its fur?", choices: ["White", "Pink", "Grey", "Black"], answer: 3 },
  { id: 'b1-041', category: 'weird-facts', question: "What is a group of crows called?", choices: ["A murder", "A parliament", "A gaggle", "A pride"], answer: 0 },
  { id: 'b1-042', category: 'weird-facts', question: "Which of these is botanically a berry?", choices: ["Strawberry", "Banana", "Raspberry", "Blackberry"], answer: 1 },
  { id: 'b1-043', category: 'weird-facts', question: "What shape is wombat poop?", choices: ["Spiral", "Star", "Cube", "Pyramid"], answer: 2 },
  { id: 'b1-044', category: 'weird-facts', question: "The shortest war in recorded history (1896) lasted under an hour. Who fought Britain?", choices: ["Portugal", "Fiji", "Iceland", "Zanzibar"], answer: 3 },
  { id: 'b1-045', category: 'weird-facts', question: "What is arachibutyrophobia the fear of?", choices: ["Spiders in your food", "Peanut butter sticking to the roof of your mouth", "Eating nuts", "Chewing loudly"], answer: 1 },
  { id: 'b1-046', category: 'weird-facts', question: "Which food has been found still edible in ancient Egyptian tombs?", choices: ["Honey", "Bread", "Dates", "Cheese"], answer: 0 },
  { id: 'b1-047', category: 'weird-facts', question: "What is the national animal of Scotland?", choices: ["Lion", "Stag", "Unicorn", "Golden eagle"], answer: 2 },
  { id: 'b1-048', category: 'weird-facts', question: "Why are flamingos pink?", choices: ["Sunburn", "Genetics", "Mud baths", "Their diet"], answer: 3 },
  { id: 'b1-049', category: 'weird-facts', question: "Which animal holds hands while sleeping so they don't drift apart?", choices: ["Penguins", "Sea otters", "Seals", "Beavers"], answer: 1 },
  { id: 'b1-050', category: 'weird-facts', question: "What is the dot over a lowercase \"i\" called?", choices: ["A tittle", "A kern", "A pip", "A glyph"], answer: 0 },
  { id: 'b1-051', category: 'sports', question: "In bowling, what is three strikes in a row called?", choices: ["Hat trick", "Triple", "Turkey", "Clean sweep"], answer: 2 },
  { id: 'b1-052', category: 'music', question: "Which artist released the album \"21\" in 2011?", choices: ["Adele", "Rihanna", "Katy Perry", "Lana Del Rey"], answer: 0 },
  { id: 'b1-053', category: 'food-drink', question: "Which country grows most of the world's vanilla?", choices: ["Mexico", "Indonesia", "India", "Madagascar"], answer: 3 },
  { id: 'b1-054', category: 'weird-facts', question: "What is a group of flamingos called?", choices: ["A parade", "A flamboyance", "A blush", "A congress"], answer: 1 },
];
