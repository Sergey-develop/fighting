import { castMember, pose, strike } from '../cast'

export default castMember({
  id: 'director', name: 'Режиссёр', archetype: 'Повелитель сцены',
  hp: 1420, speed: 5.5, jump: 23, weight: 1,
  portraits: { normal: 0, select: 1, hurt: 3, ko: 4 },
  animations: {
    intro: pose(8, [1, 2, 3, 4, 5, 0], 11), win: pose(9, [1, 2, 3, 4]), ko: pose(11, [1, 2, 3, 4]),
  },
  jab: strike(3, [1], [2], [3, 4]), kick: strike(4, [1, 2], [3, 4], [3, 0]),
  heavy: {
    name: 'Росчерк пера', damage: 103, startup: 18, reach: 523,
    animation: strike(6, [1, 1], [3, 4], [4, 0], {
      style: 'pen', splitX: 231, originY: 178, color: '#ffb52e', flight: { ticks: 11, width: 130, arc: 24 },
    }),
  },
  special: {
    name: 'Мотор!', color: '#ff882b', damage: 172, startup: 24, reach: 720,
    animation: strike(7, [1, 2, 3], [4], [4, 3, 0], {
      style: 'sound', splitX: 160, originY: 195, color: '#ff882b', flight: { ticks: 12 },
    }),
  },
  combos: ['Дубль два', 'Смена плана', 'Снято!'],
})
