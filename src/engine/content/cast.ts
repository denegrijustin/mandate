import type { CastRole, GameState, OpeningPick, SkillId } from '../types.ts';

/** The three people who follow you from the first night to the last office. Everyone here is fictional.
 *  Text is data. `{aide}`, `{rival}` and `{reporter}` are names, and `{friend}` is what the rival calls you, which is
 *  "friend" until they respect you enough to use your name. */
export const NAMES: Record<CastRole, string[]> = {
  aide: ['Dot Ferrante', 'Marcus Bellweather', 'Lupe Arriaga', 'Theo Winslade'],
  rival: ['Grant Halloway', 'Celia Strand', 'Royce Tillery', 'Vivian Crewe'],
  reporter: ['June Okafor', 'Sam Petrakis', 'Nell Haskin', 'Owen Baptiste'],
};
export const ROLE_NAME: Record<CastRole, string> = { aide: 'Your oldest ally', rival: 'Your rival', reporter: 'The reporter' };
export const FIRST_JOB: Record<CastRole, string> = { aide: 'Records clerk at city hall', rival: 'The mayor’s right hand', reporter: 'City hall reporter' };
export const AGES: Record<CastRole, number> = { aide: 41, rival: 46, reporter: 29 };
/** A habit each of them keeps for thirty years. */
export const HABIT: Record<CastRole, string> = { aide: 'Carries everything that matters in one green folder.', rival: 'Clicks a silver pen when a vote is going badly.', reporter: 'Numbers every notebook. Always has one more question at the door.' };

/** What a scene can see. `did` looks up an earlier choice, such as "a-recital:go". */
export interface Ctx {
  s: GameState; open: OpeningPick | null; did: (key: string) => boolean; /** Years since a choice or scene, or -1. */ ago: (key: string) => number; bond: (r: CastRole) => number; near: (r: CastRole) => boolean;
  years: number; day: number; /** 0 out of office, 1 city, 2 legislature, 3 anything higher. */ tier: number; inOffice: number; racing: boolean; out: boolean; /** The rival is on the ballot against you now. */ foe: boolean; won: number; lost: number; storms: number; broken: number; kept: number; crossed: boolean;
}
export interface SceneFx {
  aide?: number; rival?: number; reporter?: number; /** Standing with voters: in the race, or approval in office. */ people?: number; /** Ground in every area you can work. */ street?: number;
  /** The rival's standing, in a race against them. Otherwise it moves the street. */ foe?: number; energy?: number; stress?: number; volunteers?: number; job?: [CastRole, string]; place?: [CastRole, 'near' | 'away' | 'gone']; heir?: boolean;
}
export interface SceneOption { id: string; label: string; detail: string; test?: SkillId; ease?: number; fx: SceneFx; text: string; /** What they will remember. */ mem: string; bad?: SceneFx; badText?: string; badMem?: string }
type Words = string | ((c: Ctx) => string);
export interface SceneTemplate { id: string; who: CastRole; title: string; text: Words; when: (c: Ctx) => boolean; /** Higher goes first. */ rank?: number; options: (SceneOption & { if?: (c: Ctx) => boolean })[]; lapse: SceneFx; lapseText: string; lapseMem: string }

