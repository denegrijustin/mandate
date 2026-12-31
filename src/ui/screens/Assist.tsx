import { send, useGame } from '../../app/store.ts';
import { assistAll, ASSIST_IDS, ASSISTS, spendingLimits } from '../../engine/assist.ts';
import { money } from '../../engine/core.ts';
import type { Assist, AssistId } from '../../engine/types.ts';
import { Choices, Section, Sheet } from '../kit.tsx';

export type Preset = 'all' | 'campaign' | 'none';
export const make = (p: Preset): Assist => ({ ...assistAll(p === 'all'), ...(p === 'campaign' ? { week: true, ads: true, debates: true, field: true } : {}) });
export const presetOf = (v: Assist | undefined): Preset | null => (v ? (['all', 'campaign', 'none'] as const).find((p) => ASSIST_IDS.every((k) => ASSISTS[k].group === 'big' || make(p)[k] === v[k])) ?? null : null);
export const ALWAYS = 'Hiring, city decisions, budgets and repair money wait for you unless you switch them on yourself. Starting a project is always up to you.';
/** Three starting points, then a switch for each task. Nothing is switched on until the player picks. */
export function AssistPicker({ value, onChange }: { value: Assist | undefined; onChange: (v: Assist) => void }) {
  return <><Choices legend="What should the game handle for you?" name="assist" value={presetOf(value)} onChange={(p) => onChange({ ...make(p), ...(value ? { answer: value.answer, hire: value.hire, budget: value.budget, repairs: value.repairs } : {}) })} options={[{ id: 'all', label: 'Handle the routine work', about: 'The easiest way to play. You make the big calls.' }, { id: 'campaign', label: 'Only help me campaign', about: 'You run city hall yourself once you win.' }, { id: 'none', label: 'I will run everything', about: 'You plan each week, ad, debate and meeting.' }]} />
    {value && <AssistChecks value={value} onChange={onChange} />}<p className="note">{ALWAYS} You can change this at any time in settings.</p></>;
}
function AssistChecks({ value, onChange }: { value: Assist; onChange: (v: Assist) => void }) {
  return <>{([['campaign', 'While you campaign'], ['office', 'Your team and city hall'], ['big', 'Real decisions, only if you want']] as const).map(([g, title]) => <fieldset key={g}><legend>{title}</legend>{g === 'big' && <p className="soft small" style={{ marginBottom: '.5rem' }}>You get a few days to step in first, or one day for storm repairs. Each choice is listed under Today’s decisions.</p>}<div className="choices">{ASSIST_IDS.filter((k) => ASSISTS[k].group === g).map((k: AssistId) => <label className="choice" key={k}><input type="checkbox" checked={value[k]} onChange={(e) => onChange({ ...value, [k]: e.target.checked })} /><b>{value[k] ? '✓ ' : ''}{ASSISTS[k].name}</b><small>{ASSISTS[k].about}</small></label>)}</div></fieldset>)}</>;
}
export function AssistSheet() {
  const s = useGame(), l = spendingLimits(s);
  return <Sheet title="What the game handles"><p>{ALWAYS}</p><AssistChecks value={s.assist} onChange={(assist) => send({ type: 'assist.set', assist })} />
    <Section title="Limits on routine spending"><p>Staff may approve up to {money(l.perItem)} for one item and {money(l.per90Days)} in 90 days for each kind, with a risk score of {l.maxRisk} or less. To set your own limits, open Delegation on the Government screen.</p></Section></Sheet>;
}
