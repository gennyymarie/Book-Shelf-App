export interface BookData {
  id: number;
  title: string;
  color: string;
  textColor: string;
  width: number;
}

// Deterministic widths cycling per shelf (12 books × 3 shelves = 36 books)
const WIDTHS = [
  20, 26, 16, 24, 22, 18, 26, 20, 24, 18, 22, 24,
  18, 22, 26, 20, 24, 16, 22, 26, 18, 24, 20, 22,
  24, 18, 26, 20, 22, 16, 24, 22, 20, 26, 18, 22,
];

const COLORS = [
  '#E74C3C', '#C0392B', '#E91E63', '#AD1457',
  '#9C27B0', '#6A1B9A', '#5C6BC0', '#283593',
  '#1E88E5', '#0277BD', '#0097A7', '#00796B',
  '#388E3C', '#558B2F', '#F9A825', '#E65100',
  '#BF360C', '#795548', '#546E7A', '#D81B60',
  '#7B1FA2', '#4527A0', '#1565C0', '#006064',
  '#2E7D32', '#33691E', '#FF6F00', '#4E342E',
  '#37474F', '#880E4F', '#4A148C', '#01579B',
  '#004D40', '#1B5E20', '#E65100', '#3E2723',
];

// Text color based on background (light vs dark)
const LIGHT_TEXT_COLORS = new Set([
  '#F9A825', // yellow
]);

const TITLES = [
  'DUNE',    '1984',    'PRIDE',   'EMMA',    'JANE E',  'GATSBY',
  'CATCH\n22','HAMLET', 'OTHELLO', 'MACBETH', 'MOBY D',  'CRIME',
  'WAR',     'ANNA K',  'BROTHERS','HOBBIT',  'LOTR',    'HP 1',
  'HP 2',    'HP 3',    'NARNIA',  'BRAVE N', 'F. 451',  'TO KILL',
  'CATCHER', 'LORD F',  'ANIMAL F','OF MICE', 'GRAPES',  'OLD MAN',
  'FAREWELL','FOR WHOM','HUNGER G','DIVERGENT','ENDER G', 'CONTACT',
];

export const BOOKS_PER_SHELF = 12;
export const NUM_SHELVES = 3;
export const TOTAL_BOOKS = BOOKS_PER_SHELF * NUM_SHELVES;

export const BOOKS: BookData[] = Array.from({ length: TOTAL_BOOKS }, (_, i) => ({
  id: i,
  title: TITLES[i % TITLES.length],
  color: COLORS[i % COLORS.length],
  textColor: LIGHT_TEXT_COLORS.has(COLORS[i % COLORS.length]) ? '#333' : '#FFF',
  width: WIDTHS[i],
}));
