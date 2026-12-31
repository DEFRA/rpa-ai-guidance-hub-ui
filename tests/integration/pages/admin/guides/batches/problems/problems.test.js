import { within } from '@testing-library/dom'
import nock from 'nock'

import { config } from '../../../../../../../src/config/config.js'
import { createServer } from '../../../../../../../src/server/server.js'
import * as guidanceApiFixtures from '../../../../../../fixtures/guidance-api.js'
import * as bulkUpload from '../../../../../helpers/bulk-upload.js'

const BATCH_URL = `/admin/guides/batches/${bulkUpload.ZIP_FILE_ID}`
const PROBLEMS_URL = `${BATCH_URL}/problems`

function mockFailedBatch (batch) {
  bulkUpload.mockBatch(guidanceApiFixtures.guideBatchResponse({
    status: 'failed',
    ...batch
  }))
}

function failedGuide (file, error) {
  return guidanceApiFixtures.batchGuideResponse({
    file,
    processing: guidanceApiFixtures.processingResponse({
      status: 'failed',
      error: guidanceApiFixtures.processingErrorResponse(error)
    })
  })
}

function unsupported (file) {
  return guidanceApiFixtures.batchProblemResponse({
    code: 'unsupported_document',
    message: 'The document cannot be converted',
    file,
    field: null
  })
}

describe('Bulk upload problems page', () => {
  const originalFlag = config.get('featureFlags.guideManagement')

  let server
  let browser

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
    nock.disableNetConnect()
  })

  afterAll(async () => {
    nock.enableNetConnect()
    await server.stop()
  })

  beforeEach(async () => {
    config.set('featureFlags.guideManagement', true)
    browser = await bulkUpload.browseAsAdmin(server)
  })

  afterEach(() => {
    config.set('featureFlags.guideManagement', originalFlag)
    vi.unstubAllEnvs()
    nock.cleanAll()
  })

  test('goes back to checking for a batch with none', async () => {
    bulkUpload.mockBatch(guidanceApiFixtures.guideBatchResponse())

    const response = await browser.get(PROBLEMS_URL)

    expect(response.headers.location).toBe(BATCH_URL)
  })

  test('lists every manifest problem', async () => {
    mockFailedBatch({
      guides: [],
      problems: [
        guidanceApiFixtures.batchProblemResponse(),
        guidanceApiFixtures.batchProblemResponse({
          code: 'file_missing',
          message: 'The document is not in the zip file',
          file: 'Capital items.docx',
          field: null
        })
      ]
    })

    const page = await browser.getPage(PROBLEMS_URL)

    expect(page.getByRole('heading', { level: 1 }))
      .toHaveTextContent('There is a problem with the manifest')
    expect(page.getByText(
      'You need to fix 2 problems before you can publish any guides.'
    )).toBeInTheDocument()

    const table = page.getByRole('table', { name: 'Problems to fix' })
    const [, first, second] = within(table).getAllByRole('row')

    expect(first).toHaveTextContent(
      /Late claims\.docx\s+Owner\s+Must be an email address/
    )
    expect(second).toHaveTextContent(
      /Capital items\.docx\s+Whole file–\s+The document is not in the zip file/
    )
    expect(page.getByRole('button', { name: 'Upload a new zip file' }))
      .toHaveAttribute('href', '/admin/guides/upload')
  })

  test('says where in the manifest a problem without a file is', async () => {
    mockFailedBatch({
      guides: [],
      problems: [
        guidanceApiFixtures.batchProblemResponse({
          message: 'Guide 3: Field required',
          file: null,
          field: 'file'
        }),
        guidanceApiFixtures.batchProblemResponse({
          code: 'invalid_manifest',
          message: 'defaults: must be an email address',
          file: 'manifest.json'
        }),
        guidanceApiFixtures.batchProblemResponse({
          code: 'invalid_manifest',
          message: 'The zip file must have one manifest.json, not 0',
          file: null,
          field: null
        })
      ]
    })

    const page = await browser.getPage(PROBLEMS_URL)
    const [, guide, defaults, zipFile] = page.getAllByRole('row')

    expect(guide).toHaveTextContent(/^Guide 3 in manifest\.json\s+File/)
    expect(defaults).toHaveTextContent(/^Defaults in manifest\.json\s+Owner/)
    expect(zipFile).toHaveTextContent(/^Zip file/)
  })

  test('never shows the API\'s own message', async () => {
    mockFailedBatch({
      guides: [],
      problems: [guidanceApiFixtures.batchProblemResponse({
        message: 'Guide 1: raw API text'
      })]
    })

    const page = await browser.getPage(PROBLEMS_URL)

    expect(page.getByRole('table')).toHaveTextContent('Must be an email address')
    expect(page.queryByText(/raw API text/)).not.toBeInTheDocument()
  })

  test('asks for the same zip file after a fault', async () => {
    mockFailedBatch({
      guides: [],
      problems: [guidanceApiFixtures.batchProblemResponse({
        code: 'unexpected',
        message: 'The import stopped before it finished',
        file: null,
        field: null
      })]
    })

    const page = await browser.getPage(PROBLEMS_URL)

    expect(page.getByRole('heading', { level: 1 }))
      .toHaveTextContent('Your upload could not be checked')
    expect(page.queryByRole('table')).not.toBeInTheDocument()
    expect(page.getByRole('button', { name: 'Upload the zip file again' }))
      .toHaveAttribute('href', '/admin/guides/upload')
  })

  test('groups documents by what is wrong', async () => {
    mockFailedBatch({
      guides: [
        failedGuide('Capital items.docx', {
          code: 'unsupported_content',
          problems: [guidanceApiFixtures.problemResponse()]
        }),
        failedGuide('Complaints.docx', { code: 'malformed_xml' }),
        guidanceApiFixtures.batchGuideResponse()
      ],
      problems: [
        unsupported('Capital items.docx'),
        unsupported('Complaints.docx')
      ]
    })

    const page = await browser.getPage(PROBLEMS_URL)

    expect(page.getByRole('heading', { level: 1 }))
      .toHaveTextContent('Some documents need changing')
    expect(page.getByText(/^You need to fix 2 of your 3 documents/))
      .toBeInTheDocument()

    const pictures = within(page.getByRole('region', {
      name: 'Some pictures need replacing in 1 document'
    }))
    expect(pictures.getByText('Capital items.docx')).toBeInTheDocument()
    expect(pictures.getByText('1 picture in section 3.1, ‘Who can apply’'))
      .toBeInTheDocument()
    expect(pictures.queryByText('Complaints.docx')).not.toBeInTheDocument()

    const damaged = within(page.getByRole('region', {
      name: '1 document cannot be opened'
    }))
    expect(damaged.getByText('Complaints.docx')).toBeInTheDocument()
  })
})
