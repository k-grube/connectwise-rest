import assert from 'node:assert'
import { createRequire } from 'node:module'
import axios from 'axios'
import { beforeEach, describe, it } from 'mocha'
import pkg from '../dist/index.js'
const { AutomateAPI, AutomateSECTIONS, ManageAPI, ManageSECTIONS } = pkg

const require = createRequire(import.meta.url)
const { normalizeManageSpec } = require('../generator/normalize-manage-spec.js')
const { getAutomateJson } = require('../generator/automate-json.js')
const { generateAPIClass } = require('../generator/generator.js')

const PATH_PARAM_ERROR = /^Path parameter \w+ must be /

// Replace the client's axios instance, after reading the base URL it would
// have resolved each path against, so requests are recorded but never sent.
const recordRequests = (client) => {
  const { baseURL } = client.instance.defaults
  const requests = []
  client.instance = async (args) => {
    requests.push(args)
    return { data: [] }
  }
  // The URL the parser gives each request, as axios builds it.
  const parsed = () => requests.map(({ url }) => new URL(axios.getUri({ baseURL, url })))
  const pathnames = () => parsed().map(({ pathname }) => pathname)
  return { client, requests, parsed, pathnames }
}

const createManage = () =>
  recordRequests(
    new ManageAPI({
      companyId: 'test-company',
      companyUrl: 'example.com',
      publicKey: 'test-public-key',
      privateKey: 'test-private-key',
      clientId: 'test-client-id',
      logger: () => {},
    }),
  )

// A token skips the login request and sets the base URL.
const createAutomate = () =>
  recordRequests(
    new AutomateAPI({
      clientId: 'test-client-id',
      serverUrl: 'example.com',
      token: 'test-token',
      logger: () => {},
    }),
  )

const sectionMethods = (section) =>
  Object.getOwnPropertyNames(Object.getPrototypeOf(section)).filter(
    (name) => name !== 'constructor' && typeof section[name] === 'function',
  )

