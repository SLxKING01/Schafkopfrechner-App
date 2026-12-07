import { monthGrid } from '../components/profile/BirthDatePicker';

it('builds a Monday-first month grid', () => {
  // 1 February 2000 was a Tuesday.
  const grid = monthGrid(2000, 1);
  expect(grid.slice(0, 2)).toEqual([null, 1]);
  expect(grid.filter((day) => day !== null)).toHaveLength(29);
});
