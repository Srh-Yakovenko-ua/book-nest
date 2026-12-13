import {
  createSerializer,
  type HistoryOptions,
  type inferParserType,
  type Nullable,
  type ParserMap,
} from "nuqs";

export type QueryStatePatch<Parsers extends ParserMap> = Partial<
  Nullable<inferParserType<Parsers>>
>;

export function historyStepFor<Parsers extends ParserMap>({
  parsers,
  patch,
  state,
}: {
  parsers: Parsers;
  patch: QueryStatePatch<Parsers>;
  state: QueryStatePatch<Parsers>;
}): HistoryOptions {
  const serialize = createSerializer(parsers);
  return serialize({ ...state, ...patch }) === serialize(state) ? "replace" : "push";
}