describe('path parameters', () => {
  let manage = null
  let automate = null

  beforeEach(() => {
    manage = createManage()
    automate = createAutomate()
  })

  describe('integer parameters', () => {
    it('formats integers, bigints and decimal strings unchanged', async () => {
      await manage.client.ServiceAPI.getServiceTicketsById(123)
      await manage.client.ServiceAPI.getServiceTicketsById(42n)
      await manage.client.ServiceAPI.getServiceTicketsById('456')
      await manage.client.ServiceAPI.getServiceTicketsById('+78')
      await manage.client.ServiceAPI.getServiceTicketsById('-0007')
      await manage.client.ServiceAPI.getServiceTicketsById(9007199254740993n)
      await manage.client.ServiceAPI.getServiceTicketsById('9007199254740995')
      await manage.client.ServiceAPI.getServiceTicketsByParentIdNotesById(0, 7)

      assert.deepStrictEqual(
        manage.requests.map(({ url }) => url),
        [
          '/service/tickets/123',
          '/service/tickets/42',
          '/service/tickets/456',
          '/service/tickets/+78',
          '/service/tickets/-0007',
          '/service/tickets/9007199254740993',
          '/service/tickets/9007199254740995',
          '/service/tickets/7/notes/0',
        ],
      )
      assert.deepStrictEqual(manage.pathnames(), [
        '/v4_6_release/apis/3.0/service/tickets/123',
        '/v4_6_release/apis/3.0/service/tickets/42',
        '/v4_6_release/apis/3.0/service/tickets/456',
        '/v4_6_release/apis/3.0/service/tickets/+78',
        '/v4_6_release/apis/3.0/service/tickets/-0007',
        '/v4_6_release/apis/3.0/service/tickets/9007199254740993',
        '/v4_6_release/apis/3.0/service/tickets/9007199254740995',
        '/v4_6_release/apis/3.0/service/tickets/7/notes/0',
      ])
    })

    for (const id of [
      '../../system/members/1',
      '1/notes',
      '1?conditions=id>0',
      '1#fragment',
      '%31',
      '1 ',
      '',
      '1.5',
      '1e3',
      '0x1f',
      // Fullwidth and Arabic-Indic digits, which are decimal but not ASCII.
      '\uff11\uff12',
      '\u0661\u0662',
      1.5,
      Number.NaN,
      Infinity,
      2 ** 53,
      undefined,
      null,
      { toString: () => '1' },
    ]) {
      it(`rejects ${typeof id === 'string' ? JSON.stringify(id) : String(id)} without a request`, () => {
        assert.throws(
          () => manage.client.ServiceAPI.getServiceTicketsById(id),
          (error) =>
            error instanceof TypeError && error.message === 'Path parameter id must be an integer.',
        )
        assert.deepStrictEqual(manage.requests, [])
      })
    }

    it('checks each integer parameter of a route', () => {
      assert.throws(() => manage.client.ServiceAPI.getServiceTicketsByParentIdNotesById('..', 7), {
        message: 'Path parameter id must be an integer.',
      })
      assert.throws(() => manage.client.ServiceAPI.getServiceTicketsByParentIdNotesById(7, '..'), {
        message: 'Path parameter parentId must be an integer.',
      })
      assert.deepStrictEqual(manage.requests, [])
    })
  })

  describe('string parameters', () => {
    const SEGMENT_ERROR = (name) =>
      `Path parameter ${name} must be a single path segment, passed unencoded.`

    // Each identifier and its percent-encoding as a URI component: everything
    // but letters, digits and - _ . ! ~ * ' ( ) as the UTF-8 bytes in hex. The
    // RFC 3986 sub-delimiters among those stay literal within a segment.
    for (const [identifier, segment] of [
      ['test.member', 'test.member'],
      ['Time Entry Detail', 'Time%20Entry%20Detail'],
      ['ITEM-01+A', 'ITEM-01%2BA'],
      ['café', 'caf%C3%A9'],
      ['PART#1', 'PART%231'],
      ['a?b=1', 'a%3Fb%3D1'],
      ["O'Brien (West)", "O'Brien%20(West)"],
      ['user@example.com', 'user%40example.com'],
      ['a.', 'a.'],
      ['...a', '...a'],
      // Checked in its normalised form, .a, but sent as given.
      ['\uff0ea', '%EF%BC%8Ea'],
      // A character outside the Basic Multilingual Plane, a surrogate pair.
      ['Box \u{1f4e6}', 'Box%20%F0%9F%93%A6'],
      [42, '42'],
    ]) {
      it(`sends ${JSON.stringify(identifier)} as the one segment ${segment}`, async () => {
        await manage.client.SystemAPI.getSystemReportsByReportName(identifier)
        await manage.client.SystemAPI.getSystemReportsByReportNameColumns(identifier)

        assert.deepStrictEqual(
          manage.requests.map(({ url }) => url),
          [`/system/reports/${segment}`, `/system/reports/${segment}/columns`],
        )
        assert.deepStrictEqual(manage.pathnames(), [
          `/v4_6_release/apis/3.0/system/reports/${segment}`,
          `/v4_6_release/apis/3.0/system/reports/${segment}/columns`,
        ])
        // A server decoding the segment gets the identifier back, and decoding
        // it again, as some do, leaves it unchanged.
        assert.strictEqual(decodeURIComponent(segment), String(identifier))
        assert.strictEqual(decodeURIComponent(decodeURIComponent(segment)), String(identifier))
      })
    }

    it('encodes an identifier between other path segments', async () => {
      await manage.client.ProcurementAPI.getProcurementCatalogByCatalogItemIdentifierQuantityOnHand(
        'ITEM-01+A',
      )
      await manage.client.ScheduleAPI.deleteScheduleEntriesByIdByNotifyResource(5, 'member')
      await automate.client.CommandsAPI.getCommand('42')

      assert.deepStrictEqual(
        [...manage.pathnames(), ...automate.pathnames()],
        [
          '/v4_6_release/apis/3.0/procurement/catalog/ITEM-01%2BA/quantityOnHand',
          '/v4_6_release/apis/3.0/schedule/entries/5/member',
          '/cwa/api/v1/Commands/42',
        ],
      )
    })

    for (const identifier of [
      // Dot segments, and values a URL parser or server may trim to one.
      '.',
      '..',
      '...',
      '',
      ' ',
      '   ',
      ' . ',
      '.. ',
      '+',
      '+..',
      ' ',
      '　.',
      // Separators.
      '../../service/tickets/1',
      'member/tokens',
      'member\\tokens',
      // Escapes, which a server would decode once more than the library.
      '%2e%2e',
      'Q1%25',
      'Time%20Entry',
      'member%2Ftokens',
      'member%u002Ftokens',
      'member%c0%aftokens',
      // Look-alikes Unicode normalisation folds to the above.
      '．．',
      'member／tokens',
      'member＼tokens',
      'Q1％',
      // Control characters, which a URL parser drops.
      'x\ty',
      'member\n',
      'member\u007f',
      'member\u0085',
      // A lone surrogate, which has no encoding.
      '\ud800',
      'a\udc00b',
    ]) {
      it(`rejects ${JSON.stringify(identifier)} without a request`, () => {
        assert.throws(
          () => manage.client.SystemAPI.getSystemMembersByMemberIdentifier(identifier),
          (error) =>
            error instanceof TypeError && error.message === SEGMENT_ERROR('memberIdentifier'),
        )
        assert.throws(() => automate.client.CommandsAPI.getCommand(identifier), {
          message: SEGMENT_ERROR('entityId'),
        })
        assert.deepStrictEqual([...manage.requests, ...automate.requests], [])
      })
    }

    // Every string of up to three characters from an alphabet of what URL
    // parsers and servers treat specially is refused where the contract says,
    // and otherwise sent as its URI component encoding, which the real parser
    // keeps as exactly its own segment, at the end of a path and between
    // others, and which decodes to it and stays it if decoded again.
    const COMPONENT_LITERAL = /^[A-Za-z0-9\-_.!~*'()]$/
    const componentEncoding = (value) =>
      [...new TextEncoder().encode(value)]
        .map((byte) =>
          COMPONENT_LITERAL.test(String.fromCharCode(byte))
            ? String.fromCharCode(byte)
            : `%${byte.toString(16).toUpperCase().padStart(2, '0')}`,
        )
        .join('')
    // The contract, for this alphabet: refused if it, or its NFKC form, has a
    // separator, a percent sign or a control character, or is only dots,
    // whitespace and plus signs. NFKC folds the fullwidth dot to a dot, the
    // no-break space to a space, the two-dot leader to two dots and the
    // care-of sign to c/o, over the whole value at once.
    const contractRefuses = (value) =>
      [value, value.normalize('NFKC')].some(
        (text) => /[/\\%\t]/.test(text) || /^[. \u00a0+]*$/.test(text),
      )
    it('keeps every accepted identifier in its segment', async () => {
      const alphabet = [
        '.',
        '/',
        '\\',
        '%',
        '2',
        'e',
        ' ',
        '\t',
        '?',
        '#',
        '+',
        'a',
        '\u00a0',
        '\uff0e',
        // A combining mark, two dots in one and c/o in one, which NFKC unfolds.
        '\u0301',
        '\u2025',
        '\u2105',
      ]
      let values = ['']
      const all = ['']
      for (let length = 1; length <= 3; length++) {
        values = values.flatMap((value) => alphabet.map((char) => value + char))
        all.push(...values)
      }
      let accepted = 0

      for (const value of all) {
        const calls = [
          () => manage.client.SystemAPI.getSystemReportsByReportName(value),
          () => manage.client.SystemAPI.getSystemReportsByReportNameColumns(value),
        ]
        if (contractRefuses(value)) {
          for (const call of calls) {
            assert.throws(call, { message: PATH_PARAM_ERROR }, JSON.stringify(value))
            assert.strictEqual(manage.requests.length, 0, JSON.stringify(value))
          }
          continue
        }
        for (const call of calls) {
          await call()
        }
        const segment = componentEncoding(value)
        assert.deepStrictEqual(
          manage.requests.map(({ url }) => url),
          [`/system/reports/${segment}`, `/system/reports/${segment}/columns`],
          JSON.stringify(value),
        )
        const [last, middle] = manage.parsed()
        manage.requests.length = 0
        for (const [url, suffix] of [
          [last, []],
          [middle, ['columns']],
        ]) {
          const label = `${JSON.stringify(value)} at ${url.href}`
          assert.strictEqual(url.origin, 'https://example.com', label)
          assert.strictEqual(url.search + url.hash, '', label)
          const segments = url.pathname.split('/')
          assert.deepStrictEqual(
            segments.slice(0, 5),
            ['', 'v4_6_release', 'apis', '3.0', 'system'],
            label,
          )
          assert.deepStrictEqual(segments.slice(5, 6), ['reports'], label)
          assert.deepStrictEqual(segments.slice(7), suffix, label)
          const decoded = decodeURIComponent(segments[6])
          assert.strictEqual(decoded, value, label)
          assert.strictEqual(decodeURIComponent(decoded), value, label)
        }
        accepted++
      }

      assert(accepted > 0 && accepted < all.length, `${accepted} of ${all.length} accepted`)
    })

    it('refuses deep encoding at once', () => {
      const identifier = `%${'25'.repeat(200_000)}`
      assert.throws(() => manage.client.SystemAPI.getSystemMembersByMemberIdentifier(identifier), {
        message: SEGMENT_ERROR('memberIdentifier'),
      })
      assert.deepStrictEqual(manage.requests, [])
    })

    it('checks a long identifier in linear time', async function () {
      // Normalising this whole value at once takes tens of seconds: each
      // acute accent must move past the grave-below mark after it.
      this.timeout(2000)
      const identifier = `a${'\u0301\u0316'.repeat(128_000)}`
      await manage.client.SystemAPI.getSystemMembersByMemberIdentifier(identifier)
      assert.deepStrictEqual(
        manage.requests.map(({ url }) => url),
        [`/system/members/a${'%CC%81%CC%96'.repeat(128_000)}`],
      )
    })

    it('sends the value it checked, converting it once', async () => {
      let conversions = 0
      const identifier = {
        toString: () => (conversions++ === 0 ? 'Team West' : '..'),
      }

      await manage.client.SystemAPI.getSystemMembersByMemberIdentifier(identifier)

      assert.strictEqual(conversions, 1)
      assert.deepStrictEqual(
        manage.requests.map(({ url }) => url),
        ['/system/members/Team%20West'],
      )
    })

    it('refuses a symbol, as interpolating one did', () => {
      assert.throws(
        () => manage.client.SystemAPI.getSystemMembersByMemberIdentifier(Symbol('member')),
        TypeError,
      )
      assert.deepStrictEqual(manage.requests, [])
    })
  })

  describe('generation', () => {
    const generate = (url, schema, name = 'id') =>
      generateAPIClass({
        apiName: 'Widgets',
        generatorType: 'Manage',
        operations: [
          {
            url,
            methods: {
              get: {
                operationId: 'getWidget',
                parameters: [{ name, in: 'path', schema }],
                responses: { 200: { description: 'Widget' } },
              },
            },
          },
        ],
      })

    it('refuses an argument named as a check the method calls', () => {
      for (const [name, schema] of [
        ['stringPathParam', { type: 'string' }],
        ['integerPathParam', { type: 'integer' }],
      ]) {
        assert.throws(() => generate(`/widgets/{${name}}`, schema, name), {
          message: `Argument ${name} of get /widgets/{${name}} hides its check`,
        })
      }
      // A body named as the check of the path parameter beside it.
      const operations = [
        {
          url: '/widgets/{id}',
          methods: {
            post: {
              operationId: 'postWidget',
              parameters: [{ name: 'id', in: 'path', schema: { type: 'integer' } }],
              requestBody: {
                description: 'integerPathParam',
                content: {
                  'application/json': { schema: { $ref: '#/components/schemas/Widget' } },
                },
              },
              responses: { 200: { description: 'Widget' } },
            },
          },
        },
      ]
      assert.throws(
        () => generateAPIClass({ apiName: 'Widgets', generatorType: 'Manage', operations }),
        { message: 'Argument integerPathParam of post /widgets/{id} hides its check' },
      )
      // A name is only refused where the method calls that check.
      assert.match(
        generate('/widgets/{integerPathParam}', { type: 'string' }, 'integerPathParam'),
        /stringPathParam\('integerPathParam'/,
      )
    })

    it('refuses a path parameter it has no check for', () => {
      assert.throws(() => generate('/widgets/{id}', { $ref: '#/components/schemas/WidgetId' }), {
        message: 'No check for path parameter id of get /widgets/{id}',
      })
    })

    it('refuses a path parameter whose schema is referenced or composed beside a type', () => {
      for (const schema of [
        { $ref: '#/components/schemas/WidgetId', type: 'string' },
        { type: 'string', allOf: [{ $ref: '#/components/schemas/WidgetId' }] },
      ]) {
        assert.throws(() => generate('/widgets/{id}', schema), {
          message: 'No check for path parameter id of get /widgets/{id}',
        })
      }
    })

    it('refuses a string parameter sharing its segment', () => {
      for (const url of ['/widgets/types{id}', '/widgets/{id}types', '/widgets/{id}/types{id}']) {
        assert.throws(() => generate(url, { type: 'string' }), {
          message: `Path parameter id of get ${url} shares its segment`,
        })
      }
      assert(
        generate('/widgets/{id}/types/{id}', { type: 'string' }).includes(
          "path: `/widgets/${stringPathParam('id', id)}/types/${stringPathParam('id', id)}`",
        ),
      )
      assert(
        generate('/widgets/types{id}', { type: 'integer' }).includes(
          "path: `/widgets/types${integerPathParam('id', id)}`",
        ),
      )
    })
  })

  // The spec names each operation, and gives its path parameters, which lead
  // its method's arguments in the order the spec declares them. A method is
  // bound to the operations of its name, or, where the generator told apart
  // operations sharing one, to the operation whose name and path it spells. It is called with a distinct
  // valid value for each argument, and must request the bound operation's path
  // with those values in place. Then each argument in turn is replaced by a
  // value that would move the path, which a path parameter must refuse and any
  // other argument leave the path as it was, and each path parameter by a
  // benign word, which an integer must refuse and an identifier carry.
  const routesOf = (spec) =>
    Object.entries(spec.paths).flatMap(([template, methods]) =>
      Object.entries(methods).map(([method, operation]) => {
        const parameters = (operation.parameters ?? []).filter(
          (p) => p.in === 'path' && template.includes(`{${p.name}}`),
        )
        const names = parameters.map((p) => p.name)
        const path = (args) =>
          template.replaceAll(/{(.+?)}/g, (_, name) => args[names.indexOf(name)])
        return {
          template,
          // The section the generator puts it in: Automate's from its file,
          // Manage's from the first segment of its path.
          section: `${(operation.section ?? template.split('/')[1]).replace(/^./, (c) => c.toUpperCase())}API`,
          name: operation.methodName ?? operation.operationId,
          // The method's required arguments: its path parameters and any body.
          arity: parameters.length + (operation.requestBody ? 1 : 0),
          // A name shared by several operations is told apart by its path.
          pathName: template
            .replaceAll(/{(.+?)}/g, 'By$1')
            .replaceAll(/[^A-Za-z0-9]/g, '')
            .toLowerCase(),
          method,
          integers: parameters.map((p) => p.schema?.type === 'integer'),
          path,
        }
      }),
    )
  // A generator quirk unrelated to paths names the Automate collection's
  // software list after the end of its operation's name, leaving the name to
  // the computer's own, so both are pinned to their routes.
  const PINNED = {
    software: 'get /api/v1/Computers/Software',
    getComputerSoftwareList: 'get /api/v1/Computers/{computerId}/Software',
  }
  const boundRoutes = (routes, name) => {
    if (name in PINNED) {
      return routes.filter((route) => `${route.method} ${route.template}` === PINNED[name])
    }
    const exact = routes.filter((route) => route.name === name)
    if (exact.length > 0) {
      // A name the spec gives more than one operation binds to none.
      return exact.length === 1 ? exact : []
    }
    // The name extended by the operation's path, and its method or a count
    // after an underscore where those still collide.
    return routes.filter(
      (route) =>
        name.startsWith(route.name) &&
        name.slice(route.name.length).split('_')[0].toLowerCase() === route.pathName,
    )
  }
  const MOVING_VALUES = ['..', '   ', '../x']
  for (const [product, create, sections, spec] of [
    [
      'Manage',
      createManage,
      ManageSECTIONS,
      normalizeManageSpec(require('../generator/manage-json/manage.json')),
    ],
    ['Automate', createAutomate, AutomateSECTIONS, getAutomateJson()],
  ]) {
    it(`keeps every ${product} endpoint on its own path`, async () => {
      const routes = routesOf(spec)
      const { client, requests } = create()
      let rejected = 0
      const exercised = new Set()

      const send = async (label, call) => {
        await call()
        assert.strictEqual(requests.length, 1, label)
        return requests.pop()
      }

      for (const sectionName of sections) {
        const section = client[sectionName]
        for (const name of sectionMethods(section)) {
          const label = `${sectionName}.${name}`
          const valid = Array.from({ length: section[name].length }, (_, index) =>
            String(101 + index),
          )
          const { url, method } = await send(label, () => section[name](...valid))

          const route = boundRoutes(
            routes.filter((candidate) => candidate.section === sectionName),
            name,
          ).find(
            (candidate) =>
              candidate.arity === valid.length &&
              candidate.method === method &&
              candidate.path(valid) === url,
          )
          assert(route, `${label} requested ${method} ${url}, which is not its operation`)
          exercised.add(route)

          for (let index = 0; index < valid.length; index++) {
            const args = (value) => valid.with(index, value)
            const isPathParam = index < route.integers.length
            for (const value of MOVING_VALUES) {
              if (isPathParam) {
                assert.throws(
                  () => section[name](...args(value)),
                  { message: PATH_PARAM_ERROR },
                  `${label} argument ${index}`,
                )
                rejected++
              } else {
                const sent = await send(label, () => section[name](...args(value)))
                assert.strictEqual(sent.url, url, `${label} argument ${index}`)
              }
            }
            // A name with a space, which an integer refuses and an identifier
            // carries percent-encoded.
            if (isPathParam && route.integers[index]) {
              assert.throws(
                () => section[name](...args('Team West')),
                { message: PATH_PARAM_ERROR },
                `${label} argument ${index}`,
              )
            } else if (isPathParam) {
              const sent = await send(label, () => section[name](...args('Team West')))
              assert.strictEqual(
                sent.url,
                route.path(args('Team%20West')),
                `${label} argument ${index}`,
              )
            }
            assert.strictEqual(requests.length, 0, label)
          }
        }
      }

      assert(rejected > 0, 'no method has a path parameter')
      // Every operation of the spec has a method, so none goes unchecked.
      assert.deepStrictEqual(
        routes.filter((route) => !exercised.has(route)).map((r) => `${r.method} ${r.template}`),
        [],
      )
    })
  }
})
