import { useEffect, useId, useRef, useState } from "react";
import { listRecordPage, prepareRecordPage } from "./api";
import type { RecordPage } from "./api-types";
import type { AppTable } from "./model";
import { errorText, when } from "./app-helpers";
import { LoadError, StatusPill } from "./AppUi";

type BrowseState = {
  siteId: string;
  tableId: string;
  status: string;
  order: string;
  reference: string;
  trail: string[];
};

function savedBrowseState(
  siteId: string,
  tableId: string,
): BrowseState | undefined {
  const saved = history.state?.recordBrowse as BrowseState | undefined;
  if (saved?.siteId === siteId && saved.tableId === tableId) return saved;
}

export function RecordBrowser({
  siteId,
  table,
  refresh,
  onOpen,
}: {
  siteId: string;
  table: AppTable;
  refresh: number;
  onOpen: (record: string) => void;
}) {
  const id = useId();
  const [saved] = useState(() => savedBrowseState(siteId, table.id));
  const [status, setStatus] = useState(saved?.status ?? "");
  const [order, setOrder] = useState(saved?.order ?? "newest");
  const [search, setSearch] = useState(saved?.reference ?? "");
  const [reference, setReference] = useState(saved?.reference ?? "");
  const [trail, setTrail] = useState<string[]>(saved?.trail ?? []);
  const [result, setResult] = useState<RecordPage>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [preparing, setPreparing] = useState(false);
  const preparation = useRef<AbortController | null>(null);
  const cursor = trail.at(-1);
  useEffect(() => () => preparation.current?.abort(), []);
  useEffect(() => {
    const url = new URLSearchParams(location.search);
    if (url.get("view") !== "browse" || url.get("table") !== table.id || url.has("record")) return;
    const recordBrowse: BrowseState = {
      siteId,
      tableId: table.id,
      status,
      order,
      reference,
      trail,
    };
    history.replaceState({ ...history.state, recordBrowse }, "");
  }, [siteId, table.id, status, order, reference, trail]);
  useEffect(() => {
    let current = true;
    setError("");
    setLoading(true);
    listRecordPage(siteId, table.id, { status, order, reference, cursor }).then(
      (page) => {
        if (current) {
          setResult(page);
          setLoading(false);
        }
      },
      (problem: unknown) => {
        if (current) {
          setError(errorText(problem, "Records could not be loaded."));
          setResult(undefined);
          setLoading(false);
        }
      },
    );
    return () => {
      current = false;
    };
  }, [siteId, table.id, cursor, order, reference, status, retry, refresh]);

  const prepare = async () => {
    if (preparation.current) return;
    const controller = new AbortController();
    preparation.current = controller;
    setPreparing(true);
    setError("");
    try {
      while (!controller.signal.aborted) {
        const progress = await prepareRecordPage(siteId, table.id);
        if (controller.signal.aborted) return;
        if (progress.ready) {
          setRetry((value) => value + 1);
          return;
        }
        await new Promise((resolve) => setTimeout(resolve, 80));
      }
    } catch (problem) {
      if (!controller.signal.aborted)
        setError(errorText(problem, "Records could not be prepared."));
    } finally {
      preparation.current = null;
      if (!controller.signal.aborted) setPreparing(false);
    }
  };

  return (
    <section className="commerce-panel" aria-label={`Browse ${table.name}`}>
      <form
        className="commerce-actions app-record-browser-filters"
        onSubmit={(event) => {
          event.preventDefault();
          setReference(search.trim());
          setTrail([]);
          setRetry((value) => value + 1);
        }}
      >
        <div className="commerce-field">
          <label htmlFor={`${id}-reference`}>Reference number</label>
          <input
            id={`${id}-reference`}
            value={search}
            maxLength={80}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
        <button className="commerce-button secondary" type="submit">
          Find reference
        </button>
        {table.statuses.length > 0 && (
          <div className="commerce-field">
            <label htmlFor={`${id}-status`}>Status</label>
            <select
              id={`${id}-status`}
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
                setTrail([]);
              }}
            >
              <option value="">All statuses</option>
              {table.statuses.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </div>
        )}
        <div className="commerce-field">
          <label htmlFor={`${id}-order`}>Order</label>
          <select
            id={`${id}-order`}
            value={order}
            onChange={(event) => {
              setOrder(event.target.value);
              setTrail([]);
            }}
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
          </select>
        </div>
      </form>
      {error && (
        <LoadError
          message={error}
          onRetry={() => {
            if (result?.ready === false) void prepare();
            else setRetry((value) => value + 1);
          }}
        />
      )}
      {loading && <p role="status">Loading records…</p>}
      {!loading && result && !result.ready && (
        <div className="commerce-notice">
          <p>Prepare this table to browse records by date and status.</p>
          <button
            type="button"
            className="commerce-button"
            disabled={preparing}
            onClick={() => void prepare()}
          >
            {preparing ? "Preparing records…" : "Prepare records"}
          </button>
        </div>
      )}
      {result?.ready && (
        <>
          {loading ? null : result.records.length ? (
            <div className="commerce-table-wrap">
              <table className="commerce-table">
                <thead>
                  <tr>
                    <th scope="col">Record</th>
                    <th scope="col">Reference</th>
                    <th scope="col">Status</th>
                    <th scope="col">Created</th>
                  </tr>
                </thead>
                <tbody>
                  {result.records.map((row) => (
                    <tr key={row.id}>
                      <td>
                        <button
                          type="button"
                          className="commerce-link"
                          onClick={() => onOpen(row.id)}
                        >
                          {row.title}
                        </button>
                      </td>
                      <td>{row.ref || "—"}</td>
                      <td>
                        <StatusPill table={table} status={row.status} />
                      </td>
                      <td>{when(row.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p>No matching records on this page.</p>
          )}
          {(trail.length > 0 || result.next) && (
            <nav className="commerce-actions" aria-label="Record pages">
              <button
                type="button"
                className="commerce-button secondary"
                aria-disabled={loading || !trail.length}
                onClick={() => {
                  if (!loading && trail.length)
                    setTrail((items) => items.slice(0, -1));
                }}
              >
                Previous
              </button>
              <span>Page {trail.length + 1}</span>
              <button
                type="button"
                className="commerce-button secondary"
                aria-disabled={loading || !result.next}
                onClick={() => {
                  if (!loading && result.next)
                    setTrail([...trail, result.next]);
                }}
              >
                Next
              </button>
            </nav>
          )}
        </>
      )}
    </section>
  );
}
