import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "../../lib/api/client";
import type { Creation } from "./api";
import type { Recipe } from "./render/recipe";

/**
 * (⇄) Mojilab's common market (backend mojilab/MojilabMarketController): what each one deposited there,
 * newest first. Taking one copies it into my creations, once; a deposit stays after it was taken; only
 * its owner withdraws it. Read online only (nothing kept on the phone).
 */
export interface MarketItem {
  id: number;
  kind: Recipe["kind"];
  recipe: Recipe;
  /** Its owner's name. */
  by: string;
  mine: boolean;
  /** Mine: the creation it came from. */
  clientId: string | null;
  /** Among my creations already. */
  taken: boolean;
  depositedAt: string;
}

interface Page {
  items: MarketItem[];
  cursor: string | null;
}

const PATH = "/api/mojilab/market";

const fetchPage = (before: string | null): Promise<Page> =>
  apiRequest<Page>(`${PATH}?limit=30${before ? `&before=${encodeURIComponent(before)}` : ""}`);

/** The market as this screen shows it, and what one does there. */
export function useMarket() {
  const [items, setItems] = useState<MarketItem[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");

  const reload = useCallback(() => {
    setState("loading");
    fetchPage(null).then(
      (p) => {
        setItems(p.items);
        setCursor(p.cursor);
        setState("ready");
      },
      () => setState("failed"),
    );
  }, []);
  useEffect(reload, [reload]);

  const more = () => {
    if (!cursor) return;
    void fetchPage(cursor).then((p) => {
      setItems((list) => [...list, ...p.items.filter((x) => !list.some((y) => y.id === x.id))]);
      setCursor(p.cursor);
    }, () => {});
  };

  /** One of my creations deposited (again: back on top). */
  const deposit = async (clientId: string, recipe: Recipe) => {
    const d = await apiRequest<MarketItem>(`${PATH}/mine/${encodeURIComponent(clientId)}`, { method: "PUT", body: { recipe } });
    setItems((list) => [d, ...list.filter((x) => x.id !== d.id)]);
  };
  const withdraw = async (id: number) => {
    await apiRequest<void>(`${PATH}/${id}`, { method: "DELETE" });
    setItems((list) => list.filter((x) => x.id !== id));
  };
  /** Taken: the copy made in my creations (by the server). */
  const take = async (id: number): Promise<Creation> => {
    const c = await apiRequest<Creation>(`${PATH}/${id}/take`, { method: "POST" });
    setItems((list) => list.map((x) => (x.id === id ? { ...x, taken: true } : x)));
    return c;
  };

  /** My deposit of this creation, if it is at the market. */
  const mineOf = (clientId: string) => items.find((x) => x.mine && x.clientId === clientId) ?? null;

  return { items, state, hasMore: !!cursor, more, reload, deposit, withdraw, take, mineOf };
}

export type Market = ReturnType<typeof useMarket>;