const fired = (c: Ctx) => c.open?.podium === 'memo';
const trail = (c: Ctx) => c.racing && c.s.race?.office === 'president' && !!c.s.run;
const white = (c: Ctx) => c.s.office.id === 'president' && c.s.pres?.seated === true && !c.racing;
const office = (c: Ctx) => c.tier > 0 && !c.racing;
export const SCENES: SceneTemplate[] = [
  // The first weeks.
  { id: 'a-table', who: 'aide', title: 'Your kitchen table, 6 AM', rank: 90, when: (c) => c.racing && c.day >= 1 && c.day < 30 && !!c.open,
    text: (c) => `${fired(c) ? '“They gave me a box and eleven minutes. It took nine.” {aide} puts the green folder on your table, then a coffee can for donations.' : '{aide} came before work, by the back door. “Nobody at city hall knows it was me. Yet.” The green folder goes on your table, then a coffee can for donations.'} “Eleven people stayed last night. By Sunday I want forty. Who do we start with?”`,
    options: [
      { id: 'room', label: 'The eleven who stayed', detail: 'Ask each of them to bring three friends.', fx: { volunteers: 7, aide: 0.06 }, text: '“I already called six of them,” says {aide}. By Sunday there are not enough chairs.', mem: 'You started with the eleven people who stayed.' },
      { id: 'strangers', label: 'People who have never voted', detail: 'Slow work on streets nobody visits.', fx: { street: 0.07, aide: 0.05 }, text: 'One man on the fourth porch says nobody running for anything has ever knocked. He takes a sign.', mem: 'You started with the doors nobody knocks on.' },
      { id: 'theirs', label: 'People who back {rival}', detail: 'Go straight at the other side.', test: 'charisma', ease: 0.1, fx: { foe: -0.04, people: 0.02, rival: -0.05 }, text: 'Two of them switch in one week. {rival} hears about it by Friday.', mem: 'You went after the other side on day one.', bad: { energy: -8 }, badText: 'You get polite smiles and shut doors. “Well,” says {aide}, “now they know your face.”', badMem: 'You went after the other side on day one. It did not work.' }],
    lapse: { aide: -0.05 }, lapseText: '{aide} made the first list alone.', lapseMem: 'You left the first list to me.' },
  { id: 'r-radio', who: 'rival', title: 'You are on the radio. You are not there', rank: 80, when: (c) => c.foe && c.day >= 7 && c.day < 60 && !!c.open,
    text: (c) => `{rival} has the whole morning hour. ${c.open!.hall === 'deal' ? '“We shook hands on it. The next morning they filed against me. That is who you would be hiring.”' : fired(c) ? '“A nice person. Reads other people’s mail out loud. But nice.”' : '“A nice person with a sad story. The city has a budget, friend. It is not a sad story contest.”'} The host laughs. The phone lines are open.`,
    options: [
      { id: 'call', label: 'Call in, live', detail: 'You against {rival}, with the whole town in the car listening.', test: 'speaking', ease: 0.15, fx: { people: 0.045, foe: -0.03, rival: -0.08, reporter: 0.04 }, text: 'You ask one question: who was the buyer? For four seconds there is no sound but a pen, clicking.', mem: 'You called my show and asked who the buyer was.', bad: { people: -0.02, rival: 0.02 }, badText: '{rival} calls you “friend” nine times. You hang up shaking.', badMem: 'You called my show. I enjoyed it more than you did.' },
      { id: 'laugh', label: 'Print it on buttons', detail: '“A NICE PERSON” in green.', fx: { volunteers: 5, people: 0.012, rival: -0.05, aide: 0.05 }, text: '{aide} orders two hundred. They are gone by Saturday.', mem: 'You put my insult on a button.' },
      { id: 'work', label: 'Turn it off and go knock on doors', detail: 'Nobody votes at 8 AM on a Tuesday.', fx: { street: 0.05 }, text: 'You do thirty doors before the show ends.', mem: 'I gave you a whole hour of my best lines. You did not answer.' }],
    lapse: { people: -0.02 }, lapseText: 'The clip ran for three days with nobody answering it.', lapseMem: 'I called you out on air and heard nothing back.' },
  { id: 'p-source', who: 'reporter', title: '“Off the clock. Who gave you the folder?”', rank: 85, when: (c) => c.racing && c.day >= 14 && c.day < 80 && !!c.open,
    text: (c) => fired(c) ? '{reporter} finds you folding chairs. “Everyone knows it was {aide} now. That job is gone. I have one more question. Did you ask first, before you read it out loud?” You did not ask.' : c.open!.podium === 'people' ? '{reporter} finds you folding chairs. “You had a green folder on your lap all night, and you never opened it. {aide} from records owns a green folder.” The pencil is already on the page. “Who gave it to you, and what was in it?” If you say, {aide} is out of work by Friday.' : '{reporter} finds you folding chairs. “You knew the answer before you stood up. I saw a green folder. {aide} from records owns a green folder.” The pencil is already on the page. If you say yes, {aide} is out of work by Friday.',
    options: [
      { id: 'truth', label: '“No. I should have asked.”', detail: 'It will be in print.', if: fired, fx: { reporter: 0.16, aide: 0.14, people: -0.01 }, text: '{reporter} writes it down, then stops. “Most people say it was complicated.” {aide} cuts the story out and keeps it.', mem: 'You told me you should have asked first. Nobody had ever answered me like that.' },
      { id: 'yes', label: '“We decided together.”', detail: 'It is not true, and {aide} will read it.', if: fired, fx: { reporter: 0.02, aide: -0.14 }, text: 'It reads well. {aide} says nothing about it, for a week.', mem: 'You told me you decided it together.' },
      { id: 'protect', label: '“I will not tell you that.”', detail: 'The story runs without an answer, and people will wonder.', if: (c) => !fired(c), fx: { reporter: 0.1, aide: 0.2, people: -0.012 }, text: '“Good,” says {reporter}, and closes the notebook. “I would have lost some respect for you.”', mem: 'You would not give me your source. I tried twice.' },
      { id: 'lie', label: '“It came in the mail.”', detail: 'Clean, quick and false.', if: (c) => !fired(c), fx: { aide: 0.1, people: 0.01 }, text: '{reporter} writes down “mail” and looks at it for a while.', mem: 'You told me the folder came in the mail.' },
      { id: 'name', label: 'Say it was {aide}', detail: 'The truth makes a better story, for you.', if: (c) => !fired(c), fx: { aide: -0.45, reporter: 0.05, people: 0.035, job: ['aide', 'Your first volunteer'] }, text: 'The story is a hit. {aide} loses the job on Friday and shows up on Saturday anyway. “You might have called me first.”', mem: 'You gave my name to the paper.' }],
    lapse: { reporter: -0.08 }, lapseText: '{reporter} ran the story with a line that says you did not reply.', lapseMem: 'You did not return my call about the folder.' },
  { id: 'a-recital', who: 'aide', title: 'The recital', rank: 60, when: (c) => c.day >= 24 && c.years < 2 && (c.racing || (c.tier > 0 && c.day >= 60)),
    text: '{aide} is looking at the clock. “Josie plays the cello tonight. She is nine. It will be terrible.” The volunteer sheet for the weekend is still blank, and it takes two people.',
    options: [
      { id: 'go', label: '“Go. I will do the sheet.”', detail: 'You will be up until two.', fx: { aide: 0.2, energy: -12, volunteers: 1 }, text: 'You finish at 1:40. In the morning there is a photo on your phone of a very small person and a very large cello.', mem: 'You sent me to Josie’s recital and did the sheet yourself.' },
      { id: 'stay', label: '“I need you here.”', detail: 'The weekend depends on it.', fx: { aide: -0.16, volunteers: 6, street: 0.03 }, text: 'The sheet is perfect. {aide} watches the recital later, on a phone, in the parking lot.', mem: 'You kept me at your table the night Josie played.' },
      { id: 'both', label: 'Bring the sheet to the recital', detail: 'Row F, whispering.', test: 'charisma', ease: 0.2, fx: { aide: 0.14, volunteers: 4 }, text: 'Four parents sign up at intermission. It was terrible. It was also wonderful.', mem: 'You came to the recital, and signed up half the row.', bad: { aide: 0.05, people: -0.01 }, badText: 'You are shushed by a grandmother who votes.', badMem: 'You came to the recital. You also got us shushed.' }],
    lapse: { aide: -0.1 }, lapseText: '{aide} waited for you to say something, then stayed.', lapseMem: 'You did not notice me watching the clock.' },
  { id: 'r-shake', who: 'rival', title: 'The handshake', rank: 50, when: (c) => c.foe && c.day >= 34,
    text: '{rival} crosses the whole stage to shake your hand, smiling at the cameras. The grip is too tight. Under the applause: “You have no idea what this job costs, {friend}. I am doing you a favor.”',
    options: [
      { id: 'smile', label: 'Smile, and hold on longer', detail: 'Two can play.', fx: { people: 0.012, rival: -0.04 }, text: 'It lasts eleven seconds. Someone sets the video to music.', mem: 'You would not let go of my hand.' },
      { id: 'ask', label: '“What did it cost you?”', detail: 'Ask it like you want to know.', test: 'trust', ease: 0.15, fx: { rival: 0.14, foe: -0.015 }, text: 'The smile stays. The eyes change. For a second {rival} looks tired, then the lights move.', mem: 'You asked me what the job had cost me. I have thought about it since.', bad: { rival: -0.05 }, badText: '“Cute,” says {rival}, still smiling.', badMem: 'You tried to get in my head on stage.' },
      { id: 'loud', label: 'Repeat it into the microphone', detail: 'Let everyone hear what was said.', test: 'speaking', fx: { foe: -0.05, people: 0.02, rival: -0.2 }, text: 'The room goes quiet, then very loud.', mem: 'You repeated a private word into a live microphone.', bad: { people: -0.03, rival: -0.15 }, badText: '{rival} looks hurt, perfectly. Half the room believes it.', badMem: 'You repeated a private word into a live microphone. I made you pay for it.' }],
    lapse: {}, lapseText: 'The photo shows {rival} smiling and you looking at the floor.', lapseMem: 'You had nothing to say.' },
  { id: 'a-truth', who: 'aide', title: 'The nice version or the true one', rank: 40, when: (c) => c.racing && c.day >= 48,
    text: '“You were flat tonight,” says {aide}, driving. “I have a nice version of this talk and a true one. We have twelve minutes.”',
    options: [
      { id: 'true', label: '“The true one.”', detail: 'It will sting.', fx: { aide: 0.12, stress: 5, people: 0.02 }, text: '“You answer the question you wish they had asked. Stop it.” You do. It works by Thursday.', mem: 'You asked me for the true version, and then you listened.' },
      { id: 'nice', label: '“Nice, please. I am worn out.”', detail: 'You need one easy night.', fx: { energy: 8, stress: -5, aide: 0.02 }, text: '“Your shoes looked great,” says {aide}. You both laugh for a mile.', mem: 'You asked for the nice version. I told you your shoes looked great.' },
      { id: 'quiet', label: 'Turn up the radio', detail: 'Not tonight.', fx: { aide: -0.12 }, text: 'Nobody says anything for twelve minutes.', mem: 'You turned up the radio.' }],
    lapse: { aide: -0.04 }, lapseText: 'You were asleep before the first red light.', lapseMem: 'You fell asleep before I could tell you the truth.' },
  { id: 'r-parent', who: 'rival', title: 'An empty podium', rank: 45, when: (c) => c.foe && c.day >= 62,
    text: '{rival} has missed three events. {aide} found out why. “Hospital. It is the father, and it is not good.” Your best ad against {rival} is booked to start tomorrow.',
    options: [
      { id: 'pull', label: 'Pull the ad for a week', detail: 'Say nothing about it to anyone.', fx: { rival: 0.28, aide: 0.08, foe: 0.01 }, text: 'You tell no one. Eight days later a card comes with no return address. It says “I noticed.”', mem: 'You pulled your ad while my father was dying. You never told a soul.' },
      { id: 'run', label: 'Run it', detail: 'You paid for it, and it is all true.', fx: { foe: -0.06, rival: -0.35, aide: -0.08 }, text: 'It is a very good ad. It runs on the television in the waiting room.', mem: 'My father and I watched your ad in the waiting room.' },
      { id: 'tell', label: 'Pull it, and let {reporter} know', detail: 'Kindness that people can see.', fx: { people: 0.03, rival: -0.12, reporter: -0.05 }, text: '“Campaign halts attacks,” says the headline. {reporter} asks how you knew, and does not like the answer.', mem: 'You used my father for a headline.' }],
    lapse: { foe: -0.04, rival: -0.28 }, lapseText: 'Nobody stopped the ad, so it ran.', lapseMem: 'My father and I watched your ad in the waiting room.' },
  { id: 'p-profile', who: 'reporter', title: 'A whole day with a notebook', rank: 38, when: (c) => c.racing && c.day >= 78,
    text: '“I want a day,” says {reporter}. “Breakfast to the last door. No press person. I write what I see.”',
    options: [
      { id: 'open', label: 'Give the whole day', detail: 'Nothing hidden, for better or worse.', test: 'trust', ease: 0.2, fx: { reporter: 0.16, people: 0.05 }, text: 'The story opens with you eating cold soup in a parked car, reading a stranger’s water bill. People love it.', mem: 'You gave me a whole day, and never once asked what I was writing.', bad: { reporter: 0.12, people: -0.015 }, badText: 'You lose your temper with a printer. It is the first paragraph.', badMem: 'You gave me a whole day. The printer made the story.' },
      { id: 'hour', label: 'Offer one good hour', detail: 'The food bank, with good light.', fx: { people: 0.018, reporter: -0.08 }, text: 'A fair story, a little cold. It mentions the good light.', mem: 'I asked for a day. You gave me an hour with good light.' },
      { id: 'no', label: 'Say you are too busy', detail: 'You are too busy.', fx: { reporter: -0.1, energy: 5 }, text: 'The story runs anyway, about {rival}.', mem: 'You were too busy for the profile.' }],
    lapse: { reporter: -0.08 }, lapseText: '{reporter} waited a week, then spent the day with someone else.', lapseMem: 'You never answered about the profile.' },
  { id: 'r-deal', who: 'rival', title: 'One last offer', rank: 36, when: (c) => c.foe && c.day >= 100,
    text: (c) => `A back booth, after closing. ${c.open?.hall === 'deal' ? '“You owe me one broken promise already, {friend}. Here is how you pay it back.”' : '“You have done better than I said you would, {friend}.”'} The pen clicks. “Leave the race. I make you deputy, with an office and a parking space. Or keep going, and I stop being polite.”`,
    options: [
      { id: 'no', label: '“You have been polite?”', detail: 'Then leave enough for the coffee.', fx: { rival: -0.04, aide: 0.05, volunteers: 3 }, text: '{aide} makes you tell the story four times.', mem: 'I offered you a parking space. You asked when I had been polite.' },
      { id: 'team', label: 'Offer {rival} a job instead', detail: '“When I win, I will need someone who knows where the pipes are.”', fx: { rival: 0.15, people: -0.005 }, text: '{rival} laughs, and then does not. “You mean that.”', mem: 'You offered me a job in a back booth. I think you meant it.' },
      { id: 'tape', label: 'Tell {reporter} about the offer', detail: 'Trading a job for an exit may be a crime.', test: 'negotiation', ease: 0.1, fx: { foe: -0.06, reporter: 0.06, rival: -0.3 }, text: 'Three days of questions, and {rival} has no good answers.', mem: 'You took what I said in that booth to the paper.', bad: { rival: -0.25, people: -0.02 }, badText: '{rival} says it never happened. It is your word against a very good suit.', badMem: 'You took what I said in that booth to the paper. It did not work.' }],
    lapse: {}, lapseText: 'You never went. {rival} sat there until ten.', lapseMem: 'I waited in that booth until ten.' },

  // After an election between the two of you.
  { id: 'r-call', who: 'rival', title: 'The phone rings at 11:40', rank: 95, when: (c) => c.did('beat') && c.ago('beat') < 0.2,
    text: (c) => `Everyone is dancing on chairs. It is {rival}. There is no noise behind the voice at all. ${c.did('r-parent:pull') ? '“My father died. You were the only one who did the decent thing, and you did not even use it.” A long breath.' : c.did('r-parent:run') || c.did('r-parent:lapse') ? '“My father saw that ad, you know. It was the last thing we argued about.” A long breath.' : ''} “Well. You won, {friend}. What do you want me to say?”`,
    options: [
      { id: 'thanks', label: '“That you will call me when I get it wrong.”', detail: 'Mean it.', fx: { rival: 0.25, people: 0.01 }, text: 'A long quiet. “I am going to enjoy that,” says {rival}, and hangs up.', mem: 'You beat me, and then asked me to tell you when you were wrong.' },
      { id: 'short', label: '“Thank you for calling.”', detail: 'Keep it short and correct.', fx: { rival: 0.05 }, text: 'Forty seconds in all. {aide} hands you a paper hat.', mem: 'I called to concede. It took forty seconds.' },
      { id: 'gloat', label: 'Hold the phone up to the party', detail: 'Let {rival} hear it.', fx: { rival: -0.3, volunteers: 2 }, text: 'They hear it. So does everyone who was standing near you, including {reporter}.', mem: 'I called to concede, and you held up the phone.' }],
    lapse: { rival: -0.12 }, lapseText: 'You saw the missed call the next morning.', lapseMem: 'I called to concede, and you did not pick up.' },
  { id: 'r-lost', who: 'rival', title: 'A visitor after the count', rank: 95, when: (c) => c.did('beaten') && c.ago('beaten') < 0.25,
    text: '{aide} is stacking chairs. {rival} walks into your empty headquarters, alone, and picks a green button up off the floor. “You scared me, {friend}. Nobody has done that in years. So what will you do now?”',
    options: [
      { id: 'back', label: '“Run again.”', detail: 'Say it before you have time to think.', fx: { aide: 0.12, stress: -6, rival: -0.05 }, text: '{aide} stops stacking the chairs, and starts putting them back out.', mem: 'You lost at ten. By midnight you were running again.' },
      { id: 'help', label: '“Help you, if you want it.”', detail: 'The town is still the town.', fx: { rival: 0.25, people: 0.03 }, text: '{rival} takes the button. You see it once more, years later, on a desk.', mem: 'You lost to me, and offered to help.' },
      { id: 'out', label: '“Leave.”', detail: 'It has been a long night.', fx: { rival: -0.1 }, text: '{rival} leaves. The button is gone too.', mem: 'You threw me out of an empty room.' }],
    lapse: {}, lapseText: 'You had already gone home.', lapseMem: 'I came to find you after the count. You had gone.' },
  { id: 'a-again', who: 'aide', title: 'The coffee can', rank: 70, when: (c) => c.out && c.lost > 0 && c.near('aide'),
    text: '{aide} is at your door with the coffee can. “Forty-one dollars and a button. People keep putting money in it. I have not told them to stop.”',
    options: [
      { id: 'keep', label: 'Put the can back on the table', detail: 'Next time starts now.', fx: { aide: 0.12, stress: -5, street: 0.05 }, text: '“Good,” says {aide}. “I already signed the lease.”', mem: 'You lost, and put the can back on the table.' },
      { id: 'give', label: 'Give it to the community center', detail: 'It was never about the can.', fx: { people: 0.03, aide: 0.06 }, text: 'They buy a cello. It is a joke at first.', mem: 'You gave the campaign’s last forty-one dollars to the community center.' },
      { id: 'done', label: '“I think I am done.”', detail: 'You might be.', fx: { aide: -0.08, stress: -10, energy: 10 }, text: '“You are allowed to be,” says {aide}. The can stays on your porch.', mem: 'You told me you were done. I left the can on your porch.' }],
    lapse: { aide: -0.05 }, lapseText: '{aide} left the can on your porch.', lapseMem: 'I left the can on your porch.' },

  // City hall and the first years in office.
  { id: 'a-desk', who: 'aide', title: 'A desk, or a door', rank: 75, when: (c) => office(c) && c.inOffice > 0.03 && c.inOffice < 1.5 && c.near('aide'),
    text: (c) => `“You can put me on the payroll,” says {aide}. “${fired(c) ? '{rival} will say I was paid off for the folder.' : '{rival} will call it a favor for a friend.'} Or leave me out here, where I can still tell you the truth and nobody can fire me for it.”`,
    options: [
      { id: 'in', label: 'Give {aide} a desk next to yours', detail: 'You want them in every meeting.', fx: { aide: 0.12, people: -0.015, stress: -6, job: ['aide', 'Senior adviser'] }, text: 'It is a bad week of headlines and a very good year of meetings.', mem: 'You took a bad week of headlines to give me a desk.' },
      { id: 'out', label: 'Keep {aide} outside', detail: 'Independent, unpaid and honest.', fx: { aide: 0.03, people: 0.01, reporter: 0.03, job: ['aide', 'Adviser, by phone, after eight'] }, text: '“Wise,” says {aide}, not looking at you. The phone calls come every night after eight.', mem: 'You kept me off the payroll. I said it was wise.' }],
    lapse: { aide: -0.1 }, lapseText: '{aide} took your silence for an answer.', lapseMem: 'You never answered me about the desk.' },
  { id: 'r-petition', who: 'rival', title: 'Two thousand signatures', when: (c) => office(c) && c.tier === 1 && c.inOffice > 0.3 && c.near('rival') && c.bond('rival') < 0.35,
    text: '{rival} is on the steps with a folding table and a stack of names. The petition says you have forgotten who sent you here. A line is forming. Some of them voted for you.',
    options: [
      { id: 'line', label: 'Go out and stand in the line', detail: 'Twenty minutes, in the sun, with everyone.', test: 'charisma', ease: 0.15, fx: { people: 0.03, rival: 0.04, street: 0.05 }, text: 'By the time you reach the table, half the line is talking to you about something else.', mem: 'You waited in my line for twenty minutes, then asked to borrow my pen.', bad: { people: -0.01, energy: -6 }, badText: 'You get an earful. You write it all down.', badMem: 'You waited in my line. They let you have it.' },
      { id: 'fix', label: 'Fix the first thing on the list', detail: 'It is a broken streetlight. It has been out for a year.', fx: { people: 0.02, stress: 3 }, text: 'It is lit by Thursday. {rival} crosses out the first line, in ink.', mem: 'You fixed the first thing on my petition.' },
      { id: 'steal', label: 'Have the table moved', detail: 'There is a rule about folding tables.', fx: { people: -0.03, rival: -0.12 }, text: 'There is a photo of a guard carrying a folding table. It is a very bad photo.', mem: 'You had my table carried off.' }],
    lapse: { people: -0.02 }, lapseText: 'The petition ran all week. Your door stayed shut.', lapseMem: 'You watched my petition from the window.' },
  { id: 'a-email', who: 'aide', title: 'The wrong list', when: (c) => office(c) && c.inOffice > 0.5 && c.near('aide'),
    text: 'It went to nine thousand people. It was meant for one. It calls a church group “the casserole cartel.” {aide} is white. “I hit send. It was me. I will write the letter tonight.”',
    options: [
      { id: 'mine', label: 'Say it was you', detail: 'Your name is on the door.', fx: { aide: 0.3, people: -0.03 }, text: 'You apologize in person, and eat two helpings. {aide} never brings it up. {aide} never forgets it.', mem: 'You took the blame for my email.' },
      { id: 'theirs', label: 'Let {aide} write the letter', detail: 'It is the truth.', fx: { aide: -0.18, people: -0.005 }, text: 'It is a good letter. {aide} is called “the casserole aide” for a year.', mem: 'You let me take the blame for the email. It was mine. It still stung.' },
      { id: 'funny', label: 'Enter the casserole contest', detail: 'Own it, loudly.', test: 'charisma', ease: 0.1, fx: { aide: 0.18, people: 0.025 }, text: 'You come fourth. The church group names the trophy after you both.', mem: 'We came fourth in the casserole contest.', bad: { people: -0.03, aide: 0.08 }, badText: 'They were not ready to laugh.', badMem: 'You tried to joke us out of my mistake. They were not ready.' }],
    lapse: { aide: -0.1, people: -0.02 }, lapseText: '{aide} wrote the letter alone.', lapseMem: 'I handled the email alone.' },
  { id: 'p-quote', who: 'reporter', title: '“You said something to me in a parking lot”', rank: 55, when: (c) => office(c) && !!c.open && c.inOffice > 0.9 && c.years < 6,
    text: '{reporter} has notebook one, page one. “A year in. I like to read people their own words.” The pencil taps the line. {quote} A look up. “Well?”',
    options: [
      { id: 'yes', label: '“I still mean it.”', detail: 'You had better.', fx: { people: 0.015, reporter: 0.03 }, text: '{reporter} writes the date next to it. “I will ask you again.”', mem: 'One year in, you told me you still meant it.' },
      { id: 'notyet', label: '“I have not earned it yet.”', detail: 'True, and not a headline you want.', fx: { reporter: 0.14, people: 0.005 }, text: '“That,” says {reporter}, “is the first new thing anyone has told me this year.”', mem: 'One year in, you told me you had not earned it yet.' },
      { id: 'then', label: '“That was the campaign.”', detail: 'Everyone knows how it works.', fx: { reporter: -0.15, people: -0.02 }, text: 'It is the headline. All five words.', mem: 'You told me, “That was the campaign.”' }],
    lapse: { reporter: -0.05 }, lapseText: 'The story ran with your old words and a blank space.', lapseMem: 'I read you your own words, and you did not call back.' },
  { id: 'r-storm', who: 'rival', title: 'Who else came', rank: 65, when: (c) => office(c) && c.storms > 0 && c.near('rival') && c.s.storms.at(-1)!.day > c.s.day - 60,
    text: 'The shelter ran out of cots at midnight. At one, a truck backs up to the door with sixty more. {rival} is driving. No cameras. Soaked. “Do not make this strange, {friend}. Where do you want them?”',
    options: [
      { id: 'carry', label: 'Pick up the other end of a cot', detail: 'Do not say a word.', fx: { rival: 0.22, energy: -6 }, text: 'You carry thirty cots each. It is the longest you have ever gone without arguing.', mem: 'We carried sixty cots in the rain, and you never told anyone I was there.' },
      { id: 'thank', label: 'Thank {rival} from the podium', detail: 'Tell the whole town.', fx: { rival: 0.1, people: 0.02, foe: 0.02 }, text: '{rival} looks at the floor. It is the first time you have seen that.', mem: 'You thanked me in front of everyone. You did not have to.' },
      { id: 'send', label: '“We have it covered.”', detail: 'You do not have it covered.', fx: { rival: -0.3, people: -0.02 }, text: 'The truck leaves with the cots. People saw.', mem: 'You sent sixty cots away because I was the one driving.' }],
    lapse: { rival: -0.05 }, lapseText: '{rival} unloaded them alone and left before dawn.', lapseMem: 'I left sixty cots at your shelter. Nobody said anything.' },
  { id: 'a-ledger', who: 'aide', title: 'The other list', when: (c) => office(c) && c.broken > 0 && c.near('aide'),
    text: 'The green folder has two lists in it. {aide} turns it around. On the left is what you promised. On the right is what you did. One line on the left is alone. “I am not angry,” says {aide}. “I just think you should see it.”',
    options: [
      { id: 'own', label: 'Tell voters yourself', detail: 'Name the promise, and say why it failed.', fx: { people: 0.02, aide: 0.14, stress: 4 }, text: 'It is a bad five minutes, and then it is over.', mem: 'You read your own broken promise out loud.' },
      { id: 'pin', label: 'Pin it over your desk', detail: 'Finish it before you leave.', fx: { aide: 0.08, stress: 5 }, text: 'It is still there when they paint the office.', mem: 'You pinned the broken promise over your desk.' },
      { id: 'burn', label: '“Nobody else is keeping a list.”', detail: 'Probably true.', fx: { aide: -0.2, stress: -4 }, text: '{aide} closes the folder. “I am,” says {aide}.', mem: 'You told me nobody else was keeping a list.' }],
    lapse: { aide: -0.06 }, lapseText: '{aide} left the folder on your desk. It was moved, not opened.', lapseMem: 'You did not open the folder.' },
  { id: 'p-tip', who: 'reporter', title: 'Not for print', when: (c) => c.tier > 0 && c.years > 1.2 && c.near('reporter') && c.bond('reporter') > -0.2,
    text: '{reporter} walks past your table, stops, and ties a shoe that is not untied. “Someone close to you is talking to a contractor who wants something. I cannot print it yet. I am telling you because you would want to know.” Nobody saw. If you use it, only one person could have told you.',
    options: [
      { id: 'quiet', label: 'Fix it quietly', detail: 'Nobody will know who warned you.', fx: { reporter: 0.14, stress: 4 }, text: 'You move two people and change a lock. The shoe stays tied.', mem: 'I warned you about something, and you never let on.' },
      { id: 'public', label: 'Announce that you caught it', detail: 'You will look sharp. {reporter} will look like a source.', fx: { people: 0.03, reporter: -0.28 }, text: 'Good headline. {reporter} gets a hard question from an editor.', mem: 'I warned you in private, and you held a press conference.' },
      { id: 'ask', label: '“Print it when you have it.”', detail: 'You will not ask for favors.', fx: { reporter: 0.1, people: -0.012 }, text: 'It runs in a month. It says you were told, and did not try to stop it.', mem: 'You told me to print it when I had it.' }],
    lapse: { people: -0.015 }, lapseText: 'You did not act on it. The story ran in a month.', lapseMem: 'I warned you, and you did nothing.' },
  { id: 'p-mail', who: 'reporter', title: 'The postmark', rank: 58, when: (c) => c.did('p-source:lie') && c.ago('p-source:lie') > 1.5 && c.tier > 0,
    text: '{reporter} puts an old notebook on your desk, open to one word: “mail.” “I asked the city for the mail log. Took two years. Nothing came for you that week.” No smile. “I do not care who it was any more. I care that you lied to me.”',
    options: [
      { id: 'sorry', label: '“I did. I was protecting someone.”', detail: 'Say all of it now.', fx: { reporter: 0.12, people: -0.01 }, text: '“You could have just said no,” says {reporter}. “I would have put that in.”', mem: 'You lied to me about the folder. Two years later you admitted it.' },
      { id: 'again', label: '“It must have been lost.”', detail: 'You are in this far.', fx: { reporter: -0.35, people: -0.025 }, text: '{reporter} writes that down too, and underlines it.', mem: 'You lied to me about the folder, twice.' }],
    lapse: { reporter: -0.25 }, lapseText: 'The story ran without you. It was about trust.', lapseMem: 'I caught you in a lie, and you would not see me.' },
  { id: 'p-layoffs', who: 'reporter', title: 'Eleven desks, then four', when: (c) => c.years > 2.2 && c.near('reporter'),
    text: '{paper} is cutting its newsroom. {reporter} is carrying a plant. “Four of us left. I am the one who covers you, and sports.” You could help. You are also the person {reporter} is supposed to watch.',
    options: [
      { id: 'speak', label: 'Speak up for the paper, in public', detail: 'You do not have to like what it prints.', fx: { reporter: 0.12, people: 0.01, job: ['reporter', 'City editor, and most of the staff'] }, text: 'Six hundred people subscribe. “Do not expect a thank-you,” says {reporter}. It is on page two.', mem: 'You stood up for the paper the same week we ran a hard story about you.' },
      { id: 'stay', label: 'Stay out of it', detail: 'It is not your place.', fx: { reporter: 0.03, job: ['reporter', 'Runs a one-person newsletter'] }, text: 'In spring {reporter} starts a newsletter from a kitchen. You are the first subject.', mem: 'You stayed out of it when the paper was dying. That was proper. I noticed, though.' },
      { id: 'job', label: 'Offer {reporter} a job', detail: 'Twice the pay, and on your side.', fx: { reporter: -0.1, people: -0.01, job: ['reporter', 'Runs a one-person newsletter'] }, text: '{reporter} laughs so hard the plant tips over. The offer is in the first newsletter.', mem: 'You tried to hire me the week they cut my desk.' }],
    lapse: { job: ['reporter', 'Runs a one-person newsletter'] }, lapseText: '{reporter} left in spring and started a newsletter.', lapseMem: 'The paper cut my desk, and you said nothing.' },
  { id: 'a-offer', who: 'aide', title: 'Three times the pay', when: (c) => c.tier > 0 && c.years > 3.5 && c.near('aide'),
    text: (c) => `“A consulting firm called. Three times what I make. Josie wants to study music somewhere that costs a house.” {aide} is not smiling. ${c.did('a-email:mine') ? '“I have not forgotten who took the blame for my email.” ' : c.did('a-recital:stay') ? '“I have missed a lot of recitals.” ' : ''}“Tell me what to do.”`,
    options: [
      { id: 'go', label: '“Take it. Go.”', detail: 'You will be on your own for a while.', fx: { aide: 0.2, stress: 6, place: ['aide', 'away'], job: ['aide', 'Partner at a consulting firm'] }, text: '{aide} leaves the green folder on your desk. “You will want this back when I come home.”', mem: 'You told me to take the job, and carried my boxes down.' },
      { id: 'vow', label: '“Stay. Wherever I go, you go.”', detail: 'A promise. {aide} keeps lists.', fx: { aide: 0.14 }, text: '“All right,” says {aide}, and writes it down.', mem: 'You promised that wherever you go, I go.' },
      { id: 'need', label: '“I cannot do this without you.”', detail: 'True, and a little unfair.', fx: { aide: -0.08, stress: -3 }, text: '{aide} turns them down that night. It is a while before you hear about music again.', mem: 'I turned down three times the pay because you said you could not do it without me.' }],
    lapse: { aide: -0.15, place: ['aide', 'away'], job: ['aide', 'Partner at a consulting firm'] }, lapseText: '{aide} waited two weeks for an answer, then signed.', lapseMem: 'I asked you what to do. You did not say.' },
  { id: 'a-home', who: 'aide', title: 'Free coffee', rank: 57, when: (c) => !c.near('aide') && c.s.story!.cast.aide.place === 'away' && c.ago('a-offer') > 1.8,
    text: '{aide} calls from an airport. “The coffee here is free, and nobody argues with me. I am so bored I could cry. Is the folder still on your desk?”',
    options: [
      { id: 'yes', label: '“It never moved.”', detail: 'Come home.', fx: { aide: 0.15, stress: -10, place: ['aide', 'near'], job: ['aide', 'Senior adviser'] }, text: '{aide} is at your door by Monday, already annoyed about something.', mem: 'You kept the folder on your desk the whole time I was gone.' },
      { id: 'wait', label: '“Give it one more year.”', detail: 'The cello is not paid for yet.', fx: { aide: 0.1, place: ['aide', 'near'], job: ['aide', 'Adviser, by phone, after eight'] }, text: 'So {aide} calls every night after eight instead. It is the same as before, with more airports.', mem: 'You told me to finish paying for the cello first.' }],
    lapse: { place: ['aide', 'near'], job: ['aide', 'Adviser, by phone, after eight'] }, lapseText: '{aide} came home anyway.', lapseMem: 'I came home without being asked.' },
  { id: 'a-vow', who: 'aide', title: '“Wherever I go, you go”', rank: 88, when: (c) => c.did('a-offer:vow') && c.tier >= 2 && c.inOffice < 1 && c.near('aide'),
    text: 'New building, new badge. Your new party leaders have a list of approved advisers. {aide} is not on it. {aide} is in the lobby with one suitcase and the green folder. “You said it. I wrote it down.”',
    options: [
      { id: 'keep', label: 'Walk {aide} in yourself', detail: 'The leaders will remember it.', fx: { aide: 0.3, people: 0.005, stress: 4, job: ['aide', 'Chief adviser'] }, text: 'You carry the suitcase. Someone important asks who that is. “The reason I am here,” you say.', mem: 'You promised, and then you carried my suitcase in.' },
      { id: 'break', label: '“Give me six months.”', detail: 'You need these people first.', fx: { aide: -0.4, stress: -2, job: ['aide', 'Back home, waiting for a call'] }, text: '{aide} takes the folder out, finds a line, and crosses it out with great care.', mem: 'You promised that wherever you go, I go. Then you asked for six months.' }],
    lapse: { aide: -0.35, job: ['aide', 'Back home, waiting for a call'] }, lapseText: '{aide} sat in the lobby until it closed.', lapseMem: 'I sat in that lobby until it closed.' },

  // The middle years.
  { id: 'r-name', who: 'rival', title: 'What {rival} calls you', rank: 52, when: (c) => c.tier > 0 && c.years > 2 && c.near('rival') && (c.bond('rival') > 0.12 || c.won > 2),
    text: 'A ribbon cutting, in the wind. {rival} is next to you for the photo. The pen is not clicking. “That was a good vote, {first}.” You both hear it. In all these years, {rival} has only ever called you “friend.”',
    options: [
      { id: 'say', label: '“Thank you, {rivalFirst}.”', detail: 'Leave it there.', fx: { rival: 0.15 }, text: 'Neither of you mentions it again. It is your name from then on.', mem: 'I used your name, and you did not make a thing of it.' },
      { id: 'tease', label: '“You do know my name!”', detail: 'You have waited a long time for this.', fx: { rival: 0.06, stress: -4 }, text: '“I have always known it,” says {rival}. “That was the point.”', mem: 'I used your name once, and you announced it to a ribbon cutting.' }],
    lapse: { rival: 0.03 }, lapseText: 'The wind took it. You were not sure you had heard right.', lapseMem: 'I used your name. I do not think you heard.' },
  { id: 'r-broke', who: 'rival', title: 'A reference', when: (c) => c.tier > 0 && c.years > 4.5 && c.near('rival'),
    text: 'The company {rival} started after city hall has failed. So has the marriage. {rivalFirst} is in your waiting room with no appointment. “There is a job running the food bank. They want a letter from someone in office. Everyone else I know owes me money, or hates me.”',
    options: [
      { id: 'write', label: 'Write it, and mean it', detail: '“The hardest worker I ever ran against.”', fx: { rival: 0.3, aide: 0.03, job: ['rival', 'Runs the food bank'] }, text: 'The food bank has never been so well organized, or so afraid.', mem: 'You wrote me a letter when no one else would. I still have it.' },
      { id: 'refuse', label: 'Say no, kindly', detail: 'You do not owe {rival} this.', fx: { rival: -0.15, job: ['rival', 'Between things'] }, text: '{rival} nods. “I would have said no too.” That is worse, somehow.', mem: 'I asked you for a letter. You said no, kindly.' },
      { id: 'tell', label: 'Say no, and let it get around', detail: '{rival} would do it to you.', fx: { rival: -0.45, street: 0.06, aide: -0.1, job: ['rival', 'Between things'] }, text: 'It is a very funny story. {aide} does not laugh.', mem: 'I came to you with nothing, and you told it as a joke.' }],
    lapse: { rival: -0.12, job: ['rival', 'Between things'] }, lapseText: '{rival} waited an hour, then left.', lapseMem: 'I sat in your waiting room for an hour.' },
  { id: 'a-photos', who: 'aide', title: 'The shoebox', when: (c) => c.years > 5.5 && c.near('rival') && c.bond('rival') < 0.4 && c.near('aide'),
    text: 'A volunteer has left a shoebox on your porch. Photographs of {rival}’s brother, who has been in and out of jail and who nobody talks about. {aide} has not taken off a coat. “There is one of these in every career. This is ours. What do we do with it?”',
    options: [
      { id: 'return', label: 'Drive it to {rival}’s house', detail: 'Tonight, yourself.', fx: { rival: 0.35, aide: 0.15 }, text: '{rival} takes the box and stands there. “Did you make copies?” You say no. {rival} believes you.', mem: 'You drove my brother’s photographs to my door and kept no copies.' },
      { id: 'burn', label: 'Burn it', detail: 'Nobody ever has to know.', fx: { aide: 0.12, stress: -2 }, text: 'You and {aide} stand over a barbecue in winter coats. Neither of you says his name.', mem: 'We burned the shoebox together. We never talked about it.' },
      { id: 'use', label: 'Let it find its way to someone', detail: 'It would end {rival}.', fx: { rival: -0.7, aide: -0.4, foe: -0.12, street: 0.14, reporter: -0.1 }, text: 'It works. {rival}’s brother moves two states away. {aide} hands you the green folder and goes for a long walk.', mem: 'You used the shoebox. I should have stopped you.' }],
    lapse: { aide: -0.1 }, lapseText: '{aide} burned it alone.', lapseMem: 'You left the shoebox to me. I burned it.' },
  { id: 'r-box', who: 'rival', title: '“I know it was you”', rank: 72, when: (c) => c.did('a-photos:use') && c.ago('a-photos:use') > 0.5,
    text: '{rival} is on your front step, older than last month. “He was doing well. He had a job at a tire shop.” The pen is in a fist. “I have hit you with everything I had for years. I never once touched your family.”',
    options: [
      { id: 'own', label: '“It was me. I am sorry.”', detail: 'There is no good way to say it.', fx: { rival: 0.25, aide: 0.15, stress: 8 }, text: '“I know,” says {rival}. It is not forgiveness. It is something.', mem: 'You looked at me on your own front step and said it was you.' },
      { id: 'deny', label: '“I do not know what you mean.”', detail: 'You both know.', fx: { rival: -0.2, aide: -0.1 }, text: '{rival} looks at you for a long time, and then at your windows, and goes.', mem: 'You lied to me on your own front step.' }],
    lapse: { rival: -0.15 }, lapseText: 'You did not open the door.', lapseMem: 'I saw your curtain move.' },
  { id: 'r-show', who: 'rival', title: 'An hour, live', when: (c) => c.years > 6.5 && c.near('rival') && c.tier > 0,
    text: '{rival} has a radio show now. People pull over to listen to it. “An hour with my favorite mistake,” says the invitation. “Live. No topics barred. Bring {aide}, if you need a grown-up.”',
    options: [
      { id: 'go', label: 'Go on the show', detail: 'You have waited years for a fair fight.', test: 'speaking', ease: 0.1, fx: { people: 0.035, rival: 0.12, job: ['rival', 'Hosts the biggest radio show in the state'] }, text: 'You argue for fifty minutes and laugh for ten. People play the ten.', mem: 'You came on my show and made me laugh. Live.', bad: { people: -0.02, rival: 0.05, job: ['rival', 'Hosts the biggest radio show in the state'] }, badText: 'You forget a number. {rival} does not.', badMem: 'You came on my show without your numbers.' },
      { id: 'no', label: 'Decline, politely', detail: 'It is a trap with a theme song.', fx: { rival: -0.05, people: -0.008, job: ['rival', 'Hosts the biggest radio show in the state'] }, text: '{rival} interviews an empty chair for an hour. It is quite good.', mem: 'I interviewed an empty chair. It was better company.' }],
    lapse: { job: ['rival', 'Hosts the biggest radio show in the state'] }, lapseText: '{rival} interviewed an empty chair for an hour.', lapseMem: 'I interviewed an empty chair with your name on it.' },
  { id: 'p-desk', who: 'reporter', title: 'The capital desk', rank: 68, when: (c) => c.tier >= 2 && c.inOffice > 0.1 && c.inOffice < 2.5 && c.near('reporter'),
    text: 'Someone in {capital} says “One more thing” behind you, and you know the voice. {reporter} has a new badge. “They gave me the statehouse. I suppose that is your fault.” The notebook says 41.',
    options: [
      { id: 'glad', label: '“I am glad it is you.”', detail: 'You might regret that.', fx: { reporter: 0.1, stress: -3, job: ['reporter', 'Statehouse correspondent'] }, text: '“You will not be,” says {reporter}, pleased.', mem: 'You said you were glad it was me.' },
      { id: 'rules', label: 'Set some ground rules', detail: 'It is a bigger stage.', fx: { reporter: -0.06, people: 0.005, job: ['reporter', 'Statehouse correspondent'] }, text: '{reporter} writes the rules down, numbers them, and breaks the second one by lunch.', mem: 'You met me in the capital with a list of rules.' }],
    lapse: { job: ['reporter', 'Statehouse correspondent'] }, lapseText: '{reporter} found the press room without your help.', lapseMem: 'You walked right past me in the capital.' },
  { id: 'a-monument', who: 'aide', title: 'Four hundred and twelve steps', rank: 86, when: (c) => c.s.congress?.seated === true && c.inOffice > 0.04 && c.inOffice < 1.5 && c.near('aide'),
    text: '{aide} walks you to the big marble steps after dark, with two paper cups. The whole city is lit up behind them. “I looked it up. People come here once in their lives and take a picture. You have a key.” The green folder has a new label. It says HOME, in capital letters.',
    options: [
      { id: 'sit', label: 'Sit down and say nothing for a while', detail: 'The votes can wait.', fx: { aide: 0.12, stress: -6 }, text: 'A tour bus goes by. Somebody waves. You both wave back.', mem: 'We sat on the steps and you did not check your phone once.' },
      { id: 'folder', label: 'Open the folder', detail: 'Home does not wait.', fx: { aide: 0.06, people: 0.012 }, text: 'It is forty letters, sorted by town. You answer nine before the coffee is cold.', mem: 'You answered letters on the marble steps.' }],
    lapse: { aide: -0.04 }, lapseText: '{aide} went to see the steps alone.', lapseMem: 'I wanted to show you the steps.' },
  { id: 'a-iowa', who: 'aide', title: 'Nine below in Iowa', rank: 92, when: (c) => trail(c) && c.s.race!.phase === 'primary' && c.s.run!.contests.length === 0 && c.s.day > c.s.race!.primary! - 75 && c.near('aide'),
    text: 'A church basement, a county you cannot find on a map, nine degrees below zero. {aide} counts the chairs. “Forty out, eleven full.” Then, more quietly: “Eleven. You know I am going to say it.” The green folder is under one arm, held shut with a rubber band now.',
    options: [
      { id: 'talk', label: 'Talk to the eleven as if they were a thousand', detail: 'You have done this before.', test: 'charisma', ease: 0.25, fx: { aide: 0.12, volunteers: 8, people: 0.012 }, text: 'You stay two hours. On the way out every one of them takes a sign, and one takes nine.', mem: 'Eleven people in a basement again, and you gave them everything.', bad: { aide: 0.06, energy: -4 }, badText: 'The heater is louder than you are. Nobody leaves early, though. They have manners.', badMem: 'The heater won, but you stayed until the last hand was shaken.' },
      { id: 'kitchen', label: 'Move everyone upstairs to the kitchen', detail: 'It is warmer, and there is pie.', fx: { aide: 0.1, stress: -5, street: 0.02 }, text: '{aide} does the dishes with a retired judge who has decided the last four of these. The judge says you were all right.', mem: 'You campaigned in a kitchen, the way you started.' }],
    lapse: { aide: -0.05 }, lapseText: '{aide} spoke to the eleven for you.', lapseMem: 'I gave your speech in Iowa. I was not bad.' },
  { id: 'r-bus', who: 'rival', title: 'Room 214', rank: 78, when: (c) => trail(c) && !c.foe && c.s.run!.contests.length > 0 && c.near('rival'),
    text: 'A motel off the interstate, close to midnight. {rival} is sitting in the only chair outside the ice machine, clicking the pen. “I drove four hours, {friend}. Do not make it a thing. Everyone on television says they know you. I am the only one who has actually tried to beat you.”',
    options: [
      { id: 'advise', label: 'Ask how you would beat yourself', detail: 'Nobody has studied you longer.', fx: { rival: 0.16, people: 0.018 }, text: 'It takes an hour and it hurts. By morning you have dropped one story, one tie and a habit of saying “frankly.”', mem: 'You asked me how to beat you, and you wrote it down.' },
      { id: 'stage', label: 'Ask {rival} to stand up for you in public', detail: 'It would mean something, from them.', test: 'trust', fx: { rival: 0.1, people: 0.03 }, text: '“I have opposed this person for years,” {rival} tells the cameras. “I am tired. They are not.” It runs everywhere.', mem: 'I endorsed you. I still cannot believe it.', bad: { rival: -0.04 }, badText: '“No,” says {rival}, kindly for once. “I have a reputation.” They leave you half a bag of ice.', badMem: 'You asked for my endorsement next to an ice machine.' },
      { id: 'home', label: 'Say good night', detail: 'You have a 5 AM flight.', fx: { rival: -0.08, energy: 5 }, text: 'You sleep. In the morning there is a note under the door with one good idea on it.', mem: 'I drove four hours and you went to bed.' }],
    lapse: { rival: -0.05 }, lapseText: '{rival} waited until one, then drove home.', lapseMem: 'I sat by that ice machine until one in the morning.' },
  { id: 'p-plane', who: 'reporter', title: 'Seat 14C', rank: 84, when: (c) => trail(c) && c.s.race!.phase === 'general' && c.s.run!.stage === 'general' && c.near('reporter'),
    text: '{reporter} has a seat at the back of your plane now, and a notebook with a number so high it has a comma. Somewhere over the plains the lights are off and everyone else is asleep. “One question. No, really, one. That first night, when you stood up. Did you already want this?”',
    options: [
      { id: 'yes', label: '“Some of it. Yes.”', detail: 'It is not the answer your staff would pick.', test: 'trust', ease: 0.15, fx: { reporter: 0.16, people: 0.016 }, text: 'The story starts with your answer. People quote it to you in diners, and they mean it well.', mem: 'You told me the truth at thirty thousand feet.', bad: { reporter: 0.12, people: -0.012 }, badText: 'The headline is one word long, and the word is “Yes.” The rest of the story is kinder.', badMem: 'You told me the truth, and the headline was hard on you.' },
      { id: 'no', label: '“I wanted the room to stay open.”', detail: 'That is true too.', fx: { reporter: 0.09, people: 0.008 }, text: '{reporter} writes it down, then looks out of the window for a while. “It is still open, you know. I checked.”', mem: 'You said you only wanted that room to stay open.' },
      { id: 'sleep', label: 'Pretend to be asleep', detail: 'It is one in the morning.', fx: { reporter: -0.08, energy: 5 }, text: 'The story says you were asleep. It says it in quotation marks.', mem: 'You pretended to be asleep on the plane.' }],
    lapse: { reporter: -0.05 }, lapseText: '{reporter} ran the story without an answer.', lapseMem: 'You never did answer my one question.' },
  { id: 'w-first', who: 'aide', title: 'The first night', rank: 94, when: (c) => white(c) && c.inOffice < 0.25 && c.near('aide'),
    text: 'The last guest has gone home and nobody can find the light switches. {aide} is sitting on the floor of the Oval Office with their shoes off and the green folder open. It has one page left. “I kept this one blank. I did not want to jinx it.” The pen is out. “So. What goes on it?”',
    options: [
      { id: 'people', label: '“The names of the people who got us here.”', detail: 'It will take both sides.', fx: { aide: 0.16, stress: -4 }, text: 'You write until two. {aide} remembers the woman with the folding chairs. You had forgotten the woman with the folding chairs.', mem: 'We wrote down every name, that first night.' },
      { id: 'one', label: '“One thing. The one we cannot leave without.”', detail: 'Then you have to do it.', fx: { aide: 0.1, people: 0.008 }, text: 'You write it down and {aide} reads it twice. “All right,” they say. “Four years. That is not very long.”', mem: 'You wrote down one thing. I still have the page.' },
      { id: 'sleep', label: '“Go home. Tomorrow is already here.”', detail: 'It is ten past one.', fx: { aide: -0.03, energy: 8 }, text: '{aide} closes the folder and leaves the page blank. They find the light switch on the way out.', mem: 'The page stayed blank that first night.' }],
    lapse: { aide: -0.06 }, lapseText: '{aide} put the blank page in the desk and went home.', lapseMem: 'I left you a blank page and you never asked about it.' },
  { id: 'w-rival', who: 'rival', title: 'The visitor’s badge', rank: 80, when: (c) => white(c) && c.inOffice > 0.6 && c.near('rival'),
    text: '{rival} is in the Roosevelt Room with a paper badge that says VISITOR. The silver pen is clicking slowly. “I had a speech ready for this room, {friend}. I wrote it when I was eleven.” They look at the ceiling. “It turns out that I would rather tell you what you are getting wrong. Somebody should, and they are all scared of you now.”',
    options: [
      { id: 'listen', label: '“Sit down. Start with the worst one.”', detail: 'There is a list. It is laminated.', fx: { rival: 0.17, people: 0.01 }, text: 'It takes two hours. Eleven things. Seven of them are right, and one of them is about your handwriting.', mem: 'You sat there and let me tell the president off.' },
      { id: 'job', label: '“Then come and work here.”', detail: 'You both know it is a terrible idea.', test: 'trust', ease: 0.05, fx: { rival: 0.2, stress: 3 }, text: 'They laugh, and then they stop. “Ask me again in a year.” They keep the badge.', mem: 'You offered me a desk in that house.', bad: { rival: 0.05 }, badText: '“So I would have to call you that? In front of people? No.” But they keep the badge.', badMem: 'You offered me a desk. I would have had to call you by your title.' },
      { id: 'speech', label: '“Give the speech. Nobody is looking.”', detail: 'The room is empty.', fx: { rival: 0.13, aide: 0.03 }, text: 'They stand up straight and do all of it, from memory. It is good. It really is good. You clap, and neither of you ever mentions it again.', mem: 'I gave my speech in that room. You were the only one there.' }],
    lapse: { rival: -0.08 }, lapseText: '{rival} waited forty minutes and mailed the badge back to you.', lapseMem: 'I had a badge and an appointment. You had something better.' },
  { id: 'w-reporter', who: 'reporter', title: 'Off the record', rank: 78, when: (c) => white(c) && c.inOffice > 1.4 && c.near('reporter'),
    text: '{reporter} closes the notebook, which you have never seen happen. “This one is not for the paper. People keep asking me what you were like before. I tell them about the community center.” A pause. “I do not know what to tell them about now. What should I say?”',
    options: [
      { id: 'tired', label: '“Say that I am tired, and still trying.”', detail: 'You had not said it out loud before.', fx: { reporter: 0.17, stress: -5 }, text: '{reporter} nods for a while. The notebook stays shut. The next morning there is a coffee on your desk with no note.', mem: 'You told me you were tired. I never printed it.' },
      { id: 'write', label: '“Write what you see.”', detail: 'You mean it.', test: 'trust', ease: 0.1, fx: { reporter: 0.12, people: 0.014 }, text: 'It runs on Sunday. It is not all kind, and it is all true. People read it to each other.', mem: 'You told me to write what I saw. So I did.', bad: { reporter: 0.12, people: -0.01 }, badText: 'It runs on Sunday. It is all true. You wish some of it were not.', badMem: 'You told me to write what I saw, and it hurt you.' },
      { id: 'joke', label: '“Say I got taller.”', detail: 'Change the subject.', fx: { reporter: -0.02, energy: 3 }, text: '{reporter} laughs and opens the notebook again. You can hear the page number being written.', mem: 'I asked you a real question and you told me a joke.' }],
    lapse: { reporter: -0.06 }, lapseText: '{reporter} stopped asking, and went back to the briefing room.', lapseMem: 'I asked you what to tell people. I am still waiting.' },
  { id: 'w-bench', who: 'aide', title: 'The last bench in Washington', rank: 82, when: (c) => white(c) && c.inOffice > 2.8 && c.near('aide'),
    text: 'It is snowing on the South Lawn. {aide} has brushed off half of a bench. “I did some math. If you count the drive home from the community center as day one, we have been doing this for a very long time.” They hold out a paper cup. “Was it worth it? You can lie. I will know, but you can.”',
    options: [
      { id: 'yes', label: '“Every folding chair.”', detail: 'You do not have to think about it.', fx: { aide: 0.16, stress: -6 }, text: '{aide} laughs until the snow falls off the back of the bench. “I hated those chairs,” they say.', mem: 'You said it was worth every folding chair.' },
      { id: 'cost', label: '“I missed a lot of dinners.”', detail: 'So did they.', fx: { aide: 0.13, energy: 4 }, text: 'You sit there and count the ones you remember. It gets dark. Neither of you goes in for the call.', mem: 'We counted the dinners we missed. In the snow.' },
      { id: 'more', label: '“Ask me when it is finished.”', detail: 'There is still a year.', fx: { aide: 0.05, people: 0.006 }, text: '“It is never finished,” says {aide}. “That is how you can tell it was real.” They leave you the cup.', mem: 'You said to ask you when it was finished. I am going to.' }],
    lapse: { aide: -0.05 }, lapseText: '{aide} drank both cups and came inside.', lapseMem: 'I saved you half of a bench in the snow.' },
  { id: 'r-green', who: 'rival', title: 'The green room', rank: 60, when: (c) => c.s.congress?.seated === true && c.inOffice > 0.4 && c.years > 1 && c.near('rival'),
    text: 'A television studio, seven in the morning. {rival} is in the other makeup chair with a paper collar on. “They called me to say something mean about you. National television, {friend}. Do you know how long I have waited for this?” The pen clicks. “What would you like me to say?”',
    options: [
      { id: 'truth', label: '“Whatever is true.”', detail: 'There is plenty of it.', fx: { rival: 0.16, people: 0.008 }, text: '{rival} goes on air and says you are stubborn, slow to return calls, and honest. It is the nicest thing anyone says about you all year.', mem: 'You told me to say whatever was true. So I did.' },
      { id: 'mean', label: '“Say something mean about my tie.”', detail: 'Give them a show.', fx: { rival: 0.08, stress: -3 }, text: 'The bit runs four minutes. The host cannot get a word in.', mem: 'We were good on television. I hated that.' },
      { id: 'leave', label: 'Ask the producer to move you', detail: 'You do not have to do this.', fx: { rival: -0.14 }, text: '{rival} says the mean thing, and then two more.', mem: 'You had me moved to another room.' }],
    lapse: { rival: -0.06 }, lapseText: '{rival} went on without you and had a wonderful time.', lapseMem: 'You did not show up to our television debut.' },
  { id: 'r-hall', who: 'rival', title: 'A familiar pen', when: (c) => c.tier >= 2 && c.years > 5 && c.inOffice > 0.5 && c.near('rival'),
    text: (c) => `Click. Click. You know it before you see it. {rival} is leaning on a marble column in {capital} with a visitor’s badge. ${c.did('r-broke:write') ? '“Food banks. The state owes us four million dollars, and I am here to embarrass someone. ' : '“I represent people now. Do not ask which people. '}You are the only one in this building who knows what I am like. That is why I came to you.”`,
    options: [
      { id: 'help', label: 'Open two doors for {rival}', detail: 'You know which ones.', fx: { rival: 0.18, people: 0.005, job: ['rival', 'Lobbyist, and good at it'] }, text: 'It takes {rival} eleven minutes to get what took you a year.', mem: 'You opened two doors for me in the capital.' },
      { id: 'trade', label: 'Ask for something back', detail: 'A little quiet at home.', fx: { rival: 0.06, street: 0.08, job: ['rival', 'Lobbyist, and good at it'] }, text: '“There you are,” says {rival}. “I was afraid you had turned nice.”', mem: 'You made me pay for the doors. I respected that.' },
      { id: 'none', label: '“The tour starts at the front desk.”', detail: 'You are busy.', fx: { rival: -0.14, stress: -2, job: ['rival', 'Lobbyist, and good at it'] }, text: '{rival} takes the tour. The guide quits a week later.', mem: 'You sent me on the public tour.' }],
    lapse: { job: ['rival', 'Lobbyist, and good at it'] }, lapseText: '{rival} found another door.', lapseMem: 'I waited by a column for you.' },
  { id: 'p-fix', who: 'reporter', title: 'Page nine', when: (c) => c.tier > 0 && c.years > 7.5 && c.near('reporter'),
    text: 'The front page says you missed a vote. You did not miss it. The correction is on page nine, under the tide tables, in a place with no tide. {reporter} is at your door, holding it. “That was me. I got it wrong.”',
    options: [
      { id: 'grace', label: '“You got one wrong, in all this time.”', detail: 'Let it go.', fx: { reporter: 0.22 }, text: '{reporter} stands there a moment longer than usual. There is no last question.', mem: 'I got a story about you wrong. You counted how many I had got right.' },
      { id: 'front', label: 'Ask for it on the front page', detail: 'Same size, same place.', fx: { people: 0.02, reporter: -0.03 }, text: 'It runs on the front page. {reporter} argued for it.', mem: 'You asked for the front page, and you were right to.' },
      { id: 'boss', label: 'Call the owner', detail: 'You have the number.', fx: { reporter: -0.35, people: 0.01 }, text: 'You get an apology and a gift basket. {reporter} gets a month of obituaries.', mem: 'I made one mistake, and you called my boss.' }],
    lapse: { reporter: -0.02 }, lapseText: 'You were not in. {reporter} slid page nine under the door.', lapseMem: 'I slid a correction under your door.' },
  { id: 'p-dig', who: 'reporter', title: 'Three boxes of records', rank: 48, when: (c) => c.tier > 0 && c.years > 3 && (c.broken > 1 || c.crossed) && c.near('reporter'),
    text: '“I have been reading about you for a month,” says {reporter}. There are three boxes. “It is not all good. I would like you to go through it with me, page by page, before I print it.”',
    options: [
      { id: 'sit', label: 'Sit down and go page by page', detail: 'All three boxes.', test: 'trust', ease: 0.1, fx: { reporter: 0.16, people: 0.01, energy: -8 }, text: 'It takes two days. The story is hard and fair, and it ends with the two days.', mem: 'You sat with me for two days and three boxes.', bad: { reporter: 0.1, people: -0.03, energy: -8 }, badText: 'Box two is worse than you remember.', badMem: 'You sat with me for two days. Box two hurt.' },
      { id: 'lawyer', label: 'Send a lawyer', detail: 'Every word will be checked.', fx: { reporter: -0.18, people: -0.02 }, text: 'The story has a paragraph about the lawyer. It is the longest one.', mem: 'I brought three boxes. You sent a lawyer.' }],
    lapse: { reporter: -0.12, people: -0.035 }, lapseText: 'It ran on a Sunday, all three boxes.', lapseMem: 'You would not look in the boxes.' },
  { id: 'a-josie', who: 'aide', title: 'Josie', rank: 50, when: (c) => c.did('a-recital') && c.ago('a-recital') > 8.5 && c.near('aide'),
    text: (c) => `A tall young person with a cello case is in your doorway. ${c.did('a-recital:go') || c.did('a-recital:both') ? '“You are the one who made sure somebody came to my recital,” says Josie. “I play a lot better now.”' : '“You are why there is an empty chair in the video,” says Josie, cheerfully. “I have been waiting nine years to say that.”'} She wants a summer job. {aide} is in the hall, pretending to read a wall.`,
    options: [
      { id: 'hire', label: 'Put her on the front desk', detail: 'She will meet everyone.', fx: { aide: 0.15, volunteers: 4, people: 0.005 }, text: 'By July she knows every caller by voice. She reorganizes the green folder. {aide} allows it.', mem: 'You gave Josie her first job.' },
      { id: 'play', label: 'Ask her to play something first', detail: 'You owe her an audience.', fx: { aide: 0.22, stress: -8 }, text: 'The whole floor stops working. {aide} has something in one eye.', mem: 'You stopped the whole office to hear Josie play.' },
      { id: 'no', label: 'Say there are rules about family', detail: 'There are.', fx: { aide: -0.1, reporter: 0.03 }, text: '“Told you,” says Josie to the wall that {aide} is reading.', mem: 'You told Josie there were rules.' }],
    lapse: { aide: -0.06 }, lapseText: 'Josie left her number with the front desk.', lapseMem: 'Josie waited in your hall for an hour.' },
  { id: 'p-hundred', who: 'reporter', title: 'Notebook 100', when: (c) => c.years > 10 && c.near('reporter'),
    text: (c) => `{reporter} has a new notebook and an old question. ${c.open ? '“In a parking lot, a long time ago, I asked who you were. You told me what you were going to do. It is not the same thing.”' : '“I have written about you for ten years, and I never asked you this.”'} Notebook 100, page one. “Who are you?”`,
    options: [
      { id: 'town', label: '“Someone from {town}.”', detail: 'Still.', fx: { people: 0.02, reporter: 0.06 }, text: '{reporter} looks at it for a while. “That will do.”', mem: 'I asked who you were. You said, “Someone from {town}.”' },
      { id: 'unsure', label: '“I used to know.”', detail: 'It just comes out.', fx: { reporter: 0.16, stress: -6 }, text: 'The pencil does not move. “I will not print that,” says {reporter}.', mem: 'I asked who you were. You said, “I used to know.” I never printed it.' },
      { id: 'boss', label: '“The one who gets it done.”', detail: 'And you have the list to prove it.', fx: { people: 0.012, reporter: -0.03 }, text: 'It is a fine quote. {reporter} has a drawer full of fine quotes.', mem: 'I asked who you were. You gave me a slogan.' }],
    lapse: { reporter: -0.03 }, lapseText: 'Page one of notebook 100 is blank.', lapseMem: 'I left page one blank for you.' },
  { id: 'a-heart', who: 'aide', title: 'The first missed meeting', rank: 54, when: (c) => c.years > 11.5 && c.near('aide'),
    text: 'In all these years {aide} has never missed the Monday meeting. The chair is empty. Josie calls at nine. “It is the heart. It is all right. It is mostly all right.” You have the biggest vote of the month in two hours.',
    options: [
      { id: 'go', label: 'Go to the hospital', detail: 'Let the vote happen without you.', fx: { aide: 0.35, people: -0.015 }, text: '“You missed the vote for this?” says {aide}. “I have taught you nothing.” The hand does not let go of yours.', mem: 'You missed a vote to sit by my bed.' },
      { id: 'after', label: 'Vote, then drive like mad', detail: 'You can do both.', fx: { aide: 0.15, energy: -8 }, text: 'You are there by one. {aide} has already read the roll call. “You should have amended it.”', mem: 'You voted, and were at the hospital by one.' },
      { id: 'send', label: 'Send flowers and call tonight', detail: 'There will be a crowd there anyway.', fx: { aide: -0.25 }, text: 'There was no crowd.', mem: 'You sent flowers.' }],
    lapse: { aide: -0.3 }, lapseText: 'You meant to call.', lapseMem: 'You meant to call.' },
  { id: 'r-young', who: 'rival', title: 'Somebody new', when: (c) => c.years > 13 && c.near('rival') && c.tier > 0,
    text: 'The new one is thirty-one, very handsome, and has never been to a budget hearing. “They called us both dinosaurs,” says {rival}. “On the same day. I have never been so insulted.” Click. “I have a dreadful idea.”',
    options: [
      { id: 'team', label: 'Do one event together', detail: 'The two of you, one stage, after all this time.', fx: { rival: 0.2, people: 0.035 }, text: 'You finish each other’s insults. The room stands up. The new one never quite recovers.', mem: 'We did one night on the same stage. I still say I was funnier.' },
      { id: 'alone', label: 'Say you can handle it alone', detail: 'You always have.', fx: { rival: -0.04, people: 0.008 }, text: '“Suit yourself,” says {rival}, and sounds sorry about it.', mem: 'I had a dreadful idea, and you turned it down.' }],
    lapse: {}, lapseText: '{rival} did it alone. It was only half as good.', lapseMem: 'I did our act alone.' },
  { id: 'p-book', who: 'reporter', title: 'The book', when: (c) => c.years > 15 && c.near('reporter'),
    text: '“Four hundred pages,” says {reporter}. “It is about you. It is not a love letter.” Two hundred and six notebooks are in the back of a car. “I need one thing from you. Your own papers. The ones nobody has asked for.”',
    options: [
      { id: 'all', label: 'Hand over everything', detail: 'Including the green folder.', fx: { reporter: 0.2, people: 0.02, aide: -0.03, job: ['reporter', 'Author, with a day job'] }, text: 'Chapter four is hard to read. You read it twice. It is true.', mem: 'You gave me every paper you had. I found things you had forgotten.' },
      { id: 'read', label: 'Ask to read it first', detail: 'It is your life.', fx: { reporter: -0.08, job: ['reporter', 'Author, with a day job'] }, text: '“No,” says {reporter}. “But I like that you asked.” That is in the book.', mem: 'You asked to read it first. I put that in.' },
      { id: 'no', label: 'Say no', detail: 'Some of it is not only yours.', fx: { reporter: -0.02, aide: 0.06, job: ['reporter', 'Author, with a day job'] }, text: 'The book has a chapter called “No.” It is oddly kind.', mem: 'You would not give me the papers. You were protecting people.' }],
    lapse: { job: ['reporter', 'Author, with a day job'] }, lapseText: 'The book came out without you in it, except on every page.', lapseMem: 'I wrote four hundred pages, and you never answered one letter.' },
  { id: 'r-clerk', who: 'rival', title: 'The last two in the room', rank: 46, when: (c) => c.years > 16.2 && c.near('rival') && !!c.open,
    text: (c) => `The old city clerk has died, the one who asked for your name. After the service, only you and {rival} are left with the folding chairs. “I have wondered for years,” says {rival}. “${c.open!.podium === 'memo' ? 'You could have kept that letter and owned me for life. Why did you read it out?”' : c.open!.podium === 'trap' ? 'You had the letter on your lap when you asked me. You let me lie. Did you know what that would do to me?”' : 'What was in that green folder? You held it the whole time, and never opened it.”'}`,
    options: [
      { id: 'truth', label: 'Tell the truth', detail: 'It has been long enough.', fx: { rival: 0.3, stress: -8 }, text: '{clerk}', mem: 'We stacked the last chairs together, and you told me the truth about that night.' },
      { id: 'keep', label: '“I do not remember.”', detail: 'You remember all of it.', fx: { rival: -0.05 }, text: '“Yes, you do,” says {rival}, not unkindly, and takes the other end of the table.', mem: 'You said you did not remember. You remember.' }],
    lapse: {}, lapseText: 'You left by the side door. {rival} folded the chairs.', lapseMem: 'I folded the chairs alone.' },
  { id: 'a-folder', who: 'aide', title: 'The green folder', rank: 49, when: (c) => c.years > 18.8 && c.near('aide'),
    text: (c) => `{aide} comes in without knocking, for the last time, and puts the green folder on your desk. ${c.open ? 'Inside is page two, the original, gone soft at the folds. ' : ''}“I am tired, and I am proud, and I am going to go and listen to a lot of cello.” In the doorway Josie is holding a folder of her own. It is blue.`,
    options: [
      { id: 'josie', label: 'Ask Josie to sit down', detail: 'She has been ready for years.', fx: { aide: 0.2, stress: 4, heir: true }, text: '“The nice version, or the true one?” says Josie. In the hall, {aide} laughs out loud.', mem: 'You gave my chair to Josie. I left the building singing.' },
      { id: 'stay', label: 'Ask for one more year', detail: 'You are not ready.', fx: { aide: -0.05, stress: -3 }, text: '“I knew you would say that,” says {aide}, and sits down. It is one more year. Then it is another.', mem: 'I tried to retire. You asked for one more year.' }],
    lapse: { heir: true }, lapseText: '{aide} left the folder on your desk. Josie was there on Monday.', lapseMem: 'I left the folder on your desk.' },
  { id: 'r-pen', who: 'rival', title: 'The pen', rank: 47, when: (c) => c.years > 21.4 && c.near('rival'),
    text: (c) => `{rival} is selling the house and moving somewhere with a lake. ${c.bond('rival') > 0.2 ? '“You were the best thing that ever happened to my career. You ended it.” ' : '“I spent the best years of my life trying to beat you. I would like some of them back.” '}The silver pen is on your desk, not clicking. “It has never worked, you know. There is no ink in it. I just like the sound.”`,
    options: [
      { id: 'take', label: 'Take the pen', detail: 'And click it, once.', fx: { rival: 0.2, stress: -6, place: ['rival', 'gone'], job: ['rival', 'Retired to a lake'] }, text: '“Terrible habit,” says {rival}. At the door: “Goodbye, {first}.”', mem: 'I left you my pen.' },
      { id: 'swap', label: 'Give {rival} something of yours', detail: 'The button. Green. “A nice person.”', if: (c) => c.did('r-radio:laugh'), fx: { rival: 0.3, stress: -8, place: ['rival', 'gone'], job: ['rival', 'Retired to a lake'] }, text: '{rival} pins it on, looks down at it, and has to sit for a minute.', mem: 'You kept one of those buttons for me all those years.' },
      { id: 'nod', label: 'Shake hands', detail: 'This time the grip is just a grip.', fx: { rival: 0.08, place: ['rival', 'gone'], job: ['rival', 'Retired to a lake'] }, text: 'It lasts about as long as a handshake should.', mem: 'We shook hands, and for once nobody was watching.' }],
    lapse: { place: ['rival', 'gone'], job: ['rival', 'Retired to a lake'] }, lapseText: 'The pen came in the mail, with no note.', lapseMem: 'I mailed you my pen.' },
  { id: 'p-last', who: 'reporter', title: 'One more thing', rank: 44, when: (c) => c.years > 25 && c.near('reporter'),
    text: (c) => `{reporter} has won the big prize, and has come to tell you before it is announced. Somewhere around notebook 300 the hair went gray. ${c.bond('reporter') > 0.1 ? '“You never once lied to make me like you. Do you know how rare that is?” ' : '“You were the hardest person I ever covered. I mean that both ways.” '}At the door, the hand goes up, as always. “One more thing. Was it worth it?”`,
    options: [
      { id: 'yes', label: '“Yes.”', detail: 'You do not even have to think.', fx: { reporter: 0.1, stress: -5, people: 0.01, job: ['reporter', 'Prize-winning columnist'] }, text: '{reporter} closes the notebook. There is not another question.', mem: 'I asked if it was worth it. You did not even stop to think.' },
      { id: 'some', label: '“Most of it.”', detail: 'You think of a few things.', fx: { reporter: 0.18, stress: -5, job: ['reporter', 'Prize-winning columnist'] }, text: '“Which parts?” says {reporter}, and sits back down. You talk until it is dark.', mem: 'I asked if it was worth it. We talked until dark.' }],
    lapse: { job: ['reporter', 'Prize-winning columnist'] }, lapseText: 'You read about the prize in the paper.', lapseMem: 'I came to tell you about the prize. You were busy.' },
  { id: 'r-back', who: 'rival', title: 'An odd endorsement', rank: 62, when: (c) => c.racing && !c.foe && c.years > 3 && c.near('rival') && c.bond('rival') > 0.3,
    text: '“I am going to say something nice about you in public,” says {rival}. “I wanted you to hear it from me first, so you can sit down.”',
    options: [
      { id: 'yes', label: 'Take it, gladly', detail: 'Some of your own people will hate it.', fx: { people: 0.05, rival: 0.08, volunteers: -2 }, text: '“I have fought {name} for years,” {rival} tells the cameras. “I should know who is worth fighting.”', mem: 'I endorsed you. My phone did not stop for a week.' },
      { id: 'no', label: '“Not yet. Say it when I lose.”', detail: 'You would rather earn it alone.', fx: { rival: 0.05, aide: -0.04 }, text: '{rival} considers this. “Then I may have to wait some time.”', mem: 'I offered to endorse you. You told me to wait until you lost.' }],
    lapse: { people: 0.02 }, lapseText: '{rival} said it anyway, badly, at a gas station.', lapseMem: 'I endorsed you at a gas station.' },
  { id: 'j-first', who: 'aide', title: 'The blue folder', rank: 53, when: (c) => c.did('heir') && c.ago('heir') > 0.8,
    text: 'Josie runs the Monday meeting standing up. “You want to do it the way my family always did it,” she says. “I have been to every one of those meetings. I was nine. I was under the table. Here is what you all got wrong.” The blue folder is not thin.',
    options: [
      { id: 'listen', label: 'Read all of it', detail: 'Tonight.', fx: { aide: 0.2, people: 0.015, energy: -6 }, text: 'She is right about four things out of six. You tell her five.', mem: 'You read my whole folder in one night. I was testing you.' },
      { id: 'old', label: '“We did all right.”', detail: 'You did.', fx: { aide: -0.08, stress: -2 }, text: '“You did,” says Josie. “Past tense.”', mem: 'I brought you a folder. You told me you did all right.' }],
    lapse: { aide: -0.1 }, lapseText: 'Josie did the first two things without asking.', lapseMem: 'You never opened the blue folder.' },
  { id: 'j-lake', who: 'aide', title: 'A postcard from a lake', rank: 45, when: (c) => !!c.open && c.did('r-pen') && c.ago('r-pen') > 1.5 && c.near('aide'),
    text: '{aide} drops a postcard on your desk. It has a lake on it. It says: “I hear the new ones are worse than I was. Do not let them sell the community center.” There is no signature. There is a small drawing of a pen.',
    options: [
      { id: 'write', label: 'Write back', detail: 'Two pages. It turns into four.', fx: { rival: 0.1, stress: -8 }, text: 'You write until the light goes. It is mostly insults. It is the nicest letter you have ever sent.', mem: 'You wrote me four pages of insults. I framed the third.' },
      { id: 'pin', label: 'Pin it next to the vote count', detail: 'From the first night.', fx: { stress: -5, aide: 0.05 }, text: 'It hangs beside the vote count from that first night. People ask about it. You tell them.', mem: 'You pinned the postcard over your desk.' }],
    lapse: {}, lapseText: 'The postcard stayed in the tray.', lapseMem: 'I sent you a postcard.' },
  { id: 'r-lunch', who: 'rival', title: 'The usual table', when: (c) => c.years > 14 && c.near('rival') && c.bond('rival') > -0.4,
    text: 'Once a year, by accident, you and {rival} end up at the same diner at the same time. It has been an accident for nine years. “They want to name a street after one of us,” says {rival}. “It is a very short street.”',
    options: [
      { id: 'you', label: '“Give it to {rival}.”', detail: 'It is by the food bank.', fx: { rival: 0.15, people: 0.005 }, text: 'It is a dead end with four mailboxes. {rival} drives down it every single day.', mem: 'You gave me the street. It is a dead end. I love it.' },
      { id: 'me', label: '“I will take it.”', detail: 'You have earned four mailboxes.', fx: { rival: 0.03, stress: -3 }, text: 'The sign is spelled wrong for a month. {rival} sends you a photo every morning.', mem: 'They spelled your street wrong. It was the best month of my life.' }],
    lapse: {}, lapseText: 'You could not make it this year. {rival} ordered for you anyway.', lapseMem: 'You missed the diner. I ate your pie.' },
  { id: 'c-room', who: 'reporter', title: 'Room four', when: (c) => c.years > 20 && !!c.open && c.near('reporter'),
    text: 'The {centerArea} community center is still open. {reporter} takes you there without saying why. In room four there is a chess class. The man who teaches it was eight years old on the night you stood up. “He asked me if you were real,” says {reporter}.',
    options: [
      { id: 'play', label: 'Sit down and play', detail: 'You are not good at chess.', fx: { reporter: 0.1, people: 0.01, stress: -10 }, text: 'You lose in fourteen moves to a girl with a loose tooth. The room claps for her.', mem: 'You lost at chess in room four, to a girl with a loose tooth.' },
      { id: 'watch', label: 'Stand at the back for a while', detail: 'You do not want to interrupt.', fx: { reporter: 0.12, stress: -8 }, text: 'It smells like chlorine and popcorn. Neither of you writes anything down.', mem: 'We stood at the back of room four. I did not write it down.' }],
    lapse: {}, lapseText: 'You were too busy to go. {reporter} went alone.', lapseMem: 'I wanted to show you room four.' },
  { id: 'c-eleven', who: 'aide', title: 'Item nine', when: (c) => c.years > 27 && !!c.open,
    text: 'A Tuesday night, in the old council room. You are only visiting. There is room for sixty, and eleven people came. Somebody young is standing in the third row with shaking hands, as if they do not remember getting up. {aide} leans over. “Well?” says {aide}. “Somebody should say something.”',
    options: [
      { id: 'folder', label: 'Slide them the green folder', detail: 'It is empty. They will know what to do with it.', fx: { aide: 0.2, stress: -10, people: 0.01 }, text: 'They look at it, and at you. Then they walk to the microphone. “State your name for the record,” says the clerk.', mem: 'You gave the green folder to somebody with shaking hands.' },
      { id: 'clap', label: 'Stand up with them', detail: 'It only takes one.', fx: { aide: 0.2, stress: -10, people: 0.01 }, text: 'You stand. Then the others do, all eleven.', mem: 'You stood up first, so they would not be alone.' }],
    lapse: {}, lapseText: 'You heard about it the next morning. They saved the library.', lapseMem: 'You missed a good one on Tuesday.' },
];
/** The answer to the clerk's funeral question depends on what you did that night. */
export const CLERK_TRUTH: Record<OpeningPick['podium'], string> = {
  memo: '“Because I was afraid that if I kept it, I would use it,” you say. {rival} is quiet for a long time. “I would have,” says {rival}.',
  trap: '“Yes. I knew,” you say. “I was angry, and it worked.” {rival} nods slowly. “I would have done it to you. That is what kept me up.”',
  people: '“Your letter,” you say. “With your name on it.” {rival} sits down on a folding chair. “You had that the whole time,” says {rival}. “And you talked about swimming.”',
};
export const SCENE: Record<string, SceneTemplate> = Object.assign(Object.create(null) as Record<string, SceneTemplate>, Object.fromEntries(SCENES.map((x) => [x.id, x])));

