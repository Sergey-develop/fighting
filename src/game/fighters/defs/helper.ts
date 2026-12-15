import { castMember, pose, strike } from '../cast'

export default castMember({
  id: 'helper', name: 'Хелпер', archetype: 'Быстрые руки',
  hp: 1300, speed: 6.7, jump: 26, weight: 1.12,
  portraits: { normal: 0, select: 1, hurt: 3, ko: 4 },
  animations: {
    intro: pose(8, [0, 1, 3, 0], 16), win: pose(9, [1, 2, 3, 4, 5]), ko: pose(11, [1, 2, 3, 4]),
  },
  heavy: {
    name: 'Кофе на вынос', damage: 94, startup: 16, reach: 490,
    animation: strike(6, [1, 2, 3], [4], [4, 0], {
      style: 'coffee', splitX: 154, originY: 177, color: '#ea8d4b', flight: { ticks: 12, width: 68, arc: 75 },
    }),
  },
  special: {
    name: 'Золотой запас', color: '#ffcd31', damage: 155, startup: 18, reach: 625,
    animation: strike(7, [1, 2, 3], [4, 5, 5], [4, 1, 0], {
      style: 'radios', splitX: 116, originY: 168, color: '#ffcd31', flight: { ticks: 13 },
    }),
  },
  combos: ['На подхвате', 'Срочная доставка', 'Всё готово'],
})
