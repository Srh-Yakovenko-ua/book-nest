import type { Nullable } from "@app/shared";

type CurrencyPriceSelection<TCurrency extends string> = {
  currency: TCurrency[];
  priceMax: Nullable<number>;
  priceMin: Nullable<number>;
};

export function normalizeCurrencyPrice<TValues extends CurrencyPriceSelection<string>>(
  values: TValues,
): TValues {
  if (values.currency.length === 1) return values;
  return { ...values, priceMax: null, priceMin: null };
}

export function withCurrencySelection<TCurrency extends string>(
  current: CurrencyPriceSelection<TCurrency>,
  currency: TCurrency[],
): CurrencyPriceSelection<TCurrency> {
  const keepsPriceCurrency =
    current.currency.length === 1 && currency.length === 1 && current.currency[0] === currency[0];
  if (!keepsPriceCurrency) return { currency, priceMax: null, priceMin: null };
  return { currency, priceMax: current.priceMax, priceMin: current.priceMin };
}
