import assert from 'node:assert'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import axios from 'axios'
import dotenv from 'dotenv'
import { beforeEach, describe, it } from 'mocha'
import pkg from '../dist/index.js'
const { ManageAPI } = pkg

const __dirname = path.dirname(fileURLToPath(import.meta.url))
dotenv.config({ path: path.join(__dirname, '.env') })

const {
  MANAGE_API_COMPANY = 'test-company',
  MANAGE_API_URL = 'example.com',
  MANAGE_API_PUBLIC_KEY = 'test-public-key',
  MANAGE_API_PRIVATE_KEY = 'test-private-key',
  MANAGE_API_CLIENT_ID = 'test-client-id',
} = process.env

describe('Manage request options', () => {
  let cwm = null
  let requestArgs = null

  beforeEach(() => {
    cwm = new ManageAPI({
      companyId: MANAGE_API_COMPANY,
      companyUrl: MANAGE_API_URL,
      publicKey: MANAGE_API_PUBLIC_KEY,
      privateKey: MANAGE_API_PRIVATE_KEY,
      clientId: MANAGE_API_CLIENT_ID,
      apiVersion: '2021.2',
      logger: () => {},
    })
    requestArgs = null
    cwm.instance = async (args) => {
      requestArgs = args
      return { data: [] }
    }
  })

  describe('request headers', () => {
    it('adds member user type header when creating member tokens', async () => {
      await cwm.SystemAPI.postSystemMembersByMemberIdentifierTokens('member-id')

      assert.deepStrictEqual(requestArgs.headers, { 'x-cw-usertype': 'member' })
    })
  })

  describe('member identifier routes', () => {
    const routes = [
      ['getSystemInfoMembersByMemberIdentifier', '/system/info/members/'],
      ['getSystemInfoMembersMemberhashByMemberIdentifier', '/system/info/members/memberhash/'],
      ['getSystemMembersByMemberIdentifier', '/system/members/'],
    ]
    for (const [method, prefix] of routes) {
      it(`${method} substitutes the member identifier`, async () => {
        await cwm.SystemAPI[method]('test.member')
        assert.strictEqual(requestArgs.url, `${prefix}test.member`)
      })
    }
  })

  describe('ticket search', () => {
    const filter = Object.freeze({ conditions: 'closedFlag = false', orderBy: 'id asc' })
    const searches = [
      ['ServiceAPI', 'postServiceTicketsSearch', '/service/tickets/search'],
      ['ProjectAPI', 'postProjectTicketsSearch', '/project/tickets/search'],
    ]

    for (const [api, method, route] of searches) {
      it(`${method} sends projection and paging in the query`, async () => {
        await cwm[api][method](filter, { fields: ['id', 'summary'], page: 2, pageSize: 25 })

        const url = new URL(axios.getUri(requestArgs), 'https://example.com')
        assert.strictEqual(url.pathname, route)
        assert.strictEqual(requestArgs.method, 'post')
        assert.deepStrictEqual(Object.fromEntries(url.searchParams), {
          fields: 'id,summary',
          page: '2',
          pageSize: '25',
        })
        assert.deepStrictEqual(requestArgs.data, filter)
      })

      it(`${method} still accepts only a filter body`, async () => {
        await cwm[api][method](filter)

        assert.strictEqual(axios.getUri(requestArgs), route)
        assert.deepStrictEqual(requestArgs.data, filter)
      })
    }
  })

  describe('binary downloads', () => {
    it('requests document downloads as arraybuffers', async () => {
      await cwm.SystemAPI.getSystemDocumentsByIdDownload(123)

      assert.strictEqual(requestArgs.responseType, 'arraybuffer')
    })

    it('requests invoice PDFs as arraybuffers', async () => {
      await cwm.FinanceAPI.getFinanceInvoicesByIdPdf(456)

      assert.strictEqual(requestArgs.responseType, 'arraybuffer')
    })

    // The spec describes these response content types only in prose.
    const described = [
      ['CompanyAPI', 'getCompanyContactsByIdImage', 'arraybuffer'],
      ['CompanyAPI', 'getCompanyManagementByIdLogDownload', 'arraybuffer'],
      ['FinanceAPI', 'getFinanceCompanyFinanceByIdStatementPdf', 'arraybuffer'],
      ['ServiceAPI', 'getServicePrioritiesByIdImage', 'arraybuffer'],
      ['SystemAPI', 'getSystemMembersByIdImage', 'arraybuffer'],
      ['SystemAPI', 'getSystemMenuentriesByIdImage', 'arraybuffer'],
    ]
    for (const [api, method, responseType] of described) {
      it(`${method} requests ${responseType}`, async () => {
        await cwm[api][method](123)

        assert.strictEqual(requestArgs.responseType, responseType)
      })
    }

    it('requests the document upload sample as text', async () => {
      await cwm.SystemAPI.getSystemDocumentsUploadsample()

      assert.strictEqual(requestArgs.responseType, 'text')
    })
  })
})
