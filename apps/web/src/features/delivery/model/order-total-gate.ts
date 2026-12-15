export function isOrderTotalEditable(currency: readonly string[]): boolean {
  return currency.length === 1;
}
