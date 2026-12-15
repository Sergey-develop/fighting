import { castMember, pose, strike } from '../cast'

export default castMember({
  id: 'catering', name: 'Кейтеринг', archetype: 'Пожиратель галактик',
  hp: 1670, speed: 4.6, jump: 22, weight: .86,
  portraits: { normal: 0, select: 1, hurt: 3, ko: 4 },
  animations: {
    intro: pose(7, [0, 1, 2, 7, 0], 14), win: pose(9, [1, 2, 3, 4, 5, 6]), ko: pose(11, [1, 2, 3]),
  },
  heavy: {
    name: 'Горячая подача', damage: 120, startup: 17, reach: 340,
    animation: strike(6, [1, 2, 3], [4], [4, 0], {
      style: 'burger', splitX: 165, originY: 180, color: '#ff953c', flight: { ticks: 10, width: 54, arc: 55 },
    }),
  },
  special: {
    name: 'Шведский стол', color: '#ff389a', damage: 188, startup: 23, reach: 535,
    animation: strike(8, [1, 2, 3], [4, 5, 5], [4, 2, 0], {
      style: 'feast', splitX: 122, originY: 174, color: '#ff389a', flight: { ticks: 13 },
    }),
  },
  combos: ['На закуску', 'Второе блюдо', 'Праздничный банкет'],
})
