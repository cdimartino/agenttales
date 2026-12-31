import { delivered, load, looking } from '../../src/shipped.js';

export function page(project, board) {
  const have = load(project.key);
  return { shipped: delivered(project, board.cards, have), looking: looking(project, board.cards, have) };
}
