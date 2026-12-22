// Fixture for the existing interface examples. Replace examplePlan with the solver from #5.
export const inventory = [
  {kg:20,pieces:4}, {kg:15,pieces:2}, {kg:10,pieces:2},
  {kg:5,pieces:2}, {kg:2.5,pieces:2}, {kg:1.25,pieces:2}
];

const examples = [
  {target:85, bar:20, counts:[1,0,1,0,1,0]},
  {target:70, bar:20, counts:[1,0,0,1,0,0]},
  {target:95, bar:15, counts:[1,1,0,1,0,0]},
];

export function examplePlan(target,bar,stock) {
  if (stock.length !== inventory.length ||
    stock.some(({kg,pieces},i) => kg !== inventory[i].kg || pieces !== inventory[i].pieces)) return null;
  return examples.find(item => item.target === target && item.bar === bar) ?? null;
}
