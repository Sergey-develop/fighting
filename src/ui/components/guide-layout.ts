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
  // Button centres on the Figma controller, in the 1600 × 900 guide coordinates.
  [PAD.LEFT]: [571,468], [PAD.RIGHT]: [638,468], [PAD.UP]: [606,435], [PAD.DOWN]: [606,501],
  [PAD.LB]: [617,345], [PAD.RB]: [985,345], [PAD.LT]: [623,309], [PAD.RT]: [976,309],
  [PAD.START]: [940,411], [PAD.BACK]: [659,411], [PAD.X]: [950,468], [PAD.Y]: [992,427],
  [PAD.B]: [1034,468], [PAD.A]: [992,507], [PAD.LS]: [703,548], [PAD.RS]: [897,548],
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
