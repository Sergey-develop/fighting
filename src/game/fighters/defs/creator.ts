import { castMember, pose, strike } from '../cast'

export default castMember({
  id: 'creator', name: 'Креатор', archetype: 'Генератор идей',
  hp: 1370, speed: 5.9, jump: 25, weight: 1.04,
  portraits: { normal: 0, select: 1, hurt: 3, ko: 4 },
  animations: {
    intro: pose(8, [0, 1, 2, 3, 0], 14), win: pose(9, [1, 2, 3, 4, 5]), ko: pose(11, [1, 2, 3, 4]),
  },
  heavy: { name: 'Озарение', damage: 101, startup: 13, reach: 320, animation: strike(6, [0, 1], [2, 3], [2, 0]) },
  special: {
    name: 'Мозговой штурм', color: '#d66cff', damage: 161, startup: 22, reach: 790,
    animation: strike(7, [0, 1], [2], [2, 1, 0]),
  },
  combos: ['Набросок', 'Большая идея', 'Вирусный ролик'],
})
