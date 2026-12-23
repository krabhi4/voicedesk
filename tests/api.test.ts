import assert from 'node:assert/strict'
import { beforeEach, mock, test } from 'node:test'
import { NextRequest } from 'next/server'
import { Prisma } from '@/lib/generated/prisma/client'
import { buildWeek, slotLabel } from '@/lib/slots'

type Row = Record<string, unknown>
type Args = { where: Row; data: Row; select?: Row }

const slotId = buildWeek()[1].slots[0].id
const booking = { slotId, patientName: 'Asha Rao', reason: 'Check-up', phone: '555-0100' }
const row = { ...booking, id: 'row-1', code: 'VD-1000', createdAt: new Date() }

let rows: Row[] = []
let failure: Error | null = null

function dbErr(code: string) {
  return new Prisma.PrismaClientKnownRequestError(code, { code, clientVersion: 'test' })
}

function pick(found: Row, select?: Row) {
  return select ? Object.fromEntries(Object.keys(select).map((k) => [k, found[k]])) : found
}

function find(where: Row) {
  return rows.find((r) => Object.entries(where).every(([k, v]) => r[k] === v))
}

function online<T>(run: (args: Args) => T) {
  return async (args: Args) => {
    if (failure) throw failure
    return run(args)
  }
}

Object.assign(globalThis, {
  prisma: {
    appointment: {
      findMany: online(({ select }) => rows.map((r) => pick(r, select))),
      findUnique: online(({ where, select }) => {
        const found = find(where)
        return found ? pick(found, select) : null
      }),
      create: online(({ data, select }) => {
        if (find({ code: data.code }) || find({ slotId: data.slotId })) throw dbErr('P2002')
        rows.push(data)
        return pick(data, select)
      }),
      deleteMany: online(() => {
        rows = []
      }),
      delete: online(({ where, select }) => {
        const found = find(where)
        if (!found) throw dbErr('P2025')
        rows = rows.filter((r) => r !== found)
        return pick(found, select)
      }),
    },
  },
})

const list = import('@/app/api/appointments/route')
const byCode = import('@/app/api/appointments/[code]/route')
const availability = import('@/app/api/availability/route')
const logged = mock.method(console, 'error', () => {})

const url = 'http://localhost/api/appointments'
const params = (code: string) => ({ params: Promise.resolve({ code }) })

async function book(body: Row = booking) {
  const { POST } = await list
  return POST(new NextRequest(url, { method: 'POST', body: JSON.stringify(body) }))
}

beforeEach(() => {
  rows = []
  failure = null
  logged.mock.resetCalls()
})

test('two bookings racing for one slot give one 201 and one 409', async () => {
  const statuses = (await Promise.all([book(), book()])).map((r) => r.status)
  assert.deepEqual(statuses.sort(), [201, 409])
})

test('a confirmation code collision is retried, not reported as a taken slot', async (t) => {
  rows = [{ ...row, slotId: 'another slot' }]
  const draws = [0, 0.5]
  t.mock.method(Math, 'random', () => draws.shift() ?? 0.9)
  const res = await book()
  assert.equal(res.status, 201)
  assert.equal((await res.json()).appointment.code, 'VD-5500')
})

test('any other failed insert is a logged 500 with a JSON error', async () => {
  failure = dbErr('P2039')
  const res = await book()
  assert.equal(res.status, 500)
  assert.equal(typeof (await res.json()).error, 'string')
  assert.equal(logged.mock.calls[0].arguments[0], failure)
})

test('the public list returns slot ids and nothing else', async () => {
  rows = [row]
  const { GET } = await list
  assert.deepEqual(await (await GET()).json(), { appointments: [{ slotId }] })
})

test('looking up or cancelling by code returns only the time', async () => {
  rows = [row]
  const { GET, DELETE } = await byCode
  const only = { slotLabel: slotLabel(slotId) }
  const req = new NextRequest(`${url}/vd-1000`)
  assert.deepEqual(await (await GET(req, params('vd-1000'))).json(), { appointment: only })
  assert.deepEqual(await (await DELETE(req, params('vd-1000'))).json(), { cancelled: only })
  assert.equal((await DELETE(req, params('vd-1000'))).status, 404)
})

test('every route answers a database outage with a logged JSON 500', async () => {
  failure = dbErr('P2039')
  const req = new NextRequest(`${url}/VD-1000`)
  const calls = [
    (await availability).GET(),
    (await list).GET(),
    (await list).DELETE(),
    (await byCode).GET(req, params('VD-1000')),
    (await byCode).DELETE(req, params('VD-1000')),
  ]
  for (const res of await Promise.all(calls)) {
    assert.equal(res.status, 500)
    assert.equal(typeof (await res.json()).error, 'string')
  }
  assert.equal(logged.mock.callCount(), calls.length)
})
