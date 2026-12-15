import { castMember, pose, strike } from '../cast'

export default castMember({
  id: 'client', name: 'Клиент', archetype: 'Королева правок',
  hp: 1450, speed: 5.6, jump: 24, weight: .98,
  portraits: { normal: 0, select: 0, hurt: 3, ko: 4 },
  animations: {
    intro: pose(8, [1, 2, 2, 3, 0], 14), block: pose(8, [1]), win: pose(9, [1, 2, 3, 4]), ko: pose(11, [1, 2, 3]),
  },
  heavy: { name: 'Последние правки', damage: 112, startup: 14, reach: 262, animation: strike(6, [1, 2], [3, 4], [4, 5]) },
  special: {
    name: 'Сокращение сметы', color: '#ffc724', damage: 169, startup: 21, reach: 680,
    animation: strike(7, [1, 2], [3, 4, 5, 5], [4, 2, 0]),
  },
  combos: ['Ещё вариант', 'Вчера к утру', 'Согласовано'],
})
