import type { SkillId } from '../types.ts';

/** Short windows that open on the map. Templates are data only. `{area}` is the neighborhood, `{city}` and `{mayor}` a neighbor, and `{rival}` the
 *  leading opponent. Everyone and everything in them is fictional. */
export interface Fx {
  /** Support on the ground here, on the -1 to 1 scale of the live map. */ ground?: number;
  /** Campaign only: how well voters here know and like you. */ known?: number; like?: number;
  /** In office only: approval here, and across the city. */ here?: number; city?: number;
  /** Campaign only: overall standing, yours and the leading rival's. */ standing?: number; rival?: number;
  volunteers?: number; energy?: number; council?: number;
  /** Metro only: how the neighboring mayor feels about you. */ tie?: number;
}
export interface MomentOption {
  id: string; label: string; detail: string;
  /** You travel there yourself, so you must be able to arrive before time runs out. */ go?: boolean;
  /** Dollars at Olathe prices, from the campaign or the Mayor's Office. */ cost?: number;
  /** The skill that decides it, or none when the result is certain. */ test?: SkillId; ease?: number;
  good: Fx; goodText: string; bad?: Fx; badText?: string;
}
export interface MomentTemplate {
  id: string; /** The last four are a race across the state, the governor's office, Congress and a race for president. */ when: 'race' | 'office' | 'storm' | 'metro' | 'state-race' | 'state' | 'us' | 'us-race'; title: string; text: string; days: number; tone: 'chance' | 'threat';
  options: MomentOption[]; lapse: Fx; lapseText: string;
}
export const MOMENTS: MomentTemplate[] = [
  { id: 'viral-clip', when: 'race', title: 'A clip of you is spreading in {area}', text: 'Ten seconds of a longer answer make you sound careless. Neighbors are sharing it.', days: 3, tone: 'threat', options: [
    { id: 'go', label: 'Go there and answer in person', detail: 'Stand on the corner and take every question.', go: true, test: 'speaking', ease: 0.2, good: { ground: 0.16, like: 0.07, known: 0.05 }, goodText: 'People stayed to talk. The new clip is better than the old one.', bad: { ground: -0.05, known: 0.04 }, badText: 'The crowd was tougher than you hoped, but you showed up.' },
    { id: 'post', label: 'Post the full answer', detail: 'Let people judge the whole thing.', good: { ground: -0.02, known: 0.02 }, goodText: 'It calmed things down. Some people never saw it.' },
    { id: 'hit', label: 'Turn it on {rival}', detail: 'Ask why their team cut the video.', test: 'negotiation', ease: 0.05, good: { rival: -0.05, ground: 0.06 }, goodText: 'Reporters started asking {rival} about the edit.', bad: { standing: -0.04, ground: -0.08 }, badText: 'It looked like an excuse, and the clip got a second day.' }],
    lapse: { ground: -0.14, like: -0.05 }, lapseText: 'You said nothing, so the clip spoke for you.' },
  { id: 'crowd', when: 'race', title: 'A crowd is gathering in {area}', text: 'A closed grocery store has brought out more than a hundred people. No candidate has shown up yet.', days: 2, tone: 'chance', options: [
    { id: 'go', label: 'Get there first', detail: 'Listen before you speak.', go: true, test: 'charisma', ease: 0.25, good: { ground: 0.2, like: 0.08, known: 0.08, volunteers: 3 }, goodText: 'You were the first to come. Three people signed up to help.', bad: { ground: 0.05, known: 0.04 }, badText: 'Some thought you came for the cameras. Others were glad you came.' },
    { id: 'crew', label: 'Send water and sign-up sheets', detail: 'Volunteers can be there in an hour.', cost: 250, good: { ground: 0.06, volunteers: 2 }, goodText: 'Two people from the crowd joined your campaign.' }],
    lapse: { ground: -0.1 }, lapseText: '{rival} got there first and gave the only speech.' },
  { id: 'signs', when: 'race', title: 'Your signs are vanishing in {area}', text: 'Forty yard signs disappeared overnight. Supporters are angry and nobody knows who did it.', days: 3, tone: 'threat', options: [
    { id: 'replace', label: 'Replace them by the weekend', detail: 'Quick, plain and a little expensive.', cost: 900, good: { ground: 0.05 }, goodText: 'The signs are back, with a few more than before.' },
    { id: 'go', label: 'Knock on those forty doors', detail: 'Thank each household yourself.', go: true, good: { ground: 0.13, like: 0.05, volunteers: 1 }, goodText: 'Nearly everyone took a new sign, and one asked to volunteer.' },
    { id: 'blame', label: 'Blame {rival} in public', detail: 'You have a hunch and no proof.', test: 'speaking', ease: -0.15, good: { rival: -0.06 }, goodText: '{rival} spent two days denying it.', bad: { standing: -0.06, ground: -0.05 }, badText: 'It was a mowing crew. You had to apologize.' }],
    lapse: { ground: -0.1 }, lapseText: 'The lawns stayed bare and your side went quiet there.' },
  { id: 'defector', when: 'race', title: 'An organizer for {rival} wants to talk', text: 'They run the ground team in {area} and feel ignored. They will decide this week.', days: 3, tone: 'chance', options: [
    { id: 'meet', label: 'Offer them a real role', detail: 'You would be trusting someone new.', test: 'negotiation', ease: 0.15, good: { ground: 0.18, volunteers: 5, rival: -0.02 }, goodText: 'They came over and brought five volunteers.', bad: { ground: -0.06 }, badText: 'They stayed, and told {rival} about your offer.' },
    { id: 'decline', label: 'Wish them well', detail: 'Stay out of the other side’s business.', good: { standing: 0.015 }, goodText: 'Word got around that you handled it fairly.' }],
    lapse: { ground: -0.04 }, lapseText: 'They took your silence as an answer and recommitted.' },
  { id: 'forum', when: 'race', title: 'Last-minute forum in {area}', text: 'A tenants’ group has one open chair on stage. {rival} has already said yes.', days: 2, tone: 'chance', options: [
    { id: 'go', label: 'Take the chair', detail: 'No time to prepare.', go: true, test: 'speaking', ease: 0.1, good: { ground: 0.15, known: 0.08, like: 0.06, rival: -0.02 }, goodText: 'You held your own, and the room noticed.', bad: { ground: -0.06, known: 0.05 }, badText: '{rival} was better prepared, and it showed.' },
    { id: 'letter', label: 'Send written answers', detail: 'Safe and easy to miss.', good: { ground: -0.02, known: 0.01 }, goodText: 'The host read two of your answers aloud.' }],
    lapse: { ground: -0.13 }, lapseText: 'The empty chair had your name on it.' },
  { id: 'airwaves', when: 'race', title: 'Your ads are being drowned out in {area}', text: '{rival} bought the bus stops and the local radio hour this week.', days: 3, tone: 'threat', options: [
    { id: 'match', label: 'Buy the morning radio slots', detail: 'Meet them head on.', cost: 2200, good: { ground: 0.09, known: 0.06 }, goodText: 'People heard both of you, and your spot was funnier.' },
    { id: 'phones', label: 'Phone every supporter there', detail: 'Slow, personal and free.', test: 'charisma', ease: 0.2, good: { ground: 0.09, energy: -6 }, goodText: 'It took three evenings, and people picked up.', bad: { ground: -0.03, energy: -6 }, badText: 'Most calls went to voicemail.' }],
    lapse: { ground: -0.12 }, lapseText: 'For a week there was only one name in the air.' },
  { id: 'heckler', when: 'race', title: 'A town hall in {area} turns loud', text: 'Two groups are shouting over each other and your team is asking what to do.', days: 2, tone: 'threat', options: [
    { id: 'go', label: 'Walk in and take the microphone', detail: 'Give each side five minutes.', go: true, test: 'trust', ease: 0.15, good: { ground: 0.17, like: 0.07, standing: 0.02 }, goodText: 'It ended with handshakes. That is what people remember.', bad: { ground: -0.08 }, badText: 'You could not settle it, and it ran until midnight.' },
    { id: 'end', label: 'End it early and follow up', detail: 'Promise a call to everyone who signed in.', good: { ground: -0.03, energy: -3 }, goodText: 'You made the calls. Tempers cooled.' }],
    lapse: { ground: -0.12, standing: -0.01 }, lapseText: 'It broke up badly, and your team took the blame.' },
  { id: 'block-party', when: 'race', title: 'A block party in {area} needs a sponsor', text: 'The money fell through two days before the event. Half the neighborhood will be there.', days: 2, tone: 'chance', options: [
    { id: 'sponsor', label: 'Cover the cost', detail: 'Your name goes on the banner.', cost: 1300, good: { ground: 0.12, known: 0.07 }, goodText: 'The party went ahead, and everyone knew who helped.' },
    { id: 'cook', label: 'Bring your team and cook', detail: 'You, a grill and a long line.', go: true, good: { ground: 0.12, like: 0.05, energy: -6 }, goodText: 'You served two hundred people and heard every complaint on the block.' }],
    lapse: { ground: -0.05 }, lapseText: '{rival} found a sponsor.' },

  { id: 'bus-cut', when: 'office', title: 'Riders are stranded in {area}', text: 'A route changed without notice. Forty people are at the stop and a camera crew is on the way.', days: 2, tone: 'threat', options: [
    { id: 'go', label: 'Go and stand at the stop', detail: 'Get the facts and call the agency from there.', go: true, test: 'crisis', ease: 0.2, good: { ground: 0.18, here: 0.05, city: 0.004 }, goodText: 'The route was back by evening, and people saw you make the call.', bad: { ground: -0.04, here: -0.01 }, badText: 'You had no answer yet, and said so.' },
    { id: 'vans', label: 'Hire vans for the week', detail: 'A fix, not an answer.', cost: 6000, good: { ground: 0.07, here: 0.02 }, goodText: 'Everyone got to work. The agency owes you one.' }],
    lapse: { ground: -0.15, here: -0.035 }, lapseText: 'The story led the evening news without you in it.' },
  { id: 'rumor', when: 'office', title: 'A rumor is running through {area}', text: 'People believe the city plans to close their library. {rival} is repeating it. There is no such plan.', days: 3, tone: 'threat', options: [
    { id: 'go', label: 'Hold an open meeting there tonight', detail: 'Bring the real budget page.', go: true, test: 'trust', ease: 0.25, good: { ground: 0.17, here: 0.045 }, goodText: 'You put the page on the wall. {rival} dropped the subject.', bad: { ground: -0.05, here: -0.01 }, badText: 'Not everyone believed you.' },
    { id: 'flyer', label: 'Send a plain letter to every home', detail: 'Two sentences and a phone number.', cost: 3500, good: { ground: 0.05, here: 0.015 }, goodText: 'The calls stopped after a few days.' },
    { id: 'call', label: 'Call {rival} out by name', detail: 'Ask for proof in public.', test: 'speaking', ease: 0, good: { ground: 0.09, city: 0.008 }, goodText: '{rival} had no proof to show.', bad: { ground: -0.1, city: -0.008 }, badText: 'It became a feud, and the rumor spread further.' }],
    lapse: { ground: -0.17, here: -0.04 }, lapseText: 'By the weekend people were signing a petition to save a library nobody was closing.' },
  { id: 'crossing', when: 'office', title: 'A bad crossing in {area}', text: 'A driver hit a cyclist at a corner residents had warned about. The cyclist will recover.', days: 3, tone: 'threat', options: [
    { id: 'go', label: 'Walk the corner with neighbors', detail: 'Hear it where it happened.', go: true, good: { ground: 0.14, here: 0.035, energy: -3 }, goodText: 'You left with a list, and people left with your number.' },
    { id: 'sign', label: 'Pay for temporary barriers', detail: 'Up by Friday, from your office budget.', cost: 7500, good: { ground: 0.09, here: 0.03 }, goodText: 'Drivers slowed down the same day.' }],
    lapse: { ground: -0.14, here: -0.04 }, lapseText: 'Neighbors painted their own crosswalk and invited the press.' },
  { id: 'shop', when: 'office', title: 'A beloved shop in {area} may close', text: 'The owner of a sixty-year-old hardware store has a buyer who wants it gone.', days: 4, tone: 'chance', options: [
    { id: 'go', label: 'Sit down with the owner', detail: 'See if there is another way.', go: true, test: 'negotiation', ease: 0.2, good: { ground: 0.18, here: 0.045 }, goodText: 'A nephew is taking over. There is a line out the door.', bad: { ground: 0.03, here: 0.005 }, badText: 'The store is closing, but the family thanked you for trying.' },
    { id: 'saturday', label: 'Ask the city to shop there Saturday', detail: 'A short video from the front step.', test: 'charisma', ease: 0.1, good: { ground: 0.1, here: 0.02, city: 0.004 }, goodText: 'They sold out of rakes. Nobody knows why it was rakes.', bad: { ground: -0.02 }, badText: 'A few dozen people came. It was not enough.' }],
    lapse: { ground: -0.07, here: -0.015 }, lapseText: 'The sign came down without anyone from city hall there.' },
  { id: 'council-split', when: 'office', title: 'Two council members are feuding over {area}', text: 'A shouting match in the hallway is about to become a story. Both want you on their side.', days: 3, tone: 'threat', options: [
    { id: 'room', label: 'Put them in a room and shut the door', detail: 'Nobody leaves without a plan.', test: 'negotiation', ease: 0.2, good: { council: 0.05, ground: 0.05 }, goodText: 'They came out with a deal and a joke at your expense.', bad: { council: -0.04 }, badText: 'They agreed on one thing: you should have stayed out of it.' },
    { id: 'wait', label: 'Let them work it out', detail: 'Not every fight is yours.', good: { council: -0.01 }, goodText: 'It blew over, more or less.' }],
    lapse: { council: -0.03, ground: -0.04 }, lapseText: 'The story ran, and it said you were not available.' },
  { id: 'film-crew', when: 'office', title: 'A film crew wants to shoot in {area}', text: 'They will hire locally and block two streets. They need an answer now.', days: 2, tone: 'chance', options: [
    { id: 'yes', label: 'Welcome them, with rules', detail: 'Local hires first and quiet after ten.', test: 'administration', ease: 0.25, good: { ground: 0.12, here: 0.03, city: 0.004 }, goodText: 'Cafés had their best week in years.', bad: { ground: -0.06, here: -0.015 }, badText: 'They broke the noise rule twice.' },
    { id: 'no', label: 'Say no, kindly', detail: 'The streets are busy enough.', good: { ground: 0.01 }, goodText: 'A few people were disappointed. Most did not notice.' }],
    lapse: { ground: -0.03 }, lapseText: 'They gave up waiting and went to the next town.' },
  { id: 'youth', when: 'office', title: 'Students walked out in {area}', text: 'Two hundred teenagers want to talk about safety on their route to school.', days: 2, tone: 'chance', options: [
    { id: 'go', label: 'Meet them on the steps', detail: 'No podium.', go: true, test: 'charisma', ease: 0.2, good: { ground: 0.18, here: 0.04 }, goodText: 'They asked better questions than the council does.', bad: { ground: 0.02 }, badText: 'They wanted dates, and you did not have them.' },
    { id: 'invite', label: 'Invite five of them to city hall', detail: 'Next week, with the traffic engineer.', good: { ground: 0.06, here: 0.015 }, goodText: 'Five came, and brought a map.' }],
    lapse: { ground: -0.1, here: -0.025 }, lapseText: 'They went home thinking nobody was listening.' },
  { id: 'ambush', when: 'office', title: '{rival} is holding a rally in {area}', text: 'They say you have forgotten this side of town. The street is filling up.', days: 2, tone: 'threat', options: [
    { id: 'go', label: 'Turn up and shake hands', detail: 'Unplanned, unarmed and on camera.', go: true, test: 'trust', ease: 0.1, good: { ground: 0.2, here: 0.04 }, goodText: 'Nobody expected you. The photo shows you laughing with their front row.', bad: { ground: -0.09, here: -0.01 }, badText: 'They were ready for you, and the chant was catchy.' },
    { id: 'list', label: 'Publish what you did there', detail: 'A list, with addresses.', test: 'administration', ease: 0.15, good: { ground: 0.07 }, goodText: 'People checked, and it was true.', bad: { ground: -0.04 }, badText: 'The list was shorter than you remembered.' }],
    lapse: { ground: -0.18, here: -0.03 }, lapseText: '{rival} had the street and the microphone to themselves.' },

  { id: 'storm-shift', when: 'storm', title: 'Water is rising again in {area}', text: 'A second band of rain is an hour out. Crews can protect one side of the creek.', days: 2, tone: 'threat', options: [
    { id: 'go', label: 'Go and lead the sandbag line', detail: 'Neighbors will follow you.', go: true, test: 'crisis', ease: 0.25, good: { ground: 0.24, here: 0.06, city: 0.01 }, goodText: 'The line held. Someone put a jacket on you at three in the morning.', bad: { ground: 0.06, here: 0.01 }, badText: 'The water won, but nobody faced it alone.' },
    { id: 'pumps', label: 'Rent every pump in the county', detail: 'From your office budget.', cost: 9000, good: { ground: 0.12, here: 0.035 }, goodText: 'The pumps ran all night and the street stayed open.' }],
    lapse: { ground: -0.2, here: -0.05 }, lapseText: 'Eleven basements flooded while people waited for word.' },
  { id: 'storm-shelter', when: 'storm', title: 'The shelter in {area} is full', text: 'Families are sleeping in cars outside.', days: 2, tone: 'threat', options: [
    { id: 'church', label: 'Call every church and gym', detail: 'You know who will pick up.', test: 'trust', ease: 0.3, good: { ground: 0.17, here: 0.045 }, goodText: 'A gym opened in forty minutes. Someone brought pancakes.', bad: { ground: -0.03 }, badText: 'You found space for half of them.' },
    { id: 'rooms', label: 'Pay for motel rooms', detail: 'From your office budget.', cost: 8000, good: { ground: 0.12, here: 0.04 }, goodText: 'Everyone had a bed by midnight.' }],
    lapse: { ground: -0.18, here: -0.05 }, lapseText: 'The photo of the parked cars ran everywhere.' },

  { id: 'aid-call', when: 'metro', title: '{city} is asking for help', text: 'A water main burst under their busiest street. {mayor} wants your crews tonight.', days: 2, tone: 'chance', options: [
    { id: 'send', label: 'Send the crews now', detail: 'Overtime comes out of your office budget.', cost: 6000, good: { tie: 0.26, city: 0.003 }, goodText: '{mayor} came out to thank your crews by name.' },
    { id: 'half', label: 'Send two trucks', detail: 'Keep the rest home in case.', good: { tie: 0.1 }, goodText: 'It was enough to matter, and {mayor} noticed.' },
    { id: 'no', label: 'Say you are stretched thin', detail: 'You have your own streets to run.', test: 'trust', ease: 0.1, good: { tie: -0.02 }, goodText: '{mayor} understood.', bad: { tie: -0.16 }, badText: '{mayor} will remember the answer.' }],
    lapse: { tie: -0.18 }, lapseText: '{mayor} never heard back from you.' },
  { id: 'credit', when: 'metro', title: '{mayor} is taking credit for your work', text: 'They told a business lunch that {city} brought those new jobs to {area}.', days: 3, tone: 'threat', options: [
    { id: 'laugh', label: 'Make a joke of it', detail: 'Correct the record and keep the friendship.', test: 'speaking', ease: 0.15, good: { city: 0.008, ground: 0.08, tie: 0.04 }, goodText: 'Your line got the laugh, and {mayor} called to say sorry.', bad: { tie: -0.08 }, badText: 'The joke came out sharper than you meant.' },
    { id: 'facts', label: 'Publish the signed papers', detail: 'Nobody can argue with a date.', good: { city: 0.01, ground: 0.08, tie: -0.16 }, goodText: 'The facts won. {mayor} did not enjoy it.' },
    { id: 'let', label: 'Let them have it', detail: 'Favors are worth more than headlines.', good: { tie: 0.14, city: -0.006 }, goodText: '{mayor} knows what you did, and owes you one.' }],
    lapse: { city: -0.008, ground: -0.06 }, lapseText: 'The story ran their way.' },
  { id: 'border-road', when: 'metro', title: 'A road at the {city} line is closing', text: 'They plan to shut it for repairs on Monday. Drivers in {area} just found out.', days: 3, tone: 'threat', options: [
    { id: 'call', label: 'Ask {mayor} to work nights', detail: 'It costs them more, so you will need to be nice.', test: 'negotiation', ease: 0.2, good: { here: 0.04, ground: 0.12, tie: 0.05 }, goodText: 'They moved the work to nights. Few people noticed the closure.', bad: { here: -0.01, tie: -0.04 }, badText: '{mayor} said the contract was already signed.' },
    { id: 'pay', label: 'Pay for the night shift', detail: 'From your office budget.', cost: 7500, good: { here: 0.04, ground: 0.1, tie: 0.1 }, goodText: 'The road stayed open by day, and {mayor} thanked you.' },
    { id: 'press', label: 'Complain on the radio', detail: 'Drivers will hear that you are angry too.', good: { ground: 0.1, here: 0.015, tie: -0.2 }, goodText: 'Drivers cheered. {mayor} turned off the radio.' }],
    lapse: { here: -0.04, ground: -0.12 }, lapseText: 'The line of cars reached the school.' },
  { id: 'joint-press', when: 'metro', title: '{mayor} wants to share a stage', text: 'They are announcing a trail that would join {city} to {area}. Half the cameras in the region will be there.', days: 3, tone: 'chance', options: [
    { id: 'yes', label: 'Stand beside them', detail: 'You share the credit and the cost overruns.', good: { tie: 0.16, city: 0.006, ground: 0.06 }, goodText: 'It was a good photo of two mayors getting along.' },
    { id: 'more', label: 'Ask for your side to go first', detail: 'Your trail would open a season earlier.', test: 'negotiation', ease: 0.05, good: { tie: 0.05, here: 0.05, ground: 0.12 }, goodText: 'Your side breaks ground first. {mayor} was a good sport about it.', bad: { tie: -0.12 }, badText: '{mayor} made the announcement alone.' }],
    lapse: { tie: -0.08 }, lapseText: 'The second chair on the stage stayed empty.' },
  { id: 'water-line', when: 'metro', title: '{city} is running short of water', text: 'A pump failed. {mayor} asks to connect to your system for a week. People in {area} may see lower pressure.', days: 2, tone: 'chance', options: [
    { id: 'yes', label: 'Open the valve', detail: 'Tell your own residents first.', good: { tie: 0.24, here: -0.015 }, goodText: 'It took nine days instead of seven. {mayor} sent a handwritten note.' },
    { id: 'fee', label: 'Open it for a fair price', detail: 'Neighbors pay for water too.', test: 'economics', ease: 0.2, good: { tie: 0.1, city: 0.006 }, goodText: 'They paid without complaint and kept their taps running.', bad: { tie: -0.06 }, badText: '{mayor} thought the price was an insult.' }],
    lapse: { tie: -0.2 }, lapseText: 'They trucked water in and told everyone why.' },
  { id: 'leak', when: 'metro', title: 'Your private plans turned up in {city}', text: 'Someone sent {mayor} your list of sites in {area}. They called to tell you.', days: 3, tone: 'threat', options: [
    { id: 'thank', label: 'Thank them and swap notes', detail: 'Show them a little more, on purpose.', test: 'trust', ease: 0.15, good: { tie: 0.2 }, goodText: 'You both learned something, and neither told the press.', bad: { tie: -0.05, city: -0.004 }, badText: 'What you shared was in the paper by Friday.' },
    { id: 'hunt', label: 'Find out who sent it', detail: 'Your team will have a tense week.', good: { council: 0.02, tie: 0.03, energy: -5 }, goodText: 'It was a forwarded email and an honest mistake.' }],
    lapse: { city: -0.006, tie: -0.05 }, lapseText: 'With no word from you, {mayor} mentioned it to a reporter.' },
  { id: 'game-bet', when: 'metro', title: '{mayor} dares you to a bet', text: 'Your high schools meet on Friday. The losing mayor serves lunch in the other city.', days: 3, tone: 'chance', options: [
    { id: 'yes', label: 'Take the bet', detail: 'Win or lose, people like a good sport.', test: 'charisma', ease: 0.25, good: { tie: 0.14, city: 0.006, ground: 0.05 }, goodText: 'Your side won. {mayor} looks good in an apron.', bad: { tie: 0.12, energy: -4 }, badText: 'You lost, and served four hundred plates in {city}.' },
    { id: 'no', label: 'Send good wishes instead', detail: 'You are busy that week.', good: { tie: -0.02 }, goodText: 'Nobody minded much.' }],
    lapse: { tie: -0.05 }, lapseText: '{mayor} told the crowd that you never answered.' },
  { id: 'bus-line', when: 'metro', title: 'A bus route to {city} is about to end', text: 'Two hundred people in {area} ride it to work. {mayor} will keep it going if you share the cost.', days: 3, tone: 'threat', options: [
    { id: 'split', label: 'Split the cost', detail: 'From your office budget.', cost: 8500, good: { here: 0.04, ground: 0.12, tie: 0.12 }, goodText: 'The route runs on, with a new stop on your side.' },
    { id: 'firms', label: 'Ask employers to chip in', detail: 'They need those workers on time.', test: 'negotiation', ease: 0.1, good: { here: 0.045, ground: 0.12, tie: 0.06 }, goodText: 'Three companies agreed to cover the gap.', bad: { here: -0.02, tie: -0.03 }, badText: 'Only one company answered, and it said no.' }],
    lapse: { here: -0.04, ground: -0.1, tie: -0.04 }, lapseText: 'The last bus ran on Friday with a sign taped to the door.' },
  { id: 'sr-diner', when: 'state-race', title: 'The breakfast crowd in {area}', text: 'A diner in {area} has picked the winner of every big race since 1986. The owner has saved you a stool.', days: 3, tone: 'chance', options: [
    { id: 'go', label: 'Take the stool', detail: 'Two hours of coffee and hard questions.', go: true, test: 'charisma', ease: 0.2, good: { ground: 0.17, known: 0.08, like: 0.07 }, goodText: 'You left with syrup on your sleeve and most of the counter on your side.', bad: { ground: 0.02, known: 0.05 }, badText: 'They were polite. In {area} that is not a compliment.' },
    { id: 'call', label: 'Call in from the road', detail: 'They put you on speakerphone.', good: { known: 0.03, ground: 0.03 }, goodText: 'The line dropped twice, and they laughed about it.' }],
    lapse: { ground: -0.09 }, lapseText: '{rival} took the stool and paid for everyone.' },
  { id: 'sr-plant', when: 'state-race', title: 'A plant in {area} is closing', text: 'Six hundred workers found out by text message. Reporters want to know what you would do.', days: 3, tone: 'threat', options: [
    { id: 'go', label: 'Meet them at the gate', detail: 'They are angry, and they are there at shift change.', go: true, test: 'trust', ease: 0.15, good: { ground: 0.18, like: 0.09, known: 0.06 }, goodText: 'You stayed until the last truck left. People noticed who came.', bad: { ground: -0.05, known: 0.05 }, badText: 'One worker asked what you had ever done for them. You did not have a good answer.' },
    { id: 'plan', label: 'Release a jobs plan', detail: 'Careful, detailed and a little cold.', test: 'economics', ease: 0.1, good: { standing: 0.03, ground: 0.04 }, goodText: 'Two newspapers called it the first serious idea of the race.', bad: { ground: -0.04 }, badText: 'Nobody at the gate read it.' }],
    lapse: { ground: -0.14, like: -0.04 }, lapseText: '{rival} stood at the gate. You put out a statement a week later.' },
  { id: 'sr-paper', when: 'state-race', title: 'The big paper in {area} wants an hour', text: 'The editorial board will question both candidates before it picks one.', days: 3, tone: 'chance', options: [
    { id: 'go', label: 'Sit down with them', detail: 'They have read everything you ever said.', go: true, test: 'administration', ease: 0.1, good: { standing: 0.05, known: 0.05, ground: 0.08 }, goodText: 'They called you ready for the job.', bad: { standing: -0.03 }, badText: 'They called you “still learning.”' },
    { id: 'skip', label: 'Send your record instead', detail: 'A folder does not misspeak.', good: { ground: -0.02 }, goodText: 'They printed that you would not come.' }],
    lapse: { standing: -0.03 }, lapseText: 'The board endorsed {rival} and mentioned your empty chair.' },
  { id: 'sr-tape', when: 'state-race', title: 'An old recording surfaces in {area}', text: 'Ten years ago you made a joke about {area}. {rival} has the tape.', days: 2, tone: 'threat', options: [
    { id: 'go', label: 'Go there and apologize', detail: 'No notes and no excuses.', go: true, test: 'speaking', ease: 0.2, good: { ground: 0.12, like: 0.05, known: 0.07 }, goodText: 'Someone in the back told a worse joke about you. The room was yours after that.', bad: { ground: -0.08 }, badText: 'It sounded rehearsed.' },
    { id: 'laugh', label: 'Tell the joke again, about yourself', detail: 'Risky, and short.', test: 'charisma', good: { ground: 0.08, rival: -0.04 }, goodText: 'It worked. {rival} looked humorless.', bad: { ground: -0.14, standing: -0.03 }, badText: 'It did not work.' }],
    lapse: { ground: -0.2, like: -0.06 }, lapseText: 'The tape ran every hour, and you were nowhere.' },
  { id: 'sr-union', when: 'state-race', title: 'Two thousand nurses meet in {area}', text: 'Their convention starts tomorrow, and a speaker just cancelled.', days: 2, tone: 'chance', options: [
    { id: 'go', label: 'Take the open slot', detail: 'Eleven minutes, right after lunch.', go: true, test: 'speaking', ease: 0.1, good: { ground: 0.12, volunteers: 14, known: 0.05 }, goodText: 'They stood up at the end. Fourteen signed up on the spot.', bad: { ground: 0.01, energy: -5 }, badText: 'You lost them at minute six.' },
    { id: 'booth', label: 'Set up a booth', detail: 'Free coffee and a sign-up sheet.', cost: 1400, good: { volunteers: 6, ground: 0.04 }, goodText: 'Good coffee, six new volunteers.' }],
    lapse: { ground: -0.06 }, lapseText: '{rival} took the slot.' },
  { id: 'sr-fair', when: 'state-race', title: 'It is fair week in {area}', text: 'Prize pigs, fried everything and forty thousand voters. {rival} is entering the pie contest.', days: 3, tone: 'chance', options: [
    { id: 'go', label: 'Enter the pie contest', detail: 'Dignity is optional.', go: true, test: 'endurance', ease: 0.15, good: { ground: 0.18, known: 0.1, energy: -8 }, goodText: 'Second place, blueberry everywhere, and a photo on every phone in the state.', bad: { ground: 0.06, known: 0.08, energy: -10 }, badText: 'You finished last. People liked you for trying.' },
    { id: 'judge', label: 'Offer to judge instead', detail: 'You will disappoint all but one baker.', test: 'negotiation', ease: 0.1, good: { ground: 0.1 }, goodText: 'You gave a speech about crust, and it landed.', bad: { ground: -0.06 }, badText: 'You picked the wrong grandmother.' }],
    lapse: { ground: -0.1 }, lapseText: '{rival} won the ribbon and wore it for a week.' },
  { id: 'sr-money', when: 'state-race', title: 'A wave of outside ads hits {area}', text: 'A group nobody has heard of bought every commercial break this week. All of them are about you.', days: 3, tone: 'threat', options: [
    { id: 'match', label: 'Answer on the same stations', detail: 'Expensive and direct.', cost: 3200, good: { ground: 0.1, known: 0.04 }, goodText: 'Your answer ran right after theirs, and yours was better.' },
    { id: 'trace', label: 'Find out who paid', detail: 'Your team digs for three nights.', test: 'economics', ease: 0.1, good: { rival: -0.06, ground: 0.05 }, goodText: 'The money led to a friend of {rival}. That became the story.', bad: { ground: -0.07, energy: -5 }, badText: 'The trail ended at a mailbox.' }],
    lapse: { ground: -0.16 }, lapseText: 'By Friday people in {area} were repeating the ads word for word.' },

  { id: 'st-walkout', when: 'state', title: 'Teachers walk out in {area}', text: 'Three districts closed this morning. Teachers are marching with signs that have your name on them.', days: 2, tone: 'threat', options: [
    { id: 'go', label: 'Walk with them', detail: 'And hear every word of it.', go: true, test: 'trust', ease: 0.1, good: { here: 0.05, ground: 0.15, city: 0.008 }, goodText: 'You carried a sign for a mile. They went back on Monday.', bad: { here: -0.03 }, badText: 'They asked for a number. You did not have one.' },
    { id: 'talk', label: 'Invite five of them in', detail: 'Coffee, a table and the budget.', test: 'negotiation', ease: 0.1, good: { here: 0.03, city: 0.01 }, goodText: 'They left with a schedule for raises and a phone number that works.', bad: { here: -0.02, council: -0.02 }, badText: 'They left early. Lawmakers complained that you did not call them first.' }],
    lapse: { here: -0.06, city: -0.012, ground: -0.1 }, lapseText: 'The walkout lasted eleven days.' },
  { id: 'st-bridge', when: 'state', title: 'Inspectors close a bridge in {area}', text: 'A crack as long as a car. Thirty thousand people crossed it yesterday.', days: 3, tone: 'threat', options: [
    { id: 'go', label: 'Stand on the riverbank and explain', detail: 'Bring the engineer.', go: true, test: 'administration', ease: 0.2, good: { here: 0.05, ground: 0.12 }, goodText: 'You said what was wrong, what was next and when. People could live with that.', bad: { here: -0.02 }, badText: 'You gave a date, and the engineer winced on camera.' },
    { id: 'ferry', label: 'Pay for buses the long way around', detail: 'Leaves every ten minutes.', cost: 9000, good: { here: 0.035 }, goodText: 'Nobody loved it, and everybody got to work.' }],
    lapse: { here: -0.07, ground: -0.12 }, lapseText: '{rival} filmed an ad on the closed bridge.' },
  { id: 'st-feud', when: 'state', title: 'Two of your allies are feuding over {area}', text: 'Both chair a committee. Both promised {area} the same money. Neither will take your call after the other has.', days: 3, tone: 'threat', options: [
    { id: 'room', label: 'Put them in one room', detail: 'Lock the door if you have to.', test: 'negotiation', ease: 0.1, good: { council: 0.05 }, goodText: 'They came out laughing. You do not want to know why.', bad: { council: -0.04 }, badText: 'They came out worse, and now both blame you.' },
    { id: 'pick', label: 'Back the one with more votes', detail: 'Simple, and remembered.', good: { council: -0.01, here: 0.02 }, goodText: 'One of them owes you. The other will wait.' }],
    lapse: { council: -0.05 }, lapseText: 'The feud spread to the whole building.' },
  { id: 'st-visit', when: 'state', title: 'A famous coach comes home to {area}', text: 'There is a parade on Saturday, and one seat left in the front car.', days: 3, tone: 'chance', options: [
    { id: 'go', label: 'Take the seat', detail: 'Wave, and let them have the day.', go: true, good: { here: 0.03, ground: 0.12 }, goodText: 'You said eleven words and got the biggest cheer of the year.' },
    { id: 'give', label: 'Give the seat to a bus driver', detail: 'One who drove the team for thirty years.', test: 'charisma', ease: 0.25, good: { here: 0.04, city: 0.006 }, goodText: 'The driver cried, the coach cried, and your office phone rang all week.', bad: { here: 0.01 }, badText: 'Nice idea. The driver was on vacation.' }],
    lapse: { ground: -0.05 }, lapseText: '{rival} got the seat.' },
  { id: 'st-water', when: 'state', title: 'Brown water comes out of the taps in {area}', text: 'It is probably safe. Nobody believes the word “probably.”', days: 2, tone: 'threat', options: [
    { id: 'go', label: 'Go there with bottled water', detail: 'Hand it out yourself.', go: true, cost: 5000, good: { here: 0.055, ground: 0.14 }, goodText: 'Eight thousand bottles, and you carried plenty of them.' },
    { id: 'test', label: 'Send the state lab', detail: 'Publish every result the same day.', test: 'crisis', ease: 0.2, good: { here: 0.035, city: 0.006 }, goodText: 'It was iron from an old main, fixed by Thursday.', bad: { here: -0.03 }, badText: 'The first results were wrong, and the correction made it worse.' }],
    lapse: { here: -0.08, city: -0.01 }, lapseText: 'People in {area} still keep a jar of it on the shelf.' },
  { id: 'st-ambush', when: 'state', title: '{rival} is drawing crowds in {area}', text: 'They say the capitol has forgotten this part of the state. The parking lot is full.', days: 2, tone: 'threat', options: [
    { id: 'go', label: 'Show up and take questions', detail: 'Their crowd, your answers.', go: true, test: 'speaking', ease: 0.05, good: { here: 0.05, ground: 0.18 }, goodText: 'You stayed after {rival} left.', bad: { here: -0.03, ground: -0.06 }, badText: 'They cheered every question and booed every answer.' },
    { id: 'road', label: 'Announce a road project there', detail: 'It was already in the plan.', good: { here: 0.015, ground: 0.03 }, goodText: 'It was true, and it was enough for the evening news.' }],
    lapse: { here: -0.04, ground: -0.15 }, lapseText: 'The clip of that crowd is in every one of their videos.' },

  { id: 'us-townhall', when: 'us', title: 'A town hall in {area} is overflowing', text: 'You booked a library room for sixty. Four hundred people came, and some brought drums.', days: 2, tone: 'threat', options: [
    { id: 'go', label: 'Fly home and take every question', detail: 'It will be loud for a while.', go: true, test: 'trust', ease: 0.15, good: { here: 0.055, ground: 0.17 }, goodText: 'You stayed four hours. By the end only one drum was left, and it was keeping time.', bad: { here: -0.02, ground: 0.03 }, badText: 'They booed the answers and thanked you for coming.' },
    { id: 'phone', label: 'Hold it by phone instead', detail: 'Nine thousand people can listen.', test: 'speaking', ease: 0.15, good: { here: 0.02, city: 0.006 }, goodText: 'Nobody could hear the drums.', bad: { here: -0.025 }, badText: 'The line played hold music for eleven minutes.' }],
    lapse: { here: -0.05, ground: -0.14 }, lapseText: '{rival} answered their questions to an empty chair with your name on it.' },
  { id: 'us-base', when: 'us', title: 'An Air Guard base in {area} is on a list', text: 'It is a list of bases to close. Somebody left it on a copier.', days: 3, tone: 'threat', options: [
    { id: 'gen', label: 'Call the general who wrote the list', detail: 'You have one good question.', test: 'negotiation', ease: 0.1, good: { here: 0.05, ground: 0.1 }, goodText: 'The list has been “updated.” Nobody mentions the copier again.', bad: { here: -0.02 }, badText: 'The general said it was only a draft, slowly, twice.' },
    { id: 'go', label: 'Stand at the front gate', detail: 'Bring every mayor within forty miles.', go: true, good: { here: 0.035, ground: 0.12 }, goodText: 'Eleven mayors and one marching band. The list went quiet.' }],
    lapse: { here: -0.07, ground: -0.12 }, lapseText: 'People in {area} read about it in the paper, with a quote from {rival}.' },
  { id: 'us-farm', when: 'us', title: 'Hail flattened the fields around {area}', text: 'Forty miles of it in twenty minutes. The insurance forms are thirty-one pages long.', days: 3, tone: 'chance', options: [
    { id: 'go', label: 'Walk the fields with them', detail: 'Wear boots you do not like.', go: true, test: 'charisma', ease: 0.2, good: { here: 0.05, ground: 0.15 }, goodText: 'You asked good questions and ruined the boots.', bad: { here: 0.01 }, badText: 'Someone asked if you knew what sorghum was. You paused.' },
    { id: 'desk', label: 'Send your staff to fill out the forms', detail: 'Six people, folding tables and a printer.', cost: 4000, good: { here: 0.045 }, goodText: 'Two hundred claims in three days. The printer did not survive.' }],
    lapse: { here: -0.05, ground: -0.08 }, lapseText: 'The deadline passed with half the forms unfinished.' },
  { id: 'us-walk', when: 'us', title: 'A cable show wants you, now', text: 'A camera crew is outside a diner in {area}. The topic is whatever you say first.', days: 2, tone: 'chance', options: [
    { id: 'go', label: 'Do it from the counter', detail: 'With the regulars in the shot.', go: true, test: 'speaking', ease: 0.1, good: { here: 0.02, city: 0.015, ground: 0.1 }, goodText: 'The cook corrected the host on live television. You let it happen.', bad: { city: -0.01 }, badText: 'You called it the wrong diner.' },
    { id: 'pass', label: 'Give the seat to the cook', detail: 'They have opinions about eggs and tariffs.', good: { here: 0.03 }, goodText: 'The cook was better than most of your colleagues.' }],
    lapse: { ground: -0.05 }, lapseText: '{rival} was in the next booth.' },
  { id: 'us-letter', when: 'us', title: 'A letter from {area} goes around', text: 'A widow has waited fourteen months for a benefits check. She wrote to you twice. The second letter is on the news.', days: 3, tone: 'threat', options: [
    { id: 'go', label: 'Bring her the answer yourself', detail: 'After your staff finds the file.', go: true, test: 'administration', ease: 0.2, good: { here: 0.05, city: 0.012, ground: 0.12 }, goodText: 'The check came with interest. She made you fix her gate too.', bad: { here: -0.01 }, badText: 'You came with an apology and no check. She gave you coffee anyway.' },
    { id: 'all', label: 'Open every old case', detail: 'There are three hundred and nine.', cost: 6000, good: { city: 0.016, here: 0.015 }, goodText: 'Three hundred answers went out in two weeks.' }],
    lapse: { here: -0.06, city: -0.012 }, lapseText: 'She reads the first letter aloud in an ad for {rival}.' },
  { id: 'us-rival', when: 'us', title: '{rival} says you have gone Washington', text: 'The ad has a cocktail party in it. You were not at the party. {area} has seen it nine times.', days: 3, tone: 'threat', options: [
    { id: 'go', label: 'Work a shift in {area}', detail: 'At the grain elevator, starting at five.', go: true, test: 'endurance', ease: 0.15, good: { here: 0.045, ground: 0.17 }, goodText: 'You were slow and they told everyone. It was the best press in months.', bad: { ground: 0.03 }, badText: 'You dropped something expensive.' },
    { id: 'joke', label: 'Post your real dinner', detail: 'Cold noodles over the sink.', test: 'charisma', ease: 0.15, good: { here: 0.02, city: 0.01, ground: 0.06 }, goodText: 'Two million people have now seen your sink.', bad: { ground: -0.05 }, badText: 'People asked why you can afford that faucet.' }],
    lapse: { here: -0.04, ground: -0.16 }, lapseText: 'Children in {area} can sing the ad.' },
  { id: 'ur-fair', when: 'us-race', title: 'The state fair in {area}', text: 'There is a cow made of butter. {rival} has already been photographed with it.', days: 3, tone: 'chance', options: [
    { id: 'go', label: 'Go and eat everything', detail: 'Eleven foods on sticks. Cameras at every one.', go: true, test: 'endurance', ease: 0.2, good: { ground: 0.18, known: 0.08, like: 0.08 }, goodText: 'You finished the pickle. {area} respects people who finish the pickle.', bad: { known: 0.05, ground: 0.02 }, badText: 'One photograph of you and a corn dog will outlive us all.' },
    { id: 'send', label: 'Send a video message', detail: 'It plays between the tractor pulls.', good: { known: 0.03 }, goodText: 'The tractors were louder.' }],
    lapse: { ground: -0.1 }, lapseText: '{rival} judged the pies. All of them won.' },
  { id: 'ur-plane', when: 'us-race', title: 'Your plane will not start', text: 'Four hundred people are waiting in a gym in {area}. The pilot says “soon” the way people say it when they do not mean it.', days: 2, tone: 'threat', options: [
    { id: 'go', label: 'Rent a bus and drive all night', detail: 'Reporters come along. There is one bathroom.', go: true, test: 'endurance', ease: 0.25, good: { ground: 0.19, like: 0.09, standing: 0.01 }, goodText: 'You walked in at 6 AM. They had stayed. Somebody had made eggs.', bad: { ground: 0.03, energy: -5 }, badText: 'You got there. Most of them had work.' },
    { id: 'phone', label: 'Call the gym', detail: 'Someone holds a phone to a microphone.', test: 'speaking', ease: 0.1, good: { ground: 0.06, like: 0.03 }, goodText: 'It sounded terrible and they loved it.', bad: { ground: -0.05 }, badText: 'It rang nine times.' }],
    lapse: { ground: -0.14, like: -0.03 }, lapseText: 'The gym in {area} turned off its lights at ten.' },
  { id: 'ur-mike', when: 'us-race', title: 'Your microphone was on', text: 'In {area} you told an aide what you really think of the local chili. The whole room heard.', days: 2, tone: 'threat', options: [
    { id: 'go', label: 'Go back for a second bowl', detail: 'On camera, at the counter, all of it.', go: true, test: 'charisma', ease: 0.2, good: { ground: 0.17, like: 0.08, known: 0.06 }, goodText: 'You asked for the recipe. They said no. Everyone won.', bad: { ground: -0.04 }, badText: 'They could tell.' },
    { id: 'stand', label: 'Stand by it', detail: 'It needed salt.', test: 'trust', good: { standing: 0.025 }, goodText: '“At least they are honest,” said half the country.', bad: { ground: -0.12, like: -0.04 }, badText: 'The chili has its own campaign now.' }],
    lapse: { ground: -0.16, like: -0.05 }, lapseText: 'There are T-shirts in {area}. You are on them.' },
  { id: 'ur-strike', when: 'us-race', title: 'Nine thousand workers walk out in {area}', text: 'The company and the union both want to know where you stand by tonight.', days: 3, tone: 'chance', options: [
    { id: 'go', label: 'Stand on the picket line', detail: 'It is cold and they have a drum.', go: true, test: 'trust', ease: 0.1, good: { ground: 0.2, like: 0.09, known: 0.05 }, goodText: 'You held a sign and did not make a speech. It was the best speech of the month.', bad: { ground: -0.03, known: 0.04 }, badText: 'You held the sign upside down.' },
    { id: 'talks', label: 'Offer to help them talk', detail: 'Quietly, through people you know on both sides.', test: 'negotiation', ease: 0.05, good: { standing: 0.045 }, goodText: 'They signed on Sunday. Both sides mentioned you.', bad: { standing: -0.015 }, badText: 'Both sides asked who had invited you.' }],
    lapse: { ground: -0.12 }, lapseText: '{rival} brought coffee. You brought a statement.' },
  { id: 'ur-storm', when: 'us-race', title: 'A hurricane turns toward {area}', text: 'You have a rally there in two days. So does {rival}.', days: 2, tone: 'threat', options: [
    { id: 'help', label: 'Cancel and send your volunteers to help', detail: 'Your buses carry water instead of signs.', test: 'crisis', ease: 0.25, good: { ground: 0.18, standing: 0.025, like: 0.06 }, goodText: 'Nobody took a picture until the third day. Then everyone did.', bad: { ground: 0.02 }, badText: 'The buses got stuck, and had to be helped.' },
    { id: 'pause', label: 'Stop campaigning for the week', detail: 'No ads, no speeches.', good: { standing: 0.01, ground: 0.03 }, goodText: 'It was the right thing, and people said so.' }],
    lapse: { ground: -0.15, standing: -0.02 }, lapseText: 'Your ads ran next to the storm coverage all night in {area}.' },
  { id: 'ur-book', when: 'us-race', title: 'A former staffer wrote a book', text: 'It has a chapter about you called “Weather.” Stores in {area} have sold out.', days: 3, tone: 'threat', options: [
    { id: 'read', label: 'Read the worst page aloud', detail: 'At a rally, with voices.', test: 'charisma', ease: 0.1, good: { standing: 0.035, ground: 0.05 }, goodText: 'You did the voices well. The book fell to number forty.', bad: { standing: -0.02 }, badText: 'You laughed. Nobody else had.' },
    { id: 'call', label: 'Call the person who wrote it', detail: 'You did not treat them well. You know that.', test: 'trust', ease: 0.15, good: { standing: 0.02, like: 0.04 }, goodText: 'They told a reporter you had called. That was all they had wanted.', bad: {}, badText: 'They did not pick up.' }],
    lapse: { standing: -0.035 }, lapseText: 'Chapter six has a movie deal.' },
  { id: 'ur-farm', when: 'us-race', title: 'Corn prices fall in half in {area}', text: 'A farmer named in the paper says no candidate has ever asked them a question that was not about their hat.', days: 3, tone: 'chance', options: [
    { id: 'go', label: 'Go and ask a better question', detail: 'Bring boots.', go: true, test: 'economics', ease: 0.15, good: { ground: 0.19, like: 0.1, known: 0.05 }, goodText: 'You talked about loans for three hours. They gave you the hat.', bad: { ground: 0.02 }, badText: 'You asked about the hat.' },
    { id: 'plan', label: 'Publish a farm plan', detail: 'Fourteen pages. One is good.', good: { ground: 0.04, known: 0.02 }, goodText: 'People who read farm plans liked the farm plan.' }],
    lapse: { ground: -0.1 }, lapseText: '{rival} went, and asked about the tractor.' },
  { id: 'ur-late', when: 'us-race', title: 'Late night television calls', text: 'Six minutes with a comedian who has made fun of you every night since spring.', days: 2, tone: 'chance', options: [
    { id: 'yes', label: 'Do the show', detail: 'You will have to dance or cook. They will not say which.', test: 'charisma', ease: 0.1, good: { standing: 0.04, known: 0.06 }, goodText: 'It was cooking. You burned it, and the country fell a little in love.', bad: { standing: -0.03 }, badText: 'It was dancing.' },
    { id: 'no', label: 'Say you are busy', detail: 'You are.', good: {}, goodText: 'They used a cardboard version of you. It did fine.' }],
    lapse: { standing: -0.01 }, lapseText: '{rival} did the show and played the spoons.' },
  { id: 'ur-lines', when: 'us-race', title: 'People cannot register in {area}', text: 'One office, two clerks, a line around the block, and a sign that says “back at 2.” It is 3:30.', days: 3, tone: 'chance', options: [
    { id: 'go', label: 'Bring chairs and pizza', detail: 'And stay until the doors close.', go: true, test: 'administration', ease: 0.25, good: { ground: 0.2, like: 0.07 }, goodText: 'A third clerk appeared. Nobody knows from where.', bad: { ground: 0.05 }, badText: 'The pizza was good. The line did not move.' },
    { id: 'law', label: 'Send lawyers', detail: 'Two judges are still awake.', cost: 500, test: 'negotiation', ease: 0.25, good: { ground: 0.12, standing: 0.01 }, goodText: 'The office stays open until nine all month.', bad: { ground: -0.02 }, badText: 'The judge went to bed.' }],
    lapse: { ground: -0.09 }, lapseText: 'At five they locked the door in {area}. Two hundred people went home.' },
  { id: 'ur-union', when: 'us-race', title: 'Two of your allies are fighting in {area}', text: 'The mayor and the party chair both say they run your campaign there. Both have business cards.', days: 3, tone: 'threat', options: [
    { id: 'lunch', label: 'Make them eat lunch together', detail: 'You will be there. So will soup.', test: 'negotiation', ease: 0.2, good: { ground: 0.14, volunteers: 6 }, goodText: 'They found someone they both dislike. It is {rival}.', bad: { ground: -0.08 }, badText: 'The soup was thrown.' },
    { id: 'pick', label: 'Pick one', detail: 'Fast, and one of them will never forget it.', good: { ground: 0.03, standing: -0.01 }, goodText: 'It is settled. One set of cards is in a river.' }],
    lapse: { ground: -0.13 }, lapseText: 'They opened two offices across the street from each other. Neither answers the phone.' },
  { id: 'ur-letter', when: 'us-race', title: 'A letter from a child in {area}', text: 'They are nine. They want to know if you have ever been scared. A teacher sent it to every paper.', days: 4, tone: 'chance', options: [
    { id: 'go', label: 'Answer in their classroom', detail: 'Small chairs. No prepared remarks.', go: true, test: 'trust', ease: 0.25, good: { ground: 0.18, like: 0.1, standing: 0.015 }, goodText: 'You said yes, and told them when. The teacher had to step out.', bad: { ground: 0.03 }, badText: 'You talked about resilience. A child raised a hand and asked to go to the bathroom.' },
    { id: 'write', label: 'Write back by hand', detail: 'One page, no staff.', good: { like: 0.04, ground: 0.05 }, goodText: 'It is taped to a refrigerator in {area}.' }],
    lapse: { ground: -0.06 }, lapseText: '{rival} wrote back. It was a form letter, but it had stickers.' },
  { id: 'ur-poll', when: 'us-race', title: 'A strange poll has you losing {area} badly', text: 'It asked 212 people. Your donors have all read it.', days: 2, tone: 'threat', options: [
    { id: 'calm', label: 'Walk donors through the numbers', detail: 'A long call with a slide about margins of error.', test: 'economics', ease: 0.15, good: { standing: 0.015, ground: 0.03 }, goodText: 'One of them said “oh.” The rest followed.', bad: { standing: -0.02 }, badText: 'You explained it so well that they panicked properly.' },
    { id: 'go', label: 'Go to {area} and act like it is wrong', detail: 'A rally, a parade, a hardware store.', go: true, test: 'speaking', ease: 0.15, good: { ground: 0.17, known: 0.05 }, goodText: 'The next poll had you up two. It also asked 212 people.', bad: { ground: -0.02 }, badText: 'The hardware store was closed.' }],
    lapse: { standing: -0.03 }, lapseText: 'By Friday everyone had always known you were losing {area}.' },
  { id: 'ur-vets', when: 'us-race', title: 'A veterans’ hospital in {area} is closing its doors', text: 'The last bus to the next one leaves at 5 AM and takes three hours.', days: 3, tone: 'chance', options: [
    { id: 'go', label: 'Take the 5 AM bus', detail: 'Sit in the back. Listen.', go: true, test: 'trust', ease: 0.2, good: { ground: 0.21, like: 0.1, known: 0.04 }, goodText: 'You did not say anything for two hours. A man named the towns as they went by.', bad: { ground: 0.03 }, badText: 'You fell asleep. So did they, to be fair.' },
    { id: 'fix', label: 'Say exactly how you would keep it open', detail: 'A number, a law and a date.', test: 'administration', ease: 0.05, good: { standing: 0.035 }, goodText: 'Three reporters checked the math. It worked.', bad: { standing: -0.015 }, badText: 'The number was in the wrong column.' }],
    lapse: { ground: -0.11 }, lapseText: '{rival} was on the bus.' },
  { id: 'ur-hat', when: 'us-race', title: 'You wore the wrong team’s hat in {area}', text: 'Someone handed it to you. You were being polite. The game is on Saturday.', days: 2, tone: 'threat', options: [
    { id: 'go', label: 'Sit in the stands on Saturday', detail: 'In the right hat, in the loud section.', go: true, test: 'charisma', ease: 0.15, good: { ground: 0.18, known: 0.07, like: 0.05 }, goodText: 'They booed for one quarter. Then you did the wave.', bad: { ground: -0.06 }, badText: 'They lost. It is your fault.' },
    { id: 'joke', label: 'Admit you know nothing about sports', detail: 'A risk in an election year.', test: 'trust', ease: 0.05, good: { standing: 0.02 }, goodText: 'Millions of people exhaled.', bad: { ground: -0.09 }, badText: '{area} does not joke about this.' }],
    lapse: { ground: -0.15 }, lapseText: 'A song about the hat is number one in {area}.' },
];
export const MOMENT: Record<string, MomentTemplate> = Object.assign(Object.create(null), Object.fromEntries(MOMENTS.map((m) => [m.id, m])));
