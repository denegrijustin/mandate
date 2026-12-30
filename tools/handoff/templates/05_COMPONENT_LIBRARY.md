# Component library

Source is in `13_COMPONENT_SOURCE/reference/src`.

| Component | Properties | Variants | Focus and accessibility |
|---|---|---|---|
| `Btn` | `kind`, `block`, any button property | plain, primary, gold, danger, link | 44 px tall. Visible focus ring |
| `Go` | `to`, `title`, `sub`, `left`, `right` | list row that opens an address | Whole row is one button |
| `Section` | `title`, `aside` | none | Real `h2` |
| `Facts` | `items` | none | Description list |
| `Choices` | `legend`, `value`, `options`, `two` | one or two columns | Native radio group. Arrow keys work |
| `Range` | `label`, `min`, `max`, `step`, `show` | none | Speaks the shown value |
| `Meter` | `value`, `color`, `label` | none | Image role with percent |
| `Sheet` | `title`, `foot`, `look`, `wide`, `locked` | hall, ops, desk. See `looks` in `04_DESIGN_TOKENS.json` | Native modal dialog. Escape goes back |
| `Note` | none | normal, bad | Live region |
| `Line`, `ApprovalBar`, `Bars` | see `charts.tsx` | light surface | Values are always written beside marks |
| `MapView` | see `06_MAP_SPECIFICATIONS.md` | light, dark, short | Each area can be focused and pressed |
| `Portrait` | `n`, `name`, `big` | 46 and 92 px | Alt text from the live name |
| `Icon` | `id` | current color | Hidden, always beside text |
| `Scene` | `id`, `at` (state and town) | nothing, unless art exists for that exact place | Decorative |

**State:** `useGame()` returns the read-only career. `useApp()` returns tab, open sheets, speed and preferences.

**Commands:** `send({ type, ... })` asks the engine to act and returns true or false. Its message appears by itself. The full list is the `Command` type in `engine/types.ts`. Keep every `send` call and its `disabled` condition when restyling.
