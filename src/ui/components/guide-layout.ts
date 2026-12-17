import type { InputAction } from '@/game/input/actions'
import { keyCodeLabel, gamepadCodeLabel, PAD } from '@/game/input/bindings'

export type GuideAction = Exclude<InputAction, 'down'>
export type Device = 'key' | 'pad' | 'touch'
export interface Key {
  code: string
  label: string
  x: number
  y: number
  width: number
  height: number
}
export const actions = [
  ['pause', 'ПАУЗА'], ['jump', 'ПРЫЖОК'], ['left', 'ВЛЕВО'], ['right', 'ВПРАВО'],
  ['special', 'СПЕЦПРИЁМ'], ['block', 'БЛОК'], ['kick', 'УДАР НОГОЙ'], ['heavy', 'СИЛЬНЫЙ УДАР'], ['light', 'УДАР РУКОЙ'],
] as const
const captions: Record<string, string> = {
  Minus: '−', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\', CapsLock: 'CAPS',
  ShiftLeft: 'SHIFT', ShiftRight: 'SHIFT', ControlLeft: 'CTRL', ControlRight: 'CTRL',
  AltLeft: 'ALT', AltRight: 'ALT', MetaLeft: '◆', Space: 'EVENT   FIGHTER', Enter: 'ENTER',
  NumpadAdd: '+', NumpadSubtract: '−', NumpadMultiply: '×', NumpadDivide: '/', NumLock: 'NUM',
  NumpadDecimal: '.', NumpadEnter: '↵',
}
export function keyLabel(code: string) {
  return captions[code] ?? keyCodeLabel(code).replace(/^Num(?=[0-9])/, '').toUpperCase()
}
type Cap = string | [string, number, number?]
const letters = (row: string) => [...row].map(c => 'Key' + c)
const rows: Cap[][] = [
  ['Escape', ...[...'1234567890'].map(n => 'Digit' + n), 'Minus', 'Equal', ['Backspace', 2]],
  [['Tab',1.5], ...letters('QWERTYUIOP'), 'BracketLeft', 'BracketRight', ['Backslash',1.5]],
  [['CapsLock',1.75], ...letters('ASDFGHJKL'), 'Semicolon', 'Quote', ['Enter',2.25]],
  [['ShiftLeft',2], ...letters('ZXCVBNM'), 'Comma', 'Period', 'Slash', 'ShiftRight', 'ArrowUp', 'Delete'],
  [['ControlLeft',1.25], ['MetaLeft',1.25], ['AltLeft',1.25], ['Space',6], ['AltRight',1.25], 'ControlRight', 'ArrowLeft', 'ArrowDown', 'ArrowRight'],
]
const numpad: Cap[][] = [
  ['NumLock','NumpadDivide','NumpadMultiply','NumpadSubtract'],
  ['Numpad7','Numpad8','Numpad9',['NumpadAdd',1,2]],
  ['Numpad4','Numpad5','Numpad6'],
  ['Numpad1','Numpad2','Numpad3',['NumpadEnter',1,2]],
  [['Numpad0',2],'NumpadDecimal'],
]
export function keyboard(extended: boolean) {
  const keys: Key[] = []
  const unit = 840 / (extended ? 19.35 : 15)
  function add(row: Cap[], y: number, x: number) {
    for (const cap of row) {
      const [code, w, h] = typeof cap === 'string' ? [cap, 1, 1] as const : cap
      keys.push({ code, label: keyLabel(code), x: 380 + (x + w/2)*unit, y: 334 + (y + (h ?? 1)/2)*58,
        width: unit*w - 5, height: 58*(h ?? 1) - 6 })
      x += w
    }
  }
  rows.forEach((row,i) => add(row,i,0))
  if (extended) numpad.forEach((row,i) => add(row,i,15.35))
  return keys
}

export const padPoints: Partial<Record<number, [number, number]>> = {
  [PAD.LEFT]: [556,464], [PAD.RIGHT]: [666,464], [PAD.UP]: [611,409], [PAD.DOWN]: [611,519],
  [PAD.LB]: [597,324], [PAD.RB]: [1003,324], [PAD.LT]: [590,276], [PAD.RT]: [1010,276],
  [PAD.START]: [913,392], [PAD.BACK]: [687,392], [PAD.X]: [940,461], [PAD.Y]: [1000,401],
  [PAD.B]: [1060,461], [PAD.A]: [1000,521], [PAD.LS]: [715,568], [PAD.RS]: [885,568],
}
const symbols: Record<string,string> = { X: '□', Y: '△', B: '○', A: '×', RB: 'R1', LB: 'L1', RT: 'R2', LT: 'L2' }
export function padLabel(code: number, xbox: boolean) {
  const label = gamepadCodeLabel(code).replace(/^D(?=[←→↑↓])/, '')
  return xbox ? label : symbols[label] ?? label
}
export const touchPoints: Record<GuideAction, [number, number, string]> = {
  pause:[800,367,'Ⅱ'], jump:[565,450,'↑'], left:[502,546,'←'], right:[625,546,'→'],
  light:[928,547,'Удар'], heavy:[1040,547,'Сильный'], kick:[1152,547,'Нога'],
  special:[968,435,'Супер'], block:[1095,435,'Блок'],
}
