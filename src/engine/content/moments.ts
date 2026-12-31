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
  id: string; when: 'race' | 'office' | 'storm' | 'metro'; title: string; text: string; days: number; tone: 'chance' | 'threat';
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
];
export const MOMENT: Record<string, MomentTemplate> = Object.assign(Object.create(null), Object.fromEntries(MOMENTS.map((m) => [m.id, m])));
