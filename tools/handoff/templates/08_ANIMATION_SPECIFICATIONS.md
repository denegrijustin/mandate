# Animation specifications

| Trigger | Now | Room for | Time | Interrupted by |
|---|---|---|---|---|
| Sheet opens | rises and fades | keep | 320 ms | closing it |
| Button or row pressed | color change | keep | 160 ms | none |
| Precinct reports | color changes at once | short fade | up to 300 ms | next report |
| Race projected | banner appears | broadcast sting | up to 1500 ms | any tap |
| Council vote arrives | alert panel | seven votes turning over | up to 2500 ms | any tap |
| Sworn in, project opens, storm hits | alert panel | full-screen moment | up to 4000 ms | any tap |
| Career ends | biography | closing sequence | up to 6000 ms | any tap |

Rules: every moment can be skipped with one tap. The clock is stopped while it plays. The result already exists before it starts, so an animation never decides anything. With reduced motion on, show the last frame at once. Use transform and opacity only. Aim for 60 frames a second on a four-year-old iPhone, and add no more than 150 KB for one moment. The larger moments above are not implemented.
