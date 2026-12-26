// Where the counter's numbers are kept: a DynamoDB table with two keys (pk, sk), or the memory while developing.
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { BatchWriteCommand, DynamoDBDocumentClient, GetCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';

export type Item = Record<string, unknown> & { pk: string; sk: string };

export interface Store {
  get(pk: string, sk: string): Promise<Item | null>;
  /** everything under one pk, sorted by sk */
  all(pk: string): Promise<Item[]>;
  put(items: Item[]): Promise<void>;
}

export class MemoryStore implements Store {
  rows = new Map<string, Item>();
  writes = 0;
  async get(pk: string, sk: string): Promise<Item | null> { const x = this.rows.get(pk + '|' + sk); return x ? structuredClone(x) : null; }
  async all(pk: string): Promise<Item[]> { return [...this.rows.values()].filter((x) => x.pk === pk).sort((a, b) => (a.sk < b.sk ? -1 : 1)).map((x) => structuredClone(x)); }
  async put(items: Item[]): Promise<void> { for (const x of items) { this.rows.set(x.pk + '|' + x.sk, structuredClone(x)); this.writes++; } }
}

export class TableStore implements Store {
  private db = DynamoDBDocumentClient.from(new DynamoDBClient({}), { marshallOptions: { removeUndefinedValues: true } });
  private table: string;
  constructor(table: string) { this.table = table; }
  async get(pk: string, sk: string): Promise<Item | null> {
    const r = await this.db.send(new GetCommand({ TableName: this.table, Key: { pk, sk } }));
    return (r.Item as Item | undefined) ?? null;
  }
  async all(pk: string): Promise<Item[]> {
    const out: Item[] = [];
    let from: Record<string, unknown> | undefined;
    do {
      const r = await this.db.send(new QueryCommand({ TableName: this.table, KeyConditionExpression: 'pk = :p', ExpressionAttributeValues: { ':p': pk }, ExclusiveStartKey: from }));
      out.push(...((r.Items ?? []) as Item[]));
      from = r.LastEvaluatedKey;
    } while (from);
    return out;
  }
  async put(items: Item[]): Promise<void> {
    // 25 at a time is the most the table takes; what it sends back is tried again a little later
    for (let i = 0; i < items.length; i += 25) {
      let left = items.slice(i, i + 25).map((Item) => ({ PutRequest: { Item } }));
      for (let n = 0; left.length && n < 6; n++) {
        if (n) await new Promise((r) => setTimeout(r, 60 * 2 ** n));
        const r = await this.db.send(new BatchWriteCommand({ RequestItems: { [this.table]: left } }));
        left = (r.UnprocessedItems?.[this.table] ?? []) as typeof left;
      }
      if (left.length) throw new Error(left.length + ' rows were not saved');
    }
  }
}
