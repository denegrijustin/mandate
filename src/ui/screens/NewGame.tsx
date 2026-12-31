import { useState } from 'react';
import { back, newGame, playDaily, useGame } from '../../app/store.ts';
import { placeOf } from '../../engine/place.ts';
import { fmtDate } from '../../engine/calendar.ts';
import { todayKey } from '../../app/daily.ts';
import { Btn, Sheet } from '../kit.tsx';
/** Leaving a career always keeps a copy first. Nothing here deletes a save. */
export function NewGameSheet() {
  const s = useGame(), [busy, setBusy] = useState(false), go = (again: boolean) => { setBusy(true); void newGame(again).finally(() => setBusy(false)); };
  return <Sheet title="New game" foot={<Btn block onClick={back}>Keep playing</Btn>}><p className="note">{s.challenge ? 'This is a daily challenge. Your careers are not affected. Restarting replaces this try.' : 'Your current career is saved first. You can return to it under “Load or import” on the title screen.'}</p>
    <div><h3>Start a new game</h3><p className="soft">Pick a new town and a new candidate.</p><Btn kind="primary" block disabled={busy} style={{ marginTop: '.6rem' }} onClick={() => go(false)}>Save and start a new game</Btn></div>
    <div><h3>Restart this career</h3><p className="soft">{s.player.name} in {placeOf(s).name}, back on {fmtDate(s.startDay)}, with the same rivals and settings.</p><Btn block disabled={busy} style={{ marginTop: '.6rem' }} onClick={() => go(true)}>Save and restart from day one</Btn></div>
    {!s.challenge && <div><h3>Today’s challenge</h3><p className="soft">A short game in the same town for everyone. It is kept apart from your careers.</p><Btn block disabled={busy} style={{ marginTop: '.6rem' }} onClick={() => { setBusy(true); void playDaily(todayKey()).finally(() => setBusy(false)); }}>Save and play the daily challenge</Btn></div>}</Sheet>;
}
