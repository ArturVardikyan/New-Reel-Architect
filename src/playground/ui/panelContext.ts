import { createContext, useContext } from 'react';
import type { HighlightTarget } from '@engine/index';

export interface PanelContextValue {
  /** Lower-cased search query; fields that do not match hide themselves. */
  readonly query: string;
  /** Panel-to-canvas link: outlines on the stage what the hovered / focused field affects. */
  readonly highlight: (target: HighlightTarget | null) => void;
}

export const PanelContext = createContext<PanelContextValue>({ query: '', highlight: () => undefined });

export const usePanel = () => useContext(PanelContext);

/** Every word of the query must appear somewhere in the texts (case-insensitive). */
export function matchesQuery(query: string, ...texts: (string | undefined)[]): boolean {
  if (!query) return true;
  const haystack = texts.filter(Boolean).join(' ').toLowerCase();
  return query
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => haystack.includes(word));
}
