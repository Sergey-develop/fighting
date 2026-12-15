import { castMember, pose, strike } from '../cast'

export default castMember({
  id: 'tech', name: 'Техдир', archetype: 'Мастер света',
  hp: 1510, speed: 5.1, jump: 23, weight: .93,
  portraits: { normal: 0, select: 0, hurt: 3, ko: 4 },
  animations: {
    intro: pose(8, [1, 2, 3, 4], 16), win: pose(9, [1, 2, 3, 4]), ko: pose(11, [1, 2, 3, 4]),
  },
  heavy: { name: 'Летящая колонка', damage: 116, startup: 16, reach: 350, animation: strike(6, [1, 2, 3], [4], [4, 0]) },
  special: {
    name: 'Короткое замыкание', color: '#fff454', damage: 178, startup: 21, reach: 595,
    animation: {
      ...strike(7, [1, 2], [3, 4, 5, 5], [5, 2, 0]),
      effect: { style: 'lightning', splitX: 188, originY: 165, color: '#fff454' },
    },
  },
  combos: ['Саундчек', 'Перегрузка', 'Полный блэкаут'],
})