/** What they say when something big happens. Short, and never a choice. */
export const LINES: Record<string, Partial<Record<CastRole, Words>>> = {
  'primary-won': { aide: '“You are through to November. I counted twice. Eat something.”', rival: (c) => (c.foe ? '“Enjoy tonight, {friend}. November is a different animal.”' : '“I did not see that coming, {friend}. I will next time.”'), reporter: '“One more thing. Were you surprised?”' },
  'primary-lost': { aide: '“We lost. I am still here. Those are two separate facts.”', rival: '“You did better than most, {friend}. Go home.”', reporter: '“People stayed late for you tonight. I put that in.”' },
  won: { aide: (c) => (c.won > 1 ? '“Again. You did it again. I am running out of green folders.”' : '“You won. You WON. I have to sit down.”'), reporter: '“Congratulations. I will be reading everything you sign.”' },
  lost: { aide: '“It hurts because it mattered. I will be by in the morning.”', reporter: '“You were gracious. It is harder to write about than you think.”' },
  oath: { aide: (c) => (c.tier > 1 ? '“Look at that ceiling. Do you remember my kitchen chairs?”' : '“Raise your right hand. The other right. There you go.”'), rival: '“I give it a year, {friend}.”', reporter: '“New building, new notebook, same questions.”' },
  storm: { aide: '“Shoes by the bed tonight. The phone will ring.”', reporter: '“I am at the shelter. Where are you?”' },
  kept: { aide: '“I crossed one off your list today. I used the good pen.”', reporter: '“You said you would, and you did. It is on page three. Sorry.”' },
  broken: { aide: '“That one stays on the left side of the page.”', rival: '“I keep a list too, {friend}. Mine is laminated.”', reporter: '“I have your exact words here, if you need them.”' },
  crossed: { aide: '“I hope you know what you just did.”', rival: '“You turned on people who paid for you. I am almost impressed.”' },
  law: { aide: '“It has your name on it. I bought a frame.”', reporter: '“You told me it would pass. I owe you a coffee.”' },
  scandal: { aide: '“Tell me everything. Now. Before anyone else does.”', rival: '“Oh, {friend}. I did not even have to do anything.”', reporter: '“I am calling to ask for a comment. I am sorry it is me.”' },
  opened: { aide: '“I remember when that was a line in a folder.”', rival: '“It looks good. Tell no one I said so.”' },
};
