import { castMember, pose, strike } from '../cast'

export default castMember({
  id: 'boss', name: 'Босс', archetype: 'Последняя инстанция', large: true,
  hp: 1780, speed: 3.9, jump: 20, weight: .78,
  portraits: { normal: 0, select: 0, hurt: 1, ko: 1 },
  animations: {
    idle: pose(1, [0], 22, true), walk: pose(3, [0, 1, 2, 3], 10, true),
    jumpSquat: pose(3, [1]), jump: pose(2, [1]), fall: pose(3, [2]), land: pose(3, [1]),
    block: pose(4, [2]), hit: pose(3, [2, 1], 6), stun: pose(3, [2, 1, 0], 9, true),
    intro: pose(7, [0, 1, 2, 1, 0], 14), win: pose(2, [0, 1, 0, 1], 14),
    ko: { ...pose(3, [1, 2], 7), topple: true },
  },
  jab: strike(2, [2], [3], [3, 2]), kickName: 'Взмах портфелем', kick: strike(4, [1, 2, 3], [4], [4, 0]),
  heavy: {
    name: 'Кипа бумаг', damage: 112, startup: 23, reach: 680,
    animation: strike(5, [1, 2], [3, 4], [4, 0], {
      style: 'letters', splitX: 282, originY: 235, color: '#ffb949', flight: { ticks: 10 },
    }),
  },
  special: {
    name: 'Тотальный контроль', color: '#ffd438', damage: 186, startup: 31, reach: 1030,
    animation: {
      ...strike(6, [1, 2], [3, 4, 4], [4, 2, 0]),
      effect: { style: 'lightning', splitX: 415, originY: 196, color: '#ffd438', flight: { ticks: 10 } },
    },
  },
  combos: ['Вызов в кабинет', 'Выговор', 'Уволен!'],
})
