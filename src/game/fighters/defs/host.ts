import { castMember, pose, strike } from '../cast'

export default castMember({
  id: 'host', name: 'Ведущий', archetype: 'Мастер импровизаций',
  hp: 1390, speed: 6.3, jump: 25, weight: 1.06,
  portraits: { normal: 0, select: 1, hurt: 4, ko: 5 },
  animations: {
    intro: pose(8, [0, 1, 2, 3, 1], 13), win: pose(9, [1, 2, 3, 4, 5, 6]), ko: pose(11, [1, 2, 3, 4]),
  },
  heavy: { name: 'Панчлайн', damage: 108, startup: 12, reach: 232, animation: strike(6, [1, 2, 3], [4], [3, 0]) },
  special: {
    name: 'Взрыв смеха', color: '#ffdf48', damage: 164, startup: 18, reach: 565,
    animation: strike(7, [1, 2], [3, 4, 5, 5], [4, 1, 0], {
      style: 'laugh', splitX: 140, originY: 180, color: '#ffdf48', flight: { ticks: 12 },
    }),
  },
  combos: ['Разогрев', 'Открытый микрофон', 'На бис'],
})
