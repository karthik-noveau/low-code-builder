import { QueryCommand } from "@aws-sdk/lib-dynamodb";
import { config, idPattern, insist } from "./config";
import { key, partition, type Write } from "./commerce-data";
import { db, getItem } from "./database";
import type { AppRecord } from "../src/apps/model";

const BATCH = 20;
const MAX_PAGE = 50;
const markerKey = (site: string, table: string) => key(site, "APPINDEX", table);
const orderPrefix = (table: string, status?: string) =>
  status ? `APPORDER#${table}#STATUS#${status}#` : `APPORDER#${table}#ALL#`;
const orderedKey = (site: string, record: AppRecord, status?: string) => ({
  pk: partition(site),
  sk: `${orderPrefix(record.table, status)}${record.createdAt}#${record.id}`,
});

/** Small, strongly consistent projections maintained in the record transaction. */
export function recordIndexWrites(
  site: string,
  before?: AppRecord,
  after?: AppRecord,
): Write[] {
  const old = before
    ? [
        orderedKey(site, before),
        ...(before.status ? [orderedKey(site, before, before.status)] : []),
      ]
    : [];
  const next = after
    ? [
        orderedKey(site, after),
        ...(after.status ? [orderedKey(site, after, after.status)] : []),
      ]
    : [];
  return [
    ...old
      .filter((row) => !next.some((n) => n.sk === row.sk))
      .map((Key) => ({ Delete: { TableName: config.table, Key } })),
    ...next
      .filter((row) => !old.some((n) => n.sk === row.sk))
      .map((Item) => ({ Put: { TableName: config.table, Item } })),
  ];
}

type IndexState = { ready: boolean; after?: string };
export async function indexReady(site: string, table: string) {
  const { pk, sk } = markerKey(site, table);
  return (await getItem<IndexState>(pk, sk))?.ready === true;
}

/** Backfill one bounded batch. Record revisions and the checkpoint are checked in
 * the same transaction so a concurrent update or delete can't resurrect stale rows. */
export async function nextIndexBatch(site: string, table: string) {
  const marker = markerKey(site, table);
  const state = await getItem<IndexState>(marker.pk, marker.sk);
  if (state?.ready) return { ready: true, writes: [] };
  const result = await db.send(
    new QueryCommand({
      TableName: config.table,
      ConsistentRead: true,
      KeyConditionExpression: "pk = :pk AND begins_with(sk, :prefix)",
      ExpressionAttributeValues: {
        ":pk": marker.pk,
        ":prefix": `APPREC#${table}#`,
      },
      Limit: BATCH,
      ...(state?.after
        ? { ExclusiveStartKey: { pk: marker.pk, sk: state.after } }
        : {}),
    }),
  );
  const after = result.LastEvaluatedKey?.sk as string | undefined;
  const ready = !after;
  const writes: Write[] = (result.Items ?? []).flatMap((row) => [
    {
      ConditionCheck: {
        TableName: config.table,
        Key: { pk: row.pk, sk: row.sk },
        ConditionExpression: "revision = :revision",
        ExpressionAttributeValues: { ":revision": row.revision },
      },
    },
    ...recordIndexWrites(site, undefined, row as AppRecord),
  ]);
  writes.push({
    Put: {
      TableName: config.table,
      Item: { ...marker, ready, after },
      ...(state?.after
        ? {
            ConditionExpression: "#after = :previous",
            ExpressionAttributeNames: { "#after": "after" },
            ExpressionAttributeValues: { ":previous": state.after },
          }
        : { ConditionExpression: "attribute_not_exists(pk)" }),
    },
  });
  return { ready, writes };
}

/** A cursor is the last ordered key, scoped to the site, table, filter and order. */
export async function orderedRecordIds(
  site: string,
  table: string,
  query: URLSearchParams,
  status?: string,
) {
  const order = query.get("order") ?? "newest";
  insist(
    order === "newest" || order === "oldest",
    400,
    "Invalid record order.",
  );
  const size = Number(query.get("limit") ?? 25);
  insist(
    Number.isInteger(size) && size >= 1 && size <= MAX_PAGE,
    400,
    "Invalid page size.",
  );
  const prefix = orderPrefix(table, status);
  const pk = partition(site);
  const token = query.get("cursor");
  let start: string | undefined;
  if (token !== null) {
    insist(token.length <= 512, 400, "Invalid records cursor.");
    const decoded = Buffer.from(token, "base64url").toString("utf8");
    const scope = `${site}|${order}|${prefix}`;
    const tail = decoded.slice(scope.length);
    const [date, id] = tail.split("#");
    insist(
      decoded.startsWith(scope) &&
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(date) &&
        idPattern.test(id ?? "") &&
        tail === `${date}#${id}`,
      400,
      "Invalid records cursor.",
    );
    start = prefix + tail;
  }
  const result = await db.send(
    new QueryCommand({
      TableName: config.table,
      ConsistentRead: true,
      KeyConditionExpression: "pk = :pk AND begins_with(sk, :prefix)",
      ExpressionAttributeValues: { ":pk": pk, ":prefix": prefix },
      ScanIndexForward: order === "oldest",
      Limit: size + 1,
      ...(start ? { ExclusiveStartKey: { pk, sk: start } } : {}),
    }),
  );
  const keys = (result.Items ?? []).map(({ sk }) => String(sk));
  const current = keys.slice(0, size);
  const last = current.at(-1);
  return {
    ids: current.map((sk) => sk.slice(sk.lastIndexOf("#") + 1)),
    next:
      last && (keys.length > size || result.LastEvaluatedKey)
        ? Buffer.from(`${site}|${order}|${last}`).toString("base64url")
        : undefined,
  };
}
