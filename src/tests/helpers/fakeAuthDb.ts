/** A small in-memory stand-in for the database, for the sign-in tests. */
type Row = Record<string, unknown>;
type Test = (row: Row) => boolean;

const table = (name: string) =>
  new Proxy({ name } as Record<string, string>, {
    get: (target, key) => (key === 'name' ? target.name : String(key))
  });

export const fakeSchema = {
  adminUsersTable: table('users'),
  adminSessionsTable: table('sessions'),
  adminLoginLockoutsTable: table('lockouts'),
  adminAuditLogsTable: table('audit'),
  adminPasswordResetsTable: table('resets'),
  adminTwoFactorTable: table('twoFactor')
};

export const fakeOperators = {
  eq: (key: string, value: unknown): Test => (row) => row[key] === value,
  gt: (key: string, value: string): Test => (row) => String(row[key]) > value,
  and:
    (...tests: Test[]): Test =>
    (row) =>
      tests.every((test) => test(row)),
  desc: (key: string) => key,
  sql: (_strings: TemplateStringsArray, key: string) => ({ addOne: key })
};

export const tables: Record<string, Row[]> = {};
export const missing = new Set<string>();

export function resetFakeDb() {
  missing.clear();
  for (const key of Object.keys(tables)) delete tables[key];
}

export function rowsOf(name: string) {
  if (missing.has(name)) throw Object.assign(new Error('relation does not exist'), { code: '42P01' });
  return (tables[name] ??= []);
}

const apply = (row: Row, changes: Row) => {
  for (const [key, value] of Object.entries(changes)) {
    const addOne = (value as { addOne?: string } | null)?.addOne;
    row[key] = addOne ? Number(row[addOne]) + 1 : value;
  }
};

/** A query that runs when it is awaited. */
const query = <T>(run: () => T) => ({
  then: (resolve: (value: T) => unknown, reject: (error: unknown) => unknown) =>
    new Promise<T>((done) => done(run())).then(resolve, reject)
});

export const fakeDb = {
  select: () => ({
    from: ({ name }: { name: string }) => {
      let test: Test = () => true;
      let max = Infinity;
      const chain = {
        ...query(() => rowsOf(name).filter(test).slice(0, max).map((row) => ({ ...row }))),
        where: (next: Test) => ((test = next), chain),
        limit: (next: number) => ((max = next), chain)
      };
      return chain;
    }
  }),
  insert: ({ name }: { name: string }) => ({
    values: (value: Row) => {
      let conflict: { target: string; set: Row } | null = null;
      const run = () => {
        const rows = rowsOf(name);
        const existing = conflict && rows.find((row) => row[conflict!.target] === value[conflict!.target]);
        if (existing) apply(existing, conflict!.set);
        else rows.push({ ...value });
        return [{ ...(existing || value) }];
      };
      const chain = {
        ...query(run),
        onConflictDoUpdate: (next: { target: string; set: Row }) => ((conflict = next), chain),
        returning: () => query(run)
      };
      return chain;
    }
  }),
  update: ({ name }: { name: string }) => ({
    set: (changes: Row) => ({
      where: (test: Test) => query(() => rowsOf(name).filter(test).forEach((row) => apply(row, changes)))
    })
  }),
  delete: ({ name }: { name: string }) => ({
    where: (test: Test) => {
      const run = () => {
        const rows = rowsOf(name);
        const gone = rows.filter(test);
        tables[name] = rows.filter((row) => !gone.includes(row));
        return gone;
      };
      return { ...query(run), returning: () => query(run) };
    }
  })
};
