import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { testPool, ids, seed, clean } from './fixtures.mjs'
test('PostgreSQL availability, overrides, concurrent exclusion and privacy', async (t) => {
  const pool = testPool(),
    client = await pool.connect()
  let day
  const slots = async (date = day) =>
    (
      await client.query('select * from studio.slots($1,$2,$3)', [ids.service, ids.staff, date])
    ).rows.map((r) => r.starts)
  try {
    await clean(client)
    await seed(client)
    day = (await client.query("select ((now() at time zone 'Europe/Belgrade')::date+4)::text d"))
      .rows[0].d
    const first = (await slots())[0]
    assert.ok(first)
    await t.test('cleanup buffer fits in shift', async () => {
      const times = await slots()
      assert.equal(times.length, 38)
    })
    await t.test('absence and holiday overrides', async () => {
      await client.query('begin')
      try {
        await client.query(
          "insert into studio.blocks(staff_id,starts,ends) values($1,$2::timestamptz,$2::timestamptz+interval '40 minutes')",
          [ids.staff, first],
        )
        assert.ok((await slots())[0] > first)
        await client.query('insert into studio.holidays(day) values($1)', [day])
        assert.equal((await slots()).length, 0)
        await client.query("update studio.holidays set opens='12:00',closes='13:00' where day=$1", [
          day,
        ])
        assert.equal((await slots()).length, 2)
      } finally {
        await client.query('rollback')
      }
    })
    await t.test('split shift and booking cutoff', async () => {
      await client.query('begin')
      try {
        await client.query("update studio.hours set closes='12:00' where staff_id=$1", [ids.staff])
        assert.equal((await slots()).length, 14)
        await client.query('update studio.settings set data=data||\'{"lead_minutes":24000}\'')
        assert.equal((await slots()).length, 0)
      } finally {
        await client.query('rollback')
      }
    })
    await t.test('Belgrade DST uses real elapsed time', async () => {
      await client.query('begin')
      try {
        const result = await client.query(
          "select d::date::text as day,extract(epoch from (((d+interval '1 day') at time zone 'Europe/Belgrade')-(d at time zone 'Europe/Belgrade')))/3600 as hours from generate_series((now() at time zone 'Europe/Belgrade')::date::timestamp+interval '1 day',(now() at time zone 'Europe/Belgrade')::date::timestamp+interval '365 days',interval '1 day') d where extract(isodow from d)=7 and ((d+interval '1 day') at time zone 'Europe/Belgrade')-(d at time zone 'Europe/Belgrade')<>interval '24 hours'",
        )
        await client.query("update studio.hours set opens='00:00',closes='05:00' where weekday=7")
        for (const r of result.rows) {
          const count = (await slots(r.day)).length
          assert.equal(count, Number(r.hours) === 23 ? 14 : 22)
        }
        assert.ok(result.rowCount >= 1)
      } finally {
        await client.query('rollback')
      }
    })
    await t.test('overlapping simultaneous writes allow one winner', async () => {
      const insert =
        "insert into studio.appointments(request_key,service_id,staff_id,name,barber,price,starts,ends,busy_from,busy_to,customer_name,phone,lang,status) values($1,$2,$3,'{}','fixture',1500,$4::timestamptz,$4::timestamptz+interval '30 minutes',$4::timestamptz,$4::timestamptz+interval '45 minutes','QA','00000000','en','pending')"
      const both = await Promise.allSettled(
        [0, 15].map((offset) =>
          pool.query(insert, [
            randomUUID(),
            ids.service,
            ids.staff,
            new Date(+first + offset * 60000),
          ]),
        ),
      )
      assert.equal(both.filter((v) => v.status === 'fulfilled').length, 1)
      // Concurrent uncoordinated SQL writers can encounter either collision path.
      const loser = both.find((v) => v.status === 'rejected')
      assert.ok(['23P01', '40P01'].includes(loser.reason.code))
      await assert.rejects(
        pool.query(insert, [randomUUID(), ids.service, ids.staff, new Date(+first + 15 * 60000)]),
        { code: '23P01' },
      )
      await client.query("update studio.appointments set status='cancelled' where staff_id=$1", [
        ids.staff,
      ])
      assert.equal((await slots()).length, 38)
    })
    await t.test(
      'booking by default requires verified configuration and private schema',
      async () => {
        await client.query('begin')
        try {
          await client.query("update studio.settings set data='{}'")
          assert.equal((await slots()).length, 0)
          const r = await client.query(
            "select relrowsecurity from pg_class where oid='studio.appointments'::regclass",
          )
          assert.equal(r.rows[0].relrowsecurity, true)
        } finally {
          await client.query('rollback')
        }
      },
    )
  } finally {
    await clean(client)
    client.release()
    await pool.end()
  }
})
