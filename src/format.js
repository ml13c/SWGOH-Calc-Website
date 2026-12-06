/** "2023-11-27" -> "11/27/2023", without going through Date (no time-zone shifts). */
export function formatDate(isoDate) {
  const [year, month, day] = isoDate.split('-');
  return `${month}/${day}/${year}`;
}
